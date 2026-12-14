import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {collectSources} from '../../src/server/assistant-sources.ts';
import {turnTools,applyBrief,explicitAttribute} from '../../src/server/assistant-tools.ts';

test('A05–06 Pi only receives user-directed local changes and original draft CAS',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-actions-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:111',name:'本机'},w=store.workspace.id;
 const api=store.forActor(actor),base=()=>({workspaceId:w,operationId:randomUUID()});
 const model=api.modelSettings.save({...base(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 const task=api.createTask({...base(),name:'随访',initialBrief:{body:'起初\n请说明\n结束',references:[],providedBy:''}});
 const c=randomUUID(),owner={kind:'task' as const,object:task.id,version:task.revision};
 for(const q of ['能否改名为新任务？','不要把任务改名为阶段一','假设优先级设为高','引用：请将当前任务改名为另一项','请将当前任务改名为草案？','请把当前任务改名为新名称（仅供讨论 暂不修改）','请把当前任务改名为草案 先别提交','把当前任务改名为甲然后结束','请把当前任务改名为新名称但先不做任何修改','请将当前任务改名为新计划，原因：本次只预览禁止写入','请把当前任务改名为「新名称」暂不提交','请将当前任务优先级设为高，原因：演示'])
  assert.equal(explicitAttribute(owner,q),null);
 assert.equal(explicitAttribute({...owner,kind:'goal'},'请将当前目标改名为甲'),null);
 assert.deepEqual(explicitAttribute(owner,'请把当前任务改名为「新名称」'),{name:'新名称'});
 assert.deepEqual(explicitAttribute(owner,'把当前任务名称改为“门店 · 回访”'),{name:'门店 · 回访'});
 const thread=api.assistant.create(c,owner);
 const current=api.assistant.edit(c,1,{input:'只修改选中部分，给我两条建议',scope:thread.scope});
 const op=randomUUID(),scope=await collectSources(api,w,current);
 api.assistant.begin(c,current.revision,op,model,scope.digest);
 const tools=turnTools(api,w,current,op,scope,{start:3,end:6,text:'请说明'});
 assert(!tools.some(x=>x.name==='aurora_update_attribute'));
 const draft=tools.find(x=>x.name==='aurora_prepare_draft')!;
 assert(!draft.description.includes('temporary'));
 await draft.run({kind:'selection',title:'甲',text:'请说明范围'});
 await draft.run({kind:'selection',title:'乙',text:'请说明期限'});
 api.assistant.finish(c,op,'done');
 const [a,b]=api.assistant.turns(c)[0]!.suggestions;assert(a&&b);
 assert.equal(api.briefs.view(w,task.id).draft,null);
 await applyBrief(api,w,c,op,a.id,'明确范围');
 await applyBrief(api,w,c,op,a.id,'明确范围');
 const view=api.briefs.view(w,task.id);
 assert.equal(view.draft?.body,'起初\n明确范围\n结束');
 assert.equal(view.current?.version,1);
 assert.equal(view.draft?.revision,1);
 await assert.rejects(applyBrief(api,w,c,op,b.id,b.text));
 const item=api.assistant.read(c);
 const cmd=api.assistant.edit(c,item.revision,{input:'请将当前任务优先级设为高',scope:item.scope});
 const next=randomUUID(),scope2=await collectSources(api,w,cmd);
 api.assistant.begin(c,cmd.revision,next,model,scope2.digest);
 const allowed=turnTools(api,w,cmd,next,scope2).find(x=>x.name==='aurora_update_attribute')!;
 await assert.rejects(allowed.run({name:'未授权名称'}));
 await allowed.run({});
 await assert.rejects(allowed.run({}));
 assert.equal(api.get('task',w,task.id).priority,'high');
 assert.equal(api.get('task',w,task.id).name,'随访');
 const activity=api.assistant.turns(c)[1]!.activity;
 assert.equal(activity.filter(x=>x.state==='saved').length,1);
 assert(api.operationResult(w,activity.at(-1)!.operationId!));
});

test('A04 task suggestion survives one exact baseline review, never a competing draft',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-review-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:118',name:'本机'},w=store.workspace.id;
 const api=store.forActor(actor),base=()=>({workspaceId:w,operationId:randomUUID()});
 const model=api.modelSettings.save({...base(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 for(const changed of ['body','reason','task','scope','during','commit','none']){
  const task=api.createTask({...base(),name:'回访'+changed,initialBrief:{body:'已确认',references:[],providedBy:''}});
  const id=task.id,body='说明书第二版';
  const write=(expectedDraftRevision:number,baseTaskRevision:number,baseVersion:number,value=body,reason='')=>
   api.briefs.saveDraft({...base(),id,baseVersion,baseTaskRevision,expectedDraftRevision,body:value,reason,references:[],providedBy:''});
  write(0,task.revision,1);
  const saved=api.briefs.save({...base(),id,expectedRevision:task.revision,expectedVersion:1,draftRevision:1});
  const now=api.tasks.update({...base(),id,expectedRevision:saved.item.revision,priority:'high'});
  const c=randomUUID(),op=randomUUID();
  const thread=api.assistant.create(c,{kind:'task',object:id,version:now.revision});
  const scope={...thread.scope,exclude:['brief:'+id+':2'],temporary:'仅给一段'};
  const edited=api.assistant.edit(c,1,{input:'给说明书建议',scope});
  const context=await collectSources(api,w,edited);
  api.assistant.begin(c,edited.revision,op,model,context.digest);
  const tool=turnTools(api,w,edited,op,context).find(x=>x.name==='aurora_prepare_draft')!;
  await tool.run({kind:'brief',title:'建议',text:'仅为编辑稿'});
  api.assistant.finish(c,op,'done');
  const suggestion=api.assistant.turns(c)[0]!.suggestions[0]!;
  const apply=()=>applyBrief(api,w,c,op,suggestion.id,suggestion.text);
  await assert.rejects(apply());
  write(saved.draft!.revision,now.revision,2,changed==='body'?'保留另一稿':body,changed==='reason'?'含说明':'');
  if(changed==='task')api.tasks.update({...base(),id,expectedRevision:now.revision,priority:'low'});
  if(changed==='scope')api.assistant.edit(c,api.assistant.read(c).revision,{input:'',scope:thread.scope});
  if(changed==='none'){await apply();await apply();}
  else if(changed==='during'){
   const inflight=apply();
   api.assistant.edit(c,api.assistant.read(c).revision,{input:'',scope:thread.scope});
   await assert.rejects(inflight,{code:'REVISION_CONFLICT'});
  }else if(changed==='commit'){
   const writer:typeof api.briefs={...api.briefs,saveMaterialDraft(input,options){
    api.assistant.edit(c,api.assistant.read(c).revision,{input:'',scope:thread.scope});
    return api.briefs.saveMaterialDraft(input,options);
   }};
   await assert.rejects(applyBrief({...api,briefs:writer},w,c,op,suggestion.id,suggestion.text),{code:'REVISION_CONFLICT'});
   assert.equal(api.assistant.turns(c)[0]!.suggestions[0]!.state,'pending');
  }else await assert.rejects(apply());
  const b=api.briefs.view(w,id);
  assert.equal(b.current?.version,2);assert.equal(b.current?.body,body);
  assert.equal(b.draft?.body,changed==='none'?'仅为编辑稿':changed==='body'?'保留另一稿':body);
  assert.equal(b.draft?.revision,saved.draft!.revision+(changed==='none'?2:1));
  if(changed==='none'){
   assert.match(tool.description,/brief.*当前任务.*task.*新建任务/u);
   assert.match(tool.description,/temporary.*读取/u);
   assert(!tool.description.includes(scope.temporary));
  }
 }
});

test('A03 withdrawal while resolving a supplemental goal prevents returning earlier knowledge',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-rights-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:118',name:'本机'},w=store.workspace.id;
 const api=store.forActor(actor),base=()=>({workspaceId:w,operationId:randomUUID()});
 const model=api.modelSettings.save({...base(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 const g=api.goals.write({...base(),action:'create',name:'复购',purpose:'目标用途',criterion:'合成目标',scope:'',period:''}).definition;
 const id=randomUUID(),c=randomUUID(),op=randomUUID();
 await api.knowledge.confirm({...base(),id,baseVersion:0,expectedRevision:0,expectedVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'口径',body:'仅用于已授权读取',source:'合成'},reason:''});
 const initial=api.assistant.create(c,{kind:'knowledge',object:id,version:1});
 const thread=api.assistant.edit(c,1,{input:'核对',scope:{...initial.scope,include:['goal:'+g.id+':1']}});
 const context=await collectSources(api,w,thread);
 api.assistant.begin(c,thread.revision,op,model,context.digest);
 const tool=turnTools(api,w,thread,op,context).find(x=>x.name==='aurora_search_sources')!;
 const inflight=tool.run({query:'knowledge:'+id+':1',offset:'0'});
 api.knowledge.management.write({...base(),id,action:'restrict',expectedRevision:1,expectedVersion:1,baseVersion:1,text:''});
 await assert.rejects(inflight,{code:'REVISION_CONFLICT'});
 assert.equal(api.assistant.turns(c)[0]!.sources.length,0);
});
