import {openCoreStore} from '../../src/server/core-storage.ts';
import {useLegacyPreferences} from './pre-market-preferences.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {replayMarket,type SignedEvent,type MarketEvent} from '../../src/server/market-protocol.ts';

const job=randomUUID(),first=randomUUID(),next=randomUUID(),base='0'.repeat(40);
const make=(kind:MarketEvent['kind'],by:number,handoff:string=first,attempt=0,target:number|null=null):SignedEvent=>{
 const bytes=['publish','propose','deliver','replace'].includes(kind);
 return {actor:by,login:'account-'+by,at:new Date(0).toISOString(),parent:base,sha:'',verified:true,
  event:{contract:'aurora.market/1',job,operation:randomUUID(),handoff,kind,attempt,target,message:'synthetic',
   digest:bytes?'d'.repeat(64):null}};
};
function chain(...xs:SignedEvent[]){
 let parent=base;
 return xs.map(x=>{const sha=createHash('sha1').update(x.event.operation).digest('hex');const row={...x,parent,sha};parent=sha;return row;});
}
const publish=make('publish',1,first,0,2),claim=make('claim',2,first,1),start=make('start',2,first,1);
const state=(...xs:SignedEvent[])=>replayMarket(job,1,base,chain(...xs));
test('market trusts exact chain, single verified recipient, attempts and explicit adoption',()=>{
 assert.throws(()=>state({...publish,verified:false}));
 assert.throws(()=>state({...publish,actor:4}));
 assert.throws(()=>state(publish,{...claim,actor:3}));
 assert.throws(()=>state(publish,claim,make('claim',2,first,2)));
 assert.throws(()=>state(publish,claim,make('start',2,first,2)));
 assert.throws(()=>state(publish,claim,claim));
 assert.throws(()=>state(publish,claim,make('withdraw',1,first,1)));
 const offer=make('propose',1,next,1,2);
 assert.equal(state(publish,claim,start,offer).active,first);
 assert.equal(state(publish,claim,start,offer,make('adopt',2,next,1)).active,next);
 assert.throws(()=>state(publish,claim,start,offer,make('adopt',3,next,1)));
 const stop=make('stop',1,first,1);
 assert.equal(state(publish,claim,stop).worker,2);
 assert.throws(()=>state(publish,claim,stop,make('publish',1,next,1)));
 const released=[publish,claim,stop,make('stopped',2,first,1),make('publish',1,next,1)];
 assert.equal(state(...released,make('claim',3,next,2)).worker,3);
 assert.throws(()=>state(...released,make('start',2,first,1)));
 assert.throws(()=>replayMarket(job,1,base,[{...chain(publish)[0]!,parent:'e'.repeat(40)}]));
});
test('market freezes pending updates and lease expiry never releases a second executor',()=>{
 const open=make('publish',1),update=make('replace',1,next);
 assert.equal(state(open,update).active,next);
 assert.throws(()=>state(open,update,claim));
 const late={...start,at:new Date(172800000).toISOString()};
 assert.throws(()=>state(open,claim,late));
 assert.throws(()=>state(open,claim,{...make('claim',3,first,2),at:late.at}));
 assert.equal(state(open,claim,{...make('stop',1,first,1),at:late.at},{...make('stopped',2,first,1),at:late.at}).worker,null);
});

import {openWorkspaceStore} from '../../src/server/storage.ts';
import {legacyMarketStore} from './legacy-market-store.ts';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import type {Channel} from './legacy-dispatch/market-github.ts';
import {digest} from '../../src/server/market-protocol.ts';
import type {TestContext} from 'node:test';

function fixture(t:TestContext){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-market-'))),actor={kind:'local' as const,id:'synthetic:publisher',name:'发布人'};
 let store=legacyMarketStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const r=store.forActor(actor),workspaceId=store.workspace.id;
 const task=r.createTask({workspaceId,operationId:randomUUID(),caseId:null,name:'验证回执',initialBrief:{body:'核验市场回执。交付要求：提供说明。',references:[],providedBy:'合成'}});
 const input={workspaceId,id:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,operationId:randomUUID(),kind:'initial' as const,predecessorId:null,recipient:'tester',visibility:'restricted' as const,publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''};
 const connection={repo:'owner/project',publisher:1,login:'owner',repositoryId:'ID',anchor:base};
 const rows:SignedEvent[]=[],payload=new Map<string,string>();
 function push(event:MarketEvent,by=2){
  const current=chain(...rows,{...make(event.kind,by),event,at:new Date().toISOString()});
  rows.push(current.at(-1)!);return rows.at(-1)!.sha;
 }
 const channel:Channel={connection,async verify(){},async lookup(){return 2;},async read(){return structuredClone(rows);},
  async append(e,h,data){assert.equal(h,rows.at(-1)?.sha??base);if(data)payload.set(e.operation,data);return push(e,1);},
  async download(row){return payload.get(row.event.operation)!;}};
 return {channel,input,r,rows,payload,push,dir,actor,close:()=>store.close(),reopen(){store.close();store=legacyMarketStore(dir);return store.forActor(actor);}};
}
test('market unknown persists an exact publication, recovers by reading original, preserves delivery and single worker',async t=>{
 const f=fixture(t),id=f.input.id,m=f.r.market;
 const append=f.channel.append;f.channel.append=async(...a)=>{await append(...a);throw Error('lost');};
 const pending=await m.publish(f.channel,f.input,'directed');
 assert.equal(pending.intent?.state,'unknown');assert.equal(f.rows.length,1);
 const r=f.reopen();
 const seen=await r.market.refresh(f.channel,id);
 assert.equal(seen.intent,null);assert.equal(f.rows.length,1);
 const h=f.rows[0]!.event.handoff;
 const emit=(kind:MarketEvent['kind'],data?:string)=>{
  const event={...make(kind,2,h,1).event,job:id,digest:data?digest(data):null};
  if(data)f.payload.set(event.operation,data);f.push(event);return event.operation;
 };
 emit('claim');emit('start');
 const op=emit('deliver',JSON.stringify({title:'合成交付',kind:'final',body:'原文',summary:'摘要',files:[]}));
 await r.market.refresh(f.channel,id);
 const v=r.collaboration.view(f.input.workspaceId,id);
 assert.equal(v.item.status,'running');assert.equal(v.adoptedHandoffId,h);assert(v.facts.every(x=>x.source==='github'));
 assert.equal(r.deliveries.list(f.input.workspaceId,id).deliveries.length,0);
 await r.market.receive(f.channel,id,op);
 await r.market.receive(f.channel,id,op);
 const deliveries=r.deliveries.list(f.input.workspaceId,id).deliveries;
 assert.equal(deliveries.length,1);
 assert.equal((await r.deliveries.detail(f.input.workspaceId,id,deliveries[0]!.id,1)).body?.text,'原文');
});
test('market migrates exact schema 30 without replacing the existing task',t=>{
 const f=fixture(t),db=new DatabaseSync(join(f.dir,'aurora.sqlite'));
 useLegacyPreferences(db);
 db.exec('DROP TABLE knowledge_outbound_events;DROP TABLE market_receipts;DROP TABLE market_intents;PRAGMA user_version=30');db.close();
 const r=f.reopen();
 assert.equal(r.collaboration.view(f.input.workspaceId,f.input.id).item.name,'验证回执');
 assert.deepEqual(r.market.view(f.input.id).events,[]);
});

function updateBrief(f:ReturnType<typeof fixture>){
 const {workspaceId,id}=f.input,b=f.r.briefs.view(workspaceId,id);
 const d=f.r.briefs.saveDraft({workspaceId,id,operationId:randomUUID(),expectedDraftRevision:b.draft?.revision??0,baseVersion:b.current!.version,
  baseTaskRevision:b.item.revision,body:'变更后的准确要求与验收标准',references:[],reason:'合成新要求',providedBy:''});
 return f.r.briefs.save({workspaceId,id,operationId:randomUUID(),expectedRevision:d.item.revision,expectedVersion:d.current!.version,draftRevision:d.draft!.revision});
}
test('market reopens disconnection, cancels only unsent, refuses manual conversion and stale requirements',async t=>{
 const f=fixture(t),{id,workspaceId:w,operationId:op}=f.input;
 f.channel.verify=async()=>{throw Error('offline');};
 const v=await f.r.market.publish(f.channel,f.input,'directed');
 assert.equal(v.intent?.state,'pending');
 updateBrief(f);
 f.channel.verify=async()=>{};
 await assert.rejects(f.r.market.send(f.channel,id,op));
 const r=f.reopen(),c=r.collaboration.view(w,id);
 assert.equal(r.market.cancel(id,op).intent,null);
 await r.market.send(f.channel,id,op);assert.equal(f.rows.length,0);
 await assert.rejects(r.collaboration.fact({workspaceId:w,id,operationId:randomUUID(),expectedRevision:c.item.revision,expectedCollaborationRevision:c.revision,
  kind:'sent',handoffId:c.handoffs[0]!.id,occurredAt:null,evidence:'local',materialsProvided:true,rightsDisposition:'',priorStateBasis:''}));
});
test('market unknown with no write requires original read before explicit safe retry and refuses changed route',async t=>{
 const f=fixture(t),{id,operationId:op}=f.input,m=f.r.market;
 const append=f.channel.append;f.channel.append=async()=>{throw Error('timeout');};
 assert.equal((await m.publish(f.channel,f.input,'directed')).intent?.state,'unknown');
 assert.throws(()=>m.cancel(id,op));
 f.channel.append=append;
 await assert.rejects(m.refresh({...f.channel,connection:{...f.channel.connection,publisher:4}},id));
 assert.equal((await m.refresh(f.channel,id)).intent?.state,'unknown');assert.equal(f.rows.length,0);
 await m.send(f.channel,id,op);await m.send(f.channel,id,op);
 assert.equal(f.rows.length,1);assert.equal(m.view(id).intent,null);
});
test('market active adoption retains verified executor, running and exact version through reopen',async t=>{
 const f=fixture(t),{id,workspaceId:w}=f.input,m=f.r.market;
 const a=await m.publish(f.channel,{...f.input,recipient:'开放领取'},'open'),h=a.current!.active!;
 for(const k of ['claim','start','blocked','paused'] as const)f.push({...make(k,2,h,1).event,job:id});
 await m.refresh(f.channel,id);
 assert.equal(f.r.tasks.detail(w,id).executor,'account-2');
 updateBrief(f);
 const c=f.r.collaboration.view(w,id);
 const b=await m.publish(f.channel,{...f.input,operationId:randomUUID(),expectedRevision:c.item.revision,expectedCollaborationRevision:c.revision,
  expectedBriefVersion:2,recipient:'开放领取',kind:'update',predecessorId:h},'open');
 assert.equal(b.current!.active,h);assert.ok(b.current!.offer);
 f.push({...make('adopt',2,b.current!.offer,1).event,job:id});
 await m.refresh(f.channel,id);
 const r=f.reopen(),v=r.collaboration.view(w,id);
 assert.equal(v.item.status,'running');assert.equal(v.adoptedHandoffId,b.current!.offer);
 assert.equal(v.handoffs[1]!.state.started,true);assert(v.handoffs[1]!.state.blocked&&v.handoffs[1]!.state.paused);assert.equal(v.handoffs[0]!.state.external,'superseded');
 assert.equal(r.tasks.detail(w,id).executor,'account-2');
});

test('market collects each signed delivery independently, keeps valid bytes, retries only failed items',async t=>{
 const f=fixture(t),{workspaceId:w,id}=f.input,m=f.r.market;
 const h=(await m.publish(f.channel,f.input,'directed')).current!.active!;
 for(const k of ['claim','start'] as const)f.push({...make(k,2,h,1).event,job:id});
 const upload=(files:unknown[],operation:string)=>{
  const raw=JSON.stringify({title:'合成结果',summary:'验收',body:'正文',kind:'stage',files});
  f.payload.set(operation,raw);f.push({...make('deliver',2,h,1).event,job:id,digest:digest(raw),operation});
 };
 const firstId=randomUUID(),secondId=randomUUID();
 upload([{name:'报告.txt',sizeBytes:8,base64:'YQ==',sha256:digest('12345678')}],firstId);
 upload([],secondId);
 const download=f.channel.download;
 f.channel.download=async row=>row.event.operation===secondId?'lost':download(row);
 await assert.rejects(m.collect(f.channel,id));
 const v=m.view(id);assert.equal(v.received.length,1);
 const d=await f.r.deliveries.detail(w,id,String(v.received[0]!.delivery_id),1);
 assert.equal(d.integrity,'partial');assert.equal(d.body?.text,'正文');assert.equal(d.materials[1]!.material.expected?.sizeBytes,8);
 assert.notEqual(d.delivery.operationId,firstId);
 f.channel.download=async row=>{assert.equal(row.event.operation,secondId);return download(row);};
 assert.equal((await m.collect(f.channel,id)).received.length,2);
 assert.equal((await f.reopen().market.collect(f.channel,id)).received.length,2);
});
test('market rejects forged publisher actions, observes lost race without blind retry',async t=>{
 const f=fixture(t),{id}=f.input,m=f.r.market;
 const a=await m.publish(f.channel,f.input,'directed'),h=a.current!.active!;
 const claim={...make('claim',2,h,1).event,job:id};
 f.push(claim);
 const op=randomUUID(),b=await m.action(f.channel,id,op,a.current!.head,'withdraw','退回');
 assert.equal(b.current!.worker,2);assert.equal(b.ops.at(-1)?.state,'conflict');assert.equal(b.ops.at(-1)?.message,'退回');
 await assert.rejects(m.action(f.channel,id,op,a.current!.head,'withdraw','变更内容'));
 assert.equal(f.rows.length,2);
 f.push({...make('stop',1,h,1).event,job:id},1);
 await assert.rejects(m.refresh(f.channel,id));assert.equal(m.view(id).current!.stopping,false);
});
test('market clarification binds each answer to one request and opposite party',()=>{
 const ask=make('clarify',2,first,1),reply=make('reply',1,first,1);
 assert.throws(()=>state(publish,claim,ask,reply));
 const linked={...reply,event:{...reply.event,replyTo:ask.event.operation}};
 assert.throws(()=>state(publish,claim,ask,{...linked,actor:2}));
 assert.equal(state(publish,claim,ask,linked).questions.length,0);
 assert.throws(()=>state(publish,claim,ask,linked,{...linked,event:{...linked.event,operation:randomUUID()}}));
});

test('market unknown with changed brief is resolved only by a signed cancellation at the original head',async t=>{
 const f=fixture(t),{id,operationId:op,workspaceId:w}=f.input,m=f.r.market;
 const append=f.channel.append;f.channel.append=async()=>{throw Error('lost');};
 await m.publish(f.channel,f.input,'directed');updateBrief(f);
 await m.refresh(f.channel,id);
 await assert.rejects(m.send(f.channel,id,op));
 const read=f.channel.read;
 f.channel.append=async(...args)=>{await append(...args);f.channel.read=async()=>{throw Error('offline');};throw Error('lost cancellation');};
 const unknown=await m.abandon(f.channel,id,op);assert.equal(unknown.intent?.state,'unknown');
 assert.equal(f.rows.length,1);assert.equal(f.rows[0]!.event.kind,'cancel');
 f.channel.append=append;f.channel.read=read;
 const r=f.reopen(),resolved=await r.market.refresh(f.channel,id);
 assert.equal(resolved.intent,null);assert.equal(resolved.current?.active,null);
 assert.equal(resolved.ops[0]!.state,'cancelled');
 const v=r.collaboration.view(w,id);assert.equal(v.facts.length,0);
 const next=await r.market.publish(f.channel,{...f.input,operationId:randomUUID(),expectedRevision:v.item.revision,
  expectedCollaborationRevision:v.revision,expectedBriefVersion:2,kind:'reassign',predecessorId:v.handoffs[0]!.id},'directed');
 assert.equal(next.events.at(-1)?.event.kind,'publish');assert.equal(f.rows.length,2);
});
test('market cancellation cannot reverse a delayed success',async t=>{
 const f=fixture(t),{id,operationId:op}=f.input,m=f.r.market;
 let original:MarketEvent|undefined;
 f.channel.append=async e=>{original=e;throw Error('pending');};
 await m.publish(f.channel,f.input,'directed');await m.refresh(f.channel,id);
 assert.ok(original);f.push(original,1);
 const v=await m.abandon(f.channel,id,op);
 assert.equal(v.events.length,1);assert.equal(v.ops[0]!.state,'confirmed');assert.equal(v.current?.active,original.handoff);
});
test('market new round after stopped final review does not inherit the past review state',async t=>{
 const f=fixture(t),m=f.r.market,{id,workspaceId:w}=f.input;
 const h=(await m.publish(f.channel,f.input,'directed')).current!.active!;
 for(const k of ['claim','start'] as const)f.push({...make(k,2,h,1).event,job:id});
 const event={...make('deliver',2,h,1).event,job:id};
 const data=JSON.stringify({title:'第一轮',kind:'final',summary:'待审',body:'合成',files:[]});
 event.digest=digest(data);f.payload.set(event.operation,data);f.push(event);
 const a=await m.collect(f.channel,id);
 assert.equal(f.r.tasks.detail(w,id).item.status,'review');
 await m.action(f.channel,id,randomUUID(),a.current!.head,'stop','停止');
 f.push({...make('stopped',2,h,1).event,job:id});await m.refresh(f.channel,id);
 const v=f.r.collaboration.view(w,id);
 const b=await m.publish(f.channel,{...f.input,recipient:'开放领取',kind:'reassign',predecessorId:h,operationId:randomUUID(),
  expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision},'open');
 assert.equal(f.r.tasks.detail(w,id).item.status,'queued');
 const h2=b.current!.active!;
 for(const k of ['claim','start'] as const)f.push({...make(k,3,h2,2).event,job:id},3);
 await m.refresh(f.channel,id);
 assert.equal(f.r.tasks.detail(w,id).item.status,'running');assert.equal(f.r.tasks.detail(w,id).executor,'account-3');
 assert.equal(f.r.deliveries.list(w,id).deliveries[0]?.handoffId,h);
});

test('market cancelling an uncertain answer preserves the question and signs no reply-only metadata',async t=>{
 const f=fixture(t),m=f.r.market,{id}=f.input;
 const h=(await m.publish(f.channel,f.input,'directed')).current!.active!;
 f.push({...make('claim',2,h,1).event,job:id});
 const question={...make('clarify',2,h,1).event,job:id};
 f.push(question);const v=await m.refresh(f.channel,id),op=randomUUID();
 const append=f.channel.append;f.channel.append=async()=>{throw Error('offline');};
 const unknown=await m.action(f.channel,id,op,v.current!.head,'reply','原答复',question.operation);
 assert.equal(unknown.intent?.state,'unknown');
 await m.refresh(f.channel,id);f.channel.append=append;
 const resolved=await m.abandon(f.channel,id,op);
 assert.equal(f.rows.at(-1)!.event.kind,'cancel');
 assert.equal(Object.hasOwn(f.rows.at(-1)!.event,'replyTo'),false);
 assert.equal(resolved.intent,null);
 const restored=f.reopen();
 const original=await restored.market.refresh(f.channel,id);
 assert.equal(original.current!.questions[0]?.operation,question.operation);
 const answered=await restored.market.action(f.channel,id,randomUUID(),original.current!.head,'reply','重新核实',question.operation);
 assert.equal(answered.current!.questions.length,0);
});

test('product market metadata is local to the instance, explicitly overridable and never a credential file',async t=>{
 const {productMarket,connectionFrom}=await import('./legacy-dispatch/market-github.ts');
 const {mkdirSync,writeFileSync,symlinkSync,unlinkSync,chmodSync}=await import('node:fs');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'market-config-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const root=join(dir,'launcher'),file=join(root,'market.json');
 mkdirSync(root,{mode:0o700});
 const route={repo:'example/test',login:'example',publisher:1,repositoryId:'XYZ',anchor:'a'.repeat(40)};
 const read=(env:NodeJS.ProcessEnv={})=>connectionFrom({AURORA_MARKET_CONNECTION:productMarket(dir,env)});
 assert.equal(read(),null);
 writeFileSync(file,JSON.stringify(route),{mode:0o600});
 assert.deepEqual(read(),route);
 assert.equal(read({AURORA_MARKET_CONNECTION:''}),null);
 assert.throws(()=>read({AURORA_MARKET_CONNECTION:'invalid'}));
 chmodSync(file,0o644);assert.throws(()=>read());chmodSync(file,0o600);
 for(const text of ['',JSON.stringify({...route,token:'reject'}),JSON.stringify({...route,repositoryId:null}),JSON.stringify(route).replace('{','{"publisher":1,')]){
  writeFileSync(file,text);assert.throws(()=>read());
 }
 unlinkSync(file);writeFileSync(join(root,'other'),JSON.stringify(route),{mode:0o600});
 symlinkSync(join(root,'other'),file);assert.throws(()=>read());
});

import {marketAgent} from './legacy-dispatch/market-agent.ts';
test('same account open publication → Qoder tool → original delivery bytes survive publisher reopen',async t=>{
 const f=fixture(t),{id,workspaceId}=f.input;
 await f.r.market.publish(f.channel,{...f.input,recipient:'开放领取'},'open');
 const a=marketAgent({...f.channel,async jobs(){return [id];},async activation(){return 0;}},join(f.dir,'isolated-agent'));
 const [ticket]=await a.list();assert(ticket&&!ticket.directed);
 const own=await a.act('qoder','claim',id,ticket.head);
 const work=await a.act('qoder','start',id,own.head);
 writeFileSync(join(work.output!,'delivery.json'),JSON.stringify({title:'执行回执',kind:'final',summary:'原件',body:'核对原文',files:['result.txt']}));
 writeFileSync(join(work.output!,'result.txt'),'42');
 await a.act('qoder','deliver',id,work.head);
 const r=f.reopen();
 await r.market.collect(f.channel,id);
 await r.market.collect(f.channel,id);
 const reopened=f.reopen(),deliveries=reopened.deliveries.list(workspaceId,id).deliveries;
 assert.equal(deliveries.length,1);
 const detail=await reopened.deliveries.detail(workspaceId,id,deliveries[0]!.id,1);
 assert.equal(detail.body?.text,'核对原文');
 assert(detail.materials.some(m=>m.content?.sha256===digest('42')&&m.state==='ready'));
});

import type {Handoff} from '../../src/shared/collaboration-contracts.ts';
import {verifyDatabase} from '../../src/server/backup-snapshot.ts';

function syntheticSeal(h:Handoff,data:string,event:MarketEvent,parent:string){
 const confirmedAt=Date.now(),mailAuthorization={
  v:1,root:base,repositoryId:'ID',publisher:1,target:2,job:h.taskId,handoff:h.id,operation:event.operation,
  parent,digest:digest(data),authorizationId:randomUUID(),device:'a'.repeat(64),issuer:'b'.repeat(64),tool:'codex',
  confirmedAt,expiresAt:confirmedAt+7_200_000,signature:Buffer.alloc(64,1).toString('base64url'),
 };
 return JSON.stringify({...JSON.parse(data),mailAuthorization});
}

test('market binds the exact authorization to one pending operation and reuses it after restart',async t=>{
 const f=fixture(t),{workspaceId,id,operationId}=f.input;
 let calls=0,sealed='';
 f.channel.verify=async()=>{throw Error('offline');};
 const v=await f.r.market.publish(f.channel,f.input,'directed',{seal(h,data,event,parent){
  calls++;
  assert.equal(h.taskId,id);assert.equal(event.handoff,h.id);assert.equal(event.job,id);
  assert.equal(event.digest,digest(data));assert.equal(event.operation,operationId);assert.equal(parent,base);
  sealed=syntheticSeal(h,data,event,parent);return sealed;
 }});
 assert.equal(calls,1);assert.equal(v.intent?.state,'pending');
 assert.equal(v.intent?.event.digest,digest(sealed));assert.equal(f.rows.length,0);
 const db=new DatabaseSync(join(f.dir,'aurora.sqlite'),{readOnly:true});
 try{
  const saved=db.prepare("SELECT * FROM agent_mail_records WHERE kind='seal'").get()!;
  assert.equal(saved.actor,'synthetic:publisher');assert.equal(saved.workspace_id,workspaceId);
  assert.equal(saved.id,operationId);assert.equal(saved.task_id,id);
  assert.deepEqual(JSON.parse(String(saved.payload)),{key:operationId,task:id,mailAuthorization:JSON.parse(sealed).mailAuthorization});
  verifyDatabase(db,workspaceId,{kind:'local',id:'synthetic:publisher',name:'发布人'});
 }finally{db.close();}
 const market=f.reopen().market;
 f.channel.verify=async()=>{};
 await market.publish(f.channel,f.input,'directed',{seal(){throw Error('unexpected re-sign');}});
 await market.send(f.channel,id,operationId,a=>a.authorizationId===JSON.parse(sealed).mailAuthorization.authorizationId);
 await market.send(f.channel,id,operationId);
 assert.equal(f.rows.length,1);assert.equal(f.rows[0]!.event.digest,digest(sealed));
 assert.equal(f.payload.get(operationId),sealed);
});

test('market refuses to authorize an open job or a live proposal and rolls back malformed packages',async t=>{
 const f=fixture(t),m=f.r.market,{id,workspaceId:w}=f.input;
 await assert.rejects(m.publish(f.channel,{...f.input,recipient:'开放领取'},'open',{seal:syntheticSeal}));
 const change=(edit:(packet:Record<string,unknown>,authorization:Record<string,unknown>)=>void)=>({
  seal(...args:Parameters<typeof syntheticSeal>){
   const packet=JSON.parse(syntheticSeal(...args)); edit(packet,packet.mailAuthorization);return JSON.stringify(packet);
  },
 });
 for(const mail of [
  change(p=>{p.body='altered';}),change(p=>{p.extra=true;}),change(p=>{p.body='x'.repeat(980000);}),
  ...[{email:'synthetic@example.org'},{privateKey:'synthetic'},{autoReceive:true},{target:3},{tool:'unsupported'},
   {parent:'1'.repeat(40)},{digest:'f'.repeat(64)},{operation:randomUUID()},{confirmedAt:1,expiresAt:7_200_001},
  ].map(fields=>change((_,a)=>Object.assign(a,fields))),
 ]) {
  await assert.rejects(m.publish(f.channel,f.input,'directed',mail));
  assert.equal(f.r.collaboration.view(w,id).handoffs.length,0);
  assert.equal(m.view(id).intent,null);assert.equal(f.rows.length,0);
 }
 const h=(await m.publish(f.channel,f.input,'directed',{seal:syntheticSeal},()=>true)).current!.active!;
 f.push({...make('claim',2,h,1).event,job:id});
 await m.refresh(f.channel,id);updateBrief(f);
 const c=f.r.collaboration.view(w,id);
 await assert.rejects(m.publish(f.channel,{...f.input,operationId:randomUUID(),expectedRevision:c.item.revision,
  expectedCollaborationRevision:c.revision,expectedBriefVersion:2,kind:'update',predecessorId:h},'directed',{seal:syntheticSeal}));
 assert.equal(f.rows.length,2);
});

test('market rechecks the original recipient on sealed replacement and rejects altered proof on restart and backup',async t=>{
 const f=fixture(t),m=f.r.market,{id,workspaceId:w}=f.input;
 const h=(await m.publish(f.channel,f.input,'directed')).current!.active!;
 assert.equal(Object.hasOwn(JSON.parse(f.payload.get(f.input.operationId)!),'mailAuthorization'),false);
 updateBrief(f);
 const c=f.r.collaboration.view(w,id),operationId=randomUUID();
 const input={...f.input,operationId,expectedRevision:c.item.revision,expectedCollaborationRevision:c.revision,
  expectedBriefVersion:2,kind:'update' as const,predecessorId:h};
 f.channel.lookup=async()=>3;
 await assert.rejects(m.publish(f.channel,input,'directed',{seal:syntheticSeal}));
 assert.equal(f.rows.length,1);
 f.channel.lookup=async()=>2;
 f.channel.verify=async()=>{throw Error('offline');};
 const proposal=await m.publish(f.channel,input,'directed',{seal:syntheticSeal});
 assert.equal(proposal.intent?.event.kind,'replace');
 const db=new DatabaseSync(join(f.dir,'aurora.sqlite'));
 try{
  const row=db.prepare("SELECT payload FROM agent_mail_records WHERE kind='seal' AND id=?").get(operationId)!;
  const stored=JSON.parse(String(row.payload));
  assert.equal(stored.mailAuthorization.parent,f.rows[0]!.sha);
  stored.mailAuthorization.autoReceive=true;
  db.prepare("UPDATE agent_mail_records SET payload=? WHERE kind='seal' AND id=?").run(JSON.stringify(stored),operationId);
  assert.throws(()=>verifyDatabase(db,w,{kind:'local',id:'synthetic:publisher',name:'发布人'}));
 }finally{db.close();}
 f.channel.verify=async()=>{};
 await assert.rejects(f.reopen().market.send(f.channel,id,operationId,()=>true));
 assert.equal(f.rows.length,1);
});

test('A03/M08 a restored seal alone cannot authorize a pending or unknown write',async t=>{
 for(const pending of [true,false]){
  const f=fixture(t),{id,operationId}=f.input,{verify,append}=f.channel;
  if(pending)f.channel.verify=async()=>{throw Error('offline');};
  else f.channel.append=async()=>{throw Error('timeout');};
  const before=await f.r.market.publish(f.channel,f.input,'directed',{seal:syntheticSeal},()=>true);
  assert.equal(before.intent?.state,pending?'pending':'unknown');
  f.channel.verify=verify;f.channel.append=append;
  const m=f.reopen().market;
  if(!pending)assert.equal((await m.send(f.channel,id,operationId)).intent?.state,'unknown');
  await assert.rejects(m.send(f.channel,id,operationId));
  await assert.rejects(m.send(f.channel,id,operationId,()=>false));
  assert.equal(f.rows.length,0);
  assert.equal(m.view(id).intent?.state,before.intent?.state);
 }
});

test('A03/M08 losing the pair before conditional write blocks commit but keeps lost receipts readable',async t=>{
 const f=fixture(t),{id,operationId}=f.input,m=f.r.market,append=f.channel.append;
 let paired=true;
 f.channel.append=async(e,parent,data,check)=>{
  paired=false;check?.();
  return append(e,parent,data);
 };
 const pending=await m.publish(f.channel,f.input,'directed',{seal:syntheticSeal},()=>paired);
 assert.equal(f.rows.length,0);
 assert.equal(pending.intent?.state,'unknown');
 paired=true;
 await m.refresh(f.channel,id);
 f.channel.append=async(...a)=>{await append(...a);throw Error('lost');};
 assert.equal((await m.send(f.channel,id,operationId,()=>paired)).intent?.state,'unknown');
 paired=false;
 assert.equal((await m.send(f.channel,id,operationId,()=>paired)).intent,null);
 assert.equal(f.rows.length,1);
});

async function autoReceipt(t:TestContext){
 const f=fixture(t),{id,workspaceId:w}=f.input,m=f.r.market;
 const h=(await m.publish(f.channel,f.input,'directed')).current!.active!;
 for(const k of ['claim','start'] as const)f.push({...make(k,2,h,1).event,job:id});
 const deliver=async()=>{
  const operation=randomUUID(),text=JSON.stringify({title:'成果',summary:'核对',kind:'final',body:'正文',files:[]});
  f.payload.set(operation,text);f.push({...make('deliver',2,h,1).event,job:id,digest:digest(text),operation});
  return {operation,head:(await m.refresh(f.channel,id)).current!.head};
 };
 return {f,id,w,m,deliver,...await deliver()};
}

test('A11 automatic receipt stops on unpair during download and at the final delivery transaction',async t=>{
 for(const phase of ['download','transaction']){
  const {f,id,w,m,operation,head}=await autoReceipt(t);
  let paired=true;
  if(phase==='download'){
   const download=f.channel.download;
   f.channel.download=async row=>{paired=false;return download(row);};
  }else{
   const receive=f.r.deliveries.receive;
   f.r.deliveries.receive=(...args)=>{paired=false;return receive(...args);};
  }
  await assert.rejects(m.receive(f.channel,id,operation,{head,valid:()=>paired}));
  assert.equal(paired,false);
  assert.equal(f.r.deliveries.list(w,id).deliveries.length,0);
  assert.equal(m.view(id).received.length,0);
  assert.equal((await m.receive(f.channel,id,operation)).received.length,1);
 }
});

test('A11 a stop during download prevents automatic receipt against a stale market head',async t=>{
 const {f,id,m,operation,head}=await autoReceipt(t);
 const download=f.channel.download;
 f.channel.download=async row=>{
  await m.action(f.channel,id,randomUUID(),head,'stop','停止执行');
  return download(row);
 };
 await assert.rejects(m.receive(f.channel,id,operation,{head,valid:()=>true}));
 assert.equal(m.view(id).current?.stopping,true);
 assert.equal(m.view(id).received.length,0);
});

test('A11 a supplement for this handoff blocks further automatic intake, manual receive remains available',async t=>{
 const {f,id,w,m,operation,head,deliver}=await autoReceipt(t);
 const original=await m.receive(f.channel,id,operation,{head,valid:()=>true});
 const c=f.r.collaboration.view(w,id);
 await f.r.acceptance.write({workspaceId:w,operationId:randomUUID(),taskId:id,deliveryId:String(original.received[0]!.delivery_id),version:1,
  expectedRevision:c.item.revision,expectedCollaborationRevision:c.revision,decision:'supplement',note:'请补充',completeTask:false,
  previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const next=await deliver();
 await assert.rejects(m.receive(f.channel,id,next.operation,{head:next.head,valid:()=>true}));
 assert.equal(m.view(id).received.length,1);
 assert.equal((await m.receive(f.channel,id,next.operation)).received.length,2);
});

test('A12 a stage delivered under a signed mail grant cannot pass acceptance',async t=>{
 const f=fixture(t),{id,workspaceId:w}=f.input,m=f.r.market;
 const h=(await m.publish(f.channel,f.input,'directed',{seal:syntheticSeal},()=>true)).current!.active!;
 for(const k of ['claim','start'] as const)f.push({...make(k,2,h,1).event,job:id});
 const operation=randomUUID(),text=JSON.stringify({title:'阶段记录',summary:'中间状态',kind:'stage',body:'阶段明细',files:[]});
 f.payload.set(operation,text);f.push({...make('deliver',2,h,1).event,job:id,digest:digest(text),operation});
 const head=(await m.refresh(f.channel,id)).current!.head;
 const received=(await m.receive(f.channel,id,operation,{head,valid:()=>true})).received;
 const deliveryId=received[0]!.delivery_id;
 assert.equal(typeof deliveryId,'string');
 const ctx=await f.r.acceptance.context(w,id,String(deliveryId),1);
 assert.equal(ctx.canAccept,false);
});

for(const mode of ['standalone','offline'] as const)test('B05 '+mode+' prepares a reassignment without activating it during an uncertain or running publication',async t=>{
 const f=fixture(t),{workspaceId,id}=f.input,append=f.channel.append;
 f.channel.append=async(...a)=>{await append(...a);throw Error('lost');};
 assert.equal((await f.r.market.publish(f.channel,f.input,'directed')).intent?.state,'unknown');
 const handoffId=f.rows[0]!.event.handoff;
 for(const claimed of [false,true]){
  f.close();
  const store=mode==='offline'?openCoreStore(f.dir):openWorkspaceStore(f.dir);
  try{
   const r=store.forActor(f.actor),c=r.collaboration;
   const read=()=>c.view(workspaceId,id),before=read();
   const op=()=>({workspaceId,id,operationId:randomUUID(),expectedRevision:read().item.revision,expectedCollaborationRevision:read().revision});
   const input={...f.input,...op(),kind:'reassign' as const,predecessorId:handoffId,recipient:'other'};
   const draft=(await c.prepare(input)).handoff!;
   assert.equal((await c.prepare(input)).handoff!.id,draft.id);
   const prepared=read();
   assert.equal(prepared.handoffs.length,before.handoffs.length+1);
   assert.equal(prepared.handoffs.find(h=>h.id===draft.id)!.state.send,'unrecorded');
   assert.equal(prepared.currentHandoffId,before.currentHandoffId);
   assert.equal(prepared.adoptedHandoffId,before.adoptedHandoffId);
   assert.equal(prepared.item.status,before.item.status);
   for(const kind of ['sent','accepted','stopped'] as const){
    const attempt={...op(),handoffId:kind==='sent'?draft.id:handoffId,kind,evidence:'人工',occurredAt:null,materialsProvided:true,rightsDisposition:'已核',priorStateBasis:''};
    await assert.rejects(c.fact(attempt),{code:claimed&&kind==='sent'?'ACTIVE_EXECUTOR':'HANDOFF_CONFLICT'});
    assert.equal(r.operationResult(workspaceId,attempt.operationId),null);
   }
   assert.deepEqual(read(),prepared);
   assert.equal(f.rows.length,claimed?3:1);
  }finally{store.close();}
  const original=f.reopen();
  if(!claimed){
   for(const kind of ['claim','start'] as const)f.push({...make(kind,2,handoffId,1).event,job:id});
  }
  await original.market.refresh(f.channel,id);
  const restored=original.collaboration.view(workspaceId,id);
  assert.equal(restored.item.status,'running');
  assert.equal(restored.adoptedHandoffId,handoffId);
  assert.equal(restored.currentHandoffId,handoffId);
  assert.equal(f.rows.length,3);
 }
});

test('A16 old market follow-up requires independent evidence and cannot project a new market receipt',async t=>{
 const f=fixture(t),{id,workspaceId}=f.input;
 await f.r.market.publish(f.channel,f.input,'directed');
 const handoffId=f.rows[0]!.event.handoff;
 for(const k of ['claim','start'] as const)f.push({...make(k,2,handoffId,1).event,job:id});
 await f.r.market.refresh(f.channel,id);
 const r=f.reopen(),c=r.collaboration,prior=r.market.view(id),before=c.view(workspaceId,id);
 assert.equal(before.adoptedHandoffId,handoffId);
 const evidence={workspaceId,id,operationId:randomUUID(),expectedRevision:before.item.revision,expectedCollaborationRevision:before.revision,
  handoffId,kind:'stopped' as const,evidence:'原执行方已书面确认停妥',occurredAt:null,materialsProvided:false,rightsDisposition:'访问已撤回',priorStateBasis:''};
 await assert.rejects(c.fact(evidence),{code:'HANDOFF_CONFLICT'});
 const stop={...evidence,priorStateBasis:'人工核对原仓库和执行记录，确认没有其他进行中的任务'};
 await assert.rejects(c.fact({...stop,kind:'resend',materialsProvided:true}),{code:'HANDOFF_CONFLICT'});
 await assert.rejects(c.fact({...stop,rightsDisposition:''}));
 assert.deepEqual(c.view(workspaceId,id),before);
 await c.fact(stop);await c.fact(stop);
 const reopened=f.reopen(),v=reopened.collaboration.view(workspaceId,id);
 assert.equal(v.currentHandoffId,null);assert.equal(v.adoptedHandoffId,null);
 assert.equal(v.facts.length,before.facts.length+1);
 assert.equal(v.facts.at(-1)?.source,'manual');assert.equal(v.facts.at(-1)?.kind,'stopped');
 assert.deepEqual(reopened.market.view(id).events,prior.events);assert.equal(f.rows.length,3);
});
