import {goalDraftStorageKeys} from './goal-management-draft-key.ts';
/** Read each original independently; a broken slot never hides another valid window. */
export function readGoalDraftStorage<T>(bases:readonly string[],decode:(value:unknown)=>T|null,storage:Pick<Storage,'length'|'key'|'getItem'>=localStorage):{entries:{key:string;draft:T}[];unreadable:string[]}{
 const entries:{key:string;draft:T}[]=[],unreadable:string[]=[];let keys:string[];
 try{keys=goalDraftStorageKeys(bases,storage);}catch{return {entries,unreadable:[bases[0]??'设备原稿目录']};}
 for(const key of keys){try{const raw=storage.getItem(key);if(raw===null)continue;const draft=decode(JSON.parse(raw));if(draft!==null)entries.push({key,draft});}catch{unreadable.push(key);}}
 return {entries,unreadable};
}
/** Keep unreadable shared bytes in place; the valid edit remains in this window's slot. */
export function writeGoalDraftStorage<T>(baseKey:string,copyKey:string,draft:T,decode:(value:unknown)=>T|null,storage:Pick<Storage,'getItem'|'setItem'>=localStorage):void {
 if(!copyKey.startsWith(baseKey+'.copy.'))throw Error('Original Goal window scope mismatch');
 const raw=storage.getItem(baseKey);let writable=raw===null;
 if(raw!==null){try{writable=decode(JSON.parse(raw))!==null;}catch{/* Preserve this exact unreadable slot. */}}
 const text=JSON.stringify(draft);if(typeof text!=='string')throw Error('Original Goal draft unreadable');
 storage.setItem(copyKey,text);if(writable)storage.setItem(baseKey,text);
}

/** Discard only this window and an equal shared draft; corrupt or different originals stay. */
export function discardGoalDraftStorage<T>(baseKey:string,copyKey:string,draft:T,storage:Pick<Storage,'getItem'|'removeItem'>=localStorage):void {
 if(!copyKey.startsWith(baseKey+'.copy.'))throw Error('Original Goal window scope mismatch');
 const raw=storage.getItem(baseKey);let same=false;if(raw!==null){try{same=JSON.stringify(JSON.parse(raw))===JSON.stringify(draft);}catch{/* Keep the original bad slot. */}}
 storage.removeItem(copyKey);if(same)storage.removeItem(baseKey);
}
