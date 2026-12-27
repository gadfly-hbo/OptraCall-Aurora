import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {collectSources,digest} from '../../src/server/assistant-sources.ts';
import {assistantAccess,turnTools} from '../../src/server/assistant-tools.ts';
test('W4 outbound snapshot never reinstates omitted lines during adopted delivery checks',async t=>{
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
 const thread=api.assistant.create(randomUUID(),{kind:'task',object:task.id,part:'check',record:delivery.id,version:delivery.version});
 const s=await collectSources(assistantAccess(api),w,thread);
 const content=JSON.stringify(s.eligible);
 assert.match(content,/合成交付/);assert.match(content,/要求低客流测算/);assert(!content.includes('底线九万'));
 assert.deepEqual(turnTools(api,w,thread,randomUUID(),s).map(t=>t.name),['aurora_search_sources']);
 assert(!api.acceptance.view(w,task.id,delivery.id,1).current);
 const revision=()=>{const v=api.collaboration.view(w,task.id);
  return {...base(),taskId:task.id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
 };
 const {gap}=await api.acceptance.write({...revision(),deliveryId:delivery.id,version:1,decision:'supplement',
  note:'需补明细',completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const next=await api.deliveries.receive({...revision(),title:'补交',kind:'stage',summary:'',done:'',notDone:'',evidence:'',limits:'',
  source:{author:null,occurredAt:null},basis:{kind:'handoff',handoffId:h.id},materials:[{kind:'body',contentId:file.content.id,required:true}],
  respondsTo:gap!.id,replaces:{deliveryId:delivery.id,version:1}});
 const follow=api.assistant.create(randomUUID(),{kind:'task',object:task.id,part:'check',record:next.delivery.id,version:next.delivery.version});
 const access={...assistantAccess(api),processor:()=>'test'};
 const policy=api.assistant.policy;
 const excludedKeys=['delivery:'+delivery.id+':1','handoff:'+h.id,'brief:'+task.id+':1','delivery:'+next.delivery.id+':'+next.delivery.version];
 for(const exclude of [...excludedKeys,'']){
  policy.save(policy.read().revision,{type:'grant',grant:{mode:'workspace',business:true,knowledge:false,future:true,excluded:exclude?[exclude]:[]},
   operation:randomUUID(),range:'',modelRevision:1},digest('test'),'task:'+task.id);
  const scope=await collectSources(access,w,follow);
  assert.equal(scope.eligible.length,exclude?0:1,exclude);
  if(!exclude)assert.match(scope.eligible[0]!.text,/需补明细/);
 }
 for(const key of excludedKeys){
  const scope=await collectSources(access,w,{...follow,scope:{...follow.scope,exclude:[key]}});
  assert.equal(scope.eligible.length,0,key);
 }
});

test('W4 paid automation requires a finite allowance and the same settings at every call',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-allowance-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const api=store.forActor({kind:'local',id:'local:110',name:'本人'}),p=api.assistant.policy;
 const grant={mode:'workspace' as const,future:true,business:true,knowledge:false};
 p.save(0,{type:'grant',grant,operation:randomUUID(),range:'',modelRevision:1},'processor','task:'+randomUUID());
 const change={type:'checks' as const,first:true,follow:false,draft:true,requests:1};
 assert.throws(()=>p.save(1,{...change,requests:-1},'processor'));
 const enabled=p.save(1,change,'processor');
 assert.equal(enabled.auto,true);
 const id=enabled.checks!.id;
 assert.throws(()=>p.consume(id,'different'));
 p.consume(id,'processor');
 assert.throws(()=>p.consume(id,'processor'));
 const newer=p.save(2,change,'processor');
 assert.throws(()=>p.consume(id,'processor'));
 p.save(3,{type:'auto',value:false},'processor');
 assert.throws(()=>p.consume(newer.checks!.id,'processor'));
});

test('N09 同轮核对获准留取原文，验收前不跨工作使用，验收后无须补学',async t=>{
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
  title:'阶段成果',kind:'final',summary:'',done:'',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},basis:{kind:'handoff',handoffId:h.id},
  materials:[{kind:'body',contentId:file.content.id,required:true}],replaces:null});
 const thread=api.assistant.create(randomUUID(),{kind:'task',object:task.id,part:'check',record:delivery.id,version:delivery.version});

 const host={...assistantAccess(api),processor:()=>'isolated'};
 const model=api.modelSettings.save({...base(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 api.assistant.policy.save(0,{type:'grant',grant:{mode:'workspace',future:true,business:true,knowledge:false,memory:true},
  operation:randomUUID(),range:'',modelRevision:1},digest('isolated'),'task:'+task.id);
 const c=thread.conversation,id=randomUUID();
 const th=api.assistant.edit(c,thread.revision,{input:'核对交付。',scope:thread.scope});
 const ctx=await collectSources(host,w,th);
 api.assistant.begin(c,th.revision,id,model,ctx.digest);
 assert.deepEqual(turnTools(host,w,th,id,ctx).map(x=>x.name),['aurora_search_sources']);
 const commission=(learn:boolean)=>{
  const policy=api.assistant.policy;
  if(learn)policy.save(policy.read().revision,{type:'continuity',workspace:true,requests:0,assist:false,review:true,modelRevision:1},digest('isolated'));
  policy.save(policy.read().revision,{type:'checks',requests:3,first:true,follow:false,draft:false},digest('isolated'));
  return policy.read().checks!.id;
 };
 const plain=commission(false);
 assert.equal(turnTools(host,w,th,id,ctx,undefined,plain).length,1);
 const delegated=commission(true);
 assert.equal(turnTools(host,w,th,id,ctx,undefined,plain).length,1);
 const commissioned=await collectSources(host,w,th);
 const tools=turnTools(host,w,th,id,commissioned,undefined,delegated);
 assert.deepEqual(tools.map(x=>x.name),['aurora_search_sources','aurora_keep_evidence']);
 const quote={quote:'合成交付',kind:'observation'};
 await assert.rejects(tools[1]!.run(quote));
 await tools[0]!.run({query:'delivery:'+delivery.id+':1',offset:'0'});
 await tools[1]!.run(quote);
 api.assistant.finish(c,id,'done','',commissioned.associations,commissioned.learning);
 const read=()=>api.assistant.policy.insights('合成交付','',[]);
 assert.equal(read().length,0);
 const revision=api.collaboration.view(w,task.id);
 await api.acceptance.write({...base(),taskId:task.id,deliveryId:delivery.id,version:1,expectedRevision:revision.item.revision,
  expectedCollaborationRevision:revision.revision,decision:'accepted',note:'',completeTask:true,previousReviewId:null,correctionReason:null,
  stateEffect:'keep',supplementAndSend:false,opinions:[]});
 assert.equal(read().length,1);
 assert.equal(api.assistant.policy.nextWork(digest('isolated')),undefined);
});
