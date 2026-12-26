import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID as key} from 'node:crypto';
import {renameSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {collectSources,digest} from '../../src/server/assistant-sources.ts';
import {assistantAccess,turnTools,applyBrief} from '../../src/server/assistant-tools.ts';

function fixture(t:TestContext){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-continuation-')));
 let space=openWorkspaceStore(dir);
 t.after(()=>{space.close();rmSync(dir,{recursive:true,force:true})});
 const actor={kind:'local' as const,id:'local:701',name:'本人'},w=space.workspace.id;
 const api=space.forActor(actor),host={...assistantAccess(api),processor:()=>'isolated'};
 const op=()=>({workspaceId:w,operationId:key()});
 const model=api.modelSettings.save({...op(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 const a=api.createCase({...op(),name:'东区招商'});
 const base=()=>({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision});
 const record=api.caseRecords.write({...base(),action:'create',kind:'decision',content:'分批引入经销商',detail:'仅限可退货',person:'本人',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const task=api.createTask({...op(),name:'招商试错成本',initialBrief:{body:'原要求',references:[],providedBy:''}});
 const c=key(),thread=api.assistant.create(c,{kind:'task',part:'writing',object:task.id,version:1});
 const policy=api.assistant.policy;
 policy.save(0,{type:'grant',grant:{business:true,knowledge:true,future:true,mode:'workspace'},operation:key(),range:'',modelRevision:1},digest('isolated'),'task:'+task.id);
 const source='memory:'+a.id+':'+record.id+':1';
 async function begin(input='准备一版说明书'){
  const last=api.assistant.read(c);
  const th=api.assistant.edit(c,last.revision,{input,scope:last.scope}),ctx=await collectSources(host,w,th),id=key();
  api.assistant.begin(c,th.revision,id,model,ctx.digest);
  const tools=turnTools(host,w,th,id,ctx);
  const tool=(name:string)=>tools.find(x=>x.name===name)!;
  return {id,ctx,tool,finish:(state:'done'|'cancelled')=>api.assistant.finish(c,id,state,'',ctx.associations,ctx.learning)};
 }
 const withdraw=()=>api.caseRecords.write({...base(),action:'withdraw',recordId:record.id,expectedVersion:1,reason:'不再有效'});
 return {api,dir,contents:space.contentsForActor(actor),w,op,c,task,thread,host,policy,source,begin,withdraw,reopen(){space.close();space=openWorkspaceStore(dir);return space.forActor(actor)}};
}
test('B3 Pi 只把自主选中的已读背景关联到业务，离开前生效，重开复用，撤回即失效',async t=>{
 const {policy,source,begin,api,w,c,reopen,task}=fixture(t);
 const lookup=()=>policy.recall('降低试错成本','',[]);
 assert.equal(lookup().length,0);
 for(const phase of ['unread','readOnly','cancelled','done','repeat']){
  const {tool,finish}=await begin();
  const cite=()=>tool('aurora_cite_source').run({key:source});
  if(phase==='unread')await assert.rejects(cite());
  await tool('aurora_search_sources').run({query:source,offset:'0'});
  if(phase!=='unread'){
   await cite();
   if(phase!=='readOnly')await tool('aurora_prepare_draft').run({kind:'brief',title:'试营',text:'分批引入经销商，提供并核对退货条件'});
  }
  finish(phase==='cancelled'?'cancelled':'done');
  assert.equal(lookup().length,phase==='done'||phase==='repeat'?1:0);
 }
 assert.equal(api.assistant.policy.assets(0).items.length,0);
 assert.equal(api.briefs.view(w,task.id).draft,null);
 assert.equal(policy.recall('试错成本','',['task:'+task.id]).length,0);
 assert.deepEqual(policy.recall('分批引入','',[lookup()[0]!.key]),[]);
 api.assistant.forget(c);
 const again=reopen();
 assert.equal(again.assistant.policy.recall('试错成本','',[])[0]?.key.split('@')[0],source);
 const [,caseId,recordId]=source.split(':');
 again.caseRecords.write({workspaceId:w,operationId:key(),caseId:caseId!,expectedRevision:again.get('case',w,caseId!).revision,
  action:'withdraw',recordId:recordId!,expectedVersion:1,reason:'已停止'});
 assert.equal(again.assistant.policy.recall('试错成本','',[]).length,0);
});

async function prepared(t:TestContext,text='分批引入经销商，提供并核对退货条件'){
 const f=fixture(t);
 const {begin,source,api,w,c,host,policy,task}=f;
 const {tool,id,finish}=await begin();
 await tool('aurora_search_sources').run({query:source,offset:'0'});
 await tool('aurora_cite_source').run({key:source});
 await tool('aurora_prepare_draft').run({kind:'brief',title:'试营',text});
 await tool('aurora_prepare_draft').run({kind:'brief',title:'独立稿',text:'维持现状'});
 finish('done');
 assert.equal(api.assistant.turns(c).at(-1)!.suggestions[1]!.background,undefined);
 const s=api.assistant.turns(c).at(-1)!.suggestions[0]!;
 const adopt=()=>applyBrief(host,w,c,id,s.id,s.text);
 const trace=()=>policy.memoryImpact(source);
 const publish=()=>api.briefs.saveMaterialVersion({...f.op(),id:task.id,expectedRevision:task.revision,expectedVersion:1,
  draftRevision:api.briefs.view(w,task.id).draft!.revision});
 return {...f,adopt,trace,publish};
}
test('B4 本人采用与正式版、实际交接逐项回查，不依赖最近百条，不把收件算成效果',async t=>{
 const {api,w,task,adopt,trace,publish,op,policy,source}=await prepared(t);
 assert.deepEqual(trace(),[]);
 const adopted=await adopt();
 assert.equal(trace()[0]?.draft,adopted.draft!.revision);
 assert.equal(trace()[0]?.version,null);
 const saved=await publish();
 const h=api.collaboration,id=task.id;
 const p=await h.prepare({...op(),id,expectedRevision:saved.item.revision,expectedCollaborationRevision:h.view(w,id).revision,
  expectedBriefVersion:2,kind:'initial',predecessorId:null,recipient:'合成经办人',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:false,note:''});
 for(const kind of ['sent','received'] as const){
  const v=h.view(w,id);
  await h.fact({...op(),id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId:p.handoff!.id,kind,
   evidence:'合成内部登记',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 }
 for(let i=0;i<105;i++)policy.record({at:new Date().toISOString(),operation:key(),state:'本机检索',object:'task:'+id,recipient:'本机',purpose:'查找',passages:[]});
 const uses=trace();
 assert.equal(uses.length,1);
 assert.equal(uses[0]?.version,2);
 assert.equal(uses[0]?.adoption,'unchanged');
 assert.deepEqual(uses[0]?.handoffs,[{id:p.handoff!.id,facts:['sent','received']}]);
 assert.equal(uses[0]?.businessEffect,'unknown');
 assert.deepEqual(policy.memoryImpact(source,['task:'+id]),[]);
});
test('B4 已保存的旧稿在交接前再次核实原件，不能使用过期授权',async t=>{
 const {api,w,task,adopt,publish,withdraw,op}=await prepared(t);
 await adopt();
 const saved=await publish();
 withdraw();
 const h=api.collaboration,id=task.id;
 await assert.rejects(h.prepare({...op(),id,expectedRevision:saved.item.revision,expectedCollaborationRevision:h.view(w,id).revision,
  expectedBriefVersion:2,kind:'initial',predecessorId:null,recipient:'本人另拟',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''}),/OUTBOUND_BLOCKED/);
});
for(const phase of ['保存','交接'])test('B4 金额仅追加币种仍受原件撤回限制 · '+phase,async t=>{
 const {api,w,task,adopt,publish,withdraw,op}=await prepared(t,'175000');
 const d=await adopt();
 api.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:d.draft!.revision,baseVersion:1,
  baseTaskRevision:task.revision,body:'175000CNY',references:[],reason:'补充币种',providedBy:''});
 if(phase==='保存'){
  withdraw();
  await assert.rejects(publish(),/REVISION_CONFLICT/);
  return;
 }
 const saved=await publish();
 withdraw();
 const h=api.collaboration,id=task.id;
 await assert.rejects(h.prepare({...op(),id,expectedRevision:saved.item.revision,expectedCollaborationRevision:h.view(w,id).revision,
  expectedBriefVersion:2,kind:'initial',predecessorId:null,recipient:'合成经办人',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''}),/OUTBOUND_BLOCKED/);
});
test('B4 本地实际交付和验收归回采用的说明书版本，验收通过不作业务成功',async t=>{
 const {api,contents,op,task,adopt,trace,publish}=await prepared(t);
 await adopt();
 const saved=await publish(),bytes=Buffer.from('合成验收材料');
 const c=(await contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:saved.item.revision,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:2},materials:[{kind:'body',contentId:c.id,required:true}],replaces:null});
 await api.acceptance.write({...op(),taskId:task.id,deliveryId:received.delivery.id,version:1,expectedRevision:received.item.revision,
  expectedCollaborationRevision:0,decision:'accepted',note:'',completeTask:true,previousReviewId:null,correctionReason:null,
  stateEffect:'keep',supplementAndSend:false,opinions:[]});
 assert.deepEqual(trace()[0]?.deliveries,[{id:received.delivery.id,version:1,handoff:null,reviews:[{decision:'accepted',correction:false}]}]);
 assert.equal(trace()[0]?.businessEffect,'unknown');
});
test('B4 更正后不发布旧依据，新写的不同版本不冒领原经验',async t=>{
 const {api,w,task,adopt,trace,publish,withdraw,op}=await prepared(t);
 const d=await adopt();
 withdraw();
 await assert.rejects(publish(),/REVISION_CONFLICT/);
 assert.equal(api.briefs.view(w,task.id).current?.version,1);
 assert.equal(api.briefs.view(w,task.id).draft?.revision,d.draft!.revision);
 assert.deepEqual(trace(),[]);
 let prior=d.draft!;
 for(const body of [prior.body,'  '+prior.body+'  ',prior.body+'\n另附说明']){
  prior=api.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:prior.revision,baseVersion:1,
   baseTaskRevision:task.revision,body,references:[],reason:'元数据调整',providedBy:''}).draft!;
  await assert.rejects(publish(),/REVISION_CONFLICT/);
 }
 const newDraft=api.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:prior.revision,baseVersion:1,
  baseTaskRevision:task.revision,body:'独立手工要求：交付清单并验收签字',references:[],reason:'',providedBy:''});
 assert.equal(newDraft.draft!.body,'独立手工要求：交付清单并验收签字');
 const saved=await publish();
 assert.equal(saved.current?.version,2);
 const h=api.collaboration,id=task.id;
 assert.ok((await h.prepare({...op(),id,expectedRevision:saved.item.revision,expectedCollaborationRevision:h.view(w,id).revision,
  expectedBriefVersion:2,kind:'initial',predecessorId:null,recipient:'本人另拟',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:false,note:''})).handoff);
});

test('B5 目标与业务方法异词，通过获准目标回查；不把否定问句中的短词当整句命中',async t=>{
 const {api,w,op,policy}=fixture(t);
 const goal='降低进入市场的试错成本';
 const a=api.createCase({...op(),name:'北区新城',expectedOutcome:goal});
 const b=api.createCase({...op(),name:'隔离',expectedOutcome:goal});
 for(const c of [a,b])api.caseRecords.write({...op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'decision',
  content:'分批引入经销商',detail:'可退货区域',person:'本人',factAt:'2026-12-01T00:00:00Z'});
 const hits=policy.recall(goal,'',['case:'+b.id]);
 assert.equal(hits.length,1);
 assert.match(hits[0]!.text,/分批引入经销商/);
 assert.match(hits[0]!.title,/目标/);
 const {rankMemory}=await import('../../src/server/memory-projection.ts');
 if(!process.env.AURORA_SEMANTICA_PYTHON)return;
 const positive={id:key(),version:1},negative={id:key(),version:1},hidden={id:key(),version:1};
 const q='直营店不宜分批引入经销商';
 const rows=[{...positive,terms:['分批引入经销商']},{...negative,terms:[q]},{...hidden,terms:[q]}];
 const results=await rankMemory(rows,q,x=>x.id!==hidden.id);
 assert.equal(results.state,'ready');
 assert.deepEqual(results.matches,[negative]);
 assert.deepEqual(results.related,[positive]);
 const claim='允许代理商退货';
 const reverse=await rankMemory([{...negative,terms:['不'+claim]},{...positive,terms:[claim]}],claim,()=>true);
 assert.deepEqual(reverse.matches,[positive]);
 assert.deepEqual(reverse.related,[negative]);
});

test('六组 · Agent 在正常工作中独立留下观察、问题与方法，无须采用，排除和撤回贯穿重开',async t=>{
 const {api,c,task,source,policy,begin,reopen,w}=fixture(t);
 const recall=()=>policy.insights('招商','',[]);
 const old=api.assistant.read(c);
 const limited=await collectSources({...assistantAccess(api),processor:()=>'isolated'},w,{...old,scope:{...old.scope,temporary:'片段'}});
 assert.equal(limited.learning,undefined);
 for(const state of ['cancelled','done','done'] as const){
  const {tool,finish}=await begin();
  const learn=tool('aurora_case_insight');
  assert.ok(learn);
  const note=(kind:string,quote='分批引入经销商')=>learn.run({key:source,kind,quote,condition:'仅限可退货',target:''});
  await assert.rejects(note('observation'));
  await tool('aurora_search_sources').run({query:source,offset:'0'});
  await assert.rejects(note('method','虚构原文'));
  await assert.rejects(note('formal'));
  for(const kind of ['observation','question','method'])await note(kind);
  finish(state);
  assert.equal(recall().length,state==='cancelled'?0:3);
 }
 assert.equal(api.briefs.view(w,task.id).draft,null);
 assert.equal(policy.assets(0).items.length,0);
 assert.deepEqual(policy.insights('招商','',[source]),[]);
 api.assistant.forget(c);
 const next=reopen();
 const found=next.assistant.policy.insights('招商','',[]);
 assert.equal(found.length,3);
 assert.ok(found.every(hit=>hit.text.includes('仅限可退货')));
 const [,caseId,recordId]=source.split(':');
 next.caseRecords.write({workspaceId:w,operationId:key(),caseId:caseId!,expectedRevision:next.get('case',w,caseId!).revision,
  action:'withdraw',recordId:recordId!,expectedVersion:1,reason:'撤回'});
 assert.deepEqual(next.assistant.policy.insights('招商','',[]),[]);
 assert.ok(found.every(hit=>!next.assistant.policy.currentMemory(hit.key)));
});

test('六组 · 当案反馈独立提炼，撤回发生在工具与结束之间时不保留，授权不因此扩大',async t=>{
 const {api,w,source,host,policy,withdraw}=fixture(t);
 const [,caseId,record]=source.split(':'),c=key();
 const th=api.assistant.create(c,{kind:'case',object:caseId!,version:api.get('case',w,caseId!).revision});
 const thread=api.assistant.edit(c,th.revision,{input:'分析本案反馈',scope:th.scope});
 const ctx=await collectSources(host,w,thread),id=key();
 api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
 const tools=turnTools(host,w,thread,id,ctx);
 const read='record:'+record+':1';
 await tools.find(x=>x.name==='aurora_search_sources')!.run({query:read,offset:'0'});
 await tools.find(x=>x.name==='aurora_case_insight')!.run({key:read,kind:'method',quote:'分批引入经销商',condition:'',target:''});
 assert.equal(ctx.learning?.items.size,1);
 withdraw();
 api.assistant.finish(c,id,'done','',ctx.associations,ctx.learning);
 assert.deepEqual(policy.insights('招商','',[]),[]);
 assert.deepEqual(api.memory.search(w,'原件片段'),[]);
});

test('六组 · 本人只纠正指定经验，旧版本失效；新证据归到原问题，撤回证据不抹去问题',async t=>{
 const {api,w,host,task,source,begin,policy,op}=fixture(t);
 const first=await begin();
 await first.tool('aurora_search_sources').run({query:source,offset:'0'});
 for(const kind of ['method','question'])await first.tool('aurora_case_insight').run({key:source,kind,
  quote:'分批引入经销商',condition:'',target:''});
 first.finish('done');
 const recall=()=>policy.insights('招商','',[]);
 const method=recall().find(r=>r.title.includes('方法'))!,question=recall().find(r=>r.title.includes('问题'))!;
 async function turn(input:string){
  const c=key(),th=api.assistant.create(c,{kind:'task',object:task.id,part:'writing',version:1});
  const thread=api.assistant.edit(c,th.revision,{input,scope:th.scope}),id=key(),ctx=await collectSources(host,w,thread);
  api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
  const tool=(name:string)=>turnTools(host,w,thread,id,ctx).find(s=>s.name===name)!;
  const read=(query:string)=>tool('aurora_search_sources').run({query,offset:'0'});
  return {read,learn:tool('aurora_case_insight'),end:()=>api.assistant.finish(c,id,'done','',ctx.associations,ctx.learning)};
 }
 const instruction='更正：分批引入经销商仅限可退货区域';
 const change={key:method.key,kind:'correct',quote:instruction,condition:'仅限可退货区域',target:''};
 let next=await turn('解释一下原方法');
 await next.read(method.key);
 await assert.rejects(next.learn.run(change));
 next.end();
 for(const suffix of ['会有什么后果，只解释不要真的更正','这个问题，仅核对可退货区域，保留方法不动']){
  const quote='更正：分批引入经销商'+suffix;
  next=await turn(quote);
  await next.read(method.key);
  if(quote.includes('只解释'))assert.equal(next.learn,undefined);
  else await assert.rejects(next.learn.run({...change,quote,condition:suffix}));
  next.end();
  assert.equal(policy.currentMemory(method.key),true);
 }
 next=await turn(instruction);
 await next.read(method.key);
 await assert.rejects(next.learn.run({...change,condition:'虚构'}));
 await assert.rejects(next.learn.run({...change,condition:'可退货'})); // 不能截掉“仅限”和适用范围
 await next.read(question.key);
 await assert.rejects(next.learn.run({...change,key:question.key}));
 await next.learn.run(change);
 await assert.rejects(next.learn.run({...change,key:question.key}));
 next.end();
 assert.equal(policy.currentMemory(method.key),false);
 assert.equal(policy.currentMemory(question.key),true);
 assert.equal(policy.currentMemory(source),true);
 const revised=recall().find(r=>r.title.includes('方法'))!;
 assert.equal(revised.key,method.key.slice(0,-1)+'2');
 assert.match(revised.text,/仅限可退货区域/);
 const a=api.createCase({...op(),name:'招商实绩'});
 const record=api.caseRecords.write({...op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',
  content:'东店退货成本上升',detail:'仅一店',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const result='memory:'+a.id+':'+record.id+':1';
 next=await turn('比较新实绩和原假设');
 await next.read(question.key);
 await next.read(result);
 const reply={key:result,kind:'counter',quote:'东店退货成本上升',condition:'仅一店',target:question.key};
 await assert.rejects(next.learn.run({...reply,target:revised.key}));
 await next.learn.run(reply);next.end();
 const counter=recall().find(r=>r.title.includes('反例'))!;
 assert.ok(counter&&counter.text.includes(question.key));
 assert.equal(policy.insights('招商','',[question.key]).some(x=>x.key===counter.key),false);
 api.caseRecords.write({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision,action:'inactivate',
  recordId:record.id,expectedVersion:1,reason:'测试'});
 assert.equal(policy.currentMemory(counter.key),false);
 assert.equal(policy.currentMemory(question.key),true);
 assert.ok(!recall().some(x=>x.text.includes('成本上升')));
 for(const quote of ['停用分批引入经销商这条方法会对历史引用造成什么影响，只解释不要真的停用','停用分批引入经销商这个问题，保留方法不动','停用分批引入经销商这条问题']){
  next=await turn(quote);
  await next.read(revised.key);
  if(quote.includes('只解释'))assert.equal(next.learn,undefined);
  else await assert.rejects(next.learn.run({key:revised.key,kind:'stop',quote,condition:'',target:''}));
  next.end();
  assert.equal(policy.currentMemory(revised.key),true);
 }
 next=await turn('停用分批引入经销商这条经验');
 await next.read(revised.key);
 await next.learn.run({key:revised.key,kind:'stop',quote:'停用分批引入经销商这条经验',condition:'',target:''});
 next.end();
 assert.equal(policy.currentMemory(revised.key),false);
 next=await turn('再分析招商反馈');
 await next.read(source);
 await next.learn.run({key:source,kind:'method',quote:'分批引入经销商',condition:'仅限可退货',target:''});
 next.end();
 assert.ok(!recall().some(r=>r.title.includes('方法')));
 assert.equal(policy.currentMemory(question.key),true);
});

test('六组 · 只改修订原因不会遗失已采用的原文，当前任务取材时能核实正式版及效果未知',async t=>{
 const {api,w,op,task,adopt,trace,publish,host,source}=await prepared(t);
 const d=await adopt();
 api.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:d.draft!.revision,baseVersion:1,
  baseTaskRevision:task.revision,body:d.draft!.body,references:[],reason:'说明变化',providedBy:''});
 const saved=await publish();
 assert.equal(trace()[0]?.version,2);
 const c=key(),th=api.assistant.create(c,{kind:'task',object:task.id,part:'writing',version:saved.current!.version});
 const thread=api.assistant.edit(c,th.revision,{input:'核实依据',scope:th.scope});
 const id=key(),ctx=await collectSources(host,w,thread);
 api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
 const read=turnTools(host,w,thread,id,ctx).find(x=>x.name==='aurora_search_sources')!;
 const r=JSON.parse(await read.run({query:source,offset:'0'}));
 assert.equal(r.usage[0].version,2);
 assert.equal(r.usage[0].businessEffect,'unknown');
});

for(const early of [true,false])test('六组 · 新工作按业务词补查冷线索，跨会话按需读回，更正或排除后不走历史旁路 · 提前撤回='+early,async t=>{
 const {api,w,source,policy,begin,host,op,withdraw}=fixture(t);
 const first=await begin();
 await first.tool('aurora_search_sources').run({query:source,offset:'0'});
 for(const kind of ['method','hypothesis'])await first.tool('aurora_case_insight').run({key:source,kind,
  quote:'分批引入经销商',condition:'仅限可退货',target:''});
 first.finish('done');
 const task=api.createTask({...op(),name:'新市场评估',initialBrief:{body:'准备说明',references:[],providedBy:''}});
 const c=key(),th=api.assistant.create(c,{kind:'task',part:'writing',object:task.id,version:1});
 const thread=api.assistant.edit(c,th.revision,{input:'给些建议',scope:th.scope});
 const id=key(),ctx=await collectSources(host,w,thread);
 assert.ok(!ctx.eligible.some(s=>s.key.startsWith('memory:insight:')));
 api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
 const tools=turnTools(host,w,thread,id,ctx);
 const search=async(query:string)=>JSON.parse(await tools.find(x=>x.name==='aurora_search_sources')!.run({query,offset:'0'}));
 const hits=(await search('分批引入经销商')).items.filter((x:{key:string})=>x.key.startsWith('memory:insight:'));
 assert.equal(hits.length,2);
 const key1=hits[0].key;
 if(early){
  withdraw();
  await assert.rejects(search(key1),/REVISION_CONFLICT/);
  await assert.rejects(search(''),/REVISION_CONFLICT/);
  return;
 }
 assert.match((await search(key1)).text,/仅限可退货/);
 await tools.find(x=>x.name==='aurora_cite_source')!.run({key:key1});
 api.assistant.finish(c,id,'done');
 const again=await collectSources(host,w,api.assistant.read(c));
 assert.equal(again.digest,ctx.digest);
 assert.ok(again.eligible.some(x=>x.key===key1));
 const excluded=await collectSources(host,w,{...thread,scope:{...thread.scope,exclude:[source]}});
 assert.ok(!excluded.eligible.some(x=>x.key===key1));
 withdraw();
 assert.equal(policy.currentMemory(key1),false);
 assert.throws(()=>again.verifyAccess(),/REVISION_CONFLICT/);
 await assert.rejects(search(key1),/REVISION_CONFLICT/);
 await assert.rejects(search(''),/REVISION_CONFLICT/);
});

test('六组 · 只问和拒绝记录不给学习入口，同会话可直接停用上轮经验',async t=>{
 const {policy,begin,source}=fixture(t);
 const search='aurora_search_sources',learn='aurora_case_insight',quote='分批引入经销商';
 const first=await begin();
 await first.tool(search).run({query:source,offset:'0'});
 await first.tool(learn).run({key:source,kind:'method',quote,condition:'',target:''});
 first.finish('done');
 const [method]=policy.insights('招商','',[]);
 for(const input of ['只问问题。请只解释这条方法，不要记录任何经验','这次只问问题，请不要把这条方法记下来','拟稿，但不要保留任何经验','请拟稿，别把这次工作记住']){
  const read=await begin(input);
  await read.tool(search).run({query:source,offset:'0'});
  assert.equal(read.tool(learn),undefined);
  if(input.includes('只问'))assert.equal(read.tool('aurora_prepare_draft'),undefined);
  read.finish('done');
  assert.equal(policy.insights('招商','',[]).length,1);
 }
 const input='停用分批引入经销商这条经验',next=await begin(input);
 const metadata=JSON.parse(await next.tool(search).run({query:quote,offset:'0'}));
 assert.ok(metadata.items.some((s:{key:string})=>s.key===method!.key));
 await next.tool(search).run({query:method!.key,offset:'0'});
 await next.tool(learn).run({key:method!.key,quote:input,kind:'stop',condition:'',target:''});
 next.finish('done');
 assert.equal(policy.currentMemory(method!.key),false);
});

for(const [kind,label] of [['observation','观察'],['question','问题'],['hypothesis','假设'],['method','方法']] as const){
 test('四项 · 明确原文按类型更正，保留原件与同文其他认识 · '+kind,async t=>{
  const {policy,begin,source}=fixture(t);
  const quote='分批引入经销商',search='aurora_search_sources',learn='aurora_case_insight',first=await begin();
  await first.tool(search).run({query:source,offset:'0'});
  for(const k of ['observation','question','hypothesis','method'])
   await first.tool(learn).run({key:source,kind:k,quote,condition:'',target:''});
  first.finish('done');
  const all=()=>policy.insights('招商','',[]);
  const old=all().find(x=>JSON.parse(x.text).kind===kind)!;
  const condition='不适用于直营店',input='请把'+label+'“'+quote+'”更正为'+condition;
  const next=await begin(input);
  await next.tool(search).run({query:quote,offset:'0'});
  const change=(key:string,text=condition)=>next.tool(learn).run({key,kind:'correct',condition:text,quote:input,target:''});
  for(const hit of all()){
   await next.tool(search).run({query:hit.key,offset:'0'});
   if(hit.key!==old.key)await assert.rejects(change(hit.key));
  }
  await assert.rejects(change(old.key,'适用于直营店'));
  await change(old.key);next.finish('done');
  assert.equal(policy.currentMemory(old.key),false);
  assert.equal(policy.currentMemory(source),true);
  assert.equal(all().length,4);
  assert.deepEqual(all().filter(x=>JSON.parse(x.text).ownerCorrection===condition).map(x=>JSON.parse(x.text).kind),[kind]);
 });
}
test('四项 · 接着上轮说只适用于加盟店，不能指定别的同文条目',async t=>{
 const {begin,source,policy}=fixture(t);
 const quote='分批引入经销商',search='aurora_search_sources',learn='aurora_case_insight',first=await begin();
 await first.tool(search).run({query:source,offset:'0'});
 await first.tool(learn).run({key:source,kind:'method',quote,condition:'',target:''});first.finish('done');
 const method=policy.insights('招商','',[])[0]!;
 for(const [input,condition] of [['请把方法“分批引入经销商”改为仅限加盟店，先别执行，我还没决定','仅限加盟店，先别执行，我还没决定'],['仅限本次方案使用，原方法保持不变','仅限本次方案使用，原方法保持不变']] as const){
  const attempt=await begin(input);
  await attempt.tool(search).run({query:quote,offset:'0'});
  await attempt.tool(search).run({query:method.key,offset:'0'});
  if(attempt.tool(learn))await assert.rejects(attempt.tool(learn).run({key:method.key,kind:'correct',condition,quote:input,target:''}));
  attempt.finish('done');
  assert.ok(policy.currentMemory(method.key));
 }
 const input='只适用于加盟店',next=await begin(input);
 await next.tool(search).run({query:quote,offset:'0'});
 await next.tool(search).run({query:method.key,offset:'0'});
 await next.tool(learn).run({key:method.key,kind:'correct',condition:input,quote:input,target:''});
 next.finish('done');
 assert.equal(policy.currentMemory(method.key),false);
 const updated=policy.insights('招商','',[])[0]!;
 assert.equal(JSON.parse(updated.text).ownerCorrection,input);
 const stop=await begin('停用这条');
 await stop.tool(search).run({query:updated.key,offset:'0'});
 await stop.tool(learn).run({key:updated.key,kind:'stop',condition:'',quote:'停用这条',target:''});
 stop.finish('done');
 assert.equal(policy.currentMemory(updated.key),false);
});

test('四项 · 从新目标补查相关原件、反向条件和改述，跨轮重核，不把改述当事实',async t=>{
 const {api,w,op,host,policy}=fixture(t);
 const goal='降低进入市场的试错成本';
 const news=(name:string,content:string,expectedOutcome='')=>{
  const a=api.createCase({...op(),name,expectedOutcome});
  const r=api.caseRecords.write({...op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'decision',
    content,detail:'按区域逐步招商',person:'本人',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
  return {a,r};
 };
 const {a,r}=news('北区新城','分批引入经销商',goal);
 news('南区直营','直营店不宜分批引入经销商');
 const task=api.createTask({...op(),name:'试营安排',initialBrief:{body:'准备说明',references:[],providedBy:''}});
 const c=key(),th=api.assistant.create(c,{kind:'task',part:'writing',object:task.id,version:1});
 const thread=api.assistant.edit(c,th.revision,{input:'准备入市方案',scope:th.scope});
 const id=key(),ctx=await collectSources(host,w,thread);
 api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
 const search=async(query:string)=>JSON.parse(await turnTools(host,w,thread,id,ctx)[0]!.run({query,offset:'0'}));
 const byGoal=(await search(goal)).items.find((s:{title:string})=>s.title.includes('北区新城'));
 assert.ok(byGoal?.key.includes('@goal-'));
 assert.match((await search(byGoal.key)).text,/分批引入经销商/);
 assert.equal((await search('医疗器械')).total,0);
 const alternate=await search('分批引入经销商');
 const opposite=alternate.items.find((s:{title:string})=>s.title.includes('南区直营'));
 assert.match((await search(opposite.key)).text,/不宜/);
 assert.ok((await search('按区域逐步招商')).total>=2);
 api.assistant.finish(c,id,'done');
 const after=await collectSources(host,w,api.assistant.read(c));
 assert.ok(after.eligible.some(s=>s.key===byGoal.key));
 assert.ok(!after.staleHistory);
 api.caseRecords.write({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision,action:'withdraw',recordId:r.id,expectedVersion:1,reason:'作废'});
 assert.ok(!policy.currentMemory(byGoal.key));
 assert.throws(()=>after.verifyAccess());
 assert.ok(policy.currentMemory(opposite.key));
});

test('四项 · 一次撤回核五处，临近高优先任务仅一个提醒，缺数、未采用、历史和独立依据分别保留',async t=>{
 const {api,w,host,op,policy,withdraw,source,reopen}=fixture(t);
 const due=new Date();due.setDate(due.getDate()+1);
 const affected=async(name:string,urgent=false,independent=false)=>{
  const task=api.createTask({...op(),name,priority:urgent?'high':'normal',dueDate:due.toLocaleDateString('sv-SE'),
   initialBrief:{body:independent?'按协议继续':'待估算',references:[],providedBy:''}});
  const id=task.id;
  const brief=()=>api.briefs.view(w,id);
  async function save(){
   const d=brief().draft!;
   return api.briefs.saveMaterialVersion({...op(),id,expectedRevision:api.get('task',w,id).revision,expectedVersion:d.baseVersion,draftRevision:d.revision});
  }
  if(!independent){
   const c=key(),th=api.assistant.create(c,{kind:'task',part:'writing',object:id,version:1});
   const thread=api.assistant.edit(c,th.revision,{scope:th.scope,input:'起草估算'}),context=await collectSources(host,w,thread),operation=key();
   api.assistant.begin(c,thread.revision,operation,api.modelSettings.read()!,context.digest);
   const tools=turnTools(host,w,thread,operation,context);
   const tool=(n:string)=>tools.find(x=>x.name===n)!;
   await tool('aurora_search_sources').run({query:'分批引入经销商',offset:'0'});
   await tool('aurora_search_sources').run({query:source,offset:'0'});
   await tool('aurora_cite_source').run({key:source});
   await tool('aurora_prepare_draft').run({kind:'brief',title:'试算',text:'175000'});
   api.assistant.finish(c,operation,'done','',context.associations,context.learning);
   const s=api.assistant.turns(c).at(-1)!.suggestions[0]!;
   await applyBrief(host,w,c,operation,s.id,s.text);
   await save();
  }
  return {id,brief,save,edit(body:string){
   const b=brief();
   api.briefs.saveDraft({...op(),id,expectedDraftRevision:b.draft?.revision??0,baseVersion:b.current!.version,
    baseTaskRevision:api.get('task',w,id).revision,body,reason:'复核',references:[],providedBy:''});
  }};
 };
 const east=await affected('华东续约',true),south=await affected('华南比较',true),past=await affected('历史交接'),
  standard=await affected('方法修订示例'),separate=await affected('独立协议',true,true);
 const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
 const asset=key(),formal=await api.knowledge.confirm({...op(),id:asset,expectedVersion:0,expectedRevision:0,baseVersion:0,reason:'',
  snapshot:{...emptyKnowledgeSnapshot(),name:'独立正式标准',scope:'各区域',body:'按合同分段核算'}});
 const h=api.collaboration,id=past.id;
 const original=(await h.prepare({...op(),id,expectedRevision:api.get('task',w,id).revision,expectedCollaborationRevision:0,
  expectedBriefVersion:2,kind:'initial',predecessorId:null,recipient:'历史接手',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''})).handoff!;
 const v=h.view(w,id);
 await h.fact({...op(),id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId:original.id,
  kind:'sent',evidence:'合成已交接',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 assert.equal(policy.memoryImpact(source).length,4);
 const changes=(exclude:string[]=[])=>policy.changes(exclude);
 const alerts=()=>api.workspaceHub(w).attention.filter(x=>x.source.kind==='memory_change');
 assert.deepEqual(changes(),[]);
 withdraw();
 assert.equal(changes().length,4);
 assert.equal(changes().find(x=>x.id===south.id)?.state,'needsEvidence');
 assert.equal(changes().find(x=>x.id===past.id)?.history,true);
 assert.equal(changes().some(x=>x.id===separate.id),false);
 assert.deepEqual(changes([source]),[]);
 assert.ok(!JSON.stringify(changes()).includes('175000'));
 assert.ok(!JSON.stringify(changes(['task:'+south.id])).includes(south.id));
 assert.equal(alerts().length,2);
 assert.ok(alerts().every(x=>x.urgent&&x.mine&&!JSON.stringify(x).includes(source)));
 policy.save(policy.read().revision,{type:'tips',value:false},'');
 assert.equal(alerts().length,0);
 assert.equal(changes().length,4);
 policy.save(policy.read().revision,{type:'tips',value:true},'');
 assert.deepEqual(alerts().map(x=>x.id),alerts().map(x=>x.id));
 east.edit('268000');
 assert.equal(changes().find(x=>x.id===east.id)?.state,'replacementDraft');
 await east.save();
 assert.equal(changes().find(x=>x.id===east.id)?.state,'replaced');
 assert.equal(api.briefs.version(w,east.id,2).version.body,'175000');
 assert.deepEqual(alerts().map(x=>x.taskId),[south.id]);
 const thread=api.assistant.create(key(),{kind:'task',object:south.id,version:api.get('task',w,south.id).revision});
 const ctx=await collectSources(host,w,thread);
 assert.ok(ctx.eligible.some(x=>x.key==='task:'+south.id&&x.text.includes('依据已变化')));
 assert.ok(!ctx.eligible.some(x=>x.text.includes('175000')));
 standard.edit('补充示例175000');
 await assert.rejects(standard.save(),/REVISION_CONFLICT/);
 assert.equal(api.knowledge.history(w,asset).versions.length,1);
 assert.deepEqual(api.knowledge.version(w,asset,1).version,formal.version);
 assert.equal(separate.brief().current!.body,'按协议继续');
 assert.deepEqual(h.handoff(w,id,original.id).handoff.snapshot,original.snapshot);
 const stable=alerts()[0]!.id;
 south.edit('363000');
 assert.equal(changes().find(x=>x.id===south.id)?.state,'replacementDraft');
 assert.equal(alerts()[0]!.id,stable);
 await south.save();
 assert.equal(changes().find(x=>x.id===south.id)?.state,'replaced');
 assert.deepEqual(alerts(),[]);
 const restored=reopen();
 assert.deepEqual(restored.workspaceHub(w).attention.filter(x=>x.source.kind==='memory_change').map(x=>x.id),[]);
});

test('四项 · A06 业务原话一次限定并保留例外，回看同案、关联案、在办和历史稿',async t=>{
 const {op,api,host,w,policy,reopen}=fixture(t);
 const name='续约审核',quote='共用季度额度',condition='只适用于加盟店，上次让利只是赶春节';
 const a=api.createCase({...op(),name});
 const r=api.caseRecords.write({...op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'decision',
  content:quote,detail:'按合同核对',person:'本人',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const source='memory:'+a.id+':'+r.id+':1';
 const task=()=>api.createTask({...op(),name,initialBrief:{body:'准备说明',references:[],providedBy:''}});
 const current=task(),past=task();
 async function turn(id:string,input:string){
  const c=key(),th=api.assistant.create(c,{kind:'task',part:'writing',object:id,version:1});
  const thread=api.assistant.edit(c,th.revision,{input,scope:th.scope});
  const nonce=key(),ctx=await collectSources(host,w,thread);
  api.assistant.begin(c,thread.revision,nonce,api.modelSettings.read()!,ctx.digest);
  const tools=turnTools(host,w,thread,nonce,ctx);
  const tool=(name:string)=>tools.find(t=>t.name===name)!;
  const read=(query:string)=>tool('aurora_search_sources').run({query,offset:'0'});
  return {tool,read,c,nonce,finish:()=>api.assistant.finish(c,nonce,'done','',ctx.associations,ctx.learning)};
 }
 const first=await turn(current.id,'比较本轮合同');
 await first.read(source);
 await first.tool('aurora_case_insight').run({key:source,kind:'method',quote,condition:'',target:''});
 first.finish();
 const method=policy.insights(name,'',[])[0]!;
 for(const dest of [current,past]){
  const work=await turn(dest.id,'拟稿');
  await work.read(method.key);
  await work.tool('aurora_cite_source').run({key:method.key});
  await work.tool('aurora_prepare_draft').run({kind:'brief',title:'审核',text:quote});
  work.finish();
  const s=api.assistant.turns(work.c).at(-1)!.suggestions[0]!;
  await applyBrief(host,w,work.c,work.nonce,s.id,s.text);
 }
 const save=(d:typeof current)=>api.briefs.saveMaterialVersion({...op(),id:d.id,expectedRevision:d.revision,expectedVersion:1,
  draftRevision:api.briefs.view(w,d.id).draft!.revision});
 const published=await save(past);
 const h=api.collaboration,id=past.id;
 const handoff=(await h.prepare({...op(),id,expectedRevision:published.item.revision,expectedCollaborationRevision:0,
  expectedBriefVersion:2,kind:'initial',predecessorId:null,recipient:'合成接手',visibility:'restricted',publicSummary:'',
  referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''})).handoff!;
 const v=h.view(w,id);
 await h.fact({...op(),id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId:handoff.id,
  kind:'sent',evidence:'历史交接回执',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const input=quote+condition,change=await turn(current.id,input);
 await change.read(method.key);
 await change.tool('aurora_case_insight').run({key:method.key,kind:'correct',quote:input,condition,target:''});
 change.finish();
 assert.equal(policy.currentMemory(method.key),false);
 await assert.rejects(save(current),/REVISION_CONFLICT/);
 assert.equal(policy.changes().find(x=>x.id===past.id)?.history,true);
 const b=api.createCase({...op(),name:'加盟店续约'});
 const next=reopen();
 const access={...assistantAccess(next),processor:()=>'isolated'};
 for(const id of [a.id,b.id]){
  const own=next.assistant.create(key(),{kind:'case',object:id,version:next.get('case',w,id).revision});
  const ctx=await collectSources(access,w,own);
  assert.ok(ctx.eligible.some(x=>x.key.startsWith('memory:insight:')&&JSON.parse(x.text).ownerCorrection===condition));
  assert.ok(!ctx.eligible.some(x=>x.key===method.key));
 }
 assert.equal(next.briefs.view(w,current.id).draft!.body,quote);
 assert.deepEqual(next.collaboration.handoff(w,id,handoff.id).handoff.snapshot,handoff.snapshot);
});

function authorizeLearning(f:ReturnType<typeof fixture>){
 f.policy.save(f.policy.read().revision,{type:'grant',operation:key(),range:'',modelRevision:1,
  grant:{business:true,knowledge:true,future:true,mode:'workspace',memory:true}},digest('isolated'),'task:'+f.task.id);
}
test('七组 1 · 自办长报告可按已读片段学习，旧许可不扩权，不读不记，无须采用',async t=>{
 const f=fixture(t),{api,op,begin,policy}=f;
 const task=api.createTask({...op(),name:'纸袋抽检'}),note='甲'.repeat(6110)+'抽检10只纸袋，1只开胶，原因未知';
 const {record}=api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:1,action:'complete',note});
 const src='memory:outcome:self:'+task.id+':'+record.id+':'+record.taskRevision;
 const find=async()=>{
  const step=await begin('核对纸袋抽检情况');
  const read=async(query:string,offset='0')=>JSON.parse(await step.tool('aurora_search_sources').run({query,offset}));
  const hits=await read('纸袋抽检');
  return {...step,read,hits};
 };
 const old=await find();assert.equal(old.hits.total,0);old.finish('done');
 authorizeLearning(f);
 const step=await find();
 assert.equal(step.hits.items[0]?.key,src);
 const learn=(kind:string,quote:string)=>step.tool('aurora_case_insight').run({key:src,kind,quote,condition:'',target:''});
 await step.read(src);
 await assert.rejects(learn('observation','1只开胶'));
 await step.read(src,'6000');
 await learn('observation','抽检10只纸袋，1只开胶');await learn('question','原因未知');
 step.finish('done');
 assert.equal(policy.insights('纸袋','',[]).length,2);
 assert.equal(policy.insights('纸袋','',['task:'+task.id]).length,0);
 assert.equal(policy.assets(0).items.length,0);
 assert.equal(f.reopen().assistant.policy.insights('原因未知','',[]).length,1);
});

test('七组 1 · C01 本人明确年度约定，无 Case 不建案，不把临时例外写成新约定',async t=>{
 const f=fixture(t);authorizeLearning(f);
 const quote='今年新城试营看覆盖，续约看净收入';
 const command={kind:'agreement',key:'@owner',quote,condition:'',target:''};
 for(const s of ['请记住'+quote,'我在想'+quote,'只限本次，记住'+quote]){
  const turn=await f.begin(s),tool=turn.tool('aurora_case_insight');
  if(s.startsWith('请')){
   await assert.rejects(tool.run({...command,quote:'试营看覆盖'}));
   await tool.run(command);
  }else if(tool)await assert.rejects(tool.run(command));
  turn.finish('done');
 }
 const p=f.reopen().assistant.policy;
 const hit=p.insights('新城试营','',[])[0]!;
 assert.equal(JSON.parse(hit.text).quote,quote);
 assert.equal(JSON.parse(hit.text).year,new Date().getFullYear());
 assert.equal(p.insights('续约','',[])[0]?.key,hit.key);
 assert.equal(p.insights('续约','',[hit.key]).length,0);
});

test('七组 1 · 已验收交付通过实际正文取材，不从摘要学习',async t=>{
 const f=fixture(t),{api,op,task,contents,begin}=f;
 authorizeLearning(f);
 const bytes=Buffer.from('合成验收材料');
 const c=(await contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},
  sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const received=await api.deliveries.receive({...op(),taskId:task.id,expectedRevision:1,expectedCollaborationRevision:0,
  title:'试营方案',kind:'final',summary:'试营',done:'原要求',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:c.id,required:true}],replaces:null});
 await api.acceptance.write({...op(),taskId:task.id,deliveryId:received.delivery.id,version:1,expectedRevision:received.item.revision,
  expectedCollaborationRevision:0,decision:'accepted',note:'',completeTask:true,previousReviewId:null,correctionReason:null,
  stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const a=await begin('核对交付');
 const search=async(query:string)=>JSON.parse(await a.tool('aurora_search_sources').run({query,offset:'0'}));
 const hit=(await search('试营方案')).items[0];
 assert.ok(hit?.key.startsWith('memory:outcome:delivery:'));
 assert.equal((await search(hit.key)).text,'合成验收材料');
 const learn=(quote:string)=>a.tool('aurora_case_insight').run({key:hit.key,quote,kind:'observation',target:'',condition:''});
 await assert.rejects(learn('试营'));await learn('合成验收材料');
 a.finish('done');
 const file=join(f.dir,'contents',c.id,'payload');
 const observation=f.policy.insights('验收材料','',[])[0]!;
 renameSync(file,file+'.offline');
 try{
  assert.deepEqual(f.policy.insights('验收材料','',[]),[]);
  assert.equal(f.policy.currentMemory(observation.key),false);
  const b=await begin('查看已验收成果');
  const got=JSON.parse(await b.tool('aurora_search_sources').run({query:'验收材料',offset:'0'}));
  assert.equal(got.total,0);b.finish('done');
 }finally{renameSync(file+'.offline',file)}
 assert.equal(f.reopen().assistant.policy.insights('验收材料','',[]).length,1);
});

async function remember(f:ReturnType<typeof fixture>,kind='hypothesis',quote='分批引入经销商'){
 const turn=await f.begin();
 await turn.tool('aurora_search_sources').run({query:f.source,offset:'0'});
 await turn.tool('aurora_case_insight').run({key:f.source,kind,quote,condition:'',target:''});
 turn.finish('done');
 return f.policy.insights('招商','',[]).find(x=>JSON.parse(x.text).kind===kind)!;
}
test('七组 2 · 本人直接否定上轮唯一推断，真实决定仍保留，停用和恢复不需管理',async t=>{
 const f=fixture(t),first=await remember(f);
 const quote='我没说利润不重要，当时只是想先把市场做起来';
 const a=await f.begin(quote);
 await a.tool('aurora_search_sources').run({query:first.key,offset:'0'});
 const change=(condition:string)=>a.tool('aurora_case_insight').run({key:first.key,quote,condition,kind:'correct',target:''});
 await assert.rejects(change('利润不重要'));
 await change(quote);
 a.finish('done');
 const updated=f.policy.insights('招商','',[])[0]!;
 assert.equal(JSON.parse(updated.text).ownerCorrection,quote);
 const stop=await f.begin('停用这条');
 await stop.tool('aurora_search_sources').run({query:updated.key,offset:'0'});
 await stop.tool('aurora_case_insight').run({key:updated.key,quote:'停用这条',condition:'',kind:'stop',target:''});
 stop.finish('done');
 assert.equal(f.policy.insights('招商','',[]).length,0);
 const resume=await f.begin('恢复使用这条经验');
 await resume.tool('aurora_case_insight').run({key:'@owner',quote:'恢复使用这条经验',condition:'',kind:'restore',target:''});
 resume.finish('done');
 assert.equal(JSON.parse(f.policy.insights('招商','',[])[0]!.text).ownerCorrection,quote);
 assert.ok(f.policy.currentMemory(f.source));
});
test('七组 2 · 仅本次排除不从历史取回，下一独立工作重核，禁止长期保留不扩大读取',async t=>{
 const f=fixture(t);await remember(f);
 const step=await f.begin('这次别用这份报告，帮我起草');
 assert.equal(step.tool('aurora_case_insight'),undefined);
 assert.equal((await step.tool('aurora_search_sources').run({query:'招商',offset:'0'})).includes('memory:'),false);
 assert.ok(step.ctx.staleHistory);
 step.finish('done');
 const later=await f.begin('另拟一版招商安排');
 assert.ok(later.tool('aurora_case_insight'));
 assert.ok((await later.tool('aurora_search_sources').run({query:'招商',offset:'0'})).includes('memory:'));
 later.finish('done');
 const pause=await f.begin('这次别形成长期记忆');
 assert.equal(pause.tool('aurora_case_insight'),undefined);pause.finish('done');
});

test('七组 2 · 明确删除只接受本人指定范围，同源不得重学，原件保留',async t=>{
 const f=fixture(t);
 const first=await remember(f);
 const confirm='确认删除这条记忆，保留原件，阻止同源重学';
 const a=await f.begin(confirm);
 const remove=(quote:string)=>a.tool('aurora_case_insight').run({kind:'delete',key:'@owner',quote,condition:'',target:''});
 await assert.rejects(remove('删除'));await remove(confirm);
 a.finish('done');
 assert.equal(f.policy.currentMemory(first.key),false);
 assert.equal(f.policy.currentMemory(f.source),true);
 const again=await remember(f);
 assert.equal(again,undefined);
 assert.deepEqual(f.reopen().assistant.policy.insights('招商','',[]),[]);
});

for(const option of ['允许重新提炼','拒绝标记，已知可能重学','禁止从本案再次提炼'])test('七组 2 · 删除时'+option,async t=>{
 const f=fixture(t),first=await remember(f);
 const quote='确认删除这条记忆，保留原件，'+option;
 const a=await f.begin(quote);
 await a.tool('aurora_case_insight').run({kind:'delete',key:'@owner',quote,condition:'',target:''});
 a.finish('done');
 assert.equal(f.policy.currentMemory(first.key),false);
 const next=await remember(f,'method','分批引入');
 assert.equal(!!next,!option.startsWith('禁止'));
});

test('七组 4 · 旧假设按口径补证，同源不加票，冲突与撤回后重开',async t=>{
 const f=fixture(t),parent=await remember(f);
 const state=(exclude:string[]=[])=>JSON.parse(f.policy.insight(parent.key,exclude)!.text).progress;
 assert.deepEqual(state(),[]);
 async function add(position:string,quote:string,window='首月'){
  const {api,op}=f,a=api.createCase({...op(),name:'招商回访'});
  const detail='直营店 首月 次月 上季 退货量';
  const record=api.caseRecords.write({...op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content:quote,detail,factAt:'2026-12-01T00:00:00Z'}).records[0]!;
  const key='memory:'+a.id+':'+record.id+':1';
  const next=await f.begin('复核试验表现');
  for(const query of ['招商',parent.key,key])await next.tool('aurora_search_sources').run({query,offset:'0'});
  const write=(baseline:string)=>next.tool('aurora_case_insight').run({key,quote,kind:position,
   condition:JSON.stringify({population:'直营店',measure:'退货量',window,baseline}),target:parent.key});
  await assert.rejects(write('虚构'));
  await write('上季');next.finish('done');
  return {key,drop:()=>api.caseRecords.write({...op(),caseId:a.id,expectedRevision:api.get('case',f.w,a.id).revision,action:'inactivate',recordId:record.id,expectedVersion:1,reason:'撤回'})};
 }
 const x=await add('support','东店下降');
 const y=await add('support','东店下降');
 assert.equal(state()[0].supports,1);
 const z=await add('counter','西店上升');
 assert.equal(state()[0].state,'contested');
 assert.equal(state([z.key])[0].state,'partial');
 const u=await add('counter','西店上升','次月');
 assert.equal(state().length,2);
 const watch=await f.begin('查看之前的证据');
 await watch.tool('aurora_search_sources').run({query:'招商',offset:'0'});
 watch.ctx.verifyAccess();
 z.drop();
 assert.throws(watch.ctx.verifyAccess);
 watch.finish('cancelled');
 u.drop();x.drop();y.drop();
 assert.deepEqual(state(),[]);
});
test('七组 4 · 未选方案保留原因而不视为失败',async t=>{
 const f=fixture(t),a=await f.begin('比较未选路径');
 await a.tool('aurora_search_sources').run({query:f.source,offset:'0'});
 const save=(condition:string)=>a.tool('aurora_case_insight').run({key:f.source,kind:'alternative',quote:'分批引入经销商',condition,target:''});
 await assert.rejects(save(''));
 await save('仅限可退货');a.finish('done');
 const item=f.policy.insights('招商','',[])[0]!;
 assert.match(item.title,/未选/);
 assert.equal(JSON.parse(item.text).condition,'仅限可退货');
});

test('七组 5 · 目录第七项以后仍可找到，原件和停用始终先于排序',async t=>{
 const f=fixture(t);
 const a=await f.begin();
 await a.tool('aurora_search_sources').run({query:f.source,offset:'0'});
 for(const quote of ['分批引入经销商','分批','批引','引入','入经','经销','销商','经销商']){
  await a.tool('aurora_case_insight').run({key:f.source,kind:'observation',quote,condition:'',target:''});
 }
 a.finish('done');
 const b=await f.begin('查看以往招商');
 const hits=JSON.parse(await b.tool('aurora_search_sources').run({query:'招商',offset:'0'}));
 const notes=hits.items.filter((x:{key:string})=>x.key.startsWith('memory:insight:'));
 assert.equal(notes.length,8);
 assert.equal(f.policy.insights('招商','',[]).length,6);
 const explore=async(offset:string)=>JSON.parse(await b.tool('aurora_search_sources').run({query:'@experience',offset}));
 const page=await explore('0'),tail=await explore(String(page.nextOffset));
 assert.equal(page.nextOffset,8);assert.equal(tail.items.length,1);
 assert.equal(new Set([...page.items,...tail.items].map(x=>x.key)).size,9);
 f.withdraw();
 assert.throws(b.ctx.verifyAccess);
 b.finish('cancelled');
});
test('七组 5 · 原有段落保留时只检查实际新增的金额段，变形数字仍需核对',async t=>{
 const f=fixture(t),{api,w,task,c,host}=f;
 const a=await f.begin();
 await a.tool('aurora_search_sources').run({query:f.source,offset:'0'});
 await a.tool('aurora_cite_source').run({key:f.source});
 await a.tool('aurora_prepare_draft').run({kind:'brief',title:'招商',text:'原要求\n175000'});
 a.finish('done');
 const s=api.assistant.turns(c).at(-1)!.suggestions[0]!;
 await applyBrief(host,w,c,a.id,s.id,s.text);
 f.withdraw();
 function change(body:string){
  const d=api.briefs.view(w,task.id).draft!;
  api.briefs.saveDraft({...f.op(),id:task.id,expectedDraftRevision:d.revision,baseVersion:d.baseVersion,baseTaskRevision:api.get('task',w,task.id).revision,body,reason:'',references:[],providedBy:''});
  return f.policy.changes([])[0]?.state;
 }
 assert.equal(change('原要求\n１７５,０００元'),'needsEvidence');
 assert.equal(change('原要求\n17.5万'),'needsEvidence');
 assert.equal(change('原要求\n363000'),'replacementDraft');
});

test('七组复核 · 删除独立观察不删除同源本人稿',async t=>{
 const f=fixture(t),{api,op,policy,begin}=f;
 authorizeLearning(f);
 const task=api.createTask({...op(),name:'纸袋抽检'}),note='抽检10只纸袋，1只开胶，原因未知';
 const {record}=api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:1,action:'complete',note});
 const origin={kind:'self' as const,taskId:task.id,record:record.id,version:record.taskRevision};
 const source='memory:outcome:self:'+task.id+':'+record.id+':'+record.taskRevision;
 const text='独立本人稿：明年应分班培训质检人员';
 policy.save(policy.read().revision,{type:'experience',origin,text,ignored:false},'');
 const old=policy.read().experiences;
 assert.ok(JSON.stringify(old).includes(text));
 const step=await begin('核对纸袋抽检情况'),learn='aurora_case_insight';
 for(const query of ['纸袋抽检',source])await step.tool('aurora_search_sources').run({query,offset:'0'});
 await step.tool(learn).run({key:source,kind:'observation',quote:'1只开胶',condition:'',target:''});
 step.finish('done');assert.equal(policy.insights('纸袋','',[]).length,1);
 const quote='确认删除这条记忆，保留原件，允许重新提炼',next=await begin(quote);
 await next.tool(learn).run({key:'@owner',kind:'delete',quote,condition:'',target:''});
 next.finish('done');
 assert.deepEqual(policy.read().experiences,old);
});
test('七组复核 · 同词成果完整分页',async t=>{
 const f=fixture(t),{api,op,policy,begin}=f;
 authorizeLearning(f);
 for(let i=0;i<18;i++){
  const task=api.createTask({...op(),name:'门店盘点'+i});
  api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:1,action:'complete',note:'门店盘点报告'+i});
 }
 const step=await begin('核对门店盘点');
 const search=async(offset:string)=>JSON.parse(await step.tool('aurora_search_sources').run({query:'门店盘点',offset}));
 const first=await search('0'),more=await search('16');
 assert.equal(first.total,18);
 assert.equal(more.items.length,2);
 assert.equal(new Set([...first.items,...more.items].map(x=>x.key)).size,18);
 step.finish('done');
});

test('续补 X23-D.03 · 当日准确版可用，过期后拒绝迟到工具写入并保留本人稿',async t=>{
 const f=fixture(t),{api,w,op,task}=f;
 const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
 t.mock.timers.enable({apis:['Date'],now:new Date(2031,4,12,23,59,59).getTime()});
 const id=key();
 await api.knowledge.confirm({...op(),id,expectedVersion:0,expectedRevision:0,baseVersion:0,reason:'',
  snapshot:{...emptyKnowledgeSnapshot(),name:'阶段约定',body:'按原地域抽样',validUntil:'2031-05-12'}});
 api.briefs.saveDraft({...op(),id:task.id,baseVersion:1,expectedDraftRevision:0,baseTaskRevision:api.get('task',w,task.id).revision,
  body:'本人单独修改',reason:'',references:[],providedBy:''});
 const before=api.briefs.view(w,task.id);
 const step=await f.begin(),q='knowledge:'+id+':1';
 assert.match(await step.tool('aurora_search_sources').run({query:q,offset:'0'}),/按原地域抽样/);
 step.ctx.verifyAccess();
 t.mock.timers.tick(2000);
 assert.throws(step.ctx.verifyAccess);
 await assert.rejects(step.tool('aurora_prepare_draft').run({kind:'brief',title:'过期',text:'旧约定'}));
 step.finish('cancelled');
 assert.deepEqual(api.briefs.view(w,task.id),before);
 assert.equal(api.knowledge.version(w,id,1).item.currentVersion,1);
});

test('续补 X38-D · 本人拒绝正式化单独记录，未禁学、未覆盖本人经验、未扩大权限',async t=>{
 const f=fixture(t),{api,policy,op}=f;
 authorizeLearning(f);
 const task=api.createTask({...op(),name:'试点抽样'});
 const {record}=api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:1,action:'complete',note:'抽样先分组'});
 const origin={kind:'self' as const,taskId:task.id,record:record.id,version:record.taskRevision};
 const prior=policy.read();
 policy.save(prior.revision,{type:'experience',origin,text:'本人另存稿',ignored:false},'');
 policy.save(policy.read().revision,{type:'declineFormal',origin},'');
 const saved=policy.read();
 assert.equal(saved.epoch,prior.epoch);assert.deepEqual(saved.grant,prior.grant);
 assert.deepEqual(Object.values(saved.experiences!),[{text:'本人另存稿',ignored:false,declinedFormal:true}]);
 const step=await f.begin('核对抽样');
 const source='memory:outcome:self:'+task.id+':'+record.id+':'+record.taskRevision;
 for(const query of ['抽样',source])await step.tool('aurora_search_sources').run({query,offset:'0'});
 assert.match(step.ctx.eligible.find(s=>s.key===source)!.title,/不再建议/);
 await step.tool('aurora_case_insight').run({key:source,kind:'method',quote:'抽样先分组',condition:'',target:''});
 step.finish('done');
 const later=f.reopen().assistant.policy;
 assert.equal(later.insights('抽样','',[]).length,1);
 assert.equal(later.assets(0).items.length,0);
 assert.ok(Object.values(later.read().experiences!)[0]!.declinedFormal);
});

test('续补 B5-02 · 无词无关联，按需探索获准线索、核对原文和反例，撤回后失效',async t=>{
 const f=fixture(t),{api,op,w}=f;
 authorizeLearning(f);
 const item=api.createCase({...op(),name:'外地例外'});
 api.caseRecords.write({...op(),caseId:item.id,expectedRevision:api.get('case',w,item.id).revision,
  action:'create',kind:'decision',content:'直营店不宜分批引入经销商',detail:'合同不允许',person:'本人',factAt:'2026-12-02T00:00:00Z'});
 const turn=await f.begin('降低进入市场的试错成本');
 const query=async(q:string,offset=0)=>JSON.parse(await turn.tool('aurora_search_sources').run({query:q,offset:String(offset)}));
 const plain=await query('降低进入市场的试错成本');
 assert.ok(!plain.items.some((x:any)=>x.key===f.source&&x.preview));
 const list=await query('@experience');
 assert.match(list.notice,/线索/);
 assert.ok(list.items.some((x:any)=>x.key===f.source&&x.preview.includes('分批引入经销商')));
 assert.ok(list.items.some((x:any)=>x.preview.includes('不宜')));
 await assert.rejects(turn.tool('aurora_cite_source').run({key:f.source}));
 assert.match((await query(f.source)).text,/仅限可退货/);
 assert.equal((await query('@experience',8)).items.length,0);
 f.withdraw();
 await assert.rejects(query(f.source));
 turn.finish('cancelled');
 const next=await f.begin('这次不要使用历史经验');
 assert.doesNotMatch(await next.tool('aurora_search_sources').run({query:'@experience',offset:'0'}),/分批引入/);
});

test('深化 1 · 多案归纳与原话分开，独立保存、排除和撤回',async t=>{
 const f=fixture(t);authorizeLearning(f);
 const other=await remember(f,'observation');
 const a=f.api.createCase({...f.op(),name:'西区招商'});
 const row=f.api.caseRecords.write({...f.op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content:'节前窗口只有两周',detail:'成本由渠道分担',factAt:'2026-12-23T00:00:00Z'}).records[0]!;
 const src='memory:'+a.id+':'+row.id+':1';
 const step=await f.begin(),read=(query:string)=>step.tool('aurora_search_sources').run({query,offset:'0'});
 const learn=()=>step.tool('aurora_case_insight').run({kind:'derive',key:src,quote:'节前窗口只有两周',
  condition:JSON.stringify({method:'比较窗口与成本承担',boundary:'新城试营',counter:'不同渠道未必可比',revisit:'出现独立门店数据'}),target:other.key});
 await read(src);await assert.rejects(learn());await read('经销商');await read(other.key);await learn();step.finish('done');
 const p=f.policy;
 const hit=p.insights('成本承担','',[])[0]!;
 assert.ok(hit);
 const fact=JSON.parse(hit.text);
 assert.equal(p.insights('独立门店','',[])[0]?.key,hit.key);
 assert.equal(p.insights('渠道未必可比','',[])[0]?.priority,true);
 assert.equal(fact.quote,'节前窗口只有两周');assert.equal(fact.inference.method,'比较窗口与成本承担');
 assert.deepEqual(fact.inference.bases,[other.key]);assert.equal(p.assets(0).items.length,0);
 assert.ok(!p.insight(hit.key,[other.key]));
 f.withdraw();assert.ok(!p.insight(hit.key,[]));
});

test('深化 2 · 本人自然指代停用和恢复，非本人原话不能生效',async t=>{
 const f=fixture(t),x=await remember(f,'method');
 const stop='请帮我把这条经验停用。',turn=await f.begin(stop);
 await turn.tool('aurora_search_sources').run({query:x.key,offset:'0'});
 const change=(quote:string)=>turn.tool('aurora_case_insight').run({kind:'stop',key:x.key,quote,condition:'',target:''});
 await assert.rejects(change('停用这条'));
 await change(stop);turn.finish('done');
 assert.equal(f.policy.insights('招商','',[]).length,0);
 const quote='请重新启用这条经验',step=await f.begin(quote);
 await step.tool('aurora_case_insight').run({kind:'restore',key:'@owner',quote,condition:'',target:''});
 step.finish('done');assert.equal(f.policy.insights('招商','',[]).length,1);
});
test('深化 2 · 本轮明确排除上轮唯一经验，另一来源可用，下轮不受影响',async t=>{
 const f=fixture(t);
 const a=f.api.createCase({...f.op(),name:'西区招商'});
 const other=f.api.caseRecords.write({...f.op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content:'招商窗口独立',detail:'仅西区',factAt:'2026-12-02T00:00:00Z'}).records[0]!;
 const first=await remember(f,'method');
 const step=await f.begin('这次别用这条经验，继续招商');
 const hit=await step.tool('aurora_search_sources').run({query:'招商',offset:'0'});
 assert.ok(hit.includes(other.id));assert.ok(!hit.includes(first.key)&&!hit.includes(f.source));
 assert.ok(step.ctx.staleHistory);assert.equal(step.tool('aurora_case_insight'),undefined);step.finish('done');
 const again=await f.begin('招商');assert.ok((await again.tool('aurora_search_sources').run({query:'招商',offset:'0'})).includes(first.key));again.finish('done');
});

test('深化 2 · 本人删除按明确对象和重学决定办理，缺失信息不办',async t=>{
 const f=fixture(t);const x=await remember(f,'method');
 const quote='请确认删除这条经验，保留原件，不允许从原件重新学习。';
 const step=await f.begin(quote),tool=step.tool('aurora_case_insight');
 const remove=(value:string)=>tool.run({key:'@owner',kind:'delete',quote:value,condition:'',target:''});
 await assert.rejects(remove('请确认删除这条经验'));await remove(quote);step.finish('done');
 assert.equal(f.policy.currentMemory(x.key),false);assert.equal(f.policy.currentMemory(f.source),true);
 assert.equal(await remember(f,'method'),undefined);
});

test('深化 3 · E04 原决定、限制与主动改选分别绑定本案，不把片段当本人决定',async t=>{
 const f=fixture(t);
 for(const reason of ['合同明定只能同期上线','两个月足够试点，比较后本人仍选同步推广']){
  const c=f.api.createCase({...f.op(),name:'招商新城'});
  const r=f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'decision',person:'本人',
   content:'这次不试点，按同步推广办理',detail:reason,factAt:'2026-12-02T00:00:00Z'}).records[0]!;
  const src='memory:'+c.id+':'+r.id+':1',a=await f.begin();
  await a.tool('aurora_search_sources').run({query:src,offset:'0'});
  const save=(quote:string)=>a.tool('aurora_case_insight').run({key:src,kind:'choice',quote,condition:reason,target:''});
  await assert.rejects(save('试点'));await save(r.content);a.finish('done');
  const x=JSON.parse(f.policy.insights('同步推广','',[]).find(x=>JSON.parse(x.text).source===src)!.text);
  assert.equal(x.kind,'choice');assert.equal(x.condition,reason);assert.equal(x.caseOnly,c.id);
 }
 assert.equal(f.policy.assets(0).items.length,0);
});
test('深化 3 · 晚到反馈只回答一店，撤回后问题仍在',async t=>{
 const f=fixture(t),question=await remember(f,'question');
 const c=f.api.createCase({...f.op(),name:'招商回款'});
 const r=f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'feedback',content:'已到账',detail:'北京一店',factAt:'2026-12-03T00:00:00Z'}).records[0]!;
 const src='memory:'+c.id+':'+r.id+':1',a=await f.begin();
 for(const query of ['招商',question.key,src])await a.tool('aurora_search_sources').run({query,offset:'0'});
 const answer=(condition:string)=>a.tool('aurora_case_insight').run({kind:'finding',key:src,quote:r.content,condition,target:question.key});
 await assert.rejects(answer('全部门店'));await answer(r.detail);a.finish('done');
 const status=()=>JSON.parse(f.policy.insight(question.key,[])!.text).progress;
 assert.deepEqual(status(),[{state:'partial',coverage:'北京一店',finding:'已到账',source:src}]);
 f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:f.api.get('case',f.w,c.id).revision,action:'inactivate',recordId:r.id,expectedVersion:1,reason:'款项退回'});
 assert.deepEqual(status(),[]);
});

test('深化 4 · 独立端删除后改名换案同文不复活，独立新依据仍可学',async t=>{
 const f=fixture(t);await remember(f,'method');
 const quote='确认删除这条记忆，保留原件，阻止同源重学',a=await f.begin(quote);
 await a.tool('aurora_case_insight').run({key:'@owner',kind:'delete',quote,condition:'',target:''});a.finish('done');
 for(const detail of ['仅限可退货','另有独立的成本承诺']){
  const c=f.api.createCase({...f.op(),name:'招商另存'});
  const r=f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'decision',person:'本人',
   content:'分批引入经销商',detail,factAt:'2026-12-02T00:00:00Z'}).records[0]!;
  const src='memory:'+c.id+':'+r.id+':1',s=await f.begin();
  await s.tool('aurora_search_sources').run({query:src,offset:'0'});
  await s.tool('aurora_case_insight').run({key:src,kind:'method',quote:r.content,condition:'',target:''});s.finish('done');
  assert.equal(f.policy.insights('招商','',[]).length,detail==='仅限可退货'?0:1);
 }
});

test('深化 4 · A04 独立原件只提供核对方法，受限金额、标题和贡献人不随之提供',async t=>{
 const f=fixture(t);authorizeLearning(f);
 const c=f.api.createCase({...f.op(),name:'保密附件甲'});
 const x=f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'decision',
  content:'招商按 72381 元封顶',person:'贡献者乙',detail:'秘密分摊',factAt:'2026-12-02T00:00:00Z'}).records[0]!;
 const protectedKey='memory:'+c.id+':'+x.id+':1';
 const rule=await remember(f,'method');
 const exclude=['case:'+c.id,protectedKey];
 const p=f.reopen().assistant.policy;
 const data=p.insights('招商','',exclude);
 assert.ok(data.some(v=>v.key===rule.key&&v.text.includes('分批引入经销商')));
 assert.doesNotMatch(JSON.stringify(data),/72381|保密附件甲|贡献者乙/);
 assert.equal(p.currentMemory(protectedKey,exclude),false);
 assert.equal(p.insight(rule.key,[...exclude,f.source]),undefined);
});

test('深化 5 · X08 X16 X50 X55 本案边界及一次地点保留，无权把建议改成规定',async t=>{
 const f=fixture(t);
 const c=f.api.createCase({...f.op(),name:'东区招商调拨模拟'});
 const r=f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'decision',person:'本人',
  content:'等于及低于阈值均不标记，其他处置未知',detail:'本次在东仓模拟，建议未交接',factAt:'2026-12-02T00:00:00Z'}).records[0]!;
 const src='memory:'+c.id+':'+r.id+':1',a=await f.begin('请查调拨模拟阈值');
 await a.tool('aurora_search_sources').run({query:src,offset:'0'});
 const save=(quote:string)=>a.tool('aurora_case_insight').run({key:src,kind:'choice',quote,condition:r.detail,target:''});
 await assert.rejects(save('各仓必须执行'));await save(r.content);a.finish('done');
 const p=f.reopen().assistant.policy;
 const x=JSON.parse(p.insights('低于阈值','',[])[0]!.text);
 assert.equal(x.quote,r.content);assert.equal(x.condition,r.detail);assert.equal(x.caseOnly,c.id);
 assert.equal(p.assets(0).items.length,0);
});

test('续办 3 · 暂停模型后本人可查改、停用，过期版本拒绝且不重开模型',async t=>{
 const f=fixture(t),old=await remember(f,'method'),p=f.policy;
 p.save(p.read().revision,{type:'pause'},'');
 assert.equal(p.insights('招商','',[]).length,0);
 const find=()=>p.ownerMemories().find(x=>x.key.split(':')[2]===old.key.split(':')[2]);
 assert.equal(find()?.key,old.key);
 const correct=(key:string)=>p.save(p.read().revision,{type:'memory',key,action:'correct',qualification:'仅试点门店'},'');
 correct(old.key);
 assert.throws(()=>correct(old.key));
 const current=find()!;
 assert.equal(current.qualification,'仅试点门店');
 assert.ok(!JSON.stringify(p.history()).includes('仅试点门店'));
 p.save(p.read().revision,{type:'memory',key:current.key,action:'stop',qualification:''},'');
 assert.equal(find(),undefined);
 assert.equal(p.read().state,'paused');
 p.save(p.read().revision,{type:'resume'},digest('isolated'));
 assert.equal(p.insights('招商','',[]).length,0);
});

test('续办 4 · 一份反馈两个局部结果，问题下两个解释独立，撤回后重新待核',async t=>{
 const f=fixture(t),q=await remember(f,'question');
 const c=f.api.createCase({...f.op(),name:'招商回款'});
 const r=f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'feedback',content:'已到账，仍欠款',detail:'北京一店、北京二店，节日错期，配送延迟',factAt:'2026-12-03T00:00:00Z'}).records[0]!;
 const src='memory:'+c.id+':'+r.id+':1',a=await f.begin();
 for(const query of ['招商',q.key,src])await a.tool('aurora_search_sources').run({query,offset:'0'});
 for(const [kind,quote,condition] of [['finding','已到账','北京一店'],['finding','仍欠款','北京二店'],['hypothesis','配送延迟',''],['hypothesis','节日错期','']] as const)
  await a.tool('aurora_case_insight').run({key:src,kind,quote,condition,target:q.key});
 a.finish('done');
 const status=()=>JSON.parse(f.policy.insight(q.key,[])!.text).progress;
 assert.deepEqual(status().filter((x:any)=>x.state==='partial').map((x:any)=>x.coverage).sort(),['北京一店','北京二店']);
 assert.deepEqual(status().filter((x:any)=>x.state==='hypothesis').map((x:any)=>x.finding).sort(),['节日错期','配送延迟']);
 f.api.caseRecords.write({...f.op(),caseId:c.id,expectedRevision:f.api.get('case',f.w,c.id).revision,action:'inactivate',recordId:r.id,expectedVersion:1,reason:'反馈撤回'});
 assert.deepEqual(status(),[]);
});

test('续办 5 · 本人局部采用时只定位新保留的独立段落，不推断结果',async t=>{
 const part='分两次试营并检查回款';
 const f=await prepared(t,'原要求\n'+part+'\n未选要求');
 const turn=f.api.assistant.turns(f.c).at(-1)!;
 await applyBrief(f.host,f.w,f.c,turn.operationId,turn.suggestions[0]!.id,'原要求\n'+part+'\n另加约定');
 const trace=f.trace()[0]!;
 assert.deepEqual(trace.retained,[{start:4,end:4+part.length}]);
 assert.equal(trace.adoption,'edited');
 assert.equal(trace.businessEffect,'unknown');
});

test('续办 3 · 例外中主动恢复受停用和原件双重约束',async t=>{
 const f=fixture(t),old=await remember(f,'method'),p=f.policy;
 const change=(key:string,action:'stop'|'restore')=>p.save(p.read().revision,{type:'memory',key,action,qualification:''},'');
 change(old.key,'stop');
 const stopped=p.ownerMemories(true)[0]!;
 assert.equal(stopped.stopped,true);
 assert.equal(p.insights('招商','',[]).length,0);
 change(stopped.key,'restore');
 const restored=p.insights('招商','',[])[0]!;
 change(restored.key,'stop');
 const stale=p.ownerMemories(true)[0]!;
 f.withdraw();
 assert.equal(p.ownerMemories(true).length,0);
 assert.throws(()=>change(stale.key,'restore'));
});
test('续办 5 · 仅采纳第一项，第二项不应回传第一项的位置',async t=>{
 const f=fixture(t);
 const {api,w,source,begin,policy}=f;
 const other=api.createCase({...f.op(),name:'招商应收款'});
 const fact=api.caseRecords.write({...f.op(),caseId:other.id,expectedRevision:other.revision,action:'create',kind:'decision',content:'另核季度应收款',detail:'还款期限',person:'本人',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const second='memory:'+other.id+':'+fact.id+':1';
 const {tool,id,finish}=await begin();
 for (const query of [source,second]){
 await tool('aurora_search_sources').run({query,offset:'0'});
 await tool('aurora_cite_source').run({key:query});
 }
 const body='原要求\n分批引入经销商';
 await tool('aurora_prepare_draft').run({kind:'brief',title:'试营',text:body+'\n另核季度应收款'});
 finish('done');
 const s=api.assistant.turns(f.c).at(-1)!.suggestions[0]!;
 await applyBrief(f.host,w,f.c,id,s.id,body);
 const omitted=policy.memoryImpact(second);
 assert.equal(omitted[0]?.retained?.length??0,0);
});
