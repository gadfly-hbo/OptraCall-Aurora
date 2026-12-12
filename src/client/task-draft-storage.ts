/** Ordinary drafts have no server side effect. Read failures are never an empty draft. */
type StoragePort=Pick<Storage,'getItem'|'setItem'>;
export type TaskDraftRead<T>={state:'absent';raw:null}|{state:'ready';raw:string;value:T}|{state:'unreadable';raw:string|null};
export function readTaskDraft<T>(key:string,validate:(value:unknown)=>value is T,storage:StoragePort=localStorage):TaskDraftRead<T>{let raw:string|null=null;try{raw=storage.getItem(key);if(raw===null)return {state:'absent',raw};const value:unknown=JSON.parse(raw);return validate(value)?{state:'ready',raw,value}:{state:'unreadable',raw};}catch{return {state:'unreadable',raw};}}
/** A second window's changed bytes remain authoritative in its existing slot. */
export function writeTaskDraft<T>(key:string,expected:string|null,value:T,validate:(value:unknown)=>value is T,storage:StoragePort=localStorage){try{if(!validate(value)||storage.getItem(key)!==expected)return false;storage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
