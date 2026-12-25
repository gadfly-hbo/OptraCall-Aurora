import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {changeDay,workDay} from '../../src/shared/daily.ts';
import * as plan from '../../src/shared/calendar.ts';
import {editWorkspacePersonal,loadWorkspacePersonal} from '../../src/client/workspace-personal.ts';
import {validPersonal} from '../../src/shared/backup.ts';

const today='2028-02-28',tomorrow='2028-02-29',a={task:randomUUID(),action:'brief:1'},b={task:a.task,action:'feedback:'+randomUUID()+':2'},c={task:randomUUID(),action:'brief:2'};
const days=[{date:today,items:[a,b,c]},{date:tomorrow,items:[a]}];
test('B04 reject invalid dates, retaining original today-only protection',()=>{
 assert.throws(()=>changeDay(days,{kind:'daily',date:tomorrow,add:[a]},today));
 assert.equal(plan.shift(tomorrow,1),'2028-03-01');
 assert.equal(plan.shift('2028-12-31',1),'2029-01-01');
 assert.equal(plan.monthShift('2028-02-29',12),'2029-02-28');
 for(const date of ['2027-02-29','2028-02-30','2028-04-31','2028-01-01',''])assert.throws(()=>plan.move(days,b,today,date,today));
});
test('D06 D12 preserve versions, exact order, coalesced destination and intervening changes',()=>{
 for(const item of [a,b]){
  const cmd=plan.move(days,item,today,tomorrow,today);
  const next=plan.applyMove(days,cmd,today);
  assert.deepEqual(next[0]!.items,item===a?[b,c]:[a,c]);
  assert.deepEqual(next[1]!.items,item===a?[a]:[a,b]);
  const undo=plan.inverse(cmd);
  assert.deepEqual(plan.applyMove(next,undo,today),days);
  assert.throws(()=>plan.applyMove(next,cmd,today));
  assert.throws(()=>plan.applyMove(days,cmd,tomorrow));
  assert.throws(()=>plan.applyMove([{date:today,items:[c]},next[1]!],undo,today));
 }
});
test('B05 B06 original owner and generation, old shape, failed write leaves bytes, round trip',async()=>{
 const map=new Map<string,string>();let full=false;
 const storage={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{if(full)throw Error('quota');map.set(k,v)}} as Storage;
 const w=randomUUID(),owner='person',lock=async<T>(k:string,fn:()=>T|Promise<T>)=>fn();
 const read=()=>loadWorkspacePersonal(w,owner,storage,lock);
 const initial=await read();assert.equal(initial.days,undefined);
 const t=workDay(),future=plan.shift(t,1);
 const edit=(cmd:plan.CalendarChange)=>editWorkspacePersonal(w,owner,cmd,storage,lock,async()=>{});
 const add=plan.move([],a,null,t,t);
 const one=await edit(add);
 await editWorkspacePersonal(w,owner,{kind:'intro',value:'skipped'},storage,lock);
 const change=plan.move(one.days!,a,t,future,t);
 const raw=[...map];full=true;await assert.rejects(edit(change));assert.deepEqual([...map],raw);
 full=false;const two=await edit(change);assert.equal(two.intro,'skipped');
 assert(validPersonal(JSON.parse(JSON.stringify(two)),w,owner));assert.deepEqual(await read(),two);
 await assert.rejects(edit(change));assert.equal((await loadWorkspacePersonal(w,'other',storage,lock)).days,undefined);
 assert.deepEqual((await edit(plan.inverse(change))).days,one.days);
});
