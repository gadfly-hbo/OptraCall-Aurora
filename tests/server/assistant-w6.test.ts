import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {collectSources} from '../../src/server/assistant-sources.ts';
import {assistantAccess,turnTools} from '../../src/server/assistant-tools.ts';
test('W6 actions require their own round and recorded transmission',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-check-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:111',name:'本机'},w=store.workspace.id;
 const api=store.forActor(actor),base=()=>({workspaceId:w,operationId:randomUUID()});
 const internal='要求低客流测算\n【内部背景】底线九万';
 const task=api.createTask({...base(),name:'测算',initialBrief:{body:internal,references:[],providedBy:''}});
 const input={...base(),id:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,
  kind:'initial' as const,predecessorId:null,recipient:'合成离线',visibility:'restricted' as const,publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''};
 await assert.rejects(api.collaboration.preview(input));
 await assert.rejects(api.collaboration.preview({...input,omitBackground:true,visibility:'public',publicSummary:'底线九万'}));
 const h=(await api.collaboration.prepare({...input,omitBackground:true})).handoff!;
 assert.equal(h.snapshot.brief.body,'要求低客流测算');
 assert.equal(api.briefs.view(w,task.id).current?.body,internal);
 for(const kind of ['sent','accepted','started'] as const){
  const current=api.collaboration.view(w,task.id);
  await api.collaboration.fact({...base(),id:task.id,expectedRevision:current.item.revision,expectedCollaborationRevision:current.revision,
   handoffId:h.id,kind,evidence:'合成人工回执',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 }
 const bytes=Buffer.from('合成交付');
 const file=await store.contentsForActor(actor).save({...base(),name:'合成.md',sizeBytes:bytes.length,
  sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}},bytes);
 const current=api.collaboration.view(w,task.id);
 const {delivery}=await api.deliveries.receive({...base(),taskId:task.id,expectedRevision:current.item.revision,expectedCollaborationRevision:current.revision,
  title:'阶段成果',kind:'stage',summary:'',done:'',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},basis:{kind:'handoff',handoffId:h.id},
  materials:[{kind:'body',contentId:file.content.id,required:true}],replaces:null});
 const daily=()=>api.mailbox(w).threads.find(x=>x.task.item.id===task.id)?.daily;
 const action='feedback:'+delivery.id+':1';
 assert(daily()?.choices.includes(action));
 assert(!daily()?.completed.includes(action));
 assert(!api.acceptance.view(w,task.id,delivery.id,1).current);
 const revision=()=>{const v=api.collaboration.view(w,task.id);
  return {...base(),taskId:task.id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
 };
 const {gap}=await api.acceptance.write({...revision(),deliveryId:delivery.id,version:1,decision:'supplement',
  note:'需补明细',completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 assert.match(daily()!.next,/待传达/);
 for(const kind of ['copied','sent'] as const){
  api.acceptance.communicate({...base(),taskId:task.id,expectedRevision:api.get('task',w,task.id).revision,gapId:gap!.id,kind,evidence:'人工核实',occurredAt:null});
  assert.equal(daily()?.completed.includes(action),kind==='sent');
 }
 assert.match(daily()!.next,/待补交/);
 const other=await api.deliveries.receive({...revision(),title:'运营测算',kind:'stage',summary:'',done:'',notDone:'',evidence:'',limits:'',
  source:{author:null,occurredAt:null},basis:{kind:'handoff',handoffId:h.id},materials:[{kind:'body',contentId:file.content.id,required:true}],replaces:null});
 const independent='feedback:'+other.delivery.id+':1';
 assert(daily()?.choices.includes(independent));
 assert(!daily()?.completed.includes(independent));
 const next=await api.deliveries.receive({...revision(),title:'补交',kind:'stage',summary:'',done:'',notDone:'',evidence:'',limits:'',
  source:{author:null,occurredAt:null},basis:{kind:'handoff',handoffId:h.id},materials:[{kind:'body',contentId:file.content.id,required:true}],
  respondsTo:gap!.id,replaces:{deliveryId:delivery.id,version:1}});
 assert(daily()?.completed.includes(action));
 assert(!daily()?.completed.includes(independent));
 assert(daily()?.choices.includes('feedback:'+next.delivery.id+':'+next.delivery.version));
 const c=api.assistant.create(randomUUID(),{kind:'workspace',object:w,part:'daily',record:randomUUID(),version:1});
 const scoped=api.assistant.edit(c.conversation,c.revision,{input:'先做哪项',scope:{include:['task:'+task.id],exclude:[],temporary:''}});
 const ctx=await collectSources(assistantAccess(api),w,scoped);
 assert.deepEqual(ctx.eligible.map(x=>x.key),['task:'+task.id]);
 assert(!JSON.stringify(ctx.eligible).includes('底线九万'));
 assert.deepEqual(turnTools(assistantAccess(api),w,scoped,randomUUID(),ctx).map(x=>x.name),['aurora_search_sources','aurora_recommend_action']);
 api.assistant.policy.save(0,{type:'limit',key:'task:'+task.id,limit:{mode:'local',outbound:false}},'');
 assert.equal((await collectSources(assistantAccess(api),w,scoped)).eligible.length,0);
});

import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {changeDay,workDay} from '../../src/shared/daily.ts';
test('W6 only a saved exact version qualifies for a new knowledge basis',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-method-')),store=openWorkspaceStore(dir);
 t.after(()=>{try{store.close()}catch{};rmSync(dir,{recursive:true,force:true});});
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
 const updated=await api.knowledge.confirm({...input,...base(),expectedRevision:1,expectedVersion:1,baseVersion:1,reason:'节日',snapshot:{...snapshot,body:'新增节假日'}});
 const facts=()=>api.mailbox(w).threads.find(t=>t.task.item.id===work.id)!.daily!;
 const key='adopt:'+id+':2:2';
 assert(facts().choices.includes(key));
 const draft=await api.briefs.saveMaterialDraft({...base(),id:work.id,baseVersion:1,baseTaskRevision:work.revision,
  expectedDraftRevision:0,body:'验明去重，含节假日',references:[],materials:[{reference:{...ref,version:2,fingerprint:updated.version.fingerprint},range:{kind:'full'}}],reason:'依据更新',providedBy:''});
 assert(!facts().completed.includes(key));
 await api.briefs.saveMaterialVersion({...base(),id:work.id,expectedVersion:1,expectedRevision:work.revision,draftRevision:draft.draft!.revision});
 assert(facts().completed.includes(key));
 assert(!api.mailbox(w).threads.find(t=>t.task.item.id===task.id)!.daily?.completed.includes(key));
});
test('W6 local day, no implicit rollover or duplicated action',()=>{
 const d=workDay(new Date(2026,11,31,23,59)),tomorrow=workDay(new Date(2027,0,1));
 const x={task:randomUUID(),action:'brief:2'};
 const days=changeDay([],{kind:'daily',date:d,add:[x,x]},d);
 assert.deepEqual(days,[{date:'2026-12-31',items:[x]}]);
 assert.throws(()=>changeDay(days,{kind:'daily',date:d,add:[x]},tomorrow));
 assert.deepEqual(changeDay(days,{kind:'daily',date:tomorrow,add:[]},tomorrow)[0],{date:'2027-01-01',items:[]});
});
