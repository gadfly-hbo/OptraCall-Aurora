import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';
import {fixture,journey,note} from './workbuddy2-e-fixture.mjs';

test('续补 X11-W.04 · 更正后从新版本回查旧版交接，重入不重复',async t=>{
 const {agent,k,exp,cmd,run,read,view}=await journey(t);
 await agent('discover',{name:'地铁口客流'});
 const {id}=await agent('reuse',{id:k.id,experience:exp.id,name:'异地选址',body:'工作日抽样'});
 await cmd('publish',id,{body:'工作日抽样'});
 const prep={keys:[],recipient:'试点组',date:'2027-02-01'};
 const {stamp}=await cmd('preflight',id,prep);
 const {handoff}=await cmd('prepare',id,{...prep,stamp});
 await cmd('fact',id,{handoff,kind:'sent',evidence:'隔离模拟'});
 const before=await read(id);
 const change={action:'experience',key:key(),id:exp.id,version:1,change:'correct',conditions:'仅试营'};
 const updated=await run(change);
 assert.equal((await run(change)).unchanged,true);
 assert.equal(updated.version,2);
 const now=await view(updated),old=await view(exp);
 assert.equal(now.history.versions.length,2);
 assert.equal(now.links.length,0);
 assert.deepEqual(now.priorHandoffs,[{id,version:before.current.version,lessonVersion:1,handoff,facts:['sent']}]);
 assert.equal(old.links.find(l=>!l.draft).handoffs[0].id,handoff);
 assert.deepEqual((await read(id)).chat.handoffs,before.chat.handoffs);
 assert.deepEqual((await run({action:'briefVersion',id,version:before.current.version})).background,{id:exp.id,version:1});
 await assert.rejects(cmd('preflight',id,prep));
});

test('续补 X14-W.02 · 删除与重试、同源复刻、旧档恢复和独立依据',async t=>{
 const {run,agent,exp,learn,k,view,id,from,ref,create,cmd}=await journey(t);
 const backup=await run({action:'backup'});
 const erase={action:'experience',key:key(),id:exp.id,version:1,change:'delete',relearn:'prevent'};
 await assert.rejects(agent('learn',{experience:exp.id,change:'delete'}));
 await assert.rejects(run({...erase,relearn:undefined}));
 assert.equal((await run(erase)).deleted,true);
 assert.equal((await run(erase)).deleted,true);
 await assert.rejects(run({...erase,relearn:'allow'}));
 await assert.rejects(view(exp));
 await assert.rejects(learn());
 await assert.rejects(run({action:'preview',backup:backup.backup}));
 assert.equal((await view(k)).version,3);
 assert.equal((await run({action:'reportView',id,reportId:from.reportId,version:1})).text,'晚高峰两个时段观察进店少');
 for(const copy of [true,false]){
  const id=await create('task','地铁口复盘');
  await cmd('publish',id,{body:'独立复查'});
  const {draft,...task}=await ref(id);
  const r=await run({action:'report',...task,key:key(),title:'地铁口复盘',text:copy?'晚高峰两个时段观察进店少':'周末独立采样进店少',reportVersion:0});
  await agent('discover',{name:'地铁口复盘'},id);
  await agent('inspect',{id:r.reportId},id);
  const again=agent('learn',{id:r.reportId,...note,name:'地铁口另一个名称'},id);
  if(copy)await assert.rejects(again);
  else assert.ok((await again).id);
 }
});
test('续补 X14-W.02 · 本人允许重学不暗存限制，恢复当前档仍无旧文',async t=>{
 const {base,exp,run,learn,agent,from}=await journey(t);
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'delete',relearn:'allow'});
 await assert.rejects(learn());
 await agent('inspect',{id:from.reportId});
 assert.notEqual((await learn()).id,exp.id);
 const now=await run({action:'backup'});
 const ready=await run({action:'preview',backup:now.backup});
 assert.ok((await run({action:'restore',confirm:ready.confirm})).restored);
 await assert.rejects(personalSession(base)({action:'kView',id:exp.id,version:1}));
});

test('续补 X14-W.02 · 可信本人决定一次办理，模型不能签发或扩大删除',async t=>{
 const {base,exp,view}=await journey(t);
 const conversation=key(),turn=key(),host={conversation,turn,model:true};
 const control={conversation,turn,operation:key(),id:exp.id,version:1,change:'delete',relearn:'prevent'};
 const request={op:'learn',experience:exp.id};
 await assert.rejects(personalSession(base,host)({...request,control}));
 const agent=personalSession(base,{...host,control});
 await assert.rejects(agent({...request,relearn:'allow'}));
 assert.ok((await view(exp)).experience);
 assert.equal((await agent(request)).deleted,true);
 assert.equal((await agent(request)).deleted,true);
 await assert.rejects(view(exp));
});

test('续补 X38-W · 拒绝正式化后同轮和另会话不劝说，原经验、权限和正式版独立',async t=>{
 const {exp,run,view,k,discover,agent,base,learn}=await journey(t);
 const before=await view(k);
 const decline={action:'experience',key:key(),id:exp.id,version:exp.version,change:'declineFormal'};
 await assert.rejects(agent('learn',{experience:exp.id,change:'declineFormal'}));
 await run(decline);await run(decline);
 assert.equal((await view(exp)).declinedFormal,true);
 assert.equal((await view(exp)).current,exp.version);
 assert.equal((await learn()).id,exp.id);
 for(const c of ['one','other']){
  const item=(await discover(c)).items.find(x=>x.id===exp.id);
  assert.match(item.formal,/不再建议/);
  assert.match((await discover(c)).items.find(x=>x.id===exp.id).formal,/不再建议/);
 }
 await personalSession(base,{conversation:'one',turn:'p',model:false})({action:'assist',op:'exclude',id:exp.id});
 assert.ok(!(await discover()).items.some(x=>x.id===exp.id));
 assert.deepEqual((await view(k)).snapshot,before.snapshot);
});

test('续补 X39-W · 本人放弃本次整理，重开恢复原稿，迟到不能覆盖，另一次仍可继续',async t=>{
 const {base,agent,k,exp,from,run,view}=await journey(t);
 const panel=(op,data,c='one')=>personalSession(base,{conversation:c,turn:'panel',model:false})({action:'assist',op,...data});
 const d=await run({action:'kSave',key:key(),name:'标准',body:'本人原稿',from,experience:exp,target:k});
 const ref={id:d.draftId,revision:d.revision};
 const a=await panel('organize',ref);
 const read=await agent('outline',a,'one','early');
 assert.equal(read.body,'本人原稿');
 await assert.rejects(agent('discardOrganize',{...a,...ref}));
 await assert.rejects(panel('discardOrganize',{...a,...ref},'other'));
 await assert.rejects(panel('discardOrganize',{...a,...ref,revision:ref.revision+1}));
 for(let i=0;i<2;i++)assert.equal((await panel('discardOrganize',{...a,...ref})).discarded,true);
 await assert.rejects(agent('organize',{...a,body:'迟到替换'},'one','early'));
 const opened=await personalSession(base)({action:'kDraft',...ref});
 assert.equal(opened.snapshot.body,'本人原稿');assert.ok(!opened.confirmed);
 assert.equal((await view(k)).current,3);
 const b=await panel('organize',ref);
 assert.equal((await agent('outline',b,'one','later')).body,'本人原稿');
 assert.ok((await agent('organize',{...b,body:'新的整理稿'},'one','later')).draft);
 assert.equal((await view(k)).current,3);
});

test('续补 B5-02 · 插件无关联异词时由 Agent 自选经验目录，不放宽排除、原件或停用',async t=>{
 const {agent,run,exp,base,from}=await journey(t);
 const search=(name,conversation='one')=>agent('discover',{name},conversation);
 const miss=await search('如何改善铺位判断');
 assert.equal(miss.items.some(x=>x.id===exp.id),false);
 const found=await search('@experience');
 assert.equal(found.items.find(x=>x.id===exp.id).counter,note.counter);
 assert.ok(found.items.every(x=>x.kind==='experience'));
 assert.match(found.next,/线索/);
 const detail=await agent('inspect',{id:exp.id});
 assert.equal(JSON.parse(detail.body).unknown,note.unknown);
 const panel=personalSession(base,{conversation:'one',turn:'panel',model:false});
 await panel({action:'assist',op:'exclude',id:from.reportId});
 assert.equal((await search('@experience')).items.length,0);
 await assert.rejects(agent('inspect',{id:exp.id}));
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'retire'});
 assert.equal((await search('@experience','fresh')).items.length,0);
});

test('续补复核 X14 copied case feedback',async t=>{
 const {run,create,group,base}=fixture(t);
 async function again(n){
  const id=await create('case','加盟退款试点'+n);
  await group('feedback',id,{text:'一家店退款到账，其他门店未核',detail:'合成现场记录'});
  const {records}=await run({action:'caseView',id});
  const record=records[0], agent=personalSession(base,{model:true,conversation:key(),turn:key()});
  await agent({op:'discover',name:'退款'});
  await agent({op:'inspect',id:record.id});
  return agent({op:'learn',id:record.id,name:'退款进展'+n,observation:'一家店到账',unknown:'其他门店是否到账'});
 }
 const exp=await again('甲');
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'delete',relearn:'prevent'});
 await assert.rejects(again('乙'));
});
test('续补复核 X14 pre-delete inspection revived via late learn when relearn allowed',async t=>{
 const {run,exp,agent,from}=await journey(t);
 const c='before',turn=key();
 await agent('discover',{name:'地铁口'},c,turn);
 await agent('inspect',{id:from.reportId},c,turn);
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'delete',relearn:'allow'});
 await assert.rejects(agent('learn',{id:from.reportId,...note},c,turn));
 // A fresh turn in the same conversation must not reauthorize the stale one.
 const fresh=key();
 await agent('inspect',{id:from.reportId},c,fresh);
 await assert.rejects(agent('learn',{id:from.reportId,...note},c,turn),/STALE_VIEW/);
 assert.notEqual((await agent('learn',{id:from.reportId,...note},c,fresh)).id,exp.id);
});
test('续补复核 X38-W archive/unarchive does not erase refusal',async t=>{
 const {exp,run,view,agent}=await journey(t);
 for(const [change,version] of [['declineFormal',1],['archive',1],['unarchive',2]])
  await run({action:'experience',id:exp.id,version,key:key(),change});
 assert.match((await agent('discover',{name:'@experience'})).items.find(x=>x.id===exp.id).formal,/不再建议/);
 assert.equal((await view({...exp,version:3})).declinedFormal,true);
});
test('续补复核 X39-W after incoming organized text',async t=>{
 const {agent,k,exp,from,run,base}=await journey(t);
 const d=await run({action:'kSave',key:key(),name:'标准',body:'本人原稿',from,experience:exp,target:k});
 const ref={id:d.draftId,revision:d.revision};
 const panel=(op,data)=>personalSession(base,{conversation:'one',turn:'panel',model:false})({action:'assist',op,...data});
 const a=await panel('organize',ref);await agent('outline',a,'one','early');
 await agent('organize',{...a,body:'整理回填'},'one','early');
 const active={id:ref.id,revision:ref.revision+1};
 assert.equal((await run({action:'kDraft',...active})).snapshot.body,'整理回填');
 const undo=()=>panel('discardOrganize',{...a,...ref});
 const result=await undo();
 assert.deepEqual(await undo(),result);
 assert.equal(result.revision,active.revision+1);
 const restored={id:ref.id,revision:result.revision};
 assert.equal((await run({action:'kDraft',...restored})).snapshot.body,'本人原稿');
 const b=await panel('organize',restored);await agent('outline',b,'one','later');
 await agent('organize',{...b,body:'第二次整理'},'one','later');
 const edit=await run({action:'kSave',key:key(),draftId:ref.id,revision:result.revision+1,name:'标准',body:'本人另写'});
 await assert.rejects(panel('discardOrganize',{...b,...restored}));
 assert.equal((await run({action:'kDraft',id:ref.id,revision:edit.revision})).snapshot.body,'本人另写');
});
test('续补复核 X14 older report duplicate',async t=>{
 const {run,base,create,cmd,ref}=fixture(t);
 async function add(name){
  const id=await create('task',name);
  await cmd('publish',id,{body:'独立复查'});
  const {draft,...task}=await ref(id);
  const r=await run({action:'report',...task,key:key(),title:name,text:'晚高峰两个时段观察进店少',reportVersion:0});
  return {id,reportId:r.reportId};
 }
 const old=await add('地铁口复盘原文');
 const {openCoreStore}=await import('../../src/server/core-storage.ts');
 const {userInfo}=await import('node:os');
 const s=openCoreStore(join(base,'space')),id=key();
 try{
  const c=s.forActor({kind:'local',id:'local:'+userInfo().uid,name:userInfo().username});
  const at=new Date().toISOString();
  const lesson={...note,id,version:1,archived:false,retired:false,change:'提炼',at,sources:[{taskId:old.id,id:old.reportId,version:1,title:'地铁口复盘原文',start:0,end:12,incomplete:false}]};
  c.memory.save(s.workspace.id,key(),{id,expected:0,taskId:old.id,kind:'situation',text:lesson.name,lesson,at});
 }finally{s.close()}
 assert.equal((await run({action:'kView',id,version:1})).name,note.name);
 assert.equal((await run({action:'experience',key:key(),id,version:1,change:'delete',relearn:'prevent'})).deleted,true);
 const copy=await add('改名地铁口复盘');
 const agent=personalSession(base,{conversation:key(),turn:key(),model:true});
 await agent({op:'discover',name:'地铁口'});
 await agent({op:'inspect',id:copy.reportId});
 await assert.rejects(agent({op:'learn',id:copy.reportId,...note}));
});

test('深化 1 · 仅补反例保留本人条件、历史假设和问题，不要求重填',async t=>{
 const {exp,agent,run,from,view,discover}=await journey(t);
 const v=await run({action:'experience',key:key(),id:exp.id,version:1,change:'correct',conditions:'仅加盟店'});
 await discover('next','地铁口');
 await agent('inspect',{id:from.reportId},'next');
 const args={id:from.reportId,experience:v.id,counter:'活动日并非换乘客流'};
 const out=await agent('learn',args,'next');
 const updated=await view(out);
 for(const k of ['name','conditions','sample','observation','hypothesis','unknown','advice'])assert.equal(updated[k],v[k]);
 assert.equal(updated.counter,args.counter);assert.equal((await view(v)).counter,note.counter);
 assert.equal((await agent('learn',args,'next')).version,out.version);
});

test('深化 2 · 插件本轮排除只影响指定原件与派生，跨轮不需要面板恢复',async t=>{
 const {agent,from,k,exp}=await journey(t);
 const turn=key(),c='one';
 await agent('exclude',{id:from.reportId,scope:'turn'},c,turn);
 await assert.rejects(agent('inspect',{id:from.reportId},c,turn));
 await assert.rejects(agent('inspect',{id:exp.id},c,turn));
 assert.ok((await agent('inspect',{id:k.id},c,turn)).body);
 assert.ok((await agent('inspect',{id:from.reportId,reason:'另一个问题'},c,key())).body);
 await assert.rejects(agent('inspect',{id:from.reportId},c,turn));
});

for(const detail of ['合同明定只能同期上线','两个月可试点，仍选同步推广'])test('深化 3 · E02–04 新工作保留本人选择与理由，未选不算失败 '+detail,async t=>{
 const {create,group,base,run}=fixture(t),c=await create('case','新城推广');
 await group('decision',c,{text:'同步推广，暂不试点',detail});
 const record=(await run({action:'caseView',id:c})).records[0];
 const agent=personalSession(base,{conversation:key(),turn:key(),model:true});
 await agent({op:'discover',name:'推广'});await agent({op:'inspect',id:record.id});
 const lesson=await agent({op:'learn',id:record.id,name:'推广比较',observation:'同步推广',unknown:'各渠道转化待观察'});
 const later=personalSession(base,{conversation:key(),turn:key(),model:true});
 const x=(await later({op:'decision',name:'推广'})).items.find(x=>x.id===lesson.id);
 assert.equal(x.choice,'同步推广，暂不试点');assert.equal(x.reason,detail);
 const data=JSON.parse((await later({op:'inspect',id:lesson.id})).body);
 assert.deepEqual(data.decisions,[{caseId:c,id:record.id,version:1,choice:x.choice,reason:detail}]);
 assert.equal((await run({action:'list'})).tasks.length,0);
});

test('深化 3 · B05 三城条件、相反观察和新目标同时可查，不推定长期选择',async t=>{
 const {group,create,run,base}=fixture(t);
 const cities=[['无锡','长租看转化','工作日未知'],['苏州','进店率低','仅周末样本'],['杭州','进店率高','活动日']];
 for(const [city,text,detail] of cities){
  const id=await create('case',city+'铺位评估');
  await group('feedback',id,{text,detail});
  const record=(await run({action:'caseView',id})).records[0];
  const agent=personalSession(base,{conversation:key(),turn:key(),model:true});
  await agent({op:'discover',name:city});await agent({op:'inspect',id:record.id});
  await agent({op:'learn',name:city+'铺位评估',id:record.id,conditions:detail,observation:text});
 }
 const c=await create('case','无锡铺位评估');
 await group('decision',c,{text:'周末快闪，优先曝光',detail:'愿承担试营成本'});
 const record=(await run({action:'caseView',id:c})).records[0];
 const agent=personalSession(base,{conversation:key(),turn:key(),model:true});
 await agent({op:'discover',name:'快闪'});await agent({op:'inspect',id:record.id});
 await agent({op:'learn',id:record.id,name:'无锡铺位评估',observation:record.content});
 const {items}=await personalSession(base,{conversation:key(),turn:key(),model:true})({op:'decision',name:'铺位评估'});
 for(const [,text,detail] of cities)assert.ok(items.some(v=>v.observation===text&&v.conditions===detail));
 assert.ok(items.some(v=>v.choice===record.content&&v.reason===record.detail));
 assert.equal((await run({action:'list'})).tasks.length,0);
});

test('深化 3 · E02 只拟稿、原说明书已有要求和模拟发送分别回看',async t=>{
 const {agent,exp,k,view,create,cmd}=await journey(t);
 await agent('discover',{name:'地铁口客流'});
 const proposal=await agent('reuse',{id:k.id,experience:exp.id,name:'待议',body:note.advice});
 const id=await create('task','已有要求');
 await cmd('publish',id,{body:'原来就要'+note.advice});
 await cmd('publish',id,{body:'本期继续'+note.advice,background:exp});
 const prep={keys:[],recipient:'试点组',date:'2027-02-01'};
 const {stamp}=await cmd('preflight',id,prep);
 const {handoff}=await cmd('prepare',id,{...prep,stamp});
 await cmd('fact',id,{handoff,kind:'sent',evidence:'隔离模拟'});
 const links=(await view(exp)).links;
 assert.equal(links.find(x=>x.id===proposal.id).effect,'draftOnly');
 const used=links.find(x=>x.id===id&&!x.draft);
 assert.equal(used.effect,'existingText');assert.equal(used.businessEffect,'unknown');
 assert.deepEqual(used.handoffs[0].facts,['sent']);assert.deepEqual(used.deliveries,[]);
});
test('深化 3 · E03 旧案因窗口未选，换到两个月时可回查，不能判失败',async t=>{
 const {create,run,group,base}=fixture(t),c=await create('case','推广比较');
 await group('decision',c,{text:'先同步推广，未选分批试点',detail:'四周试点，当时仅两周'});
 const r=(await run({action:'caseView',id:c})).records[0],agent=personalSession(base,{conversation:key(),turn:key(),model:true});
 await agent({op:'discover',name:'试点'});await agent({op:'inspect',id:r.id});
 await agent({op:'learn',id:r.id,name:'推广方案',conditions:r.detail,unknown:'分批试点成效未验证'});
 for(const window of ['两周','两个月']){
  const x=await personalSession(base,{conversation:key(),turn:key(),model:true})({op:'decision',name:window+'比较这次推广方案'});
  assert.ok(x.items.some(v=>v.choice===r.content&&v.reason===r.detail&&v.unknown==='分批试点成效未验证'));
 }
});

test('深化 4 · 仅对本人明确指定的 Case 阻止后续新依据学习，独立案旧轮可继续',async t=>{
 const {run,base,create,group}=fixture(t);
 async function evidence(c,text){
  await group('feedback',c,{text,detail:'门店回款'});
  const r=(await run({action:'caseView',id:c})).records.find(r=>r.content===text);
  const agent=personalSession(base,{conversation:key(),turn:key(),model:true});
  await agent({op:'discover',name:text});await agent({op:'inspect',id:r.id});
  return ()=>agent({op:'learn',name:text,id:r.id,observation:text});
 }
 const c=await create('case','门店甲'),d=await create('case','门店乙');
 const x=await (await evidence(c,'一店待到账'))();
 const independent=await evidence(d,'其他店铺已收到');
 const del={action:'experience',key:key(),id:x.id,version:1,change:'delete',relearn:'case'};
 await run(del);await run(del);
 await assert.rejects((await evidence(c,'门店甲新回款已核对'))());
 assert.ok((await independent()).id);
 assert.equal((await run({action:'caseView',id:c})).records.length,2);
});

test('深化 4 · A04 换工作只允许独立核对方法，原报告标题和金额不出现',async t=>{
 const {agent,base,run,create,group,from,exp}=await journey(t);
 const c=await create('case','统一核对办法');
 await group('feedback',c,{text:'核对各店是否共用季度额度',detail:'不带个案金额'});
 const r=(await run({action:'caseView',id:c})).records[0];
 await agent('discover',{name:'季度额度'});await agent('inspect',{id:r.id});
 const method=await agent('learn',{id:r.id,name:'渠道结算方法',advice:r.content});
 const later=personalSession(base,{conversation:'one',turn:key(),model:true});
 await later({op:'exclude',id:from.reportId,scope:'turn'});
 const view=await later({op:'decision',name:'渠道结算'});
 assert.ok(view.items.some(x=>x.id===method.id&&x.advice===r.content));
 const read=await later({op:'inspect',id:method.id});
 assert.doesNotMatch(JSON.stringify([view,read]),/地铁口|两个时段|换乘/);
 await assert.rejects(later({op:'inspect',id:exp.id}));
});

test('深化 5 · C01 本人委托年度约定免建案，精确回执、临时不用、过期和停用',async t=>{
 const {run,base}=fixture(t),quote='今年新城试营看覆盖，续约看净收入',year=new Date().getFullYear();
 const agreement={operation:key(),year,quote},turn=key(),conversation=key();
 const bind=(fields={},id=turn)=>personalSession(base,{conversation,turn:id,model:true,resolveDelegation:b=>({...b,...fields})});
 const query=name=>personalSession(base,{conversation:key(),turn:key(),model:true})({op:'decision',name});
 const learn={op:'learn'};
 await assert.rejects(bind({},key())({...learn,agreement}));
 await assert.rejects(bind({agreement:{...agreement,year:year-1}},key())(learn));
 assert.equal((await bind({agreement,memory:'read'},key())(learn)).saved,false);
 await assert.rejects(bind({agreement})({...learn,name:'伪造'}));
 const x=await bind({agreement})(learn);
 assert.equal(x.version,1);
 assert.equal((await bind({agreement})(learn)).id,x.id);
 await assert.rejects(bind({})(learn));
 const desk=await run({action:'list'});
 assert.equal(desk.tasks.length,0);assert.equal(desk.cases.length,0);assert.equal(desk.knowledge.length,0);
 const detail=await run({action:'kView',id:x.id,version:x.version});
 assert.equal(detail.agreementYear,year);assert.deepEqual(detail.sources,[]);
 for(const q of ['新城试营','续约'])assert.ok((await query(q)).items.some(i=>i.advice===quote&&i.id===x.id));
 assert.equal((await bind({memory:'off'},key())({op:'decision',name:'续约'})).saved,false);
 assert.ok((await query('续约')).items.length);
 t.mock.timers.enable({apis:['Date'],now:new Date(year+1,0,1)});
 assert.equal((await query('续约')).items.length,0);t.mock.timers.reset();
 await run({action:'experience',key:key(),...x,change:'retire'});
 assert.equal((await query('续约')).items.length,0);
});
test('深化 5 · C04 旧依据停用，重入拦住依赖交接，未增任务或发出，其他工作照常',async t=>{
 const {agent,k,exp,cmd,run,read,base}=await journey(t);
 await agent('discover',{name:'地铁口客流'});
 const {id}=await agent('reuse',{id:k.id,experience:exp.id,name:'次日待签协议',body:'按旧客流估算'});
 await cmd('publish',id,{body:'按旧客流估算'});
 const prep={keys:[],recipient:'试点组',date:'2027-02-01'};
 const {stamp}=await cmd('preflight',id,prep),before=await run({action:'list'});
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'retire'});
 await assert.rejects(cmd('prepare',id,{...prep,stamp}));
 await assert.rejects(cmd('preflight',id,prep));
 assert.equal((await read(id)).chat.handoffs.length,0);
 assert.equal((await run({action:'list'})).tasks.length,before.tasks.length);
 assert.ok((await personalSession(base,{conversation:key(),turn:key(),model:true})({op:'decision',name:'地铁口'})).items.some(i=>i.id===k.id));
});

test('深化 5 · X08 X16 X20 X50 WorkBuddy 跨会话咨询一次取材，通用跳过，草稿不生效',async t=>{
 const {base,run,group,create}=fixture(t),c=await create('case','调拨模拟');
 await group('decision',c,{text:'等于及低于阈值均不标记，其他处置未知',detail:'本次在东仓模拟，建议未交接'});
 const r=(await run({action:'caseView',id:c})).records[0],a=personalSession(base,{conversation:key(),turn:key(),model:true});
 await a({op:'discover',name:'调拨模拟'});await a({op:'inspect',id:r.id});
 await a({op:'learn',id:r.id,name:'调拨模拟',observation:r.content,conditions:r.detail});
 const {personalConnector}=await import('../../src/server/workbuddy-personal.ts');
 const {PassThrough}=await import('node:stream');
 const {once}=await import('node:events');

 const input=new PassThrough(),output=new PassThrough();
 let hits=0;
 const done=personalConnector(base,input,output,undefined,()=>{
  hits++;
 });
 t.after(async()=>{input.end();await done});
 let seq=0;
 const invoke=async(method,params)=>{
  const id=++seq,answer=once(output,'data');
  input.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  const result=JSON.parse((await answer)[0].toString());
  assert.equal(result.id,id);assert.equal(result.error,undefined);return result.result;
 };
 await invoke('initialize',{protocolVersion:'2025-06-18',capabilities:{extensions:{'io.modelcontextprotocol/ui':{}}},clientInfo:{name:'隔离',version:'1'}});
 input.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
 const meta={'workbuddy.ai/conversationId':key(),'workbuddy.ai/requestId':key()};
 const call=async scope=>JSON.parse((await invoke('tools/call',{name:'aurora_decision',
  arguments:{scope,topic:'调拨模拟'},_meta:meta})).content[0].text);
 const g=await call('general');
 assert.deepEqual(g.items,[]);assert.equal(g.skipped,true);assert.equal(hits,0);
 const x=await call('personal');
 assert.equal(hits,1);assert.ok(x.items.some(v=>v.reason===r.detail&&v.choice===r.content&&v.caseOnly===c));
 const {draftId:id,revision}=await run({action:'kSave',key:key(),name:'调拨意见',body:'适用范围未定'});
 await assert.rejects(run({action:'kConfirm',id,revision,key:key()}));
 assert.ok((await run({action:'kCompare',id,revision})).stamp);
 assert.equal((await run({action:'list'})).tasks.length,0);
});

test('深化 6 · 长会话新增读轮只追加指纹，重复零写，完整恢复栅栏，截断不放行',async t=>{
 const {base}=fixture(t),conversation=key();
 const {statSync,appendFileSync,writeFileSync}=await import('node:fs');
 const {recoveryTurns}=await import('../../src/server/workbuddy-personal-agent.ts');
 const dir=join(base,'space'),snapshot=join(dir,'cooperation.json'),journal=join(dir,'turns.sqlite');
 const read=turn=>personalSession(base,{conversation,turn,model:true})({op:'search',name:'指定店铺'});
 const first=key();await read(first);
 const stat=()=>statSync(snapshot,{bigint:true}),original=stat();
 const bytes=()=>statSync(journal).size;
 const start=bytes();
 for(let i=0;i<32;i++)await read(key());
 const stamp=statSync(journal,{bigint:true}).mtimeNs;
 await read(first);
 assert.equal(statSync(journal,{bigint:true}).mtimeNs,stamp);
 assert.equal(stat().ino,original.ino);
 assert.equal(stat().mtimeNs,original.mtimeNs);
 const {DatabaseSync}=await import('node:sqlite');
 const ledger=new DatabaseSync(journal,{readOnly:true});
 try{
  assert.equal(ledger.prepare('SELECT sum(length(id)) n FROM turns').get().n,33*64);
 }finally{ledger.close()}
 assert.ok(!readFileSync(journal,'utf8').includes(conversation));
 const id=readFileSync(join(dir,'workbuddy-workspace'),'utf8');
 assert.equal(Object.keys(recoveryTurns(dir,id).fence).length,33);
 console.log(JSON.stringify({turns:32,fingerprintBytes:32*64,fileGrowth:bytes()-start,snapshotRewrites:0}));
 const body=readFileSync(snapshot);
 writeFileSync(snapshot,'');
 await assert.rejects(read(first));
 writeFileSync(snapshot,body);
 appendFileSync(journal,'dead');
 await assert.rejects(read(first),/SPACE_CHANGED/);
 assert.throws(()=>recoveryTurns(dir,id),/SPACE_CHANGED/);
});
test('深化 6 · 状态容量不足保留原件和恢复信息，不登记半条任务',async t=>{
 const {run,base}=fixture(t),conversation=key();
 const {writeFileSync}=await import('node:fs');
 const path=join(base,'space','cooperation.json'),agent=()=>personalSession(base,{conversation,turn:key(),model:true});
 await agent()({op:'search',name:'只读'});
 const db=JSON.parse(readFileSync(path,'utf8'));
 db.threads[conversation]={use:[],exclude:[],jobs:[],sent:[]};
 const thread=db.threads[conversation],full=16*1024*1024;
 thread.sent.push('f'.repeat(full-Buffer.byteLength(JSON.stringify(db))-4));
 const original=JSON.stringify(db);writeFileSync(path,original);
 await assert.rejects(agent()({op:'record',name:'未登记任务'}),/NO_SPACE/);
 assert.equal((await run({action:'list'})).tasks.length,0);
 assert.ok(readFileSync(path,'utf8')===original);
 assert.deepEqual((await agent()({op:'search',name:'只读'})).items,[]);
});

test('深化 6 · 删后允许重学，整条或整页截断时旧轮不能借新读取复活',async t=>{
 const {base,run,exp,agent,from}=await journey(t),turn=key();
 const path=join(base,'space','turns.sqlite');
 const {truncateSync,writeFileSync}=await import('node:fs');
 await agent('discover',{name:'地铁口'},'before',turn);
 await agent('inspect',{id:from.reportId},'before',turn);
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'delete',relearn:'allow'});
 const full=readFileSync(path);
 for(const lost of [65,4096]){
  truncateSync(path,full.length-lost);
  await assert.rejects(agent('inspect',{id:from.reportId},'before',key()));
  await assert.rejects(agent('learn',{id:from.reportId,...note},'before',turn));
  writeFileSync(path,full);
 }
 await agent('inspect',{id:from.reportId},'before',key());
 await assert.rejects(agent('learn',{id:from.reportId,...note},'before',turn),/STALE_VIEW/);
});
test('深化 6 · 连续学习按轮次和增量记办理号，原协作快照不随历史重写',async t=>{
 const {base}=fixture(t),conversation=key(),dir=join(base,'space');
 const {statSync}=await import('node:fs'),{DatabaseSync}=await import('node:sqlite');
 const stat=()=>statSync(join(dir,'cooperation.json'),{bigint:true});
 let initial;
 for(let i=1;i<=32;i++){
  const agreement={year:new Date().getFullYear(),operation:key(),quote:'今年第'+i+'家分店试营看覆盖'};
  const submit=personalSession(base,{conversation,turn:key(),model:true,resolveDelegation:b=>({...b,agreement})});
  const receipt=await submit({op:'learn'});
  assert.equal(receipt.version,1);
  initial??=stat();
  if(![8,16,32].includes(i))continue;
  assert.equal((await submit({op:'learn'})).id,receipt.id);
  assert.equal(stat().ino,initial.ino);assert.equal(stat().mtimeNs,initial.mtimeNs);
  const file=join(dir,'turns.sqlite'),db=new DatabaseSync(file,{readOnly:true});
  try{
   const scope=db.prepare('SELECT count(*) n,sum(length(id)+length(scope)) bytes FROM turns').get();
   const ops=db.prepare('SELECT count(*) n,sum(length(turn)+length(part)+length(operation)) bytes FROM increments').get();
   assert.equal(scope.n,i);assert.equal(ops.n,i);
   assert.equal((scope.bytes+ops.bytes),i*(64+JSON.stringify({agreement:'0'.repeat(64)}).length+64+64+36));
   console.log(JSON.stringify({learned:i,indexPayloadBytes:scope.bytes+ops.bytes,indexFile:statSync(file).size,snapshot:Number(initial.size),rewrites:0}));
  }finally{db.close()}
 }
});

test('续办 1 · 仅方法起草，沿用原版次核验，不挂正式材料',async t=>{
 const {discover,exp,agent,read,cmd,run}=await journey(t);
 await discover('新案');
 const request={id:exp.id,name:'试营简报',body:'分时采样'};
 const {id}=await agent('reuse',request,'新案','建稿');
 assert.equal((await agent('reuse',request,'新案','建稿')).id,id);
 const v=await read(id);
 assert.equal(v.draft.background.id,exp.id);
 assert.deepEqual(v.draft.materials??[],[]);
 await run({action:'experience',id:exp.id,version:1,key:key(),change:'retire'});
 await assert.rejects(cmd('publish',id,{body:request.body}));
});

test('续办 2 · 仅供阅读及同轮事后缩权，跨轮不能借凭据学习',async t=>{
 const {base,from,agent}=await journey(t);
 for(const after of [false,true]){
  const conversation=key(),turn=key();
  let memory=after?undefined:'read';
  const visit=personalSession(base,{conversation,turn,model:true,resolveDelegation:b=>({...b,memory})});
  const id=from.reportId;
  await visit({op:'discover',name:'地铁口'});
  assert.ok((await visit({op:'inspect',id})).body);
  memory='read';
  assert.equal((await visit({op:'learn',id,name:'仅供本次'})).saved,false);
  const change={id,name:'新问题'+after,unknown:'有无另一客群'};
  await assert.rejects(agent('learn',change,conversation),/NOT_BOUND/);
  assert.ok((await agent('inspect',{id},conversation)).body);
  assert.equal((await agent('learn',change,conversation)).version,1);
 }
});

test('续办 2 · 补读原件再修订，覆盖扩展到实际尾页，旧版不变',async t=>{
 const {agent,id,ref,view,run}=await journey(t);
 const {draft,...task}=await ref(id);
 const {reportId}=await run({action:'report',...task,key:key(),title:'采样后段',text:'甲'.repeat(8000)+'尾部反例',reportVersion:1});
 await agent('discover',{name:'采样后段'});
 await agent('inspect',{id:reportId});
 const x=await agent('learn',{id:reportId,name:'采样后段',unknown:'例外'});
 await agent('discover',{name:'采样后段'});
 await agent('inspect',{id:reportId,offset:8000});
 const y=await agent('learn',{id:reportId,experience:x.id,counter:'尾部反例'});
 const {sources}=await view(y);
 assert.equal(sources.length,1);
 assert.equal(sources[0].end,8004);
 assert.equal(sources[0].incomplete,false);
 assert.equal((await view(x)).sources[0].end,8000);
});

test('续办 3 · 纠正观察和建议长期有效，仍可补独立反例',async t=>{
 const {agent,run,exp,from,view,discover}=await journey(t);
 const changes={observation:'配送中断',advice:'先核运力'};
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'correct',...changes});
 await discover();
 const input={id:from.reportId,experience:exp.id,counter:'独立客群'};
 const updated=await agent('learn',input);
 assert.equal((await view(updated)).advice,changes.advice);
 await discover();
 for(const f of Object.keys(changes))await assert.rejects(agent('learn',{...input,[f]:'覆盖本人决定'}),/REVISION_CONFLICT/);
});

test('续办 3 · 同一报告停用一个问题，另一问题可以独立学习',async t=>{
 const {agent,run,exp,from,learn,discover}=await journey(t);
 await run({action:'experience',key:key(),id:exp.id,version:1,change:'retire'});
 assert.equal((await learn()).retired,true);
 await assert.rejects(agent('learn',{...note,id:from.reportId,advice:'绕过停用'}));
 const other=await agent('learn',{id:from.reportId,name:'库存周转',unknown:'临期库存'});
 await discover('one','库存周转');
 assert.equal((await agent('learn',{id:from.reportId,experience:other.id,counter:'补货延迟'})).version,2);
});

test('续办 5 · 经验改写按实际作用段定位，另一段删去不记为采纳',async t=>{
 const {agent,exp,from,view,cmd,k}=await journey(t);
 const other=await agent('learn',{id:from.reportId,name:'试点范围',unknown:'试营期'});
 await agent('discover',{name:'试点范围'});
 await agent('discover',{name:'地铁口客流'});
 const fragment='分开统计两类顾客',removed='限两个城市';
 const body=fragment+'。'+removed+'。';
 const data={id:k.id,experience:exp.id,backgrounds:[other.id],name:'试点',body};
 const parts=[{id:exp.id,text:fragment},{id:other.id,text:removed}];
 await assert.rejects(agent('reuse',{...data,parts:[{id:exp.id,text:'不存在的段落'}]}));
 const {id}=await agent('reuse',{...data,parts});
 await cmd('publish',id,{body:'新稿。'+fragment+'。'});
 const links=async x=>(await view(x)).links.filter(l=>l.id===id);
 const used=(await links(exp)).find(l=>!l.draft);
 assert.deepEqual(used.part,{start:3,end:3+fragment.length});
 assert.equal(used.businessEffect,'unknown');
 assert.equal((await links(other)).find(l=>!l.draft).part,undefined);
 assert.equal((await links(other)).find(l=>l.draft).part.start,fragment.length+1);
});
test('续办 2 · 缩权与无委托调用同到，下一轮仍需重读',async t=>{
 const {base,from}=await journey(t);
 const conversation=key(),turn=key(),id=from.reportId;
 let memory;
 const visit=personalSession(base,{conversation,turn,model:true,resolveDelegation:b=>({...b,memory})});
 await visit({op:'discover',name:'地铁口'});
 assert.ok((await visit({op:'inspect',id})).body);
 memory='read';
 await assert.rejects(visit({op:'learn'}),/NOT_BOUND/);
 const next=personalSession(base,{conversation,turn:key(),model:true,resolveDelegation:b=>({...b})});
 const request={op:'learn',id,name:'只读问题',unknown:'有无另一客群'};
 await assert.rejects(next(request),/NOT_BOUND/);
 assert.ok((await next({op:'inspect',id})).body);
 assert.equal((await next(request)).version,1);
});

test('A-01 X45-W X46-W X47-W · 失权、改稿和越权均不可套用原决定',async t=>{
 const {run,k,save,exp,from,view}=await journey(t);
 const proof=async d=>{
  const arg={id:d.draftId,revision:d.revision};
  const {stamp}=await run({action:'kCompare',...arg});
  return {action:'kConfirm',...arg,stamp,key:key()};
 };
 const d=await save('个人核验参考',k,from);
 const initial=await proof(d);
 await assert.rejects(run({...initial,scope:'team',mandatory:true}),/INVALID_INPUT/);
 const changed=await run({action:'kSave',...d,key:key(),name:'改为分两批核查',body:'先查直营，再查加盟'});
 await assert.rejects(run(initial));
 await assert.rejects(run({...initial,revision:changed.revision,key:key()}));
 assert.equal((await view(k)).snapshot.body,'地铁口客流分时采样');
 const dependent=await run({action:'kSave',key:key(),name:'本人参考',body:'核实是否换乘',target:k,from,experience:{id:exp.id,version:1}});
 const input=await proof(dependent);
 await run({action:'experience',id:exp.id,version:1,key:key(),change:'retire'});
 await assert.rejects(run(input),e=>!e.message.includes('换乘'));
 await assert.rejects(run({action:'kView',id:k.id,version:4}));
 assert.equal((await view(k)).snapshot.body,'地铁口客流分时采样');
 const result=await run(await proof(changed));
 assert.equal(result.version,4);
 assert.equal((await view(result)).snapshot.body,'先查直营，再查加盟');
});

test('K15 WorkBuddy 同权查找先于文字截断，排除上游后不再返回', {skip:!process.env.AURORA_SEMANTICA_PYTHON},async t=>{
 const {agent,k,exp,discover}=await journey(t);
 const q='⽬的'; // compatibility ideograph, absent from literal matches
 const result=await discover('pool',q);
 assert.ok(result.items.some(x=>x.id===exp.id));
 await agent('exclude',{id:k.id},'pool');
 assert.ok(!(await discover('pool',q)).items.some(x=>x.id===exp.id));
 const hidden=await discover('pool','目的型商圈');
 assert.equal(hidden.candidates,0);
 assert.equal(hidden.incomplete,false);
});

test('K15 WorkBuddy 仅受限经验衍生的正式知识不可由计数推断',async t=>{
 const {run,confirm,agent,exp,from,k,discover}=await journey(t);
 const name='衍生独有内容';
 const four=await confirm(await run({action:'kSave',key:key(),name:'标准',body:name,from,experience:exp,target:k}));
 assert.ok((await discover('permitted',name)).items.some(x=>x.id===four.id));
 await agent('exclude',{id:exp.id},'fresh');
 const result=await discover('fresh',name);
 assert.ok(!result.items.some(x=>x.id===four.id));
 assert.equal(result.candidates,0);
 assert.equal(result.incomplete,false);
});

test('K15 WorkBuddy 经验目录按获准条目分页，受限上游不产生缺口或下一页',async t=>{
 const {agent,from,k,exp}=await journey(t);
 const ids=[exp.id];
 for(let i=1;i<=4;i++){
  const lesson=await agent('learn',{...note,id:from.reportId,name:'不同观察'+i});
  ids.push(lesson.id);
 }
 const page=(offset=0)=>agent('discover',{name:'@experience',offset},'directory');
 const first=await page();
 assert.equal(first.nextOffset,4);
 const last=await page(first.nextOffset);
 assert.equal(last.nextOffset,undefined);
 assert.deepEqual([...first.items,...last.items].map(x=>x.id).sort(),ids.sort());
 await agent('exclude',{id:k.id},'directory');
 for(const offset of [0,4]){
  const hidden=await page(offset);
  assert.deepEqual([hidden.items,hidden.incomplete,hidden.nextOffset],[[],false,undefined]);
 }
});
