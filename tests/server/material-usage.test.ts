import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {openWorkspaceStore} from '../../src/server/storage.ts';import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
test('RF06 exact saved material usage deduplicates same Case/Task across slots/ranges and separates mainGoal, historical and unpublished drafts',async t=>{const dir=mkdtempSync(join(tmpdir(),'aurora-material-usage-')),s=openWorkspaceStore(dir);t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});const w=s.workspace.id,r=s.forActor({kind:'local',id:'synthetic-usage',name:'合成使用者'}),g=(await r.goals.confirm({workspaceId:w,operationId:randomUUID(),action:'create',name:'准确引用对象',purpose:'原目标正文',criterion:'原标准',scope:'',period:'',reason:'',details:{kind:'qualitative',direction:null,target:null,unit:'',owner:'',caliber:'',source:'',confirmedBy:'',confirmedAt:null,sources:[]}})).definition,ref={kind:'goal_definition' as const,workspaceId:w,goalId:g.id,version:1},selection={reference:ref,range:{kind:'full' as const}},c=r.createCase({workspaceId:w,operationId:randomUUID(),name:'有多处准确选材的Case',mainGoal:{goalId:g.id,version:1}}),base=()=>({workspaceId:w,operationId:randomUUID(),caseId:c.id,expectedRevision:r.get('case',w,c.id).revision});await r.caseMaterials.write({...base(),expectedVersion:0,materials:[selection]});await r.caseRecords.writeWithMaterials({...base(),action:'create',kind:'decision',content:'原选择',detail:'',person:'合成决定人',factAt:'2026-12-01T00:00:00.000Z',materials:[selection]});await r.casePlanning.writeWithMaterials({...base(),expectedRound:1,action:'save_agreement',expectedVersion:0,content:'原约定',materials:[selection]});const task=await r.createTaskWithMaterials({workspaceId:w,operationId:randomUUID(),name:'两个范围只算一个Task',caseId:c.id,initialBrief:{body:'原要求',references:[],providedBy:'',materials:[selection,{reference:ref,range:{kind:'summary',text:'用户摘要'}}]}});await r.knowledge.confirm({workspaceId:w,operationId:randomUUID(),id:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...emptyKnowledgeSnapshot(),name:'原知识',body:'明确确认正文',materials:[selection]},reason:''});const usage=r.materials.usage(w,ref);assert.deepEqual(usage.counts,{cases:1,materialCases:1,mainGoalCases:1,tasks:1,knowledge:1,goals:0});assert.equal(usage.items.find(i=>i.kind==='case')!.uses.length,4);assert.equal(usage.items.find(i=>i.kind==='task')!.uses.length,1,'different selected ranges in one Brief are one consumer version');assert(!JSON.stringify(usage).includes('用户摘要'));assert(!JSON.stringify(usage).includes('原目标正文'));
 const d=await r.briefs.saveMaterialDraft({workspaceId:w,operationId:randomUUID(),id:task.id,expectedDraftRevision:0,baseVersion:1,baseTaskRevision:task.revision,body:'原要求',references:[],materials:[],reason:'只移除引用',providedBy:''});await r.briefs.saveMaterialVersion({workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:task.revision,expectedVersion:1,draftRevision:d.draft!.revision});const retained=r.materials.usage(w,ref).items.find(i=>i.kind==='task')!;assert.equal(retained.uses[0]!.current,false);assert.equal(retained.uses[0]!.version,1);const absent={...ref,version:999};assert.equal(r.materials.usage(w,absent).counts.tasks,0);assert.throws(()=>r.materials.usage(w,{...ref,workspaceId:randomUUID()}),{code:'FORBIDDEN'});
});

test('RF06 legacy knowledge and Goal sources join new materials by exact identity and retain historical use without loading source bodies',async t=>{const dir=mkdtempSync(join(tmpdir(),'aurora-material-legacy-usage-')),s=openWorkspaceStore(dir);t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});const w=s.workspace.id,r=s.forActor({kind:'local',id:'synthetic-legacy-usage',name:'原来源使用者'}),k=await r.knowledge.confirm({workspaceId:w,operationId:randomUUID(),id:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...emptyKnowledgeSnapshot(),name:'被准确引用的知识',body:'不得出现在引用目录中的完整原知识'},reason:''}),reference={kind:'knowledge' as const,workspaceId:w,id:k.item.id,version:1,fingerprint:k.version.fingerprint},base={workspaceId:w,operationId:randomUUID(),action:'create' as const,name:'引用原知识的目标',purpose:'原定义',criterion:'标准',scope:'',period:'',reason:'',details:{kind:'qualitative' as const,direction:null,target:null,unit:'',owner:'',caliber:'',source:'',confirmedBy:'',confirmedAt:null,sources:[reference]}},g=(await r.goals.confirm(base)).definition;const observed=await r.goals.manage({workspaceId:w,operationId:randomUUID(),goalId:g.id,goalVersion:1,expectedRevision:1,kind:'observation',action:'record',data:{text:'原观察',value:null,unit:'',observedAt:null,source:'原声明来源',caliber:'',period:'',scope:'',sample:'',limits:'',comparability:'unknown',maturity:'unknown'},sources:[reference]});assert(observed.record);const other=await r.knowledge.confirm({workspaceId:w,operationId:randomUUID(),id:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...emptyKnowledgeSnapshot(),name:'两个入口使用同源的知识',body:'明确确认正文',sources:[reference],materials:[{reference,range:{kind:'full'}}]},reason:''});const all=r.materials.usage(w,reference);assert.equal(all.counts.goals,1);assert.equal(all.counts.knowledge,1);assert.equal(all.items.find(i=>i.kind==='knowledge')!.uses.length,1,'legacy and new relation in same original consumer version count once');assert.equal(all.items.find(i=>i.kind==='knowledge')!.uses[0]!.sourceRef?.kind,'knowledge');assert.equal(all.items.find(i=>i.kind==='goal')!.uses.length,2);assert(!JSON.stringify(all).includes(k.version.snapshot.body));await r.goals.confirm({...base,operationId:randomUUID(),action:'revise',goalId:g.id,expectedRevision:2,reason:'新定义不继承资料',details:{...base.details,sources:[]}});await r.goals.manage({workspaceId:w,operationId:randomUUID(),goalId:g.id,goalVersion:1,expectedRevision:3,kind:'observation',action:'withdraw',targetId:observed.record.id,reason:'保留原记录撤销',data:observed.record.data,sources:[]});const retained=r.materials.usage(w,reference).items.find(i=>i.kind==='goal')!;assert.equal(retained.uses.length,2);assert(retained.uses.every(u=>!u.current));assert.equal(r.knowledge.version(w,other.item.id,1).version.snapshot.sources![0]!.reference.kind,'knowledge');});

test('K06-6 only the selected exact knowledge links back to each preparation, once per Task, even after reopening',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-usage-prepared-')),actor={kind:'local' as const,id:'local:preparer',name:'资料核对'};
 let store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const w=store.workspace.id,r=store.forActor(actor);
 async function save(name:string){
  const id=randomUUID(),k=await r.knowledge.confirm({workspaceId:w,operationId:randomUUID(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...emptyKnowledgeSnapshot(),name,body:'仅原交接可见的正文'},reason:''});
  return {kind:'knowledge' as const,workspaceId:w,id,version:1,fingerprint:k.version.fingerprint};
 }
 const a=await save('已选'),b=await save('仅在说明书'),task=await r.createTaskWithMaterials({workspaceId:w,operationId:randomUUID(),name:'核对交接',initialBrief:{body:'交付报告，验收证据',references:[],providedBy:'',materials:[a,b].map(reference=>({reference,range:{kind:'full'}}))}});
 const key=r.briefs.view(w,task.id).current!.materials!.find(m=>m.reference.kind==='knowledge'&&m.reference.id===a.id)!.key;
 const input={workspaceId:w,operationId:randomUUID(),id:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,kind:'initial' as const,predecessorId:null,recipient:'接收人甲',visibility:'restricted' as const,publicSummary:'',referenceKeys:[key],contentIds:[],requirementsConfirmed:true,note:''};
 const first=await r.collaboration.prepare(input),next=await r.collaboration.prepare({...input,kind:'reassign',predecessorId:first.handoff!.id,operationId:randomUUID(),expectedRevision:first.item.revision,expectedCollaborationRevision:first.revision,recipient:'接收人乙'});
 store.close();store=openWorkspaceStore(dir);
 const m=store.forActor(actor).materials,used=m.usage(w,a);
 assert.equal(used.counts.tasks,1);
 assert.deepEqual(used.items[0]!.uses.map(x=>[x.slot,x.recordId,x.version]),[['task_brief',null,1],['task_handoff',first.handoff!.id,1],['task_handoff',next.handoff!.id,2]]);
 assert.deepEqual(m.usage(w,b).items[0]!.uses.map(x=>x.slot),['task_brief']);
 assert.equal(m.usage(w,{...a,version:2}).counts.tasks,0);
 assert.equal(m.usage(w,{...a,fingerprint:b.fingerprint}).counts.tasks,0);
 assert.doesNotMatch(JSON.stringify(used),/接收人|仅原交接可见的正文/);
});

test('KM2 · 两份说明书的实际选段可由终版决定双向核实，未选文字不随反查带出',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-two-sources-'));
 const store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true})});
 const w=store.workspace.id,api=store.forActor({kind:'local',id:'synthetic-usage',name:'合成使用者'});
 const op=()=>({workspaceId:w,operationId:randomUUID()});
 const a=api.createCase({...op(),name:'联合审阅'});
 const materials=['核实数量','核实期限'].map(name=>{
  const task=api.createTask({...op(),name,initialBrief:{body:name+'未选背景',references:[],providedBy:''}});
  return {reference:{kind:'task_brief' as const,workspaceId:w,taskId:task.id,version:1},
   range:{kind:'excerpt' as const,start:0,end:name.length}};
 });
 const decision=await api.caseRecords.writeWithMaterials({...op(),caseId:a.id,expectedRevision:a.revision,
  action:'create',kind:'decision',content:'第一份用于计量，第二份确定期间。',detail:'',person:'本人',
  factAt:'2026-12-01T00:00:00Z',materials});
 for(const {reference,range} of materials){
  const usage=api.materials.usage(w,reference);
  const item=usage.items.find(x=>x.kind==='case'&&x.id===a.id)!;
  const use=item.uses.find(x=>x.slot==='case_record')!;
  assert.equal(use.recordId,decision.records[0]!.id);
  const record=api.caseRecords.view(w,item.id).records.find(x=>x.id===use.recordId&&x.version===use.version)!;
  const picked=record.materials!.find(m=>m.reference.kind==='task_brief'&&m.reference.taskId===reference.taskId)!;
  assert.deepEqual(picked.range,range);
  assert.doesNotMatch(JSON.stringify([usage,picked]),/未选背景/);
 }
});
