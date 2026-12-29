import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID as key} from 'node:crypto';
import {renameSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {createServer} from 'node:http';
import {assistantHandler} from '../../src/server/pi/assistant.ts';
import {createManagementSessions} from '../../src/server/pi/management.ts';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {collectSources,digest,materialSourceKey} from '../../src/server/assistant-sources.ts';
import {assistantAccess,turnTools,applyBrief,assistantCapabilities} from '../../src/server/assistant-tools.ts';

function fixture(t:TestContext,referenced=false,longTerm=true){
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
 const task=api.createTask({...op(),name:'招商试错成本',...(referenced?{caseId:a.id}:{}),
  initialBrief:{body:'原要求',references:referenced?[{kind:'decision',workspaceId:w,caseId:a.id,recordId:record.id,version:1}]:[],providedBy:''}});
 const c=key(),thread=api.assistant.create(c,{kind:'task',part:'writing',object:task.id,version:1});
 const policy=api.assistant.policy;
 policy.save(0,{type:'grant',grant:{business:true,knowledge:true,future:true,mode:'workspace',...(longTerm?{memory:true}:{})},operation:key(),range:'',modelRevision:1},digest('isolated'),'task:'+task.id);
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
 const mixed=await rankMemory(rows,q,x=>x.id!==hidden.id);
 assert.deepEqual(mixed,{state:'stale',complete:false,matches:[],related:[]});
 const results=await rankMemory(rows.slice(0,2),q,x=>x.id!==hidden.id);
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
 assert.ok(Number.isFinite(Date.parse(r.usage[0].adoptedAt)));
 assert.equal(r.usage[0].adoptedAt,trace()[0]?.adoptedAt);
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

test('四项 · 一次撤回核五处，临近高优先任务未授权不突出，缺数、未采用、历史和独立依据分别保留',async t=>{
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
 assert.deepEqual(alerts(),[]);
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
 assert.deepEqual(alerts(),[]);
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
 const stable=changes().find(x=>x.id===south.id)!.stamp;
 south.edit('363000');
 assert.equal(changes().find(x=>x.id===south.id)?.state,'replacementDraft');
 assert.equal(changes().find(x=>x.id===south.id)!.stamp,stable);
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
 const f=fixture(t,false,false),{api,op,begin,policy}=f;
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
 const recorded=status()[0].recorded;
 assert.ok(Date.parse(recorded)>=Date.parse(r.recordedAt));
 assert.deepEqual(status(),[{effective:r.factAt,known:r.recordedAt,recorded,state:'partial',coverage:'北京一店',finding:'已到账',source:src}]);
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

test('F3 本案新选择、本人限定、年度约定直接取本人原话，错引、只问、取消和撤权不留',async t=>{
 const {api,host,w,op,policy}=fixture(t);
 const a=api.createCase({...op(),name:'区域推广'});
 policy.save(1,{type:'grant',grant:{business:true,memory:true,knowledge:true,future:true,mode:'workspace'},operation:key(),range:'',modelRevision:1},digest('isolated'),'case:'+a.id);
 const run=async(input:string,kind:string,quote=input,state:'done'|'cancelled'='done')=>{
  const c=key(),th=api.assistant.create(c,{kind:'case',object:a.id,version:a.revision});
  const thread=api.assistant.edit(c,th.revision,{input,scope:th.scope});
  const ctx=await collectSources(host,w,thread),id=key();
  api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
  const tool=turnTools(host,w,thread,id,ctx).find(x=>x.name==='aurora_case_insight');
  if(!tool)return false;
  await tool.run({kind,key:'@owner',quote,condition:'',target:''});
  api.assistant.finish(c,id,state,'',ctx.associations,ctx.learning);
  return true;
 };
 assert.ok(await run('我还是选择同步推广。','choice'));
 assert.ok(await run('共用额度只适用于加盟店。','observation'));
 assert.ok(await run('请记住，今年续约看净收入。','agreement'));
 for(const text of ['请记住，今年只到试点结束前按销量。','请记住，今年客户说“续约看收入”。',
   '请记住，今年仅在试点内按销量。','请记住，今年仅在首批测试期间按销量。','请记住，今年上半年续约看毛利。']){
  await assert.rejects(run(text,'agreement'));
 }
 assert.equal(await run('只问一下，是否选择 A？','choice'),false);
 for(const q of ['我选择乙，仅供本次使用。','我选择丙，禁止存储。'])assert.equal(await run(q,'choice'),false);
 await assert.rejects(run('知道了。','choice'));
 await assert.rejects(run('如果有机会选 B。','choice'));
 await assert.rejects(run('我选择丙。','choice','我选择丁。'));
 await run('我选择乙。','choice',undefined,'cancelled');
 const saved=policy.ownerMemories();
 assert.equal(saved.length,3);
 const notes=saved.map(x=>JSON.parse(policy.insight(x.key,[])!.text));
 assert.ok(notes.some(x=>x.caseOnly===a.id&&x.quote==='我还是选择同步推广。'));
 assert.ok(notes.some(x=>x.quote==='今年续约看净收入。'));
 for(const x of saved)if(!x.name.includes('约定'))assert.equal(policy.insight(x.key,['case:'+a.id]),undefined);
 await assert.rejects(run('我建议采用短租。请调整建议。','choice'));
 for(const input of ['改成短租，我愿意承担成本。请调整建议。','改为周末试营，请调整建议','我决定同步推广，请调整建议。']){
  assert.ok(await run(input,'choice'));
  assert.equal(JSON.parse(policy.insights('区域推广','',[])[0]!.text).quote,input);
 }
 await run('我决定推迟。','choice');
 await run('我还是选择同步推广。','choice');
 assert.equal(JSON.parse(policy.insights('区域推广','',[])[0]!.text).quote,'我还是选择同步推广。');
 policy.save(2,{type:'revoke'},'');
 for(const x of saved)assert.equal(policy.insight(x.key,[]),undefined);
});

test('F2 跨案勾除的历史记录在原案不通过目录、首发或工具绕过',async t=>{
 const {api,w,source,host,policy}=fixture(t);
 const [,id,ref]=source.split(':'),c=api.get('case',w,id!);
 policy.save(1,{type:'grant',operation:key(),grant:{mode:'workspace',business:true,knowledge:true,future:true,memory:true,excluded:[source]},range:'',modelRevision:1},digest('isolated'),'case:'+c.id);
 const th=api.assistant.create(key(),{object:c.id,kind:'case',version:c.revision});
 const ctx=await collectSources(host,w,th);
 assert.ok(!ctx.eligible.some(s=>s.key.includes(ref!)));
 assert.doesNotMatch(JSON.stringify(ctx.background),/分批引入经销商/);
});

test('S1 Agent 指出同源，撤回后转述不经原案、检索或记忆旁路回来，独立同额交易可用',async t=>{
 const {api,w,host,policy,op,reopen}=fixture(t);
 const create=(name:string,content:string)=>{
  const item=api.createCase({...op(),name});
  const r=api.caseRecords.write({...op(),caseId:item.id,expectedRevision:item.revision,action:'create',kind:'feedback',content,detail:'凭证原件',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
  return {id:item.id,r,key:'memory:'+item.id+':'+r.id+':1',version:api.get('case',w,item.id).revision};
 };
 const raw=create('西区结算','合同甲结算合计七万元，其中分销商负担三万元，剩余由总部承担。');
 const copy=create('西区结算月报','月报复述合同甲，分销方三万，总计七万。');
 const quoted=create('西区摘录','下附结算原件：'+raw.r.content);
 const other=create('西区独立结算','合同乙结算合计七万元，另有独立分摊协议。');
 policy.save(1,{type:'grant',grant:{business:true,memory:true,knowledge:true,future:true,mode:'workspace'},operation:key(),range:'',modelRevision:1},digest('isolated'),'case:'+copy.id);
 const start=async()=>{
  const c=key(),th=api.assistant.create(c,{kind:'case',object:copy.id,version:copy.version});
  const thread=api.assistant.edit(c,th.revision,{input:'核对本月结算',scope:th.scope}),ctx=await collectSources(host,w,thread),id=key();
  api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
  const tools=turnTools(host,w,thread,id,ctx);
  const read=async(query:string)=>tools[0]!.run({query,offset:'0'});
  const alias=()=>tools.find(x=>x.name==='aurora_case_insight')!.run({key:'record:'+copy.r.id+':1',kind:'retelling',quote:copy.r.content,condition:'',target:raw.key});
  return {ctx,read,alias,finish:(s:'done'|'cancelled')=>api.assistant.finish(c,id,s,'',ctx.associations,ctx.learning)};
 };
 for(const state of ['cancelled','done'] as const){
  const turn=await start();
  await turn.read('record:'+copy.r.id+':1');await assert.rejects(turn.alias());
  await turn.read('西区结算');await turn.read(raw.key);await turn.alias();turn.finish(state);
  assert.equal(policy.currentMemory(copy.key,[raw.key]),state==='cancelled');
 }
 const pending=await start();pending.finish('cancelled');
 api.caseRecords.write({...op(),caseId:raw.id,expectedRevision:raw.version,action:'correct',content:'暂待财务确认',detail:'旧金额已撤回',factAt:'2026-12-05T00:00:00Z',recordId:raw.r.id,expectedVersion:1,reason:'金额待核'});
 assert.throws(pending.ctx.verifyAccess);
 const next=reopen(),p=next.assistant.policy;
 for(const k of [copy.key,quoted.key]){
  assert.equal(p.currentMemory(k),false);assert.equal(p.recalled(k,[]),undefined);
  assert.ok(!p.recall('西区','',[]).some(r=>r.key===k));
 }
 assert.ok(p.currentMemory(other.key));
 const ctx=await collectSources({...assistantAccess(next),processor:()=>'isolated'},w,next.assistant.create(key(),{kind:'case',object:copy.id,version:copy.version}));
 assert.ok(!ctx.eligible.some(r=>r.text.includes('分销方三万')));
 assert.equal(next.caseRecords.view(w,copy.id).records[0]?.content,copy.r.content);
});

test('S2 他案临时选择不预置为本案目标，按需回读标为历史，本案重开仍接续',async t=>{
 const {api,w,op,host,policy}=fixture(t);
 const a=api.createCase({...op(),name:'北区开店'}),b=api.createCase({...op(),name:'北区开店复核'});
 policy.save(1,{type:'grant',grant:{business:true,memory:true,knowledge:true,future:true,mode:'workspace'},operation:key(),range:'',modelRevision:1},digest('isolated'),'case:'+a.id);
 async function open(item:typeof a,input:string){
  const c=key(),th=api.assistant.create(c,{kind:'case',object:item.id,version:item.revision});
  const thread=api.assistant.edit(c,th.revision,{input,scope:th.scope}),ctx=await collectSources(host,w,thread),id=key();
  api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
  const tools=turnTools(host,w,thread,id,ctx);
  return {ctx,thread,tools,tool:(name:string)=>tools.find(x=>x.name===name)!,finish:()=>api.assistant.finish(c,id,'done','',ctx.associations,ctx.learning)};
 }
 const first=await open(a,'我选择本次优先缩短工期。');
 await first.tool('aurora_keep_evidence').run({key:'@owner',kind:'choice'});first.finish();
 const again=await open(a,'继续安排。');assert.match(JSON.stringify(again.ctx.background),/缩短工期/);again.finish();
 const other=await open(b,'列出核对事项');
 assert.doesNotMatch(JSON.stringify(other.ctx.background),/缩短工期/);
 const ref=other.ctx.eligible.find(x=>x.key.startsWith('memory:insight:'))!;
 const receipt=JSON.parse(await other.tool('aurora_search_sources').run({query:ref.key,offset:'0'}));
 assert.match(receipt.use,/他案/);assert.match(receipt.text,/缩短工期/);other.finish();
});

test('S3 短工具声明只列本轮完整原件或有效本人表达，不能重存记忆或自选假设',async t=>{
 const {api,w,op,host,policy}=fixture(t);
 const a=api.createCase({...op(),name:'续约审核'});
 const r=api.caseRecords.write({...op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content:'每季核对分摊余额。',detail:'合同附件',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const source='record:'+r.id+':1';
 policy.save(1,{type:'grant',grant:{business:true,memory:true,knowledge:true,future:true,mode:'workspace'},operation:key(),range:'',modelRevision:1},digest('isolated'),'case:'+a.id);
 for(const input of ['请核实本案','我选择延期。','如果决定延期怎么办？']){
  const c=key(),th=api.assistant.create(c,{kind:'case',object:a.id,version:api.get('case',w,a.id).revision});
  const thread=api.assistant.edit(c,th.revision,{input,scope:th.scope}),ctx=await collectSources(host,w,thread),id=key();
  api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
  const tools=turnTools(host,w,thread,id,ctx),tool=tools.find(x=>x.name==='aurora_keep_evidence')!;
  assert.deepEqual(tool.allowed?.key,input.startsWith('我')?[source,'@owner']:[source]);
  await assert.rejects(tool.run({key:'memory:insight:'+key()+':1',kind:'method'}));
  await assert.rejects(tool.run({key:source,kind:'observation'}));
  await tools[0]!.run({query:source,offset:'0'});
  await tool.run({key:source,kind:'method'});
  api.assistant.finish(c,id,'done','',ctx.associations,ctx.learning);
 }
 assert.equal(policy.ownerMemories().length,1);
});

function grant(f:ReturnType<typeof fixture>) {
 f.policy.save(1,{type:'grant',grant:{business:true,memory:true,knowledge:true,future:true,mode:'workspace'},operation:key(),range:'',modelRevision:1},digest('isolated'),'task:'+f.task.id);
}
async function open(f:ReturnType<typeof fixture>,a:{id:string},input:string){
 const {api,w,host}=f,c=key(),th=api.assistant.create(c,{kind:'case',object:a.id,version:api.get('case',w,a.id).revision});
 const thread=api.assistant.edit(c,th.revision,{input,scope:th.scope}),ctx=await collectSources(host,w,thread),id=key();
 api.assistant.begin(c,thread.revision,id,api.modelSettings.read()!,ctx.digest);
 const tools=turnTools(host,w,thread,id,ctx);
 return {ctx,thread,tools,tool:(name:string)=>tools.find(x=>x.name===name)!,finish:()=>api.assistant.finish(c,id,'done','',ctx.associations,ctx.learning)};
}
for(const q of ['我选择延期，禁止保存。','我选择延期，请勿保存。','我选择延期，严禁留存。']){
 test('S1/S3 private '+q,async t=>{
  const f=fixture(t); grant(f);
  const a=f.api.createCase({...f.op(),name:'独立测试'});
  const turn=await open(f,a,q),keep=turn.tool('aurora_keep_evidence');
  if(keep?.allowed?.key?.includes('@owner'))await keep.run({key:'@owner',kind:'choice'});
  turn.finish();
  assert.equal(f.policy.ownerMemories().length,0);
 });
}
async function sameSource(t:TestContext){
 const f=fixture(t);grant(f);
 const {api,w,op,policy}=f,parent=await remember(f);
 function add(content:string){
  const a=api.createCase({...op(),name:'招商回访'});
  const r=api.caseRecords.write({...op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content,detail:'直营店 首月 上季 退货量',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
  return {id:a.id,r,key:'memory:'+a.id+':'+r.id+':1',drop:()=>api.caseRecords.write({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision,action:'inactivate',recordId:r.id,expectedVersion:1,reason:'撤回'})};
 }
 const raw=add('东店下降'),copy=add('复述本次回访：东店退货减少');
 const turn=await open(f,copy,'核实招商回访');
 for(const query of ['record:'+copy.r.id+':1','招商',raw.key])await turn.tool('aurora_search_sources').run({query,offset:'0'});
 await turn.tool('aurora_case_insight').run({key:'record:'+copy.r.id+':1',kind:'retelling',quote:copy.r.content,condition:'',target:raw.key});
 turn.finish();
 assert.equal(policy.currentMemory(copy.key,[raw.key]),false);
 const alias=policy.insights('招商','',[]).find(x=>JSON.parse(x.text).retells===raw.key);
 assert.ok(alias);
 return {f,parent,raw,copy,alias};
}
test('S1/S3 known retelling is only one independent observation',async t=>{
 const {f,parent,raw,copy}=await sameSource(t);
 for(const x of [raw,copy]){
  const next=await f.begin('复核试验表现');
  for(const query of ['招商',parent.key,x.key])await next.tool('aurora_search_sources').run({query,offset:'0'});
  await next.tool('aurora_case_insight').run({key:x.key,quote:x.r.content,kind:'support',condition:JSON.stringify({population:'直营店',measure:'退货量',window:'首月',baseline:'上季'}),target:parent.key});
  next.finish('done');
 }
 const p=JSON.parse(f.policy.insight(parent.key,[])!.text).progress;
 assert.equal(p[0].supports,1);
});
test('S1/S3 deleting learning does not release stale amount',async t=>{
 const {f,raw,copy,alias}=await sameSource(t);
 raw.drop();
 assert.equal(f.policy.currentMemory(copy.key),false);
 f.api.memory.control(f.w,key(),{id:alias.key.split(':')[2]!,expected:1,action:'delete'});
 assert.equal(f.policy.currentMemory(copy.key),false);
});
test('S1/S3 direct record before native continuation',async t=>{
 const f=fixture(t); grant(f);
 const [,id,r]=f.source.split(':');
 const turn=await open(f,{id:id!},'核实招商');
 assert.ok(turn.ctx.background.some(x=>x.key==='record:'+r+':1'));
 turn.ctx.verifyAccess(); f.withdraw();
 assert.throws(turn.ctx.verifyAccess);
});

test('T2 当前说明书是原工作依据，编辑后上一轮立即失效',async t=>{
 const f=fixture(t);
 const turn=await f.begin('继续调整');
 const brief=turn.ctx.background.find(x=>x.key.startsWith('brief:'));
 assert.equal(brief?.text,'原要求');
 turn.ctx.verifyAccess();
 f.api.tasks.update({...f.op(),id:f.task.id,expectedRevision:f.task.revision,name:'名称已变'});
 assert.throws(turn.ctx.verifyAccess);
});

test('T3 匹配方法不被重复观察挤走，探索的短引用只在当前轮解析，撤回后拒绝',async t=>{
 const f=fixture(t);grant(f);
 const method=await remember(f,'method');
 for(let i=0;i<9;i++){
  const a=f.api.createCase({...f.op(),name:'招商动态 '+i});
  f.api.caseRecords.write({...f.op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content:'现场新记录 '+i,detail:'访谈',factAt:'2026-12-02T00:00:00Z'});
 }
 const turn=await f.begin('继续比较');
 const read=async(q:string)=>JSON.parse(await turn.tool('aurora_search_sources').run({query:q,offset:'0'}));
 const page=await read('@experience');
 const match=page.items.find((r:{key:string})=>r.key===method.key);
 assert.ok(match?.ref);
 assert.equal((await read(match.ref)).key,method.key);
 assert.equal((await read('@ref-missing')).total,0);
 f.withdraw();await assert.rejects(read(match.ref));
 turn.finish('cancelled');
 const next=await f.begin('继续比较');
 assert.equal(JSON.parse(await next.tool('aurora_search_sources').run({query:match.ref,offset:'0'})).total,0);
 next.finish('cancelled');
});

test('T4 已拒参数能就地纠正，结果未知不冒充拒绝或自动重试',async()=>{
 const {managementTool}=await import('../../src/server/pi/sdk.ts');
 const {RootCommandError}=await import('../../src/server/root-commands.ts');
 let calls=0;
 const tool=managementTool({name:'aurora_prepare_draft',description:'候选',fields:{text:'正文'},
  async run({text}){calls++;if(!text)throw new RootCommandError('INVALID_INPUT');throw new RootCommandError('STORAGE_UNKNOWN');}},
  {requestId:key(),signal:new AbortController().signal,isCurrent:()=>true,cancel(){},emit(){}});
 const execute=tool.execute as unknown as (id:string,data:{text:string})=>Promise<unknown>;
 await assert.rejects(execute('one',{text:''}),/参数错误.*未执行/);
 await assert.rejects(execute('two',{text:'备稿'}),/操作未确认.*禁止重发/);
 assert.equal(calls,2);
});

test('T4 无效准确键给出可纠正的无披露反馈，不猜测最相似来源',async t=>{
 const f=fixture(t);grant(f);
 const a=await f.begin();
 const result=JSON.parse(await a.tool('aurora_search_sources').run({query:f.source.slice(0,-2)+'x:1',offset:'0'}));
 assert.equal(result.total,0);assert.match(result.notice,/目录/);assert.doesNotMatch(JSON.stringify(result),/经销商/);
 a.finish('cancelled');
});

test('T4 决定原文与理由由 Core 绑定，重复原句不篡改理由，杜撰不放行',async t=>{
 const f=fixture(t);grant(f);
 const turn=await f.begin();
 await turn.tool('aurora_search_sources').run({query:f.source,offset:'0'});
 const save=(condition:string)=>turn.tool('aurora_case_insight').run({key:f.source,kind:'choice',quote:'分批引入经销商',condition,target:''});
 await assert.rejects(save('已获公司批准'));
 await save('分批引入经销商');
 turn.finish('done');
 assert.equal(JSON.parse(f.policy.insights('招商','',[])[0]!.text).condition,'仅限可退货');
});

test('T2 说明书中的 Case 引用保留原始 Markdown，目录与正文都可读',async t=>{
 const f=fixture(t,true),turn=await f.begin('核对说明书依据');
 const src=turn.ctx.eligible.find(x=>x.key.startsWith('record:'));
 assert.ok(src);
 const read=async(query:string)=>JSON.parse(await turn.tool('aurora_search_sources').run({query,offset:'0'}));
 assert.ok((await read('')).items.some((x:{key:string})=>x.key===src.key));
 assert.match((await read(src.key)).text,/分批引入经销商/);
 turn.finish('done');
});

test('T2 说明书原引用撤回后立即停止续调，新轮也不返回旧记录',async t=>{
 const f=fixture(t,true),turn=await f.begin();
 f.withdraw();
 assert.throws(turn.ctx.verifyAccess,/REVISION_CONFLICT/);
 turn.finish('cancelled');
 const next=await f.begin();
 assert.ok(!next.ctx.eligible.some(x=>x.key.startsWith('record:')));
 next.finish('cancelled');
});

test('X24 提炼恢复凭据随请求更新，只绑定当前操作，终态清除',async t=>{
 const {api,c,begin}=fixture(t);
 const {id,finish}=await begin();
 const proof=digest(['source','version']);
 const index=api.assistant;
 index.coverage(c,id,proof);
 assert.equal(index.coverage(c,id),proof);
 assert.equal(index.coverage(c,key()),undefined);
 assert.ok(!JSON.stringify(index.turns(c)).includes(proof));
 index.coverage(c,id,'');
 assert.equal(index.coverage(c,id),'');
 index.coverage(c,id,proof);
 finish('done');
 assert.equal(index.coverage(c,id),undefined);
});

test('U2 正文回执给出实际区间，部分读取不冒充全文',async t=>{
 const f=fixture(t); grant(f);
 const turn=await f.begin();
 const read=async(offset:string)=>JSON.parse(await turn.tool('aurora_search_sources').run({query:f.source,offset}));
 const first=await read('0');
 assert.deepEqual([first.complete,first.endExclusive,first.nextOffset],[true,first.text.length,null]);
 const suffix=await read('2');
 assert.deepEqual([suffix.complete,suffix.endExclusive,suffix.nextOffset],[false,first.total,null]);
 turn.finish('cancelled');
});

test('U2 未完成和结果未知应分开，不要求用户代查原操作',async()=>{
 const {assistantError}=await import('../../src/client/assistant-api.ts');
 assert.match(assistantError('FAILED'),/未完成/);
 for(const code of ['FAILED','STORAGE_UNKNOWN','UNKNOWN'])assert.doesNotMatch(assistantError(code),/请|重读/);
});

test('U3 自主归纳直接绑定完整原件，保留边界，禁留不提供，撤回不再复用',async t=>{
 const f=fixture(t);grant(f);
 const a={id:f.source.split(':')[1]!},src='record:'+f.source.split(':').slice(2).join(':');
 const turn=await open(f,a,'分析这项安排的影响');
 const derive=turn.tool('aurora_derive_method');
 assert.deepEqual(derive?.allowed?.key,[src]);
 const args={key:src,method:'先做小范围验证再扩展',boundary:'可退货且分批引入'};
 await assert.rejects(derive.run(args));
 await turn.tool('aurora_search_sources').run({query:src,offset:'0'});
 await assert.rejects(derive.run({...args,key:'@owner'}));
 await assert.rejects(derive.run({...args,boundary:''}));
 await derive.run(args);turn.finish();
 const learned=JSON.parse(f.policy.insights('招商','',[])[0]!.text);
 assert.equal(learned.quote,'分批引入经销商');
 assert.equal(learned.inference.method,args.method);
 assert.equal(learned.inference.boundary,args.boundary);
 assert.equal(learned.source,f.source);
 const no=await open(f,a,'分析安排，禁止保存。');
 assert.equal(no.tool('aurora_derive_method'),undefined);no.finish();
 f.withdraw();
 assert.equal(f.policy.insights('招商','',[]).length,0);
});

test('U4 经验前缀与多词查询都能看到已命中原件，目录不作为已读',async t=>{
 const f=fixture(t);grant(f);
 const turn=await f.begin();
 assert.ok(f.policy.recall('分批 经销商','',[]).some(x=>x.key===f.source));
 for(const query of ['@experience 分批 经销商','分批 经销商']){
  const page=JSON.parse(await turn.tool('aurora_search_sources').run({query,offset:'0'}));
  assert.ok(page.items.some((x:{key:string})=>x.key===f.source));
 }
 await assert.rejects(turn.tool('aurora_cite_source').run({key:f.source}));
 turn.finish('cancelled');
});

test('U4 本案标题命中仅可查，实际要求关联原件，同文回访保留各自来源且不挤走决定，撤回即失效',async t=>{
 const f=fixture(t);grant(f);
 const {api,op,w,host}=f;
 const a=api.createCase({...op(),name:'东区招商复议'});
 const task=api.createTask({...op(),caseId:a.id,name:'审议安排',initialBrief:{body:'本期安排',references:[],providedBy:''}});
 for(let i=0;i<5;i++){
  const b=api.createCase({...op(),name:'东区招商复议审议安排 '+i});
  api.caseRecords.write({...op(),caseId:b.id,expectedRevision:b.revision,action:'create',kind:'feedback',content:'已收到回复',detail:'登记',factAt:'2026-12-03T00:00:00Z'});
 }
 const thread=api.assistant.create(key(),{kind:'task',part:'writing',object:task.id,version:1});
 const onlyName=await collectSources(host,w,thread);
 assert.ok(onlyName.eligible.some(x=>x.key===f.source));
 assert.ok(!onlyName.background.some(x=>x.key===f.source));
 const ctx=await collectSources(host,w,api.assistant.edit(thread.conversation,thread.revision,{input:'本期要引入经销商，检查安排',scope:thread.scope}));
 const original=ctx.background.find(x=>x.key===f.source);
 assert.ok(original);
 assert.match(ctx.use(original)!,/他案/);
 assert.ok(ctx.eligible.filter(x=>x.text.includes('已收到回复')).length>=2);
 f.withdraw();assert.throws(ctx.verifyAccess,/REVISION_CONFLICT/);
});

test('U4 同案本人表态和原决定分列，不能把表态当作改写正式记录',async t=>{
 const f=fixture(t);grant(f);
 const a={id:f.source.split(':')[1]!};
 const first=await open(f,a,'我选择集中引入。');
 await first.tool('aurora_keep_evidence').run({key:'@owner',kind:'choice'}); first.finish();
 const next=await open(f,a,'完善安排');
 const roles=next.ctx.background.map(x=>next.ctx.use(x));
 assert.ok(roles.some(s=>s?.includes('直接表态')));
 assert.ok(roles.some(s=>s?.includes('记录的决定')));
 next.finish();
});

test('U4 把已有引文重合呈现给 Agent，不合并不同来源或替人认定独立支持',async t=>{
 const f=fixture(t);grant(f);
 await remember(f,'observation');
 const a=f.api.createCase({...f.op(),name:'东区招商复盘'});
 const r=f.api.caseRecords.write({...f.op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content:'前期情况照录：分批引入经销商。',detail:'数据摘录',factAt:'2026-12-02T00:00:00Z'}).records[0]!;
 const next=await open(f,a,'核对本次变化');
 const record=next.ctx.background.find(x=>x.key==='record:'+r.id+':1')!;
 assert.match(next.ctx.use(record)!,/重合/);
 next.finish();
 assert.equal(f.policy.ownerMemories().length,1);
});

function addSource(f:ReturnType<typeof fixture>,name:string,content:string,detail:string,kind:'feedback'|'decision'='feedback'){
 const a=f.api.createCase({...f.op(),name});
 const input={...f.op(),caseId:a.id,expectedRevision:a.revision,action:'create' as const,content,detail,factAt:'2026-12-01T00:00:00Z'};
 const r=f.api.caseRecords.write(kind==='decision'?{...input,kind,person:'本人'}:{...input,kind}).records[0]!;
 return {id:a.id,key:'memory:'+a.id+':'+r.id+':1',raw:'record:'+r.id+':1',r};
}
for(const kind of ['decision','feedback'] as const){
 test('V2 E07 '+kind+' 原件撤回或更正限制真实转录，不连带停用另签同条款的原件',async t=>{
  const f=fixture(t);grant(f);
  const clause='每季分担上限为五万元，参与门店共用额度，超出部分由门店自行承担。';
  const old=addSource(f,'东区财务口径',clause,'旧预算',kind);
  const independent=addSource(f,'南区新协议','签订的协议约定：'+clause,'独立签订，不引用原预算',kind);
  const other=addSource(f,'北区协议',clause,'单独签署',kind);
  const copied=addSource(f,'周报','转录东区财务口径：'+clause,'引自原预算');
  const state=()=>[old,independent,other,copied].map(r=>f.policy.currentMemory(r.key));
  assert.deepEqual(state(),[true,true,true,true]);
  assert.ok(f.policy.currentMemory(copied.key,[other.key]));
  assert.ok(!f.policy.currentMemory(copied.key,[old.key]));
  const change={...f.op(),caseId:old.id,expectedRevision:f.api.get('case',f.w,old.id).revision,
   recordId:old.r.id,expectedVersion:1,reason:'旧预算停用'};
  f.api.caseRecords.write(kind==='decision'?{...change,action:'withdraw'}:
   {...change,action:'correct',content:'暂待财务确认',detail:'新口径',factAt:'2026-12-06T00:00:00Z'});
  assert.deepEqual(state(),[false,true,true,false]);
  assert.equal(f.policy.recalled(copied.key,[]),undefined);
  const next=await open(f,independent,'检查这份协议');
  assert.ok(next.ctx.eligible.some(x=>x.key===independent.raw));
  const result=JSON.parse(await next.tool('aurora_search_sources').run({query:independent.raw,offset:'0'}));
  assert.ok(result.text.includes(clause));
  next.finish();
 });
}
test('V2 B02a 两端原件均已读不证明同源，不能把不同人群的观察变成撤回依赖',async t=>{
 const f=fixture(t);grant(f);
 const shop=addSource(f,'活动月报','门店活动期间销售增加，后续数据暂缺。','门店记录');
 const company=addSource(f,'活动月报','公司整体销售增加8%，未拆到门店。','月报');
 const turn=await open(f,company,'核对是否足以说明门店后续消费');
 for(const query of [company.raw,'活动月报',shop.key]){
  const result=JSON.parse(await turn.tool('aurora_search_sources').run({query,offset:'0'}));
  if(query!=='活动月报')assert.ok(result.text);
 }
 await assert.rejects(turn.tool('aurora_case_insight').run({key:company.raw,kind:'retelling',quote:company.r.content,condition:'',target:shop.key}),/INVALID_INPUT/);
 turn.finish();
 assert.ok(f.policy.currentMemory(company.key,[shop.key]));
 assert.ok(!f.policy.insights('活动月报','',[]).some(x=>JSON.parse(x.text).retells===shop.key));
});
test('V2 同文多源、短子串和有歧义的转述均不能自行绑定撤回依赖',t=>{
 const f=fixture(t);grant(f);
 const short=addSource(f,'报价','门店','项目');
 const first=addSource(f,'回访','门店订单增加。','季度统计');
 const other=addSource(f,'回访','门店订单增加。','季度统计');
 const copy=addSource(f,'快照','转录：门店订单增加。','备忘');
 const paraphrase=addSource(f,'回访','复述本次回访：门店销售增长。','季度统计');
 for(const item of [copy,paraphrase]){
  assert.ok(f.policy.currentMemory(item.key,[short.key,first.key,other.key]));
  for(const target of [short,first,other])assert.ok(!f.policy.canRetell(item.key,target.key,[]));
 }
});

test('K1 · 普通提问不进入长期资产，禁留和只问不留，不能伪装为来源事实',async t=>{
 const f=fixture(t); grant(f);
 const a=f.api.createCase({...f.op(),name:'回访试验'});
 for(const q of ['只问回访是否持续？','回访是否持续？请勿保存。','回访是否持续？']){
  const r=await open(f,a,q),learn=r.tool('aurora_case_insight');
  const submit=(quote:string)=>learn.run({key:'@owner',kind:'question',quote,target:'',condition:''});
  if(learn)await assert.rejects(submit('别人的提问'));
  if(learn)await assert.rejects(submit(q));
  r.finish();
 }
 assert.equal(f.policy.insights('回访','',[]).length,0);

});

test('V2 · 新证据可修订旧判断，不改原件，不伪装本人决定，限制任一出处即不展示关联',async t=>{
 const f=fixture(t);grant(f);
 const a=f.api.createCase({...f.op(),name:'东区招商复核'});
 const content='复核原招商方式，已改由统一招募。';
 const record=f.api.caseRecords.write({...f.op(),caseId:a.id,expectedRevision:a.revision,action:'create',kind:'feedback',content,detail:'反馈',factAt:'2026-12-02T00:00:00Z'}).records[0]!;
 const r=await open(f,a,'修订招商判断'),learn=r.tool('aurora_case_insight'),search=r.tool('aurora_search_sources'),raw='record:'+record.id+':1';
 const link=(target:string)=>learn.run({key:raw,kind:'revision',quote:content,target,condition:''});
 await search.run({query:raw,offset:'0'});
 await assert.rejects(link(f.source)); await assert.rejects(link(raw));
 await search.run({query:f.source,offset:'0'});await link(f.source);r.finish();
 const recall=(exclude:string[]=[])=>f.policy.insights('招募','',exclude);
 const data=JSON.parse(recall()[0]!.text);
 assert.equal(data.revises,f.source);assert.equal(data.kind,'observation');assert.equal(data.quote,content);
 assert.equal(data.ownerCorrection,undefined);assert.ok(f.policy.currentMemory(f.source));
 assert.equal(recall([f.source]).length,0);assert.equal(recall(['case:'+a.id]).length,0);
 f.withdraw();assert.equal(recall().length,0);
});

test('V4 直接决定与经验互补，连续回访不挤走独立依据，原话和同源归纳仍可分别查阅',async t=>{
 const f=fixture(t);grant(f);
 const agreement=addSource(f,'招商试错','撤场前核对铺位押金剩余额。','租约','decision');
 const report=addSource(f,'招商试错成本复核','草案只有押金比例。','本周回访');
 const learning=await open(f,report,'分析本周回访');
 await learning.tool('aurora_search_sources').run({query:report.raw,offset:'0'});
 await learning.tool('aurora_derive_method').run({key:report.raw,method:'按账期对照押金进出',boundary:'仅限租赁铺位'});
 await learning.tool('aurora_keep_evidence').run({key:report.raw,kind:'method'});
 learning.finish();
 const learned=f.policy.insights('招商试错','',[]).filter(x=>JSON.parse(x.text).source===report.key);
 assert.equal(learned.length,2);
 for(let i=0;i<4;i++)addSource(f,'招商试错成本复核 '+i,'草案只有押金比例。','本周回访');
 const a=f.api.createCase({...f.op(),name:'招商试错成本复核'});
 const titleOnly=await f.begin();
 assert.ok(!titleOnly.ctx.background.some(x=>x.key===agreement.key||x.key===f.source));
 assert.ok(titleOnly.ctx.eligible.some(x=>x.key===agreement.key));
 titleOnly.finish('done');
 const request='核对本周引入经销商的安排与铺位押金';
 for(const turn of [await f.begin(request),await open(f,a,request)]){
  const selected=turn.ctx.background.filter(x=>x.key.startsWith('memory:'));
  assert.equal(selected.length,3);
  for(const k of [f.source,agreement.key]){
   const item=selected.find(x=>x.key===k);
   assert.ok(item,'首发缺少已授权的独立依据');
   assert.match(turn.ctx.use(item)!,/他案/);
  }
  assert.ok(selected.some(x=>JSON.parse(x.text).inference?.boundary==='仅限租赁铺位'));
  for(const hit of learned){
   const read=await turn.tool('aurora_search_sources').run({query:hit.key,offset:'0'});
   assert.equal(JSON.parse(read).key,hit.key);
  }
  turn.finish('done');
 }
 assert.ok(!f.policy.recall(a.name,'',[agreement.key],undefined,true).some(x=>x.key===agreement.key));
 f.withdraw();
 const next=await open(f,a,'继续核对');
 assert.ok(!next.ctx.eligible.some(x=>x.key===f.source));
 assert.ok(next.ctx.background.some(x=>x.key===agreement.key));next.finish();
});

test('V4 同文的两份独立观察仍可分别取用，不据相同内容判作转述',async t=>{
 const f=fixture(t);grant(f);
 const keys:string[]=[];
 for(const name of ['西区产能','北区产能']){
  const source=addSource(f,name,'每周抽检两次。','值班报告');
  const turn=await open(f,source,'比较产能');
  await turn.tool('aurora_search_sources').run({query:source.raw,offset:'0'});
  await turn.tool('aurora_keep_evidence').run({key:source.raw,kind:'observation'});turn.finish();
  keys.push(source.key);
 }
 const next=await open(f,f.api.createCase({...f.op(),name:'产能复核'}),'比较抽检情况');
 const notes=next.ctx.background.filter(x=>x.key.startsWith('memory:insight:')).map(x=>JSON.parse(x.text));
 assert.deepEqual(new Set(notes.map(x=>x.source)),new Set(keys));
 assert.ok(notes.every(x=>!x.retells));next.finish();
});

test('V4 已核转引和未证实的文本重合只标明各自依据，不代写入或封锁独立资料',async t=>{
 const f=fixture(t);grant(f);
 await remember(f,'observation');
 for(const copy of [true,false]){
  const a=addSource(f,'东区招商交流',copy?'摘自东区招商：分批引入经销商。':'西区亦分批引入经销商。','观察');
  const turn=await open(f,a,'比较两次做法');
  const record=turn.ctx.background.find(x=>x.key===a.raw)!;
  assert.match(turn.ctx.use(record)!,/重合/);
  assert.equal(turn.ctx.use(record)!.includes('已核同源'),copy);
  turn.finish();
 }
 assert.equal(f.policy.ownerMemories().length,1);
});
test('V6 本人年度约定在未归案工作中通过最终工具生效，来源与原话不可代填',async t=>{
 const f=fixture(t);authorizeLearning(f);
 const quote='今年试营以月均覆盖为主';
 const turn=await f.begin('请记住，'+quote),thread=f.api.assistant.read(f.c);
 const tools=assistantCapabilities([turn.tool('aurora_case_insight')],turn.ctx,thread,true);
 const learn=tools.find(x=>x.allowed?.kind?.includes('agreement'));
 assert.ok(learn);
 const command={key:'@owner',kind:'agreement',quote:'',target:'',condition:''};
 await assert.rejects(learn.run({...command,quote:'今年试营'}));
 await learn.run(command);turn.finish('done');
 assert.equal(JSON.parse(f.reopen().assistant.policy.insights('试营','',[])[0]!.text).quote,quote);
});
test('V6 同文的异名引文与真实转录按当时的出处区别，改名不恢复已撤回转录',t=>{
 const f=fixture(t);grant(f);
 const text='报销仅限当月。',a=addSource(f,'原预算',text,'预算','decision');
 const b=addSource(f,'新合同','摘自新合同原件：'+text,'合同');
 addSource(f,'其他地区',text,'外地');
 const copy=addSource(f,'周报','转录原预算：'+text,'预算');
 assert.ok(f.policy.currentMemory(b.key,[a.key]));
 assert.ok(!f.policy.currentMemory(copy.key,[a.key]));
 f.api.update('case',{...f.op(),id:a.id,expectedRevision:f.api.get('case',f.w,a.id).revision,name:'历史预算'});
 assert.ok(!f.policy.currentMemory(copy.key,[a.key]));
 const renamed=addSource(f,'新周报','转录历史预算：'+text,'预算');
 assert.ok(!f.policy.currentMemory(renamed.key,[a.key]));
 const store=addSource(f,'活动月报','东店销售增长','同月');
 const company=addSource(f,'活动月报','转述总部合计：销售增长8%','同月');
 assert.ok(!f.policy.canRetell(company.key,store.key,[]));
});
test('V6 修订可只取新证据中的连续原句，拒绝虚构原句，保留原版联系',async t=>{
 const f=fixture(t);grant(f);
 const quote='招商按区域统一招募。',a=addSource(f,'招商调整',quote+'开始日期未定。','招商');
 const r=await open(f,a,'更新招商判断'),read=r.tool('aurora_search_sources');
 for(const query of [a.raw,f.source])await read.run({query,offset:'0'});
 const link=(q:string)=>r.tool('aurora_case_insight').run({key:a.raw,kind:'revision',quote:q,target:f.source,condition:''});
 await assert.rejects(link('所有渠道统一招募。'));
 await link(quote);r.finish();
 const data=JSON.parse(f.policy.insights('招募','',[])[0]!.text);
 assert.equal(data.revises,f.source);assert.equal(data.quote,quote);
});

test('W2 完整原件只需做法和边界，另有反例可独立表达，问题不夹带他人条件',async t=>{
 const f=fixture(t);grant(f);
 const a=addSource(f,'回访变化','样本有流失，按原分组复查。','回访明细');
 const r=await open(f,a,'回访是否存在偏差？');
 const visible=assistantCapabilities(r.tools,r.ctx,r.thread,true);
 const one=visible.find(x=>x.name==='aurora_derive_method')!;
 assert.deepEqual(Object.keys(one.fields).sort(),['boundary','key','method']);
 assert.deepEqual(one.allowed?.key,[a.raw]);
 const args={key:a.raw,method:'核对样本流失对分组的影响',boundary:'跟踪抽样'};
 await assert.rejects(one.run(args));
 await r.tool('aurora_search_sources').run({query:a.raw,offset:'0'});
 await assert.rejects(one.run({...args,key:'@owner'}));
 await one.run(args);
 const many=visible.find(x=>x.fields.counter)!;
 await many.run({...args,quote:'按原分组复查',bases:'',counter:'全量复测',revisit:'有新增趋势证据'});
 const question=visible.find(x=>x.name==='aurora_case_insight')!;
 const owner={kind:'question',key:'@owner',quote:'',condition:'',target:''};
 await assert.rejects(question.run({...owner,condition:'别人认为回访无效'}));
 await assert.rejects(question.run(owner));
 r.finish();
 const all=f.policy.insights('回访','',[]).map(x=>JSON.parse(x.text));
 assert.ok(all.some(x=>x.inference?.boundary===args.boundary&&x.quote==='样本有流失，按原分组复查。'));
 assert.ok(all.some(x=>x.inference?.counter==='全量复测'&&x.quote==='按原分组复查'));
 assert.ok(!all.some(x=>x.kind==='question'&&x.quote===r.thread.input));
 const deny=await open(f,a,'只问回访的依据。');
 assert.ok(!assistantCapabilities(deny.tools,deny.ctx,deny.thread,true).some(x=>x.fields.method));
 deny.finish();
});

test('W3 不同标题的局部反馈可接回已知问题，普通相似不算回答，撤回不封闭问题',async t=>{
 const f=fixture(t);grant(f);
 const old=addSource(f,'首期体验跟踪','试用参与者后续续订是否下降？','待核事项');
 const first=await open(f,old,'试用参与者后续续订是否下降？');
 await first.tool('aurora_search_sources').run({query:old.raw,offset:'0'});
 await first.tool('aurora_case_insight').run({key:old.raw,kind:'question',quote:first.thread.input,condition:'',target:''});
 first.finish();
 const [q]=f.policy.insights('试用','',[]);
 const status=()=>JSON.parse(f.policy.insight(q!.key,[])!.text).progress;
 const irrelevant=addSource(f,'设备抽查','试用设备存在损伤。','仓库反馈');
 const check=await open(f,irrelevant,'分析设备情况');
 assert.ok(!check.ctx.background.some(x=>x.key===q!.key));check.finish();
 const recent=addSource(f,'东部回访','试用参与者后续续订减少。只核一家。','回执');
 const r=await open(f,recent,'能得出哪些结论？');
 const item=r.ctx.background.find(x=>x.key===q!.key);
 assert.ok(item);assert.match(r.ctx.use(item)!,/问题/);
 assert.deepEqual(status(),[]);
 for(const query of [q!.key,recent.raw])await r.tool('aurora_search_sources').run({query,offset:'0'});
 const finding={key:recent.raw,kind:'finding',quote:'试用参与者后续续订减少。',condition:'只核一家',target:q!.key};
 await assert.rejects(r.tool('aurora_case_insight').run({...finding,condition:'全部'}));
 await r.tool('aurora_case_insight').run(finding);r.finish();
 assert.equal(status()[0].coverage,'只核一家');
 f.api.caseRecords.write({...f.op(),caseId:recent.id,expectedRevision:f.api.get('case',f.w,recent.id).revision,action:'inactivate',recordId:recent.r.id,expectedVersion:1,reason:'统计口径待核'});
 assert.deepEqual(status(),[]);
 const after=await open(f,recent,'核对记录');
 assert.ok(!after.ctx.background.some(x=>x.key===q!.key));after.finish();
});

test('W3 同案原件不挤掉该原件的归纳，区分可复用边界和个案',async t=>{
 const f=fixture(t);grant(f);
 const a=addSource(f,'样本偏差复核','抽样时有人退出。','跟踪记录');
 const start=await open(f,a,'分析抽样风险。');
 await start.tool('aurora_search_sources').run({query:a.raw,offset:'0'});
 await start.tool('aurora_derive_method').run({key:a.raw,method:'复查流失分布',boundary:'跟踪样本'});start.finish();
 const again=await open(f,a,'准备下期核对要点');
 assert.ok(again.ctx.background.some(x=>x.key===a.raw));
 const item=again.ctx.background.find(x=>x.key.startsWith('memory:insight:'));
 assert.ok(item);assert.equal(JSON.parse(item.text).inference.boundary,'跟踪样本');
 assert.match(again.ctx.use(item)!,/归纳/);again.finish();
});

test('W4 关联决定、当前说明书和口述反馈各有自己的效力，停用后不接回决定',async t=>{
 const f=fixture(t,true);grant(f);
 const current=await f.begin();
 const same=current.ctx.background.find(x=>x.key===f.source)!;
 const brief=current.ctx.background.find(x=>x.key.startsWith('brief:'))!;
 assert.match(current.ctx.use(same)!,/本案.*有效版本/);
 assert.match(current.ctx.use(brief)!,/本次.*依据/);
 current.finish('done');
 const a=addSource(f,'后续安排','草稿改了三次，本人选择第一种，服务未开通。','跟进摘录');
 const r=await open(f,a,'核对进展');
 const original=r.ctx.background.find(x=>x.key===a.raw)!;
 assert.match(r.ctx.use(original)!,/反馈/);
 assert.doesNotMatch(r.ctx.use(original)!,/确认生效|本案记录的决定/);
 r.finish();
 f.withdraw();
 assert.throws(current.ctx.verifyAccess,/REVISION_CONFLICT/);
});

test('W6 已完整读取的说明书决定引用归到准确版本，未知来源不代填，同号恢复只有一次',async t=>{
 const f=fixture(t,true);grant(f);
 const {id,ctx,tool}=await f.begin();
 const ref='record:'+f.source.split(':').slice(2).join(':');
 const tools=assistantCapabilities(turnTools(f.host,f.w,f.api.assistant.read(f.c),id,ctx),ctx,f.api.assistant.read(f.c),true);
 const method=tools.find(x=>x.name==='aurora_derive_method')!;
 const args={key:ref,quote:'',method:'检查引入节奏',boundary:'限可退货',bases:'',counter:'',revisit:''};
 const result=JSON.parse(await tool('aurora_search_sources').run({query:ref,offset:'0'}));
 assert.ok(result.text.includes('分批引入经销商'));assert.equal(result.total,result.text.length);
 await assert.rejects(method.run({...args,key:'record:'+key()+':1'}),/INVALID_INPUT/);
 await method.run(args);
 const fresh=await collectSources(f.host,f.w,f.api.assistant.read(f.c));
 const recovered=f.api.assistant.recover(f.c,id,fresh.learning,new Map(fresh.eligible.map(x=>[x.key,x.text])),
  [JSON.stringify({method:args.method,boundary:args.boundary})]);
 assert.equal(recovered?.items.size,1);
 f.api.assistant.finish(f.c,id,'done','',ctx.associations,recovered);
 const notes=f.policy.insights('招商','',[]);
 assert.equal(notes.length,1);
 const stored=JSON.parse(notes[0]!.text);
 assert.equal(stored.source,f.source);assert.equal(stored.quote,'分批引入经销商');
 f.withdraw();assert.equal(f.policy.insights('招商','',[]).length,0);
});
test('W6 任务不能经准确引用别名读回排除的 Case 或记录',async t=>{
 const f=fixture(t,true);
 const ref='record:'+f.source.split(':').slice(2).join(':');
 const id=f.source.split(':')[1]!;
 for(const excluded of ['case:'+id,'focus:'+id,f.source,ref]){
  const ctx=await collectSources(f.host,f.w,{...f.thread,scope:{...f.thread.scope,exclude:[excluded]}});
  assert.ok(!ctx.eligible.some(x=>x.key===f.source||x.key===ref),excluded);
 }
 f.policy.save(1,{type:'grant',grant:{business:true,memory:true,knowledge:true,future:true,mode:'workspace',
  excluded:['case:'+id]},operation:key(),range:'',modelRevision:1},digest('isolated'),'task:'+f.task.id);
 const current=await f.begin();
 assert.ok(!current.ctx.eligible.some(x=>x.key===f.source||x.key===ref));
 const blocked=JSON.parse(await current.tool('aurora_search_sources').run({query:ref,offset:'0'}));
 assert.equal(blocked.total,0);assert.equal(blocked.text,undefined);
 current.finish('cancelled');
});
for(const alias of ['material','record','memory'] as const)test('W6 选材、引用、记忆同版排除贯穿首发与按需取材 '+alias,async t=>{
 const f=fixture(t),{api,host,w,source,policy}=f;
 const [,caseId,recordId]=source.split(':') as [string,string,string];
 const task=await api.createTaskWithMaterials({...f.op(),name:'招商计划',caseId,initialBrief:{body:'准备选址',references:[],providedBy:'',
  materials:[{reference:{kind:'case_record',workspaceId:w,caseId,recordId,version:1},range:{kind:'full'}}]}});
 const ref=api.briefs.view(w,task.id).current!.materials![0]!;
 const material=materialSourceKey(ref);
 const raw='record:'+recordId+':1';
 const another=addSource(f,'招商计划','独立的供货条件','合同','decision');
 const thread=api.assistant.create(key(),{kind:'task',part:'writing',object:task.id,version:1});
 const blocked={material,record:raw,memory:source}[alias];
 const grant={mode:'workspace' as const,business:true,memory:true,knowledge:true,future:true};
 policy.save(1,{type:'grant',grant:{...grant,excluded:[blocked]},operation:key(),range:'',modelRevision:1},digest('isolated'),'task:'+task.id);
 const ctx=await collectSources(host,w,thread);
 await ctx.expand('招商',0);
 assert.ok(![...ctx.eligible,...ctx.background].some(s=>s.key===source||s.key===material||s.text.includes('分批引入经销商')));
 assert.ok(ctx.eligible.some(s=>s.key===another.key));
 const parent=api.assistant.create(key(),{kind:'case',object:caseId,version:api.get('case',w,caseId).revision});
 const second=api.createTask({...f.op(),name:'招商复盘',caseId,initialBrief:{body:'核对招商计划',references:[],providedBy:''}});
 const other=api.assistant.create(key(),{kind:'task',part:'writing',object:second.id,version:1});
 const visible=async()=>[(await collectSources(host,w,parent)).eligible.some(s=>s.key===raw),
  (await collectSources(host,w,other)).eligible.some(s=>s.key===source)];
 assert.deepEqual(await visible(),[false,false]);
 assert.deepEqual(policy.preferences().grant?.excluded,[blocked]);
 policy.save(2,{type:'grant',grant:{...grant,excluded:[blocked]},operation:key(),range:'',modelRevision:1},digest('isolated'),'task:'+second.id);
 assert.deepEqual(await visible(),[false,false]);
 assert.deepEqual(policy.preferences().grant?.excluded,[blocked]);
 policy.save(3,{type:'grant',grant,operation:key(),range:'',modelRevision:1},digest('isolated'),'task:'+task.id);
 assert.deepEqual(await visible(),[true,true]);
 const again=await collectSources(host,w,thread);
 assert.ok(again.eligible.some(s=>s.key===source));assert.ok(again.eligible.some(s=>s.key===material));
 const temp=api.assistant.edit(thread.conversation,thread.revision,{input:'核对计划',scope:{...thread.scope,exclude:[blocked]}});
 const once=await collectSources(host,w,temp);
 await once.expand('招商',0);
 assert.ok(!once.eligible.some(s=>s.key===material||s.key===source));
 const next=api.assistant.create(key(),thread.target);
 assert.ok((await collectSources(host,w,next)).eligible.some(s=>s.key===source));
});

test('N09 无长期许可可继续按原范围核读，但不提供留存工具',async t=>{
 const f=fixture(t,false,false);
 const turn=await f.begin();
 await turn.tool('aurora_search_sources').run({query:f.source,offset:'0'});
 assert.equal(turn.tool('aurora_case_insight'),undefined);
 turn.finish('done');
 assert.equal(f.reopen().assistant.policy.insights('招商','',[]).length,0);
});

test('R7 前置出处的整段转引随原版本失效，不把独立同额或异源引文当作依赖',async t=>{
 const f=fixture(t);grant(f);
 const text='原计划首批发货两百件。实际发送一百件，其余已退回。';
 const old=addSource(f,'北方物资调度',text,'调度单');
 const copy=addSource(f,'周会纪要','以下是北方物资同一份调度单的转述，仅供存档。'+text,'同一调度单转述');
 const independent=addSource(f,'补充订单','约定发送一百件，列入下月计划。','新签');
 const other=addSource(f,'另一份纪要','北方物资调度已另行归档。以下是南方区域调度单的转述，仅供存档。'+text,'同一调度单转述');
 const current=()=>[copy,independent,other].map(x=>f.policy.currentMemory(x.key));
 assert.deepEqual(current(),[true,true,true]);
 assert.ok(!f.policy.currentMemory(copy.key,[old.key]));
 f.api.caseRecords.write({...f.op(),caseId:old.id,expectedRevision:f.api.get('case',f.w,old.id).revision,
  recordId:old.r.id,expectedVersion:1,reason:'数量更正',action:'correct',content:'原数量撤回',detail:'修订',factAt:'2026-12-03T00:00:00Z'});
 assert.deepEqual(current(),[false,true,true]);
 assert.equal(f.policy.recalled(copy.key,[]),undefined);
 const next=await open(f,independent,'核对本次发货');
 assert.ok(!next.ctx.eligible.some(x=>x.key===copy.key));
 assert.ok(next.ctx.eligible.some(x=>x.key===independent.raw));
 next.finish();
});

test('R7 否定原出处并指明另一来源的引文不绑定',t=>{
 const f=fixture(t);grant(f);
 const text='本周发货数量为两百件，其余等下周。';
 const old=addSource(f,'北方物资调度',text,'调度单');
 const separate=addSource(f,'独立纪要','以下不是北方物资同一份调度单的转述，原文引自南方独立协议：'+text,'调度单另述');
 assert.equal(f.policy.currentMemory(separate.key,[old.key]),true);
});

test('R15 并发提炼可增加说明书候选，不能使首问过期，已用方法仍须核对原件',async t=>{
 const f=fixture(t);grant(f);
 const a=addSource(f,'渠道回访','渠道分摊须计退货费用。','渠道明细','decision');
 const learning=await open(f,a,'分析成本。');
 await learning.tool('aurora_search_sources').run({query:a.raw,offset:'0'});
 await learning.tool('aurora_derive_method').run({key:a.raw,method:'估算逆向物流费用',boundary:'招商试错'});
 const {api,c,host,w,task}=f;
 const thread=api.assistant.edit(c,f.thread.revision,{input:'评估渠道分摊',scope:f.thread.scope});
 const collect=()=>collectSources(host,w,thread);
 const preview=await collect();
 learning.finish();
 const send=await collect();
 const hit=send.background.find(x=>x.key.startsWith('memory:insight:'));
 assert.ok(hit&&!preview.eligible.some(x=>x.key===hit.key));
 assert.equal(send.digest,preview.digest);
 send.verifyAccess();
 assert.ok(!send.eligible.some(x=>x.key===a.key));
 const actorId='local:701',sessions=createManagementSessions(f.dir,w,actorId,()=>{throw Error('unexpected model')});
 const prompts:string[]=[],bind=sessions.bind;
 sessions.bind=(...args)=>{
  if(args[2]?.tools)prompts.push(args[2].systemPrompt);
  return bind(...args);
 };
 const rows:{operationId:string;question:string;answer:string}[]=[];
 sessions.history=async(_,outcomes)=>{for(const row of rows)outcomes?.set(row.operationId,'stop');return rows;};
 sessions.port={...sessions.port,start:async(_,operationId,question)=>{
  rows.push({operationId,question,answer:'须计退货费用'});return {text:'须计退货费用'};
 }};
 const handler=assistantHandler(host,w,actorId,sessions),server=createServer(handler);
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{handler.disconnect();server.close();});
 const address=server.address();assert.ok(address&&typeof address!=='string');
 const origin='http://127.0.0.1:'+address.port;
 async function request(action:string,data:object={}){
  const response=await fetch(origin+'/api/assistant/'+action,{method:'POST',headers:{origin,'content-type':'application/json','x-aurora-request':'1'},
   body:JSON.stringify({conversation:c,workspaceId:w,actorId,...data})});
  assert.equal(response.status,200);return response.json();
 }
 const first={revision:thread.revision,operationId:key(),modelRevision:1,range:preview.digest};
 const answer=await request('send',first);
 assert.match(prompts[0]!,/渠道明细/);
 await request('send',first);
 assert.equal(rows.length,1);
 const follow=api.assistant.edit(c,answer.thread.revision,{input:'继续',scope:thread.scope});
 const next=await collectSources(host,w,follow);
 assert.ok(!next.background.some(x=>x.key===hit.key));
 await request('send',{revision:follow.revision,operationId:key(),modelRevision:1,range:next.digest});
 api.caseRecords.write({...f.op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision,
  action:'withdraw',recordId:a.r.id,expectedVersion:1,reason:'撤回'});
 assert.throws(send.verifyAccess,/REVISION_CONFLICT/);
 const fresh=await collectSources(host,w,follow);
 assert.ok(!fresh.eligible.some(x=>x.key===hit.key));
 assert.ok(fresh.digest!==send.digest||fresh.staleHistory);
 assert.equal(rows.length,2);
 const result=await request('view');
 assert.deepEqual(result.turns.map((turn:{error:string})=>turn.error),['SOURCE_CHANGED','SOURCE_CHANGED']);
 assert.ok(!JSON.stringify(result.exchanges).includes('退货费用'));
 assert.equal(api.briefs.view(w,task.id).draft,null);
});

test('KM2 · 原案能查撤回后的引用版，普通任务不扩权，旧范围立即失效',async t=>{
 const {api,host,w,task,source,withdraw,policy}=fixture(t,true,false);
 const [,id]=source.split(':');
 withdraw();
 const c=key(),topic=api.assistant.create(c,{kind:'case',object:id!,version:api.get('case',w,id!).revision});
 const thread=api.assistant.edit(c,topic.revision,{scope:topic.scope,input:'还有哪里受影响？'});
 const ctx=await collectSources(host,w,thread),op=key();
 api.assistant.begin(c,thread.revision,op,api.modelSettings.read()!,ctx.digest);
 const search=turnTools(host,w,thread,op,ctx).find(x=>x.name==='aurora_search_sources')!;
 const result=JSON.parse(await search.run({query:'影响',offset:'0'}));
 const trace=result.items.find((x:{title:string})=>x.title.includes('依据变化与影响'));
 assert.ok(trace,'原 Case 需要可查询的变化明细');
 const reply=JSON.parse(await search.run({query:trace.key,offset:'0'}));
 assert.match(reply.text,/仅引用/);
 assert.ok(reply.text.includes(task.name)&&!reply.text.includes(source)&&!reply.text.includes('分批引入'));
 assert.ok(ctx.background.some(x=>x.key===trace.key));
 const ordinary=await collectSources(host,w,api.assistant.create(key(),{kind:'task',object:task.id,version:task.revision}));
 assert.ok(!ordinary.eligible.some(x=>x.key===trace.key));
 policy.save(policy.read().revision,{type:'limit',key:'task:'+task.id,limit:{mode:'local',outbound:false}},'');
 await assert.rejects(search.run({query:trace.key,offset:'1'}));
 const restricted=await collectSources(host,w,thread);
 assert.ok(!restricted.eligible.some(x=>x.key===trace.key));
});

test('KM2 · 陌生案按当前委托发现获准原件，无需长期写权，续问不改变既有授权范围',async t=>{
 const {api,host,w,op,policy,source,withdraw}=fixture(t,false,false);
 const b=api.createCase({...op(),name:'第二季'});
 const c=key(),topic=api.assistant.create(c,{kind:'case',object:b.id,version:b.revision});
 const first=api.assistant.edit(c,topic.revision,{scope:topic.scope,input:'新渠道经销商能否退货，签约前该注意什么？'});
 const ctx=await collectSources(host,w,first);
 assert.ok(ctx.background.some(x=>x.key===source));
 assert.ok(!turnTools(host,w,first,key(),ctx).some(x=>x.name==='aurora_case_insight'));
 const other=api.assistant.edit(c,first.revision,{scope:first.scope,input:'门店盘点放在早晨还是晚上？'});
 const next=await collectSources(host,w,other);
 assert.equal(ctx.digest,next.digest);
 assert.ok(!next.background.some(x=>x.key===source));
 withdraw();
 assert.throws(()=>ctx.verifyAccess());
 policy.save(policy.read().revision,{type:'discovery',value:false},digest('isolated'));
 assert.ok(!(await collectSources(host,w,first)).background.some(x=>x.key===source));
});

test('KM2 · 已停用经验允许本人直接删除，不先恢复，也不接受旧版本',async t=>{
 const f=fixture(t),old=await remember(f,'method'),p=f.policy;
 p.save(p.read().revision,{type:'memory',key:old.key,action:'stop',qualification:''},'');
 const stopped=p.ownerMemories(true,true).find(x=>x.stopped)!;
 assert.ok(stopped.detail?.quote);
 assert.ok(!p.insight(stopped.key,[]));
 const remove=(key:string)=>p.save(p.read().revision,{type:'memory',key,action:'delete',qualification:'',relearn:'block'},'');
 assert.throws(()=>remove(old.key));
 remove(stopped.key);
 assert.equal(p.ownerMemories(true).length,0);
 assert.throws(()=>remove(stopped.key));
});

test('KM2 · 原件通过本人方法采用，撤回后可追到准确说明书，任一侧排除都不展示',async t=>{
 const f=fixture(t),method=await remember(f,'method'),id=f.source.split(':')[1]!;
 const c=key(),op=key(),th=f.api.assistant.create(c,{kind:'task',part:'writing',object:f.task.id,version:1});
 const next=f.api.assistant.edit(c,th.revision,{scope:th.scope,input:'核对招商'});
 const ctx=await collectSources(f.host,f.w,next);
 f.api.assistant.begin(c,next.revision,op,f.api.modelSettings.read()!,ctx.digest);
 const tools=turnTools(f.host,f.w,next,op,ctx);
 const tool=(name:string)=>tools.find(x=>x.name===name)!;
 await tool('aurora_search_sources').run({query:method.key,offset:'0'});
 await tool('aurora_cite_source').run({key:method.key});
 await tool('aurora_prepare_draft').run({kind:'brief',title:'试营',text:'分批引入经销商，提供并核对退货条件'});
 f.api.assistant.finish(c,op,'done','',ctx.associations,ctx.learning);
 const s=f.api.assistant.turns(c).at(-1)!.suggestions[0]!;
 await applyBrief(f.host,f.w,c,op,s.id,s.text);
 await f.api.briefs.saveMaterialVersion({...f.op(),id:f.task.id,expectedRevision:f.task.revision,expectedVersion:1,
  draftRevision:f.api.briefs.view(f.w,f.task.id).draft!.revision});
 assert.deepEqual(f.policy.caseChanges(id,[]),[]);
 f.withdraw();
 assert.equal(f.policy.changes()[0]?.state,'needsEvidence');
 const visible=f.policy.caseChanges(id,[]).join('');
 assert.ok(visible.includes(f.task.name)&&visible.includes('v2'));
 assert.doesNotMatch(visible,/分批引入|memory:/);
 for(const key of [method.key,f.source,'task:'+f.task.id,'brief:'+f.task.id+':2'])
  assert.deepEqual(f.policy.caseChanges(id,[key]),[]);
});

test('专项 · 归纳采用后共同依据撤回，按原案追溯且保护另一案与被排除的依赖',async t=>{
 const f=fixture(t);authorizeLearning(f);
 const id=f.source.split(':')[1]!,prior=await remember(f,'observation');
 const b=addSource(f,'西区招商','节前窗口只有两周','成本由渠道分担');
 const step=await f.begin();
 for(const query of [b.key,'经销商',prior.key])
  await step.tool('aurora_search_sources').run({query,offset:'0'});
 await step.tool('aurora_case_insight').run({kind:'derive',key:b.key,quote:b.r.content,
  condition:JSON.stringify({method:'比较窗口与成本承担',boundary:'新城试营',counter:'不同渠道未必可比',revisit:'出现独立门店数据'}),target:prior.key});
 step.finish('done');
 const method=f.policy.insights('成本承担','',[])[0]!;
 assert.deepEqual(JSON.parse(method.text).inference.bases,[prior.key]);
 const c=key(),op=key(),th=f.api.assistant.create(c,{kind:'task',part:'writing',object:f.task.id,version:1});
 const next=f.api.assistant.edit(c,th.revision,{scope:th.scope,input:'核对招商'});
 const ctx=await collectSources(f.host,f.w,next);
 f.api.assistant.begin(c,next.revision,op,f.api.modelSettings.read()!,ctx.digest);
 const tools=turnTools(f.host,f.w,next,op,ctx);
 const tool=(name:string)=>tools.find(x=>x.name===name)!;
 await tool('aurora_search_sources').run({query:method.key,offset:'0'});
 await tool('aurora_cite_source').run({key:method.key});
 await tool('aurora_prepare_draft').run({kind:'brief',title:'试营',text:'分批引入经销商，提供并核对退货条件'});
 f.api.assistant.finish(c,op,'done','',ctx.associations,ctx.learning);
 const s=f.api.assistant.turns(c).at(-1)!.suggestions[0]!;
 await applyBrief(f.host,f.w,c,op,s.id,s.text);
 await f.api.briefs.saveMaterialVersion({...f.op(),id:f.task.id,expectedRevision:f.task.revision,expectedVersion:1,
  draftRevision:f.api.briefs.view(f.w,f.task.id).draft!.revision});
 assert.deepEqual(f.policy.caseChanges(id,[]),[]);
 f.withdraw();
 assert.equal(f.policy.changes()[0]?.state,'needsEvidence');
 assert.equal(f.policy.caseChanges(id,[]).length,1);
 assert.deepEqual(f.policy.caseChanges(b.id,[]),[]);
 for(const hidden of [prior.key,b.key,f.source,method.key,'case:'+b.id])
  assert.deepEqual(f.policy.caseChanges(id,[hidden]),[]);
});

test('专项 · 普通首问按现案目标和已准背景发现原件，查看、同名和关闭发现均不带出',async t=>{
 const f=fixture(t,false,false);
 for(const fields of [{expectedOutcome:'确定经销商是否分批引入'},{background:'对比经销商分批引入和直接签约'}]){
  const b=f.api.createCase({...f.op(),name:'季度讨论',...fields});
  const c=key(),th=f.api.assistant.create(c,{kind:'case',object:b.id,version:b.revision});
  const preview=await collectSources(f.host,f.w,th);
  assert.ok(!preview.background.some(x=>x.key===f.source));
  const first=f.api.assistant.edit(c,th.revision,{scope:th.scope,input:'这次该选哪一个？'});
  const ctx=await collectSources(f.host,f.w,first);
  assert.ok(ctx.background.some(x=>x.key===f.source));
  assert.equal(ctx.digest,preview.digest);
  assert.ok(!turnTools(f.host,f.w,first,key(),ctx).some(x=>x.name==='aurora_case_insight'));
 }
 const b=f.api.createCase({...f.op(),name:'东区招商',background:'安排节日放假时间'});
 const turn=await open(f,b,'这次该选哪一个？');
 assert.ok(!turn.ctx.background.some(x=>x.key===f.source));turn.finish();
 f.policy.save(f.policy.read().revision,{type:'discovery',value:false},digest('isolated'));
 const a=f.api.createCase({...f.op(),name:'渠道分析',background:'分批引入经销商'});
 const off=await open(f,a,'这次怎么做？');
 assert.ok(!off.ctx.background.some(x=>x.key===f.source));off.finish();
});

for(const multiple of [false,true])test('专项 · 局部方法不能消除同版正文的独立限制 · '+(multiple?'多项':'单项'),async t=>{
 const f=fixture(t);grant(f);
 const quote='旧批次可以复用编号。',limit='下一批不得复用编号，必须重新登记。';
 const a=addSource(f,'重新编号',quote+limit,'接续工作','decision');
 const b=f.api.createCase({...f.op(),name:'本次计划',background:'下一批复用编号是否可行'});
 const baseline=await open(f,b,'本次怎么做？');
 assert.ok(baseline.ctx.background.some(x=>x.text.includes(limit)));
 baseline.finish();
 const learn=await open(f,a,'分析工作条件。');
 await learn.tool('aurora_search_sources').run({query:a.raw,offset:'0'});
 if(multiple)await learn.tool('aurora_case_insight').run({kind:'derive',key:a.raw,quote:quote+limit,condition:JSON.stringify({method:'核对批次号',boundary:'同一批次'})});
 await learn.tool('aurora_case_insight').run({kind:'derive',key:a.raw,quote,condition:JSON.stringify({method:'复用编号',boundary:'同一批次',counter:multiple?'跨期另核':undefined})});
 learn.finish();
 const turn=await open(f,b,'本次怎么做？');
 assert.ok(turn.ctx.background.some(x=>x.text.includes(limit)));
 turn.finish();
});

test('专项 · 共同依据中另有明确引文，引用版撤回后不能穿透被排除的上游',async t=>{
 const f=fixture(t);grant(f);
 const a=addSource(f,'合同原本','每季限额五万元，超支本人承担。','约定','decision');
 const b=addSource(f,'例会复述','转录合同原本：'+a.r.content,'例会记录','decision');
 assert.ok(f.policy.currentMemory(b.key));
 assert.ok(!f.policy.currentMemory(b.key,[a.key]));
 const s=await f.begin();
 await s.tool('aurora_search_sources').run({query:'每季限额',offset:'0'});
 await s.tool('aurora_search_sources').run({query:b.key,offset:'0'});
 await s.tool('aurora_cite_source').run({key:b.key});
 await s.tool('aurora_prepare_draft').run({kind:'brief',title:'预算',text:'每季限额五万元，超支本人承担。'});
 s.finish('done');
 const d=f.api.assistant.turns(f.c).at(-1)!.suggestions[0]!;
 await applyBrief(f.host,f.w,f.c,s.id,d.id,d.text);
 await f.api.briefs.saveMaterialVersion({...f.op(),id:f.task.id,expectedRevision:f.task.revision,expectedVersion:1,
  draftRevision:f.api.briefs.view(f.w,f.task.id).draft!.revision});
 f.api.caseRecords.write({...f.op(),caseId:b.id,expectedRevision:f.api.get('case',f.w,b.id).revision,action:'withdraw',recordId:b.r.id,expectedVersion:1,reason:'无效'});
 assert.equal(f.policy.caseChanges(b.id,[]).length,1);
 f.policy.save(f.policy.read().revision,{type:'grant',grant:{business:true,memory:true,knowledge:true,future:true,mode:'workspace',excluded:[a.key]},operation:key(),range:'',modelRevision:1},digest('isolated'),'case:'+b.id);
 const next=await open(f,b,'还有哪些在用？');
 assert.ok(!next.ctx.background.some(x=>x.key.startsWith('impact:')));
 next.finish();
});

test('C2 本轮可自主撤回错误稿并指向新稿，保护本人和独立方案',async t=>{
 const f=fixture(t);
 const {id,tool,finish}=await f.begin();
 const draft=async(text:string)=>{
  const value=await tool('aurora_prepare_draft').run({kind:'brief',title:'备选',text});
  const ref=String(value).match(/@draft-[a-f0-9]+/)?.[0];
  assert.ok(ref);
  return ref;
 };
 const first=await draft('旧稿'),second=await draft('独立备选'),last=await draft('修订稿');
 const remove=(ref:string,replacement='')=>tool('aurora_withdraw_draft').run({ref,replacement});
 await assert.rejects(remove(first,'@draft-bad'));
 await remove(first,last);
 await assert.rejects(remove(first));
 const turns=()=>f.api.assistant.turns(f.c)[0]!;
 assert.deepEqual(turns().suggestions.map(s=>s.state),['discarded','pending','pending']);
 await assert.rejects(applyBrief(f.host,f.w,f.c,id,turns().suggestions[0]!.id,'旧稿'));
 f.api.assistant.amend(f.c,id,x=>{x.suggestions[1]!.text='本人改过';x.suggestions[2]!.state='applied';});
 await assert.rejects(remove(second));
 await assert.rejects(remove(last));
 const another=await draft('另一个需撤稿');
 await Promise.all([remove(another),assert.rejects(remove(another))]);
 const late=await draft('保留当前稿');
 finish('done');
 await assert.rejects(remove(late));
 const turn=f.reopen().assistant.turns(f.c)[0]!;
 assert.equal(turn.suggestions[1]!.text,'本人改过');
 assert.equal(turn.suggestions[4]!.state,'pending');
 assert.ok(turn.activity.some(a=>a.before==='候选 1'&&a.after==='候选 3'));
});

test('C3 首问命中本人纯文本经验时不作结构化原件供给，仍可按权限补查',async t=>{
 const f=fixture(t),{api,op,policy}=f;
 const task=api.createTask({...op(),name:'门店培训'});
 const {record}=api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:1,action:'complete',note:'完成第一批培训'});
 const origin={kind:'self' as const,taskId:task.id,record:record.id,version:record.taskRevision};
 const text='下次按岗位分班培训质检人员';
 policy.save(policy.read().revision,{type:'experience',origin,text,ignored:true},'');
 const background='分班培训质检人员';
 const b=api.createCase({...op(),name:'新计划',background});
 const hit=policy.recall(background,b.id,[],undefined,true).find(x=>x.key.startsWith('memory:personal:'))!;
 assert.equal(hit.text,text);
 const turn=await open(f,b,'这次该怎么做？');
 assert.ok(!turn.ctx.background.some(x=>x.key===hit.key));
 await turn.ctx.expand(background,0);
 assert.ok(turn.ctx.eligible.some(x=>x.key===hit.key&&x.text===text));
 turn.finish();
});

test('C3 同一事项的独立请求不因目标、背景命中而夹带旧案，仍可自主补查',async t=>{
 const f=fixture(t,false,false);
 const b=f.api.createCase({...f.op(),name:'季度讨论',expectedOutcome:'确定经销商是否分批引入',background:'经销商如何安排签约'});
 const turn=await open(f,b,'会议室彩纸分给三组，每组四种颜色各两张，一共需要多少张？');
 assert.ok(!turn.ctx.background.some(x=>x.key===f.source));
 await turn.ctx.expand('引入经销商',0);
 assert.ok(turn.ctx.eligible.some(x=>x.key===f.source));
 turn.finish();
 const related=await open(f,b,'如何安排经销商？');
 assert.ok(related.ctx.background.some(x=>x.key===f.source));
 related.finish();
});

for(const keep of [false,true])test('C2 撤回旧稿后只保留仍被使用的关联 '+keep,async t=>{
 const f=fixture(t);
 const {tool,finish}=await f.begin();
 const prepare=async(title:string)=>{
  await tool('aurora_search_sources').run({query:f.source,offset:'0'});
  await tool('aurora_cite_source').run({key:f.source});
  const value=await tool('aurora_prepare_draft').run({kind:'brief',title,text:'分批引入经销商'});
  return String(value).match(/@draft-[a-f0-9]+/)![0];
 };
 const ref=await prepare('旧稿');
 const replacement=keep?await prepare('另一稿'):'';
 await tool('aurora_withdraw_draft').run({ref,replacement});
 finish('done');
 assert.equal(f.policy.recall('降低试错成本','',[]).length,keep?1:0);
});

test('R1 指向本案的省略问法可用目标，同句式的独立问题不夹带历史',async t=>{
 const f=fixture(t,false,false);
 const b=f.api.createCase({...f.op(),name:'季度讨论',expectedOutcome:'确定经销商是否分批引入',background:'经销商如何安排签约'});
 const inputs=['这次会议室彩纸分给三组，每组四种颜色各两张，一共需要多少张？','如何安排会议室座位？',
  '在当前事项上，该选哪种方案？','这次该选哪一个？','如何安排经销商？'];
 const actual=[];
 for(const input of inputs){
  const turn=await open(f,b,input);
  actual.push(turn.ctx.background.some(x=>x.key===f.source));
  turn.finish();
 }
 assert.deepEqual(actual,[false,false,true,true,true]);
});

test('R1 问法相同、业务对象不同，不向模型自动传递另一案的签约细则',async t=>{
 const f=fixture(t,false,false);
 const old=f.api.createCase({...f.op(),name:'旧讨论'});
 const record=f.api.caseRecords.write({...f.op(),caseId:old.id,expectedRevision:old.revision,action:'create',kind:'decision',
  content:'这次讨论如何安排经销商分批引入，另见签约细则',detail:'可退货区域',person:'本人',factAt:'2026-12-01T00:00:00Z'}).records[0]!;
 const b=f.api.createCase({...f.op(),name:'季度讨论',expectedOutcome:'确定经销商是否分批引入',background:'经销商如何安排签约'});
 const actual=[];
 for(const input of ['如何安排会议室座位？','如何安排下周值班？','请问如何安排会议室座位？','我们如何安排下周值班？',
  '下周值班如何安排？','今天要讨论如何安排食堂菜单？','这件事你建议怎么选？','如何安排经销商？']){
  const turn=await open(f,b,input);
  actual.push(turn.ctx.background.some(x=>x.key.includes(record.id)));
  turn.finish();
 }
 assert.deepEqual(actual,[false,false,false,false,false,false,true,true]);
});

test('S1 同一原件按当时获知回看，当前修订、独立结清与现权各自成立',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2025-12-02T00:00:00Z')});
 const {api,op,w,host}=fixture(t);
 const a=api.createCase({...op(),name:'北区续约'});
 const base=()=>({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision});
 const at=(s:string)=>'2026-'+s+'T00:00:00.000Z';
 const advance=(s:string)=>t.mock.timers.setTime(Date.parse(at(s)));
 const create=(content:string,day:string,kind:'decision'|'feedback'='feedback')=>
  api.caseRecords.write({...base(),action:'create',kind,content,detail:'北区试点',factAt:at(day),
   ...(kind==='decision'?{person:'本人'}:{})}).records.find(r=>r.content===content)!;
 advance('01-12');
 const decision=create('建议3%，决定只让利2%，10家目标80%，季末收齐','01-12','decision');
 advance('04-12');
 const paid=create('已收齐','03-30');
 advance('04-18');
 const count=create('8家签约','03-31');
 advance('04-25');
 const fix=api.caseRecords.write({...base(),action:'correct',recordId:count.id,expectedVersion:1,
  content:'7家签约',detail:'北区试点',reason:'另1家跨季',factAt:at('03-31')}).records.find(r=>r.id===count.id)!;
 const c=key(),th=api.assistant.create(c,{kind:'case',object:a.id,version:base().expectedRevision});
 const thread=api.assistant.edit(c,th.revision,{input:'复盘先前决定的依据和后续变化',scope:th.scope});
 const ctx=await collectSources(host,w,thread),nonce=key();
 api.assistant.begin(c,thread.revision,nonce,api.modelSettings.read()!,ctx.digest);
 const search=turnTools(host,w,thread,nonce,ctx).find(x=>x.name==='aurora_search_sources')!;
 const read=async(r:typeof paid,when:string)=>JSON.parse(await search.run({query:'@asof '+at(when)+' record:'+r.id+':'+r.version,offset:'0'}));
 assert.equal((await read(decision,'01-12')).evidence.content,decision.content);
 assert.equal((await read(paid,'03-31')).evidence,undefined);
 assert.equal((await read(fix,'01-12')).evidence,undefined);
 assert.equal((await read(paid,'04-12')).evidence.effective,at('03-30'));
 assert.equal((await read(paid,'04-25')).evidence.known,at('04-12'));
 const earlier=await read(fix,'04-18');
 assert.equal(earlier.evidence.content,'8家签约');
 assert.equal(earlier.evidence.version,1);
 assert.ok(!JSON.stringify(earlier).includes('跨季'));
 assert.equal((await read(fix,'04-25')).evidence.content,'7家签约');
 assert.equal((await read(fix,'04-25')).evidence.reason,'另1家跨季');
 assert.equal(ctx.passages.length,0);
 const current='memory:'+a.id+':'+fix.id+':2';
 assert.equal(api.assistant.policy.asOf(current,at('04-18'),['record:'+fix.id+':1']),undefined);
 api.caseRecords.write({...base(),action:'inactivate',recordId:fix.id,expectedVersion:2,reason:'核对'});
 assert.equal(api.assistant.policy.asOf(current,at('04-18'),[]),undefined);
 assert.throws(()=>ctx.verifyAccess(),/REVISION_CONFLICT/);
});

test('S3 历史回看不把旧正文写入派发回执，停用后校验旧答失效',async t=>{
 const f=fixture(t),{api,op,w,host}=f;
 const a=api.createCase({...op(),name:'复盘试点'});
 const base=()=>({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision});
 const factAt='2026-01-01T00:00:00Z',detail='到期名单';
 const prior=api.caseRecords.write({...base(),action:'create',kind:'feedback',content:'原稿8家',detail,factAt}).records[0]!;
 while(Date.now()<=Date.parse(prior.recordedAt))await new Promise(resolve=>setTimeout(resolve,1));
 api.caseRecords.write({...base(),action:'correct',recordId:prior.id,expectedVersion:1,content:'改为7家',reason:'跨期',detail,factAt});
 const c=key(),topic=api.assistant.create(c,{kind:'case',object:a.id,version:base().expectedRevision});
 const thread=api.assistant.edit(c,topic.revision,{input:'复盘当初依据',scope:topic.scope});
 const preview=await collectSources(host,w,thread);
 const actorId='local:701',sessions=createManagementSessions(f.dir,w,actorId,()=>{throw Error('unexpected model')});
 const bind=sessions.bind;
 let run:Parameters<typeof bind>[2];
 sessions.bind=(...args)=>{if(args[2]?.tools)run=args[2];return bind(...args);};
 const rows:{operationId:string;question:string;answer:string}[]=[];
 sessions.history=async(_,outcomes)=>{for(const row of rows)outcomes?.set(row.operationId,'stop');return rows;};
 sessions.port={...sessions.port,start:async(_,operationId,question)=>{
  const output=await run!.tools!.find(x=>x.name==='aurora_search_sources')!.run({query:'@asof '+prior.recordedAt+' record:'+prior.id+':2',offset:'0'});
  assert.match(output,/原稿8家/);
  run!.verify!();run!.before!({input:[{type:'function_call_output',output}]});run!.after!(200);
  rows.push({operationId,question,answer:'原稿8家'});return {text:'原稿8家'};
 }};
 const handler=assistantHandler(host,w,actorId,sessions),server=createServer(handler);
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{handler.disconnect();server.close();});
 const address=server.address();assert.ok(address&&typeof address!=='string');
 const origin='http://127.0.0.1:'+address.port;
 async function request(action:string,data:object={}){
  const response=await fetch(origin+'/api/assistant/'+action,{method:'POST',headers:{origin,'content-type':'application/json','x-aurora-request':'1'},
   body:JSON.stringify({conversation:c,workspaceId:w,actorId,...data})});
  assert.equal(response.status,200);return response.json();
 }
 const result=await request('send',{revision:thread.revision,operationId:key(),modelRevision:1,range:preview.digest});
 assert.equal(result.exchanges.at(-1).answer,'原稿8家');
 api.caseRecords.write({...base(),action:'inactivate',recordId:prior.id,expectedVersion:2,reason:'撤回'});
 assert.ok(!JSON.stringify(await request('usage')).includes('原稿8家'));
 assert.ok(!JSON.stringify((await request('view')).exchanges).includes('原稿8家'));
 assert.ok(!JSON.stringify(f.policy.history()).includes('原稿8家'));
});

test('S1 获知时钟倒序时不以新版本倒填过去',t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-04-25T00:00:00Z')});
 const {api,op,w,policy}=fixture(t);
 const a=api.createCase({...op(),name:'复盘'});
 const base=()=>({...op(),caseId:a.id,expectedRevision:api.get('case',w,a.id).revision});
 const detail='当季',factAt='2026-03-31T00:00:00Z';
 const r=api.caseRecords.write({...base(),action:'create',kind:'feedback',content:'初稿',detail,factAt}).records[0]!;
 t.mock.timers.setTime(Date.parse('2026-04-18T00:00:00Z'));
 api.caseRecords.write({...base(),action:'correct',recordId:r.id,expectedVersion:1,content:'更正',reason:'跨期',detail,factAt});
 assert.equal(policy.asOf('memory:'+a.id+':'+r.id+':2','2026-04-20T00:00:00.000Z',[]),undefined);
});
