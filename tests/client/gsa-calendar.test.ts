import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {validDay,workDay,actionName} from '../../src/shared/daily.ts';
import {validPersonal} from '../../src/shared/backup.ts';
import {shift,inverse,move} from '../../src/shared/calendar.ts';
import {editWorkspacePersonal,loadWorkspacePersonal} from '../../src/client/workspace-personal.ts';
import {allowInitialApply,takeInitialApply,reconcile,markOrigin} from '../../src/client/gsa-calendar.ts';
import type {Submission} from '../../src/shared/gsa.ts';

const id=randomUUID,today=workDay(),w=id(),actor='owner';
function context(){
 const values=new Map<string,string>();
 let quota=0,writes=0;
 const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{
  if(k.startsWith('aurora.wh.personal:')&&++writes===quota)throw Error('quota');values.set(k,v);
 }} as Storage;
 const receipt:Submission={state:'committed',draftId:id(),operationId:id(),caseId:id(),version:1,newCase:true,
  bindings:[],intents:(['self','prepare'] as const).map((action,i)=>({taskId:id(),nodeId:id(),action,day:shift(today,i+1)}))};
 for(const i of receipt.intents)receipt.bindings.push({kind:'action',id:i.taskId,nodeId:i.nodeId,effect:'new',version:1});
 const items=receipt.intents.map(i=>({task:i.taskId,action:[i.action,receipt.operationId,i.nodeId].join(':')}));
 const lock=async<T>(_key:string,fn:()=>T|Promise<T>)=>fn();
 const inspect=async()=>new Map(items.map(item=>[item.action,'ready' as const]));
 const run=(how:'enter'|'repair'|'read')=>reconcile(w,actor,receipt,
  how==='enter'&&!takeInitialApply(receipt.operationId)?'read':how,storage,lock,inspect);
 const read=()=>loadWorkspacePersonal(w,actor,storage,lock);
 const edit=(m:ReturnType<typeof move>)=>editWorkspacePersonal(w,actor,m,storage,lock,async()=>{});
 return {items,read,edit,receipt,storage,run,values,inspect,limit(n:number){quota=n},total:()=>writes};
}
test('T15 13/14 quota after first, reopen, moved item, undo removal, original device only',async()=>{
 const {read,edit,run,receipt,storage,limit,items,total}=context();
 assert.deepEqual((await run('repair')).map(x=>x.state),['unknown','unknown']);
 markOrigin(w,actor,receipt.draftId,receipt.operationId,storage);
 allowInitialApply(receipt.operationId);
 limit(2);
 const [a,b]=receipt.intents;
 assert.deepEqual((await run('enter')).map(x=>x.state),['placed','missing']);
 assert.equal((await read()).days!.flatMap(d=>d.items).length,1);
 assert.deepEqual((await run('enter')).map(x=>x.state),['placed','missing']);
 const later=shift(today,36),one=items[0]!;
 await edit(move((await read()).days!,one,a!.day,later));
 const fixed=await run('repair');assert.deepEqual(fixed.map(x=>x.day),[later,b!.day]);
 const count=total();await run('repair');assert.equal(total(),count);
 const remove=move((await read()).days!,one,later,null);await edit(remove);
 assert.deepEqual((await run('repair')).map(x=>x.state),['removed','placed']);
 await edit(inverse(remove));assert.equal((await run('read'))[0]!.day,later);
 const restored=await read();assert(validPersonal(restored,w,actor));
 assert(!validPersonal({...restored,days:[...restored.days!,{date:shift(today,40),items:[one]}]},w,actor));
 assert(!validDay({date:today,items:[{...one,action:'self:1'}]}));assert.equal(actionName(one.action),'本人自做');
 assert.equal(actionName(items[1]!.action),'准备交接');
});
test('T15 过期、失去资格、锁占用与损坏存储保留原文',async()=>{
 const {run,receipt,storage,inspect,read,values}=context();
 markOrigin(w,actor,receipt.draftId,receipt.operationId,storage);
 allowInitialApply(receipt.operationId);
 receipt.intents[0]!.day=shift(today,-1);
 const busy=async<T>():Promise<T>=>{throw Error('busy')};
 assert((await reconcile(w,actor,receipt,'enter',storage,busy,inspect)).every(x=>x.state==='unknown'));
 const lock=async<T>(_k:string,f:()=>T|Promise<T>)=>f();
 const blocked=await reconcile(w,actor,receipt,'repair',storage,lock,async()=>new Map());
 assert(blocked.every(x=>x.state==='unknown'));assert.equal((await read()).days,undefined);
 assert.deepEqual((await run('repair')).map(x=>x.state),['expired','placed']);
 const k=[...values.keys()].find(x=>x.startsWith('aurora.wh.personal:'))!;
 values.set(k,'broken');assert((await run('repair')).every(x=>x.state==='unknown'));assert.equal(values.get(k),'broken');
});

test('T15 busy entry is not an authorization to silently retry, lost eligibility stops the write',async()=>{
 const {receipt,storage,inspect,run,total}=context();
 markOrigin(w,actor,receipt.draftId,receipt.operationId,storage);
 allowInitialApply(receipt.operationId);
 const busy=async<T>():Promise<T>=>{throw Error('busy')};
 assert(takeInitialApply(receipt.operationId));
 await reconcile(w,actor,receipt,'enter',storage,busy,inspect);
 assert.deepEqual((await run('enter')).map(x=>x.state),['missing','missing']);
 const lock=async<T>(_k:string,f:()=>T|Promise<T>)=>f();
 const rows=await reconcile(w,actor,receipt,'repair',storage,lock,async(_w,_a,r)=>r.intents.length===2?inspect():new Map());
 assert.deepEqual(rows.map(x=>x.state),['unknown','unknown']);assert.equal(total(),0);
});

test('T15 a quota error marking the attempt cannot authorize a subsequent page load',async()=>{
 const {receipt,storage,run,total}=context();
 markOrigin(w,actor,receipt.draftId,receipt.operationId,storage);
 allowInitialApply(receipt.operationId);
 const save=storage.setItem;
 storage.setItem=(k,v)=>{if(v.startsWith('seen/'))throw Error('quota');save(k,v)};
 assert.deepEqual((await run('enter')).map(x=>x.state),['unknown','unknown']);
 storage.setItem=save;
 assert.deepEqual((await run('enter')).map(x=>x.state),['missing','missing']);
 assert.equal(total(),0);
 assert.deepEqual((await run('repair')).map(x=>x.state),['placed','placed']);
 assert.equal(total(),2);
});

test('T15 carry preserves yesterday and moving future to today leaves only one active placement',async()=>{
 const {receipt,storage,run,items,edit,read,values}=context();
 markOrigin(w,actor,receipt.draftId,receipt.operationId,storage);
 allowInitialApply(receipt.operationId);await run('enter');
 const key=[...values.keys()].find(x=>x.startsWith('aurora.wh.personal:'))!;
 const prior=await read(),yesterday=shift(today,-1);
 prior.days![0]!.date=yesterday;values.set(key,JSON.stringify(prior));
 const lock=async<T>(_k:string,f:()=>T|Promise<T>)=>f();
 const state=await editWorkspacePersonal(w,actor,{kind:'daily',date:today,add:items},storage,lock,async()=>{});
 assert.deepEqual(state.days?.find(d=>d.date===yesterday),prior.days![0]);
 assert.deepEqual(state.days?.filter(d=>d.date>=today).flatMap(d=>d.items),items);
 assert.deepEqual((await run('repair')).map(i=>i.day),[today,today]);
 const later=shift(today,30),one=items[0]!;
 const change=move(state.days!,one,null,later);
 const moved=await edit(change);
 assert.deepEqual(moved.days?.find(d=>d.date===today)?.items,[items[1]]);
 assert.deepEqual(moved.days?.find(d=>d.date===yesterday),prior.days![0]);
 assert.equal((await run('read'))[0]?.day,later);
 await edit(inverse(change));
 const removed=await edit(move((await read()).days!,one,today,null));
 assert.deepEqual(removed.removedPlans,[one]);
 assert.equal((await run('repair'))[0]?.state,'removed');
});

test('T15 failed receipt lookup consumes the entry before Back and before retry',async()=>{
 const {receipt,run,storage,total}=context();
 markOrigin(w,actor,receipt.draftId,receipt.operationId,storage);
 allowInitialApply(receipt.operationId);
 assert(takeInitialApply(receipt.operationId));
 // Simulate a failed lookup. No scheduling component mounted on that entry.
 assert.deepEqual((await run('enter')).map(i=>i.state),['missing','missing']);
 assert.equal(total(),0);
});

test('O5 same-device missing only, moved and removed are final even after stale automatic entry',async()=>{
 const {read,edit,storage,total}=context(),draftId=id(),origin=id(),taskId=id(),day=shift(today,1);
 const {singleSchedule,markSingle}=await import('../../src/client/gsa-calendar.ts');
 const receipt={contract:'aurora.single/1' as const,draftId,origin,taskId,day,due:'',revision:3};
 const item={task:taskId,action:'solo:'+draftId};
 const run=(how:'read'|'enter'|'repair')=>singleSchedule(w,actor,receipt,how,storage,async(_k,f)=>f(),async()=>'ready');
 assert.equal((await run('repair')).state,'unknown');
 markSingle(w,actor,draftId,origin,storage);
 assert.equal((await run('read')).state,'missing');assert.equal(total(),0);
 assert.equal((await run('repair')).state,'placed');
 const later=shift(day,32);await edit(move((await read()).days!,item,day,later));
 assert.equal((await run('enter')).day,later);
 await edit(move((await read()).days!,item,later,null));
 assert.equal((await run('repair')).state,'removed');assert(validPersonal(await read(),w,actor));
});
