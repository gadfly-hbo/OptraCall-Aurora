// Offline validation of the frozen evaluation only. No network or product imports.
// 1.178M tokens x $1.50/M < $1.80. Integer microdollars, rounded up per request.
import assert from 'node:assert/strict';
const hold=1800000;
export function account(events){
 const turns=new Map(),requests=new Set(),pending=new Set();
 let tokens=0,micro=0;
 for(const {kind,id,key,tokens:used} of events){
  if(kind==='turn'){
   assert(typeof id==='string'&&id&&!turns.has(id)&&turns.size<72);
   turns.set(id,0);
  }else if(kind==='reserve'){
   assert(turns.has(id)&&turns.get(id)<6&&typeof key==='string'&&key&&!requests.has(key));
   turns.set(id,turns.get(id)+1);requests.add(key);pending.add(key);micro+=hold;
  }else{
   assert(kind==='settle'&&pending.delete(key)&&Number.isSafeInteger(used)&&used>0&&used<=1178000);
   tokens+=used;micro+=Math.ceil(used*1.5)-hold;
  }
  assert(micro>=0&&micro<=15000000);
 }
 return {turns:turns.size,requests:requests.size,pending:pending.size,tokens,micro};
}

// Only explicit passes count. Missing turns retain their place in the denominator.
export function grade(rows,blind){
 assert(rows.length===7&&rows.every(group=>group.length===3)&&blind.length===2);
 const firstByClass=rows.map(group=>group.filter(x=>x.first===true).length);
 const first=firstByClass.reduce((n,x)=>n+x,0),final=rows.flat().filter(x=>x.final===true).length;
 const unseen=blind.filter(x=>x===true).length;
 return {firstByClass,first,final,unseen,pass:first>=19&&firstByClass.every(n=>n>=2)&&final===21&&unseen===2};
}
