import {useEffect,useRef,useState} from 'react';
import type {CollaborationInput,CollaborationReceipt,CollaborationView} from '../shared/collaboration-contracts.ts';
import type {StoreContentInput,StoredContent} from '../shared/content-contracts.ts';
import type {TaskRoot} from '../shared/root-contracts.ts';
import {createCollaborationClient,collaborationInput} from './collaboration-api.ts';
import {createContentClient,fileInput} from './content-api.ts';
import {ManagementClientError,managementValidation as v} from './management-api.ts';
export type PendingCollaboration={kind:'command';input:CollaborationInput;taskName:string}|{kind:'file';input:StoreContentInput;taskId:string;taskName:string};
export function pendingKey(w:string,t:string,a:string,op:string){return `aurora.collaboration.${w}.${t}.${a}.${op}.pending`;}
export function validPending(x:unknown,w:string,t:string):x is PendingCollaboration{
 return v.record(x)&&v.str(x.taskName)&&v.record(x.input)&&x.input.workspaceId===w&&v.id(x.input.operationId)&&(x.kind==='file'?x.taskId===t&&Object.keys(x.input).length===7&&v.str(x.input.name)&&!!x.input.name.trim()&&v.integer(x.input.sizeBytes)&&x.input.sizeBytes<=25*1024*1024&&v.str(x.input.sha256)&&/^[a-f0-9]{64}$/u.test(x.input.sha256)&&v.str(x.input.mediaType)&&v.record(x.input.representation)&&Object.keys(x.input.representation).length===1&&x.input.representation.kind==='original_bytes':x.kind==='command'&&collaborationInput(x.input,w,t));
}
export function readPending(w:string,t:string,a:string){const items:PendingCollaboration[]=[];let invalid=false;
 try{for(let n=0;n<localStorage.length;n++){const key=localStorage.key(n);if(!key?.startsWith(`aurora.collaboration.${w}.${t}.${a}.`)||!key.endsWith('.pending'))continue;try{const x:unknown=JSON.parse(localStorage.getItem(key)??'null');if(!validPending(x,w,t)||key!==pendingKey(w,t,a,x.input.operationId))throw Error();items.push(x);}catch{invalid=true;}}}catch{invalid=true;}return {items,invalid};
}
function notify(){window.dispatchEvent(new Event('aurora-collaboration-pending'));}
const api=createCollaborationClient(),content=createContentClient();
export function useCollaboration(task:TaskRoot,stale:boolean,onSaved:(item:TaskRoot)=>void){
 const w=task.workspaceId,t=task.id,[view,setView]=useState<CollaborationView|null>(null),[failed,setFailed]=useState(false),[failure,setFailure]=useState<string|null>(null),[pending,setPending]=useState<PendingCollaboration[]>([]),[storageFailure,setStorageFailure]=useState(false),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[epoch,setEpoch]=useState(0),[uploads,setUploads]=useState<StoredContent[]>([]),[awaiting,setAwaiting]=useState(0);
 const current=useRef<CollaborationView|null>(null),life=useRef(0),mounted=useRef(true),running=useRef(false),uploadAbort=useRef<AbortController|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;life.current++;uploadAbort.current?.abort();};},[]);
 function alive(n:number){return mounted.current&&n===life.current;}
 function accept(next:CollaborationView){if(current.current&&current.current.item.revision>next.item.revision)return;current.current=next;setView(next);}
 function reloadPending(a:string){const next=readPending(w,t,a);setPending(next.items);if(next.invalid)setStorageFailure(true);}
 useEffect(()=>{const abort=new AbortController();void api.view(w,t,abort.signal).then(next=>{if(abort.signal.aborted)return;accept(next);setFailed(false);reloadPending(next.actor.id);}).catch(e=>{if(e.code!=='ABORTED')setFailed(true);});return()=>abort.abort();},[w,t,task.revision,epoch]);
 useEffect(()=>{const listener=()=>{if(current.current)reloadPending(current.current.actor.id);};window.addEventListener('storage',listener);window.addEventListener('aurora-collaboration-pending',listener);return()=>{window.removeEventListener('storage',listener);window.removeEventListener('aurora-collaboration-pending',listener);};},[w,t]);
 function remember(p:PendingCollaboration){const a=current.current?.actor.id;if(!a)return false;try{const key=pendingKey(w,t,a,p.input.operationId),text=JSON.stringify(p),old=localStorage.getItem(key);if(old!==null&&old!==text)throw Error();localStorage.setItem(key,text);reloadPending(a);notify();return true;}catch{setStorageFailure(true);return false;}}
 function forget(p:PendingCollaboration){const a=current.current?.actor.id;if(!a)return;try{localStorage.removeItem(pendingKey(w,t,a,p.input.operationId));reloadPending(a);notify();}catch{setStorageFailure(true);}}
 async function command(input:CollaborationInput,recover=false):Promise<CollaborationReceipt|null>{
  const n=life.current;if(!alive(n)||running.current||!current.current||storageFailure||!recover&&(stale||failed||pending.length>0||current.current.item.revision<task.revision||current.current.revision<awaiting))return null;
  if(!collaborationInput(input,w,t)){setFailure('INVALID_INPUT');return null;}
  const p:PendingCollaboration={kind:'command',input:structuredClone(input),taskName:recover?pending.find(p=>p.input.operationId===input.operationId)?.taskName??task.name:task.name};if(!remember(p))return null;running.current=true;setBusy(true);
  try{const receipt=recover?await api.resolve(p.input):await api.write(p.input);if(!alive(n))return null;
   // A late receipt remains useful, but can never replace a newer known Task.
   if(current.current&&current.current.item.revision<=receipt.item.revision){const next={...current.current,item:receipt.item};current.current=next;setView(next);}setAwaiting(receipt.revision);forget(p);setFailure(null);onSaved(receipt.item);setEpoch(x=>x+1);return receipt;
  }catch(e){if(!alive(n))return null;const error=e instanceof ManagementClientError?e:new ManagementClientError('OUTCOME_UNKNOWN');setFailure(error.code);if(error.code!=='OUTCOME_UNKNOWN'&&(!recover||error.knownUnapplied))forget(p);setEpoch(x=>x+1);return null;}
  finally{running.current=false;if(alive(n))setBusy(false);}
 }
 async function upload(file:File,original?:PendingCollaboration):Promise<StoredContent|null>{
  const n=life.current;if(!alive(n)||running.current||storageFailure||!current.current)return null;running.current=true;setBusy(true);setUploading(true);const abort=new AbortController();uploadAbort.current=abort;let p:PendingCollaboration|undefined=original;
  try{const input=original?.kind==='file'?original.input:await fileInput(w,file,abort.signal);if(!alive(n)||abort.signal.aborted)return null;p={kind:'file',input,taskId:t,taskName:original?.taskName??task.name};if(!remember(p))return null;
   const receipt=original?await content.resolve(input,file,abort.signal):await content.upload(input,file,abort.signal);if(!alive(n)||abort.signal.aborted)return null;forget(p);setUploads(old=>old.some(x=>x.id===receipt.content.id)?old:[...old,receipt.content]);setFailure(null);return receipt.content;
  }catch(e){if(alive(n))setFailure(e instanceof ManagementClientError?e.code:abort.signal.aborted?'ABORTED':'OUTCOME_UNKNOWN');return null;}finally{running.current=false;if(alive(n)){setBusy(false);setUploading(false);}}
 }
 async function recover(p:PendingCollaboration){if(p.kind==='command')return command(p.input,true);const n=life.current;if(!alive(n)||running.current||storageFailure)return null;running.current=true;setBusy(true);
  try{const receipt=await content.resolve(p.input);if(!alive(n))return null;forget(p);setUploads(old=>old.some(x=>x.id===receipt.content.id)?old:[...old,receipt.content]);setFailure(null);return null;}catch(e){if(alive(n))setFailure(e instanceof ManagementClientError?e.code:'OUTCOME_UNKNOWN');return null;}finally{running.current=false;if(alive(n))setBusy(false);}
 }
 return {acceptMarket:(next:CollaborationView)=>{if(mounted.current&&next.item.id===t){accept(next);onSaved(next.item);}},view,failed,failure,pending,storageFailure,busy,uploading,uploads,command,upload,recover,cancelUpload:()=>uploadAbort.current?.abort(),refresh:()=>setEpoch(x=>x+1),canWrite:!!view&&!stale&&!failed&&!busy&&!storageFailure&&!pending.length&&view.item.revision>=task.revision&&view.revision>=awaiting};
}
export type CollaborationController=ReturnType<typeof useCollaboration>;

/** Ordinary drafts are never dispatched by loading them. A new baseline requires an explicit review. */
export function useCollaborationDraft<T extends CollaborationInput>(actorId:string,scope:string,initial:T){
 const [tab]=useState(()=>{try{const key='aurora.collaboration.tab';let id=sessionStorage.getItem(key);if(!id){id=crypto.randomUUID();sessionStorage.setItem(key,id);}return id;}catch{return null;}}),key=`aurora.collaboration.${initial.workspaceId}.${initial.id}.${actorId}.${tab??'unavailable'}.${scope}.draft`;
 const restored=useRef(false);
 const [bad,setBad]=useState(!tab),[draft,setDraft]=useState<T>(()=>{try{const raw=localStorage.getItem(key);if(raw===null)return initial;restored.current=true;const x:unknown=JSON.parse(raw);
 // Old preparation drafts predate the local channel hint. Keep their original manual path.
 if('localChannel' in initial&&v.record(x)){
  if(!('localChannel' in x))x.localChannel='manual';
  if(!['manual','copy','open','directed','direct','invite'].includes(String(x.localChannel)))throw Error();
  if('executionDraft' in initial&&!('executionDraft' in x))x.executionDraft='';
  if(!('mailKey' in x))Object.assign(x,{mailKey:'',mailRevision:0,inviteLine:''});
  if(x.localChannel==='direct'||x.localChannel==='invite')Object.assign(x,{contentIds:[],referenceKeys:[]});
 }
 if(!v.record(x)||Object.keys(x).sort().join()!==Object.keys(initial).sort().join()||Object.keys(initial).some(k=>{const a=initial[k as keyof T],b=x[k];return a===null?b!==null&&(k==='occurredAt'?!v.str(b):!v.id(b)):Array.isArray(a)?!Array.isArray(b)||b.some(y=>!v.str(y)):typeof a!==typeof b;})||x.workspaceId!==initial.workspaceId||x.id!==initial.id||!v.id(x.operationId))throw Error();return {...x,...('requirementsConfirmed' in x?{requirementsConfirmed:false}:{})} as unknown as T;}catch{queueMicrotask(()=>setBad(true));return initial;}});
 function change(patch:Partial<T>){setDraft(old=>{const next={...old,...patch};try{if(bad||!tab)throw Error();localStorage.setItem(key,JSON.stringify(next));}catch{setBad(true);}return next;});}
 function clear(){try{localStorage.removeItem(key);}catch{setBad(true);}}
 return {draft,change,clear,bad,restored:restored.current};
}
