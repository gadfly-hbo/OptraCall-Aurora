import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

function fixture(t){
 const pages=[];
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb-d-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 mkdirSync(join(home,'Downloads'));
 const base=join(home,'.aurora-workbuddy-personal'),run=personalSession(base,undefined,{open:url=>pages.push(url),check:()=>{}});
 const get=(action,id)=>run({action,id});
 const read=id=>get('taskView',id);
 const ref=async id=>{
  const v=await read(id);
  return {id,rev:v.item.revision,version:v.current.version,collab:v.chat.revision,draft:v.draft?.revision??0};
 };
 const cmd=async(action,id,a={})=>{const {draft,...v}=await ref(id);return run({action,key:key(),...v,...(action==='publish'?{draft}:{}),...a})};
 const group=async(action,id,a={})=>run({action,id,key:key(),rev:(await get('caseView',id)).item.revision,...a});
 const create=async(action,name)=>(await run({action,key:key(),name})).id;
 return {pages,home,base,run,cmd,get,group,create,read,ref};
}
async function begin(t){
 const f=fixture(t),id=await f.create('task','采购');
 await f.cmd('publish',id,{body:'比较到货价'});
 const send=(a={})=>f.cmd('submitLocal',id,{title:'到货价',text:'10100',...a});
 const page=async(d,decision='accepted',complete=false)=>{
  const k=key();
  const reply=await f.cmd('prepareDecision',id,{...d,key:k,decision,complete});
  assert.deepEqual(reply,{pending:true});
  const u=new URL(f.pages.at(-1));
  return async(action='confirm',note='',origin=u.origin)=>{
   const res=await fetch(u.origin+'/local',{method:'POST',headers:{origin,authorization:'Bearer '+u.hash.slice(1),'content-type':'application/json'},body:JSON.stringify({action,note})});
   if(!res.ok)throw Error('refused '+res.status);
   return res.json();
  };
 };
 return {...f,id,send,page};
}

test('U2 同名计划逐行恢复，保持正式要求，目标独立判断',async t=>{
 const f=fixture(t),id=await f.create('case','采购案'),view=()=>f.get('caseView',id);
 const g=await f.group('setGoal',id,{name:'成本',criterion:'不超预算'});
 const v=await view();
 assert.equal(v.goal.version,1);
 const request={action:'commitPlan',id,rev:v.item.revision,key:key(),formal:true,rows:['报价','交期'].map(body=>({line:key(),name:'核对',body}))};
 const result=await f.run(request);
 assert.equal(result.items.length,2);
 const resume=personalSession(f.base);
 assert.deepEqual(await resume(request),result);
 await assert.rejects(resume({...request,formal:false}),/CONFLICT/);
 const a=await view();
 assert.equal(a.tasks.length,2);
 assert.equal(a.judgements.length,0);
 await f.group('setGoal',id,{goalId:g.goalId,goalRev:1,name:'成本',criterion:'新标准'});
 assert.equal((await view()).goal.version,2);
 assert.deepEqual([(await f.read(result.items[0].id)).current.body,(await f.read(result.items[1].id)).current.body],['报价','交期']);
});
test('U6 已验收成果直接留经验，无虚构报告；正式发布仅走独立确认页',async t=>{
 const f=await begin(t),d=await f.send();
 const remember=async()=>f.run({action:'experienceFromReview',id:f.id,...d,reviewId:(await f.run({action:'delivery',id:f.id,...d})).current?.id,key:key(),body:'核运费'});
 await assert.rejects(remember());
 await (await f.page(d))();
 const exp=await remember();
 assert.deepEqual(await remember(),exp);
 assert.equal((await f.read(f.id)).reports.length,0);
 const arg={id:exp.draftId,revision:exp.revision};
 const {stamp,from}=await f.run({action:'kCompare',...arg});
 assert.equal(from.kind,'delivery');
 await assert.rejects(f.run({action:'kConfirm',...arg,key:key(),stamp}),/NOT_BOUND/);
});
test('U7 无授权或伪造授权不提供资料',async t=>{
 const f=await begin(t);
 const a={action:'previewRun',...await f.ref(f.id),selected:[]};
 const preview=await f.run(a);
 assert.equal(preview.body,'比较到货价');
 await assert.rejects(f.run({...a,action:'authorizeRun',stamp:preview.stamp,confirmed:true}));
 await assert.rejects(personalSession(f.base,{model:true,conversation:'other',turn:'two'})({op:'execute',mark:key()}));
});

async function confirm(pages){
 const u=new URL(pages.at(-1));
 const res=await fetch(u.origin+'/local',{method:'POST',headers:{origin:u.origin,authorization:'Bearer '+u.hash.slice(1),'content-type':'application/json'},body:JSON.stringify({action:'confirm',note:''})});
 assert.ok(res.ok);
}

test('U2 建单后定稿前中断，重开仅补第二项；本人判断不改任务',async t=>{
 const f=fixture(t),id=await f.create('case','采购'),view=()=>f.get('caseView',id);
 await f.group('setGoal',id,{name:'成本',criterion:'到货预算'});
 const a=await view(),{reviewWorkBuddySpace}=await import('../../src/server/workbuddy-runtime.ts');
 const keyPlan=key(),rows=['价格','交期'].map(body=>({line:key(),body,name:'同名'}));
 const root=join(f.base,'space'),path=join(root,'receipts.json'),log=JSON.parse(readFileSync(path)),s=reviewWorkBuddySpace(root).open();
 let interrupted=false;
 try{
  const r=await s.work({op:'commitPlan',key:keyPlan,id,rev:a.item.revision,rows,formal:true,personal:true},log,()=>{
   writeFileSync(path,JSON.stringify(log));
   if(!interrupted&&log[keyPlan].steps.length===4){interrupted=true;throw Error('interrupted')}
  });
  assert.equal(r.failed,2);assert.equal(r.items[1].done,false);
 }finally{await s.close()}
 const resume={action:'resumePlan',id,key:keyPlan};
 const both=await Promise.allSettled([personalSession(f.base)(resume),personalSession(f.base)(resume)]);
 assert.ok(both.some(x=>x.status==='fulfilled'));
 const result=await f.run(resume);assert.ok(result.items.every(x=>x.done));
 const b=await view();
 assert.equal(b.tasks.length,2);
 const judgement={id,key:key(),rev:b.item.revision,goalRev:b.goalRev,goalId:b.goal.id,version:b.goal.version,text:'仍待核实交期',conclusion:'undetermined'};
 await assert.rejects(f.run({action:'judgeGoal',...judgement}));
 await f.run({action:'prepareGoal',...judgement});await confirm(f.pages);
 assert.equal((await view()).judgements.length,1);
});

test('U6–7 旧单使用 V2，授权取用有记录；本人从验收原件修订 V3，旧单不换版',async t=>{
 const f=fixture(t),save=async data=>{
  const d=await f.run({action:'kSave',key:key(),name:'比较法',conditions:'采购',...data});
  const arg={id:d.draftId,revision:d.revision};
  const compare=()=>f.run({action:'kCompare',...arg});
  const check=await compare();
  if(data.from){
   await f.run({action:'prepareMethod',...arg,key:key(),stamp:check.stamp});
   await confirm(f.pages);
   return compare();
  }
  return f.run({action:'kConfirm',...arg,key:key(),stamp:check.stamp});
 };
 const one=await save({body:'先比价'}),two=await save({target:one,body:'统一含税口径'});
 const use=async v=>{
  const {id}=await f.run({action:'kTask',id:v.id,version:v.version,rev:v.rev,key:key(),name:'核价',purpose:'正式依据',range:{kind:'full'},body:'核预算'});
  await f.cmd('publish',id,{body:'核预算',memo:'禁止提供'});
  return id;
 };
 const id=await use(two);
 const v=await f.read(id);
 const host={conversation:'price',turn:'one',model:false};
 const panel=personalSession(f.base,host,{check(){},open:u=>f.pages.push(u)});
 const a={...await f.ref(id),selected:[v.current.materials[0].key],extra:'报价 100'};
 const {stamp}=await panel({...a,action:'previewRun'});
 await panel({...a,action:'authorizeRun',stamp});
 await assert.rejects(panel({action:'collectResult',id}));await confirm(f.pages);
 const {mark}=await panel({action:'collectResult',id});
 const model=personalSession(f.base,{...host,model:true,turn:'two'});
 await assert.rejects(personalSession(f.base,{model:true,turn:'two',conversation:'other'})({op:'execute',mark}));
 await assert.rejects(model({op:'read',id}));
 const packet=await model({op:'execute',mark});
 assert.match(JSON.stringify(packet),/统一含税口径/);
 assert.doesNotMatch(JSON.stringify(packet),/禁止提供/);
 await assert.rejects(model({op:'execute',mark}));
 for(const sample of ['差额\n+50','报价,"=1+1"','名称; @引用']){
  const retry=await model({op:'deliver',body:'含税 100',mark,sample});
  assert.equal(retry.saved,false);
  assert.match(retry.next,/正数不加.*deliver/);
  assert.deepEqual(await panel({action:'collectResult',id}),{waiting:true});
 }
 await model({op:'deliver',body:'含税 100',sample:'差额\n50\n-100',mark});
 await assert.rejects(model({op:'deliver',body:'重放',mark}));
 const result=await panel({action:'collectResult',id});
 assert.equal(result.file,'差额\n50\n-100');
 assert.equal((await f.read(id)).deliveries.length,0);
 const upload=key(),bytes=Buffer.from(result.file);
 await f.run({action:'chunk',key:upload,revision:0,body:bytes.toString('base64')});
 const d=await f.cmd('submitLocal',id,{key:upload,text:result.body,title:'核价',candidate:result.request,file:{name:'办理明细.csv',size:bytes.length}});
 await f.cmd('prepareDecision',id,{...d,decision:'accepted',complete:true});await confirm(f.pages);
 const ctx=await f.run({action:'delivery',id,...d});
 const from={kind:'delivery',taskId:id,...d,reviewId:ctx.current.id};
 const three=await save({target:two,body:'统一含税口径，补列运费和预算差额',from});
 assert.equal(three.version,3);
 const next=await use(three);
 assert.equal((await f.read(next)).current.materials[0].reference.version,3);
 assert.equal((await f.read(id)).current.materials[0].reference.version,2);
 const lookup=()=>f.run({action:'kView',id:three.id,version:3});
 assert.equal((await lookup()).supportCount,1);
 assert.equal((await lookup()).supportCount,1);
 assert.equal((await f.run({action:'kView',id:two.id,version:2})).runCount,1);
 await f.run({action:'kManage',id:three.id,key:key(),rev:three.rev,version:3,change:'retire',note:'停止'});
 await assert.rejects(use(three));
 const reference=(await f.read(next)).current.materials[0].reference;
 const group=await f.create('case','另案');
 await assert.rejects(f.group('commitPlan',group,{rows:[{line:key(),name:'禁止创建',body:'禁止引用',materials:[{reference,range:{kind:'full'}}]}]}));
 assert.equal((await f.get('caseView',group)).tasks.length,0);
 await assert.rejects(f.run({action:'material',reference,range:{kind:'full'}}));
 assert.ok(!(await f.run({action:'sources',kind:'knowledge',q:'',offset:0})).items.some(x=>x.reference.id===three.id));
 assert.equal((await f.run({action:'briefVersion',id:next,version:(await f.read(next)).current.version})).materials[0].body,null);
 await assert.rejects(f.cmd('preflight',next,{recipient:'测试',keys:[],date:''}));
 await assert.rejects(f.run({action:'previewRun',...await f.ref(next),selected:[]}));
});

test('U8 原样面板备注、已验收记录恢复与旧页拒写',async t=>{
 const f=fixture(t),id=await f.create('task','采购');
 const args={action:'publish',...await f.ref(id),key:key(),body:'标准',memo:'私有甲'};
 await f.run(args);
 await assert.rejects(f.run({...args,memo:'私有乙'}),/CONFLICT/);
 const d=await f.cmd('submitLocal',id,{title:'核价',text:'到货价'});
 await f.cmd('prepareDecision',id,{...d,decision:'accepted',complete:false});await confirm(f.pages);
 const {backup}=await f.run({action:'backup'});
 const {confirm:token}=await f.run({action:'preview',backup});
 await f.run({action:'restore',confirm:token});
 await assert.rejects(f.read(id),/STALE_VIEW/);
 const restored=personalSession(f.base);
 assert.equal((await restored({action:'taskView',id})).memo,'私有甲');
 assert.equal((await restored({action:'delivery',id,...d})).current.decision,'accepted');
});
test('U7 取消本机页可以重办，取消第二次不串回第一次',async t=>{
 const f=await begin(t),id=f.id,h={conversation:'cancel',turn:'first',model:false};
 const run=personalSession(f.base,h,{check(){},open:url=>f.pages.push(url)});
 const args={...await f.ref(id),selected:[]};
 const {stamp}=await run({...args,action:'previewRun'});
 const start=()=>run({...args,action:'authorizeRun',stamp});
 await start();
 const u=new URL(f.pages.at(-1));
 await fetch(u.origin+'/local',{method:'POST',headers:{origin:u.origin,authorization:'Bearer '+u.hash.slice(1),'content-type':'application/json'},body:'{"action":"close"}'});
 await start();await confirm(f.pages);
 const collect=()=>run({action:'collectResult',id});
 const {mark}=await collect(),ask=personalSession(f.base,{...h,model:true});
 await ask({op:'execute',mark});await ask({op:'deliver',mark,body:'此前结果'});
 assert.equal((await collect()).body,'此前结果');
 // Declining before consent never starts a replacement.
 await start();const decline=new URL(f.pages.at(-1));
 await assert.rejects(run({action:'approveRun',id,request:key()}),/NOT_BOUND/);
 await fetch(decline.origin+'/local',{method:'POST',headers:{origin:decline.origin,authorization:'Bearer '+decline.hash.slice(1),'content-type':'application/json'},body:'{"action":"close"}'});
 assert.equal((await run({...args,action:'inspectRun'})).state,'candidate');
 assert.equal((await collect()).body,'此前结果');
 // Repeat in the same authorized scope. A cancelled second run cannot return the first candidate.
 await start();await confirm(f.pages);
 await run({action:'cancelRun',id});
 await assert.rejects(collect());
 await start();await confirm(f.pages);
 const retry=await collect();
 await ask({op:'execute',mark:retry.mark});await ask({op:'deliver',mark:retry.mark,body:'修正结果'});
 assert.equal((await collect()).body,'修正结果');
 await f.cmd('publish',id,{body:'新要求'});
 assert.equal((await collect()).stale,true);
 const next={...await f.ref(id),selected:[]};
 const updated=await run({...next,action:'previewRun'});
 await assert.rejects(run({...next,action:'authorizeRun',stamp:updated.stamp}),/NEW_CONVERSATION/);
 const fresh=personalSession(f.base,{...h,conversation:'fresh'},{check(){},open:url=>f.pages.push(url)});
 const {stamp:freshStamp}=await fresh({...next,action:'previewRun'});
 await fresh({...next,action:'authorizeRun',stamp:freshStamp});
 await confirm(f.pages);
 await fresh({action:'cancelRun',id});
 await assert.rejects(fresh({action:'collectResult',id}));
});
