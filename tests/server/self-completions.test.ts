import {legacyGoalWriter} from '../fixtures/aurora-v12-goal-writer/adapter.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';
const actor={kind:'local' as const,id:'synthetic:self',name:'本地办理人'};
test('SF01–03 local completion and explicit correction are atomic, preserve originals and replay exact operations',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-self-'));let store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const w=store.workspace.id,r=store.forActor(actor),task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'本地自办行动'}),brief=r.briefs.view(w,task.id);
 assert.equal(r.selfCompletions.view(w,task.id).canComplete,true);
 const input={workspaceId:w,operationId:randomUUID(),taskId:task.id,expectedRevision:task.revision,action:'complete' as const,note:'已整理原始反馈，效果仍待核对。'};
 const receipt=r.selfCompletions.write(input);assert.equal(receipt.item.status,'done');assert.equal(receipt.item.revision,2);assert.equal(receipt.record.originalStatus,'draft');assert.deepEqual(receipt.record.actor,actor);
 assert.deepEqual(r.selfCompletions.write(input),receipt);assert.throws(()=>r.selfCompletions.write({...input,note:'不同请求'}),{code:'OPERATION_CONFLICT'});assert.deepEqual(r.briefs.view(w,task.id).current,brief.current);
 const correction={workspaceId:w,operationId:randomUUID(),taskId:task.id,expectedRevision:2,action:'correct' as const,completionId:receipt.record.id,reason:'原完成记录过早，恢复原准备阶段。'};
 const fixed=r.selfCompletions.write(correction);assert.equal(fixed.item.status,'draft');assert.equal(fixed.record.correctsId,receipt.record.id);assert.equal(fixed.record.note,null);assert.equal(r.selfCompletions.view(w,task.id).current,null);assert.deepEqual(r.selfCompletions.write(correction),fixed);
 assert.throws(()=>r.selfCompletions.write({...correction,operationId:randomUUID(),expectedRevision:3}),{code:'INVALID_STATE'});
 assert.deepEqual(r.tasks.history(w,task.id).events.slice(0,2).map(e=>e.action),['self_corrected','self_completed']);
 const originalBrief=r.briefs.view(w,task.id),draft=r.briefs.saveDraft({workspaceId:w,id:task.id,operationId:randomUUID(),expectedDraftRevision:originalBrief.draft?.revision??0,baseVersion:originalBrief.current!.version,baseTaskRevision:originalBrief.item.revision,body:'明确保存的新说明书，使原任务进入待外发。',references:originalBrief.current!.references,reason:'准备核对',providedBy:''}),ready=r.briefs.save({workspaceId:w,id:task.id,operationId:randomUUID(),expectedRevision:draft.item.revision,expectedVersion:draft.current!.version,draftRevision:draft.draft!.revision});assert.equal(ready.item.status,'ready');
 const readyDone=r.selfCompletions.write({...input,operationId:randomUUID(),expectedRevision:ready.item.revision,note:'待外发任务由本地完成'}),readyFixed=r.selfCompletions.write({...correction,operationId:randomUUID(),expectedRevision:readyDone.item.revision,completionId:readyDone.record.id});assert.equal(readyDone.record.originalStatus,'ready');assert.equal(readyFixed.item.status,'ready');
 store.close();store=openWorkspaceStore(dir);const reopened=store.forActor(actor).selfCompletions.view(w,task.id);assert.equal(reopened.history.length,4);assert.equal(reopened.history[3]!.note,input.note);assert.equal(reopened.item.id,task.id);assert.equal(reopened.item.caseId,null);
});
import {DatabaseSync} from 'node:sqlite';import {mock} from 'node:test';import {createRootCommands} from '../../src/server/root-commands.ts';
test('SF01/03 closed Case permits original self facts, correction restoration and all stale/foreign inputs remain guarded',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-self-guards-')),s=openWorkspaceStore(dir);t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});const w=s.workspace.id,r=s.forActor(actor),c=r.createCase({workspaceId:w,operationId:randomUUID(),name:'原Case'}),task=r.createTask({workspaceId:w,operationId:randomUUID(),caseId:c.id,name:'既有工作',initialBrief:{body:'原保存要求',references:[],providedBy:''}});
 const input={workspaceId:w,operationId:randomUUID(),taskId:task.id,expectedRevision:task.revision,action:'complete' as const,note:'已完成本地整理'};
 for(const bad of [{...input,note:''},{...input,expectedRevision:0},{...input,status:'done'},{...input,action:'correct',completionId:randomUUID(),reason:'原任务未完成' }])assert.throws(()=>r.selfCompletions.write(bad as typeof input));
 assert.throws(()=>r.selfCompletions.write({...input,workspaceId:randomUUID()}),{code:'FORBIDDEN'});
 r.closeRoot('case',{workspaceId:w,operationId:randomUUID(),id:c.id,expectedRevision:c.revision,outcome:'completed',reason:'结束本轮'});
 const done=r.selfCompletions.write(input);assert.equal(done.record.originalStatus,task.status);assert.equal(r.get('case',w,c.id).status,'closed');
 assert.throws(()=>r.selfCompletions.write({...input,operationId:randomUUID()}),{code:'REVISION_CONFLICT'});
 const correction={workspaceId:w,operationId:randomUUID(),taskId:task.id,expectedRevision:done.item.revision,action:'correct' as const,completionId:done.record.id,reason:'留痕更正'};
 assert.throws(()=>r.selfCompletions.write(correction),{code:'PARENT_CLOSED'});assert.equal(r.selfCompletions.view(w,task.id).history.length,1);
 assert.equal(r.selfCompletions.caseFacts(w,c.id).items[0]!.record.id,done.record.id);
 assert(r.events(w,c.id).some(e=>e.action==='self_completed'&&e.taskId===task.id));
 const closed=r.get('case',w,c.id);r.reopenRoot('case',{workspaceId:w,operationId:randomUUID(),id:c.id,expectedRevision:closed.revision,reason:'核对原事实'});
 const restored=r.selfCompletions.write(correction);assert.equal(restored.item.status,task.status);
 assert.equal(r.selfCompletions.caseFacts(w,c.id).items[0]!.correction!.correctsId,done.record.id);
});
test('SF01/02 any prepared handoff, actual collaboration trace, unknown birth or terminated state denies quick completion atomically',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-self-trace-')),s=openWorkspaceStore(dir);t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});const w=s.workspace.id,r=s.forActor(actor),c=r.createCase({workspaceId:w,operationId:randomUUID(),name:'外部痕迹资格Case'}),task=r.createTask({workspaceId:w,operationId:randomUUID(),caseId:c.id,name:'外部原要求',initialBrief:{body:'原要求，保留未知。',references:[],providedBy:''}}),cv=r.collaboration.view(w,task.id);
 assert.equal(r.strategies.view(w,c.id).tasks.find(t=>t.item.id===task.id)!.canSelfComplete,true);
 await r.collaboration.prepare({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:cv.item.revision,expectedCollaborationRevision:cv.revision,expectedBriefVersion:r.briefs.view(w,task.id).current!.version,kind:'initial',predecessorId:null,recipient:'人工外部对象',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 const before=r.get('task',w,task.id),input={workspaceId:w,operationId:randomUUID(),taskId:task.id,expectedRevision:before.revision,action:'complete' as const,note:'不得绕过交接'};
 assert.equal(r.selfCompletions.view(w,task.id).qualification,'external_trace');assert.equal(r.strategies.view(w,c.id).tasks.find(t=>t.item.id===task.id)!.canSelfComplete,false);assert.throws(()=>r.selfCompletions.write(input),{code:'INVALID_STATE'});assert.deepEqual(r.get('task',w,task.id),before);assert.equal(r.operationResult(w,input.operationId),null);
 const local=r.createTask({workspaceId:w,operationId:randomUUID(),name:'终止的原工作'});r.tasks.terminate({workspaceId:w,operationId:randomUUID(),id:local.id,expectedRevision:local.revision,reason:'取消'});
 assert.throws(()=>r.selfCompletions.write({...input,operationId:randomUUID(),taskId:local.id,expectedRevision:2}),{code:'INVALID_STATE'});
 const unknown=r.createTask({workspaceId:w,operationId:randomUUID(),name:'模拟原来源未知'}),db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());
 db.exec('DROP TRIGGER task_origins_no_delete');db.prepare('DELETE FROM task_origins WHERE task_id=?').run(unknown.id);
 assert.equal(r.selfCompletions.view(w,unknown.id).qualification,'history_unknown');assert.throws(()=>r.selfCompletions.write({...input,operationId:randomUUID(),taskId:unknown.id,expectedRevision:unknown.revision}),{code:'INVALID_STATE'});assert.equal(r.selfCompletions.view(w,unknown.id).history.length,0);
});
test('SF02/05 SQL failure rolls back Task/fact/receipt, COMMIT acknowledgement loss remains UNKNOWN and restart finds original once',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-self-atomic-')),s=openWorkspaceStore(dir),w=s.workspace.id,r=s.forActor(actor),task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'原子事实'}),db=new DatabaseSync(join(dir,'aurora.sqlite'));let opened=true;t.after(()=>{if(opened)db.close();s.close();rmSync(dir,{recursive:true,force:true});});
 const input={workspaceId:w,operationId:randomUUID(),taskId:task.id,expectedRevision:1,action:'complete' as const,note:'必须完整保全'};
 db.exec("CREATE TRIGGER reject_self_fact BEFORE INSERT ON task_self_completions BEGIN SELECT RAISE(ABORT,'synthetic insert failure'); END");assert.throws(()=>r.selfCompletions.write(input),/synthetic/);assert.deepEqual(r.get('task',w,task.id),task);assert.equal(r.operationResult(w,input.operationId),null);db.exec('DROP TRIGGER reject_self_fact');db.close();opened=false;
 const connection=new DatabaseSync(join(dir,'aurora.sqlite'));connection.exec('PRAGMA foreign_keys=ON');const own=createRootCommands(connection,w,actor),exec=connection.exec.bind(connection);let hit=false;const patch=mock.method(connection,'exec',(sql:string)=>{const value=exec(sql);if(sql==='COMMIT'&&!hit){hit=true;throw Error('synthetic lost COMMIT ACK');}return value;});
 assert.throws(()=>own.selfCompletions.write(input),{code:'STORAGE_UNKNOWN'});patch.mock.restore();assert.equal(connection.isOpen,false);
 const fresh=openWorkspaceStore(dir);t.after(()=>fresh.close());const next=fresh.forActor(actor),record=next.operationResult(w,input.operationId);assert.ok(record);assert.deepEqual(next.selfCompletions.write(input),record);assert.equal(next.selfCompletions.view(w,task.id).history.length,1);
});
import {installLegacyV10,legacyV10 as legacy} from '../fixtures/legacy-v10.ts';
import {migrateCaseTransfer} from '../../src/server/case-transfer-migration.ts';import {GOAL_SCHEMA} from '../../src/server/goal-schema.ts';import {CASE_STRATEGY_SCHEMA} from '../../src/server/case-strategy-schema.ts';import {hasExpectedSchema} from '../../src/server/root-schema.ts';import {readdirSync} from 'node:fs';
test('SF06 populated explicit v13 upgrades additively, preserving all old rows/SQL/Goal/S/Task refs/receipts and a verifiable backup',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-self-migration-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));installLegacyV10(dir);const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 db.exec('PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE');migrateCaseTransfer(db);db.exec(GOAL_SCHEMA);db.exec(CASE_STRATEGY_SCHEMA);db.exec('PRAGMA user_version=13;COMMIT;PRAGMA foreign_keys=ON');assert(hasExpectedSchema(db,13));
 const r=createRootCommands(db,legacy.workspaceId,legacy.actor),w=legacy.workspaceId,c=r.get('case',w,legacy.caseId),strategy=r.strategies.write({workspaceId:w,operationId:randomUUID(),caseId:c.id,expectedCaseRevision:c.revision,action:'create',name:'准确原策略',body:'原正文\r\n不改写'}),task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'原策略行动',caseId:c.id,strategyId:strategy.strategy.id,expectedCaseRevision:strategy.item.revision,expectedStrategyRevision:1}),beforeStrategy=r.strategies.forTask(w,task.id);
 const oldGoals=await legacyGoalWriter(db,w,legacy.actor,r),g=oldGoals.write({workspaceId:w,operationId:randomUUID(),action:'create',name:'保留准确目标',purpose:'原目标正文',criterion:'原标准',scope:'',period:''});oldGoals.link({workspaceId:w,operationId:randomUUID(),caseId:c.id,expectedRevision:r.get('case',w,c.id).revision,goalId:g.definition.id,version:1});const ref=r.createTask({workspaceId:w,operationId:randomUUID(),name:'原只读引用'});r.strategies.reference({workspaceId:w,operationId:randomUUID(),caseId:c.id,expectedCaseRevision:r.get('case',w,c.id).revision,taskId:ref.id,action:'add'});
 const names=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all().map(v=>String(v.name)),rows=Object.fromEntries(names.map(n=>[n,db.prepare(`SELECT * FROM ${n}`).all()])),sql=db.prepare("SELECT name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'").all();db.close();
 const upgraded=openWorkspaceStore(dir);t.after(()=>upgraded.close());assert.deepEqual(upgraded.forActor(legacy.actor).strategies.forTask(w,task.id),beforeStrategy);assert.equal(upgraded.forActor(legacy.actor).selfCompletions.view(w,task.id).history.length,0);
 const current=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});try{assert(hasExpectedSchema(current,22));for(const n of names)assert.deepEqual(current.prepare(`SELECT * FROM ${n}`).all(),rows[n],n);for(const old of sql)if(old.name!=='stored_contents')assert.equal(current.prepare('SELECT sql FROM sqlite_schema WHERE name=?').get(String(old.name))?.sql,old.sql);assert.deepEqual(current.prepare('PRAGMA foreign_key_check').all(),[]);}finally{current.close();}
 const backup=readdirSync(join(dir,'backups')).find(n=>n.startsWith('case-transfer-schema13-')&&!n.endsWith('.partial'));assert(backup);const saved=new DatabaseSync(join(dir,'backups',backup,'aurora.sqlite'),{readOnly:true});try{assert(hasExpectedSchema(saved,13));for(const n of names)assert.deepEqual(saved.prepare(`SELECT * FROM ${n}`).all(),rows[n],n);}finally{saved.close();}
});
