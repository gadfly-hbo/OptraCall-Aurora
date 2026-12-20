import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir,userInfo} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {collectSources,digest,materialSourceKey} from '../../src/server/assistant-sources.ts';
import {turnTools,applyBrief} from '../../src/server/assistant-tools.ts';
import {startLocalHost} from '../../src/server/local-host.ts';

test('W2 actor-scoped permissions and notes survive restart without publishing, revoking does not restore an old grant',async t=>{
 const dataDir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-w2-')));
 const start=()=>startLocalHost({dataDir,port:0});
 let host=await start();
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const workspaceId=host.workspace.id,actorId='local:'+userInfo().uid;
 const task=host.management.createTask({workspaceId,name:'测算',operationId:randomUUID()});
 async function post(action:string,input:object={},status=200){
  const r=await fetch(host.origin+'/api/assistant/'+action,{method:'POST',headers:{origin:host.origin,'content-type':'application/json','x-aurora-request':'1'},
   body:JSON.stringify({workspaceId,actorId,conversation:'',...input})});
  assert.equal(r.status,status);return r.json();
 }
 const initial=await post('policy');
 assert.equal(initial.revision,0);assert.equal(initial.auto,false);assert.equal(initial.tips,true);
 await post('policy',{actorId:'other'},403);
 const data={revision:0,change:{type:'note',task:task.id,text:'本人备注不随附'}};
 await post('policy-save',data);
 await post('policy-save',{...data,change:{...data.change,text:'覆盖'}},409);
 await host.close();host=await start();
 assert.equal((await post('policy')).notes[task.id],'本人备注不随附');
 const view=host.management.briefs.view(workspaceId,task.id);
 assert.equal(view.current?.version,1);assert.equal(view.current?.body,'');
 assert(!JSON.stringify(view).includes('本人备注不随附'));
 const next=await post('policy-save',{revision:1,change:{type:'revoke'}});
 assert.equal(next.state,'revoked');
 const conversation=randomUUID();
 const x=await post('create',{conversation,target:{kind:'task',object:task.id,version:1}});
 assert.equal(x.authorized.length,0);
});
test('W2 approved evidence, exact read and proposed reference, adoption and subsequent restriction',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-writing-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:118',name:'本人'},w=store.workspace.id;
 const api={...store.forActor(actor),processor:()=>'one'},base=()=>({workspaceId:w,operationId:randomUUID()});
 const model=api.modelSettings.save({...base(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 const id=randomUUID(),c=randomUUID(),op=randomUUID(),key='knowledge:'+id+':1';
 await api.knowledge.confirm({...base(),id,baseVersion:0,expectedRevision:0,expectedVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'报价',body:'十万',source:'合成'},reason:''});
 const parent=api.createCase({...base(),name:'采购'});
 const task=api.createTask({...base(),caseId:parent.id,name:'核对'});
 const target={kind:'task' as const,object:task.id,version:1,part:'writing' as const};
 const first=api.assistant.create(c,target);
 const thread=api.assistant.edit(c,1,{input:'准备稿件',scope:first.scope});
 const p=api.assistant.policy;
 p.save(0,{type:'grant',grant:{mode:'workspace',future:true,knowledge:true,business:true},operation:op,modelRevision:1,range:''},digest('one'),'task:'+task.id);
 const context=await collectSources(api,w,thread);
 api.assistant.begin(c,thread.revision,op,model,context.digest);
 const tools=turnTools(api,w,thread,op,context);
 const cite=tools.find(t=>t.name==='aurora_cite_source')!;
 await assert.rejects(cite.run({key}));
 await tools[0]!.run({query:key,offset:'0'});await cite.run({key});
 await tools[1]!.run({kind:'brief',title:'候选',text:'月租十万'});
 api.assistant.finish(c,op,'done');
 const item=api.assistant.turns(c)[0]!.suggestions[0]!;
 assert.deepEqual(item.citations,[key]);
 await applyBrief(api,w,c,op,item.id,item.text);
 const view=api.briefs.view(w,task.id);
 assert.equal(view.current?.body,'');assert.equal(view.draft?.materials?.length,1);
 const saved=await api.briefs.saveMaterialVersion({...base(),id:task.id,expectedRevision:task.revision,expectedVersion:1,draftRevision:view.draft!.revision});
 assert.equal(saved.current?.version,2);
 const ref=saved.current?.materials?.[0]?.reference;
 assert(ref?.kind==='knowledge'&&ref.version===1&&ref.id===id);
 const changed=await collectSources({...api,processor:()=>'two'},w,thread);
 assert.equal(changed.eligible.length,0);
 const old=await collectSources(api,w,thread);
 p.save(1,{type:'limit',key:'case:'+parent.id,limit:{mode:'local',outbound:true}},'');
 assert.throws(()=>old.verifyAccess());
 assert.equal((await collectSources(api,w,thread)).eligible.length,0);
 p.save(2,{type:'limit',key:'case:'+parent.id,limit:{mode:'inherit',outbound:false}},'');
 const view2=api.collaboration.view(w,task.id);
 const pre={...base(),id:task.id,expectedRevision:view2.item.revision,expectedCollaborationRevision:view2.revision,expectedBriefVersion:2,
  kind:'initial' as const,predecessorId:null,recipient:'合成外部',visibility:'restricted' as const,publicSummary:'',referenceKeys:[saved.current!.materials![0]!.key],
  contentIds:[],requirementsConfirmed:false,note:''};
 assert(JSON.stringify(await api.collaboration.preview(pre)).includes('十万'));
 p.save(3,{type:'limit',key:'knowledge:'+id,limit:{mode:'local',outbound:false}},'');
 await assert.rejects(api.collaboration.preview(pre),{code:'OUTBOUND_BLOCKED'});
 await assert.rejects(api.collaboration.preview({...pre,referenceKeys:[]}),{code:'OUTBOUND_BLOCKED'});
 p.save(4,{type:'limit',key:'knowledge:'+id,limit:{mode:'inherit',outbound:false}},'');
 api.knowledge.management.write({...base(),id,action:'restrict',expectedRevision:1,expectedVersion:1,baseVersion:1,text:''});
 assert(!(await collectSources(api,w,thread)).eligible.some(s=>s.key===key||s.key.startsWith('brief:')));
});
test('W2 Case excerpt pins the original range, custom scope intersects sources, internal exception cannot be handed off',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-excerpt-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:118',name:'本人'},w=store.workspace.id;
 const api={...store.forActor(actor),processor:()=>'one'},base=()=>({workspaceId:w,operationId:randomUUID()});
 const model=api.modelSettings.save({...base(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 const asset=randomUUID(),c=randomUUID(),op=randomUUID();
 const original=await api.knowledge.confirm({...base(),id:asset,baseVersion:0,expectedRevision:0,expectedVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'办法',body:'全年口径不得删减，其他内容不可提供',source:'合成'},reason:''});
 const parent=api.createCase({...base(),name:'经营分析'});
 const material={reference:{kind:'knowledge' as const,workspaceId:w,id:asset,version:1,fingerprint:original.version.fingerprint},
  range:{kind:'excerpt' as const,start:0,end:8}};
 const task=api.createTask({...base(),caseId:parent.id,name:'汇总',initialBrief:{body:'全年',providedBy:'',references:[]}});
 const d=await api.briefs.saveMaterialDraft({...base(),id:task.id,expectedDraftRevision:0,baseVersion:1,baseTaskRevision:task.revision,
  body:'全年',materials:[material],references:[],reason:'',providedBy:''});
 const target={kind:'task' as const,object:task.id,version:1,part:'writing' as const};
 const first=api.assistant.create(c,target),thread=api.assistant.edit(c,1,{input:'仅保留上半年',scope:first.scope});
 const other=api.createTask({...base(),name:'汇总'});
 const foreign=api.assistant.create(randomUUID(),{...target,object:other.id});
 const excerpt=materialSourceKey(d.draft!.materials![0]!);
 const p=api.assistant.policy,grant={type:'grant' as const,operation:op,modelRevision:1,range:''};
 p.save(0,{...grant,grant:{mode:'case',future:false,knowledge:true,business:true,excerpt,caseId:parent.id}},digest('one'),'task:'+task.id,[excerpt]);
 const context=await collectSources(api,w,thread);
 assert(context.eligible.some(x=>x.key===excerpt&&x.text==='全年口径不得删减'));
 assert(!JSON.stringify(context.eligible).includes('其他内容不可提供'));
 assert.equal((await collectSources(api,w,foreign)).eligible.length,0);
 api.assistant.begin(c,thread.revision,op,model,context.digest);
 const tools=turnTools(api,w,thread,op,context),report=tools.find(x=>x.name==='aurora_report_conflict')!;
 await tools[0]!.run({query:excerpt,offset:'0'});
 await assert.rejects(report.run({key:excerpt,quote:'其他内容不可提供',resolution:'internal'}));
 await report.run({key:excerpt,quote:'全年口径不得删减',resolution:'internal'});
 await tools[1]!.run({kind:'brief',title:'内部讨论',text:'上半年，内部另议'});
 api.assistant.finish(c,op,'done');
 const item=api.assistant.turns(c)[0]!.suggestions[0]!;
 assert(item.conflict?.internal);
 await applyBrief(api,w,c,op,item.id,item.text);
 const view=api.briefs.view(w,task.id);
 const saved=await api.briefs.saveMaterialVersion({...base(),id:task.id,expectedRevision:task.revision,expectedVersion:1,draftRevision:view.draft!.revision});
 const collab=api.collaboration.view(w,task.id);
 await assert.rejects(api.collaboration.preview({...base(),id:task.id,expectedRevision:saved.item.revision,expectedCollaborationRevision:collab.revision,
  expectedBriefVersion:2,kind:'initial',predecessorId:null,recipient:'合成外部',visibility:'restricted',publicSummary:'',referenceKeys:[],
  contentIds:[],requirementsConfirmed:false,note:''}),{code:'OUTBOUND_BLOCKED'});
 p.save(1,{...grant,grant:{mode:'custom',future:true,knowledge:true,business:false,source:'attached'}},digest('one'),'task:'+other.id);
 const restricted=await collectSources(api,w,foreign);
 assert(!restricted.eligible.some(x=>x.key==='task:'+other.id||x.key.startsWith('knowledge:')));
 const legacy=api.assistant.create(randomUUID(),{kind:'task',version:other.revision,object:other.id});
 const pinned=api.assistant.edit(legacy.conversation,legacy.revision,{input:'核对旧选择',scope:{...legacy.scope,include:['knowledge:'+asset+':1']}});
 const originalAvailable=async(t:typeof thread)=>(await collectSources(api,w,t)).eligible.some(s=>s.text.includes('其他内容不可提供'));
 assert.equal(await originalAvailable(pinned),false);
 p.save(2,{...grant,grant:{mode:'workspace',future:true,knowledge:true,business:true,excluded:[excerpt]}},digest('one'),'task:'+task.id);
 assert.equal(await originalAvailable(foreign),false);
 assert.equal(await originalAvailable(pinned),false);
 const updated=api.briefs.view(w,task.id);
 await api.briefs.saveMaterialDraft({...base(),id:task.id,expectedDraftRevision:updated.draft!.revision,baseVersion:saved.current!.version,
  baseTaskRevision:saved.item.revision,body:'独立稿',materials:[],references:[],reason:'',providedBy:''});
 const removed=api.assistant.create(randomUUID(),{...target,version:saved.current!.version});
 assert.equal(await originalAvailable(removed),false);
 p.save(3,{...grant,grant:{mode:'workspace',future:true,knowledge:true,business:true}},digest('one'),'task:'+task.id);
 assert.equal(await originalAvailable(foreign),true);
});
