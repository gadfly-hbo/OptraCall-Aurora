import {test} from 'node:test';
import assert from 'node:assert/strict';
import {account,grade} from '../../scripts/gsa-evaluation.mjs';

test('O6 no new spend beyond either cap, incomplete billing stays reserved, settlements cannot repeat',()=>{
 const turn={kind:'turn',id:'T'},hold={kind:'reserve',id:'T',key:'R'},done={kind:'settle',key:'R',tokens:11};
 assert.deepEqual(account([turn,hold]),{turns:1,requests:1,pending:1,tokens:0,micro:1800000});
 assert.equal(account([turn,hold,done]).micro,17);
 for(const delta of [done,{...done,tokens:0},{...done,tokens:1178001}]){
  assert.throws(()=>account([turn,hold,...(delta===done?[done]:[]),delta]));
 }
 assert.throws(()=>account([turn,turn]));assert.throws(()=>account([hold]));
 assert.throws(()=>account([turn,...Array.from({length:7},(_,i)=>({...hold,key:String(i)}))]));
 const batch=Array.from({length:72},(_,i)=>({...turn,id:String(i)}));
 assert.equal(account(batch).turns,72);assert.throws(()=>account([...batch,turn]));
 const calls=batch.slice(0,9).flatMap(x=>[x,{...hold,id:x.id,key:x.id}]);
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
