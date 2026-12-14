import assert from 'node:assert/strict';
import {test,mock} from 'node:test';
import {mkdtempSync,rmSync,readdirSync,readFileSync,writeFileSync,linkSync,unlinkSync,symlinkSync,renameSync,mkdirSync,constants,realpathSync} from 'node:fs';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {createContentCommands} from '../../src/server/content-commands.ts';
import {createRootCommands,rootStorageAvailable} from '../../src/server/root-commands.ts';
import {CONTENT_MAX_BYTES} from '../../src/shared/content-contracts.ts';
import type {StoreContentInput} from '../../src/shared/content-contracts.ts';
import type {TestContext} from 'node:test';
import {WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA} from '../../src/server/root-schema.ts';
import {CASE_RECORD_SCHEMA} from '../../src/server/case-record-schema.ts';import {PROJECT_RECORD_SCHEMA} from '../../src/server/project-record-schema.ts';import {TASK_SCHEMA} from '../../src/server/task-schema.ts';import {BRIEF_SCHEMA} from '../../src/server/brief-schema.ts';
const actor={kind:'local' as const,id:'synthetic:content-owner',name:'文件接收人'};
const hash=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
function fixture(t:TestContext){const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-content-store-'))),store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {dir,store,w:store.workspace.id,c:store.contentsForActor(actor),roots:store.forActor(actor)};}
function input(w:string,b:Uint8Array,patch:Partial<StoreContentInput>={}):StoreContentInput{return {workspaceId:w,operationId:randomUUID(),name:'exact.bin',sizeBytes:b.length,sha256:hash(b),mediaType:'application/octet-stream',representation:{kind:'original_bytes'},...patch};}
const code=(expected:string)=>(e:unknown)=>!!e&&typeof e==='object'&&'code'in e&&e.code===expected;

test('F01/03/04: immutable independent identity, original receipt, actor/space and cross-domain reservation',async t=>{
 const {c,w,store,roots}=fixture(t),bytes=Buffer.from([0,1,2,255,0,10]),i=input(w,bytes),a=await c.save(i,bytes);assert.notEqual(a.content.id,i.operationId);assert.equal(a.content.actor.id,actor.id);assert.deepEqual(await c.save(i,bytes),a);assert.deepEqual(c.get(w,a.content.id),a.content);assert.deepEqual(Buffer.from((await c.read(w,a.content.id)).bytes),bytes);
 await assert.rejects(c.save({...i,name:'changed'},bytes),code('OPERATION_CONFLICT'));await assert.rejects(c.save(i,Buffer.from([9,9,9,9,9,9])),code('CONTENT_MISMATCH'));await assert.rejects(c.save({...i,workspaceId:randomUUID()},bytes),code('FORBIDDEN'));assert.throws(()=>c.get(randomUUID(),a.content.id),code('FORBIDDEN'));
 const other=store.contentsForActor({...actor,id:'synthetic:other'});assert.throws(()=>other.get(w,a.content.id),code('FORBIDDEN'));assert.throws(()=>other.operation(w,i.operationId),code('FORBIDDEN'));await assert.rejects(other.save(i,bytes),code('OPERATION_CONFLICT'));
 const caseOp=randomUUID();roots.createCase({workspaceId:w,operationId:caseOp,name:'操作号已占用'});await assert.rejects(c.save({...i,operationId:caseOp},bytes),code('OPERATION_CONFLICT'));
 const pending=input(w,bytes),abort=new AbortController();async function* interrupted(){yield bytes.subarray(0,1);abort.abort();yield bytes.subarray(1);}await assert.rejects(c.save(pending,interrupted(),{signal:abort.signal}),code('ABORTED'));assert.throws(()=>roots.createCase({workspaceId:w,operationId:pending.operationId,name:'不得抢占文件意图'}),code('OPERATION_CONFLICT'));
 assert.deepEqual(await c.save(pending,bytes).then(x=>x.content.sha256),i.sha256);
});

test('F02/03: SQL failure leaves reliable bytes and frozen input, restart resumes original ID with no partial metadata',async t=>{
 const {dir,store,c,w}=fixture(t),b=Buffer.from('可靠落盘先于正式关联\r\n'),i=input(w,b),db=new DatabaseSync(join(dir,'aurora.sqlite'));
 db.exec("CREATE TRIGGER reject_content BEFORE INSERT ON stored_contents BEGIN SELECT RAISE(ABORT,'controlled content commit failure');END;");await assert.rejects(c.save(i,b));const pending=c.operation(w,i.operationId)!;assert.equal(pending.status,'pending');assert.equal(db.prepare('SELECT count(*) n FROM stored_contents').get()!.n,0);assert.equal(db.prepare('SELECT count(*) n FROM root_operations').get()!.n,0);assert.deepEqual(readFileSync(join(dir,'contents',pending.contentId,'payload')),b);
 db.exec('DROP TRIGGER reject_content');db.close();store.close();const reopened=openWorkspaceStore(dir);t.after(()=>reopened.close());const next=reopened.contentsForActor(actor),saved=await next.resume(w,i.operationId);assert.equal(saved.content.id,pending.contentId);assert.deepEqual(await next.resume(w,i.operationId),saved);assert.deepEqual(Buffer.from((await next.read(w,saved.content.id)).bytes),b);
 const inspect=new DatabaseSync(join(dir,'aurora.sqlite'));try{assert.throws(()=>inspect.prepare('UPDATE stored_contents SET name=?').run('mutated'),/immutable content/);assert.throws(()=>inspect.exec('DELETE FROM content_intents'),/immutable content/);}finally{inspect.close();}
});

test('F02/06: cancellation before start, partial stream and after atomic publication never fabricate a completed receipt',async t=>{
 const {c,w,dir}=fixture(t),b=Buffer.alloc(65536,7),early=new AbortController();early.abort();const i=input(w,b);await assert.rejects(c.save(i,b,{signal:early.signal}),code('ABORTED'));assert.equal(c.operation(w,i.operationId),null);
 const partial=input(w,b),stop=new AbortController();async function* chunks(){yield b.subarray(0,100);stop.abort();yield b.subarray(100);}await assert.rejects(c.save(partial,chunks(),{signal:stop.signal}),code('ABORTED'));assert.equal(c.operation(w,partial.operationId)!.status,'pending');await assert.rejects(c.resume(w,partial.operationId),code('CONTENT_NOT_READY'));assert.ok(readdirSync(join(dir,'staging')).length>0);
 const late=input(w,b),lateAbort=new AbortController();
 // fs.watch can report the rename after COMMIT. Abort at the real post-rename directory sync.
 const contents=join(dir,'contents'),open=fs.open.bind(fs);
 const published=mock.method(fs,'open',async(...args:Parameters<typeof fs.open>)=>{
  const handle=await open(...args);
  if(args[0]===contents)lateAbort.abort();
  return handle;
 });
 try{await assert.rejects(c.save(late,b,{signal:lateAbort.signal}),code('ABORTED'));}
 finally{published.mock.restore();}
 assert.equal(lateAbort.signal.aborted,true);
 const op=c.operation(w,late.operationId)!;assert.equal(op.status,'pending');assert.deepEqual(readFileSync(join(dir,'contents',op.contentId,'payload')),b);const saved=await c.resume(w,late.operationId);assert.equal(saved.content.id,op.contentId);
});

test('F02/03: concurrent identical attempts publish one stable immutable target and share the exact first receipt',async t=>{
 const {c,w,dir}=fixture(t),b=Buffer.alloc(128*1024,11),i=input(w,b);const results=await Promise.all([c.save(i,b),c.save(i,b),c.save(i,b)]);assert.deepEqual(results[0],results[1]);assert.deepEqual(results[0],results[2]);assert.equal(readdirSync(join(dir,'contents')).length,1);assert.deepEqual(readFileSync(join(dir,'contents',results[0]!.content.id,'payload')),b);assert.deepEqual(await c.resume(w,i.operationId),results[0]);
});

test('F04: corruption, missing bytes and hardlinks preserve metadata and original historical receipt',async t=>{
 const {c,w,dir}=fixture(t),b=Buffer.from('原件不覆盖'),i=input(w,b),a=await c.save(i,b),file=join(dir,'contents',a.content.id,'payload'),extra=join(dir,'unexpected-link');linkSync(file,extra);await assert.rejects(c.read(w,a.content.id),code('UNSAFE_CONTENT_STORAGE'));unlinkSync(extra);writeFileSync(file,'同长异文');await assert.rejects(c.read(w,a.content.id),code('CONTENT_CHANGED'));assert.deepEqual(c.get(w,a.content.id),a.content);assert.deepEqual(c.operation(w,i.operationId)!.receipt,a);unlinkSync(file);await assert.rejects(c.read(w,a.content.id),code('CONTENT_MISSING'));assert.deepEqual(await c.save(i,b),a);assert.equal(readdirSync(join(dir,'contents',a.content.id)).length,0,'a receipt retry must not silently replace a missing formal original');
});

test('F04: static ancestor links and fd-open parent replacement return no outside bytes',async t=>{
 const {c,w,dir}=fixture(t),b=Buffer.from('本空间准确内容'),i=input(w,b),a=await c.save(i,b),own=join(dir,'contents',a.content.id),moved=own+'.kept',outside=join(dir,'outside');mkdirSync(outside);writeFileSync(join(outside,'payload'),'不能采用的外部内容');renameSync(own,moved);symlinkSync(outside,own);await assert.rejects(c.read(w,a.content.id),code('UNSAFE_CONTENT_STORAGE'));unlinkSync(own);renameSync(moved,own);
 const open=fs.open.bind(fs);const mocked=mock.method(fs,'open',async(...args:Parameters<typeof fs.open>)=>{const h=await open(...args);if(args[0]===join(own,'payload')){renameSync(own,moved);symlinkSync(outside,own);}return h;});try{await assert.rejects(c.read(w,a.content.id),code('UNSAFE_CONTENT_STORAGE'));}finally{mocked.mock.restore();unlinkSync(own);renameSync(moved,own);}assert.deepEqual(Buffer.from((await c.read(w,a.content.id)).bytes),b);assert.equal(readFileSync(join(outside,'payload'),'utf8'),'不能采用的外部内容');
 const stage=join(dir,'staging'),kept=stage+'.kept';renameSync(stage,kept);symlinkSync(outside,stage);try{await assert.rejects(c.save(input(w,b),b),code('UNSAFE_CONTENT_STORAGE'));assert.deepEqual(readdirSync(outside),['payload']);}finally{unlinkSync(stage);renameSync(kept,stage);}
});

test('F02/07: real capacity, original bytes versus full/excerpt/summary and invalid text never get rewritten',async t=>{
 const {c,w}=fixture(t);for(const coverage of ['full','excerpt','summary'] as const){const b=Buffer.from('中文😀\r\n原换行保全\r\n'),a=await c.save(input(w,b,{name:'说明.md',mediaType:'text/markdown',representation:{kind:'text',coverage}}),b);assert.deepEqual(Buffer.from((await c.read(w,a.content.id)).bytes),b);assert.deepEqual(a.content.representation,{kind:'text',coverage});}
 for(const b of [Buffer.from([255,254,0]),Buffer.from([239,187,191,65])]){await assert.rejects(c.save(input(w,b,{mediaType:'text/plain',representation:{kind:'text',coverage:'full'}}),b),code('INVALID_CONTENT'));assert.equal((await c.save(input(w,b),b)).content.sha256,hash(b));}
 const empty=Buffer.alloc(0);assert.equal((await c.save(input(w,empty),empty)).content.sizeBytes,0);await assert.rejects(c.save(input(w,empty,{sizeBytes:CONTENT_MAX_BYTES+1}),empty),code('CONTENT_TOO_LARGE'));const max=Buffer.alloc(CONTENT_MAX_BYTES,3),saved=await c.save(input(w,max),max);assert.equal((await c.read(w,saved.content.id)).bytes.byteLength,CONTENT_MAX_BYTES);
 await assert.rejects(c.save({...input(w,empty),representation:{kind:'link'} as never},empty),code('INVALID_INPUT'));await assert.rejects(c.save(input(w,empty,{name:'../outside'}),empty),code('INVALID_INPUT'));
});

test('F03/06: lost content COMMIT acknowledgement quarantines the shared connection and restart reads the one original receipt',async t=>{
 const {store,dir,w}=fixture(t),db=new DatabaseSync(join(dir,'aurora.sqlite')),c=createContentCommands(db,w,actor,dir),roots=createRootCommands(db,w,actor),b=Buffer.from('COMMIT已实际发生'),i=input(w,b),exec=db.exec.bind(db);let commits=0;
 const mocked=mock.method(db,'exec',(sql:string)=>{const result=exec(sql);if(sql==='COMMIT'&&++commits===2)throw Error('controlled lost acknowledgement');return result;});await assert.rejects(c.save(i,b),code('STORAGE_UNKNOWN'));mocked.mock.restore();assert.equal(rootStorageAvailable(db),false);assert.throws(()=>roots.list('case',w),code('STORAGE_UNKNOWN'));assert.throws(()=>c.operation(w,i.operationId),code('STORAGE_UNKNOWN'));store.close();const reopened=openWorkspaceStore(dir);t.after(()=>reopened.close());const next=reopened.contentsForActor(actor),op=next.operation(w,i.operationId)!;assert.equal(op.status,'completed');assert.ok(op.receipt);assert.deepEqual(await next.resume(w,i.operationId),op.receipt);assert.deepEqual(Buffer.from((await next.read(w,op.contentId)).bytes),b);const verify=new DatabaseSync(join(dir,'aurora.sqlite'));try{assert.equal(verify.prepare('SELECT count(*) n FROM root_operations').get()!.n,1);assert.equal(verify.prepare('SELECT count(*) n FROM stored_contents').get()!.n,1);}finally{verify.close();}
});

test('F01: real schema7 upgrade preserves every old table row and exact receipt, with no seeded content',async t=>{
 const {dir,store,roots,w}=fixture(t),a=roots.createCase({workspaceId:w,operationId:randomUUID(),name:'保留旧事项'});roots.createTask({workspaceId:w,operationId:randomUUID(),caseId:a.id,name:'旧说明书任务',initialBrief:{body:'# 原准确正文',references:[],providedBy:''}});store.close();const source=new DatabaseSync(join(dir,'aurora.sqlite')),oldDir=mkdtempSync(join(tmpdir(),'aurora-content-v7-'));t.after(()=>rmSync(oldDir,{recursive:true,force:true}));const old=new DatabaseSync(join(oldDir,'aurora.sqlite'));old.exec([WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA,CASE_RECORD_SCHEMA,PROJECT_RECORD_SCHEMA,TASK_SCHEMA,BRIEF_SCHEMA].join(';'));const tables=old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all().map(r=>String(r.name)),before:Record<string,unknown>={};old.exec('BEGIN IMMEDIATE');try{for(const name of tables){const rows=source.prepare(`SELECT * FROM ${name}`).all();before[name]=rows;for(const row of rows){const keys=Object.keys(row);old.prepare(`INSERT INTO ${name} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`).run(...Object.values(row));}}old.exec('COMMIT;PRAGMA application_id=1096110657;PRAGMA user_version=7');}finally{source.close();old.close();}
 const upgraded=openWorkspaceStore(oldDir);t.after(()=>upgraded.close());assert.equal(upgraded.workspace.id,w);const verify=new DatabaseSync(join(oldDir,'aurora.sqlite'));try{assert.equal(verify.prepare('PRAGMA user_version').get()!.user_version,32);for(const name of tables)assert.deepEqual(verify.prepare(`SELECT * FROM ${name}`).all(),before[name],name);for(const name of ['stored_contents','content_intents'])assert.equal(verify.prepare(`SELECT count(*) n FROM ${name}`).get()!.n,0);}finally{verify.close();}
});

test('F03: original root operation UUID validation cannot be weakened by extracting the shared primitive',t=>{
 const {roots,w}=fixture(t);assert.throws(()=>roots.createCase({workspaceId:w,operationId:[randomUUID()] as never,name:'拒绝数组伪ID'}),code('INVALID_INPUT'));assert.deepEqual(roots.list('case',w),[]);
});

test('F02: controlled file fsync failure keeps pending intent and original bytes without registering metadata',async t=>{
 const {c,w,dir}=fixture(t),b=Buffer.from('写盘后同步失败仍不得关联'),i=input(w,b),open=fs.open.bind(fs);let injected=false;
 const mocked=mock.method(fs,'open',async(...args:Parameters<typeof fs.open>)=>{const h=await open(...args);if(String(args[0]).endsWith('/payload')&&typeof args[1]==='number'&&(args[1]&constants.O_CREAT)!==0&&!injected){injected=true;mock.method(h,'sync',async()=>{throw Error('controlled fsync failure');});}return h;});try{await assert.rejects(c.save(i,b),code('UNSAFE_CONTENT_STORAGE'));}finally{mocked.mock.restore();}
 assert.equal(injected,true);const op=c.operation(w,i.operationId)!;assert.equal(op.status,'pending');assert.equal(readdirSync(join(dir,'contents')).length,0);assert.ok(readdirSync(join(dir,'staging')).length>0);await assert.rejects(c.resume(w,i.operationId),code('CONTENT_NOT_READY'));const retry=await c.save(i,b);assert.equal(retry.content.id,op.contentId);assert.deepEqual(Buffer.from((await c.read(w,op.contentId)).bytes),b);
});

test('F03/06: lost intent COMMIT acknowledgement is shared UNKNOWN, restart preserves the exact pending target',async t=>{
 const {dir,w}=fixture(t),db=new DatabaseSync(join(dir,'aurora.sqlite')),c=createContentCommands(db,w,actor,dir),roots=createRootCommands(db,w,actor),b=Buffer.from('保留原接收意图'),i=input(w,b),exec=db.exec.bind(db);let once=true;
 const mocked=mock.method(db,'exec',(sql:string)=>{const result=exec(sql);if(sql==='COMMIT'&&once){once=false;throw Error('controlled lost intent COMMIT');}return result;});await assert.rejects(c.save(i,b),code('STORAGE_UNKNOWN'));mocked.mock.restore();assert.equal(rootStorageAvailable(db),false);assert.throws(()=>roots.list('case',w),code('STORAGE_UNKNOWN'));
 const reopened=openWorkspaceStore(dir);t.after(()=>reopened.close());const next=reopened.contentsForActor(actor),op=next.operation(w,i.operationId)!;assert.equal(op.status,'pending');assert.deepEqual(op.input,i);await assert.rejects(next.resume(w,i.operationId),code('CONTENT_NOT_READY'));const saved=await next.save(i,b);assert.equal(saved.content.id,op.contentId);
});

test('F03: input mutation while reading a stream cannot change the reserved descriptor or target',async t=>{
 const {c,w}=fixture(t),b=Buffer.from('冻结的原载荷'),i=input(w,b),original=structuredClone(i);let release:()=>void=()=>{},entered:()=>void=()=>{};const gate=new Promise<void>(r=>release=r),started=new Promise<void>(r=>entered=r);async function* delayed(){entered();await gate;yield b;}
 const pending=c.save(i,delayed());await started;i.name='改变后的名称';i.sha256='0'.repeat(64);release();const saved=await pending;assert.equal(saved.content.name,original.name);assert.equal(saved.content.sha256,original.sha256);assert.deepEqual(c.operation(w,original.operationId)!.input,original);await assert.rejects(c.save(i,b),code('OPERATION_CONFLICT'));
});

test('F04/06: cancelling a real fd read returns no partial bytes and keeps the exact immutable receipt',async t=>{
 const {c,w}=fixture(t),b=Buffer.alloc(256*1024,31),i=input(w,b),saved=await c.save(i,b),abort=new AbortController(),open=fs.open.bind(fs);let hit=false;
 const mocked=mock.method(fs,'open',async(...args:Parameters<typeof fs.open>)=>{const h=await open(...args);if(String(args[0]).endsWith('/payload')&&typeof args[1]==='number'&&(args[1]&constants.O_NOFOLLOW)!==0&&(args[1]&constants.O_WRONLY)===0){const read=h.read.bind(h);mock.method(h,'read',async(...parts:unknown[])=>{const result=await Reflect.apply(read,h,parts);hit=true;abort.abort();return result;});}return h;});try{await assert.rejects(c.read(w,saved.content.id,{signal:abort.signal}),code('ABORTED'));}finally{mocked.mock.restore();}assert.equal(hit,true);assert.deepEqual(c.operation(w,i.operationId)!.receipt,saved);assert.deepEqual(Buffer.from((await c.read(w,saved.content.id)).bytes),b);
});

test('F05/07: non-string text coverage is rejected before reserving an intent or writing bytes',async t=>{
 const {c,w,dir}=fixture(t),b=Buffer.from('范围必须是明确枚举');
 for(const coverage of [['full'],{toString:'full'},null,1,true]){
  const i=input(w,b,{mediaType:'text/plain',representation:{kind:'text',coverage} as never});
  await assert.rejects(c.save(i,b),code('INVALID_INPUT'));
  assert.equal(c.operation(w,i.operationId),null);
 }
 assert.deepEqual(readdirSync(join(dir,'contents')),[]);assert.deepEqual(readdirSync(join(dir,'staging')),[]);
});
