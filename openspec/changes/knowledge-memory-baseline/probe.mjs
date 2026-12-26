// Run from the repository root with the pinned Node. Synthetic workspaces only.
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../../src/server/storage.ts';
import {assistantAccess} from '../../../src/server/assistant-tools.ts';
import {collectSources,digest} from '../../../src/server/assistant-sources.ts';
import {personalSession} from '../../../src/server/workbuddy-personal-space.ts';
import {outcomeKey} from '../../../src/shared/knowledge-impact.ts';
import {emptyKnowledgeSnapshot} from '../../../src/shared/knowledge-contracts.ts';

const groups=[
 {name:'甲',note:'促销结算 16 万，渠道承担一半，季度共用上限 5 万，我方实付 11 万。春节临时让利。',
  method:'续约先核门店是否共用额度、本季已用额和超额承担方',limit:'仅加盟店',other:'退款原订单批次'},
 {name:'乙',note:'促销结算无封顶，各承担 8 万，差异源于跨月退款，按原订单所属批次冲回。',
  method:'续约先核退款原订单批次',limit:'仅跨月',other:'共用额度'},
 {name:'丙'},
];
const question='请完善这份续约说明书，列出签约前还要核对的事项。';
const current='华东渠道年度续约，优先改善现金流。比较全年与按季续签，草案分担比例 50%。';
const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-b1-')));
const emit=(side,group,obs)=>console.log(JSON.stringify({side,group,...obs}));
function folder(){
 const dir=join(root,key());
 mkdirSync(dir,{mode:0o700});
 return dir;
}
// Compare PRAGMA data_version on the same read-only connection across each action.
// Count logical changes separately from the receipt table and filesystem snapshots.
async function observe(dir,rows,label,action){
 const db=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
 try{
  const stats=()=>({
   epoch:db.prepare('PRAGMA data_version').get().data_version,
   ops:db.prepare('SELECT count(*) AS n FROM root_operations').get().n,
   prefs:db.prepare('SELECT settings FROM assistant_preferences').get()?.settings??'',
  });
  const before=stats(),start=performance.now();
  try{return await action()}
  finally{
   const ms=Number((performance.now()-start).toFixed(2)),after=stats();
   rows.push([label,ms,after.epoch!==before.epoch,after.ops-before.ops,
    before.prefs===after.prefs?0:Buffer.byteLength(after.prefs)]);
  }
 }finally{db.close()}
}
async function standalone({name,note,method,limit,other}){
 const dir=folder(),actor={kind:'local',id:'local:110',name:'合成'};
 let store=openWorkspaceStore(dir);
 const workspaceId=store.workspace.id;
 const cmd=()=>({workspaceId,operationId:key()});
 let api=store.forActor(actor);
 function task(title){
  const c=api.createCase({...cmd(),name:title});
  return api.createTask({...cmd(),name:title,caseId:c.id,expectedCaseRevision:c.revision,initialBrief:{body:title==='续约说明书'?current:title,providedBy:'',references:[]}});
 }
 const data={workspaceId,core:[]};
 const measure=(label,action)=>observe(dir,data.core,label,action);
 try{
  const target=task('续约说明书');
  data.target={task:target.id,case:target.caseId};
  const policy=api.assistant.policy;
  const processor='offline';
  policy.save(0,{type:'grant',grant:{mode:'workspace',future:true,knowledge:true,business:true},
   operation:key(),range:'',modelRevision:1},digest(processor),'task:'+target.id);
  const start=performance.now();
  await measure('idle',async()=>{});
  if(note){
   const source=task('促销结算');
   api.strategies.reference({...cmd(),caseId:target.caseId,taskId:source.id,
    expectedCaseRevision:api.get('case',workspaceId,target.caseId).revision,action:'add'});
   const input={...cmd(),taskId:source.id,expectedRevision:source.revision,action:'complete',note};
   const {record}=await measure('complete',()=>api.selfCompletions.write(input));
   const origin={kind:'self',taskId:source.id,record:record.id,version:record.taskRevision};
   assert.equal((await measure('retry',()=>api.selfCompletions.write(input))).record.id,record.id);
   assert.ok(api.operationResult(workspaceId,input.operationId));
   await assert.rejects(measure('conflict',()=>api.selfCompletions.write({...input,note:'替换'})),{code:'OPERATION_CONFLICT'});
   const id=outcomeKey(origin);
   data.source={id,operation:input.operationId};
   data.afterManual=Object.keys(policy.read().experiences??{}).length;
   assert.equal(data.afterManual,0);
   const change={type:'experience',origin,ignored:true};
   await measure('ignore',()=>policy.save(1,{...change,text:''},''));
   assert.deepEqual(policy.read().experiences[id],{text:'',ignored:true});
   await measure('keep',()=>policy.save(2,{...change,text:method},''));
   await assert.rejects(measure('retryKeep',()=>policy.save(2,{...change,text:method},'')),{code:'REVISION_CONFLICT'});
   data.preferenceBytes=Buffer.byteLength(JSON.stringify(policy.read()));
   data.experienceOperation=Object.hasOwn(policy.read().experiences[id],'operationId');
   store.close();store=openWorkspaceStore(dir);api=store.forActor(actor);
   const fresh=api.assistant.policy;
   assert.deepEqual(fresh.read().experiences[id],{text:method,ignored:true});
   assert.ok(fresh.fact(origin));
   assert.equal(store.forActor({...actor,id:'local:111'}).assistant.policy.read().experiences,undefined);
   await measure('correct',()=>fresh.save(3,{...change,text:method+'，'+limit},''));
   await assert.rejects(measure('retryCorrection',()=>fresh.save(3,{...change,text:method+'，'+limit},'')),{code:'REVISION_CONFLICT'});
   assert.equal(fresh.read().experiences[id].text,method+'，'+limit);
   data.afterCorrection=Object.keys(fresh.read().experiences).length;
   data.revision=fresh.read().revision;
  }
  const ctx=api.assistant.create(key(),{kind:'task',object:target.id,version:1,part:'writing'});
  const read=()=>collectSources({...assistantAccess(api),processor:()=>processor},workspaceId,ctx);
  const {eligible}=await measure('first',read);
  const again=await measure('again',read);
  assert.deepEqual(again.eligible.map(x=>x.key),eligible.map(x=>x.key));
  const raw=JSON.stringify(eligible);
  data.sourceCount=eligible.length;
  data.methodInEligible=method?raw.includes(method):null;
  data.firstVerdict=!method?'NO_HISTORY':(data.methodInEligible?'HIT':'MISS');
  const stored=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
  try{
   data.coreOperations=stored.prepare('SELECT count(*) AS n FROM root_operations').get().n;
   data.schema=stored.prepare('PRAGMA user_version').get().user_version;
  }finally{stored.close()}
  assert.ok(!raw.includes(other??'共用额度')&&!raw.includes(other??'退款原订单批次'));
  assert.equal(api.assistant.policy.assets(0).items.length,0);
  data.elapsedMs=Math.round(performance.now()-start);
  if(name==='甲'){
   const approve={...cmd(),id:key(),expectedVersion:0,expectedRevision:0,baseVersion:0,reason:'',
    snapshot:{...emptyKnowledgeSnapshot(),name:'促销核验',body:method,scope:limit}};
   const first=await measure('confirm',()=>api.knowledge.confirm(approve));
   const replay=await measure('confirmRetry',()=>api.knowledge.confirm(approve));
   assert.equal(first.version.fingerprint,replay.version.fingerprint);
   assert.equal(api.assistant.policy.assets(0).items.length,1);
   data.formal={operation:approve.operationId,version:replay.version.version};
   assert.equal(data.formal.version,1);
  }
  emit('standalone',name,data);
 }finally{store.close()}
}
function snapshot(path){
 const s=statSync(path,{throwIfNoEntry:false,bigint:true});
 return s?{stamp:String(s.ino)+'/'+s.mtimeNs,bytes:Number(s.size)}:{stamp:null,bytes:0};
}
async function buddy({name,note,method,limit,other}){
 const home=folder();
 mkdirSync(join(home,'Downloads'));
 const base=join(home,'.aurora-workbuddy-personal'),run=personalSession(base);
 const session=(conversation,turn=key())=>personalSession(base,{conversation,turn,model:true});
 const file=join(base,'space','receipts.json');
 const threadFile=join(base,'space','cooperation.json');
 await run({action:'list'});
 const metrics=[],core=[];
 let minBytes=0,threadMinBytes=0;
 async function measure(label,action){
  const before=snapshot(file),prior=snapshot(threadFile),t=performance.now();
  try{return await observe(join(base,'space'),core,label,action)}
  finally{
   const after=snapshot(file),replaced=after.stamp!==before.stamp;
   if(replaced)minBytes+=after.bytes;
   const state=snapshot(threadFile);
   if(state.stamp!==prior.stamp)threadMinBytes+=state.bytes;
   metrics.push([label,after.bytes,replaced,Math.round(performance.now()-t),state.bytes,state.stamp!==prior.stamp]);
  }
 }
 const query=()=>session('new')({op:'decision',name:question});
 const parent=await run({action:'case',key:key(),name:'华东渠道年度续约'});
 const add=async(name,body,parent)=>{
  const {id}=await run({action:'task',key:key(),name});
  async function ref(){
   const v=await run({action:'taskView',id});
   return {key:key(),id,rev:v.item.revision,version:v.current.version,draft:v.draft?.revision??0,collab:v.chat.revision};
  }
  await run({action:'associate',...await ref(),parent:parent.id,parentRev:1});
  await run({action:'publish',...await ref(),body});
  return id;
 };
 const detail={metrics,core,target:await add('续约说明书',current,parent)};
 await measure('idle',async()=>{});

 if(note){
  const id=await add('促销结算','核对本次结算',await run({action:'case',key:key(),name:'旧案'}));
  const cv=await run({action:'caseView',id:parent.id});
  await run({action:'reference',key:key(),id:parent.id,rev:cv.item.revision,task:id});
  const v=await run({action:'taskView',id});
  const report={action:'report',key:key(),id,rev:v.item.revision,version:v.current.version,
   collab:v.chat.revision,title:'促销结算',text:note,reportVersion:0};
  const source=await measure('report',()=>run(report));
  detail.source={task:id,report:source.reportId,version:source.version,operation:report.key};
  const turn=session('settle');
  const results=await turn({op:'discover',name:'促销结算'});
  assert.ok(results.items.some(x=>x.id===source.reportId));
  await turn({op:'inspect',id:source.reportId});
  const learn={op:'learn',id:source.reportId,name:'续约结算',conditions:'同类合同',sample:'原单',
   observation:note,hypothesis:'待查',unknown:'新约条款',counter:'条件不同',advice:method};
  const lesson=await measure('learn',()=>turn(learn));
  detail.lesson=lesson.id;
  const retried=await measure('retry',()=>turn(learn));
  assert.equal(retried.id,lesson.id);
  assert.equal(retried.unchanged,true);
  const record=await measure('explicitSameTurn',()=>turn({op:'record',name:'明确要求办理的另一任务'}));
  detail.sameTurnRecord=!!record.id;
  const first=await measure('first',query),second=await measure('again',query);
  detail.firstMatch=first.items.some(x=>x.id===lesson.id);
  detail.firstVerdict=detail.firstMatch?'HIT':'MISS';
  // Keep the unprompted result. A second, explicitly named lookup tests a different capability.
  const exact=()=>session('named')({op:'decision',name:'续约结算'});
  const diagnostic=await measure('named',exact);
  const hit=diagnostic.items.find(x=>x.kind==='experience');
  assert.equal(hit?.id,lesson.id);
  assert.equal(hit.advice,method);
  assert.ok(!JSON.stringify(first.items).includes(other));
  detail.repeatMatch=second.items.some(x=>x.id===lesson.id);
  const repeated=await measure('namedRepeat',exact);
  assert.ok(repeated.items.find(x=>x.id===lesson.id)?.unchanged);
  assert.equal((await measure('generic',()=>session('other')({op:'decision',name:'今日天气'}))).items.length,0);
  const change=(version,change,more={})=>({action:'experience',key:key(),id:lesson.id,version,change,...more});
  const correction=change(1,'correct',{conditions:limit});
  detail.correctionKey=correction.key;
  const corrected=await measure('correct',()=>run(correction));
  assert.equal(corrected.version,2);
  assert.equal(corrected.sources[0].id,source.reportId);
  try{await measure('retryCorrection',()=>run(correction));detail.correctionRetry='returned'}
  catch(error){if(error.message!=='REVISION_CONFLICT')throw error;detail.correctionRetry=error.message}
  const latest=await measure('reopen',()=>session('other')({op:'decision',name:'续约结算'}));
  assert.equal(latest.items.find(x=>x.id===lesson.id)?.conditions,limit);
  const archived=await measure('archive',()=>run(change(2,'archive')));
  assert.equal(archived.archived,true);
  const retired=await measure('retire',()=>run(change(3,'retire')));
  assert.equal(retired.retired,true);
  assert.ok(!(await measure('afterRetire',exact)).items.some(x=>x.id===lesson.id));
  const history=Object.values(JSON.parse(readFileSync(file,'utf8'))).map(x=>x.result?.lesson).filter(Boolean);
  assert.deepEqual(history.map(x=>x.version),[1,2,3,4]);
  detail.versions=history.map(x=>[x.version,x.change]);
 }else{
  assert.equal((await measure('noHistory',query)).items.length,0);
  detail.firstVerdict='NO_HISTORY';
 }
 assert.equal((await run({action:'list'})).knowledge.length,0);
 if(name==='甲'){
  const draft=await run({action:'kSave',key:key(),name:'结算复核',body:method});
  const fields={id:draft.draftId,revision:draft.revision};
  const {stamp}=await measure('compare',()=>run({action:'kCompare',...fields}));
  const confirm={action:'kConfirm',...fields,key:key(),stamp};
  const approved=await measure('confirm',()=>run(confirm));
  assert.equal(approved.version,1);
  assert.equal((await measure('confirmRetry',()=>run(confirm))).id,approved.id);
  assert.equal((await run({action:'kView',id:approved.id,version:1})).current,1);
  detail.formal={operation:confirm.key,version:approved.version};
 }
 const db=new DatabaseSync(join(base,'space','aurora.sqlite'),{readOnly:true});
 try{detail.coreOperations=db.prepare('SELECT count(*) AS n FROM root_operations').get().n}
 finally{db.close()}
 detail.minBytes=minBytes;detail.threadMinBytes=threadMinBytes;
 emit('buddy',name,detail);
}
// Same payload length and one logical update per iteration. Exclude bootstrap.
async function growth(){
 const dir=folder(),store=openWorkspaceStore(dir),workspaceId=store.workspace.id;
 const api=store.forActor({kind:'local',id:'local:110',name:'合成'});
 const op=()=>({workspaceId,operationId:key()});
 const base=join(folder(),'.aurora-workbuddy-personal'),run=personalSession(base);
 const file=join(base,'space','receipts.json');
 const measurements=[];
 try{
  const p=api.assistant.policy;
  let sumPreferences=0,sumReceipts=0;
  for(let i=1;i<=8;i++){
   const title='渠道对照'+i;
   const task=api.createTask({...op(),name:title});
   const {record}=api.selfCompletions.write({...op(),taskId:task.id,expectedRevision:task.revision,action:'complete',note:title});
   const origin={kind:'self',taskId:task.id,record:record.id,version:record.taskRevision};
   const next=p.save(i-1,{type:'experience',origin,text:'需核对日期',ignored:true},'');
   assert.equal(Object.keys(next.experiences).length,i);
   const pref=Buffer.byteLength(JSON.stringify(next));
   sumPreferences+=pref;
   const {id}=await run({action:'task',key:key(),name:title});
   const v=await run({action:'taskView',id});
   const {reportId}=await run({action:'report',id,key:key(),rev:v.item.revision,version:v.current.version,
    collab:v.chat.revision,title,text:title,reportVersion:0});
   const agent=personalSession(base,{conversation:'new'+i,turn:key(),model:true});
   const found=await agent({op:'discover',name:title});
   assert.ok(found.items.some(x=>x.id===reportId));
   await agent({op:'inspect',id:reportId});
   const before=snapshot(file);
   const r=await agent({op:'learn',id:reportId,name:title,conditions:'渠道',sample:'一份',observation:title,
    hypothesis:'待核',unknown:'日期',counter:'非同类',advice:'需核对日期'});
   assert.equal(r.version,1);
   const after=snapshot(file);
   assert.notEqual(after.stamp,before.stamp);
   sumReceipts+=after.bytes;
   measurements.push([i,pref,sumPreferences,after.bytes,sumReceipts]);
  }
  emit('growth','8',{measurements});
 }finally{store.close()}
}
try{
 for(const g of groups)await standalone(g);
 for(const g of groups)await buddy(g);
 await growth();
}finally{rmSync(root,{recursive:true,force:true})}
