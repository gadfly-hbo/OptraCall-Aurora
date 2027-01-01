import {readMail} from './mail-api.ts';
import {applyMove,type CalendarChange} from '../shared/calendar.ts';
import {backupBase,generation} from './workspace-generation.ts';
import {managementValidation as v} from './management-api.ts';
import {reminder,validPersonal as valid,type WorkspacePersonal,type ReminderPreference} from '../shared/backup.ts';
export type {WorkspacePersonal,ReminderPreference} from '../shared/backup.ts';
import {changeDay,workDay,plannedAction,type DayPlan,type DayChange} from '../shared/daily.ts';
export type PersonalAction=DayChange|CalendarChange|{kind:'pin';id:string;pinned:boolean}|{kind:'move_pin';id:string;direction:-1|1}|{kind:'reminder';id:string;patch:Partial<ReminderPreference>}|{kind:'read_many';ids:string[];at:string}|{kind:'recommendation';patch:Partial<Pick<WorkspacePersonal['recommendation'],'collapsed'|'hiddenUntil'>>}|{kind:'recommendation_hide';id:string;until:string}|{kind:'recommendation_restore'}|{kind:'intro';value:WorkspacePersonal['intro']};
export type PersonalLock=<T>(name:string,action:()=>T|Promise<T>)=>Promise<T>;
export const personalKey=(w:string,a:string)=>`aurora.wh.personal:${w}:${encodeURIComponent(a)}`+(generation?':'+generation:'');
const ownerKey=(w:string)=>'aurora.wh.legacy-pin-owner:'+w;
const empty=(w:string,a:string):WorkspacePersonal=>({contract:'aurora.personal/1',workspaceId:w,actorId:a,revision:0,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null,hiddenCases:{}},intro:'new'});
export const emptyReminder=():ReminderPreference=>({readAt:null,hidden:false,snoozedUntil:null});
const nativeLock:PersonalLock=(name,action)=>{if(typeof navigator==='undefined'||!navigator.locks)return Promise.reject(Error('Concurrent preference preservation unavailable'));return navigator.locks.request(name,action);};
function scope(w:string,a:string){if(!v.id(w)||typeof a!=='string'||!a||a.length>500)throw Error('Invalid personal scope');}
function read(w:string,a:string,storage:Storage):WorkspacePersonal|null {const raw=storage.getItem(personalKey(w,a));if(raw===null)return null;const x:unknown=JSON.parse(raw);if(!valid(x,w,a))throw Error('Original personal preferences unreadable and preserved');return x;}
/** One-time provenance for the former single-operator workspace-only pin slot. Original bytes are retained. */
export async function loadWorkspacePersonal(w:string,a:string,storage:Storage=localStorage,lock:PersonalLock=nativeLock):Promise<WorkspacePersonal>{scope(w,a);const current=read(w,a,storage);if(current)return current;
 if(generation){
  const result=await fetch(backupBase+'status',{cache:'no-store'}),state=await result.json();
  if(!result.ok||state.token!==generation||!valid(state.personal,w,a))throw Error('Restored preferences unavailable');
  return read(w,a,storage)??state.personal;
 }
 return lock('aurora.wh.legacy-pins:'+w,()=>{const latest=read(w,a,storage);if(latest)return latest;const state=empty(w,a),rawOwner=storage.getItem(ownerKey(w));let owner:string|null=null;if(rawOwner!==null){const o:unknown=JSON.parse(rawOwner);if(!v.record(o)||Object.keys(o).length!==1||!v.str(o.actorId)||!o.actorId)throw Error('Legacy owner scope unreadable and preserved');owner=o.actorId;}if(owner!==null&&owner!==a)return state;const old=storage.getItem('aurora.pins.'+w);if(old===null)return state;const pins:unknown=JSON.parse(old);if(!Array.isArray(pins)||!pins.every(v.id)||new Set(pins).size!==pins.length)throw Error('Original legacy pins unreadable and preserved');if(owner===null)storage.setItem(ownerKey(w),JSON.stringify({actorId:a}));return {...state,pins:[...pins]};});
}
function withDays(state:WorkspacePersonal,days:DayPlan[]):WorkspacePersonal{
 const today=workDay(),active=(list:DayPlan[])=>list.filter(d=>d.date>=today).flatMap(d=>d.items);
 const present=new Set(active(days).map(i=>i.action));
 const removed=[...state.removedPlans??[],...active(state.days??[])]
  .filter(i=>plannedAction(i.action)&&!present.has(i.action));
 const next={...state,days};
 if(removed.length)next.removedPlans=removed;
 else delete next.removedPlans;
 return next;
}
function apply(state:WorkspacePersonal,action:PersonalAction):WorkspacePersonal {
 if(action.kind==='calendar')return withDays(state,applyMove(state.days??[],action));
 if(action.kind==='daily')return withDays(state,changeDay(state.days??[],action));
 if(action.kind==='pin'){if(!v.id(action.id)||typeof action.pinned!=='boolean')throw Error('Invalid pin');const exists=state.pins.includes(action.id);return exists===action.pinned?state:{...state,pins:action.pinned?[...state.pins,action.id]:state.pins.filter(id=>id!==action.id)};}
 if(action.kind==='move_pin'){if(!v.id(action.id)||![-1,1].includes(action.direction))throw Error('Invalid pin move');const index=state.pins.indexOf(action.id),next=index+action.direction;if(index<0||next<0||next>=state.pins.length)return state;const pins=[...state.pins];[pins[index],pins[next]]=[pins[next]!,pins[index]!];return {...state,pins};}
 if(action.kind==='reminder'){if(!action.id||action.id.length>=1000||!v.record(action.patch)||Object.keys(action.patch).some(k=>!['readAt','hidden','snoozedUntil'].includes(k)))throw Error('Invalid reminder preference');const value={...(state.notifications[action.id]??emptyReminder()),...action.patch};if(!reminder(value))throw Error('Invalid reminder patch');return {...state,notifications:{...state.notifications,[action.id]:value}};}
 if(action.kind==='read_many'){if(!Array.isArray(action.ids)||!action.ids.every(id=>typeof id==='string'&&id.length>0&&id.length<1000)||!v.instant(action.at))throw Error('Invalid reminder read scope');const entries=new Map(Object.entries(state.notifications));for(const id of action.ids)entries.set(id,{...(entries.get(id)??emptyReminder()),readAt:action.at});return {...state,notifications:Object.fromEntries(entries)};}
 if(action.kind==='recommendation'){if(!v.record(action.patch)||Object.keys(action.patch).some(k=>!['collapsed','hiddenUntil'].includes(k)))throw Error('Invalid recommendation patch');return {...state,recommendation:{...state.recommendation,...action.patch}};}
 if(action.kind==='recommendation_hide'){if(!v.id(action.id)||!v.instant(action.until))throw Error('Invalid recommendation hide');return {...state,recommendation:{...state.recommendation,hiddenCases:{...state.recommendation.hiddenCases,[action.id]:action.until}}};}
 if(action.kind==='recommendation_restore')return {...state,recommendation:{...state.recommendation,hiddenUntil:null,hiddenCases:{}}};
 if(action.kind==='intro'){if(!['new','skipped','seen'].includes(action.value))throw Error('Invalid intro state');return {...state,intro:action.value};}throw Error('Unknown preference action');
}
/** Native per-key browser lock + latest-field intent merge; no business writes or second reminder ledger. */
async function verifyAction(w:string,a:string,change:CalendarChange){
 const box=await readMail(new AbortController().signal);
 const row=box.threads.find(t=>t.task.item.id===change.item.task);
 if(box.workspace.id!==w||box.actor.id!==a||!row||['done','terminated'].includes(row.task.item.status)||
    !row.daily?.choices.includes(change.item.action))throw Error('Action has changed');
}
export async function editWorkspacePersonal(w:string,a:string,action:PersonalAction,storage:Storage=localStorage,lock:PersonalLock=nativeLock,verify=verifyAction):Promise<WorkspacePersonal>{
 scope(w,a);
 return lock(personalKey(w,a),async()=>{
 if(action.kind==='calendar')await verify(w,a,action);
 if(action.kind==='daily'&&'add'in action)for(const item of action.add)if(plannedAction(item.action))
  await verify(w,a,{kind:'calendar',item,today:action.date,before:[],after:[],absent:[]});
 const state=await loadWorkspacePersonal(w,a,storage,lock),next=apply(state,action);if(next===state)return state;if(state.revision===Number.MAX_SAFE_INTEGER)throw Error('Preference revision exhausted');const saved={...next,revision:state.revision+1};if(!valid(saved,w,a))throw Error('Invalid personal result');const bytes=JSON.stringify(saved);
 storage.setItem(personalKey(w,a),bytes);
 if(storage.getItem(personalKey(w,a))!==bytes)throw Error('Personal result unknown');
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('aurora:personal-change',{detail:{workspaceId:w,actorId:a}}));return saved;});}
