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
