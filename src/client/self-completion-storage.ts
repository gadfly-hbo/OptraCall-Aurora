import type {SelfCompletionInput} from '../shared/self-completion-contracts.ts';
import {managementValidation as v} from './management-api.ts';
export interface SelfEntry {input:SelfCompletionInput;draftKey:string;title:string}
export interface SelfDraft {text:string;baseRevision:number;pending:SelfEntry|null}
export const selfPrefix=(w:string)=>`aurora.self.pending.${w}.`;
export const selfDraftKey=(w:string,id:string,action:'complete'|'correct',target?:string)=>`aurora.self.draft.${w}.${id}.${action}.${target??'local'}`;
export const notifySelf=()=>window.dispatchEvent(new Event('aurora:self-pending'));
export function selfInput(x:unknown,w:string):x is SelfCompletionInput {
 if(!v.record(x)||x.workspaceId!==w||!v.id(x.taskId)||!v.id(x.operationId)||!v.integer(x.expectedRevision)||x.expectedRevision<1)return false;
 return (x.action==='complete'&&v.str(x.note)&&!!x.note.trim()&&x.note.length<=20000||x.action==='correct'&&v.id(x.completionId)&&v.str(x.reason)&&!!x.reason.trim()&&x.reason.length<=5000)
 &&Object.keys(x).every(k=>['workspaceId','operationId','taskId','expectedRevision','action',...(x.action==='complete'?['note']:['completionId','reason'])].includes(k));
}
export function selfEntry(x:unknown,w:string):x is SelfEntry {
 return v.record(x)&&selfInput(x.input,w)&&x.draftKey===selfDraftKey(w,x.input.taskId,x.input.action,x.input.action==='correct'?x.input.completionId:undefined)&&v.str(x.title);
}
export function selfDraft(x:unknown,w:string,key:string,action:'complete'|'correct'):x is SelfDraft {
 return v.record(x)&&v.str(x.text)&&x.text.length<=(action==='complete'?20000:5000)&&v.integer(x.baseRevision)&&x.baseRevision>0
 &&(x.pending===null||selfEntry(x.pending,w)&&x.pending.draftKey===key&&x.pending.input.expectedRevision===x.baseRevision&&(x.pending.input.action==='complete'?x.pending.input.note:x.pending.input.reason)===x.text);
}
export function readSelfEntries(w:string,unapplied=false){const prefix=unapplied?`aurora.self.unapplied.${w}.`:selfPrefix(w),items:SelfEntry[]=[];
 for(let n=0;n<localStorage.length;n++){const key=localStorage.key(n);if(!key?.startsWith(prefix))continue;const entry:unknown=JSON.parse(localStorage.getItem(key)??'null');if(!selfEntry(entry,w)||key!==prefix+entry.input.operationId)throw Error('Invalid original self operation');items.push(entry);}return items;
}
export function holdSelf(entry:SelfEntry){if(!selfEntry(entry,entry.input.workspaceId))throw Error('Invalid self operation');const key=selfPrefix(entry.input.workspaceId)+entry.input.operationId,raw=JSON.stringify(entry),old=localStorage.getItem(key);if(old!==null&&old!==raw)throw Error('Original request changed');localStorage.setItem(key,raw);notifySelf();}
export function settleSelf(entry:SelfEntry,unapplied=false){
 if(unapplied)localStorage.setItem(`aurora.self.unapplied.${entry.input.workspaceId}.${entry.input.operationId}`,JSON.stringify(entry));
 const raw=localStorage.getItem(entry.draftKey);if(raw!==null){const d:unknown=JSON.parse(raw);if(!selfDraft(d,entry.input.workspaceId,entry.draftKey,entry.input.action))throw Error('Unreadable draft preserved');if(d.pending?.input.operationId===entry.input.operationId){if(unapplied)localStorage.setItem(entry.draftKey,JSON.stringify({...d,pending:null}));else localStorage.removeItem(entry.draftKey);}}
 localStorage.removeItem(selfPrefix(entry.input.workspaceId)+entry.input.operationId);notifySelf();
}
/** Device UNKNOWN requests are not business authority, but cannot authorize another quick completion. */
export function otherTaskWrites(w:string,id:string,ownOperation?:string):boolean {
 for(let n=0;n<localStorage.length;n++){const key=localStorage.key(n);if(!key)continue;
  if(key.startsWith(`aurora.acceptance.pending.${w}.`)||key.startsWith(`aurora.delivery.pending.${w}.`)){const e:unknown=JSON.parse(localStorage.getItem(key)??'null');if(!v.record(e)||!v.record(e.input)||e.input.workspaceId!==w||!v.id(e.input.taskId)||!v.id(e.input.operationId))return true;if(e.input.taskId===id&&e.input.operationId!==ownOperation)return true;}
  else if(key.startsWith(selfPrefix(w))){const e:unknown=JSON.parse(localStorage.getItem(key)??'null');if(!selfEntry(e,w))return true;if(e.input.taskId===id&&e.input.operationId!==ownOperation)return true;}
  else if((key.startsWith(`aurora.brief.${w}.${id}.`)||key.startsWith(`aurora.collaboration.${w}.${id}.`))&&key.endsWith('.pending')){if(JSON.parse(localStorage.getItem(key)??'null')!==null)return true;}
  else if(key.startsWith(`aurora.task.pending.${w}.`)){const x:unknown=JSON.parse(localStorage.getItem(key)??'null');if(!v.record(x)||!v.record(x.payload))return true;if(v.record(x.payload.reviewOf)&&x.payload.reviewOf.taskId===id||v.record(x.root)&&x.root.id===id||x.payload.id===id||x.payload.taskId===id||typeof x.path==='string'&&x.path.startsWith(`/api/tasks/${id}/`))return true;}
  else if(key.startsWith(`aurora.case-s.pending.${w}.`)){const x:unknown=JSON.parse(localStorage.getItem(key)??'null');if(!v.record(x)||!v.str(x.path))return true;if(x.path===`/api/tasks/${id}/strategy`)return true;}
 }return false;
}
