import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startLocalHost} from '../../src/server/local-host.ts';
import {nativeMail,receiverCore} from './legacy-dispatch/mail-native.ts';
import type {execute} from './legacy-dispatch/device-execute.ts';
import {digest} from '../../src/server/market-protocol.ts';
import {MailTransportError,type MailTransport} from './legacy-dispatch/agent-mail-transport.ts';

for(const channel of ['local','open'])for(const scenario of [...channel==='open'?['burst']:[],'delivery','pause','question','cancel','replaced','recovery'])test('R2 independent grant, exclusive claim, reopen and original task '+channel+' '+scenario,async t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'op-'));
 const h=await startLocalHost({dataDir:root,port:0,modelEnvironment:{},cloudEnvironment:{}});
 t.after(async()=>{await h.close();rmSync(root,{recursive:true});});
 const r=h.management,w=h.workspace.id,local=channel==='local';
 const messages:({from:string}&Parameters<MailTransport['send']>[0])[]=[];
 let calls=0,runs=0,occupied=false;
 const burst=scenario==='burst';
 const credits=new Map<string,number>();
 const files=burst?Array.from({length:8},(_,i)=>{
  const bytes=Buffer.from('row-'+i);
  return {name:'part-'+i+'.txt',sizeBytes:bytes.length,sha256:digest(bytes),base64:bytes.toString('base64')};
 }):[];
 const run:typeof execute=async(_d,p,_r,allowed,_s,_scope,m)=>{
  ++runs;assert(allowed());if(burst)assert.deepEqual(p.files,files);assert.equal(p.tool,'qoder');m!.started();m!.report('核实两行');
  if(scenario==='recovery')await new Promise<void>(()=>{}); // No exit receipt before interruption.
  if(scenario==='question'&&runs===1)return {status:'stopped',detail:'【提问】请确认范围'};
  if(scenario==='question')assert.match(p.body,/全部区域/);
  return {status:'finished',detail:'',result:'【交付】\n合计为七件。'};
 };
 function instance(self:string){
  function charge(n=1){
   calls++;
   if(!burst)return;
   const remaining=credits.get(self)??6;
   if(remaining<n)throw new MailTransportError('throttled',true);
   credits.set(self,remaining-n);
  }
  const mail:MailTransport={
   me:async()=>{charge();return self;},send:async(m,verify)=>{charge(2);await verify?.();messages.push({...m,from:self});},
   list:async folder=>{charge();return messages.map((m,i)=>({id:String(i),...m})).filter(m=>folder==='sent'?m.from===self:m.to===self).reverse();},
   async read(id){charge();const m=messages[+id]!;return {id,from:m.from,to:[m.to],body:'',bodyFormat:'TEXT',time:Date.now(),messageId:null,
    replyTo:null,references:[],subject:m.subject,attachments:m.files.map((f,i)=>({name:f.name,size:f.bytes.length,id:String(i)}))};},
   async download(id,n){charge();return messages[+id]!.files[+n]!.bytes;}
  };
  const dir=join(root,self.split('@')[0]!);mkdirSync(dir,{recursive:true});
  if(!local&&self.startsWith('bob'))return receiverCore(dir,'bob',mail,()=>self,mail.me,()=>{},run,()=>self);
  return nativeMail(dir,self.split('@')[0]!,w,r,h.contents,mail,()=>local||occupied?null:self,mail.me,()=>{},run,()=>self);
 }
 const s=instance('alice@example.org'),b=instance('bob@example.org');
 let binding='local';
 if(!local){
  binding=(await b.command({action:'bind',code:(await s.command({action:'card'})).code,name:'委托方',role:'receiver',confirmed:true})).binding;
  await s.command({action:'bind',code:(await b.command({action:'card'})).code,name:'助手',role:'sender',confirmed:true});
  for(let i=0;i<(burst?6:3);i++){credits.clear();await s.tick();await b.tick();}credits.clear();
 }
 const grant={action:local?'local':'delegate',binding,tool:'qoder',enabled:true};
 await assert.rejects(b.command(grant));
 await (local?s:b).command({...grant,confirmed:true});
 if(!local){await b.tick();await s.tick();credits.clear();}
 const view=await s.command({action:'view'}),target=local?view.local:view.peers[0];
 assert(target);
 if(!local){assert(view.peers[0]?.delegated);assert.equal(view.peers[0]?.paused.length,2);}
 const task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'区域核对',initialBrief:{body:'请核算合计。',references:[],providedBy:''}}).id;
 const v=r.collaboration.view(w,task);
 const send={action:'send',task,revision:target.revision,binding:local?'local':view.peers[0]?.binding,
  order:{task,version:1,revision:v.item.revision,collaboration:v.revision,tool:local?'qoder':'delegate',files,materials:[],confirmed:true,output:'',schedule:{hours:24,runMinutes:120}}};
 await assert.rejects(s.command({...send,revision:'expired'}));
 const owner=local?s:b;
 const sent=await s.command(send);
 assert.equal(sent.jobs[0]?.tool,local?'qoder':'delegate');
 await assert.rejects(s.command(send));
 if(!local){
  if(scenario==='delivery'){
   occupied=true;
   assert(s.pending(),'Mailbox contention cannot release pending work');
   assert.throws(()=>s.revoke());
   occupied=false;
  }
  const row=messages.at(-1)!;assert.match(row.subject,/^Aurora OT1 /);
  const bytes=row.files[0]!.bytes.toString();
  for(const secret of [w,task,'codex','qoder'])assert(!bytes.includes(secret));
  messages.push(row);
 }
 if(scenario==='recovery'){
  await owner.tick();await owner.tick();
  assert.equal(runs,1);
  assert.equal(owner.supervise(),!local,'an active remote job needs stop checks even without new pushes');
  owner.close();
  const resumed=instance(local?'alice@example.org':'bob@example.org');
  await resumed.command({action:'stop',binding,job:sent.jobs[0]!.key,...(local?{task}:{})});
  await resumed.tick();await resumed.tick();
  const record=(await resumed.command({action:'view',...(local?{task}:{})})).jobs[0]!;
  assert.equal(record.status,'退出待核');
  assert(resumed.unsettled());assert.equal(runs,1);
  resumed.close();s.close();b.close();return;
 }
 if(scenario==='pause'||scenario==='replaced'){
  await owner.command({...grant,confirmed:true,enabled:false});
  if(scenario==='replaced')await owner.command({...grant,confirmed:true});
 }
 if(scenario==='cancel'){
  await s.command({action:'stop',binding:send.binding,task,job:sent.jobs[0]!.key});await s.tick();
 }
 async function pump(){
  for(let i=0;i<(burst?16:5);i++){credits.clear();await b.tick();await s.tick();await new Promise<void>(resolve=>setImmediate(resolve));}
 }
 await pump();
 if(scenario==='question'){
  const ask=(await s.command({action:'view',task})).jobs[0]!;
  assert.equal(ask.question,'请确认范围');
  await s.command({...send,action:'answer',job:ask.key,answer:'全部区域'});
  await pump();
 }
 if(!['delivery','question','burst'].includes(scenario)){
  assert.equal(runs,0);assert.equal(r.deliveries.list(w,task).deliveries.length,0);
  assert(!(await s.command({action:'view',task})).jobs[0]?.canStop);
  s.close();b.close();return;
 }
 if(!local)assert(!b.pending());

 s.close();b.close();
 const again=instance('alice@example.org');await again.tick();
 assert.equal(runs,scenario==='question'?2:1);
 const job=(await again.command({action:'view',task})).jobs[0]!;
 assert(job.delivery,JSON.stringify(job.events));assert(job.events.some(x=>x.includes('核实两行')));
 if(local){assert.equal(calls,0);assert.equal(job.peer,'');}
 assert.equal(r.deliveries.list(w,task).deliveries.length,1);
 const d=r.deliveries.metadata(w,task,job.delivery.id,job.delivery.version);
 assert.match(d.evidence,local?/^本机 Agent · Qoder/:/^邮件自主接单/);
 again.close();
});

import {mailboxOwner} from './legacy-dispatch/mailbox-owner.ts';
test('RC02 same mailbox, separate roots and both startup orders, no takeover',t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'lock-'));
 t.after(()=>rmSync(root,{recursive:true}));
 for(const [a,b] of [['完整端','接单助手'],['接单助手','完整端']] as const){
  const first=mailboxOwner(a,root),second=mailboxOwner(b,root);
  first.acquire('sample@example.org');
  first.acquire('sample@example.org');
  assert.throws(()=>second.acquire('SAMPLE@example.org'),new RegExp(a));
  second.release();
  assert.throws(()=>second.acquire('sample@example.org'));
  first.release();second.acquire('sample@example.org');second.release();
 }
});
