// D06 local evidence only. Calls real Core and connector commands. Scripted
// selections and corrections don't measure model quality or user acceptance.
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openWorkspaceStore} from '../../../src/server/storage.ts';
import {assistantAccess} from '../../../src/server/assistant-tools.ts';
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
const result=(side,n,rows)=>{
 const materials=JSON.stringify(rows);
 const event={side,n,title:title(n),candidates:rows.length,method:materials.includes(rule),boundary:materials.includes(limit),amount:materials.includes('180 元')};
 console.log(JSON.stringify(event));
 if(n===1||n>=16&&n<=23)assert.equal(event.candidates,0);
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
 let method,amount;
 try{
  for(let n=1;n<=30;n++){
   if(n===20){store.close();store=openWorkspaceStore(dir);api=store.forActor(actor)}
   const c=api.createCase({...op(),name:title(n)});
   if(n===1)api.assistant.policy.save(0,{type:'grant',grant:{mode:'workspace',business:true,knowledge:true,future:true},
    operation:key(),range:'',modelRevision:1},digest('local'),'case:'+c.id);
   const thread=api.assistant.create(key(),{kind:'case',object:c.id,version:1});
   const ctx=await collectSources({...assistantAccess(api),processor:()=>'local'},w,thread);
   ctx.verifyAccess();
   result('standalone',n,ctx.eligible.filter(x=>x.key.startsWith('memory:')));
   if(n===2){method=decide(c.id,rule,'独立协议');amount=decide(c.id,old,'结算表')}
   if(n===3)api.caseRecords.write({...base(method.caseId),action:'correct',recordId:method.id,expectedVersion:1,
    content:rule,detail:limit,person:method.person,factAt:method.factAt,reason:'协议范围'});
   if(n===24)assert.equal(api.caseRecords.view(w,amount.caseId).records.filter(x=>x.id===amount.id).length,1);
   if(n===25)api.caseRecords.write({...base(amount.caseId),action:'withdraw',recordId:amount.id,expectedVersion:1,reason:'财务撤回'});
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
  return {...await write(),write};
 }
 let method,amount;
 for(let n=1;n<=30;n++){
  if(n===20)app=personalSession(base);
  await app({action:'case',key:key(),name:title(n)});
  const answer=await agent()({op:'decision',name:title(n)});
  result('buddy',n,answer.items);
  if(n===2){method=await learn('渠道续约协议',rule);amount=await learn('渠道结算单',old)}
  if(n===3)await app({action:'experience',key:key(),id:method.id,version:1,change:'correct',conditions:limit});
  if(n===24)assert.equal((await amount.write()).id,amount.id);
  if(n===25)await app({action:'experience',key:key(),id:amount.id,version:1,change:'retire'});
 }
 const items=(await app({action:'list'})).knowledge;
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
