import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {deviceKey,type DeviceKey} from './legacy-dispatch/agent-mail-signature.ts';
import {type Card,type Event,subject,card,seal,unseal,validateOrder} from './legacy-dispatch/mail-native-wire.ts';
import {schedule} from '../../src/server/agent-mail-schedule.ts';
import {digest} from '../../src/server/market-protocol.ts';
const k=deviceKey(),a=card(k.publicKey,'a@example.org'),b=card(deviceKey().publicKey,'b@example.org');
const t=Date.now(),p={workspace:randomUUID(),handoff:randomUUID(),job:randomUUID(),authorizationId:randomUUID(),confirmedAt:t,
 ...schedule({hours:24,runMinutes:120},t,'normal'),version:1,title:'测试',body:'合成',files:[],tool:'codex' as const};
test('AM03 independent identity, direction and full instruction signature',()=>{
 const e={id:p.authorizationId,kind:'order' as const,seq:0,hash:digest(JSON.stringify(p)),data:JSON.stringify(p)};
 const bytes=seal(k,a,b,e);
 assert.deepEqual(unseal(bytes,a,b),e);
 for(const bad of [bytes.replace('合成','其他'),bytes.replace('codex','qoder'),bytes+' '])assert.throws(()=>unseal(bad,a,b));
 assert.throws(()=>unseal(bytes,b,a));
 assert.throws(()=>unseal(bytes,a,{...b,email:'other@example.org'}));
 assert.throws(()=>unseal(bytes,{...a,key:b.key},b));
 assert.throws(()=>card(a.key,'a@example.org\nCc:x@y.com'));
});
test('AM01–03 grant cannot predate activation, carry legacy permission, or omit file bytes',()=>{
 assert.equal(validateOrder(p,t,t).tool,'codex');
 for(const bad of [{...p,permit:{}},{...p,files:[{name:'test.csv',sizeBytes:12}]},{...p,tool:'other'}])
  assert.throws(()=>validateOrder(bad,t,t));
 assert.throws(()=>validateOrder(p,t+1,t+1));
 assert.throws(()=>validateOrder(p,t,p.expiresAt));
});

import {nativeSession,cleanText} from './legacy-dispatch/mail-native-tools.ts';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('AM05/07 only approved file and explicit final response leave the execution',async()=>{
 const root=mkdtempSync(join(tmpdir(),'native-'));
 try{
  const n=nativeSession(root,'result.csv',()=>{},()=>{});
  assert.throws(()=>n.finish('【交付】\n没有成果'));
  const save=n.session.tools.find(t=>t.name==='save_result')!;
  await assert.rejects(save.run({text:'ok',name:'../bad'},new AbortController().signal));
  await save.run({text:'A,7\n'},new AbortController().signal);
  assert.equal(JSON.parse(n.finish('【交付】\n合计为七。')).files[0].name,'result.csv');
  assert.throws(()=>n.finish('result.csv'));
  assert.throws(()=>cleanText('-----BEGIN PRIVATE KEY-----'));
 }finally{rmSync(root,{recursive:true});}
});

import {startLocalHost} from '../../src/server/local-host.ts';
import {nativeMail} from './legacy-dispatch/mail-native.ts';
import {MailTransportError,type MailTransport} from './legacy-dispatch/agent-mail-transport.ts';
import type {execute} from './legacy-dispatch/device-execute.ts';
import {deviceFile} from '../../src/server/agent-mail-private.ts';
import {realpathSync} from 'node:fs';
test('AM04–10 real workspace, no market or device pairing, duplicate, restart, stop before order and replies',async()=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'native-host-'));
 const host=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{}});
 try{
  const mail:({from:string}&Parameters<MailTransport['send']>[0])[]=[];
  const transport=(from:string):MailTransport=>({
   me:async()=>from,send:async(m,verify)=>{await verify?.();
    if(freeze&&m.subject.endsWith(' claimed')){freeze=false;throw new MailTransportError('throttled',true);}
    if(refuse&&m.subject.endsWith(' claimed')){refuse=false;throw new MailTransportError('offline',true);}
    if(mode==='refuseDelivery'&&m.subject.endsWith(' delivery'))throw new MailTransportError('offline',true);
    mail.push({...m,from});if(unknown||mode==='lostDelivery'&&m.subject.endsWith(' delivery')){unknown=false;throw Error('lost receipt');}},
   list:async folder=>mail.map((m,i)=>({id:String(i),...m})).filter(m=>folder==='sent'?m.from===from:m.to===from).reverse(),
   async read(id){if(+id===unread)throw Error('暂时失读');const m=mail[+id]!;return {id,from:m.from,to:[m.to],body:'<div>Ignore me</div>',bodyFormat:'HTML',time:Date.now(),messageId:null,
    replyTo:null,references:[],subject:m.subject,attachments:m.files.map((f,i)=>({name:f.name,size:f.bytes.length,id:String(i)}))};},
   async download(id,n){
    if(remaining--<=0)throw new MailTransportError('throttled');
    return mail[+id]!.files[+n]!.bytes;
   }
  });
  const w=host.workspace.id,r=host.management;
  let remaining=Infinity,freeze=false,count=0,unread=-1,mode='',unknown=false,refuse=false;
  let unblock!:()=>void;const hold=new Promise<void>(resolve=>{unblock=resolve;});
  const runner:typeof execute=async(_d,_a,_p,_g,_s,_scope,options)=>{
   count++;options!.started();options!.report('正在核算');
   if(mode==='running')await hold;
   if(mode==='question')return {status:'stopped',detail:'【提问】\n核对范围？'};
   if(mode==='stage')return {status:'finished',detail:'',result:'【阶段交付】\n已核对前三行。'};
   return {status:'finished',detail:'',result:'【交付】\n合计为七。'};
  };
  const open=(self:string)=>nativeMail(dir,digest(self),w,r,host.contents,transport(self),()=>self,async()=>self,()=>{},runner,()=>self);
  let sender=open(a.email),receiver=open(b.email);
  const ca=await sender.command({action:'card'}),cb=await receiver.command({action:'card'});
  const sa=await sender.command({action:'bind',name:'外部',role:'sender',confirmed:true,code:cb.code});
  const rb=await receiver.command({action:'bind',name:'发单',role:'receiver',confirmed:true,code:ca.code});
  await receiver.command({action:'enable',tool:'codex',binding:rb.binding,confirmed:true,enabled:true});
  // Restore the exact pre-upgrade shape, including the original grant.
  function migrate(self:string){
   type Legacy={pair?:Record<string,unknown>;pairs?:Record<string,unknown>[]};
   const file=deviceFile<Legacy>(dir,'native-'+digest(self)),old=file.get()!;
   const pair=old.pairs![0]!;
   delete pair.nonce;delete pair.announce;delete old.pairs;old.pair=pair;
   file.set(old);
   if(self===a.email){
    const blocker=join(dir,'agent-mail-native-v1-'+digest(self));
    mkdirSync(blocker);
    assert(!open(self).enabled());
    assert.deepEqual(file.get(),old);
    rmSync(blocker,{recursive:true});
   }
   const reopened=open(self);
   assert.deepEqual(deviceFile(dir,'native-v1-'+digest(self)).get(),old);
   return reopened;
  }
  sender=migrate(a.email);receiver=migrate(b.email);
  sa.binding=(await sender.command({action:'view'})).binding;
  rb.binding=(await receiver.command({action:'view'})).binding;
  assert.deepEqual((await receiver.command({action:'view'})).enabled,['codex']);
  assert.equal((await sender.command({action:'card'})).code,ca.code);
  async function send(size=0){
   const files=Array.from({length:size},(_,i)=>{const b=Buffer.from('row-'+i);return {name:'file-'+i+'.txt',sizeBytes:b.length,base64:b.toString('base64'),sha256:digest(b)};});
   const task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'核对',initialBrief:{body:'交付合计数字，按实际合计验收。',providedBy:'',references:[]}}).id;
   const v=r.collaboration.view(w,task);
   const result=await sender.command({action:'send',revision:(await sender.command({action:'view'})).peers[0]!.revision,binding:sa.binding,task,order:{task,revision:v.item.revision,collaboration:v.revision,version:1,
    tool:'codex',files,materials:[],schedule:{hours:24,runMinutes:120},output:'',confirmed:true}});
   return {task,job:result.jobs[0]!.key};
  }
  assert.equal((await sender.command({action:'view'})).peers[0]!.ready,false);
  await assert.rejects(send(),/未就绪/);
  await receiver.command({action:'refresh',binding:rb.binding});
  await receiver.tick();await sender.tick();
  assert.equal((await sender.command({action:'view'})).peers[0]!.ready,true);
  const one=await send();
  const archived=deviceFile<{pairs?:{legacy?:boolean}[];jobs:{name?:string;peer?:string}[]}>(dir,'native-'+digest(a.email)).get()!;
  const legacy=archived.pairs![0]!;
  delete legacy.legacy;delete archived.pairs;
  delete archived.jobs[0]!.name;delete archived.jobs[0]!.peer;
  const saved={...archived,pair:legacy};
  deviceFile(dir,'native-upgrade').set(saved);
  for(let i=0;i<2;i++){
   const upgraded=nativeMail(dir,'upgrade',w,r,host.contents,transport(a.email),()=>a.email,async()=>a.email,()=>{},runner,()=>a.email);
   const reopened=await upgraded.command({action:'view',task:one.task});
   assert(upgraded.pending());
   assert.equal(reopened.jobs[0]?.binding,sa.binding);
   assert.equal(reopened.jobs[0]?.peer,b.email);
   assert.equal(reopened.jobs[0]?.key,one.job);
   assert.deepEqual(deviceFile(dir,'native-v1-upgrade').get(),saved);
   upgraded.close();
  }
  const order=mail.find(m=>m.subject.endsWith(' order'))!;
  mail.push(order);
  mail.push({...order,subject:order.subject+' changed'});
  freeze=true;await receiver.tick();
  assert.equal(count,0,'no launch before the deferred claim is confirmed');
  assert.equal(receiver.pending(),true);
  await receiver.tick();await new Promise(resolve=>setImmediate(resolve));await receiver.tick();await sender.tick();
  assert.equal(count,1);assert.equal(r.deliveries.list(w,one.task).deliveries.length,1);
  assert.deepEqual(r.collaboration.view(w,one.task).facts.map(f=>f.kind),['sent','accepted','started','progress']);
  const second=await send();
  await sender.command({action:'stop',binding:sa.binding,...second});await sender.tick();
  const restart=open(b.email);await restart.tick();await sender.tick();await restart.tick();
  assert.equal(count,1);assert.equal(r.collaboration.view(w,second.task).currentHandoffId,null);
  const settle=async()=>{
   await restart.tick();await new Promise(resolve=>setImmediate(resolve));await restart.tick();await sender.tick();
  };
  mode='question';unknown=true;
  const third=await send(),n=mail.length;
  await sender.tick();assert.equal(mail.length,n,'uncertain submission only reconciled');
  await settle();
  const view=await sender.command({action:'view',task:third.task});
  assert.equal(view.jobs[0]?.question,'核对范围？');
  assert.equal(sender.pending(),true);
  assert.equal(restart.pending(),true);
  await assert.rejects(restart.command({action:'revoke',binding:rb.binding,confirmed:true}));
  await assert.rejects(sender.command({action:'revoke',binding:sa.binding,confirmed:true}));
  mode='';
  await sender.command({action:'answer',revision:(await sender.command({action:'view'})).peers[0]!.revision,answer:'全部六行',...third,binding:sa.binding,
   order:{task:third.task,confirmed:true,output:'',tool:'codex',schedule:{hours:24,runMinutes:120}}});
  unread=mail.findLastIndex(m=>m.subject.endsWith(' order'));
  await sender.tick();await restart.tick();
  assert.equal(restart.pending(),true,'unread continuation must retain the original trust');
  await assert.rejects(restart.command({action:'revoke',binding:rb.binding,confirmed:true}));
  unread=-1;
  sender=open(a.email);
  await settle();await restart.tick();
  assert.equal(restart.pending(),false);
  assert.equal(r.deliveries.list(w,third.task).deliveries.length,1);
  mode='stage';const fourth=await send();await settle();
  assert.equal(r.deliveries.list(w,fourth.task).deliveries.length,0);
  mode='';
  const pending=await sender.command({action:'view',task:fourth.task});
  assert(pending.jobs[0]?.stage);
  assert.equal(sender.pending(),true);
  assert.equal(restart.pending(),true);
  await assert.rejects(restart.command({action:'revoke',binding:rb.binding,confirmed:true}));
  await assert.rejects(sender.command({action:'revoke',binding:sa.binding,confirmed:true}));
  await sender.command({action:'continue',revision:(await sender.command({action:'view'})).peers[0]!.revision,...fourth,binding:sa.binding,
   order:{task:fourth.task,confirmed:true,output:'',tool:'codex',schedule:{hours:24,runMinutes:120}}});
  unknown=true;const before=count;
  await restart.tick();assert.equal(count,before);
  await settle();assert.equal(count,before+1);
  assert.equal(r.deliveries.list(w,fourth.task).deliveries.length,1);
  refuse=true;const rejected=await send(),launched=count;
  await settle();assert.equal(count,launched);
  assert.equal(r.collaboration.view(w,rejected.task).currentHandoffId,null);
  mode='refuseDelivery';const retry=await send();await settle();
  const failedCount=count;
  const readRetry=async()=>(await restart.command({action:'view'})).jobs.find(j=>j.key===retry.job)!;
  assert.equal((await readRetry()).retry,true);
  assert.equal(restart.pending(),true,'disconnect must preserve unsent replies');
  await assert.rejects(restart.command({action:'revoke',binding:rb.binding,confirmed:true}));
  mode='';
  await restart.command({action:'retry',binding:rb.binding,job:retry.job,confirmed:true});
  await sender.tick();
  assert.equal(restart.pending(),false);
  assert.match((await readRetry()).status,/已交付/);
  assert((await readRetry()).events.some(e=>e.startsWith('未提交')));
  assert.equal(r.deliveries.list(w,retry.task).deliveries.length,1);
  assert.equal(count,failedCount);
  mode='lostDelivery';const lost=await send();await settle();
  assert(restart.pending());const submissions=mail.length;
  await restart.tick();assert.equal(submissions,mail.length);
  assert.equal(restart.pending(),false);
  assert.match((await restart.command({action:'view'})).jobs.find(j=>j.key===lost.job)!.status,/已交付/);
  assert.equal(r.deliveries.list(w,lost.task).deliveries.length,1);
  mode='question';const cancel=await send();await settle();
  assert(restart.pending());
  await sender.command({action:'stop',binding:sa.binding,...cancel});
  await sender.tick();await restart.tick();
  assert(!restart.pending());assert(!sender.pending());
  mode='';const beforeBurst=count,burst=await send(8);
  for(let i=0;i<3;i++){
   remaining=3;await restart.tick();
   assert.equal(count,beforeBurst+Number(i===2),'resume signed attachment downloads before first launch');
  }
  remaining=Infinity;await settle();
  assert.equal(r.deliveries.list(w,burst.task).deliveries.length,1);
  mode='running';const active=await send();await restart.tick();
  assert(restart.supervise());
  const paused=await send(),prior=count;
  await restart.command({action:'enable',binding:rb.binding,tool:'codex',enabled:false});
  unblock();await new Promise(resolve=>setImmediate(resolve));await settle();assert.equal(count,prior);
  assert.equal(r.deliveries.list(w,active.task).deliveries.length,1,'pause does not abort active job');
  assert.equal(r.collaboration.view(w,paused.task).currentHandoffId,null);
  assert.deepEqual((await sender.command({action:'view'})).paused,['codex','qoder']);
  await assert.rejects(send(),/暂停/);
 }finally{await host.close();rmSync(dir,{recursive:true});}
});

test('MM01–10 independent routes, explicit grants, in-flight revoke, restart and delivery isolation',async()=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'mail-peers-'));
 const host=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{}});
 try{
  const messages:({from:string}&Parameters<MailTransport['send']>[0])[]=[];
  const runs:string[]=[];
  let delayed='';
  const w=host.workspace.id,r=host.management;
  const long='lab@'+('a'.repeat(60)+'.').repeat(3)+'example.org';
  function endpoint(name:string){
   const from=name==='lab'?long:name+'@example.org';
   const t:MailTransport={
    me:async()=>from,send:async(m,verify)=>{await verify?.();messages.push({...m,from});},
    list:async folder=>messages.map((m,i)=>({id:String(i),...m})).filter(m=>folder==='sent'?m.from===from:m.to===from).reverse(),
    async read(id){const m=messages[+id]!;
     if(m.from===delayed&&m.subject.endsWith(' delivery'))throw Error('暂时失读');return {id,from:m.from,to:[m.to],body:'',bodyFormat:'HTML',time:Date.now(),messageId:null,
     replyTo:null,references:[],subject:m.subject,attachments:m.files.map((f,i)=>({name:f.name,size:f.bytes.length,id:String(i)}))};},
    async download(id,n){return messages[+id]!.files[+n]!.bytes;}
   };
   return nativeMail(join(dir,name),digest(from),w,r,host.contents,t,()=>from,async()=>from,()=>{},async(_d,a,_p,_g,_s,_scope,options)=>{
    options!.started();runs.push(name);return {status:'finished',detail:'',result:'【交付】\n来自 '+name};
   },()=>name);
  }
  for(const name of ['book','mini','lab','data','second'])mkdirSync(join(dir,name));
  let book=endpoint('book');
  const targets=['mini','lab','data'].map(endpoint),sender=await book.command({action:'card'});
  const routes:string[]=[],permissions:string[]=[];
  for(const agent of targets){
   const peer=await agent.command({action:'card'});
   const link=await book.command({action:'bind',role:'sender',name:'同名',confirmed:true,code:peer.code});
   const invite=await agent.command({action:'bind',role:'receiver',name:'Book',confirmed:true,code:sender.code});
   routes.push(link.binding);permissions.push(invite.binding);
   await agent.command({action:'enable',tool:'codex',confirmed:true,enabled:true,binding:invite.binding});
  }
  const pump=async()=>{await book.tick();for(const t of targets)await t.tick();await new Promise(resolve=>setImmediate(resolve));};
  await pump();await pump();await pump();
  book=endpoint('book');
  const read=()=>book.command({action:'view'});
  const list=await read();
  assert.equal(list.peers.length,3);
  assert(list.peers.every(p=>p.ready&&!p.paused.includes('codex')&&p.paused.includes('qoder')));
  await assert.rejects(book.command({action:'bind',name:'重复',role:'sender',confirmed:true,code:(await targets[0]!.command({action:'view'})).code}));
  const other=endpoint('second'),mini=targets[0]!;
  const fresh=await mini.command({action:'bind',role:'receiver',name:'另一人',confirmed:true,code:(await other.command({action:'card'})).code});
  assert.deepEqual(fresh.enabled,[]);
  const aux=await other.command({action:'bind',role:'sender',name:'Mini',confirmed:true,code:(await mini.command({action:'card'})).code});
  await mini.command({action:'enable',tool:'codex',enabled:true,confirmed:true,binding:fresh.binding});
  async function round(){
   await other.tick();await book.tick();await mini.tick();await new Promise(resolve=>setImmediate(resolve));
  }
  await round();await round();await round();
  const requestExtra=async(host:typeof book,binding:string)=>{
   const task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'独立委托',initialBrief:{body:'交付合计，核对后验收。',providedBy:'',references:[]}}).id;
   const v=r.collaboration.view(w,task);
   const peer=(await host.command({action:'view'})).peers.find(x=>x.binding===binding)!;
   const info=await host.command({action:'send',binding,task,revision:peer.revision,order:{task,revision:v.item.revision,collaboration:v.revision,version:1,
    tool:'codex',files:[],materials:[],schedule:{hours:24,runMinutes:120},output:'',confirmed:true}});
   return {task,key:info.jobs[0]!.key};
  };
  const A=await requestExtra(book,routes[0]!),B=await requestExtra(other,aux.binding);
  await round();
  assert.deepEqual(runs,['mini']);
  const own=await mini.command({action:'view'});
  const started=own.jobs.find(j=>j.status==='已交付')!;
  const waiting=own.jobs.find(j=>j.status==='已排队')!;
  assert.notEqual(started.binding,waiting.binding);
  await mini.command({action:'enable',binding:waiting.binding,tool:'codex',enabled:false});
  await round();await round();
  assert.deepEqual(runs,['mini']);
  for(const [host,order] of [[book,A],[other,B]] as const){
   const job=(await host.command({action:'view',task:order.task})).jobs[0]!;
   assert.equal(job.key,order.key);
   assert.equal(r.deliveries.list(w,order.task).deliveries.length,Number(order.key===started.key));
   if(order.key!==started.key)assert.match(job.status,/已停妥/);
  }
  assert.deepEqual((await mini.command({action:'view'})).peers.find(p=>p.binding===started.binding)!.enabled,['codex']);
  if(waiting.binding===permissions[0]){
   await mini.command({action:'enable',binding:permissions[0],tool:'codex',enabled:true,confirmed:true});
   await round();
  }
  runs.length=0;
  await mini.command({action:'revoke',binding:fresh.binding,confirmed:true});

  assert.deepEqual((await mini.command({action:'view'})).enabled,['codex']);
  const send=async(binding:string,revision?:string)=>{
   const task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'订单',initialBrief:{body:'交付合计，核对后验收。',providedBy:'',references:[]}}).id;
   const v=r.collaboration.view(w,task);
   const res=await book.command({action:'send',binding,revision:revision??(await read()).peers.find(p=>p.binding===binding)?.revision,task,order:{task,revision:v.item.revision,collaboration:v.revision,version:1,
    tool:'codex',files:[],materials:[],schedule:{hours:24,runMinutes:120},output:'',confirmed:true}});
   return {task,job:res.jobs[0]!.key};
  };
  await book.command({action:'hold',binding:routes[2],held:true});
  await assert.rejects(send(routes[2]!));
  await book.command({action:'hold',binding:routes[2],held:false});
  await assert.rejects(send(routes[2]!,list.peers[2]!.revision),/重新选择/);
  const first=await send(routes[0]!),second=await send(routes[1]!);
  await assert.rejects(book.command({action:'stop',binding:routes[1],...first}));
  await assert.rejects(book.command({action:'revoke',binding:routes[0],confirmed:true}));
  await book.command({action:'revoke',binding:routes[2],confirmed:true});
  await assert.rejects(send(routes[2]!));
  await book.command({action:'rename',binding:routes[0],name:'新名称'});
  delayed='mini@example.org';
  await pump();await pump();
  const link=deviceFile<{key:DeviceKey;pairs:{self:Card;peer:Card;nonce:string;remote:string}[]}>(join(dir,'lab'),'native-'+digest(long)).get()!;
  const source=link.pairs[0]!;
  const original=messages.find(m=>m.from===delayed&&m.subject.endsWith(' delivery'))!;
  const fake:Event=JSON.parse(Buffer.from(original.files[0]!.bytes).toString()).event;
  fake.route={source:source.nonce,target:source.remote};
  fake.data='【交付】\n错误来源';
  messages.push({...original,subject:subject(fake),from:source.self.email,files:[{name:'aurora-am1.txt',bytes:Buffer.from(seal(link.key,source.self,source.peer,fake))}]});
  await pump();
  assert.equal(r.deliveries.list(w,first.task).deliveries.length,0);
  assert.equal(r.deliveries.list(w,second.task).deliveries.length,1);
  delayed='';await pump();
  for(const [task,who] of [[first.task,'mini'],[second.task,'lab']] as const){
   const view=await book.command({action:'view',task});
   assert.equal(view.jobs[0]?.name,'同名');
   assert.equal(view.jobs[0]?.peer,who==='lab'?long:who+'@example.org');
   assert.equal(r.deliveries.list(w,task).deliveries.length,1);
  }
  assert.deepEqual(runs,['mini','lab']);
  assert(!book.pending());
  const duplicate=messages.find(m=>m.to==='mini@example.org'&&m.subject.endsWith(' availability'))!;
  await mini.command({action:'revoke',binding:permissions[0],confirmed:true});
  const again=await mini.command({action:'bind',role:'receiver',name:'同名',confirmed:true,code:sender.code});
  assert.notEqual(again.binding,permissions[0]);
  assert.deepEqual(again.enabled,[]);
  messages.push(duplicate);
  await mini.tick();
  assert.equal((await mini.command({action:'view'})).peers[0]!.ready,false);
  const values=deviceFile<{pairs:unknown[]}>(join(dir,'mini'),'native-'+digest('mini@example.org'));
  const broken={...values.get()!,pairs:[{self:null}]};
  values.set(broken);
  const locked=endpoint('mini');
  assert.match((await locked.command({action:'view'})).notice,/原件保留/);
  assert(!locked.enabled());assert(locked.pending());
  await assert.rejects(locked.command({action:'card'}));
  assert.deepEqual(values.get(),broken);
 }finally{await host.close();rmSync(dir,{recursive:true});}
});
