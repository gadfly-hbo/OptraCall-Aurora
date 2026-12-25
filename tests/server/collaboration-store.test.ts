import assert from 'node:assert/strict';
import {test,mock} from 'node:test';
import type {TestContext} from 'node:test';
import {mkdtempSync,realpathSync,rmSync,readFileSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {createRootCommands} from '../../src/server/root-commands.ts';
import {createContentCommands} from '../../src/server/content-commands.ts';
import type {PrepareHandoffInput,ManualFactInput,ManualFactKind,CollaborationRequestInput} from '../../src/shared/collaboration-contracts.ts';
import {handoffReferenceKey} from '../../src/shared/collaboration-contracts.ts';
const actor={kind:'local' as const,id:'synthetic:handoff-registrar',name:'实际登记人'};
const code=(wanted:string)=>(e:unknown)=>!!e&&typeof e==='object'&&'code'in e&&e.code===wanted;
function fixture(t:TestContext){const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-handoff-store-'))),store=openWorkspaceStore(dir),r=store.forActor(actor),w=store.workspace.id,c=r.createCase({workspaceId:w,operationId:randomUUID(),name:'合成Case'}),task=r.createTask({workspaceId:w,operationId:randomUUID(),caseId:c.id,name:'合成Task',owner:{kind:'person',name:'业务负责人'},initialBrief:{body:'# 工作要求\r\n\r\n交付真实结果；验收核对证据和未知。\r\n',references:[],providedBy:'外部提供者'}});t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {dir,store,r,w,task,c,h:r.collaboration,files:store.contentsForActor(actor)};}
type Fixture=ReturnType<typeof fixture>;
function prepare(f:Fixture,patch:Partial<PrepareHandoffInput>={}):PrepareHandoffInput {const v=f.h.view(f.w,f.task.id);return {workspaceId:f.w,operationId:randomUUID(),id:f.task.id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,expectedBriefVersion:f.r.briefs.view(f.w,f.task.id).current!.version,kind:'initial',predecessorId:null,recipient:'外部对象甲',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:false,note:'',...patch};}
function fact(f:Fixture,handoffId:string,kind:ManualFactKind,patch:Partial<ManualFactInput>={}):ManualFactInput {const v=f.h.view(f.w,f.task.id);return {workspaceId:f.w,operationId:randomUUID(),id:f.task.id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId,kind,evidence:'合成人工依据，不是可信渠道回执',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:'',...patch};}
function request(f:Fixture,handoffId:string,kind:CollaborationRequestInput['kind'],patch:Partial<CollaborationRequestInput>={}):CollaborationRequestInput{const v=f.h.view(f.w,f.task.id);return {workspaceId:f.w,operationId:randomUUID(),id:f.task.id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId,kind,message:'合成请求内容',waitingFor:'external',sent:true,...patch};}
async function content(f:Fixture,b=Buffer.from('原件\r\n')){return f.files.save({workspaceId:f.w,operationId:randomUUID(),name:'原件.txt',sizeBytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),mediaType:'text/plain',representation:{kind:'text',coverage:'full'}},b);}
function saveBrief(f:Fixture,body:string){const b=f.r.briefs.view(f.w,f.task.id);const d=f.r.briefs.saveDraft({workspaceId:f.w,id:f.task.id,operationId:randomUUID(),expectedDraftRevision:b.draft?.revision??0,baseVersion:b.current!.version,baseTaskRevision:b.item.revision,body,references:b.current!.references,reason:'合成新要求',providedBy:''});return f.r.briefs.save({workspaceId:f.w,id:f.task.id,operationId:randomUUID(),expectedRevision:d.item.revision,expectedVersion:d.current!.version,draftRevision:d.draft!.revision});}

test('H03/04: preparation, copy, send, receipt, acceptance and start are distinct immutable manual facts',async t=>{
 const f=fixture(t),input=prepare(f),receipt=await f.h.prepare(input),id=receipt.handoff!.id;
 assert.equal(receipt.item.status,f.task.status);assert.equal(f.h.view(f.w,f.task.id).currentHandoffId,null);assert.equal(f.r.tasks.detail(f.w,f.task.id).externalHistory,'never');
 await f.h.fact(fact(f,id,'copied'));assert.equal(f.h.view(f.w,f.task.id).item.status,f.task.status);assert.equal(f.r.tasks.detail(f.w,f.task.id).externalHistory,'never');
 await f.h.fact(fact(f,id,'sent'));assert.equal(f.h.view(f.w,f.task.id).item.status,'queued');assert.equal(f.h.view(f.w,f.task.id).adoptedHandoffId,null);
 await f.h.fact(fact(f,id,'received'));assert.equal(f.h.view(f.w,f.task.id).handoffs[0]!.state.external,'received');
 await f.h.fact(fact(f,id,'accepted'));assert.equal(f.h.view(f.w,f.task.id).item.status,'queued');assert.equal(f.h.view(f.w,f.task.id).adoptedHandoffId,id);
 await f.h.fact(fact(f,id,'started'));const v=f.h.view(f.w,f.task.id);assert.equal(v.item.status,'running');assert.equal(v.handoffs[0]!.state.external,'running');assert.equal(v.item.owner!.name,'业务负责人');assert.ok(v.facts.every(x=>x.actor.id===actor.id&&x.occurredAt===null));assert.equal(v.facts.at(-1)!.source,'manual');assert.equal(f.r.tasks.detail(f.w,f.task.id).externalHistory,'recorded');
 assert.deepEqual((await f.h.prepare(input)).handoff,receipt.handoff);assert.equal(f.h.view(f.w,f.task.id).handoffs.length,1);
 const db=new DatabaseSync(join(f.dir,'aurora.sqlite'));try{assert.throws(()=>db.exec("UPDATE handoffs SET recipient='篡改'"),/immutable/);assert.throws(()=>db.exec('DELETE FROM collaboration_facts'),/immutable/);}finally{db.close();}
});

test('H02/03: selected exact refs export only selected records and preserve the original CRLF/bytes/actor',async t=>{
 const f=fixture(t),b=Buffer.from('确切正文\r\n'),stored=await content(f,b),before=f.r.briefs.view(f.w,f.task.id),d=f.r.briefs.saveDraft({workspaceId:f.w,id:f.task.id,operationId:randomUUID(),expectedDraftRevision:0,baseVersion:1,baseTaskRevision:before.item.revision,body:'交付和验收要求\r\n',references:[{kind:'input',workspaceId:f.w,id:randomUUID(),title:'选中的明确输入',note:'仅这一份',url:''},{kind:'input',workspaceId:f.w,id:randomUUID(),title:'未选的私密输入',note:'不应导出',url:'https://example.invalid/'}],reason:'',providedBy:''});f.r.briefs.save({workspaceId:f.w,id:f.task.id,operationId:randomUUID(),expectedRevision:d.item.revision,expectedVersion:1,draftRevision:d.draft!.revision});
 const refs=f.r.briefs.view(f.w,f.task.id).current!.references,receipt=await f.h.prepare(prepare(f,{referenceKeys:[handoffReferenceKey(refs[0]!)],contentIds:[stored.content.id]})),h=receipt.handoff!;
 assert.equal(h.snapshot.brief.references.length,2);assert.equal(h.snapshot.references.length,1);const exported=f.h.markdown(f.w,f.task.id,h.id);assert.ok(exported.includes('仅这一份'));assert.ok(!exported.includes('未选的私密输入'));assert.ok(!exported.includes('example.invalid'));assert.equal(h.snapshot.brief.body,'交付和验收要求\r\n');assert.deepEqual(Buffer.from((await f.files.read(f.w,stored.content.id)).bytes),b);
});

test('H02/08: missing files/unknown selected refs and semantic gaps fail before formal handoff without rewriting old content',async t=>{
 const f=fixture(t),stored=await content(f);unlinkSync(join(f.dir,'contents',stored.content.id,'payload'));await assert.rejects(f.h.prepare(prepare(f,{contentIds:[stored.content.id]})),code('MATERIAL_UNAVAILABLE'));await assert.rejects(f.h.prepare(prepare(f,{referenceKeys:['not-a-selected-saved-ref']})),code('INVALID_REFERENCE'));assert.equal(f.h.view(f.w,f.task.id).revision,0);assert.deepEqual(f.files.get(f.w,stored.content.id),stored.content);
 saveBrief(f,'一份未分章节的任意要求');await assert.rejects(f.h.prepare(prepare(f)),code('REQUIREMENTS_CONFIRMATION'));const saved=await f.h.prepare(prepare(f,{requirementsConfirmed:true}));assert.equal(saved.handoff!.snapshot.brief.body,'一份未分章节的任意要求');
});

test('H05/08: concurrent identical operations have one original result; distinct operations cannot both use the same baseline',async t=>{
 const f=fixture(t),i=prepare(f),a=await Promise.all([f.h.prepare(i),f.h.prepare(i),f.h.prepare(i)]);assert.deepEqual(a[0],a[1]);assert.deepEqual(a[0],a[2]);assert.equal(f.h.view(f.w,f.task.id).handoffs.length,1);
 const x=prepare(f,{kind:'reassign',predecessorId:a[0]!.handoff!.id,recipient:'另一份候选'}),y={...x,operationId:randomUUID()};const result=await Promise.allSettled([f.h.prepare(x),f.h.prepare(y)]);assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.h.view(f.w,f.task.id).handoffs.length,2);
});

test('H02/08: changes while exact bytes are read preserve the input and reject a stale preparation',async t=>{
 const f=fixture(t),stored=await content(f),i=prepare(f,{contentIds:[stored.content.id]});let release=()=>{},entered=()=>{};const gate=new Promise<void>(r=>release=r),start=new Promise<void>(r=>entered=r),read=f.files.read.bind(f.files),db=new DatabaseSync(join(f.dir,'aurora.sqlite'));t.after(()=>db.close());
 const port={...f.files,async read(...args:Parameters<typeof read>){entered();await gate;return read(...args);}},r=createRootCommands(db,f.w,actor,port);const pending=r.collaboration.prepare(i);await start;saveBrief(f,'交付修订结果，验收逐项核对');release();await assert.rejects(pending,code('REVISION_CONFLICT'));assert.equal(f.h.view(f.w,f.task.id).handoffs.length,0);assert.equal(i.recipient,'外部对象甲');
});

test('H05: new saved Brief and sent proposal do not replace adopted requirements until explicit adoption',async t=>{
 const f=fixture(t),one=(await f.h.prepare(prepare(f))).handoff!;await f.h.fact(fact(f,one.id,'sent'));await f.h.fact(fact(f,one.id,'accepted'));await f.h.fact(fact(f,one.id,'started'));saveBrief(f,'交付新版内容；验收核对新版证据。');
 const two=(await f.h.prepare(prepare(f,{kind:'update',predecessorId:one.id}))).handoff!;await f.h.fact(fact(f,two.id,'sent'));let v=f.h.view(f.w,f.task.id);assert.equal(v.currentHandoffId,one.id);assert.equal(v.adoptedHandoffId,one.id);assert.equal(v.item.status,'running');
 await f.h.fact(fact(f,two.id,'adopted'));v=f.h.view(f.w,f.task.id);assert.equal(v.currentHandoffId,two.id);assert.equal(v.adoptedHandoffId,two.id);assert.equal(v.item.status,'queued');assert.equal(v.handoffs.find(h=>h.id===two.id)!.state.external,'accepted');assert.equal(v.handoffs.find(h=>h.id===two.id)!.state.started,false);await f.h.fact(fact(f,two.id,'started'));assert.equal(v.handoffs.find(h=>h.id===one.id)!.state.external,'superseded');assert.equal(f.h.handoff(f.w,f.task.id,one.id).handoff.snapshot.brief.version,1);
 await f.h.fact(fact(f,one.id,'started',{occurredAt:'2026-01-01T00:00:00.000Z'}));assert.equal(f.h.view(f.w,f.task.id).currentHandoffId,two.id);
});

test('H05/06: stop request never fakes stop; a replacement becomes effective only after the prior engagement and rights are settled',async t=>{
 const f=fixture(t),one=(await f.h.prepare(prepare(f))).handoff!;await f.h.fact(fact(f,one.id,'sent'));await f.h.fact(fact(f,one.id,'accepted'));await f.h.fact(fact(f,one.id,'started'));const two=(await f.h.prepare(prepare(f,{kind:'reassign',predecessorId:one.id,recipient:'外部对象乙'}))).handoff!;
 f.h.request(request(f,one.id,'stop'));assert.equal(f.h.view(f.w,f.task.id).handoffs[0]!.state.external,'running');await assert.rejects(f.h.fact(fact(f,two.id,'sent')),code('ACTIVE_EXECUTOR'));await assert.rejects(f.h.fact(fact(f,one.id,'stopped')),code('INVALID_INPUT'));
 await f.h.fact(fact(f,one.id,'stopped',{rightsDisposition:'已核对旧方已停止且旧访问不再提供'}));await f.h.fact(fact(f,two.id,'sent'));await f.h.fact(fact(f,two.id,'accepted'));assert.equal(f.h.view(f.w,f.task.id).currentHandoffId,two.id);assert.equal(f.h.view(f.w,f.task.id).item.status,'queued');
});

test('H06: multiple clarification requests, matching replies and local termination leave external facts independent',async t=>{
 const f=fixture(t),h=(await f.h.prepare(prepare(f))).handoff!;await f.h.fact(fact(f,h.id,'sent'));await f.h.fact(fact(f,h.id,'accepted'));const a=f.h.request(request(f,h.id,'clarification')),b=f.h.request(request(f,h.id,'clarification',{message:'第二个独立问题',waitingFor:'local'}));assert.notEqual(a.recordId,b.recordId);
 let v=f.h.view(f.w,f.task.id);f.h.updateRequest({workspaceId:f.w,operationId:randomUUID(),id:f.task.id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,requestId:a.recordId,action:'answer',response:'仅回复第一问',occurredAt:null});v=f.h.view(f.w,f.task.id);assert.equal(v.requests.find(r=>r.id===a.recordId)!.state,'answered');assert.equal(v.requests.find(r=>r.id===b.recordId)!.state,'sent');
 await f.h.fact(fact(f,h.id,'blocked'));assert.equal(f.h.view(f.w,f.task.id).item.status,'queued');await f.h.fact(fact(f,h.id,'local_terminated',{evidence:'本地管理结束，不推定外部停止'}));v=f.h.view(f.w,f.task.id);assert.equal(v.item.status,'terminated');assert.equal(v.handoffs[0]!.state.external,'accepted');assert.equal(v.handoffs[0]!.state.blocked,true);assert.throws(()=>f.r.tasks.restore({workspaceId:f.w,operationId:randomUUID(),id:f.task.id,expectedRevision:v.item.revision,reason:'不得绕过原协作'}),code('INVALID_STATE'));
});

test('H07: real external traces protect organization despite status; closed parents allow original facts but reject new work',async t=>{
 const f=fixture(t),h=(await f.h.prepare(prepare(f))).handoff!;await f.h.fact(fact(f,h.id,'sent'));const v=f.h.view(f.w,f.task.id);assert.throws(()=>f.r.tasks.organize({workspaceId:f.w,operationId:randomUUID(),id:f.task.id,expectedRevision:v.item.revision,projectId:null}),code('PROJECT_RETIRED'));
 f.r.closeRoot('case',{workspaceId:f.w,operationId:randomUUID(),id:f.c.id,expectedRevision:f.r.get('case',f.w,f.c.id).revision,reason:'结束父级',outcome:'completed'});await f.h.fact(fact(f,h.id,'accepted'));await f.h.fact(fact(f,h.id,'started'));assert.equal(f.h.view(f.w,f.task.id).item.status,'running');await assert.rejects(f.h.prepare(prepare(f,{kind:'reassign',predecessorId:h.id,recipient:'不能借收尾开新轮'})),code('PARENT_CLOSED'));
});

test('H08: event failure rolls back handoff/head/task/receipt together and keeps already stored original bytes',async t=>{
 const f=fixture(t),stored=await content(f),i=prepare(f,{contentIds:[stored.content.id]}),db=new DatabaseSync(join(f.dir,'aurora.sqlite'));t.after(()=>db.close());db.exec("CREATE TRIGGER reject_handoff_event BEFORE INSERT ON collaboration_events BEGIN SELECT RAISE(ABORT,'controlled event failure');END;");await assert.rejects(f.h.prepare(i));assert.equal(f.h.view(f.w,f.task.id).revision,0);assert.equal(f.h.view(f.w,f.task.id).handoffs.length,0);assert.equal(f.r.operationResult(f.w,i.operationId),null);assert.equal(f.r.get('task',f.w,f.task.id).revision,f.task.revision);assert.ok(readFileSync(join(f.dir,'contents',stored.content.id,'payload')).length);db.exec('DROP TRIGGER reject_handoff_event');assert.equal((await f.h.prepare(i)).handoff!.snapshot.contents[0]!.id,stored.content.id);
});

test('H08: actual COMMIT with lost acknowledgement shares quarantine and restart finds the one immutable original handoff',async t=>{
 const f=fixture(t),i=prepare(f),db=new DatabaseSync(join(f.dir,'aurora.sqlite')),files=createContentCommands(db,f.w,actor,f.dir),r=createRootCommands(db,f.w,actor,files),exec=db.exec.bind(db);let hit=false;
 const patch=mock.method(db,'exec',(sql:string)=>{const value=exec(sql);if(sql==='COMMIT'&&!hit){hit=true;throw Error('controlled lost COMMIT ACK');}return value;});await assert.rejects(r.collaboration.prepare(i),code('STORAGE_UNKNOWN'));patch.mock.restore();assert.equal(hit,true);assert.throws(()=>r.collaboration.view(f.w,f.task.id),code('STORAGE_UNKNOWN'));assert.throws(()=>files.operation(f.w,randomUUID()),code('STORAGE_UNKNOWN'));
 const reopened=openWorkspaceStore(f.dir);t.after(()=>reopened.close());const next=reopened.forActor(actor),receipt=next.operationResult(f.w,i.operationId);assert.ok(receipt);assert.deepEqual(await next.collaboration.prepare(i),receipt);assert.equal(next.collaboration.view(f.w,f.task.id).handoffs.length,1);
});

test('H09: collaboration uses one source eventId and preserves occurrence-time Case/Project context',async t=>{
 const f=fixture(t),receipt=await f.h.prepare(prepare(f)),history=f.r.tasks.history(f.w,f.task.id),timeline=f.r.events(f.w,f.c.id);const a=history.events.find(e=>e.operationId===receipt.operationId)!,b=timeline.find(e=>e.operationId===receipt.operationId)!;assert.ok(a);assert.equal(a.id,b.id);assert.equal(a.projectId,null);assert.equal(a.action,'collaboration_changed');assert.deepEqual(a.changes,b.changes);
});

test('H04/09: local copy/export never advances the external last-known time or suppresses later real facts',async t=>{
 const f=fixture(t),h=(await f.h.prepare(prepare(f))).handoff!;await f.h.fact(fact(f,h.id,'sent',{occurredAt:'2026-12-01T00:00:00.000Z'}));await f.h.fact(fact(f,h.id,'accepted',{occurredAt:'2026-12-02T00:00:00.000Z'}));const before=f.h.view(f.w,f.task.id).handoffs[0]!.state;
 await f.h.fact(fact(f,h.id,'copied',{occurredAt:'2030-01-01T00:00:00.000Z'}));const after=f.h.view(f.w,f.task.id).handoffs[0]!.state;assert.equal(after.lastOccurredAt,before.lastOccurredAt);assert.equal(after.lastRecordedAt,before.lastRecordedAt);
 await f.h.fact(fact(f,h.id,'started',{occurredAt:'2026-12-03T00:00:00.000Z'}));assert.equal(f.h.view(f.w,f.task.id).item.status,'running');
});

test('H02/08: real content IO happens outside SQL transactions and cancellation cannot commit a late preparation',async t=>{
 const f=fixture(t),stored=await content(f),db=new DatabaseSync(join(f.dir,'aurora.sqlite'));t.after(()=>db.close());const exec=db.exec.bind(db),read=f.files.read.bind(f.files),abort=new AbortController();let transaction=false,reads=0;
 const patched=mock.method(db,'exec',(sql:string)=>{if(sql==='BEGIN IMMEDIATE')transaction=true;const value=exec(sql);if(sql==='COMMIT'||sql==='ROLLBACK')transaction=false;return value;});
 const port={...f.files,async read(...args:Parameters<typeof read>){assert.equal(transaction,false,'long actual content read must precede the short SQLite transaction');reads++;const result=await read(...args);abort.abort();return result;}},r=createRootCommands(db,f.w,actor,port);
 try{await assert.rejects(r.collaboration.prepare(prepare(f,{contentIds:[stored.content.id]}),{signal:abort.signal}),code('ABORTED'));}finally{patched.mock.restore();}assert.equal(reads,1);assert.equal(f.h.view(f.w,f.task.id).handoffs.length,0);assert.deepEqual((await f.files.read(f.w,stored.content.id)).content,stored.content);
});

test('H01/08: actor/space and operation namespaces cannot be forged through a handoff',async t=>{
 const f=fixture(t),stored=await content(f),i=prepare(f);await assert.rejects(f.h.prepare({...i,workspaceId:randomUUID()}),code('FORBIDDEN'));await assert.rejects(f.h.prepare({...i,actor:{kind:'local',id:'forged',name:'forged'}} as never),code('INVALID_INPUT'));
 const used=randomUUID();f.r.createCase({workspaceId:f.w,operationId:used,name:'原操作'});await assert.rejects(f.h.prepare({...i,operationId:used}),code('OPERATION_CONFLICT'));
 const other=f.store.forActor({...actor,id:'synthetic:other'});await assert.rejects(other.collaboration.prepare({...prepare(f),contentIds:[stored.content.id]}),code('FORBIDDEN'));assert.equal(f.h.view(f.w,f.task.id).handoffs.length,0);
});

test('H03/05: never-sent material can be replaced without fabricating an external stop; first requirements remain linked',async t=>{
 const f=fixture(t),first=(await f.h.prepare(prepare(f))).handoff!;
 const second=(await f.h.prepare(prepare(f,{kind:'reassign',predecessorId:first.id,recipient:'明确第二位接收者'}))).handoff!;
 await f.h.fact(fact(f,second.id,'sent'));assert.equal(f.h.view(f.w,f.task.id).currentHandoffId,second.id);
 assert.equal(f.h.view(f.w,f.task.id).facts.some(x=>x.kind==='stopped'||x.kind==='withdrawn'),false);
 await assert.rejects(f.h.prepare(prepare(f,{recipient:'第三位'})),code('HANDOFF_CONFLICT'));
});

test('H04: received is a separate manual stage, not a way to bypass unprovided material or create a duplicate first round',async t=>{
 const f=fixture(t),h=(await f.h.prepare(prepare(f))).handoff!;
 await assert.rejects(f.h.fact(fact(f,h.id,'received')),code('HANDOFF_CONFLICT'));
 await assert.rejects(f.h.prepare(prepare(f)),code('HANDOFF_CONFLICT'));
 assert.equal(f.h.view(f.w,f.task.id).handoffs.length,1);assert.equal(f.h.view(f.w,f.task.id).currentHandoffId,null);
});

test('H01/08: exact schema8 rows, operation receipts and original file bytes survive additive schema9 and a warm reopen',async t=>{
 const f=fixture(t),file=await content(f),originalReceipt=f.r.operationResult(f.w,file.operationId),beforeTask=f.r.tasks.detail(f.w,f.task.id);f.store.close();
 const {WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA}=await import('../../src/server/root-schema.ts'),{CASE_RECORD_SCHEMA}=await import('../../src/server/case-record-schema.ts'),{PROJECT_RECORD_SCHEMA}=await import('../../src/server/project-record-schema.ts'),{TASK_SCHEMA}=await import('../../src/server/task-schema.ts'),{BRIEF_SCHEMA}=await import('../../src/server/brief-schema.ts'),{CONTENT_SCHEMA}=await import('../../src/server/content-schema.ts'),{cpSync}=await import('node:fs');
 const oldDir=mkdtempSync(join(tmpdir(),'aurora-handoff-exact-v8-'));t.after(()=>rmSync(oldDir,{recursive:true,force:true}));const source=new DatabaseSync(join(f.dir,'aurora.sqlite')),old=new DatabaseSync(join(oldDir,'aurora.sqlite'));old.exec([WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA,CASE_RECORD_SCHEMA,PROJECT_RECORD_SCHEMA,TASK_SCHEMA,BRIEF_SCHEMA,CONTENT_SCHEMA].join(';'));
 const tables=old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all().map(x=>String(x.name)),rows:Record<string,unknown>={};tables.sort((a,b)=>Number(a==='root_operations')-Number(b==='root_operations'));old.exec('BEGIN IMMEDIATE');try{for(const name of tables){const values=source.prepare(`SELECT * FROM ${name}`).all();rows[name]=values;for(const row of values){const keys=Object.keys(row);old.prepare(`INSERT INTO ${name} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`).run(...Object.values(row));}}old.exec('COMMIT;PRAGMA application_id=1096110657;PRAGMA user_version=8');}finally{source.close();old.close();}cpSync(join(f.dir,'contents'),join(oldDir,'contents'),{recursive:true});
 const next=openWorkspaceStore(oldDir),r=next.forActor(actor);assert.equal(next.workspace.id,f.w);assert.deepEqual(r.tasks.detail(f.w,f.task.id),beforeTask);assert.deepEqual(r.operationResult(f.w,file.operationId),originalReceipt);assert.deepEqual(Buffer.from((await next.contentsForActor(actor).read(f.w,file.content.id)).bytes),Buffer.from('原件\r\n'));
 const check=new DatabaseSync(join(oldDir,'aurora.sqlite'));try{for(const name of tables)assert.deepEqual(check.prepare(`SELECT * FROM ${name}`).all(),rows[name],name);for(const name of ['handoffs','handoff_contents','collaboration_heads','collaboration_facts','collaboration_requests','collaboration_request_events','collaboration_events'])assert.equal(check.prepare(`SELECT count(*) n FROM ${name}`).get()!.n,0);assert.equal(check.prepare('PRAGMA user_version').get()!.user_version,36);}finally{check.close();next.close();}
 const bytes=readFileSync(join(oldDir,'aurora.sqlite'));openWorkspaceStore(oldDir).close();assert.deepEqual(readFileSync(join(oldDir,'aurora.sqlite')),bytes);
});

test('H05/08: adopted requirements remain superseded after their successor stops; an undated old fact cannot reactivate the old contract',async t=>{
 const f=fixture(t),first=(await f.h.prepare(prepare(f))).handoff!;for(const k of ['sent','accepted','started'] as const)await f.h.fact(fact(f,first.id,k));saveBrief(f,'新版交付完整结果；验收核对新版证据。');const second=(await f.h.prepare(prepare(f,{kind:'update',predecessorId:first.id}))).handoff!;for(const k of ['sent','adopted','started'] as const)await f.h.fact(fact(f,second.id,k));await f.h.fact(fact(f,second.id,'stopped',{rightsDisposition:'已结束新版原委托并核清旧访问'}));
 assert.equal(f.h.view(f.w,f.task.id).handoffs[0]!.state.external,'superseded');await f.h.fact(fact(f,first.id,'started',{occurredAt:null}));const v=f.h.view(f.w,f.task.id);assert.equal(v.currentHandoffId,null);assert.equal(v.item.status,'ready');assert.equal(v.facts.at(-1)!.applied,false);
});

test('H08: a local copy note cannot qualify unknown legacy external history for first manual sending',async t=>{
 const f=fixture(t);f.store.close();const {WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA}=await import('../../src/server/root-schema.ts'),{CASE_RECORD_SCHEMA}=await import('../../src/server/case-record-schema.ts'),{PROJECT_RECORD_SCHEMA}=await import('../../src/server/project-record-schema.ts');const dir=mkdtempSync(join(tmpdir(),'aurora-handoff-legacy-v5-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const old=new DatabaseSync(join(dir,'aurora.sqlite')),source=new DatabaseSync(join(f.dir,'aurora.sqlite'));old.exec([WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA,CASE_RECORD_SCHEMA,PROJECT_RECORD_SCHEMA].join(';'));for(const x of old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all()){const name=String(x.name);for(const row of source.prepare(`SELECT * FROM ${name}`).all()){const keys=Object.keys(row);old.prepare(`INSERT INTO ${name} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`).run(...Object.values(row));}}old.exec('PRAGMA application_id=1096110657;PRAGMA user_version=5');old.close();source.close();const store=openWorkspaceStore(dir);t.after(()=>store.close());const r=store.forActor(actor),h=r.collaboration,b=r.briefs.saveDraft({workspaceId:f.w,id:f.task.id,operationId:randomUUID(),expectedDraftRevision:0,baseVersion:0,baseTaskRevision:1,body:'交付完整结果，验收证据与未知。',references:[],reason:'',providedBy:''});r.briefs.save({workspaceId:f.w,id:f.task.id,operationId:randomUUID(),expectedRevision:1,expectedVersion:0,draftRevision:b.draft!.revision});const g={...f,store,r,h,files:store.contentsForActor(actor)},handoff=(await h.prepare(prepare(g))).handoff!;await h.fact(fact(g,handoff.id,'copied',{priorStateBasis:'这仅是本地复制备注，并不是外部历史核对。'}));await assert.rejects(h.fact(fact(g,handoff.id,'sent')),code('HANDOFF_CONFLICT'));await h.fact(fact(g,handoff.id,'sent',{priorStateBasis:'已实际核对原外部委托均已结束且旧访问已处置。'}));assert.equal(h.view(f.w,f.task.id).currentHandoffId,handoff.id);
});

test('H04/06: request replies preserve their actual recorder and known occurrence separately from original requester and local receive time',async t=>{
 const f=fixture(t),h=(await f.h.prepare(prepare(f))).handoff!;await f.h.fact(fact(f,h.id,'sent'));const req=f.h.request(request(f,h.id,'clarification'));const other=f.store.forActor({kind:'local',id:'synthetic:actual-reply-recorder',name:'实际答复登记人'}),v=other.collaboration.view(f.w,f.task.id),at='2026-12-01T00:00:00.000Z';other.collaboration.updateRequest({workspaceId:f.w,id:f.task.id,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,requestId:req.recordId,action:'answer',response:'原问题的实际人工回复',occurredAt:at});const r=f.h.view(f.w,f.task.id).requests[0]!;assert.equal(r.actor.id,actor.id);assert.equal(r.updates.length,2);assert.equal(r.updates[1]!.actor.id,'synthetic:actual-reply-recorder');assert.equal(r.updates[1]!.occurredAt,at);assert.notEqual(r.updates[1]!.recordedAt,at);assert.equal(r.updates[1]!.source,'manual');assert.equal(r.state,'answered');assert.equal(f.h.view(f.w,f.task.id).item.status,'queued');
});

test('H07 review R1: auxiliary manual facts never qualify a first dispatch through a closed parent',async t=>{
 for(const scope of ['case'] as const)for(const kind of ['progress','blocked','paused'] as const){const f=fixture(t),parent=f.c;const h=(await f.h.prepare(prepare(f))).handoff!;await f.h.fact(fact(f,h.id,kind));f.r.closeRoot(scope,{workspaceId:f.w,id:parent.id,operationId:randomUUID(),expectedRevision:parent.revision,outcome:'terminated',reason:'未外发前结束来源'});await assert.rejects(f.h.fact(fact(f,h.id,'sent')),code('PARENT_CLOSED'));assert.equal(f.h.view(f.w,f.task.id).currentHandoffId,null);assert.equal(f.h.view(f.w,f.task.id).handoffs[0]!.state.send,'unrecorded');}
});

test('H07 review R2: an already adopted updated contract may record its original start after the parent closes',async t=>{
 for(const scope of ['case'] as const){const f=fixture(t),parent=f.c;const a=(await f.h.prepare(prepare(f))).handoff!;for(const k of ['sent','accepted','started'] as const)await f.h.fact(fact(f,a.id,k));saveBrief(f,'新版交付原始结果；验收准确证据。');const b=(await f.h.prepare(prepare(f,{kind:'update',predecessorId:a.id}))).handoff!;for(const k of ['sent','adopted'] as const)await f.h.fact(fact(f,b.id,k));f.r.closeRoot(scope,{workspaceId:f.w,id:parent.id,operationId:randomUUID(),expectedRevision:parent.revision,outcome:'terminated',reason:'结束父级但保原要求收尾'});await f.h.fact(fact(f,b.id,'started'));assert.equal(f.h.view(f.w,f.task.id).item.status,'running');assert.equal(f.h.view(f.w,f.task.id).adoptedHandoffId,b.id);}
});

test('WH05 only actionable clarifications follow the applicable handoff, without changing saved requests',async t=>{
 const f=fixture(t),one=(await f.h.prepare(prepare(f))).handoff!;
 for(const kind of ['sent','accepted','started'] as const)await f.h.fact(fact(f,one.id,kind));
 f.h.request(request(f,one.id,'clarification',{waitingFor:'local',message:'旧版待答'}));
 const pending=()=>f.r.workspaceHub(f.w).attention.map(i=>i.reason);
 assert.deepEqual(pending(),['旧版待答']);
 saveBrief(f,'交付新版要求，验收核对旧交接准确记录。');
 const two=(await f.h.prepare(prepare(f,{kind:'update',predecessorId:one.id}))).handoff!;
 await f.h.fact(fact(f,two.id,'sent'));
 assert.deepEqual(pending(),['旧版待答'],'a proposal alone does not retire a clarification');
 await f.h.fact(fact(f,two.id,'adopted'));
 assert.deepEqual(pending(),[],'adoption supersedes the old requirement');
 f.h.request(request(f,two.id,'clarification',{waitingFor:'local',message:'新版待答'}));
 f.h.request(request(f,two.id,'stop',{waitingFor:'local'}));
 assert.deepEqual(pending(),['新版待答'],'a control request is not a clarification');
 await f.h.fact(fact(f,two.id,'stopped',{rightsDisposition:'实际确认已停止，旧资格已核清'}));
 assert.deepEqual(pending(),['新版待答'],'returning to ready cannot discard the unresolved clarification');
 assert.equal(f.h.view(f.w,f.task.id).requests.length,3);
 const three=(await f.h.prepare(prepare(f,{kind:'reassign',predecessorId:two.id,recipient:'外部对象乙'}))).handoff!;
 assert.deepEqual(pending(),['新版待答'],'preparing a replacement does not dispatch it');
 await f.h.fact(fact(f,three.id,'sent'));
 assert.deepEqual(pending(),[],'a new assignment does not inherit older questions');
 assert.equal(f.h.view(f.w,f.task.id).requests.length,3);
});

test('CLOUDK task-only authorization needs the exact accepted handoff, explicit expiry and continued mandate',async t=>{
 const f=fixture(t),h=(await f.h.prepare(prepare(f))).handoff!.id;
 const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
 const id=randomUUID(),{version}=await f.r.knowledge.confirm({workspaceId:f.w,operationId:randomUUID(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'交接说明',body:'合成测试'},reason:''});
 const store=f.r.provision,identity={account:'account',space:'space',grant:'grant'},route={...identity,address:'https://service.invalid',key:'a'.repeat(64)};
 store.update(route.key,{contract:'aurora.cloud-knowledge/1',workspaceId:f.w,identity,checkedAt:new Date().toISOString(),barriers:{},publications:[],sequence:0,
  subjects:[{id:'test',kind:'application',name:'测试对象'}]});
 const access={resource:'task' as const,taskId:f.task.id,handoffId:h,subjects:['test'],expiresAt:new Date(Date.now()+3600000).toISOString(),note:''};
 const publish={workspaceId:f.w,actorId:actor.id,assetId:id,operationId:randomUUID(),route:route.key,action:'publish' as const,version:1,fingerprint:version.fingerprint,
  scope:'full' as const,excerpt:'',access};
 const deny=()=>false;
 assert.throws(()=>store.enqueue(publish,route,deny),code('FORBIDDEN'));
 await f.h.fact(fact(f,h,'sent'));await f.h.fact(fact(f,h,'accepted'));
 assert.throws(()=>store.enqueue({...publish,access:{...access,handoffId:randomUUID()}},route,deny),code('FORBIDDEN'));
 assert.throws(()=>store.enqueue({...publish,access:{...access,expiresAt:null}},route,deny),code('FORBIDDEN'));
 store.enqueue(publish,route,deny);const op=store.get(publish.operationId);
 assert.equal(store.prepare(op,deny).action,'publish');
 await f.h.fact(fact(f,h,'started'));
 f.h.request(request(f,h,'stop'));
 await f.h.fact(fact(f,h,'stopped',{rightsDisposition:'单独核对云端授权'}));
 assert.throws(()=>store.prepare(op,deny),code('FORBIDDEN'));
 assert.equal(store.get(op.operationId).phase,'queued');
});
