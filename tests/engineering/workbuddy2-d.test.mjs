import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb-d-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 mkdirSync(join(home,'Downloads'));
 const base=join(home,'.aurora-workbuddy-personal'),run=personalSession(base);
 const get=(action,id)=>run({action,id});
 const read=id=>get('taskView',id);
 const ref=async id=>{
  const v=await read(id);
  return {id,rev:v.item.revision,version:v.current.version,collab:v.chat.revision,draft:v.draft?.revision??0};
 };
 const cmd=async(action,id,a={})=>run({action,key:key(),...await ref(id),...a});
 const group=async(action,id,a={})=>run({action,id,key:key(),rev:(await get('caseView',id)).item.revision,...a});
 const create=async(action,name)=>(await run({action,key:key(),name})).id;
 return {home,base,run,cmd,get,group,create,read,ref};
}
test('WB05-01/02/04 · marks, first association, local strategy, reference, report and correction',async t=>{
 const {run,cmd,get,group,create,read,base}=fixture(t);
 const id=await create('task','客流'),parent=await create('case','杭州'),other=await create('case','南京');
 await run({action:'mark',id,mark:'star',set:true});
 await run({action:'mark',id,mark:'archive',set:true});
 const b=await personalSession(base)({action:'board'});
 assert.ok(b.tasks[0].star&&b.tasks[0].folders.includes('archive'));
 await run({action:'mark',id,mark:'archive',set:false});
 await cmd('associate',id,{parent,parentRev:1});
 await assert.rejects(cmd('associate',id,{parent:other,parentRev:1}));
 await group('reference',other,{task:id});
 await group('strategy',parent,{name:'实地核实',text:'晚高峰'});
 const s=(await get('caseView',parent)).strategies[0];
 const row={name:'租金',strategy:s.id,strategyRev:s.revision,date:'2026-01-01'};
 await assert.rejects(group('addTask',other,row));
 await group('addTask',parent,row);
 assert.equal((await get('caseView',other)).references.length,1);
 assert.equal((await read(id)).item.caseId,parent);
 const r=await read(id);
 await run({action:'report',id,rev:r.item.revision,version:r.current.version,collab:r.chat.revision,title:'采样',reportVersion:0,text:'三人',key:key()});
 await cmd('self',id,{note:'办完'});
 const v=await read(id);assert.equal(v.item.status,'done');assert.equal(v.deliveries.length,0);
 await cmd('undoSelf',id,{completion:v.self.current.id,reason:'再核'});
 assert.equal((await read(id)).self.history.length,2);
});

for(const finish of [false,true])test('WB05-03/05/06 · manual only, packet readback and immutable adopted basis, finish='+finish,async t=>{
 const {home,run,cmd,create,read,ref}=fixture(t);
 const id=await create('task','杭州');
 await cmd('publish',id,{body:'提供客流说明\n【内部背景】租金底线'});
 const p={keys:[],recipient:'陈宁',date:'2027-01-31'};
 await assert.rejects(cmd('preflight',id,p),/OUTBOUND_BLOCKED/);
 const withFile=async(action,name,text,stamp)=>{
  const k=key(),b=Buffer.from(text);
  await run({action:'chunk',key:k,revision:0,body:b.toString('base64')});
  return cmd(action,id,{...p,key:k,omit:true,file:{name,size:b.length},...(stamp?{stamp}:{})});
 };
 await assert.rejects(withFile('preflight','仅限内部.txt','可读'),/OUTBOUND_BLOCKED/);
 await assert.rejects(withFile('preflight','样本.csv','禁止外发'),/OUTBOUND_BLOCKED/);
 const {stamp}=await withFile('preflight','样本.csv','时段,晚高峰');
 await assert.rejects(withFile('prepare','样本.csv','时段,变更',stamp),/REVISION_CONFLICT/);
 const {handoff}=await withFile('prepare','样本.csv','时段,晚高峰',stamp);
 const packet=await cmd('packet',id,{handoff});
 assert.match(packet.text,/时段,晚高峰/);assert.doesNotMatch(packet.text,/底线/);
 await assert.rejects(cmd('exportPacket',id,{handoff,stamp:'wrong'}));
 const out=await cmd('exportPacket',id,{handoff,stamp:packet.stamp});
 assert.equal(readFileSync(join(home,'Downloads',out.name),'utf8'),packet.text);
 assert.equal((await read(id)).chat.handoffs[0].state.send,'unrecorded');
 await assert.rejects(cmd('associate',id,{parent:await create('case','南京'),parentRev:1}));
 for(const kind of ['sent','received','accepted','started'])await cmd('fact',id,{handoff,kind,evidence:'已核实'});
 await cmd('publish',id,{body:'另加商圈分析'});
 await assert.rejects(cmd('preflight',id,{...p,recipient:'其他人'}),/ACTIVE_EXECUTOR/);
 const incoming={handoff,occurredAt:'2026-12-01T06:00:00.000Z',source:'陈宁',title:'采样',text:'工作日'};
 const v1=await cmd('receive',id,{...incoming,missing:'周末样本'});
 const review=async(data,base=undefined)=>run({action:'review',key:key(),id,...base,...data});
 const baseline=async()=>{const {rev,collab}=await ref(id);return {rev,collab}};
 const old={...await baseline(),...v1,decision:'accepted',note:''};
 await assert.rejects(review(old));
 await review({...old,decision:'supplement',note:'请补交周末样本'});
 const context=v=>run({action:'delivery',id,...v});
 const v2=await cmd('receive',id,{...incoming,text:'工作日和周末',previous:v1,gap:(await context(v1)).gaps[0].id});
 assert.equal((await context(v2)).detail.delivery.basis.brief.version,2);
 assert.equal((await context(v1)).current.note,'请补交周末样本');
 await assert.rejects(review(old));await assert.rejects(review({...old,...await baseline()}));
 const row=(await run({action:'board'})).tasks.find(x=>x.id===id);
 assert.equal(row.status,'review');assert.ok(row.folders.includes('sent')&&row.folders.includes('inbox'));
 const last={...await baseline(),...v2,decision:'accepted',note:'已核对',complete:finish,key:key()};
 await review(last);await review(last);
 assert.equal((await read(id)).item.status==='done',finish);
 assert.equal((await context(v2)).history.length,1);
 assert.equal((await context(v2)).detail.delivery.source.occurredAt,incoming.occurredAt);
 const projected=(await run({action:'board'})).tasks.find(t=>t.id===id);
 assert.equal(projected.status,finish?'done':'running');
 if(!finish)assert.ok(projected.folders.includes('sent'));
});

test('WB05-01/03/07 · goal and agreement, four precise ranges, pending association and exclusion',async t=>{
 const {run,base,ref,cmd,get,group,create,read}=fixture(t);
 const id=await create('task','核实'),parent=await create('case','选址');
 const goal=await run({action:'goal',name:'选好店址',purpose:'经营',criterion:'覆盖客群',scope:'杭州',period:'今年',key:key()});
 await group('linkGoal',parent,goal);await group('agreement',parent,{round:1,version:0,text:'核实开店条件'});
 const view=await get('caseView',parent);assert.equal(view.goal.id,goal.goalId);assert.equal(view.agreement.version,1);
 await cmd('rename',id,{name:'核实铺面',date:'2026-01-01'});
 const d=await run({action:'knowledge',name:'采样标准',body:'仅限内部\n周末采样',key:key()});
 const x={id:d.draftId,revision:d.revision};
 const {stamp}=await run({action:'kCompare',...x});
 const k=await run({action:'kConfirm',...x,stamp,key:key()});
 const {reference}=(await run({action:'sources',q:'采样标准'})).items.find(m=>m.reference.id===k.id);
 for(const range of [{kind:'full'},{kind:'summary',text:'概括'},{kind:'metadata'},{kind:'excerpt',start:5,end:9}]){
  const {snapshot}=await run({action:'material',range,reference});
  await cmd('editDraft',id,{body:'预算',materials:[{reference,range}]});
  const m=(await read(id)).draft.materials[0];assert.equal(m.range.kind,range.kind);assert.equal(m.bodySha256,snapshot.bodySha256);
 }
 const host={conversation:'draft',turn:'panel',model:false};
 const panel=personalSession(base,host);
 const agent=personalSession(base,{...host,turn:'agent',model:true});
 const job=await panel({action:'assist',op:'begin',key:key(),...await ref(id),body:'预算',range:{start:0,end:1}});
 const association={parent,parentRev:view.item.revision};
 await assert.rejects(cmd('associate',id,association),/BUSY/);
 const data=await agent({op:'claim',mark:job.mark});
 assert.equal(data.materials[0].body,'周末采样');assert.doesNotMatch(JSON.stringify(data),/仅限内部/);
 await agent({op:'submit',body:'估算'});
 const follow=personalSession(base,{...host,turn:'same',model:true});
 const again=await follow({op:'continue'});
 assert.equal(again.materials[0].unchanged,true);
 assert.equal(again.materials[0].body,undefined);
 await follow({op:'submit',body:'估算'});
 await panel({action:'assist',op:'exclude',id:k.id});
 const other=personalSession(base,{...host,turn:'later',model:true});
 assert.deepEqual((await other({op:'continue'})).materials,[]);
 await other({op:'submit',body:'预算'});
 await cmd('associate',id,association);
 assert.equal((await read(id)).item.caseId,parent);
 await assert.rejects(agent({action:'self',id,op:'self'}));
});

test('WB05-05 · maximum 25 MiB UTF-8 attachment survives both segmented previews and export',{timeout:90000},async t=>{
 const {home,base,create,cmd,ref}=fixture(t);
 const id=await create('task','交接上限');
 await cmd('publish',id,{body:'请核对附件'});
 const {personalWire}=await import('../../src/server/workbuddy-personal-wire.ts');
 const wire=personalWire(base);
 const text='"'.repeat(25*1024*1024);
 async function preview(action,stamp){
  const k=key();
  for(let i=0,n=0;i<text.length;i+=30000,n++){
   const body=Buffer.from(text.slice(i,i+30000)).toString('base64');
   if((await wire({action:'chunk',key:k,revision:n,body})).echo!==body)throw Error('chunk differs');
  }
  return read({action,...await ref(id),key:k,recipient:'陈宁',keys:[],file:{name:'样本.txt',size:text.length},stamp});
 }
 async function read(input){
  let part=await wire({action:'request',body:JSON.stringify(input)});
  if(!part.segmented)return part;
  const rows=[part.body];
  while(part.next){part=await wire({action:'next',key:part.next});rows.push(part.body)}
  return JSON.parse(rows.join(''));
 }
 const pre=await preview('preflight');
 assert.ok(pre.fileTexts[0]===text);
 const {handoff}=await preview('prepare',pre.stamp);
 const packet=await read({action:'packet',...await ref(id),key:key(),handoff});
 assert.ok(packet.text.endsWith(text));
 const out=await cmd('exportPacket',id,{handoff,stamp:packet.stamp});
 assert.ok(readFileSync(join(home,'Downloads',out.name),'utf8')===packet.text);
});

for(const partial of [false,true])test('WB08-03 · 用户附件回执备份恢复，补件='+partial,async t=>{
 const {base,run,cmd,read,create,ref}=fixture(t);
 const id=await create('task','现场核验');
 await cmd('publish',id,{body:'按时段核验'});
 let handoff,retry;
 if(partial){
  const {rev,version,collab}=await ref(id);
  await run({action:'partialReport',key:key(),id,rev,version,collab,title:'现场报告',text:'先存文字',reportVersion:0});
  retry=(await read(id)).reports[0].retry;
  assert.ok(retry);
 }else{
  const upload=async(action,stamp)=>{
   const k=key(),bytes=Buffer.from('路过,进店');
   await run({action:'chunk',key:k,revision:0,body:bytes.toString('base64')});
   return cmd(action,id,{key:k,recipient:'陈宁',date:'2027-01-31',keys:[],omit:false,file:{name:'记录.csv',size:bytes.length},...(stamp?{stamp}:{})});
  };
  handoff=(await upload('prepare',(await upload('preflight')).stamp)).handoff;
 }
 const {backup}=await run({action:'backup'});
 const {confirm}=await run({action:'preview',backup});
 assert.ok((await run({action:'restore',confirm})).restored);
 const again=personalSession(base);
 const v=await again({action:'taskView',id});
 if(partial)assert.equal(v.reports[0].retry,retry);
 else assert.match((await again({action:'packet',key:key(),id,rev:v.item.revision,collab:v.chat.revision,version:v.current.version,handoff})).text,/路过,进店/);
 const dir=join(base,'backups',backup),ledger=join(dir,'receipts.json'),manifest=join(dir,'manifest.json');
 const entries=JSON.parse(readFileSync(ledger)),meta=JSON.parse(readFileSync(manifest));
 const special=Object.keys(entries).find(k=>partial?k.startsWith('attachment:'):k.length===64);
 entries[special].digest='wrong';
 writeFileSync(ledger,JSON.stringify(entries));
 meta.receipts=createHash('sha256').update(readFileSync(ledger)).digest('hex');
 writeFileSync(manifest,JSON.stringify(meta));
 await assert.rejects(again({action:'preview',backup}),/INVALID_BACKUP/);
});
