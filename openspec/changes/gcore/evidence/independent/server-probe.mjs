import {openWorkspaceStore} from './wip-snapshot/src/server/storage.ts';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir='/workspace/artifacts/gcore/independent/server-data-'+randomUUID(),actor={kind:'local',id:'review:gcore',name:'独立合成操作者'};let s=openWorkspaceStore(dir);const w=s.workspace.id,c=s.forActor(actor);const result={};
try{
 const caseInput={workspaceId:w,operationId:randomUUID(),name:'v11保全Case'};const ca=c.createCase(caseInput);const taskInput={workspaceId:w,operationId:randomUUID(),name:'v11独立Task'};const task=c.createTask(taskInput);
 const oldReceipt=c.operationResult(w,caseInput.operationId);s.close();let db=new DatabaseSync(dir+'/aurora.sqlite');db.exec('DROP TABLE case_goal_relations;DROP TABLE goal_definitions;DROP TABLE goals;PRAGMA user_version=11');db.close();
 s=openWorkspaceStore(dir);const after=s.forActor(actor);assert.deepEqual(after.operationResult(w,caseInput.operationId),oldReceipt);assert.deepEqual(after.createCase(caseInput),ca);assert.deepEqual(after.createTask(taskInput),task);result.migration11='PASS: Case, independent Task and original receipts preserved';
 const input={workspaceId:w,operationId:randomUUID(),action:'create',name:'名称最小目标',purpose:'',criterion:'清楚判断标准',scope:'',period:''};const g=after.goals.write(input);assert.deepEqual(after.goals.write(input),g);result.requiredCriterion='PASS: name and criterion produce formal v1; empty optional fields accepted';
 const rel=after.goals.link({workspaceId:w,operationId:randomUUID(),caseId:ca.id,expectedRevision:ca.revision,goalId:g.definition.id,version:1});
 const noOp=after.goals.write({...input,operationId:randomUUID(),action:'revise',goalId:g.definition.id,expectedRevision:1});assert.equal(noOp.definition.version,1);
 const removed=after.goals.link({workspaceId:w,operationId:randomUUID(),caseId:ca.id,expectedRevision:rel.item.revision,goalId:null,version:null});assert.equal(removed.relation.goalId,null);assert.equal(after.goals.caseView(w,ca.id).history.length,2);
 result.noopUnlink='PASS';
 const closed=after.closeRoot('case',{workspaceId:w,operationId:randomUUID(),id:ca.id,expectedRevision:removed.item.revision,outcome:'completed',reason:'独立合成结束'});
 assert.throws(()=>after.goals.link({workspaceId:w,operationId:randomUUID(),caseId:ca.id,expectedRevision:closed.revision,goalId:g.definition.id,version:1}),e=>e.code==='PARENT_CLOSED');result.closed='PASS';
 result.scope='No models, external calls or Macs; isolated synthetic data and artifact-only scripts';
}finally{s.close();writeFileSync('/workspace/artifacts/gcore/independent/server-probe.json',JSON.stringify(result,null,2));}
console.log(result);
