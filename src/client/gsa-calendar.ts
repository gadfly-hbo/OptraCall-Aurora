import {generation} from './workspace-generation.ts';
import {assistantClient} from './assistant-api.ts';
import {readMail} from './mail-api.ts';
import {editWorkspacePersonal,loadWorkspacePersonal,personalKey,type PersonalLock} from './workspace-personal.ts';
import {move,realDate} from '../shared/calendar.ts';
import {plannedAction,sameAction,workDay} from '../shared/daily.ts';
import type {SingleReceipt,Submission} from '../shared/gsa.ts';

type Fact='ready'|'done';
type State='unknown'|'missing'|'placed'|'removed'|'expired'|'done';
export interface ScheduleRow {state:State;day:string;action:string}
const native:PersonalLock=(name,fn)=>navigator.locks.request(name,{ifAvailable:true},held=>{
 if(!held)throw Error('Personal calendar busy');
 return fn();
});
const held:PersonalLock=async(_name,fn)=>fn();
const marker=(w:string,a:string,draft:string)=>['aurora.gsa.calendar',w,a,generation,draft].join('/');

// Only the live transition from a pending submission may attempt an automatic write.
// Refresh, Back and other tabs can inspect the receipt but never regain that permission.
let arrival='';
function expire(){
 arrival='';
 if(typeof window!=='undefined'){
  window.removeEventListener('popstate',expire);
  window.removeEventListener('pagehide',expire);
 }
}
export function allowInitialApply(operationId:string){
 arrival=operationId;
 if(typeof window!=='undefined'){
  window.addEventListener('popstate',expire);
  window.addEventListener('pagehide',expire);
 }
}
export function takeInitialApply(operationId:string){
 const allowed=!!arrival&&arrival===operationId;
 expire();
 return allowed;
}

// Origin is a local recovery hint only. It is not transferred with the personal archive.
export function markOrigin(w:string,a:string,draft:string,operation:string,storage:Storage=localStorage){
 storage.setItem(marker(w,a,draft),operation);
}
async function facts(w:string,a:string,r:Submission){
 const api=assistantClient(w,a),scope=await api.modes();
 const box=await readMail(new AbortController().signal);
 const result=new Map<string,Fact>();
 if(box.workspace.id!==w||box.actor.id!==a)return result;
 for(const i of r.intents){
  const row=box.threads.find(t=>t.task.item.id===i.taskId);
  if(!row?.daily||row.task.item.caseId!==r.caseId||row.collaboration!=='ready')continue;
  const key=[i.action,r.operationId,i.nodeId].join(':');
  if(row.daily.completed.includes(key))result.set(key,'done');
  else if(scope.modes[i.taskId]===(i.action==='self'?'self':'handoff')&&row.daily.choices.includes(key))result.set(key,'ready');
 }
 return result;
}
export async function reconcile(w:string,a:string,r:Submission,how:'enter'|'repair'|'read',storage:Storage=localStorage,
 lock:PersonalLock=native,inspect:typeof facts=facts):Promise<ScheduleRow[]>{
 const rows:ScheduleRow[]=r.intents.map(i=>({action:[i.action,r.operationId,i.nodeId].join(':'),day:i.day,state:'unknown'}));
 if(!rows.length)return rows;
 const key=marker(w,a,r.draftId),checked='seen/'+r.operationId;
 try{
  const origin=storage.getItem(key);
  if(origin!==r.operationId&&origin!==checked)return rows;
  const write=how==='repair'||how==='enter'&&origin===r.operationId;
  // Consume the automatic attempt even if the personal calendar is already busy.
  if(write&&origin!==checked)storage.setItem(key,checked);
  return await lock(personalKey(w,a),async()=>{
   if(storage.getItem(key)!==(write?checked:origin))return rows;
   const available=await inspect(w,a,r);
   for(const [index,i] of r.intents.entries()){
    const row=rows[index]!,item={task:i.taskId,action:row.action};
    if(!plannedAction(row.action)||!realDate(i.day)||!r.bindings.some(b=>b.kind==='action'&&b.effect==='new'&&b.nodeId===i.nodeId&&b.id===i.taskId))continue;
    await place(w,a,row,item,i.day,storage,lock,write,()=>storage.getItem(key)===checked,
     available.get(row.action),async()=>(await inspect(w,a,{...r,intents:[i]})).get(row.action));
   }
   return rows;
  });
 }catch{return rows}
}


// Both flows use the same eligibility recheck, removal history, day CAS and readback.
// The caller holds the personal lock. A single task has no composition or node id.
async function place(w:string,a:string,row:ScheduleRow,item:{action:string;task:string},day:string,
 storage:Storage,lock:PersonalLock,write:boolean,owned:()=>boolean,fact:Fact|undefined,recheck:()=>Promise<Fact|undefined>){
 const read=()=>loadWorkspacePersonal(w,a,storage,lock);
 try{
  const state=await read(),days=state.days??[];
  const latest=(list:typeof days)=>list.filter(d=>d.items.some(x=>sameAction(x,item)))
   .sort((a,b)=>b.date.localeCompare(a.date))[0];
  const actual=latest(days);
  if(fact==='done'){row.state='done';return}
  if(state.removedPlans?.some(x=>sameAction(x,item))){row.state='removed';return}
  if(fact!=='ready')return;
  if(actual){row.state=actual.date<workDay()?'expired':'placed';row.day=actual.date;return}
  if(day<workDay()){row.state='expired';return}
  row.state='missing';
  if(!write||!owned())return;
  try{
   // Recheck action eligibility and use the existing day CAS, without re-entering our own lock.
   await editWorkspacePersonal(w,a,move(days,item,null,day),storage,held,async()=>{
    row.state='unknown';
    const current=await recheck();
    if(current!=='ready'||!owned())throw Error('Action changed');
    row.state='missing';
   });
  }catch{ /* A failed write may still have reached the store. Read the exact key. */ }
  const after=await read(),present=latest(after.days??[]);
  if(present){row.state='placed';row.day=present.date}
 }catch{row.state='unknown'}
}

const singleKey=(w:string,a:string,id:string,origin:string)=>marker(w,a,id)+'/single/'+origin;
export function markSingle(w:string,a:string,id:string,origin:string,storage:Storage=localStorage){
 const key=singleKey(w,a,id,origin);
 storage.setItem(key,'pending');
 if(storage.getItem(key)!=='pending')throw Error('Storage unavailable');
}
export async function singleFact(w:string,a:string,r:SingleReceipt):Promise<Fact|undefined>{
 const box=await readMail(new AbortController().signal);
 const t=box.threads.find(x=>x.task.item.id===r.taskId),key='solo:'+r.draftId;
 if(box.workspace.id!==w||box.actor.id!==a||!t?.daily||t.task.item.caseId!==null||t.collaboration!=='ready')return;
 if(t.daily.completed.includes(key))return 'done';
 if(t.daily.choices.includes(key))return 'ready';
}
export async function singleSchedule(w:string,a:string,r:SingleReceipt,how:'enter'|'repair'|'read',
 storage:Storage=localStorage,lock:PersonalLock=native,inspect:typeof singleFact=singleFact){
 const row:ScheduleRow={state:'unknown',day:r.day,action:'solo:'+r.draftId};
 const key=singleKey(w,a,r.draftId,r.origin);
 try{
  const prior=storage.getItem(key);
  if(!realDate(r.day)||!plannedAction(row.action)||prior!=='pending'&&prior!=='seen')return row;
  const write=how==='repair'||how==='enter'&&prior==='pending';
  if(write)storage.setItem(key,'seen');
  await lock(personalKey(w,a),async()=>{
   const check=()=>inspect(w,a,r);
   await place(w,a,row,{action:row.action,task:r.taskId},r.day,storage,lock,write,
    ()=>storage.getItem(key)==='seen',await check(),check);
  });
 }catch{row.state='unknown'}
 return row;
}
