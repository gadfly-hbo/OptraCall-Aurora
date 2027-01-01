import {generation} from './workspace-generation.ts';
import {assistantClient} from './assistant-api.ts';
import {readMail} from './mail-api.ts';
import {editWorkspacePersonal,loadWorkspacePersonal,personalKey,type PersonalLock} from './workspace-personal.ts';
import {move,realDate} from '../shared/calendar.ts';
import {plannedAction,sameAction,workDay} from '../shared/daily.ts';
import type {Submission} from '../shared/gsa.ts';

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
    const read=()=>loadWorkspacePersonal(w,a,storage,lock);
    try{
     const state=await read(),days=state.days??[];
     const latest=(list:typeof days)=>list.filter(d=>d.items.some(x=>sameAction(x,item)))
      .sort((a,b)=>b.date.localeCompare(a.date))[0];
     const actual=latest(days);
     if(available.get(row.action)==='done'){row.state='done';continue}
     if(state.removedPlans?.some(x=>sameAction(x,item))){row.state='removed';continue}
     if(available.get(row.action)!=='ready')continue;
     if(actual){row.state=actual.date<workDay()?'expired':'placed';row.day=actual.date;continue}
     if(i.day<workDay()){row.state='expired';continue}
     row.state='missing';
     if(!write||storage.getItem(key)!==checked)continue;
     try{
      // Recheck action eligibility and use the existing day CAS, without re-entering our own lock.
      await editWorkspacePersonal(w,a,move(days,item,null,i.day),storage,held,async()=>{
       row.state='unknown';
       const current=await inspect(w,a,{...r,intents:[i]});
       if(current.get(row.action)!=='ready'||storage.getItem(key)!==checked)throw Error('Action changed');
       row.state='missing';
      });
     }catch{ /* A failed write may still have reached the store. Read the exact key. */ }
     const after=await read(),present=latest(after.days??[]);
     if(present){row.state='placed';row.day=present.date}
    }catch{row.state='unknown'}
   }
   return rows;
  });
 }catch{return rows}
}
