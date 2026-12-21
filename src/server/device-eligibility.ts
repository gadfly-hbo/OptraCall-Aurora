import {createHash} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {regular} from './workspace-generation.ts';

export function deviceDirectory(root:string,scope:string,w:string){
 const id=createHash('sha256').update(JSON.stringify([scope,w])).digest('hex').slice(0,24);
 return join(root,'my-devices-'+id);
}

// No device Host is mounted. Check only occupancy, never materialize credentials
// or packets, and never create a device DB. An unreadable owner is not a release.
export function pendingDeviceJob(root:string,scope:string,w:string,id?:string){
 // A live switch mounts the new generation as its root. Restart mounts the
 // workspace root instead. Only this generation can own either ledger.
 return occupied(root,scope,w,id)||root!==scope&&occupied(scope,scope,w,id);
}

// Queued, unstarted work is durable. Never hand off an unconfirmed execution.
export function unsettledDevice(root:string,scope:string,w:string){
 return occupied(root,scope,w,undefined,true);
}
// Retirement still checks for unreadable ledgers during Host assembly.
export function checkLegacyLedger(root:string,scope:string,w:string){
 occupied(root,scope,w,undefined,false,true);
 if(root!==scope)occupied(scope,scope,w,undefined,false,true);
}
function occupied(root:string,scope:string,w:string,id?:string,update=false,strict=false){
 const dir=deviceDirectory(root,scope,w),file=join(dir,'private.sqlite');
 try{
  const stat=lstatSync(dir,{throwIfNoEntry:false});
  if(!stat)return false;
  if(!stat.isDirectory()||realpathSync(dir)!==dir||stat.uid!==process.getuid?.()||(stat.mode&0o077))throw Error('Legacy device ledger unavailable');
  regular(file);
  const db=new DatabaseSync(file,{readOnly:true});
  try{
   const ledger=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='enhanced'").get()
    ?'(SELECT k,v FROM records UNION ALL SELECT k,v FROM enhanced)':'records';
   if(update)return !!db.prepare(`SELECT 1 FROM ${ledger} WHERE k!='state'
    AND (json_extract(v,'$.status') IN ('running','unknown') OR
      (json_extract(v,'$.attempted')=1 AND json_extract(v,'$.acked') IS NOT 1)) LIMIT 1`).get();
   return !!db.prepare(`SELECT 1 FROM ${ledger} WHERE k!='state'
    AND (? IS NULL OR json_extract(v,'$.task')=?) AND json_extract(v,'$.acked') IS NOT 1 LIMIT 1`).get(id??null,id??null);
  }finally{db.close();}
 }catch(error){if(strict)throw error;return true;}
}
