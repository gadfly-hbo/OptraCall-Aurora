import {test} from 'node:test';
import assert from 'node:assert/strict';
import {account,grade} from '../../scripts/gsa-evaluation.mjs';

test('O6 no new spend beyond either cap, incomplete billing stays reserved, settlements cannot repeat',()=>{
 const turn={kind:'turn',id:'T',label:'T',round:1,micro:0};
 const hold={...turn,kind:'reserve',key:'T-1',micro:1800000};
 const done={kind:'settle',key:'T-1',tokens:11,micro:17};
 assert.deepEqual(account([turn,hold]),{turns:1,requests:1,pending:1,tokens:0,micro:1800000});
 assert.equal(account([turn,hold,done]).micro,17);
 for(const delta of [done,{...done,tokens:0},{...done,tokens:1178001}]){
  assert.throws(()=>account([turn,hold,...(delta===done?[done]:[]),delta]));
 }
 assert.throws(()=>account([turn,turn]));assert.throws(()=>account([hold]));
 const attempts=Array.from({length:7},(_,i)=>({...hold,key:'T-'+(i+1),micro:1800000*(i+1)}));
 assert.equal(account([turn,...attempts.slice(0,6)]).pending,6);
 assert.throws(()=>account([turn,...attempts]));
 const batch=Array.from({length:72},(_,i)=>({...turn,id:String(i),label:String(i)}));
 assert.equal(account(batch).turns,72);assert.throws(()=>account([...batch,turn]));
 const calls=batch.slice(0,9).flatMap((x,i)=>[
  {...x,micro:i*1800000},{...hold,id:x.id,label:x.label,key:x.id+'-1',micro:(i+1)*1800000}]);
 assert.equal(account(calls.slice(0,-2)).micro,14400000);
 assert.throws(()=>account(calls));
});
test('O6 final or blind failures never cancel out, per-class and total first results both apply',()=>{
 const rows=Array.from({length:7},()=>Array.from({length:3},()=>({first:true,final:true})));
 assert(grade(rows,[true,true]).pass);
 assert(!grade(rows,[true,null]).pass);
 rows[0][1].first=false;rows[1][0].first=false;
 assert(grade(rows,[true,true]).pass);
 rows[2][2].first=false;assert(!grade(rows,[true,true]).pass);
 rows[0][0].first=false;rows[1][0].first=rows[2][2].first=true;assert(!grade(rows,[true,true]).pass);
 rows[0][0].first=true;rows[4][2].final=false;assert(!grade(rows,[true,true]).pass);
 assert.throws(()=>grade(rows.slice(1),[true,true]));
});

const start={kind:'turn',id:'t',label:'sample',round:1,micro:0};
const reservation={...start,kind:'reserve',key:'t-1',micro:1800000};
const settlement={kind:'settle',key:'t-1',tokens:11,micro:17};
for(const [reason,events] of [
 ['repeated round with new ID',[start,{...start,id:'other'}]],
 ['skipped first round',[{...start,round:2}]],
 ['unreported balance',[{...start,micro:undefined}]],
 ['incorrect hold',[start,{...reservation,micro:0}]],
 ['incorrect settlement',[start,reservation,{...settlement,micro:16}]],
 ['foreign journey',[start,{...reservation,label:'other'}]],
 ['wrong round',[start,{...reservation,round:2}]],
 ['foreign request',[start,{...reservation,key:'other-1'}]],
 ['skipped request',[start,{...reservation,key:'t-2'}]],
]) test('O6 rejects '+reason,()=>assert.throws(()=>account(events)));
test('O6 consecutive turns and interleaved receipts keep the recorded balance',()=>{
 const next={...start,round:2,id:'u',micro:1800000};
 const second={...next,kind:'reserve',key:'u-1',micro:3600000};
 assert.deepEqual(account([start,reservation,next,second,{...settlement,key:'u-1',micro:1800017},
  {...settlement,micro:34}]),{turns:2,requests:2,pending:0,tokens:22,micro:34});
});
test('O6 absent score slots differ from an explicit untested result',()=>{
 const rows=Array.from({length:7},()=>Array.from({length:3},()=>({first:true,final:true})));
 rows[1][1]={first:null,final:null};
 assert.equal(grade(rows,[true,true]).final,20);
 assert.throws(()=>grade(rows,Array(2)));
 delete rows[1][1];
 assert.throws(()=>grade(rows,[true,true]));
});

import * as evaluation from '../../scripts/gsa-evaluation.mjs';

test('U1 account for only new, uniquely paired GSA proposals, preserving search and correction',()=>{
 const find={name:'aurora_search_sources',args:'{}'}, propose={name:'aurora_propose_gsa_patch',args:'{}'};
 const read={output:'{"scope":"authorized","total":0,"start":0,"textHits":0,"complete":true,"nextOffset":null,"items":[]}'},accepted={output:'{"pending":true,"changed":[],"newNodes":0,"requiresOwner":[]}'};
 const bad={output:'参数错误，未执行。nodeId 只能使用当前稿可用节点的稳定标识。'};
 const prior=[find,read,propose,accepted];
 const current=[...prior,find,find,read,read,propose,bad];
 assert.deepEqual(evaluation.replayTurn([prior,current,[...current,propose,accepted]]),['nodeId','accepted']);
 assert.deepEqual(evaluation.replayTurn([prior,[...prior,find,read]]),[]);
 for(const traces of [
  [prior,[propose,accepted]], [[],prior,[],prior], [[],[propose]], [[],[propose,read]],
  [[],[find,accepted]], [[],[propose,accepted,propose,accepted]], [[],[find,propose,accepted,read]],
  [[],[propose,{output:'{"pending":true'}]]
 ]) assert.throws(()=>evaluation.replayTurn(traces));
});

test('U1 close a group only on complete evidence and stop when frozen thresholds cannot be met',()=>{
 const group=()=>Array.from({length:7},()=>({first:true,final:true}));
 const a=group(),b=group(),c=group();
 assert.equal(evaluation.nextStage([a]),'continue');
 assert.equal(evaluation.nextStage([a,b,c]),'blind');
 a[0].first=false;b[1].first=false;
 assert.equal(evaluation.nextStage([a,b]),'continue');
 b[0].first=false;assert.equal(evaluation.nextStage([a,b]),'stop');
 b[0].first=true;b[2].first=false;assert.equal(evaluation.nextStage([a,b]),'stop');
 a[0].final=false;assert.equal(evaluation.nextStage([a]),'stop');
 assert.throws(()=>evaluation.nextStage([]));
 assert.throws(()=>evaluation.nextStage([a,b,c,group()]));
 assert.throws(()=>evaluation.nextStage([a.slice(1)]));
 c[1].final=null;assert.throws(()=>evaluation.nextStage([c]));
 delete b[3];assert.throws(()=>evaluation.nextStage([b]));
});

test('U1 ambiguous receipts and repeated empty snapshots cannot look like no proposal',()=>{
 const find={name:'aurora_search_sources',args:'{}'};
 for(const trace of [[[],[]],[[],[find,{output:'{ "pending": true }'}]]]){
  assert.throws(()=>evaluation.replayTurn(trace));
 }
});

test('U1 malformed history or cross-tool outputs never become an answer or a first hit',()=>{
 const search={name:'aurora_search_sources',args:'{}'}, propose={name:'aurora_propose_gsa_patch',args:'{}'};
 const rejection={output:'参数错误，未执行。expectedRevision 原样填写当前草稿数据的 revision，不加一。'};
 const accepted={output:'{"pending":true,"changed":[],"newNodes":0,"requiresOwner":[]}'};
 for(const trace of [
  [[],[search,rejection]], [[],[search,rejection,propose,accepted]], [[],[search,{output:'{}'}]],
  [[],[propose,{output:'参数错误'}]], [[],[propose,{output:'{"pending":true,"total":0}'}]],
  [[propose],[propose,propose,accepted]], [[],[propose,{output:'参数错误，未执行。查询须为文本，起点为非负整数字符串。'}]]
 ]) assert.throws(()=>evaluation.replayTurn(trace));
});

test('U3 distinguish a rejected inner field, reject unknown receipts',()=>{
 const call={name:'aurora_propose_gsa_patch',args:'{}'};
 const replay=output=>evaluation.replayTurn([[],[call,{output}]]);
 assert.deepEqual(replay('参数错误，未执行。patchJSON 位置 6。请提供一个完整 JSON 字符串，不能有重复键或尾随内容。'),['patchJSON']);
 assert.throws(()=>replay('参数错误，未执行。anyField 未知。'));
});

test('U6 the exact proposal conflict is a rejection, never a saved draft or a search result',()=>{
 const propose={name:'aurora_propose_gsa_patch',args:'{}'};
 const search={name:'aurora_search_sources',args:'{}'};
 const conflict={output:'依据或许可已变化。停用旧依据，只能在当前许可内重新核实。'};
 const accepted={output:'{"pending":true,"changed":[],"newNodes":0,"requiresOwner":[]}'};
 const prior=[propose,conflict];
 const current=[...prior,propose,conflict];
 assert.deepEqual(evaluation.replayTurn([prior,current]),['revisionConflict']);
 assert.deepEqual(evaluation.replayTurn([prior,current,[...current,propose,accepted]]),['revisionConflict','accepted']);
 assert.throws(()=>evaluation.replayTurn([[],[search,conflict]]));
 assert.throws(()=>evaluation.replayTurn([[],[propose,{output:conflict.output+' 已保存'}]]));
});

test('R1 original 72 plus a separate first M5 share one budget and cannot be relabelled',()=>{
 const events=[];
 let micro=0;
 const one=(label,round=1)=>{
  const id=String(events.length),key=id+'-1';
  events.push({kind:'turn',id,label,round,micro},
   {kind:'reserve',id,label,round,key,micro:micro+1800000},
   {kind:'settle',key,tokens:2,micro:micro+=3});
 };
 one('M5');events.push({kind:'m5',id:'0',pass:true,micro});
 const classes=['single','source','manual','reuse','recall','new','rework'];
 for(const g of [1,2,3])for(const [i,c] of classes.entries()){
  for(const tag of g===1?(i%2?['C1','base']:['base','C1']):['C'+g]){
   for(let j=1;j<=[1,2,3,2,5,2,2][i];j++)one(tag+'-'+c,j);
  }
 }
 for(const l of ['blind-A','blind-B']){one(l);one(l,2);}
 const check=evaluation.accountV3;
 assert.deepEqual(check(events),{turns:73,m5:1,main:72,requests:73,pending:0,tokens:146,micro:219});
 assert.throws(()=>account(events.filter(x=>x.kind!=='m5')));
 const head=events.slice(0,4),first=head[0],decision=head[3];
 for(const [i,delta] of [[0,{label:'base-single'}],[3,{pass:false}],[3,{pass:1}],[3,{id:'4'}],[4,{round:2}],[4,{label:'M5'}],[4,{label:'blind-A'}],[4,{label:'C1-single'}],[4,{id:'0'}],[5,{micro:1800000}],[6,{tokens:300001}]]){
  assert.throws(()=>check(events.with(i,{...events[i],...delta})));
 }
 for(const bad of [[first,{...decision,micro:0}],head.slice(0,2).concat({...decision,micro:1800000}),
  head.concat(decision),events.filter(x=>x.kind!=='m5'),events.concat({...first,id:'extra',label:'blind-B',round:3,micro}),
  events.slice(0,7).concat({...head[1],key:'0-2',micro:1800006})])assert.throws(()=>check(bad));
 assert.equal(check(head.slice(0,2)).micro,1800000);
 assert.equal(check(head.slice(0,3).concat({...decision,pass:false})).main,0);
});

test('R1 settlements cannot reset the cumulative cap or spend beyond the per-turn token limit',()=>{
 const rows=[];
 let total=0;
 for(const [i,label] of ['M5','base-single','C1-single','C1-source','base-source'].entries()){
  const id=String(i),round=1;
  rows.push({kind:'turn',label,id,round,micro:total});
  const calls=i===4?6:1;
  for(let j=1;j<=calls;j++){
   const key=id+'-'+j;
   rows.push({kind:'reserve',id,key,label,round,micro:total+=1800000});
   if(i!==4)rows.push({kind:'settle',key,tokens:300000,micro:total+=450000-1800000});
  }
  if(!i)rows.push({kind:'m5',id,pass:true,micro:total});
 }
 const check=evaluation.accountV3;
 assert.equal(check(rows).micro,12600000);
 assert.throws(()=>check(rows.slice(0,2).concat({kind:'settle',key:'0-1',tokens:300001,micro:450002})));
 assert.throws(()=>check(rows.concat({kind:'turn',id:'late',label:'base-source',round:2,micro:total})));
});

test('R1 cumulative reservations include M5 even at the last request of a turn',()=>{
 const rows=[];
 let micro=0;
 for(const [label,n] of [['M5',1],['base-single',1],['C1-single',1],['C1-source',2],['base-source',2],
  ['base-manual',3],['C1-manual',1]]){
  for(let round=1;round<=n;round++){
   const id=label+round;
   rows.push({kind:'turn',id,label,round,micro});
   for(let j=1;j<=(id==='C1-manual1'?6:1);j++){
    const key=id+'-'+j;
    rows.push({kind:'reserve',id,label,round,key,micro:micro+=1800000});
    if(id!=='C1-manual1')rows.push({kind:'settle',key,tokens:300000,micro:micro+=450000-1800000});
   }
   if(label==='M5')rows.push({kind:'m5',id,pass:true,micro});
  }
 }
 assert.equal(evaluation.accountV3(rows.slice(0,-1)).micro,13500000);
 assert.equal(micro,15300000);
 assert.throws(()=>evaluation.accountV3(rows));
});

test('R6 pair planned and committed facts by ID without treating a receipt as product acceptance',async()=>{
 const {checkReadback}=await import('../../scripts/gsa-evaluation.mjs');
 const nodes=['goal','strategy','action','action','strategy','action','action'].map((kind,i)=>({
  kind,nodeId:'n'+i,dependencies:i===3?['n2']:[],mode:kind==='action'?(i===2||i===6?'self':'handoff'):'',
  recipient:i===3?'甲':i===5?'乙':'',day:i===2?'2027-01-04':i===3?'2027-01-05':'',due:i===3?'2027-01-06':''}));
 const bindings=nodes.map(({kind,nodeId},i)=>({kind,nodeId,id:'o'+i,effect:'new'}));
 const intents=nodes.slice(2,4).map(({nodeId,day},i)=>({nodeId,taskId:bindings[i+2].id,day,action:i?'prepare':'self'}));
 const items=nodes.map((n,i)=>({...n,...bindings[i],current:{due:n.due}})).reverse();
 const duties=items.filter(x=>x.kind==='action').map(x=>({nodeId:x.nodeId,object:x.id,duty:{mode:x.mode,recipient:x.recipient},brief:{current:'',draft:'个人'}}));
 const sample={nodes,receipt:{state:'committed',newCase:true,bindings,intents},items,duties};
 assert.equal(checkReadback(sample),true);
 for(const change of [
  x=>x.items.pop(),x=>x.items[0].nodeId=x.items[1].nodeId,x=>x.receipt.bindings[1].id=x.receipt.bindings[0].id,
  x=>x.items[3].dependencies=[],x=>x.items[3].current.due='',x=>x.duties[0].brief.current='正式',
  x=>x.duties[1].duty.recipient='',x=>x.duties[0].object=x.duties[1].object,
  x=>x.receipt.intents[0].action='prepare',x=>x.receipt.intents[0].taskId=x.receipt.intents[1].taskId,
  x=>x.receipt.intents[1].day=x.nodes[3].due,x=>x.receipt.intents.pop()]){
  const other=structuredClone(sample);change(other);assert.throws(()=>checkReadback(other));
 }
});
