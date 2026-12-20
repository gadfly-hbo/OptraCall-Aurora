import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {assistantAccess} from '../../src/server/assistant-tools.ts';
import {collectSources,digest} from '../../src/server/assistant-sources.ts';

test('W5 exact outcome, current vs historical impact, mixed restriction and cancellation',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-method-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:511',name:'本人'},w=store.workspace.id,api=store.forActor(actor);
 const base=()=>({workspaceId:w,operationId:randomUUID()});
 const from=api.createCase({...base(),name:'杭州'}),to=api.createCase({...base(),name:'南京'});
 const task=api.createTask({...base(),name:'调研',caseId:from.id,expectedCaseRevision:1});
 const {record}=api.selfCompletions.write({...base(),taskId:task.id,expectedRevision:1,action:'complete',note:'排除重复客流。样本 32%。'});
 const fact={kind:'self' as const,taskId:task.id,record:record.id,version:record.taskRevision};
 const id=randomUUID(),snapshot={...emptyKnowledgeSnapshot(),name:'方法',body:'排除重复客流',scope:'新店',outcomes:[fact]};
 const input={...base(),id,expectedVersion:0,expectedRevision:0,baseVersion:0,reason:'',snapshot};
 const initial=await api.knowledge.confirm(input);assert.deepEqual(initial.version.snapshot.outcomes,[fact]);
 await assert.rejects(api.knowledge.confirm({...input,...base(),id:randomUUID(),snapshot:{...snapshot,outcomes:[{...fact,record:randomUUID()}]}}));
 const ref={kind:'knowledge' as const,workspaceId:w,id,version:1,fingerprint:initial.version.fingerprint};
 const work=await api.createTaskWithMaterials({...base(),name:'调研',caseId:to.id,expectedCaseRevision:1,initialBrief:{body:'验明去重',references:[],providedBy:'',materials:[{reference:ref,range:{kind:'full'}}]}});
 const p=api.assistant.policy,access={...assistantAccess(api),processor:()=>'test'};
 const grant={mode:'workspace' as const,future:true,knowledge:true,business:true};
 p.save(0,{type:'grant',grant,operation:randomUUID(),range:'',modelRevision:1},digest('test'),'task:'+work.id);
 const thread=api.assistant.create(randomUUID(),{kind:'task',object:work.id,version:1,part:'writing'});
 const lookup=()=>collectSources(access,w,thread);
 const before=await lookup();assert(JSON.stringify(before.eligible).includes('排除重复客流'));
 assert.equal(p.impact([id])[0]!.references.length,1);
 await api.knowledge.confirm({...input,...base(),expectedRevision:1,expectedVersion:1,baseVersion:1,reason:'节日',snapshot:{...snapshot,body:'新增节假日'}});
 assert.equal(api.briefs.view(w,work.id).current!.materials![0]!.reference.kind,'knowledge');
 assert.equal(p.impact([id])[0]!.references[0]!.version,1);
 p.save(1,{type:'limit',key:'case:'+from.id,limit:{mode:'local',outbound:true}},'');
 assert.throws(()=>before.verifyAccess());
 assert(!JSON.stringify((await lookup()).eligible).includes('排除重复客流'));
 assert.equal(p.impact([id])[0]!.restricted,true);
 await assert.rejects(api.collaboration.preview({...base(),id:work.id,expectedRevision:1,expectedCollaborationRevision:0,expectedBriefVersion:1,
  kind:'initial',predecessorId:null,recipient:'合成',visibility:'restricted',publicSummary:'',referenceKeys:[api.briefs.view(w,work.id).current!.materials![0]!.key],contentIds:[],requirementsConfirmed:true,note:''}),{code:'OUTBOUND_BLOCKED'});
 p.save(2,{type:'limit',key:'case:'+from.id,limit:{mode:'inherit',outbound:false}},'');
 assert(JSON.stringify((await lookup()).eligible).includes('排除重复客流'));
 api.selfCompletions.write({...base(),taskId:task.id,expectedRevision:2,action:'correct',completionId:record.id,reason:'需重核'});
 assert(!JSON.stringify((await lookup()).eligible).includes('排除重复客流'));
});

test('W5 V3 historical result → V4 exact method → V5 change preserves both adopted baselines',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-versions-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:512',name:'本人'},w=store.workspace.id,api=store.forActor(actor);
 const base=()=>({workspaceId:w,operationId:randomUUID()});
 const id=randomUUID(),policy=api.assistant.policy;
 const confirm=(n:number,body:string,outcomes:import('../../src/shared/knowledge-contracts.ts').Outcome[]=[])=>api.knowledge.confirm({
  ...base(),id,expectedRevision:n-1,expectedVersion:n-1,baseVersion:n-1,reason:n===5?'【重大纠错】补充条件':'补充条件',
  snapshot:{...emptyKnowledgeSnapshot(),name:'客流抽样',body,scope:'新店',...(outcomes.length?{outcomes}:{})}});
 const create=(city:string,version:number,fingerprint:string)=>{
  const parent=api.createCase({...base(),name:city});
  return api.createTaskWithMaterials({...base(),name:'客流抽样',caseId:parent.id,expectedCaseRevision:1,
   initialBrief:{body:'去重并分时段记录',references:[],providedBy:'',materials:[
    {reference:{kind:'knowledge',workspaceId:w,id,version,fingerprint},range:{kind:'full'}}]}});
 };
 await confirm(1,'记录');await confirm(2,'抽样');
 const third=await confirm(3,'分时段抽样'),hz=await create('杭州',3,third.version.fingerprint);
 const done=api.selfCompletions.write({...base(),taskId:hz.id,expectedRevision:hz.revision,action:'complete',note:'32% 仅限本次，排除重复客流'});
 const origin={kind:'self' as const,taskId:hz.id,record:done.record.id,version:done.record.taskRevision};
 const fourth=await confirm(4,'分时段抽样，周末记录并排除重复客流',[origin]);
 const nj=await create('南京',4,fourth.version.fingerprint);
 const plan={...base(),id:nj.id,expectedRevision:nj.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,
  kind:'initial' as const,predecessorId:null,recipient:'本地验证',visibility:'restricted' as const,publicSummary:'',
  referenceKeys:[api.briefs.view(w,nj.id).current!.materials![0]!.key],contentIds:[],requirementsConfirmed:true,note:''};
 const h=(await api.collaboration.prepare(plan)).handoff!;
 await api.collaboration.fact({...base(),id:nj.id,expectedRevision:api.get('task',w,nj.id).revision,expectedCollaborationRevision:api.collaboration.view(w,nj.id).revision,
  handoffId:h.id,kind:'sent',evidence:'测试人工回执',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 await confirm(5,'另记录节假日',[origin]);
 const result=policy.impact([id])[0]!;
 assert.deepEqual(result.references.map(x=>[x.version,x.current]).sort(),[[3,false],[4,true]]);
 assert.deepEqual(result.alerts,[{kind:'重大纠错',version:5}]);
 assert.deepEqual(result.references.map(x=>x.name.split(' · ')[0]).sort(),['南京','杭州']);
 assert.equal(result.current,5);assert.equal(result.handoffs.length,1);
 assert(result.handoffs[0]?.provided&&result.handoffs[0].sent&&result.handoffs[0].version===4);
 assert.deepEqual(api.collaboration.handoff(w,nj.id,h.id).handoff.snapshot,h.snapshot);
 assert.deepEqual(policy.outcomes().map(x=>x.origin),[origin]);
 await assert.rejects(confirm(6,'去掉来源'));
 const other=store.forActor({...actor,id:'local:513'});
 assert.equal(other.assistant.policy.outcomes().length,0);
 assert.equal(other.assistant.policy.impact([id])[0]!.restricted,true);
});
