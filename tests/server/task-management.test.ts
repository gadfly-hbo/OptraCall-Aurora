import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openWorkspaceStore } from '../../src/server/storage.ts';
import { RootCommandError } from '../../src/server/root-commands.ts';
import { startLocalHost } from '../../src/server/local-host.ts';
import { DatabaseSync } from 'node:sqlite';
import { WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA } from '../../src/server/root-schema.ts';
import { CASE_RECORD_SCHEMA } from '../../src/server/case-record-schema.ts';
import { PROJECT_RECORD_SCHEMA } from '../../src/server/project-record-schema.ts';

const actor={kind:'local' as const,id:'synthetic-task-manager',name:'合成操作者'};
const code=(value:string)=>(e:unknown)=>e instanceof RootCommandError&&e.code===value;
function fixture(t:{after(fn:()=>void):void}){
 const dir=mkdtempSync(join(tmpdir(),'aurora-task-'));const store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const c=store.forActor(actor),w=store.workspace.id,input=(name='合成任务')=>({workspaceId:w,operationId:randomUUID(),name});
 const a=c.createCase({...input('主Case'),owner:{kind:'person',name:'Case负责人'}}),p=c.createProject({...input('可选项目'),caseId:a.id,owner:{kind:'person',name:'项目负责人'},dueDate:'2026-12-31'});
 return {dir,store,c,w,input,a,p};
}

test('TC02: existing Task rename seam requires explicit correction reason after parent closes',t=>{
 const {c,w,input,a}=fixture(t),task=c.createTask({...input(),caseId:a.id});
 c.closeRoot('case',{workspaceId:w,operationId:randomUUID(),id:a.id,expectedRevision:a.revision,reason:'合成结束',outcome:'completed'});
 assert.throws(()=>c.rename('task',{workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:1,name:'不能无痕改写'}),code('INVALID_INPUT'));
 assert.equal(c.get('task',w,task.id).name,task.name);
});

test('TC01/07: real HTTP Task create, properties and original receipt survive Host restart',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-task-http-'));let host=await startLocalHost({dataDir:dir,port:0});
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 async function request(path:string,data?:object){const r=await fetch(host.origin+path,data?{method:'POST',headers:{Origin:host.origin,'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify(data)}:{});return {status:r.status,body:await r.json() as any};}
 const w=host.workspace.id,caseInput={workspaceId:w,operationId:randomUUID(),name:'合成Case'};
 const a=(await request('/api/cases',caseInput)).body.item;
 const input={workspaceId:w,operationId:randomUUID(),caseId:a.id,name:'直接归Case的任务',owner:null};
 const first=await request('/api/tasks',input);assert.equal(first.status,201);assert.equal(first.body.item.status,'draft');assert.equal(first.body.item.owner,null);assert.equal(first.body.item.projectId,null);
 const task=first.body.item;
 const edited=await request(`/api/tasks/${task.id}/update`,{workspaceId:w,operationId:randomUUID(),expectedRevision:1,name:'已保存名称',priority:'high',purpose:'轻标签',dueDate:'2028-02-29'});
 assert.equal(edited.status,200);assert.equal(edited.body.item.revision,2);assert.equal(edited.body.item.status,'draft');
 await host.close();host=await startLocalHost({dataDir:dir,port:0});
 const detail=await request(`/api/tasks/${task.id}`);assert.equal(detail.status,200);assert.equal(detail.body.item.name,'已保存名称');assert.equal(detail.body.item.owner,null);
 assert.deepEqual((await request('/api/tasks',input)).body.item,task);
 assert.deepEqual((await request(`/api/operations/${input.operationId}`)).body.item,task);
 assert.equal((await request('/api/tasks',{...input,name:'同键异载荷'})).status,409);
 assert.equal((await request(`/api/tasks/${task.id}/update`,{workspaceId:w,operationId:randomUUID(),expectedRevision:2,status:'running'})).status,400);
});

test('TC02/06: typed properties, explicit owner clearing, no-op/replay and complete Task history',t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-06T02:00:00.000Z')});
 const {c,w,input,a,p}=fixture(t),task=c.createTask({...input(),caseId:a.id,projectId:p.id});
 const edit={workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:1,name:'修订名称',owner:null,purpose:'核对',summary:'保存摘要',priority:'high' as const,dueDate:'2028-02-29'};
 const after=c.tasks.update(edit);assert.equal(after.status,'draft');assert.equal(after.owner,null);assert.equal(after.revision,2);assert.deepEqual(c.tasks.update(edit),after);
 assert.throws(()=>c.tasks.update({...edit,name:'不同'}),code('OPERATION_CONFLICT'));
 assert.throws(()=>c.tasks.update({...edit,operationId:randomUUID()}),code('REVISION_CONFLICT'));
 const noop=c.tasks.update({...edit,operationId:randomUUID(),expectedRevision:2});assert.equal(noop.revision,2);
 const change=c.tasks.history(w,task.id).events.find(e=>e.revision===2)!;assert.equal(change.actor.id,actor.id);assert.deepEqual(change.changes.owner,{before:{kind:'person',name:'项目负责人'},after:null});assert.equal(change.projectId,p.id);
 const creation=c.tasks.history(w,task.id).events.find(e=>e.action==='created')!;assert.deepEqual(creation.changes.owner,{before:null,after:task.owner});assert.equal(creation.changes.dueDate?.after,null);
 const revision=after.revision,updatedAt=after.updatedAt;c.tasks.detail(w,task.id);c.tasks.history(w,task.id);assert.equal(c.get('task',w,task.id).revision,revision);assert.equal(c.get('task',w,task.id).updatedAt,updatedAt);
 for(let i=0;i<55;i++)c.tasks.update({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:c.get('task',w,task.id).revision,name:'历史 '+i});
 const first=c.tasks.history(w,task.id),second=c.tasks.history(w,task.id,first.next!);assert.equal(first.events.length,50);assert.equal(second.events.length,8);assert.equal(second.next,null);assert.equal(new Set([...first.events,...second.events].map(e=>e.id)).size,58);
 assert.deepEqual([...first.events,...second.events].map(e=>e.revision),[...Array.from({length:57},(_,i)=>57-i),1],'same-millisecond Task revisions stay ordered; creation and Brief v1 share revision1 with distinct event IDs');
 assert.equal(c.events(w,a.id).filter(e=>e.taskId===task.id).length,58);
 assert.throws(()=>c.tasks.history(randomUUID(),task.id),code('FORBIDDEN'));assert.throws(()=>c.tasks.history(w,task.id,randomUUID()),code('NOT_FOUND'));
});

test('TC03/04: same-Case organization preserves old attribution; lifecycle needs real never-handed origin and current parents',t=>{
 const {c,w,input,a,p,dir}=fixture(t),p2=c.createProject({...input('第二项目'),caseId:a.id}),foreign=c.createCase(input('另一Case')),q=c.createProject({...input('其他项目'),caseId:foreign.id});
 const task=c.createTask({...input(),caseId:a.id}),base=()=>({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:c.get('task',w,task.id).revision});
 assert.equal(c.tasks.detail(w,task.id).externalHistory,'never');assert.throws(()=>c.tasks.organize({...base(),projectId:q.id}),code('INVALID_INPUT'));
 const grouped=c.tasks.organize({...base(),projectId:p.id});assert.equal(grouped.id,task.id);assert.equal(grouped.caseId,a.id);assert.equal(grouped.projectId,p.id);
 const joined=c.tasks.history(w,task.id).events.find(e=>e.action==='task_organized')!;assert.equal(joined.projectId,null);assert.equal(joined.changes.projectId?.after,p.id);assert(c.events(w,a.id,p.id).some(e=>e.id===joined.id));
 c.tasks.organize({...base(),projectId:p2.id});const history=c.tasks.history(w,task.id).events;assert.equal(history.find(e=>e.action==='created')!.projectId,null);assert.equal(history.find(e=>e.revision===3)!.projectId,p.id);
 assert(!c.events(w,a.id,p2.id).some(e=>e.action==='created'&&e.taskId===task.id));
 assert.throws(()=>c.tasks.terminate({...base(),reason:''}),code('INVALID_INPUT'));
 const term=c.tasks.terminate({...base(),reason:'停止本地计划'});assert.equal(term.status,'terminated');assert.equal(c.tasks.detail(w,task.id).externalConnection,'not_connected');
 c.closeRoot('case',{workspaceId:w,operationId:randomUUID(),id:a.id,expectedRevision:c.get('case',w,a.id).revision,reason:'父事项结束',outcome:'completed'});
 assert.throws(()=>c.tasks.restore({...base(),reason:'新一轮'}),code('PARENT_CLOSED'));
 const corrected=c.tasks.update({...base(),summary:'登记纠错',reason:'更正旧计划摘要'});assert.equal(corrected.status,'terminated');
 c.reopenRoot('case',{workspaceId:w,operationId:randomUUID(),id:a.id,expectedRevision:c.get('case',w,a.id).revision,reason:'恢复父事项'});
 assert.equal(c.tasks.restore({...base(),reason:'重新核对准备'}).status,'draft');
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());db.prepare("UPDATE tasks SET status='running' WHERE id=?").run(task.id);
 assert.equal(c.tasks.detail(w,task.id).externalHistory,'unknown');assert.throws(()=>c.tasks.organize({...base(),projectId:null}),code('INVALID_STATE'));assert.throws(()=>c.tasks.terminate({...base(),reason:'不能伪造外部停止'}),code('INVALID_STATE'));
 assert.throws(()=>db.prepare('UPDATE tasks SET case_id=? WHERE id=?').run(foreign.id,task.id),/immutable/);
});

test('TC04: follow-up is a distinct draft linked only to a completed same-Case root, without copying external facts',t=>{
 const {c,w,input,a,dir}=fixture(t),previous=c.createTask({...input('原任务'),caseId:a.id,owner:null,dueDate:'2026-12-31',priority:'high'});
 const next={...input('关联后续'),caseId:a.id,followupOf:previous.id};assert.throws(()=>c.createTask(next),code('INVALID_STATE'));
 // Future I04 supplies real completion. This controlled fixture tests the T consumer only.
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());db.prepare("UPDATE tasks SET status='done' WHERE id=?").run(previous.id);
 const followup=c.createTask(next);assert.notEqual(followup.id,previous.id);assert.notEqual(followup.code,previous.code);assert.equal(followup.status,'draft');assert.equal(followup.dueDate,null);assert.equal(followup.priority,'normal');assert.equal(c.tasks.detail(w,followup.id).followupOf,previous.id);assert.equal(c.tasks.detail(w,followup.id).references.length,0);assert.equal(c.get('task',w,previous.id).status,'done');
 const another=c.createCase(input('不同Case'));assert.throws(()=>c.createTask({...next,operationId:randomUUID(),caseId:another.id}),code('INVALID_STATE'));
});

test('TC05: exact decisions and agreements persist unchanged across newer sources and organization; no forged refs',t=>{
 const {c,w,input,a,p,dir}=fixture(t);
 const decision=c.caseRecords.write({workspaceId:w,operationId:randomUUID(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'decision',content:'准确原决定',person:'合成负责人',factAt:'2026-12-06T02:00:00.000Z'}).records[0]!;
 const agreement=c.projectRecords.write({workspaceId:w,operationId:randomUUID(),projectId:p.id,expectedRevision:p.revision,expectedRound:p.round,action:'save_agreement',expectedVersion:0,content:'原约定'}).record;
 const references=[{kind:'decision' as const,workspaceId:w,caseId:a.id,recordId:decision.id,version:1},{kind:'agreement' as const,workspaceId:w,caseId:a.id,projectId:p.id,recordId:agreement.id,version:1}];
 const create={...input(),caseId:a.id,projectId:p.id,references},task=c.createTask(create);assert.equal(task.dueDate,null);assert.deepEqual(task.owner,p.owner);
 assert.equal(c.tasks.detail(w,task.id).references.length,2);
 c.projectRecords.write({workspaceId:w,operationId:randomUUID(),projectId:p.id,expectedRevision:c.get('project',w,p.id).revision,expectedRound:p.round,action:'save_agreement',expectedVersion:1,content:'新约定'});
 c.tasks.organize({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:task.revision,projectId:null});
 const selected=c.tasks.detail(w,task.id).references.find(r=>r.ref.kind==='agreement')!;assert.equal(selected.ref.version,1);assert.equal(selected.latestVersion,2);assert.equal(selected.record!.content,'原约定');assert.deepEqual(c.createTask(create),task);
 for(const invalid of [[null],[{...references[0],workspaceId:randomUUID()}],[{...references[0],version:99}],[{...references[0],kind:'feedback'}]]){
  assert.throws(()=>c.createTask({...input(),caseId:a.id,references:invalid as any}));
 }
 const read=c.caseRecords.history;c.caseRecords.history=()=>{throw Error('synthetic source partition unreadable');};
 const unavailable=c.tasks.detail(w,task.id).references.find(r=>r.ref.kind==='decision')!;assert.equal(unavailable.state,'unavailable');assert.equal(unavailable.record,null);assert.equal(unavailable.ref.recordId,decision.id);c.caseRecords.history=read;
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());assert.throws(()=>db.exec('UPDATE task_decision_refs SET version=2'),/immutable/);assert.throws(()=>db.exec('DELETE FROM task_agreement_refs'),/immutable/);
});

test('TC02/03: event failure rolls back root and receipt; lost commit ACK is quarantined and original result recovered',t=>{
 const {c,w,input,a,dir,store}=fixture(t),task=c.createTask({...input(),caseId:a.id}),db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>{if(db.isOpen)db.close();});
 db.exec("CREATE TRIGGER injected_task_failure BEFORE INSERT ON task_events BEGIN SELECT RAISE(ABORT,'synthetic Task event failure'); END");
 const change={workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:1,name:'已保存'};
 assert.throws(()=>c.tasks.update(change),/synthetic Task event failure/);assert.deepEqual(c.get('task',w,task.id),task);assert.equal(c.operationResult(w,change.operationId),null);db.exec('DROP TRIGGER injected_task_failure');db.close();
 const exec=DatabaseSync.prototype.exec;let inject=true;
 DatabaseSync.prototype.exec=function(sql:string){const result=exec.call(this,sql);if(inject&&sql==='COMMIT'){inject=false;throw Error('synthetic lost Task COMMIT ACK');}return result;};
 try{assert.throws(()=>c.tasks.update(change),code('STORAGE_UNKNOWN'));assert.throws(()=>c.list('task',w),code('STORAGE_UNKNOWN'));}finally{DatabaseSync.prototype.exec=exec;}
 store.close();const reopened=openWorkspaceStore(dir);t.after(()=>reopened.close());const commands=reopened.forActor(actor);assert.equal(commands.get('task',w,task.id).revision,2);assert.deepEqual(commands.tasks.update(change),commands.operationResult(w,change.operationId));assert.equal(commands.tasks.history(w,task.id).events.length,3);
});

test('TC01/03: real v5 schema upgrade preserves every old row and does not invent never-handed provenance',t=>{
 const {c,w,input,a,dir}=fixture(t),task=c.createTask({...input(),caseId:a.id}),source=new DatabaseSync(join(dir,'aurora.sqlite'));
 const oldDir=mkdtempSync(join(tmpdir(),'aurora-task-v5-'));t.after(()=>rmSync(oldDir,{recursive:true,force:true}));const old=new DatabaseSync(join(oldDir,'aurora.sqlite'));
 old.exec(WORKSPACE_SCHEMA+';'+ROOT_SCHEMA+CASE_PROJECT_SCHEMA+CASE_RECORD_SCHEMA+PROJECT_RECORD_SCHEMA);
 const tables=old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all().map(r=>String(r.name)),before:Record<string,unknown>={};
 for(const table of tables){const rows=source.prepare(`SELECT * FROM ${table}`).all();before[table]=JSON.parse(JSON.stringify(rows));for(const row of rows){const columns=Object.keys(row);old.prepare(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`).run(...Object.values(row));}}
 source.close();old.exec('PRAGMA application_id=1096110657;PRAGMA user_version=5');old.close();
 const upgraded=openWorkspaceStore(oldDir);t.after(()=>upgraded.close());const u=upgraded.forActor(actor);assert.equal(upgraded.workspace.id,w);assert.deepEqual(u.get('task',w,task.id),task);assert.equal(u.tasks.detail(w,task.id).externalHistory,'unknown');
 assert.throws(()=>u.tasks.organize({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:1,projectId:null}),code('INVALID_STATE'));
 const verify=new DatabaseSync(join(oldDir,'aurora.sqlite'));t.after(()=>verify.close());assert.equal(verify.prepare('PRAGMA user_version').get()?.user_version,10);for(const table of tables)assert.deepEqual(JSON.parse(JSON.stringify(verify.prepare(`SELECT * FROM ${table}`).all())),before[table],table);
});
