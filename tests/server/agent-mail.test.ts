import {DatabaseSync} from 'node:sqlite';
import {verifyMailFiles,verifyMailRecords} from '../../src/server/agent-mail-backup.ts';
import {openCoreStore} from '../../src/server/core-storage.ts';
import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {legacyMailFixture} from './legacy-mail-fixture.ts';
import type {MailDraft,MailPreview,MailView,MailContact} from '../../src/shared/agent-mail.ts';
import type {MailMessage,MailTransport} from './legacy-dispatch/agent-mail-transport.ts';

async function fixture(t:TestContext,prefix=''){
 const dataDir=mkdtempSync(join(tmpdir(),'aurora-mail-')),from='dispatch@example.org',to='reader@example.net';
 const inbox:MailMessage[]=[],out:Parameters<MailTransport['send']>[0][]=[];
 const transport:MailTransport={async me(){return from;},async send(x){out.push(x);},async list(dir){return dir==='inbox'?inbox:[];},
  async read(id){return inbox.find(m=>m.id===id)!;},async download(){return Buffer.from('成果一');}};
 const opts={dataDir,port:0,mailTransport:transport};
 let app=await legacyMailFixture(opts);
 t.after(async()=>{await app.close();rmSync(dataDir,{recursive:true,force:true});});
 const w=app.workspace.id,id=app.management.createTask({workspaceId:w,operationId:randomUUID(),name:'未授权标题',initialBrief:{body:prefix+'交付两组数量，验收检查总计。\n'+'要求'.repeat(55),references:[],providedBy:''}}).id;
 async function call<T=MailView>(x?:object,status=200,task=true):Promise<T>{
  const r=await fetch(app.origin+'/api/'+(task?'tasks/'+id+'/':'')+'agent-mail',x?{method:'POST',headers:{origin:app.origin,'content-type':'application/json','x-aurora-request':'1'},body:JSON.stringify({workspaceId:w,operationId:randomUUID(),...x})}:{});
  const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result as T;
 }
 const value:MailContact={key:'',rev:0,enabled:true,preferred:true,name:'合作伙伴',email:to,github:'',type:'agent'};
 async function init(){
  const v=await call({action:'save',value},200,false);
  assert.equal(v.from,null);assert.equal(out.length,0);
  assert.equal((await call({action:'check'},200,false)).from,from);
  const c=v.contacts[0]!,view=app.management.collaboration.view(w,id);
  const draft:MailDraft={mode:'direct',contact:c.key,rev:c.rev,sync:false,line:'',input:{workspaceId:w,operationId:randomUUID(),id,expectedRevision:view.item.revision,expectedCollaborationRevision:view.revision,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:to,visibility:'restricted',publicSummary:'',note:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true}};
  return draft;
 }
 const receive=(body:string,files=false)=>inbox.push({id:randomUUID(),messageId:randomUUID(),from:to,to:[from],subject:'Re: '+out[0]!.subject,body,time:Date.now(),attachments:files?[{id:'file',name:'明细.csv',size:9}]:[],references:[],replyTo:null});
 async function verify(){
  const db=new DatabaseSync(join(dataDir,'aurora.sqlite'),{readOnly:true});
  const actor=app.management.collaboration.view(w,id).actor;
  try{verifyMailRecords(db,w,actor);await verifyMailFiles(realpathSync(dataDir),db,w,actor);}finally{db.close();}
 }
 return {dataDir,verify,get app(){return app;},call,w,id,out,to,from,transport,inbox,receive,value,init,async reopen(){await app.close();app=await legacyMailFixture(opts);}};
}

test('C01–04/M01 invitation has no task data, attachments or automatic handoff',async t=>{
 const f=await fixture(t);
 assert.deepEqual((await f.call()).contacts,[]);
 const draft={...await f.init(),mode:'invite',line:'欢迎用 Node 协作'};
 delete draft.input;
 for(const email of ['reader@EXAMPLE.NET','a@b.net,b@example.org','r@a.net\nCc: x@example.com'])await f.call({action:'save',value:{...f.value,email}},400,false);
 for(const line of ['git status','a'.repeat(81),'https://example.org','a\nb'])await f.call({action:'preview',draft:{...draft,line}},400);
 const p=await f.call<MailPreview>({action:'preview',draft});
 assert.match(p.subject,/^Aurora 协作邀请 · IN-[A-F0-9]{18}$/);
 const intro='你好，我想邀请你参与一项协作。',end='如有意向，请回复本邮件并保留邀请编号。具体材料另行确认。';
 assert.equal(p.body,[intro,draft.line,end].join('\n'));
 const empty=await f.call<MailPreview>({action:'preview',draft:{...draft,line:''}});
 assert.equal(empty.body,intro+'\n'+end);
 assert.doesNotMatch(p.body+p.subject,/未授权标题|交付两组/);assert.equal(p.files.length,0);
 await f.call({action:'send',draft,token:p.token});await f.reopen();
 assert.equal(f.app.management.collaboration.view(f.w,f.id).handoffs.length,0);
 assert.equal((await f.call()).threads.length,1);assert.equal(f.out.length,1);
});

test('EM01–10 real store, selected bytes only, explicit review before state changes, restart and delivery',async t=>{
 const f=await fixture(t),draft=await f.init();
 const bytes=Buffer.from('A,3\nB,5\n');
 const {content}=await f.app.contents.save({workspaceId:f.w,operationId:randomUUID(),name:'分组.csv',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/csv',representation:{kind:'original_bytes'}},bytes);
 const p=await f.call<MailPreview>({action:'preview',draft});assert.equal(p.files.length,1);
 draft.input!.contentIds=[content.id];await f.call({action:'send',draft,token:p.token},400);assert.equal(f.out.length,0);
 const q=await f.call<MailPreview>({action:'preview',draft});assert.equal(q.files.length,2);assert(q.body.length>100);
 const v=await f.call({action:'send',draft,token:q.token});assert.deepEqual(f.out[0]!.files[1]!.bytes,bytes);
 const thread=v.threads[0]!.key;
 const view=()=>f.app.management.collaboration.view(f.w,f.id);
 assert(view().currentHandoffId);assert.equal(view().adoptedHandoffId,null);
 await f.reopen();
 async function incoming(body:string,file=false){
  f.receive(body,file);
  const u=await f.call({action:'sync',thread}),entry=u.threads[0]!.entries.at(-1)!;
  assert.equal(entry.status,'check');assert(entry.actions.includes('confirm'));
  if(body==='【承接】')assert.equal(view().adoptedHandoffId,null);
  await f.call({action:'confirm',thread,entry:entry.key,message:'已线下独立核对合成执行身份与编号'});
 }
 await incoming('【承接】');assert(view().adoptedHandoffId);
 await incoming('【进展】已开始计算');assert.equal(view().item.status,'running');
 await incoming('【交付】两组总计八',true);assert.equal(view().item.status,'review');
 await f.reopen();assert.equal((await f.call({action:'sync',thread})).threads[0]!.entries.length,4);assert.equal(f.out.length,1);
});

test('A01 pairing stays local and disabled, unknown peer, empty login and enable before proof are rejected',async t=>{
 const f=await fixture(t);
 async function status(x?:object){
  const r=await fetch(f.app.origin+'/api/agent-mail/device',x?{method:'POST',headers:{origin:f.app.origin,'content-type':'application/json','x-aurora-request':'1'},body:JSON.stringify({workspaceId:f.w,operationId:randomUUID(),...x})}:{});
  return {value:await r.json(),status:r.status};
 }
 const d=await status();assert.equal(d.status,200);assert.equal(d.value.peer,null);
 assert.deepEqual(d.value.enabled,{codex:false,qoder:false});assert.equal(d.value.self,'');
 assert.equal((await status({action:'pair',role:'mini',peer:'invalid'})).status,400);
 assert.equal((await status({action:'enable',tool:'codex',enabled:true,confirmedBudget:false})).status,400);
 assert.equal(f.out.length,0);
});

test('EM04/06 uncertain receipt never authorizes retry and unverified mail never launches',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 f.transport.send=async item=>{f.out.push(item);throw Error('lost');};
 const v=await f.call({action:'send',draft,token});
 const t1=v.threads[0]!,e=t1.entries[0]!;
 assert.equal(e.status,'unknown');assert.deepEqual(e.actions,['resolve']);
 await f.call({action:'retry',thread:t1.key,entry:e.key},400);
 await f.call({action:'resolve',thread:t1.key,entry:e.key},400);
 await f.reopen();
 assert.equal(f.out.length,1);assert.equal(f.app.management.collaboration.view(f.w,f.id).currentHandoffId,null);
});

test('EM04 definite refusal can be cancelled without forcing the obsolete version to send',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {MailTransportError}=await import('./legacy-dispatch/agent-mail-transport.ts');
 f.transport.send=async()=>{throw new MailTransportError('auth',true);};
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const v=await f.call({action:'send',draft,token});
 const t1=v.threads[0]!,e=t1.entries[0]!;
 assert.equal(e.status,'failed');assert(e.actions.includes('cancel'));
 const cancelled=await f.call({action:'cancel',thread:t1.key,entry:e.key,message:'尚未提交，不再发原版'});
 assert.equal(cancelled.threads[0]!.entries[0]!.status,'excluded');
 assert.equal(f.app.management.collaboration.view(f.w,f.id).currentHandoffId,null);
 assert.equal(f.out.length,0);
});

test('EM06/09 all quoted content survives and duplicate internet message IDs are not two deliveries',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 const full='【交付】记录\n> 引文内容\n结论';
 f.receive(full);f.inbox.push({...f.inbox[0]!,id:randomUUID()});
 const t1=(await f.call({action:'sync',thread})).threads[0]!;
 assert.equal(t1.entries.length,2);assert.equal(t1.entries[1]!.body,full);
 assert(!t1.entries[1]!.actions.includes('confirm'));
});

test('EM09/10 a stage artifact is ineligible even without task completion',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 for(const body of ['【承接】','【阶段交付】当前实际样本 2 条']){
  f.receive(body);
  const entry=(await f.call({action:'sync',thread})).threads[0]!.entries.at(-1)!;
  await f.call({action:'confirm',thread,entry:entry.key,message:'独立身份已核实'});
 }
 const e=(await f.call()).threads[0]!.entries.at(-1)!;
 assert(e.deliveryId&&e.version);
 const c=f.app.management.collaboration.view(f.w,f.id),a=f.app.management.acceptance;
 assert.equal((await a.context(f.w,f.id,e.deliveryId,e.version)).canAccept,false);
 await assert.rejects(a.write({taskId:f.id,deliveryId:e.deliveryId,version:e.version,workspaceId:f.w,operationId:randomUUID(),
  expectedRevision:c.item.revision,expectedCollaborationRevision:c.revision,decision:'accepted',note:'',completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]}));
});

async function acceptedMail(t:TestContext){
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 async function confirm(body:string,expected=200){
  f.receive(body);
  const e=(await f.call({action:'sync',thread})).threads[0]!.entries.at(-1)!;
  await f.call({action:'confirm',thread,entry:e.key,message:'已核对原发件人与来信'},expected);
 }
 await confirm('【承接】原版');await confirm('【进展】已开始');
 return {...f,thread,confirm};
}

test('EM09 a missing file notice, path or link alone cannot enter acceptance',async t=>{
 const f=await acceptedMail(t);
 for(const text of ['交付见 https://example.org/file','这是通知：报告已经上传，请查收。','文件路径：/tmp/result.csv','结果见附件。','成果已发送，请查收。','请查看 https://example.org/result','[验收报告](https://example.org/r)','文件在 /tmp/result.csv','详见附件 明细.csv','delivery attached']){
  await f.confirm('【交付】'+text,400);
  assert.equal(f.app.management.collaboration.view(f.w,f.id).item.status,'running');
 }
 await f.confirm('【交付】核对完毕，数量合计 42。');
 assert.equal(f.app.management.collaboration.view(f.w,f.id).item.status,'review');
});

test('EM11 a corrected decision invalidates a previously unsent supplement',async t=>{
 const f=await acceptedMail(t);
 await f.confirm('【交付】两组总计 42');
 const {thread,w,id,app}=f;
 const e=(await f.call()).threads[0]!.entries.at(-1)!;
 const a=app.management.acceptance;
 const review=async(decision:'supplement'|'rejected',previousReviewId:string|null)=>{
  const c=app.management.collaboration.view(w,id);
  await a.write({taskId:id,deliveryId:e.deliveryId!,version:e.version!,workspaceId:w,operationId:randomUUID(),
   expectedRevision:c.item.revision,expectedCollaborationRevision:c.revision,decision,note:'补齐分组',completeTask:false,
   previousReviewId,correctionReason:previousReviewId?'原补充要求撤销':null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 };
 await review('supplement',null);
 const {MailTransportError}=await import('./legacy-dispatch/agent-mail-transport.ts');
 const send=f.transport.send;
 f.transport.send=async()=>{throw new MailTransportError('offline',true);};
 const item=(await f.call({action:'reply',thread,entry:e.key,message:'补齐分组'})).threads[0]!.entries.at(-1)!;
 assert(item.actions.includes('retry'));
 f.transport.send=send;
 await review('rejected',a.view(w,id,e.deliveryId!,e.version!).current!.id);
 await f.call({action:'retry',thread,entry:item.key},400);
 assert.equal(f.out.length,1);
 assert.deepEqual((await f.call()).threads[0]!.entries.at(-1)!.actions,[]);
});

test('EM12 same address with another identity cannot reuse old mail or sync permission',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {MailTransportError}=await import('./legacy-dispatch/agent-mail-transport.ts');
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const send=f.transport.send;
 f.transport.send=async()=>{throw new MailTransportError('offline',true);};
 const v=await f.call({action:'send',draft,token}),thread=v.threads[0]!;
 f.transport.send=send;
 await f.call({action:'save',value:{...v.contacts[0],type:'person',github:'different'}},200,false);
 await f.call({action:'retry',thread:thread.key,entry:thread.entries[0]!.key},400);
 assert.equal(f.out.length,0);
 assert.deepEqual((await f.call()).threads[0]!.entries[0]!.actions,['cancel']);
});

test('EM03 a declared required file cannot be omitted, substituted or silently selected',async t=>{
 const f=await fixture(t,'必需文件：首购分组.csv\n'),draft=await f.init();
 const bytes=Buffer.from('A,3\nB,5\n');
 const add=async(name:string)=>(await f.app.contents.save({workspaceId:f.w,operationId:randomUUID(),name,sizeBytes:bytes.length,
  sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/csv',representation:{kind:'original_bytes'}},bytes)).content.id;
 const other=await add('统计口径.csv'),required=await add('首购分组.csv');
 for(const ids of [[],[other]]){
  draft.input!.contentIds=ids;
  await f.call({action:'preview',draft},400);
 }
 assert.equal(f.out.length,0);
 draft.input!.contentIds=[required];
 const p=await f.call<MailPreview>({action:'preview',draft});
 assert.equal(p.files.length,2);assert.equal(p.files[1]!.name,'首购分组.csv');
 assert(!JSON.stringify(p).includes('统计口径'));
 draft.input!.contentIds=[];
 await f.call({action:'send',draft,token:p.token},400);
 assert.equal(f.out.length,0);
});

test('EM04 a bounce is an isolated signal, not a reply, receipt reversal or permission to resend',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 f.receive('【承接】',true);
 Object.assign(f.inbox[0]!,{subject:'退信：'+f.out[0]!.subject,from:'postmaster@example.org'});
 f.receive('【进展】');f.inbox[1]!.subject='退信：无关内容';
 const seen:string[]=[];f.transport.read=async id=>{seen.push(id);return f.inbox.find(m=>m.id===id)!;};
 let downloads=0;f.transport.download=async()=>{downloads++;throw Error();};
 const v=(await f.call({action:'sync',thread})).threads[0]!;
 assert.deepEqual(seen,[f.inbox[0]!.id]);assert.equal(downloads,0);
 assert.equal(v.entries[0]!.status,'sent');assert.equal(v.entries.length,2);
 const e=v.entries[1]!;assert.equal(e.kind,'疑似退信');assert.equal(e.body,'');assert.deepEqual(e.actions,['exclude']);
 await f.call({action:'confirm',thread,entry:e.key,message:'人工确认'},400);
 await f.call({action:'retry',thread,entry:v.entries[0]!.key},400);
 await f.reopen();assert.equal((await f.call({action:'sync',thread})).threads[0]!.entries.length,2);
 assert.equal(f.out.length,1);assert.equal(f.app.management.collaboration.view(f.w,f.id).adoptedHandoffId,null);
});

test('EM06/08 progress 80 ms before acceptance cannot advance the thread after reopen',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 const at=Date.now();
 for(const [body,delta] of [['【承接】',300],['【进展】已开始核对',220]] as const){
  f.receive(body);f.inbox.at(-1)!.time=at+delta;
  const entry=(await f.call({action:'sync',thread})).threads[0]!.entries.at(-1)!;
  await f.call({action:'confirm',thread,entry:entry.key,message:'独立核实合成来源'},delta===300?200:400);
 }
 await f.reopen();
 const v=(await f.call()).threads[0]!;
 assert.equal(v.entries.at(-1)!.status,'check');assert.equal(v.status,'已承接 · 待开始');
 assert.equal(f.app.management.collaboration.view(f.w,f.id).item.status,'queued');
});

test('B05 an uncertain mail submission cannot be reassigned, recorded as sent or retried offline',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 f.transport.send=async item=>{f.out.push(item);throw Error('lost');};
 const before=await f.call({action:'send',draft,token});
 assert.equal(before.threads[0]!.entries[0]!.status,'unknown');
 const actor=f.app.management.collaboration.view(f.w,f.id).actor;
 await f.app.close();
 const core=openCoreStore(f.dataDir);
 try{
  const r=core.forActor(actor),v=r.collaboration.view(f.w,f.id);
  const op={workspaceId:f.w,id:f.id,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
  const handoffId=v.handoffs[0]!.id;
  await assert.rejects(r.collaboration.prepare({...draft.input!,...op,kind:'reassign',predecessorId:handoffId,recipient:'another'}),/MAIL_IN_FLIGHT/);
  await assert.rejects(r.collaboration.fact({...op,handoffId,kind:'sent',evidence:'人工',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''}),/MAIL_IN_FLIGHT/);
  assert.equal(r.operationResult(f.w,op.operationId),null);
  assert.deepEqual(r.collaboration.view(f.w,f.id),v);
 }finally{core.close();}
 await f.reopen();
 const after=await f.call();
 assert.equal(after.threads[0]!.entries[0]!.status,'unknown');
 assert.equal(f.out.length,1);
});

test('Q2 a direct thread larger than one minute resumes without moving lastSync or duplicating replies',async t=>{
 const {MailTransportError}=await import('./legacy-dispatch/agent-mail-transport.ts');
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 for(let i=0;i<9;i++)f.receive('【进展】第'+i+'行');
 const read=f.transport.read;
 let allowance=0;
 f.transport.read=async id=>{
  if(--allowance<0)throw new MailTransportError('throttled');
  return read(id);
 };
 for(let n=1;n<=3;n++){
  allowance=3;
  const value=(await f.call({action:'sync',thread})).threads[0]!;
  assert.equal(value.entries.length,1+3*n);
  assert.equal(!!value.lastSync,n===3);
 }
});

test('Q2 a deferred direct attachment resumes against the original fingerprint',async t=>{
 const {MailTransportError}=await import('./legacy-dispatch/agent-mail-transport.ts');
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 f.receive('【交付】明细',true);
 const download=f.transport.download;
 f.transport.download=async()=>{throw new MailTransportError('throttled');};
 const first=(await f.call({action:'sync',thread})).threads[0]!;
 assert.equal(first.entries.at(-1)!.status,'partial');
 assert(!first.lastSync);
 f.transport.download=download;
 await f.reopen();
 const second=(await f.call({action:'sync',thread})).threads[0]!;
 assert.equal(second.entries.length,2);
 assert.equal(second.entries[1]!.files.length,1);
 assert.equal(second.entries[1]!.status,'check');
});

test('Q2 lost direct receipt resumes six original checks, invalidates changed manifests and never resends',async t=>{
 const {MailTransportError}=await import('./legacy-dispatch/agent-mail-transport.ts');
 const f=await fixture(t),draft=await f.init();
 for(let i=0;i<5;i++){
  const bytes=Buffer.from('test-'+i);
  const {content}=await f.app.contents.save({workspaceId:f.w,operationId:randomUUID(),name:'材料'+i+'.csv',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/csv',representation:{kind:'original_bytes'}},bytes);
  draft.input!.contentIds.push(content.id);
 }
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 f.transport.send=async item=>{f.out.push(item);throw new MailTransportError('unknown');};
 const sent=(await f.call({action:'send',draft,token})).threads[0]!;
 const entry=sent.entries[0]!,m=f.out[0]!;
 assert.equal(entry.status,'unknown');assert.equal(m.files.length,6);
 await f.reopen();
 let left=6;
 const charge=()=>{if(--left<0)throw new MailTransportError('throttled');};
 const reads:string[]=[],attachments=m.files.map((b,i)=>({id:String(i),name:b.name,size:b.bytes.length}));
 f.transport.me=async()=>{charge();return f.from;};
 f.transport.list=async()=>{charge();return [{id:'id',subject:m.subject}];};
 f.transport.read=async id=>{charge();return {id,from:f.from,to:[m.to],subject:m.subject,body:m.body,bodyFormat:'TEXT',messageId:'mock',replyTo:null,time:10,references:[],attachments};};
 f.transport.download=async(_,id)=>{charge();reads.push(id);return m.files[attachments.findIndex(a=>a.id===id)]!.bytes;};
 const resolve={action:'resolve',thread:sent.key,entry:entry.key};
 await f.call(resolve,400);
 attachments[0]!.id='new';left=6;
 await f.call(resolve,400);
 assert.deepEqual(reads,['0','1','2','new','1','2']);
 left=6;
 assert.equal((await f.call(resolve)).threads[0]!.entries[0]!.status,'sent');
 assert.deepEqual(reads.slice(6),['3','4','5']);
 assert.equal(f.out.length,1);
});

test('MF02–04 one-time address is not a grant or a contact, cannot shadow an identity, preview binds sync',async t=>{
 const f=await fixture(t),draft=await f.init();
 draft.contact='';draft.rev=0;
 for(const dest of [f.to,f.from,'a@example.com\nBcc:b@example.org','a@example.org,b@example.org']){
  draft.input!.recipient=dest;
  await f.call({action:'preview',draft},400);
 }
 draft.input!.recipient='guest@example.org';
 const p=await f.call<MailPreview>({action:'preview',draft});
 assert.doesNotMatch(p.body,/首行|【承接】/);
 await f.call({action:'send',draft:{...draft,sync:true},token:p.token},400);
 const thread=(await f.call({action:'send',draft,token:p.token})).threads[0]!;
 assert.equal(thread.sync,false);assert.equal(thread.contact.email,draft.input!.recipient);
 await f.reopen();
 assert.equal((await f.call()).contacts.length,1);
 await f.call({action:'toggle',thread:thread.key,enabled:true});
 await f.call({action:'toggle',thread:thread.key,enabled:false});
 assert.equal(f.out.length,1);await f.verify();
});

test('MF05–08 free replies need explicit evidence, preserve first sentence, lazy originals, no automatic acceptance',async t=>{
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 const next=async()=>{
  const x=(await f.call({action:'sync',thread})).threads[0]!;
  assert(!x.sync);return x.entries.at(-1)!;
 };
 const text='可以，我明天开始。\n\nOn Tuesday wrote:\n> 这是原文';
 f.receive(text);
 const a=await next();
 assert.equal(a.body,text);assert.equal(a.reply?.text,'可以，我明天开始。');
 const cmd={action:'confirm',thread,entry:a.key,message:'已电话核实'};
 await f.call(cmd,400);await f.call({...cmd,meaning:'承接',fingerprint:'changed'},400);
 const accept={...cmd,meaning:'承接',fingerprint:a.fingerprint};
 await f.call({...accept,message:''},400);
 await f.call(accept);await f.call(accept,400);
 f.receive('<p>总计八件。</p><blockquote>旧信</blockquote>',true);
 f.inbox.at(-1)!.bodyFormat='HTML';
 const b=await next();
 assert.equal(b.reply?.text,'总计八件。');assert.equal(b.status,'partial');assert.equal(b.files.length,0);
 const deliver={...cmd,entry:b.key,fingerprint:b.fingerprint,meaning:'交付'};
 await f.call(deliver,400);await f.verify();
 await f.reopen();
 await f.call({action:'recover',thread,entry:b.key,fingerprint:b.fingerprint});
 const done=(await f.call(deliver)).threads[0]!.entries.at(-1)!;
 assert.equal(done.files.length,1);assert.equal(done.kind,'交付');
 assert.equal(f.app.management.collaboration.view(f.w,f.id).item.status,'review');
 assert.equal((await next()).key,done.key);await f.verify();
});

test('MF05–07 auto replies, wrong identities and unsafe HTML cannot advance; notices are not results',async t=>{
 const f=await acceptedMail(t);
 for(const body of ['自动回复：外出','<script>alert(1)</script>','> 仅历史','冒名','已经完成。']){
  f.receive(body);
  if(body.startsWith('<'))f.inbox.at(-1)!.bodyFormat='HTML';
  if(body==='冒名')f.inbox.at(-1)!.from='other@example.org';
 }
 const entries=(await f.call({action:'sync',thread:f.thread})).threads[0]!.entries.slice(3);
 assert.equal(entries.length,5);
 for(const e of entries){
  assert.equal(e.actions.includes('confirm'),e.body==='已经完成。');
  await f.call({action:'confirm',thread:f.thread,entry:e.key,message:'另行确认',meaning:'交付',fingerprint:e.fingerprint},400);
 }
});

test('MF04 24h idle, reopen, shared inbox with disabled thread and toggling the one allowed thread',async t=>{
 const {legacyMarketStore}=await import('./legacy-market-store.ts');
 const {agentMailHost}=await import('./legacy-dispatch/agent-mail-http.ts');
 const f=await fixture(t),draft=await f.init();
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const first=(await f.call({action:'send',draft,token})).threads[0]!;
 const actor=f.app.management.collaboration.view(f.w,f.id).actor;
 f.receive('请问统计时间？');
 await f.app.close();
 const store=legacyMarketStore(f.dataDir),r=store.forActor(actor),records=store.mailForActor(actor);
 const reads:string[]=[];
 let queries=0,watches=0;
 const transport:MailTransport={...f.transport,async watch(signal){
  watches++;await new Promise<void>(resolve=>signal.addEventListener('abort',()=>resolve(),{once:true}));
 },async me(){queries++;return f.from;},async read(id){reads.push(id);return f.transport.read(id);}};
 const host=agentMailHost(r,store.contentsForActor(actor),records,f.w,actor.id,store.rootDir,store.dataDir,{},transport);
 const clock=Date.now;let now=clock();Date.now=()=>now;
 try{
  for(let i=0;i<1440;i++){now+=60000;await host.tick();}
  assert.equal(queries,0);assert.equal(watches,0);
  const disabled=records.threads().find(x=>x.key===first.key)!;
  const allowed=structuredClone(disabled);
  allowed.key=randomUUID();allowed.sync=true;allowed.entries[0]!.subject='另一轮授权';
  records.put(allowed);await host.tick();
  assert(queries>0);assert.equal(watches,1);assert.deepEqual(reads,[]);
  const count=queries;
  records.put({...allowed,sync:false});now+=3600000;
  await host.tick();assert.equal(queries,count);
  assert.equal(records.threads().find(x=>x.key===first.key)!.lastSync,null);
 }finally{Date.now=clock;host.close();store.close();}
});

test('MF06–08 simultaneous decisions, refusal after acceptance, altered originals remain blocked',async t=>{
 const f=await fixture(t),draft=await f.init(),{token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 const latest=async()=>(await f.call({action:'sync',thread})).threads[0]!.entries.at(-1)!;
 f.receive('我可以处理。');const e=await latest();
 const cmd={action:'confirm',thread,entry:e.key,message:'已电话核实',meaning:'承接',fingerprint:e.fingerprint};
 const decisions=await Promise.allSettled([f.call(cmd),f.call(cmd)]);
 assert.equal(decisions.filter(d=>d.status==='fulfilled').length,1);
 assert.equal(f.app.management.collaboration.view(f.w,f.id).facts.filter(x=>x.kind==='accepted').length,1);
 f.receive('现在不方便做。');const later=await latest();
 await f.call({...cmd,entry:later.key,meaning:'婉拒',fingerprint:later.fingerprint},400);
 f.receive('请看表格',true);const attached=await latest();
 const recover={action:'recover',thread,entry:attached.key,fingerprint:attached.fingerprint};
 f.inbox.at(-1)!.attachments[0]!.name='被替换.csv';
 const changed=(await f.call(recover)).threads[0]!;
 assert.equal(changed.entries.at(-1)!.files.length,0);
 assert.equal(changed.entries.at(-1)!.status,'partial');
 await f.call({...cmd,meaning:'交付',entry:attached.key,fingerprint:attached.fingerprint},400);
});

test('MF05–07 plain-text signatures, hesitation and questions are evidence only until confirmation',async t=>{
 const f=await fixture(t),draft=await f.init(),{token}=await f.call<MailPreview>({action:'preview',draft});
 const thread=(await f.call({action:'send',draft,token})).threads[0]!.key;
 const text='不一定能完成，范围包含郊区吗？';
 f.receive(text+'\n-- \n【交付】旧签名');
 const pending=(await f.call({action:'sync',thread})).threads[0]!.entries.at(-1)!;
 assert.equal(pending.reply?.text,text);
 const confirm={action:'confirm',thread,entry:pending.key,message:'已与对方电话确认',fingerprint:pending.fingerprint};
 for(const meaning of ['进展','交付','补交','阶段交付'])await f.call({...confirm,meaning},400);
 const question=(await f.call({...confirm,meaning:'提问'})).threads[0]!;
 assert.equal(question.status,'待答复');
 const v=f.app.management.collaboration.view(f.w,f.id);
 assert.equal(v.requests.at(-1)!.message,text);assert.equal(v.adoptedHandoffId,null);
 await f.verify();
});

test('MF05/07 quoted vendor envelope and signatures are not the reply, notification alone cannot count as a body result',async t=>{
 const f=await acceptedMail(t);
 async function incoming(body:string,html=false){
  f.receive(body);if(html)f.inbox.at(-1)!.bodyFormat='HTML';
  return (await f.call({action:'sync',thread:f.thread})).threads[0]!.entries.at(-1)!;
 }
 const quoted=await incoming('<p>暂时不能承接</p><blockquote><div class="agentbox"><div style="white-space: pre-wrap">可以承接</div></div></blockquote>',true);
 assert.equal(quoted.reply?.text,'暂时不能承接');
 assert(quoted.body.includes('可以承接'));
 const signed=await incoming('<div>请查收</div><div class="gmail_signature">历史结果共 200 例</div>',true);
 assert.equal(signed.reply?.text,'请查收');
 const deliver={action:'confirm',thread:f.thread,meaning:'交付',message:'已电话核实'};
 for(const body of ['这是通知：报告已经上传，请查收。','我已经做完了。','交付见 https://example.org/file','文件路径：/tmp/result.csv','附件见 https://example.org/file','https://example.org/result','成果在 /tmp/example.csv']){
  const e=await incoming(body);
  await f.call({...deliver,entry:e.key,fingerprint:e.fingerprint,bodyVerified:true},400);
 }
 const result=await incoming('回访人数为 120 人。');
 const input={...deliver,entry:result.key,fingerprint:result.fingerprint};
 await f.call(input,400);
 await f.call({...input,bodyVerified:true});
 await f.verify();
});

test('MF02 a new contact cannot steal a one-off update or revive its revoked synchronization',async t=>{
 const f=await fixture(t),draft=await f.init(),m=f.app.management;
 const email='once@example.org';
 draft.contact='';draft.rev=0;draft.sync=true;draft.input!.recipient=email;
 const {token}=await f.call<MailPreview>({action:'preview',draft});
 const first=(await f.call({action:'send',draft,token})).threads[0]!,thread=first.key;
 f.receive('我愿意承接');f.inbox[0]!.from=email;
 const a=(await f.call({action:'sync',thread})).threads[0]!.entries.at(-1)!;
 await f.call({action:'confirm',thread,entry:a.key,meaning:'承接',fingerprint:a.fingerprint,message:'电话核实'});
 const base={workspaceId:f.w,id:f.id},b=m.briefs.view(f.w,f.id);
 const d=m.briefs.saveDraft({...base,operationId:randomUUID(),expectedDraftRevision:b.draft?.revision??0,baseVersion:1,baseTaskRevision:b.item.revision,
  body:'请交付两组数量及汇总，验收时逐行相加。',references:[],reason:'更新验收',providedBy:''});
 m.briefs.save({...base,operationId:randomUUID(),expectedRevision:d.item.revision,expectedVersion:1,draftRevision:d.draft!.revision});
 const v=m.collaboration.view(f.w,f.id);
 const next={...draft,sync:false,input:{...draft.input,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,
  expectedBriefVersion:2,kind:'update',predecessorId:first.handoffId}};
 const save=async(value:MailContact)=>(await f.call({action:'save',value},200,false)).contacts.find(c=>c.email===email)!;
 const contact=await save({...f.value,email,preferred:false,type:'person'});
 await f.call({action:'preview',draft:{...next,contact:contact.key,rev:contact.rev}},400);
 const p=await f.call<MailPreview>({action:'preview',draft:next});
 const disabled=await save({...contact,enabled:false});
 await f.call({action:'preview',draft:next},400);
 await save({...disabled,enabled:true});
 assert.equal((await f.call()).threads[0]!.sync,false);
 await f.call({action:'send',draft:next,token:p.token},400);
 await f.call({action:'preview',draft:next});
 await f.verify();
});

test('MF05–08 a Chinese quoted result is not a legacy delivery; attachment-only replies can be recovered',async t=>{
 const f=await acceptedMail(t);
 f.receive('【交付】已完成。\n12月2日某人写道：\n总计120');
 const sync=async()=>(await f.call({action:'sync',thread:f.thread})).threads[0]!.entries.at(-1)!;
 const quoted=await sync();
 assert(!quoted.actions.includes('confirm'));
 f.receive('On Tue, Alice wrote:\n> 原件',true);
 const e=await sync();
 assert(e.actions.includes('recover'));
 const cmd={thread:f.thread,entry:e.key,fingerprint:e.fingerprint,message:'已电话确认'};
 await f.call({...cmd,action:'recover'});
 await f.call({...cmd,action:'confirm',meaning:'进展'},400);
 await f.call({...cmd,action:'confirm',meaning:'交付'});
 await f.verify();
});
