// D06 local evidence only. Calls real Core and connector commands. Scripted
// selections and corrections don't measure model quality or user acceptance.
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openWorkspaceStore} from '../../../src/server/storage.ts';
import {assistantAccess,turnTools} from '../../../src/server/assistant-tools.ts';
import {collectSources,digest} from '../../../src/server/assistant-sources.ts';
import {personalSession} from '../../../src/server/workbuddy-personal-space.ts';
import {rankMemory} from '../../../src/server/memory-projection.ts';

const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-30-')));
const title=n=>n===1||n===30?'渠道续约':n===2?'渠道促销结算':n===3?'纠正渠道口径':
 n>=16&&n<24?['仓库搬迁','法务培训','消防演习','会议室装修','客服排班','薪酬统计','展厅租赁','差旅申请'][n-16]:
 n===24?'渠道转述':n===25?'撤回金额':(n%2?'直营':'加盟')+'渠道续约';
const rule='渠道续约应核对季度共享额度';
const old='渠道结算差额 180 元';
const limit='仅加盟店，直营店另核';
const actor={kind:'local',id:'local:501',name:'合成'};
const priorities=['优先铺货覆盖','改为优先回款'];
const goal=name=>({name,purpose:'续约取舍',criterion:name,scope:'渠道',period:'本季'});
const initial='先核实合同',edit='核实合同和适用门店',rework='退回补充直营与加盟的区别';
const result=(side,n,rows,checks)=>{
 const materials=JSON.stringify(rows);
 const event={side,n,checks,title:title(n),candidates:rows.length,method:materials.includes(rule),boundary:materials.includes(limit),amount:materials.includes('180 元')};
 console.log(JSON.stringify(event));
 if(n===1||n>=16&&n<=23)assert.equal(event.candidates,0);
 if(n===3){assert.ok(event.method&&event.amount);assert.equal(event.boundary,false)}
 if(n>=4&&n<=15)assert.ok(event.method&&event.boundary);
 if(n>=26){assert.equal(event.amount,false);assert.ok(event.method&&event.boundary)}
};
async function standalone(){
 const dir=join(root,'local');
 let store=openWorkspaceStore(dir);
 const w=store.workspace.id,op=()=>({workspaceId:w,operationId:key()});
 let api=store.forActor(actor);
 function base(caseId){return {...op(),caseId,expectedRevision:api.get('case',w,caseId).revision}}
 function decide(caseId,content,detail){
  return api.caseRecords.write({...base(caseId),action:'create',kind:'decision',content,detail,
   person:'本人',factAt:'2026-12-04T10:30:00+08:00'}).records[0];
 }
 const model=api.modelSettings.save({...op(),actorId:actor.id,expectedRevision:0,model:'sample',provider:'openai',route:'official'});
 async function retell(c,source){
  const t=api.assistant.create(key(),{kind:'case',object:c.id,version:api.get('case',w,c.id).revision});
  const thread=api.assistant.edit(t.conversation,t.revision,{input:'复核渠道结算的转述，依原结算单。',scope:t.scope});
  const host={...assistantAccess(api),processor:()=>'local'},ctx=await collectSources(host,w,thread),id=key();
  api.assistant.begin(thread.conversation,thread.revision,id,model,ctx.digest);
  const tools=turnTools(host,w,thread,id,ctx);
  const tool=name=>tools.find(x=>x.name===name);
  const read=await tool('aurora_search_sources').run({query:source,offset:'0'});
  assert.ok(read.includes(old),read.slice(0,250));
  await tool('aurora_case_insight').run({key:source,kind:'observation',quote:old,condition:'',target:''});
  api.assistant.finish(thread.conversation,id,'done','',ctx.associations,ctx.learning);
  const hits=api.assistant.policy.insights('渠道','',[]).filter(x=>x.text.includes(old));
  assert.equal(hits.length,1);
  return hits[0].key;
 }
 let method,amount,first;
 try{
  for(let n=1;n<=30;n++){
   if(n===20){store.close();store=openWorkspaceStore(dir);api=store.forActor(actor)}
   const c=api.createCase({...op(),name:title(n)});
   if(n===1)api.assistant.policy.save(0,{type:'grant',grant:{mode:'workspace',business:true,knowledge:true,future:true},
    operation:key(),range:'',modelRevision:1},digest('local'),'case:'+c.id);
   const thread=api.assistant.create(key(),{kind:'case',object:c.id,version:1});
   const ctx=await collectSources({...assistantAccess(api),processor:()=>'local'},w,thread);
   ctx.verifyAccess();
   const checks={};
   const rows=ctx.eligible.filter(x=>x.key.startsWith('memory:'));
   if(n===5){
    const repeated=await collectSources({...assistantAccess(api),processor:()=>'local'},w,thread);
    repeated.verifyAccess();
    assert.deepEqual(repeated.eligible.filter(x=>x.key.startsWith('memory:')).map(x=>x.key),rows.map(x=>x.key));
    assert.equal(api.assistant.policy.insights('渠道','',[]).filter(x=>x.text.includes(old)).length,1);
    checks.stable=true;
   }
   if(n===6){
    const task=api.createTask({...op(),caseId:c.id,name:title(n),initialBrief:{body:initial,references:[],providedBy:''}});
    const draft=(body,rev)=>api.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:rev,baseVersion:1,
     baseTaskRevision:task.revision,body,references:[],reason:'范围待补',providedBy:''});
    const v=draft(edit,0).draft;assert.equal(v.body,edit);
    const returned=draft(rework,v.revision).draft;
    const saved=api.briefs.save({...op(),id:task.id,expectedRevision:task.revision,expectedVersion:1,draftRevision:returned.revision});
    assert.equal(saved.current.body,rework);assert.equal(saved.current.version,2);
    checks.brief=[v.body,returned.body,saved.current.version];
    const record=change=>api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:api.get('task',w,task.id).revision,...change}).record;
    const delivery=record({action:'complete',note:'仅核实合同'});
    record({action:'correct',completionId:delivery.id,reason:rework});
    assert.equal(api.selfCompletions.view(w,task.id).current,null);
    record({action:'complete',note:'已区分直营与加盟'});
    const final=api.selfCompletions.view(w,task.id);
    assert.equal(final.current.note,'已区分直营与加盟');
    checks.rework=final.history.map(x=>x.action);
    assert.deepEqual(checks.rework,['complete','correct','complete']);
   }
   if(n===10){
    for(const name of priorities){
     const g=api.goals.write({...op(),action:'create',...goal(name)}).definition;
     api.goals.link({...base(c.id),goalId:g.id,version:g.version});
     assert.equal(api.goals.caseView(w,c.id).definition.name,name);
    }
    checks.goals=priorities;
   }
   if(n===2){method=decide(c.id,rule,'独立协议');amount=decide(c.id,old,'结算表')}
   if(n===4)first=await retell(c,'memory:'+amount.caseId+':'+amount.id+':1');
   if(n===3)api.caseRecords.write({...base(method.caseId),action:'correct',recordId:method.id,expectedVersion:1,
    content:rule,detail:limit,person:method.person,factAt:method.factAt,reason:'协议范围'});
   if(n===24){
    assert.equal(await retell(c,'memory:'+amount.caseId+':'+amount.id+':1'),first);
    checks.oneSource=true;
   }
   if(n===25)api.caseRecords.write({...base(amount.caseId),action:'withdraw',recordId:amount.id,expectedVersion:1,reason:'财务撤回'});
   if(n>=26)assert.equal(api.assistant.policy.insight(first,[]),undefined);
   assert.equal(api.list('task',w).length,n<6?0:1);
   assert.equal(api.assistant.policy.assets(0).items.length,0);
   result('standalone',n,rows,checks);
  }
  assert.equal(api.assistant.policy.assets(0).items.length,0);
 }finally{store.close()}
}
async function buddy(){
 const base=join(root,'.aurora-workbuddy-personal');
 let app=personalSession(base);
 const agent=()=>personalSession(base,{conversation:key(),turn:key(),model:true});
 async function learn(name,observation){
  const {id}=await app({action:'task',name,key:key()});
  const v=await app({action:'taskView',id});
  const {reportId}=await app({action:'report',id,rev:v.item.revision,version:v.current.version,
   collab:v.chat.revision,reportVersion:0,key:key(),title:name,text:observation});
  const call=agent();
  await call({op:'discover',name});
  await call({op:'inspect',id:reportId});
  const write=()=>call({op:'learn',id:reportId,name,observation});
  return {...await write(),reportId,name,observation};
 }
 let method,amount;
 for(let n=1;n<=30;n++){
  if(n===20)app=personalSession(base);
  const c=await app({action:'case',key:key(),name:title(n)});
  const group=async(action,params)=>app({action,id:c.id,key:key(),rev:(await app({action:'caseView',id:c.id})).item.revision,...params});
  const answer=await agent()({op:'decision',name:title(n)});
  const checks={};
  if(n===5){
   const before=(await app({action:'board'})).knowledge;
   const fresh=await agent()({op:'decision',name:title(n)});
   assert.deepEqual(fresh.items,answer.items);
   assert.deepEqual((await app({action:'board'})).knowledge,before);
   checks.stable=true;
  }
  if(n===6){
   const {id}=await group('addTask',{name:title(n)});
   const view=()=>app({action:'taskView',id});
   async function write(action,body,change={}){
    const v=await view();
    await app({action,id,key:key(),rev:v.item.revision,version:v.current?.version??0,collab:v.chat.revision,draft:v.draft?.revision??0,...(body?{body}:change)});
    return view();
   }
   const v1=await write('publish',initial);
   const draft=await write('editDraft',edit);
   assert.equal(draft.draft.body,edit);
   const returned=await write('editDraft',rework);
   assert.equal(returned.draft.body,rework);
   const saved=await write('publish',rework);
   assert.equal(saved.current.body,rework);assert.equal(saved.current.version,v1.current.version+1);
   checks.brief=[draft.draft.body,returned.draft.body,saved.current.version];
   const first=await write('self',null,{note:'仅核实合同'});
   const back=await write('undoSelf',null,{completion:first.self.current.id,reason:rework});
   assert.equal(back.self.current,null);
   const final=await write('self',null,{note:'已区分直营与加盟'});
   assert.equal(final.self.current.note,'已区分直营与加盟');
   checks.rework=final.self.history.map(x=>x.action);
   assert.deepEqual(checks.rework,['complete','correct','complete']);
  }
  if(n===10){
   for(const name of priorities){
    await group('linkGoal',await app({action:'goal',key:key(),...goal(name)}));
    assert.equal((await app({action:'caseView',id:c.id})).goal.name,name);
   }
   checks.goals=priorities;
  }
  if(n===2){method=await learn('渠道续约协议',rule);amount=await learn('渠道结算单',old)}
  if(n===3)await app({action:'experience',key:key(),id:method.id,version:1,change:'correct',conditions:limit});
  if(n===24){
   const call=agent();
   const {reportId:id,name,observation}=amount;
   await call({op:'discover',name});await call({op:'inspect',id});
   const replay=await call({op:'learn',id,name,observation});
   assert.equal(replay.id,amount.id);assert.equal(replay.version,1);assert.equal(replay.unchanged,true);
   checks.oneSource=true;
  }
  if(n===25)await app({action:'experience',key:key(),id:amount.id,version:1,change:'retire'});
  const {tasks,knowledge:facts}=await app({action:'board'});
  assert.equal(tasks.length,n<2?0:n<6?2:3);
  assert.ok(facts.every(x=>x.experience));
  if(n>=3)assert.equal(facts.find(x=>x.id===method.id).version,2);
  result('buddy',n,answer.items,checks);
 }
 const items=(await app({action:'board'})).knowledge;
 assert.ok(!items.some(x=>!x.experience));
}
try{
 await standalone();
 await buddy();
 const rows=[{id:key(),version:2,terms:[rule,limit]},{id:key(),version:1,terms:['仓库复核']}];
 const q='渠道续约';
 const direct=rows.filter(x=>x.terms.some(t=>t.includes(q))).map(x=>x.id);
 const graph=await rankMemory(rows,q,()=>true);
 console.log(JSON.stringify({route:'comparison',direct:direct.length,graph:graph.state,matched:graph.matches.length,related:graph.related.length}));
 if(graph.state==='ready'){
  // The query is a prefix, not the full rule. It must remain retrievable
  // without receiving the ranking bonus for an exact statement.
  assert.deepEqual(graph.matches,[]);
  assert.deepEqual(graph.related.map(x=>x.id),direct);
  assert.equal(graph.related[0].version,2);
 }
}finally{rmSync(root,{recursive:true,force:true})}
