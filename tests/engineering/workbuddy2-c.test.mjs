import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb-c-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 mkdirSync(join(home,'Downloads'));
 const base=join(home,'.aurora-workbuddy-personal');
 const app=(op,data={},conversation='A')=>personalSession(base,{conversation,turn:'open',model:false})({action:'assist',op,...data});
 const agent=(turn,op,data={},conversation='A')=>personalSession(base,{conversation,turn,model:true})({op,...data});
 return {home,base,run:personalSession(base),app,agent};
}
test('WB04 · query, single command receipt, no elevation or session fallback',async t=>{
 const {run,agent}=fixture(t);
 assert.equal((await agent('1','search',{name:'租金'})).items.length,0);
 assert.equal((await run({action:'list'})).tasks.length,0);
 const row={name:'问房东租金',date:'2027-02-05'};
 const r=await agent('2','record',row);
 assert.deepEqual(await agent('2','record',row),r);
 await assert.rejects(agent('2','record',{name:'替换'}));
 await assert.rejects(agent('3','review',{action:'task',name:'错误',key:key()}));
 await assert.rejects(agent('4','record',row,''));
 assert.equal((await run({action:'list'})).tasks.length,1);
 assert.equal((await agent('5','search',{name:'房东'})).items[0].id,r.id);
});

async function begin(run,app,id){
 const v=await run({action:'taskView',id});
 const ref={id,key:key(),version:v.current.version,draft:v.draft?.revision??0,collab:v.chat.revision,rev:v.item.revision,body:v.draft?.body??''};
 return {...await app('begin',ref),ref};
}
test('WB04 / WB07 · plans, reverse delivery, manual interruption, other thread, explicit unlink',async t=>{
 const {app,agent,run,base}=fixture(t);
 const ids=[];
 for(const name of ['东仓续租','西仓续租']){
  const rows=[{name:'核对租约',body:name+'清单'},{name:'询价',body:'比价'}];
  const plan=()=>personalSession(base,{model:false,turn:name,conversation:'A'})({action:'assist',op:'plan',name,rows});
  const r=await plan();assert.deepEqual(r.failed,[]);assert.deepEqual(await plan(),r);
  ids.push((await run({action:'board'})).tasks.find(x=>x.caseId===r.id&&x.name===rows[0].name).id);
 }
 assert.equal((await run({action:'list'})).tasks.length,4);
 const [east,west]=ids;
 assert.equal((await agent('1','resume',{id:east})).choose,'核对租约');
 const a=await begin(run,app,east),b=await begin(run,app,west);
 await assert.rejects(agent('manual','claim'),/NOT_BOUND/);
 await assert.rejects(agent('manual','continue'),/NOT_BOUND/);
 await assert.rejects(agent('other','claim',{mark:a.mark},'B'),/NOT_BOUND/);
 assert.equal((await agent('A','claim',{mark:a.mark})).task.body,'东仓续租清单');
 assert.equal((await agent('B','claim',{mark:b.mark})).task.id,west);
 await assert.rejects(agent('manual','submit',{body:'抢领'}),/NOT_BOUND/);
 for(const turn of ['B','A'])await agent(turn,'submit',{body:turn+'稿'});
 assert.equal((await app('state',{id:east})).job.result,'A稿');
 assert.equal((await app('state',{id:west})).job.result,'B稿');
 assert.equal((await agent('follow','continue')).task.body,'B稿');
 await agent('follow','submit',{body:'西仓修订'});
 await assert.rejects(agent('new','continue',{},'B'),/NOT_BOUND/);
 assert.equal((await agent('new','read',{id:west},'B')).body,'西仓续租清单');
 await app('unlink');await assert.rejects(agent('late','continue'),/NOT_BOUND/);
 assert.equal((await app('state',{id:west})).job.result,'西仓修订');
});
test('WB09 · stopped, lost dispatch and outdated versions keep user changes',async t=>{
 const {run,app,agent}=fixture(t);
 const {id}=await run({action:'task',key:key(),name:'草稿'});
 for(const [op,state] of [['stop','stopped'],['uncertain','unknown']]){
  const a=await begin(run,app,id);
  assert.equal((await app('begin',a.ref)).mark,undefined);
  await agent(op,'claim',{mark:a.mark});await app(op,{key:a.key});
  assert.equal((await agent(op,'submit',{body:'迟到'})).saved,false);
  const {job}=await app('state',{id});
  assert.equal(job.state,state);assert.ok(job.late&&!job.result);
 }
 const a=await begin(run,app,id);
 await agent('3','claim',{mark:a.mark});
 await run({...a.ref,action:'editDraft',body:'人工修改'});
 assert.equal((await agent('3','submit',{body:'建议'})).compare,true);
 assert.equal((await app('state',{id})).job.stale,true);
 assert.equal((await run({action:'taskView',id})).draft.body,'人工修改');
});

test('WB07 · default discovery, explicit exclusion, restricted outbound, exact preview',async t=>{
 const {run,app,agent,home}=fixture(t);
 const d=await run({action:'knowledge',key:key(),name:'颜色规则',body:'仅限内部 代号蓝色'});
 const x={id:d.draftId,revision:d.revision};
 const {stamp}=await run({action:'kCompare',...x});
 const material=await run({action:'kConfirm',...x,key:key(),stamp});
 assert.equal((await agent('1','search',{name:'颜色'})).items[0].id,material.id);
 await app('use',{id:material.id});
 const {id}=await run({action:'task',name:'杭州',key:key()});
 const a=await begin(run,app,id);
 const data=await agent('go','claim',{mark:a.mark});
 assert.match(data.references[0].body,/仅限内部/);
 await app('exclude',{id:material.id});
 await assert.rejects(agent('1','read',{id:material.id}));
 assert.equal((await agent('2','search',{name:'颜色'})).items.length,0);
 assert.ok((await agent('go','submit',{body:'不再可用'})).compare);
 await app('unlink');
 assert.equal((await agent('3','search',{name:'颜色'})).items.length,0);
 const publish=async body=>{
  const v=await run({action:'taskView',id});
  await run({action:'publish',id,key:key(),version:v.current.version,draft:v.draft?.revision??0,rev:v.item.revision,collab:v.chat.revision,body});
 };
 await publish('仅限内部 代号蓝色');
 await assert.rejects(app('preview',{id}),/OUTBOUND_BLOCKED/);
 await publish('内部备注　租金谈判底线 8 万元，不可外供。');
 await assert.rejects(app('preview',{id}),/OUTBOUND_BLOCKED/);
 await publish('只提供公开要求');
 const out=await app('preview',{id});
 const file=await app('export',{id,stamp:out.stamp});
 assert.equal(readFileSync(join(home,'Downloads',file.name),'utf8'),out.body);
 await publish('变更');
 await assert.rejects(app('export',{id,stamp:out.stamp}),/STALE_PREVIEW/);
});

test('WB04-02 · resume failed row only after interruption between task and draft',async t=>{
 const {run,app,base}=fixture(t);
 await run({action:'welcome'});
 const {reviewWorkBuddySpace}=await import('../../src/server/workbuddy-runtime.ts');
 const {assist}=await import('../../src/server/workbuddy-personal-agent.ts');
 const dir=join(base,'space'),space=reviewWorkBuddySpace(dir).open();
 const rows=['甲','乙'].map(name=>({name,body:name+'要求'})),plan={name:'开店',rows};
 const actual=space.work.bind(space);
 try{
  const fault={...space,work:(a,...rest)=>{
   if(a.op==='editDraft'&&a.body==='乙要求')throw Error('INTERRUPTED');
   return actual(a,...rest);
  }};
  const result=await assist({op:'plan',...plan},{turn:'open',conversation:'A',model:false},base,dir,fault,{},()=>{});
  assert.deepEqual(result.failed,['乙']);
 }finally{await space.close()}
 const before=await run({action:'board'});
 assert.equal(before.tasks.length,2);
 assert.deepEqual((await app('plan',plan)).failed,[]);
 assert.deepEqual((await app('plan',plan)).failed,[]);
 const after=await run({action:'board'});
 assert.deepEqual(after.tasks.map(t=>t.id),before.tasks.map(t=>t.id));
 for(const row of after.tasks){
  const v=await run({action:'taskView',id:row.id});
  assert.equal(v.draft.revision,1);assert.equal(v.draft.body,row.name+'要求');
 }
});
test('WB09 · host interrupt is unknown on reopen, cannot claim, explicit stop never replays',async t=>{
 const {run,app,agent}=fixture(t);
 const {id}=await run({action:'task',key:key(),name:'待核'});
 const job=await begin(run,app,id);
 const now=Date.now;
 t.mock.method(Date,'now',()=>now()+181000);
 assert.equal((await app('state',{id})).job.state,'unknown');
 await assert.rejects(agent('1','claim',{mark:job.mark}),/NOT_BOUND/);
 assert.equal((await app('begin',job.ref)).mark,undefined);
});

test('WB04-01 · record once, concise receipt, same-name follow-up by creation, no revival on replay',async t=>{
 const {run,agent,app}=fixture(t);
 const data={name:'询问房东租金',date:'2026-12-25'};
 const first=await agent('one','record',data);
 assert.equal((await app('state',{id:first.id})).main.id,first.id);
 assert.equal(first.date,data.date);
 assert.equal(first.body,undefined);
 assert.doesNotMatch(first.next,/aurora_panel/);
 const second=await agent('two','record',data);
 assert.notEqual(first.id,second.id);
 assert.deepEqual(await agent('one','record',data),first);
 assert.equal((await agent('edit','continue')).task.id,second.id);
 await agent('edit','submit',{body:'只改最新一份'});
 await app('unlink');
 await agent('two','record',data);
 await assert.rejects(agent('next','continue'),/NOT_BOUND/);
 assert.equal((await run({action:'list'})).tasks.length,2);
});

for(const [op,state] of [['stop','stopped'],['uncertain','unknown']]){
 test('WB09 · '+op+' ends the claimed turn without returning more material or blocking a new turn',async t=>{
  const {run,app,agent}=fixture(t);
  const {id}=await run({action:'task',key:key(),name:'原任务'});
  const job=await begin(run,app,id);
  await agent('old','claim',{mark:job.mark});
  await app(op,{key:job.key});
  const reply=await agent('old','submit',{body:'应隔离'});
  assert.equal(reply.saved,false);
  assert.equal(reply.state,state);
  assert.match(reply.next,/不再调用/);
  for(const action of ['status','read','resume','continue','record','search','decision','submit']){
   assert.deepEqual(await agent('old',action,{id,name:'不能新增',body:'第二次提交'}),reply);
  }
  assert.equal((await run({action:'list'})).tasks.length,1);
  assert.equal((await app('state',{id})).job.late,true);
  assert.equal((await agent('old','read',{id},'new-session')).name,'原任务');
  assert.equal((await agent('new','continue')).task.id,id);
  assert.equal((await agent('new','submit',{body:'允许的新建议'})).saved,true);
 });
}

test('WB08-03 · restore retains the record receipt and rejects post-snapshot retries',async t=>{
 const {agent,run,base,app}=fixture(t),a={name:'回执保留'};
 const saved=await agent('before','record',a);
 assert.equal((await agent('query','status')).id,saved.id);
 const {backup}=await run({action:'backup'});
 await assert.rejects(agent('after','reuse',{id:key(),name:'缺依据'}));
 const {confirm}=await run({action:'preview',backup});
 assert.equal((await agent('late-query','status')).id,saved.id);
 await assert.rejects(run({action:'restore',confirm}),/STALE_PREVIEW/);
 await run({action:'restore',confirm:(await run({action:'preview',backup})).confirm});
 for(const turn of ['query','late-query'])await assert.rejects(agent(turn,'record',a),/STALE_VIEW/);
 assert.equal((await agent('before','record',a)).id,saved.id);
 await assert.rejects(agent('before','record',{name:'换名'}));
 await assert.rejects(agent('after','record',{name:'不可重建'}));
 assert.equal((await app('state',{id:saved.id})).main,undefined);
 const next=personalSession(base);
 assert.equal((await next({action:'list'})).tasks.length,1);
 const p=await next({action:'preview',backup});
 await next({action:'restore',confirm:p.confirm});
 await assert.rejects(agent('after','record',{name:'不可重建'}));
 assert.notEqual((await agent('new','record',a)).id,saved.id);
});
for(const phase of ['queued','working','unknown','after preview']){
 test('WB08-03 · no workspace replacement during '+phase,async t=>{
  const {agent,app,run}=fixture(t);
  const {id}=await run({action:'task',name:'处理中',key:key()});
  const {backup}=await run({action:'backup'});
  const preview=()=>run({action:'preview',backup});
  const p=phase==='after preview'?await preview():null;
  const j=await begin(run,app,id);
  if(phase!=='queued')await agent('draft','claim',{mark:j.mark});
  if(phase==='unknown')await app('uncertain',{key:j.key});
  await assert.rejects(p?run({action:'restore',confirm:p.confirm}):preview(),/BUSY|PENDING_REVIEW/);
  if(phase==='unknown')await app('ignore',{id,key:j.key});
  else await app('stop',{key:j.key});
  const {confirm}=await preview();
  assert.ok((await run({action:'restore',confirm})).restored);
  if(phase!=='queued')await assert.rejects(agent('draft','record',{name:'迟到'}));
 });
}
test('WB08-03 · unclaimed knowledge edit blocks restore until explicitly settled after timeout',async t=>{
 const {run,app,agent}=fixture(t);
 const {draftId:id,revision}=await run({action:'knowledge',key:key(),name:'旧记录',body:'旧内容'});
 const {backup}=await run({action:'backup'});
 const {mark}=await app('organize',{id,revision});
 await assert.rejects(run({action:'preview',backup}),/BUSY/);
 const clock=Date.now()+181000;t.mock.method(Date,'now',()=>clock);
 const info=await run({action:'unresolved'});
 assert.equal(info.count,1);
 await assert.rejects(run({action:'preview',backup}),/PENDING_REVIEW/);
 await assert.rejects(run({action:'settle',confirm:key()}),/STALE/);
 await run({action:'settle',confirm:info.confirm});
 await assert.rejects(agent('late','outline',{mark}));
 assert.ok((await run({action:'preview',backup})).confirm);
});
test('WB04 · status never fetches task prose, explicit detail still reads it',async t=>{
 const {agent,run}=fixture(t);
 const {id}=await agent('1','record',{name:'进度核对'});
 const v=await run({action:'taskView',id});
 await run({action:'editDraft',key:key(),id,collab:v.chat.revision,version:v.current.version,rev:v.item.revision,draft:0,materials:[],body:'不应随进度返回的正文'});
 const status=await agent('2','status');
 assert.equal(status.id,id);assert.equal(status.status,'draft');
 assert.ok(!('body'in status));
 assert.equal((await agent('3','read',{id})).body,'不应随进度返回的正文');
});
