import {replies} from '../../src/server/dispatch-replies.ts';
import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID,randomBytes} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {accounts} from '../../src/server/dispatch-accounts.ts';
import {mailVault} from '../../src/server/dispatch-vault.ts';
import {submission} from '../../src/server/dispatch-submission.ts';
import {readDispatch} from '../../src/server/dispatch-mime.ts';
import type {Outcome} from '../../src/server/dispatch-deliver.ts';

async function setup(t:TestContext,deliver:(raw:Buffer)=>Promise<Outcome>){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'dispatch-outbox-'))),actor={kind:'local' as const,id:'local:test',name:'test'};
 let db=openWorkspaceStore(dir);
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
 const workspaceId=db.workspace.id,r=()=>db.forActor(actor);
 const memory=new Map<string,string>();
 const vault=mailVault({workspace:workspaceId,actor:actor.id,generation:'test'},async(op,key,value)=>{
  if(op==='add')memory.set(key,value!);
  if(op==='delete')memory.delete(key);
  return memory.get(key)??null;
 });
 const book=()=>accounts(r().dispatchDirectory,'test',vault);
 const add=()=>({workspaceId,expectedRevision:book().read().revision,operationId:randomUUID()});
 const qq=await book().connect(add(),'qq',null,async()=>({email:'me@qq.com',identity:'me@qq.com',read:true,secret:randomBytes(8).toString('hex')}));
 const account=qq.accounts[0]!.id;
 const task=r().createTask({workspaceId,operationId:randomUUID(),name:'游戏试玩',initialBrief:{body:'完成测试。',references:[],providedBy:'私人'}}),id=task.id;
 const view=()=>r().collaboration.view(workspaceId,id);
 const input=()=>({workspaceId,id,expectedRevision:view().item.revision,expectedCollaborationRevision:view().revision,operationId:randomUUID(),kind:'initial' as const,
  predecessorId:null,expectedBriefVersion:1,referenceKeys:[],contentIds:[],note:'请反馈',omitBackground:false,format:'markdown' as const,returnTo:''});
 const api=(allowsMail?:(id:string,to:string,epoch:string)=>boolean)=>submission(r(),book(),{clientId:'',clientSecret:''},to=>to==='reserved@example.com',async i=>deliver(i.raw),allowsMail);
 const request=()=>({packet:input(),to:'other@example.org',account,accountRevision:book().read().revision});
 return {api,request,book,add,view,r,input,id,workspaceId,link:()=>db.linkForActor(actor,r()),reopen(){db.close();db=openWorkspaceStore(dir);}};
}
test('F14 local shortcut expires before confirmation without restricting a manually typed address',async t=>{
 let calls=0,epoch=randomUUID();
 const f=await setup(t,async()=>{calls++;return {state:'accepted'}});
 const api=f.api((id,to,key)=>id===f.id&&to==='other@example.org'&&key===epoch);
 const req={...f.request(),localEpoch:epoch},preview=await api.preview(req);
 epoch=randomUUID();
 await assert.rejects(api.confirm({workspaceId:f.workspaceId,id:f.id,operationId:req.packet.operationId,token:preview.token}),/PREVIEW_EXPIRED/);
 await assert.rejects(api.preview(req),/PREVIEW_EXPIRED/);
 assert.equal(calls,0);assert.equal(f.view().facts.length,0);
 assert.ok(await api.preview(f.request()));
});
test('A05 preview matches submitted bytes, concurrent clicks and lost response record just one acceptance',async t=>{
 let calls=0,raw=Buffer.alloc(0) as Buffer;
 const f=await setup(t,async bytes=>{calls++;raw=bytes;return {state:'accepted'};});
 const api=f.api(),req=f.request(),preview=await api.preview(req);
 assert.equal(calls,0);assert.equal(f.view().facts.length,0);
 const confirmation={workspaceId:f.workspaceId,id:f.id,operationId:req.packet.operationId,token:preview.token};
 const [first]=await Promise.allSettled([api.confirm(confirmation),api.confirm(confirmation)]);
 assert.equal(first.status,'fulfilled');
 assert.equal(calls,1);
 const sent=await readDispatch(raw);
 assert.equal(sent.subject,preview.subject);
 assert.equal(sent.to?.[0]?.address,req.to);
 assert.match(preview.document,/回复原邮件/);
 assert.equal(Buffer.from(sent.attachments[0]!.content as ArrayBuffer).toString(),preview.document);
 assert.equal(f.view().facts[0]?.source,'email');
 assert.equal(f.view().currentHandoffId,req.packet.operationId);
 f.reopen();
 assert.equal((await f.api().confirm(confirmation)).state,'accepted');
 assert.equal(calls,1);assert.equal(f.view().facts.length,1);
});
test('A06 disabled, self, reserved, stale grant, cancelled preview and changed documents never submit',async t=>{
 let calls=0;
 const f=await setup(t,async()=>{calls++;return {state:'accepted'};});
 const api=f.api();
 f.r().dispatchDirectory.saveContact({workspaceId:f.workspaceId,operationId:randomUUID(),value:{key:'',rev:0,name:'停用',email:'off@example.org',enabled:false,note:''}});
 for(const to of ['me@qq.com','OFF@example.org','reserved@example.com','a@first.org,b@second.org'])await assert.rejects(api.preview({...f.request(),to}));
 const req=f.request(),p=await api.preview(req);
 const confirm={workspaceId:f.workspaceId,id:f.id,operationId:req.packet.operationId,token:p.token};
 api.cancel(confirm);await assert.rejects(api.confirm(confirm));
 const next=f.request(),another=await api.preview(next);
 await f.book().disconnect(f.add(),req.account);
 await assert.rejects(api.confirm({...confirm,operationId:next.packet.operationId,token:another.token}));
 assert.equal(calls,0);assert.equal(f.view().facts.length,0);
});
test('A13 unknown after transport prevents another email or manual transfer across restarts',async t=>{
 let calls=0;
 const f=await setup(t,async()=>{calls++;throw Error('lost');});
 const api=f.api(),req=f.request(),preview=await api.preview(req);
 const confirm={workspaceId:f.workspaceId,id:f.id,operationId:req.packet.operationId,token:preview.token};
 assert.equal((await api.confirm(confirm)).state,'unknown');
 f.reopen();
 assert.equal((await f.api().confirm(confirm)).state,'unknown');
 await assert.rejects(f.api().preview(f.request()),/MAIL_IN_FLIGHT/);
 await assert.rejects(f.r().mailCollaboration.dispatch.prepare(f.input()),/MAIL_IN_FLIGHT/);
 assert.equal(calls,1);assert.equal(f.view().facts.length,0);
});
test('A13 only explicit confirmation of receipt settles an unknown attempt; never submits again',async t=>{
 let calls=0;
 const f=await setup(t,async()=>{calls++;return {state:'unknown'};});
 const api=f.api(),req=f.request(),preview=await api.preview(req);
 const confirm={workspaceId:f.workspaceId,id:f.id,operationId:req.packet.operationId,token:preview.token};
 await api.confirm(confirm);f.reopen();
 assert.throws(()=>f.api().received(f.workspaceId,f.id,confirm.operationId,false));
 assert.equal(f.view().facts.length,0);
 const settled=f.api().received(f.workspaceId,f.id,confirm.operationId,true);
 assert.throws(()=>f.api().notSubmitted(f.workspaceId,f.id,confirm.operationId,true,'服务商核实未受理'));
 assert.equal(settled.registered,true);assert.equal(settled.manual,true);
 assert.match(f.view().facts[0]!.evidence,/人工核实/);
 assert.equal(f.view().facts[0]!.source,'manual');
 assert.equal((await f.api().confirm(confirm)).registered,true);
 assert.equal(calls,1);assert.equal(f.view().facts.length,1);
});
test('A13 rejection never records a sent fact; rate limit survives reopening',async t=>{
 const f=await setup(t,async()=>({state:'rejected',retrySeconds:90}));
 const api=f.api(),req=f.request(),preview=await api.preview(req);
 const confirm={workspaceId:f.workspaceId,id:f.id,operationId:req.packet.operationId,token:preview.token};
 assert.equal((await api.confirm(confirm)).state,'rejected');
 assert.equal(f.view().facts.length,0);
 f.reopen();
 await assert.rejects(f.api().preview(f.request()),/RATE_LIMIT/);
 assert.ok(await f.r().mailCollaboration.dispatch.prepare(f.input()));
});
test('A04 A12 only an explicit check reaches the original mailbox, shared clicks and stale grants cannot add facts',async t=>{
 const f=await setup(t,async()=>({state:'accepted'}));
 const service=f.api(),req=f.request(),preview=await service.preview(req);
 const operationId=req.packet.operationId;
 await service.confirm({workspaceId:f.workspaceId,id:f.id,operationId,token:preview.token});
 let calls=0,mode='normal';
 const inbox=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(c,rounds)=>{
  calls++;
  assert.equal(c.entry.id,req.account);assert.equal(rounds.length,1);
  if(mode==='limit')throw Error('RATE_LIMIT');
  if(mode==='revoke')await f.book().disconnect(f.add(),req.account);
  const r=rounds[0]!;
  return {items:[{key:'m',from:r.to,to:[r.from],subject:'Re: '+r.subject,messageId:'<reply@example.org>',references:[r.messageId],
   at:new Date().toISOString(),thread:'',automatic:false,junk:false}],partial:false};
 });
 assert.equal(calls,0);
 await assert.rejects(inbox.check(randomUUID()));
 const [global,task]=await Promise.all([inbox.check(f.workspaceId),inbox.check(f.workspaceId,f.id)]);
 assert.equal(calls,1);
 assert.deepEqual(global.results,task.results);
 assert.equal(global.results[0]?.items[0]?.matched,true);
 assert.equal(global.results[0]?.items[0]?.operation,operationId);
 mode='limit';
 assert.equal((await inbox.check(f.workspaceId)).results[0]?.state,'limited');
 mode='revoke';
 const stale=(await inbox.check(f.workspaceId)).results[0]!;
 assert.equal(stale.state,'authorization');assert.equal(stale.items.length,0);
 await f.book().connect(f.add(),'qq',null,async()=>({email:'me@qq.com',identity:'me@qq.com',read:true,secret:randomBytes(8).toString('hex')}));
 assert.equal((await inbox.check(f.workspaceId)).results[0]?.state,'authorization');
 assert.equal(calls,3);assert.equal(f.view().facts.length,1);
});

test('E08 closing a check stops its own scan but leaves an active shared check intact',async t=>{
 const f=await setup(t,async()=>({state:'accepted'}));
 const service=f.api(),req=f.request(),preview=await service.preview(req);
 await service.confirm({workspaceId:f.workspaceId,id:f.id,operationId:req.packet.operationId,token:preview.token});
 for(const shared of [true,false]){
  let start!:()=>void,release!:()=>void;
  const started=new Promise<void>(r=>{start=r;}),finish=new Promise<void>(r=>{release=r;}),cancel=new AbortController();
  let calls=0,completed=0;
  const inbox=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_c,_rounds,_client,valid,signal)=>{
   calls++;start();
   await finish;
   assert.equal(signal.aborted,!shared);
   valid();completed++;
   return {items:[],partial:false};
  });
  const first=inbox.check(f.workspaceId,undefined,cancel.signal);
  await started;
  const second=shared?inbox.check(f.workspaceId,f.id):undefined;
  cancel.abort();release();
  await assert.rejects(first,{name:'AbortError'});
  if(second)assert.equal((await second).results[0]?.state,'checked');
  assert.equal(calls,1);assert.equal(completed,shared?1:0);
 }
});

test('A09 A10 spam requires independent verification, correction is durable and never updates task facts',async t=>{
 const f=await setup(t,async()=>({state:'accepted'}));
 const api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 let reads=0,changed=false,moved=false;
 const create=()=>replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_c,rounds)=>{
  const r=rounds[0]!;
  return {partial:false,items:[{key:moved?'new-folder-uid':'unchanged-provider-uid',from:r.to,to:[r.from],at:r.at,junk:!moved,automatic:false,
   thread:'',messageId:changed?'<altered@example.org>':'<reply@example.org>',subject:'Re: '+r.subject,references:[r.messageId]}]};
 },async(_c,h)=>{
  reads++;
  return Buffer.from('From: '+h.from+'\r\nTo: '+h.to[0]+'\r\nSubject: '+h.subject+'\r\nMessage-ID: '+h.messageId+
   '\r\nIn-Reply-To: '+h.references[0]+'\r\n\r\nTest content');
 });
 let box=create();
 const inspect=async()=> (await box.check(workspaceId,id)).results[0]!.items[0]!;
 const {key}=await inspect();
 const input={workspaceId,roundId,key,operationId:randomUUID(),action:'link' as const,verified:true,reason:'',expectedRevision:0};
 const read=()=>box.original(workspaceId,id,roundId,key);
 await assert.rejects(read);
 assert.throws(()=>box.review(id,{...input,verified:false}));
 assert.throws(()=>box.review(id,{...input,roundId:randomUUID()}));
 assert.throws(()=>box.review(randomUUID(),input));
 const linked=box.review(id,input);
 assert.equal(linked.review?.action,'link');assert.equal(linked.review?.revision,1);
 assert.deepEqual(box.review(id,input),linked);
 assert.equal(reads,0);
 assert.match((await read()).text,/Test content/);
 const exclude={...input,action:'exclude' as const,operationId:randomUUID(),verified:false,expectedRevision:1};
 assert.throws(()=>box.review(id,exclude));
 assert.throws(()=>box.review(id,{...exclude,expectedRevision:0,reason:'stale'}));
 const excluded=box.review(id,{...exclude,reason:'wrong task'});
 assert.equal(excluded.review?.revision,2);
 await assert.rejects(read);
 f.reopen();box=create();
 assert.equal((await inspect()).review?.action,'exclude');
 await assert.rejects(read);
 moved=true;
 const movedHint=await inspect();
 assert.notEqual(movedHint.key,key);assert.equal(movedHint.matched,false);
 assert.match(movedHint.reason,/跨目录/);
 await assert.rejects(box.original(workspaceId,id,roundId,movedHint.key));
 assert.throws(()=>box.review(id,{...input,operationId:randomUUID(),expectedRevision:2,reason:'stale selection'}));
 moved=false;assert.equal((await inspect()).review?.action,'exclude');
 const relink={...input,operationId:randomUUID(),expectedRevision:2,reason:'verified again'};
 assert.equal(box.review(id,relink).review?.revision,3);
 changed=true;
 const conflict=await inspect();
 assert.equal(conflict.matched,false);await assert.rejects(read);
 assert.equal(f.view().facts.length,1);assert.equal(reads,1);
});

test('A12 archive binds bytes, supports offline per-part recovery, same names and no duplicated content',async t=>{
 const {createTransport}=await import('nodemailer');
 const f=await setup(t,async()=>({state:'accepted'}));
 const api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const parent=f.r().dispatchDirectory.sends(workspaceId,id)[0]!.intent.messageId;
 const mid='<receipt@example.org>';
 const message=async(text:string)=>{
  const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({from:req.to,to:p.from,messageId:mid,subject:'Re: '+p.subject,
   inReplyTo:parent,text,attachments:[{filename:'result.txt',content:'first'},{filename:'result.txt',content:'second'},{filename:'unsafe.sh',content:'unsafe'}]});
  assert.ok(Buffer.isBuffer(message));return message;
 };
 const raw=await message('delivered'),other=await message('different');
 let reads=0,change=false,uid='one';
 const make=()=>replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_c,rounds)=>{
  const r=rounds[0]!;
  return {partial:false,items:[{key:uid,from:r.to,to:[r.from],at:r.at,junk:false,automatic:false,
   thread:'',messageId:mid,subject:'Re: '+r.subject,references:[parent]}]};
 },async()=>{reads++;return change?other:raw;});
 let box=make();
 const {key}=(await box.check(workspaceId,id)).results[0]!.items[0]!;
 const original=await box.original(workspaceId,id,roundId,key);
 const keep=()=>box.save(workspaceId,id,roundId,key,original.digest);
 change=true;await assert.rejects(keep());assert.equal(box.saved(workspaceId,id).length,0);
 change=false;
 const [one,two]=await Promise.all([keep(),keep()]);
 assert.deepEqual(one,two);assert.equal(box.saved(workspaceId,id).length,1);
 const receive=(part:number)=>box.part(workspaceId,id,key,part,original.digest);
 const file=await receive(1);
 assert.equal(file.files[0]?.size,5);assert.ok(file.files[0]?.contentId);
 assert.equal(file.files[1]?.contentId,undefined);
 await assert.rejects(receive(3));await assert.rejects(receive(0));
 await assert.rejects(box.part(workspaceId,randomUUID(),key,2,original.digest));
 await assert.rejects(box.part(workspaceId,id,key,2,'0'.repeat(64)));
 const before=reads;
 f.reopen();box=make();uid='uidvalidity-2';
 const moved=(await box.check(workspaceId,id)).results[0]!.items[0]!;
 assert.notEqual(moved.key,key);assert.equal(moved.matched,false);assert.match(moved.reason,/跨目录/);
 await assert.rejects(box.original(workspaceId,id,roundId,moved.key));
 assert.equal(box.saved(workspaceId,id).length,1);
 await f.book().disconnect(f.add(),req.account);
 f.reopen();box=make();
 const stored=await box.stored(workspaceId,id,key);
 assert.equal(stored.text.trim(),'delivered');assert.equal(stored.files[0]?.contentId,file.files[0]?.contentId);
 const [fixed,again]=await Promise.all([receive(2),receive(2)]);
 assert.deepEqual(fixed,again);assert.ok(fixed.files[1]?.contentId);
 assert.notEqual(fixed.files[0]?.contentId,fixed.files[1]?.contentId);
 assert.equal(fixed.files[0]?.contentId,file.files[0]?.contentId);
 assert.equal(f.view().facts.length,1);assert.equal(reads,before);
});

for(const mixed of [false,true])test('A11 first delivery records separate acceptance and adoption, resumes after interruption and never invents a start, mixed='+mixed,async t=>{
 const {feedback}=await import('../../src/server/dispatch-feedback.ts');
 const {createTransport}=await import('nodemailer');
 const f=await setup(t,async()=>({state:'accepted'}));
 const api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const parent=f.r().dispatchDirectory.sends(workspaceId,id)[0]!.intent.messageId;
 const mid='<first@example.org>';
 const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({from:req.to,to:p.from,messageId:mid,subject:'Re: '+p.subject,
  inReplyTo:parent,text:'确认承接并采用 v1。交付的试玩记录见附件。',attachments:[{filename:'result.txt',content:'first'}]});
 assert.ok(Buffer.isBuffer(message));
 const inbox=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_cred,[r])=>({partial:false,
  items:[{key:'first',from:r!.to,to:[r!.from],at:r!.at,junk:false,automatic:false,thread:'',messageId:mid,subject:'Re: '+r!.subject,references:[parent]}]}),async()=>message);
 const {key}=(await inbox.check(workspaceId,id)).results[0]!.items[0]!;
 const {digest}=await inbox.original(workspaceId,id,roundId,key);
 await inbox.save(workspaceId,id,roundId,key,digest);
 const external={url:'https://github.com/example/puzzle/pull/18',revision:'a'.repeat(40),description:'网页与说明',evidence:'按说明核对测试记录',accessible:true as const,permitted:true as const};
 const input={workspaceId,key,digest,roundId,action:'final' as const,verified:true,body:false,...(mixed?{external}:{})};
 const apply=()=>feedback(f.r(),id,input);
 await assert.rejects(feedback(f.r(),id,{...input,verified:false}));
 await assert.rejects(feedback(f.r(),id,{...input,roundId:randomUUID()}));
 await assert.rejects(apply());
 assert.equal(f.view().facts.length,1);
 await inbox.part(workspaceId,id,key,1,digest);
 if(mixed){
  await assert.rejects(feedback(f.r(),id,{...input,external:{...external,revision:'main'}}));
  assert.equal(f.view().facts.length,1);
 }
 const root=f.r();
 await assert.rejects(feedback({...root,deliveries:{...root.deliveries,receive:async()=>{throw Error('interrupted');}}},id,input),/interrupted/);
 assert.deepEqual(f.view().facts.map(x=>x.kind),['sent','accepted','adopted']);
 f.reopen();
 const [done,again]=await Promise.all([apply(),apply()]);
 assert.deepEqual(done,again);
 assert.equal(f.view().facts.length,3);
 assert.ok(f.view().facts.every(x=>x.source==='email'));
 assert.equal(f.view().handoffs[0]?.state.started,false);
 assert.equal(f.view().item.status,'review');
 const list=f.r().deliveries.list(workspaceId,id);
 assert.equal(list.deliveries.length,1);assert.equal(list.deliveries[0]?.handoffId,roundId);
 assert.equal(list.deliveries[0]?.source.author,req.to);assert.equal(list.deliveries[0]?.source.occurredAt,null);
 assert.equal(list.deliveries[0]?.review,null);
 const detail=await f.r().deliveries.detail(workspaceId,id,list.deliveries[0]!.id,1);
 assert.equal(detail.completeOriginal,true);
 assert.equal(detail.acceptanceBasis,mixed?'mixed':undefined);
 if(mixed)await assert.rejects(feedback(f.r(),id,{...input,external:{...external,revision:'b'.repeat(40)}}));
 await assert.rejects(feedback(f.r(),id,{...input,action:'declined'}));
});

test('A15 mail supplement requires the exact open gap, adds one version, keeps the prior original and survives reopen',async t=>{
 const {feedback}=await import('../../src/server/dispatch-feedback.ts');
 const {createTransport}=await import('nodemailer');
 const f=await setup(t,async()=>({state:'accepted'})),api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const parent=f.r().dispatchDirectory.sends(workspaceId,id)[0]!.intent.messageId;
 async function save(label:string){
  const mid='<'+label+'@example.org>';
  const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({from:req.to,to:p.from,messageId:mid,subject:'Re: '+p.subject,
   inReplyTo:parent,text:'完整试玩记录。三种尺寸均已通过。测试版本 '+label});
  assert.ok(Buffer.isBuffer(message));
  const inbox=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_cred,[r])=>({partial:false,
   items:[{key:label,from:r!.to,to:[r!.from],at:r!.at,junk:false,automatic:false,thread:'',messageId:mid,subject:'Re: '+r!.subject,references:[parent]}]}),async()=>message);
  const {key}=(await inbox.check(workspaceId,id)).results[0]!.items[0]!;
  const {digest}=await inbox.original(workspaceId,id,roundId,key);
  await inbox.save(workspaceId,id,roundId,key,digest);
  return {workspaceId,key,digest,roundId,action:'final' as const,verified:true,body:true};
 }
 const notified:number[]=[];let commands=f.r();
 commands.deliveries.observeReceipts(receipt=>notified.push(receipt.delivery.version));
 const initial=await save('original');
 const from=f.view().item.revision;
 const receipt=await feedback(commands,id,initial),deliveryId=receipt.delivery!;
 assert.deepEqual(receipt.taskRevisions,{from,to:f.view().item.revision});
 const before=f.r().deliveries.metadata(workspaceId,id,deliveryId,1);
 const {gap,communication}=await f.r().acceptance.write({workspaceId,operationId:randomUUID(),taskId:id,deliveryId,version:1,
  expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision,decision:'supplement',note:'请补充测试环境',
  completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 assert.ok(gap);assert.equal(communication,null);
 const second=await save('supplement');
 const response={gapId:gap.id,deliveryId,version:1};
 const apply=(ref=response)=>feedback(commands,id,{...second,response:ref});
 await assert.rejects(apply({...response,gapId:randomUUID()}));
 await assert.rejects(apply({...response,version:2}));
 assert.equal((await apply()).delivery,deliveryId);
 assert.deepEqual(notified,[1,2]);
 assert.equal((await apply()).delivery,deliveryId);
 assert.deepEqual(notified,[1,2],'reading the original result must not schedule another check');
 f.reopen();commands=f.r();assert.equal((await apply()).delivery,deliveryId);
 await assert.rejects(feedback(f.r(),id,second));
 const r=f.r(),versions=r.deliveries.list(workspaceId,id).deliveries;
 assert.equal(versions.length,2);
 assert.deepEqual(versions.find(v=>v.version===2)?.response,response);
 assert.deepEqual(r.deliveries.metadata(workspaceId,id,deliveryId,1),before);
 const review=r.acceptance.view(workspaceId,id,deliveryId,1);
 assert.equal(review.responses.length,1);assert.equal(review.communications.length,0);
 const late=await save('duplicate');
 await assert.rejects(feedback(f.r(),id,{...late,response}));
 assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,2);
});

for(const state of ['rejected','unknown','accepted'] as const)test('A15 supplement only replies to the exact original, retries only rejected delivery, '+state,async t=>{
 const messages:Buffer[]=[];
 const f=await setup(t,async raw=>{
  messages.push(raw);
  return {state:messages.length===2?state:'accepted'};
 });
 const api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const r=f.r();
 const basis=()=>({workspaceId,id,operationId:randomUUID(),expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision});
 for(const kind of ['accepted','adopted'] as const)await r.mailCollaboration.dispatch.feedbackFact({...basis(),kind,handoffId:roundId,evidence:'收到承接及采用答复',occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''});
 const url='https://github.com/example/puzzle/pull/1';
 const result=await r.deliveries.receive({workspaceId,operationId:randomUUID(),taskId:id,expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision,
  basis:{kind:'handoff',handoffId:roundId},kind:'final',title:'游戏',source:{author:req.to,occurredAt:null},summary:'',done:'',notDone:'',limits:'',evidence:'',
  materials:[{kind:'link',name:'外部成果',url,required:false}],replaces:null,external:{url,revision:'a'.repeat(40),description:'运行说明',evidence:'核对网页',accessible:true,permitted:true}});
 const deliveryId=result.delivery.id,note='请补充手机端测试说明。';
 const {gap}=await r.acceptance.write({workspaceId,operationId:randomUUID(),taskId:id,deliveryId,version:1,expectedRevision:f.view().item.revision,
  expectedCollaborationRevision:f.view().revision,decision:'supplement',note,completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 assert.ok(gap);
 const target=api.gap.target(workspaceId,id,roundId)!;
 assert.equal(target.to,req.to);assert.equal(target.from,p.from);
 const input={workspaceId,id,operationId:randomUUID(),deliveryId,version:1,note,gapId:gap.id,target,previous:null,
  ...(state==='accepted'?{message:'请追加手机端测试说明，谢谢。'}:{})};
 await assert.rejects(api.gap.send({...input,message:'【内部背景】仅内部讨论'}));
 await assert.rejects(api.gap.send({...input,message:' '}));
 await assert.rejects(api.gap.send({...input,note:'另一个要求'}));
 await assert.rejects(api.gap.send({...input,target:{...target,to:'new@example.org'}}));
 await assert.rejects(api.gap.send({...input,gapId:randomUUID()}));
 assert.equal(messages.length,1);
 const responses=await Promise.allSettled([api.gap.send(input),api.gap.send(input)]);
 assert.ok(responses.some(r=>r.status==='fulfilled'&&r.value.state===state));
 assert.equal(messages.length,2);
 const parent=await readDispatch(messages[0]!),reply=await readDispatch(messages[1]!);
 assert.equal(reply.inReplyTo,parent.messageId);assert.ok(reply.references?.includes(parent.messageId!));
 assert.equal(reply.attachments.length,0);assert.equal(reply.to?.[0]?.address,req.to);assert.equal(reply.subject,'Re: '+p.subject);
 assert.ok(reply.text?.includes(input.message??note));assert.ok(!reply.text?.includes('私人'));
 assert.equal(r.acceptance.view(workspaceId,id,deliveryId,1).current?.note,note);
 await assert.rejects(api.gap.send({...input,message:'相同操作不允许改写'}));
 f.reopen();
 const next=f.api().gap;
 assert.equal(next.status(workspaceId,id,gap.id)?.state,state);
 assert.equal((await next.send(input)).state,state);
 await assert.rejects(next.send({...input,operationId:randomUUID()}));
 const retry={...input,operationId:randomUUID(),previous:input.operationId};
 if(state==='rejected')assert.equal((await next.send(retry)).state,'accepted');
 else await assert.rejects(next.send(retry));
 assert.equal(messages.length,state==='rejected'?3:2);
 const view=f.r().acceptance.view(workspaceId,id,deliveryId,1);
 assert.equal(view.history.length,1);assert.equal(view.gaps.length,1);
 assert.equal(view.responses.length,0);assert.equal(view.communications.length,0);
});

test('A13 pending and ambiguous submission cannot turn into local completion or first Case association, rejection releases the hold',async t=>{
 for(const outcome of ['unknown','rejected'] as const){
  let release!:()=>void,started!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;}),entered=new Promise<void>(resolve=>{started=resolve;});
  const f=await setup(t,async()=>{started();await gate;return {state:outcome};});
  const api=f.api(),req=f.request(),p=await api.preview(req),{id,workspaceId:w}=f;
  function verify(held:boolean){
   const r=f.r();
   assert.equal(r.tasks.detail(w,id).canAssociate,!held);
   assert.equal(r.selfCompletions.view(w,id).qualification,held?'external_trace':'known_local');
   if(held)assert.throws(()=>r.selfCompletions.write({workspaceId:w,taskId:id,expectedRevision:f.view().item.revision,operationId:randomUUID(),action:'complete',note:'不能跳过结果核对'}));
  }
  verify(false);
  const pending=api.confirm({workspaceId:w,id,operationId:req.packet.operationId,token:p.token});
  await entered;
  try{verify(true);assert.throws(()=>api.notSubmitted(w,id,p.operationId,true,'服务商核实未受理'));}finally{release();await pending;}
  f.reopen();verify(outcome!=='rejected');
 }
});

test('A15 a verified reply may adopt a proposed email update only while the same predecessor is active',async t=>{
 const {feedback}=await import('../../src/server/dispatch-feedback.ts');
 const {createTransport}=await import('nodemailer');
 let count=0;
 const f=await setup(t,async()=>{count++;return {state:'accepted'};});
 const {workspaceId,id}=f,api=f.api(),req=f.request();
 const first=await api.preview(req);
 const confirm=(p:typeof first)=>api.confirm({workspaceId,id,operationId:p.operationId,token:p.token});
 assert((await confirm(first)).registered);
 const r=f.r(),before=r.briefs.view(workspaceId,id);
 const draft=r.briefs.saveDraft({workspaceId,id,operationId:randomUUID(),expectedDraftRevision:0,baseVersion:1,
  baseTaskRevision:before.item.revision,body:'新增键盘操作测试。',references:[],reason:'新增要求',providedBy:''});
 r.briefs.save({workspaceId,id,operationId:randomUUID(),expectedRevision:before.item.revision,expectedVersion:1,draftRevision:draft.draft!.revision});
 const next={...f.request(),packet:{...f.input(),kind:'update' as const,predecessorId:first.operationId,expectedBriefVersion:2}};
 await assert.rejects(api.preview({...next,to:'another@example.org'}),/RECIPIENT/);
 const update=await api.preview(next),roundId=update.operationId;
 assert((await confirm(update)).registered);
 assert.equal(count,2);assert.equal(f.view().currentHandoffId,first.operationId);
 const parent=r.dispatchDirectory.sends(workspaceId,id,roundId)[0]!.intent.messageId;
 const mid='<version2@example.org>';
 const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({
  from:req.to,to:update.from,messageId:mid,subject:'Re: '+update.subject,inReplyTo:parent,text:'确认采用新版 v2。'});
 assert.ok(Buffer.isBuffer(message));
 const inbox=replies(r,f.book(),{clientId:'',clientSecret:''},async(_cred,rounds)=>{
  const v=rounds.find(row=>row.operation===roundId)!;
  return {partial:false,items:[{key:'version2',from:v.to,to:[v.from],at:v.at,junk:false,automatic:false,thread:'',
   messageId:mid,subject:'Re: '+v.subject,references:[parent]}]};
 },async()=>message);
 const hint=(await inbox.check(workspaceId,id)).results[0]!.items[0]!;
 assert.equal(hint.operation,roundId);
 const {key}=hint,{digest}=await inbox.original(workspaceId,id,roundId,key);
 await inbox.save(workspaceId,id,roundId,key,digest);
 const input={workspaceId,key,digest,roundId,action:'accepted' as const,verified:true,body:false};
 await assert.rejects(feedback(r,id,{...input,verified:false}));
 await assert.rejects(feedback(r,id,{...input,action:'started'}));
 assert.equal(f.view().currentHandoffId,first.operationId);
 await feedback(r,id,input);
 f.reopen();await feedback(f.r(),id,input);
 assert.equal(f.view().currentHandoffId,roundId);assert.equal(f.view().adoptedHandoffId,roundId);
 assert.equal(f.view().handoffs[0]!.state.external,'superseded');
 assert.deepEqual(f.view().facts.map(x=>x.kind),['sent','sent','adopted']);
 assert.equal(count,2);
});

for(const received of [true,false])test('A11 undelivered mail preserves the accepted receipt and requires explicit withdrawal before correction, received='+received,async t=>{
 let calls=0;
 const f=await setup(t,async()=>{calls++;return {state:'accepted',reference:'original'};});
 const api=f.api(),req=f.request(),p=await api.preview(req),{id,workspaceId}=f;
 const confirmation={workspaceId,id,operationId:p.operationId,token:p.token};
 assert((await api.confirm(confirmation)).registered);
 const base=()=>({id,workspaceId,operationId:randomUUID(),handoffId:p.operationId,expectedRevision:f.view().item.revision,
  expectedCollaborationRevision:f.view().revision,materialsProvided:false,priorStateBasis:'',occurredAt:null});
 const command=()=>({...base(),kind:'withdrawn' as const,undelivered:true as const,evidence:'收件方已确认地址不存在',rightsDisposition:'核实无人接收，撤回此委托'});
 if(received)await f.r().collaboration.fact({...base(),kind:'received',evidence:'已确认收到',rightsDisposition:''});
 const before=f.view();
 await assert.rejects(f.r().collaboration.fact({...command(),evidence:' '}));
 await assert.rejects(f.r().collaboration.fact({...command(),kind:'progress'}));
 assert.deepEqual(f.view(),before);
 if(received){
  await assert.rejects(f.r().collaboration.fact(command()),/HANDOFF_CONFLICT/);
  assert.deepEqual(f.view(),before);return;
 }
 const input=command(),withdrawn=await f.r().collaboration.fact(input);
 f.reopen();
 assert.deepEqual(await f.r().collaboration.fact(input),withdrawn);
 assert.equal(f.view().facts[1]?.undelivered,true);
 assert.equal(f.view().currentHandoffId,null);
 const original=await f.api().confirm(confirmation);
 assert.equal(original.reference,'original');assert.equal(original.state,'accepted');
 const corrected={...f.request(),to:'new@example.org',packet:{...f.input(),kind:'reassign' as const,predecessorId:p.operationId}};
 const next=await f.api().preview(corrected);
 assert.notEqual(next.operationId,p.operationId);assert.equal(next.to,corrected.to);
 assert.equal(calls,1);
});

for(const kind of ['stop','withdraw','clarification'] as const)test('S04 original message only, no implied confirmation: '+kind,async t=>{
 const messages:Buffer[]=[];
 const state=kind==='withdraw'?'unknown':kind==='clarification'?'rejected':'accepted';
 const f=await setup(t,async raw=>{messages.push(raw);return {state:messages.length===2?state:'accepted'};});
 const api=f.api(),req=f.request(),p=await api.preview(req),{workspaceId,id}=f,round=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:round,token:p.token});
 const base=()=>({workspaceId,id,operationId:randomUUID(),expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision});
 if(kind==='stop')await f.r().mailCollaboration.dispatch.feedbackFact({...base(),kind:'accepted',handoffId:round,evidence:'承接',occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''});
 const note=kind==='stop'?'请停止并告知结果':kind==='withdraw'?'请撤回':'请说明进度';
 const requestId=f.r().collaboration.request({...base(),handoffId:round,kind,message:note,waitingFor:'external',sent:false}).recordId;
 const target=api.gap.requestTarget(workspaceId,id,requestId)!;
 assert.equal(target.round,round);assert.equal(target.to,req.to);assert.equal(target.from,p.from);
 const input={workspaceId,id,operationId:randomUUID(),requestId,note,target,previous:null};
 await assert.rejects(api.gap.send({...input,note:'其他要求'}));
 await assert.rejects(api.gap.send({...input,target:{...target,to:'other2@example.org'}}));
 await assert.rejects(api.gap.send({...input,target:{...target,round:randomUUID()}}));
 const both=await Promise.allSettled([api.gap.send(input),api.gap.send(input)]);
 assert.ok(both.some(x=>x.status==='fulfilled'&&x.value.state===state));
 assert.equal(messages.length,2);
 const parent=await readDispatch(messages[0]!),reply=await readDispatch(messages[1]!);
 assert.equal(reply.inReplyTo,parent.messageId);assert.ok(reply.references?.includes(parent.messageId!));
 assert.equal(reply.attachments.length,0);assert.equal(reply.to?.[0]?.address,req.to);assert.equal(reply.subject,'Re: '+p.subject);
 assert.equal(reply.text?.trim(),note);
 f.reopen();
 const again=f.api().gap;
 assert.equal((await again.send(input)).state,state);
 assert.equal(f.view().requests[0]?.email?.state,state);
 assert.equal(f.view().requests[0]?.state,state==='accepted'?'sent':'prepared');
 assert.equal(f.view().currentHandoffId,round);
 assert.equal(f.view().handoffs[0]?.state.external,kind==='stop'?'accepted':'sent');
 const retry={...input,operationId:randomUUID(),previous:input.operationId};
 if(state==='rejected')assert.equal((await again.send(retry)).state,'accepted');
 else await assert.rejects(again.send(retry));
 assert.throws(()=>f.r().collaboration.updateRequest({...base(),requestId,action:'cancel',response:'',occurredAt:null}));
 if(state==='unknown'){
  const verify={...base(),requestId,action:'sent' as const,response:'',occurredAt:null};
  assert.throws(()=>f.r().collaboration.updateRequest(verify));
  f.r().collaboration.updateRequest({...verify,response:'人工核实原信已送达'});
  assert.equal(f.view().requests[0]?.state,'sent');
  assert.equal(f.view().requests[0]?.email?.state,'unknown');
  await assert.rejects(again.send(retry));
 }
 if(kind==='stop'){
  f.r().collaboration.updateRequest({...base(),requestId,action:'answer',response:'收到',occurredAt:null});
  assert.equal(f.view().requests[0]?.state,'answered');
  assert.equal(f.view().handoffs[0]?.state.external,'accepted');
 }
});

for(const mode of ['verified','thread','redirect'] as const)test('S04 archived reply ties clarification to the delivered parent, '+mode,async t=>{
 const {createTransport}=await import('nodemailer');
 const messages:Buffer[]=[];
 const thread=mode==='thread'?'thread-1':'';
 const f=await setup(t,async raw=>{messages.push(raw);return {state:'accepted',thread};});
 const {workspaceId,id}=f,api=f.api(),req=f.request(),p=await api.preview(req),roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const note='请确认范围';
 const requestId=f.r().collaboration.request({workspaceId,id,operationId:randomUUID(),expectedRevision:f.view().item.revision,
  expectedCollaborationRevision:f.view().revision,handoffId:roundId,kind:'clarification',message:note,waitingFor:'external',sent:false}).recordId;
 const before=api.gap.requestTarget(workspaceId,id,requestId)!;
 const delivered='<different-parent@example.org>',mid='<response@example.org>',subject='Re: '+p.subject;
 const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({
  from:req.to,to:p.from,messageId:mid,subject,inReplyTo:delivered,references:[delivered],text:'请确认细节。',
  ...(mode==='redirect'?{replyTo:'outside@example.org'}:{})});
 assert.ok(Buffer.isBuffer(message));
 const inbox=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_c,[r])=>({partial:false,items:[
  {key:'a',from:req.to,to:[p.from],at:r!.at,thread,messageId:mid,subject,references:[delivered,delivered],junk:false,automatic:false}]}),async()=>message);
 const hit=(await inbox.check(workspaceId,id)).results[0]!.items[0]!;
 assert.equal(hit.matched,mode==='thread');
 const decision={operationId:randomUUID(),workspaceId,key:hit.key,action:'link' as const,roundId,verified:true,expectedRevision:0,reason:''};
 if(!hit.matched)inbox.review(id,decision);
 const {digest}=await inbox.original(workspaceId,id,roundId,hit.key);
 await inbox.save(workspaceId,id,roundId,hit.key,digest);
 const target=api.gap.requestTarget(workspaceId,id,requestId)!;
 const input={workspaceId,id,operationId:randomUUID(),requestId,note,target,previous:null};
 await assert.rejects(api.gap.send({...input,target:before}));
 assert.equal(messages.length,1);
 if(mode==='redirect'){
  await assert.rejects(api.gap.send(input));assert.equal(messages.length,1);return;
 }
 assert.equal(target.reply?.at,hit.at);
 if(mode==='verified'){
  const excluded={...decision,operationId:randomUUID(),action:'exclude' as const,expectedRevision:1,reason:'需重核',verified:false};
  inbox.review(id,excluded);await assert.rejects(api.gap.send(input));assert.equal(messages.length,1);
  inbox.review(id,{...decision,operationId:randomUUID(),expectedRevision:2,reason:'重核原件'});
 }
 f.reopen();
 const next=f.api().gap,target2=next.requestTarget(workspaceId,id,requestId)!;
 assert.equal((await next.send({...input,target:target2})).state,'accepted');
 const actual=await readDispatch(messages[1]!);
 assert.equal(actual.inReplyTo,mid);assert.ok(actual.references?.includes(delivered));
 assert.equal(actual.to?.[0]?.address,req.to);assert.equal(actual.attachments.length,0);
});

test('A13 proof of non-submission resolves only this attempt, survives restart and never resends',async t=>{
 let calls=0;
 const f=await setup(t,async()=>{calls++;return {state:'unknown'};});
 const api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId:w,id}=f,op=p.operationId,evidence='服务商工单 781 确认此笔未受理';
 const original={workspaceId:w,id,operationId:op,token:p.token};
 assert.equal((await api.confirm(original)).state,'unknown');
 assert.throws(()=>api.notSubmitted(w,id,op,false,evidence));
 for(const bad of ['','  ','a'.repeat(501),'a\nb'])assert.throws(()=>api.notSubmitted(w,id,op,true,bad));
 assert.throws(()=>api.notSubmitted(w,id,randomUUID(),true,evidence));
 await assert.rejects(api.preview(f.request()),/MAIL_IN_FLIGHT/);
 const result=api.notSubmitted(w,id,op,true,evidence);
 assert.equal(result.state,'rejected');assert.equal(result.manual,true);assert.equal(result.registered,false);
 f.reopen();
 assert.deepEqual(f.api().notSubmitted(w,id,op,true,evidence),result);
 assert.equal((await f.api().confirm(original)).nonSubmissionEvidence,evidence);
 assert.throws(()=>f.api().notSubmitted(w,id,op,true,'另一份依据'));
 assert.throws(()=>f.api().received(w,id,op,true));
 assert.ok(await f.api().preview(f.request()));
 assert.equal(calls,1);assert.equal(f.view().facts.length,0);
});
async function archivedText(t:TestContext,text:string){
 const {feedback}=await import('../../src/server/dispatch-feedback.ts');
 const {createTransport}=await import('nodemailer');
 const f=await setup(t,async()=>({state:'accepted'}));
 const api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const parent=f.r().dispatchDirectory.sends(workspaceId,id)[0]!.intent.messageId;
 const mid='<first@example.org>';
 const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({from:req.to,to:p.from,messageId:mid,subject:'Re: '+p.subject,
  inReplyTo:parent,text});
 assert.ok(Buffer.isBuffer(message));
 const inbox=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_cred,[r])=>({partial:false,
  items:[{key:'first',from:r!.to,to:[r!.from],at:r!.at,junk:false,automatic:false,thread:'',messageId:mid,subject:'Re: '+r!.subject,references:[parent]}]}),async()=>message);
 const {key}=(await inbox.check(workspaceId,id)).results[0]!.items[0]!;
 const {digest}=await inbox.original(workspaceId,id,roundId,key);
 await inbox.save(workspaceId,id,roundId,key,digest);

 return {f,feedback,workspaceId,id,key,digest,roundId};
}
test('A14 a Markdown link and quoted answer are not a first delivery, even if explicitly selected',async t=>{
 const {f,feedback,workspaceId,id,key,digest,roundId}=await archivedText(t,'[查看成果](https://example.org/Report_(2026)_Final)\n\n> 旧邮件里的结论不属于本次回复');
 const input={workspaceId,key,digest,roundId,action:'final' as const,verified:true,body:true};
 await assert.rejects(feedback(f.r(),id,input),/CHECK_FEEDBACK/);
 f.reopen();
 assert.deepEqual(f.view().facts.map(x=>x.kind),['sent']);
 assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,0);
});
for(const action of ['question','awaiting_reply'] as const)test('A10 '+action+' is a separate fact, leaves assignment and delivery unchanged',async t=>{
 const {f,feedback,workspaceId,id,key,digest,roundId}=await archivedText(t,'请问需要支持哪些系统？等您回复。');
 const input={workspaceId,key,digest,roundId,action,verified:true,body:false};
 const from=f.view().item.revision;
 const receipt=await feedback(f.r(),id,input);
 assert.deepEqual(receipt.taskRevisions,{from,to:from+1});
 f.reopen();assert.deepEqual(await feedback(f.r(),id,input),receipt);
 assert.deepEqual(f.view().facts.map(x=>x.kind),['sent',action]);
 assert.equal(f.view().handoffs[0]!.state.external,'sent');
 assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,0);
});

for(const arrival of ['native-spacing','local','reply','mismatch','local-v2','reply-v2','local-v2-no-gap','native','native-v2','native-first','native-first-v2','native-edited','native-extra'])test('F18 one original across linked and verified MIME paths: '+arrival,async t=>{
 const {feedback}=await import('../../src/server/dispatch-feedback.ts');
 const {createTransport}=await import('nodemailer');
 const f=await setup(t,async()=>({state:'accepted'}));
 const api=f.api(),req=f.request(),native=arrival.startsWith('native');
 if(native)req.to='test@agent.qq.com';
 const p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 const wrong=['mismatch','native-edited','native-extra'].includes(arrival);
 const original=arrival==='native-spacing'?'确认承接并采用 v1。\n交付的试玩记录见附件。':'确认承接并采用 v1。交付的试玩记录见附件。';
 const quote='\n\n\n---------- Original ----------\nFrom: '+p.from+'\nSubject: '+p.subject+'\n\n'+p.text.replaceAll(' ','\u00a0')+
  '\n\n   \n   \n此邮件由'+req.to+'通过Agent Mail自动发送。举报退订';
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const parent=f.r().dispatchDirectory.sends(workspaceId,id)[0]!.intent.messageId;
 const mid='<first@example.org>';
 const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({from:req.to,to:p.from,messageId:mid,subject:'Re: '+p.subject,
  inReplyTo:parent,text:original+(native?(arrival==='native-edited'?'改':'')+quote+(arrival==='native-extra'?'另有要求':''):''),attachments:[{filename:'result.txt',content:'first'}]});
 assert.ok(Buffer.isBuffer(message));
 const inbox=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_cred,[r])=>({partial:false,
  items:[{key:'first',from:r!.to,to:[r!.from],at:r!.at,junk:false,automatic:false,thread:'',messageId:mid,subject:'Re: '+r!.subject,references:[parent]}]}),async()=>message);
 const {key}=(await inbox.check(workspaceId,id)).results[0]!.items[0]!;
 const {digest}=await inbox.original(workspaceId,id,roundId,key);
 await inbox.save(workspaceId,id,roundId,key,digest);
 await inbox.part(workspaceId,id,key,1,digest);
 const msg=await f.r().dispatchDirectory.archive.stored(workspaceId,id,key);
 const link=f.link(),agent=randomUUID(),scope={kind:'task' as const,id,methods:[],recipient:req.to};
 const read=()=>link.execute({op:'read',id},()=>{},agent,scope) as any;
 const send=(op:string,data:object)=>link.handle({op,id,operation:randomUUID(),...data},()=>{},agent,scope);
 await send('take',read().round.guard);
 const supplement=arrival.includes('-v2');
 if(supplement){
  await send('submit',{...read().round.guard,body:'第一版试玩记录，未列明系统版本。'});
  const first=f.r().deliveries.list(workspaceId,id).deliveries[0]!;
  await f.r().acceptance.write({workspaceId,taskId:id,deliveryId:first.id,version:1,operationId:randomUUID(),
   expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision,decision:'supplement',note:'请补充测试环境',
   completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 }
 const guard=read().round.guard;
 const response=supplement&&!arrival.endsWith('no-gap')?{gapId:guard.gap,deliveryId:guard.deliveryId,version:guard.deliveryVersion}:undefined;
 const report={...guard,body:arrival==='native-spacing'?original.replace('\n','\n'.repeat(5)):original+(arrival==='mismatch'?'不同正文':''),file:{name:'result.txt',data:Buffer.from('first').toString('base64')}};
 const local=()=>send('submit',report);
 const apply=()=>feedback(f.r(),id,{workspaceId,key,digest,roundId,action:'final',verified:true,body:true,...(response?{response}:{})});
 if(arrival.startsWith('reply')||arrival.startsWith('native-first')){
  await apply();assert.equal((await local()).state,'committed');
 }else{
  await local();
  if(arrival==='native-spacing'){
   const {compareReply}=await import('../../src/server/dispatch-feedback.ts');
   const info={workspaceId,key,digest,roundId};
   const rev=f.view().item.revision;
   const compared=await compareReply(f.r(),id,info);
   assert.equal(compared.kind,'spacing');assert.equal(compared.difference,4);
   await assert.rejects(compareReply(f.r(),id,{...info,confirm:'wrong'}));
   const proof={...info,confirm:compared.stamp!};
   assert.equal((await compareReply(f.r(),id,proof)).attached,true);
   assert.equal((await compareReply(f.r(),id,proof)).attached,true);
   assert.equal((await compareReply(f.r(),id,info)).attached,true);
   await assert.rejects(apply());assert.equal(f.view().item.revision,rev);
   assert.equal((await inbox.stored(workspaceId,id,key)).attached,true);
   // A different message reusing a Message-ID must never inherit this receipt.
   const other=f.r().createTask({workspaceId,operationId:randomUUID(),name:'第二单',initialBrief:{body:'比较价格',references:[],providedBy:''}}).id;
   const current=f.r().collaboration.view(workspaceId,other),args=f.request(),rnd=args.packet.operationId;
   Object.assign(args.packet,{id:other,expectedRevision:current.item.revision,expectedCollaborationRevision:current.revision});
   args.to='other@example.org';
   const second=await api.preview(args);
   await api.confirm({workspaceId,id:other,operationId:rnd,token:second.token});
   const ref=f.r().dispatchDirectory.sends(workspaceId,other)[0]!.intent.messageId;
   const subject='Re: '+second.subject;
   const raw=await createTransport({streamTransport:true,buffer:true}).sendMail({from:args.to,to:second.from,messageId:mid,subject,inReplyTo:ref,text:'另一封'});
   const bytes=raw.message;assert.ok(Buffer.isBuffer(bytes));
   const box=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async(_cred,[r])=>({partial:false,
    items:[{key:'other',from:r!.to,to:[r!.from],at:r!.at,junk:false,automatic:false,thread:'',messageId:mid,subject,references:[ref]}]}),async()=>bytes);
   const hint=(await box.check(workspaceId,other)).results[0]!.items[0]!;
   if(!hint.matched)box.review(other,{workspaceId,key:hint.key,roundId:rnd,operationId:randomUUID(),expectedRevision:0,action:'link',verified:true,reason:''});
   const next=await box.original(workspaceId,other,rnd,hint.key);
   const saved=await box.save(workspaceId,other,rnd,hint.key,next.digest);
   assert.equal(saved.attached,undefined);assert.equal(saved.identityConflict,true);
   assert.equal(f.r().deliveries.list(workspaceId,other).deliveries.length,0);
   assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,1);return;
  }
  if(wrong)await assert.rejects(apply());
  else await apply();
 }
 assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,supplement?2:1);
 assert.equal(f.view().facts.filter(x=>x.kind==='accepted').length,1);
 assert.equal((await f.r().dispatchDirectory.archive.stored(workspaceId,id,key)).registered,wrong?undefined:'final');
});

test('F15 F16 selected native letter locates only a current authorized send; reply is separate and recoverable',async t=>{
 const f=await setup(t,async()=>({state:'accepted'})),api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,agent=randomUUID(),scope={kind:'task' as const,id,methods:[],recipient:req.to};
 const selected={from:p.from,to:p.to,subject:p.subject,folder:'spam'};
 const scan=(letter=selected,s=scope)=>f.link().execute({op:'locate',...letter},()=>{},agent,s) as any;
 assert.equal(scan().match,undefined);
 await api.confirm({workspaceId,id,operationId:req.packet.operationId,token:p.token});
 assert.equal(scan().match,id);
 for(const change of [{from:'other@example.net'},{subject:'Fwd: '+p.subject},{subject:p.subject+'2'},{to:p.from}]){
  assert.equal(scan({...selected,...change}).match,undefined);
 }
 assert.equal(scan(selected,{...scope,id:randomUUID()}).match,undefined);
 assert.equal(f.view().facts.filter(x=>x.kind==='accepted').length,0);
 const read=()=> (f.link().execute({op:'read',id},()=>{},agent,scope) as any).round;
 const write=(op:string,data:object)=>f.link().handle({op,id,operation:randomUUID(),...read().guard,...data},()=>{},agent,scope);
 await assert.rejects(async()=>write('take',{letter:selected}));
 await write('take',{letter:{...selected,checked:true}});
 await write('submit',{body:'两份报价均已核实，乙方更低。',file:{name:'结果.csv',data:Buffer.from('乙,100').toString('base64')}});
 const v=read(),ref={record:v.record,delivery:v.delivery,previous:null};
 await write('reply',{...ref,decision:'pending'});
 const pending=await write('replyDraft',{...ref,operation:read().reply.operation}) as any;
 assert.equal(pending.body,'两份报价均已核实，乙方更低。');
 assert.equal(pending.file.data,Buffer.from('乙,100').toString('base64'));
 f.reopen();
 assert.equal(read().reply.state,'pending');
 await assert.rejects(async()=>write('reply',{...ref,decision:'pending'}));
 await write('reply',{...ref,previous:read().reply.operation,decision:'absent',evidence:'原生窗口明确取消，未提交'});
 await write('reply',{...ref,previous:read().reply.operation,decision:'pending'});
 await write('reply',{...ref,previous:read().reply.operation,decision:'reported',evidence:'本人核对已发原件和附件'});
 assert.equal(read().reply.state,'reported');
 await assert.rejects(async()=>write('reply',{...ref,previous:read().reply.operation,decision:'pending'}));
 assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,1);
});

test('F16 pending V1 must be resolved even if the owner requested V2 first',async t=>{
 const f=await setup(t,async()=>({state:'accepted'})),api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,agent=randomUUID(),scope={kind:'task' as const,id,methods:[],recipient:req.to};
 await api.confirm({workspaceId,id,operationId:req.packet.operationId,token:p.token});
 const read=()=> (f.link().execute({op:'read',id},()=>{},agent,scope) as any).round;
 const write=(op:string,input:object)=>f.link().handle({op,id,operation:randomUUID(),...input},()=>{},agent,scope);
 await write('take',{...read().guard,letter:{from:p.from,to:p.to,subject:p.subject,folder:'inbox',checked:true}});
 await write('submit',{...read().guard,body:'甲更便宜，单价待核。'});
 const {record,delivery,guard}=read();
 await write('reply',{...guard,record,delivery,previous:null,decision:'pending'});
 await f.r().acceptance.write({workspaceId,operationId:randomUUID(),taskId:id,deliveryId:record,version:1,
  expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision,decision:'supplement',note:'请补充单价',
  completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 f.reopen();
 const {revision,collaboration,version,round}=read().guard;
 const update={...read().guard,body:'甲单价更低，甲 60 元，乙 65 元。'};
 await assert.rejects(async()=>write('submit',update),/REVISION_CONFLICT/);
 await write('reply',{record,delivery,revision,collaboration,version,round,previous:read().reply.operation,decision:'absent',evidence:'宿主明确未提交'});
 assert.equal(read().reply.state,'absent');
 await write('submit',update);
 assert.equal(read().delivery,2);assert.equal(read().reply,undefined);
});

for(const [verdict,transportState] of [['通过并完成','accepted'],['仅通过本份','accepted'],['不接受','accepted'],['要求补交','accepted'],
 ['不接受','rejected'],['要求补交','unknown']] as const)
test('E05 E13 '+verdict+' '+transportState+' F20 two isolated stores, loopback SMTP, explicit receipt and plain text return to the exact sender round',async t=>{
 const {createServer}=await import('node:net');
 const {createTransport}=await import('nodemailer');
 const {feedback}=await import('../../src/server/dispatch-feedback.ts');
 const messages:Buffer[]=[];
 const server=createServer(socket=>{
  let rest='',data=false,body='';
  socket.write('220 localhost ready\r\n');
  socket.setEncoding('latin1');
  socket.on('data',chunk=>{
   rest+=chunk;
   while(rest.includes('\r\n')){
    const end=rest.indexOf('\r\n'),line=rest.slice(0,end);
    rest=rest.slice(end+2);
    if(data){
     if(line!=='.'){body+=line.replace(/^\.\./u,'.')+'\r\n';continue;}
     messages.push(Buffer.from(body,'latin1'));body='';data=false;
    }else if(line==='DATA'){data=true;socket.write('354 message\r\n');continue;}
    else if(line==='QUIT'){socket.end('221 bye\r\n');return;}
    socket.write('250 OK\r\n');
   }
  });
 });
 await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok));
 t.after(()=>server.close());
 const port=server.address();assert.ok(port&&typeof port!=='string');
 let rejected=false;
 const transport=createTransport({host:'127.0.0.1',port:port.port,secure:false,ignoreTLS:true});
 const f=await setup(t,async raw=>{
  if(messages.length===2&&transportState==='rejected'&&!rejected){rejected=true;return {state:'rejected'};}
  await transport.sendMail({raw,envelope:{from:'me@qq.com',to:['other@example.org']}});
  if(messages.length===3&&transportState==='unknown')throw Error('lost after SMTP');
  return {state:'accepted'};
 });
 const api=f.api(),req=f.request(),preview=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:preview.token});
 assert.equal(messages.length,1);
 const m=await readDispatch(messages[0]!);
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'receiver-')));
 const actor={kind:'local' as const,name:'recipient',id:'local:second'};
 let second=openWorkspaceStore(dir);
 t.after(()=>{second.close();rmSync(dir,{recursive:true,force:true})});
 const inbox=()=>second.personalInbox(actor);
 assert.notEqual(workspaceId,second.workspace.id);
 assert.throws(()=>second.forActor(actor).collaboration.view(second.workspace.id,id));
 const letter={from:m.from!.address,to:m.to![0]!.address,subject:m.subject,requirements:m.text,folder:'inbox'};
 for(const name of ['postmaster','mailer-daemon'])assert.throws(()=>inbox()({letter:{...letter,from:name+'@example.org'},step:'inspect'}));
 const draft=inbox()({letter,step:'inspect'});assert.ok(!Array.isArray(draft));
 assert.deepEqual(inbox()({step:'list'}),[]);
 const take={letter,step:'take',revision:0,operation:randomUUID(),checked:true};
 assert.throws(()=>inbox()({...take,checked:false}));
 assert.throws(()=>inbox()({...take,step:'result',body:'不能提前提交。'}));
 const claim=inbox()(take);
 assert.deepEqual(inbox()(take),claim);
 assert.throws(()=>inbox()({...take,operation:randomUUID()}));
 assert.throws(()=>inbox()({...take,step:'decline',body:'异输入'}));
 assert.throws(()=>inbox()({step:'inspect',letter:{...letter,requirements:'改写要求'}}));
 assert.throws(()=>second.personalInbox({...actor,id:'local:other'})({step:'inspect',key:draft.key}));
 const submit={key:draft.key,step:'result',revision:1,operation:randomUUID(),checked:true,body:'浏览器试玩结果：第 2 关缺少计分显示。'};
 assert.throws(()=>inbox()({...submit,body:'【内部背景】不可发送。'}));
 const pending=inbox()(submit);assert.ok(!Array.isArray(pending));
 second.close();second=openWorkspaceStore(dir);
 assert.deepEqual(inbox()(submit),pending);
 assert.equal(pending.stage,'pending');
 assert.throws(()=>inbox()({...submit,revision:2,operation:randomUUID()}));
 assert.throws(()=>inbox()({...submit,step:'accept',revision:2,operation:randomUUID()}));
 assert.equal(messages.length,1);
 // An ordinary mail client replies without a plugin or structured envelope.
 await transport.sendMail({from:letter.to!,to:letter.from!,subject:'Re: '+m.subject,text:pending.body,inReplyTo:m.messageId!});
 assert.equal(messages.length,2);
 const reply=await readDispatch(messages[1]!);
 assert.equal(reply.text?.trim(),pending.body);
 inbox()({step:'record',revision:2,checked:true,operation:randomUUID(),key:draft.key});
 const box=replies(f.r(),f.book(),{clientId:'',clientSecret:''},async()=>({partial:false,items:[{
  key:'smtp-reply',from:reply.from!.address!,to:[reply.to![0]!.address!],at:new Date().toISOString(),
  junk:false,automatic:false,thread:'',messageId:reply.messageId!,subject:reply.subject!,references:[reply.inReplyTo!]}]}),async()=>messages[1]!);
 const check=async()=>(await box.check(workspaceId,id)).results[0]!.items[0]!;
 const hint=await check();assert.ok(hint.matched);assert.equal(hint.operation,roundId);
 assert.equal((await check()).key,hint.key);
 const {key}=hint,{digest}=await box.original(workspaceId,id,roundId,key);
 await box.save(workspaceId,id,roundId,key,digest);
 assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,0);
 await feedback(f.r(),id,{workspaceId,key,digest,roundId,action:'final',verified:true,body:true});
 assert.equal(f.r().deliveries.list(workspaceId,id).deliveries.length,1);
 assert.equal(f.view().item.status,'review');assert.equal(messages.length,2);
 const r=f.r(),delivery=r.deliveries.list(workspaceId,id).deliveries[0]!;
 const decision=verdict==='要求补交'?'supplement':verdict==='不接受'?'rejected':'accepted';
 const {record}=await r.acceptance.write({workspaceId,operationId:randomUUID(),taskId:id,deliveryId:delivery.id,version:1,
  expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision,decision,note:'内部验收依据，不得发出',
  completeTask:verdict==='通过并完成',previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const read=()=>{const row=inbox()({key:draft.key,step:'inspect'});assert.ok(!Array.isArray(row));return row};
 assert.equal(read().verdict,undefined);
 const plan=api.gap.decision(workspaceId,id,record.id);
 assert.ok(plan?.target);assert.equal(plan.status,null);
 assert.equal(messages.length,2);
 const input={workspaceId,id,reviewId:record.id,target:plan.target,operationId:randomUUID(),previous:null,
  note:plan.header,message:decision==='supplement'?'请补充第 2 关计分说明。':''};
 await assert.rejects(api.gap.send({...input,note:input.note+'a'}));
 await assert.rejects(api.gap.send({...input,message:'【内部背景】非公开'}));
 await assert.rejects(api.gap.send({...input,target:{...input.target,to:'else@example.org'}}));
 if(transportState==='rejected'){
  const failed=await api.gap.send(input);assert.equal(failed.state,'rejected');
  assert.equal(messages.length,2);
  await assert.rejects(api.gap.send({...input,operationId:randomUUID()}));
  Object.assign(input,{operationId:randomUUID(),previous:failed.operationId});
 }
 const sent=await api.gap.send(input);assert.equal(sent.state,transportState==='unknown'?'unknown':'accepted');
 assert.deepEqual(api.gap.decision(workspaceId,id,record.id)?.status,sent);
 assert.deepEqual(await api.gap.send(input),sent);
 await assert.rejects(api.gap.send({...input,operationId:randomUUID()}));
 assert.equal(messages.length,3);assert.equal(read().verdict,undefined);
 const notice=await readDispatch(messages[2]!);
 assert.equal(notice.inReplyTo,reply.messageId);assert.ok(!notice.attachments.length);
 const body=notice.text!.trim();
 assert.ok(body.includes(verdict));assert.doesNotMatch(body,/内部验收依据|local:|私人/);
 const verify={key:draft.key,revision:3,checked:true,step:'feedback',body,from:notice.from!.address,to:notice.to![0]!.address,operation:randomUUID()};
 for(const change of [{from:'other@invalid.test'},{to:'other@invalid.test'},{checked:false},{body:body.replace('成果 V1','成果 V2')},
  {body:body.replace(draft.code,'000000000')},{body:body+'\n'+body}])assert.throws(()=>inbox()({...verify,...change}));
 assert.equal(read().verdict,undefined);
 const result=inbox()(verify);
 assert.deepEqual(inbox()(verify),result);
 assert.throws(()=>inbox()({...verify,operation:randomUUID(),revision:4}));
 assert.equal(read().verdict,verdict);assert.equal(read().stage,decision==='supplement'?'working':'recorded');
 assert.equal(read().gap,input.message);
 if(decision==='supplement'){
  inbox()({...submit,revision:4,operation:randomUUID(),body:'第 2 关计分显示已修复，实测 20 分。'});
  inbox()({key:draft.key,revision:5,step:'record',checked:true,operation:randomUUID()});
  assert.throws(()=>inbox()({...verify,operation:randomUUID(),revision:6}));
  assert.equal(read().edition,2);assert.equal(read().verdict,undefined);
 }
 assert.equal(r.acceptance.view(workspaceId,id,delivery.id,1).history.length,1);
 if(transportState==='unknown'){
  const corrected=await r.acceptance.write({workspaceId,taskId:id,deliveryId:delivery.id,version:1,operationId:randomUUID(),
   expectedRevision:f.view().item.revision,expectedCollaborationRevision:f.view().revision,decision,note:'更正内部说明',
   completeTask:false,previousReviewId:record.id,correctionReason:'核准内部措辞',stateEffect:'keep',supplementAndSend:false,opinions:[]});
  const reviewId=corrected.record.id;
  const after=api.gap.decision(workspaceId,id,reviewId);
  assert.equal(after?.target,null);
  assert.deepEqual(after?.status,sent);
  await assert.rejects(api.gap.send({...input,operationId:randomUUID(),reviewId}));
  await assert.rejects(api.gap.send({workspaceId,id,operationId:randomUUID(),target:plan.target,deliveryId:delivery.id,
   version:1,gapId:corrected.gap!.id,note:corrected.record.note,previous:null}));
  assert.equal(messages.length,3);
 }
});

test('02 matched MIME automatically reaches the task folder once per distinct body, without accepting a delivery',async t=>{
 const {createBusiness,localBusiness}=await import('../../src/server/business.ts');
 const {createTransport}=await import('nodemailer');
 const {readdirSync,readFileSync,unlinkSync}=await import('node:fs');
 const home=realpathSync(mkdtempSync(join(tmpdir(),'reply-copies-')));
 const f=await setup(t,async()=>({state:'accepted'}));
 const api=f.api(),req=f.request(),p=await api.preview(req);
 const {workspaceId,id}=f,roundId=req.packet.operationId;
 await api.confirm({workspaceId,id,operationId:roundId,token:p.token});
 const root=f.r(),b=createBusiness(home,join(home,'store'),workspaceId,root);
 t.after(()=>{b.close();rmSync(home,{recursive:true,force:true})});
 localBusiness.set(root.assistant.policy,b);b.folders.sync();
 const task=b.folders.folder(id);
 const parent=root.dispatchDirectory.sends(workspaceId,id)[0]!.intent.messageId;
 for(const [i,content] of ['ambiguous','first','first','revision'].entries()){
  const mid='<msg'+i+'@example.org>';
  const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({from:req.to,to:p.from,messageId:mid,subject:'Re: '+p.subject,
   inReplyTo:parent,attachments:[{filename:'result.txt',content}]});
  assert.ok(Buffer.isBuffer(message));
  const inbox=replies(root,f.book(),{clientId:'',clientSecret:''},async(_cred,[r])=>({partial:false,
   items:[{key:'mail'+i,from:r!.to,to:[r!.from],at:r!.at,junk:!i,automatic:false,thread:'',messageId:mid,subject:'Re: '+r!.subject,references:[parent]}]}),async()=>message);
  await inbox.check(workspaceId,id);
  assert.equal(readdirSync(task).length,[0,1,1,2][i]);
 }
 assert.equal(readFileSync(join(task,'result (2).txt'),'utf8'),'revision');
 unlinkSync(join(task,'result.txt'));
 const saved=root.dispatchDirectory.archive.saved(workspaceId,id);
 assert.equal(saved.length,3);assert((await root.dispatchDirectory.archive.stored(workspaceId,id,saved[2]!.key)).files[0]?.contentId);
 assert.equal(f.view().facts.length,1);
});
