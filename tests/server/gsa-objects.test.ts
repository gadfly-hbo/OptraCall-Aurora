import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key,createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {previewStore} from '../../src/server/gsa-preview.ts';
import {preparePlanObjects,type ObjectPlan} from '../../src/server/gsa-objects.ts';
import type {Content,PlanNode,Picks} from '../../src/shared/gsa.ts';
import type {GoalDefinition} from '../../src/shared/goal-contracts.ts';
import type {TaskRoot} from '../../src/shared/root-contracts.ts';

const actor={kind:'local' as const,id:'synthetic:objects',name:'合成负责人'};
function node(kind:PlanNode['kind'],title:string,parent:PlanNode|null):PlanNode{
 return {nodeId:key(),kind,parent:parent?.nodeId??null,title,dependencies:[],assignee:'',due:'',brief:'核实'+title};
}
function fixture(t:TestContext){
 const dir=mkdtempSync(join(tmpdir(),'aurora-gsa-objects-'));
 const store=openWorkspaceStore(dir),w=store.workspace.id,db=new DatabaseSync(join(dir,'aurora.sqlite')),r=store.forActor(actor);
 t.after(()=>{db.close();store.close();rmSync(dir,{recursive:true,force:true})});
 const base=()=>({workspaceId:w,operationId:key()});
 const g=node('goal','验证单店召回增量',null),s=node('strategy','小范围试点',g),z=node('strategy','执行复盘',g);
 const a=node('action','核对范围',s),b=node('action','拟定分组',s),c=node('action','核对执行',z),d=node('action','复盘差异',z);
 a.mode=d.mode='self';b.mode=c.mode='handoff';b.recipient='运营';c.recipient='店长';
 a.day='2090-01-03';b.day='2090-01-04';b.due='2090-01-05';b.dependencies=[a.nodeId];d.dependencies=[c.nodeId];
 const content:Content={intent:'个人讨论不传递',constraints:[],questions:[],nodes:[g,s,a,b,z,c,d]};
 function plan(caseId?:string,picks:Picks={},pool:TaskRoot[]=[],current?:GoalDefinition):ObjectPlan{
  const api=previewStore(r as unknown as Parameters<typeof previewStore>[0],w);
  const v=caseId?r.strategies.view(w,caseId):null;
  const eligible=[{key:'case:'+caseId},...(v?.strategies??[]).map(x=>({key:'strategy:'+x.id+':'+x.version})),
   ...pool.map(x=>({key:'task:'+x.id,level:'summary',text:JSON.stringify({revision:x.revision})}))];
  const ctx={digest:'test',eligible,gsa:{reviewing:true,project:()=>false,conversation:key(),draftId:key(),ownerBinding:key(),
   revision:1,content,history:[],target:v?{caseId,version:v.item.revision}:null}} as unknown as Parameters<typeof api.preview>[0];
  const first=api.preview(ctx,1,'',{});
  const impact=Object.keys(picks).length?api.preview(ctx,1,first.key,picks):first;
  if(current)impact.goal={id:current.id,version:current.version,name:current.name,criterion:current.criterion};
  return {operationId:key(),content,impact,goal:current?'current':impact.goal.id?'linked':'create',materials:[]};
 }
 const prepare=(input:ObjectPlan,check=()=>true)=>preparePlanObjects(db,w,actor,input,check);
 const goal=(extra={})=>r.goals.write({...base(),name:g.title,purpose:g.title,criterion:g.brief,scope:'',period:'',action:'create',...extra}).definition;
 return {db,w,r,base,content,g,s,z,a,b,c,d,plan,prepare,goal,store};
}
test('08 同一冻结输入按节点和真实修订建 1/1/2/4，回执不存正文，无重复和交接',async t=>{
 const {w,r,content,plan,prepare,b}=fixture(t);
 content.nodes!.reverse();
 const x=plan(),prepared=await prepare(x),second=await prepare(x);
 b.title='准备后被篡改';
 const out=prepared.commit();
 assert.deepEqual(second.commit(),out);
 assert.equal(r.goals.list(w).length,1);assert.equal(r.list('case',w).length,1);
 const v=r.strategies.view(w,out.caseId);
 assert.equal(v.strategies.length,2);assert.equal(v.tasks.length,4);assert.equal(v.item.revision,3);
 assert.equal(out.caseRevision,3);assert.equal(out.bindings.length,7);
 assert.deepEqual(new Set(out.bindings.map(n=>n.nodeId)),new Set(content.nodes!.map(n=>n.nodeId)));
 const task=r.get('task',w,out.bindings.find(n=>n.nodeId===b.nodeId)!.id);
 assert.equal(task.name,'拟定分组');assert.equal(task.dueDate,b.due);assert.deepEqual(task.owner,actor);
 assert.equal(r.strategies.forTask(w,task.id).strategy!.name,'小范围试点');
 assert.equal(r.goals.caseView(w,out.caseId).definition!.details?.kind,'qualitative');
 for(const {item} of v.tasks)assert.equal(r.collaboration.view(w,item.id).handoffs.length,0);
 assert(!JSON.stringify([out,v]).includes(content.intent));
 assert(!JSON.stringify(out).includes(task.name));
 assert.deepEqual(r.operationResult(w,x.operationId),out);
});
test('09 沿用准确旧目标、原策略和 A2，仅建核查，原交付不动',async t=>{
 const {w,r,base,g,s,a,b,content,plan,prepare,goal,store}=fixture(t);
 const old=goal(),item=r.createCase({...base(),name:'原案',mainGoal:{goalId:old.id,version:1}});
 goal({action:'revise',goalId:old.id,expectedRevision:1,name:'新定义'});
 const st=r.strategies.write({...base(),action:'create',caseId:item.id,expectedCaseRevision:1,name:s.title,body:s.brief});
 const x=r.createTask({...base(),caseId:item.id,name:b.title,strategyId:st.strategy.id,expectedCaseRevision:2,expectedStrategyRevision:1,
  initialBrief:{body:'原说明',references:[],providedBy:''}});
 const bytes=Buffer.from('原交付'),file=(await store.contentsForActor(actor).save({...base(),name:'交付.md',sizeBytes:bytes.length,
  sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}},bytes)).content;
 await r.deliveries.receive({...base(),taskId:x.id,expectedRevision:x.revision,expectedCollaborationRevision:0,
  title:'阶段核对',kind:'stage',summary:'原记录',done:'',notDone:'',evidence:'',limits:'',source:{author:'原人',occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:file.id,required:true}],replaces:null});
 const current=r.get('task',w,x.id),history=r.deliveries.list(w,x.id);
 content.nodes=[g,s,b,a];a.title='补充核查';
 const p=plan(item.id,{[s.nodeId]:st.strategy.id,[b.nodeId]:x.id},[current]);
 const out=(await prepare(p)).commit();
 assert.deepEqual(r.deliveries.list(w,x.id),history);assert.deepEqual(r.get('task',w,x.id),current);
 assert.deepEqual(r.goals.caseView(w,item.id).definition,old);
 assert.equal(r.strategies.view(w,item.id).strategies.length,1);
 assert.equal(r.list('task',w).length,2);
 assert.equal(out.bindings.find(n=>n.nodeId===b.nodeId)?.effect,'reuse');
 assert.equal(out.bindings.find(n=>n.nodeId===g.nodeId)?.version,1);
});
test('09 新案选当前版、未绑定案明确关联，抢绑或目标改版整笔拒绝',async t=>{
 const {w,r,goal,base,prepare,plan}=fixture(t);
 const v=goal(),item=r.createCase({...base(),name:'无主目标'});
 const start=plan(item.id,{},[],v);
 const p=await prepare(start),other=await prepare(plan(item.id));
 const out=p.commit();
 assert.equal(out.caseRevision,4);
 assert.throws(()=>other.commit(),/REVISION_CONFLICT/);
 assert.equal(r.goals.list(w).length,1);
 const ready=await prepare(plan(undefined,{},[],v));
 goal({action:'revise',goalId:v.id,expectedRevision:1,name:'更新口径'});
 assert.throws(()=>ready.commit(),/REVISION_CONFLICT/);
 assert.equal(r.list('case',w).length,1);
 const next=goal();
 const result=(await prepare(plan(undefined,{},[],next))).commit();
 assert.equal(r.goals.caseView(w,result.caseId).definition!.id,next.id);
});
test('09 关闭案和策略失效阻止追加，资格变动不写入',async t=>{
 const {r,w,base,plan,prepare,s}=fixture(t);
 const out=(await prepare(plan())).commit(),v=r.strategies.view(w,out.caseId);
 const picks=Object.fromEntries(v.strategies.map(x=>[x.name===s.title?s.nodeId:out.bindings.find(b=>b.id===x.id)!.nodeId,x.id]));
 const pending=await prepare(plan(out.caseId,picks));
 const st=v.strategies[0]!;
 const ended=r.strategies.write({...base(),caseId:out.caseId,expectedCaseRevision:v.item.revision,strategyId:st.id,expectedStrategyRevision:1,action:'deactivate'});
 assert.throws(()=>pending.commit(),/REVISION_CONFLICT/);
 const ready=await prepare(plan(out.caseId,{[Object.keys(picks).find(k=>picks[k]!==st.id)!]:v.strategies[1]!.id}));
 r.closeRoot('case',{...base(),id:out.caseId,expectedRevision:ended.item.revision,reason:'结束',outcome:'completed'});
 assert.throws(()=>ready.commit(),/REVISION_CONFLICT|PARENT_CLOSED/);
 let allowed=true;
 const p=await prepare(plan(),()=>allowed);
 allowed=false;assert.throws(()=>p.commit(),/FORBIDDEN/);
 assert.equal(r.list('task',w).length,4);
});

test('10 跨案只读参考一次，复用原编号不改归属，重复选择与陈旧任务拒绝',async t=>{
 const {r,w,base,plan,prepare,g,s,a,b,content}=fixture(t);
 const c=r.createCase({...base(),name:'源案'}),x=r.createTask({...base(),caseId:c.id,name:a.title});
 content.nodes=[g,s,a,b];
 await assert.rejects(prepare(plan(undefined,{},[x])),/INVALID_INPUT/);
 const first=plan(undefined,{[a.nodeId]:x.id},[x]);
 const out=(await prepare(first)).commit(),v=r.strategies.view(w,out.caseId);
 assert.equal(v.references.length,1);assert.equal(v.tasks.length,1);
 assert.equal(out.bindings.find(n=>n.nodeId===a.nodeId)?.effect,'reference');
 const picks={[s.nodeId]:v.strategies[0]!.id,[a.nodeId]:x.id};
 const next=plan(out.caseId,picks,[x]);
 const again=(await prepare(next)).commit();
 assert.equal(again.caseRevision,v.item.revision);
 assert.deepEqual(r.get('task',w,x.id),x);
 assert.equal(r.strategies.view(w,out.caseId).referenceHistory.length,1);
 const stale=await prepare(plan(out.caseId,picks,[x]));
 r.rename('task',{...base(),id:x.id,expectedRevision:x.revision,name:'新名'});
 assert.throws(()=>stale.commit(),/REVISION_CONFLICT/);
 assert.equal(r.list('task',w).length,3);
});
test('14 影响与节点错配、依赖循环、回执中断均不产生半套',async t=>{
 const {r,w,db,plan,prepare,a,b}=fixture(t);
 const wrong=plan();wrong.impact.actions[1]!.nodeId=a.nodeId;
 await assert.rejects(prepare(wrong),/INVALID_INPUT/);
 const count=plan();count.impact.counts.new++;
 await assert.rejects(prepare(count),/INVALID_INPUT/);
 const cycle=plan();a.dependencies=[b.nodeId];
 await assert.rejects(prepare(cycle),/INVALID_INPUT/);a.dependencies=[];
 const original=plan(),p=await prepare(original);
 db.exec("CREATE TEMP TRIGGER stop_write BEFORE INSERT ON root_events WHEN NEW.kind='task' BEGIN SELECT RAISE(ABORT,'interrupted'); END");
 assert.throws(()=>p.commit(),/interrupted/);
 assert.equal(r.operationResult(w,original.operationId),null);
 assert.equal(r.goals.list(w).length,0);assert.equal(r.list('case',w).length,0);assert.equal(r.list('task',w).length,0);
});

test('10 只沿用时无额外子写入，旧案、策略、任务与原计数不变',async t=>{
 const {r,w,base,goal,content,g,s,a,plan,prepare}=fixture(t);
 content.nodes=[g,s,a];
 const v=goal(),c=r.createCase({...base(),name:'仅沿用',mainGoal:{goalId:v.id,version:1}});
 const st=r.strategies.write({...base(),caseId:c.id,action:'create',expectedCaseRevision:1,name:s.title});
 const x=r.createTask({...base(),caseId:c.id,name:a.title});
 const view=r.strategies.view(w,c.id);
 const input=plan(c.id,{[s.nodeId]:st.strategy.id,[a.nodeId]:x.id},[x]);
 const p=await prepare(input);
 assert(p.commit().bindings.every(b=>b.effect==='reuse'&&b.operationId===null));
 assert.deepEqual(r.strategies.view(w,c.id),view);
});
test('14 锁内重核，关联内容和调用方回执失败整笔回退',async t=>{
 const {r,w,base,goal,plan,prepare}=fixture(t);
 const item=r.createCase({...base(),name:'待关联'}),v=goal(),input=plan(item.id,{},[],v);
 const p=await prepare(input);
 assert.throws(()=>p.commit(()=>{throw Error('history failed')}),/history failed/);
 assert.equal(r.goals.caseView(w,item.id).definition,null);
 assert.equal(r.get('case',w,item.id).revision,1);
 assert.equal(r.list('task',w).length,0);
 assert.equal(r.operationResult(w,input.operationId),null);
 const receipt=p.commit();
 assert.equal(receipt.caseRevision,4);
 input.content.intent='异输入';
 await assert.rejects(async()=>{(await prepare(input)).commit()},/OPERATION_CONFLICT/);
});

test('08 只按审阅的明确范围、期限、口径和获准证据建立定义',async t=>{
 const {r,w,base,plan,prepare}=fixture(t),id=key();
 const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
 const source=await r.knowledge.confirm({...base(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'口径确认',body:'原口径依据'},reason:''});
 const input=plan(),ref={kind:'knowledge' as const,workspaceId:w,id,version:1,fingerprint:source.version.fingerprint};
 const reviewed={...input,definition:{purpose:'区分自然回流',scope:'一家店',period:'次月',caliber:'按原组比较',sources:[ref]}};
 await assert.rejects(prepare(reviewed),/FORBIDDEN/);
 reviewed.materials=[ref];
 const out=(await prepare(reviewed)).commit();
 const d=r.goals.caseView(w,out.caseId).definition!;
 assert.deepEqual([d.purpose,d.scope,d.period,d.details?.caliber],['区分自然回流','一家店','次月','按原组比较']);
 assert.deepEqual(d.details?.sources[0]?.reference,ref);
 assert(!JSON.stringify(out).includes('口径'));
});
