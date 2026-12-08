import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
const actor={kind:'local' as const,id:'synthetic:task-align',name:'管理人'};
const code=(s:string)=>(e:unknown)=>!!e&&typeof e==='object'&&'code'in e&&e.code===s;
test('NA01/02: empty workspace independent Task and exact manual requirements survive reopening',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-task-align-')));let store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const w=store.workspace.id,r=store.forActor(actor),input={workspaceId:w,operationId:randomUUID(),name:'独立工作',initialBrief:{body:'交付原始结果\r\n验收核对依据。',references:[],providedBy:''}};
 const task=r.createTask(input);assert.equal(task.caseId,null);assert.equal(task.projectId,null);assert.deepEqual(task.owner,actor);assert.equal(r.list('case',w).length,0);assert.deepEqual(r.createTask(input),task);
 const bytes=Buffer.from('合成文件原字节\r\n'),files=store.contentsForActor(actor),saved=await files.save({workspaceId:w,operationId:randomUUID(),name:'原件.txt',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/plain',representation:{kind:'text',coverage:'full'}},bytes);
 const h=await r.collaboration.prepare({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'人工协作者',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[saved.content.id],requirementsConfirmed:true,note:''});
 assert.equal(h.handoff!.caseId,null);assert.throws(()=>r.tasks.associate({workspaceId:w,id:task.id,operationId:randomUUID(),expectedRevision:h.item.revision,caseId:r.createCase({workspaceId:w,operationId:randomUUID(),name:'拒绝有痕关联'}).id,expectedCaseRevision:1}),code('INVALID_STATE'));assert.equal(h.handoff!.snapshot.brief.body,input.initialBrief.body);
 store.close();store=openWorkspaceStore(dir);const reopened=store.forActor(actor);assert.deepEqual(reopened.get('task',w,task.id),h.item);assert.deepEqual(Buffer.from((await store.contentsForActor(actor).read(w,saved.content.id)).bytes),bytes);assert.deepEqual(reopened.collaboration.handoff(w,task.id,h.handoff!.id).handoff,h.handoff);
});
test('NA03/04: first Case association preserves origin, requires both revisions and rejects traces/cross-Case',t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-task-bind-'))),store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});const r=store.forActor(actor),w=store.workspace.id;
 const task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'先做事',owner:null}),c=r.createCase({workspaceId:w,operationId:randomUUID(),name:'后补Case'}),brief=r.briefs.view(w,task.id).current;
 const request={workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:task.revision,caseId:c.id,expectedCaseRevision:c.revision};
 assert.throws(()=>r.tasks.associate({...request,expectedCaseRevision:99}),code('REVISION_CONFLICT'));
 const linked=r.tasks.associate(request);assert.equal(linked.caseId,c.id);assert.equal(linked.owner,null);assert.equal(linked.id,task.id);assert.deepEqual(r.tasks.associate(request),linked);assert.deepEqual(r.briefs.view(w,task.id).current,brief);assert.equal(r.tasks.history(w,task.id).events.find(x=>x.action==='created')!.caseId,null);assert.ok(r.events(w,c.id).some(e=>e.taskId===task.id&&e.action==='task_organized'));assert.ok(!r.events(w,c.id).some(e=>e.taskId===task.id&&e.action==='created'));
 assert.throws(()=>r.tasks.associate({...request,operationId:randomUUID(),expectedRevision:linked.revision}),code('INVALID_STATE'));
 const project=r.createProject({workspaceId:w,operationId:randomUUID(),name:'原项目兼容',caseId:c.id}),agreement=r.projectRecords.write({workspaceId:w,operationId:randomUUID(),projectId:project.id,expectedRevision:project.revision,expectedRound:1,action:'save_agreement',expectedVersion:0,content:'首次关联后明确采用的准确约定'}).record;
 const refs=[{kind:'agreement' as const,workspaceId:w,caseId:c.id,projectId:project.id,recordId:agreement.id,version:1}];
 const draft=r.briefs.saveDraft({workspaceId:w,operationId:randomUUID(),id:task.id,expectedDraftRevision:0,baseVersion:1,baseTaskRevision:linked.revision,body:'关联后的工作要求',references:refs,reason:'明确选材',providedBy:''});
 const saved=r.briefs.save({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:linked.revision,expectedVersion:1,draftRevision:draft.draft!.revision});assert.equal(saved.current!.caseId,null);assert.deepEqual(r.briefs.agreementUsage(w,project.id,agreement.id,1).tasks,[{task:saved.item,versions:[2]}]);assert.deepEqual(r.briefs.version(w,task.id,1).version,brief);
});

test('NA04/06: closed, foreign, unknown provenance and failed association event cannot change identity or leave receipts',t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-task-guards-'))),store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});const r=store.forActor(actor),w=store.workspace.id;
 const task=r.createTask({workspaceId:w,operationId:randomUUID(),name:'资格核验'}),c=r.createCase({workspaceId:w,operationId:randomUUID(),name:'目标'}),closed=r.createCase({workspaceId:w,operationId:randomUUID(),name:'结束父级'});const closedNow=r.closeRoot('case',{workspaceId:w,operationId:randomUUID(),id:closed.id,expectedRevision:closed.revision,reason:'合成结束',outcome:'completed'});
 const request={workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:task.revision,caseId:c.id,expectedCaseRevision:c.revision};
 assert.throws(()=>r.tasks.associate({...request,workspaceId:randomUUID()}),code('FORBIDDEN'));assert.throws(()=>r.tasks.associate({...request,caseId:closed.id,expectedCaseRevision:closedNow.revision}),code('PARENT_CLOSED'));
 assert.throws(()=>r.tasks.associate({...request,strategyId:randomUUID()} as typeof request),code('INVALID_INPUT'));assert.equal(r.operationResult(w,request.operationId),null);
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>db.close());
 db.exec("CREATE TRIGGER reject_association BEFORE INSERT ON task_events BEGIN SELECT RAISE(ABORT,'synthetic rejected event');END;");assert.throws(()=>r.tasks.associate(request));assert.deepEqual(r.get('task',w,task.id),task);assert.equal(r.operationResult(w,request.operationId),null);db.exec('DROP TRIGGER reject_association');
 const sql=db.prepare("SELECT sql FROM sqlite_schema WHERE name='task_origins_no_delete'").get()!.sql as string;db.exec('BEGIN;DROP TRIGGER task_origins_no_delete;');db.prepare('DELETE FROM task_origins WHERE task_id=?').run(task.id);db.exec(sql+';COMMIT;');assert.equal(r.tasks.detail(w,task.id).externalHistory,'unknown');assert.throws(()=>r.tasks.associate(request),code('INVALID_STATE'));assert.deepEqual(r.get('task',w,task.id),task);
});
