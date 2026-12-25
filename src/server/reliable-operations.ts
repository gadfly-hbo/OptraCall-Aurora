import {canonical} from '../shared/reliable-request-json.ts';
export {canonical} from '../shared/reliable-request-json.ts';
import {createHash} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';

const poisoned=new WeakSet<DatabaseSync>();
export const isStoragePoisoned=(db:DatabaseSync)=>poisoned.has(db);
export const storageAvailable=(db:DatabaseSync)=>!poisoned.has(db)&&db.isOpen;
type Fail=(code:'INVALID_INPUT'|'OPERATION_CONFLICT'|'STORAGE_UNKNOWN')=>never;
/** Existing BE02 request identity; never a KC JCS content fingerprint. */
export function requestDigest(workspaceId:string,actor:LocalActor,request:object){return createHash('sha256').update(canonical({workspaceId,actor,...request})).digest('hex');}
/** One durable receipt table and one COMMIT-unknown quarantine for all Host capabilities. */
export function runOperation<T>(db:DatabaseSync,workspaceId:string,actor:LocalActor,operationId:string,request:object,action:()=>T,fail:Fail):T {
 if(typeof operationId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(operationId))fail('INVALID_INPUT');
 return runTransaction(db,()=>runOperationInTransaction(db,workspaceId,actor,operationId,request,action,fail),fail);
}

// For a second, independently attributable receipt inside an existing Host commit.
export function runOperationInTransaction<T>(db:DatabaseSync,workspaceId:string,actor:LocalActor,operationId:string,request:object,action:()=>T,fail:Fail):T{
 if(!db.isTransaction)fail('STORAGE_UNKNOWN');
 const digest=requestDigest(workspaceId,actor,request);
  const previous=db.prepare('SELECT * FROM root_operations WHERE id=?').get(operationId);
  if(previous){if(previous.workspace_id!==workspaceId||previous.actor_id!==actor.id||previous.request_digest!==digest)fail('OPERATION_CONFLICT');const original=JSON.parse(String(previous.result_json)) as T;return original;}
  // Old schemas remain usable by migration fixtures before the additive content tables exist.
  if(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='content_intents'").get()){
   const reserved=db.prepare('SELECT workspace_id,actor_id,request_digest FROM content_intents WHERE operation_id=?').get(operationId);
   if(reserved&&(reserved.workspace_id!==workspaceId||reserved.actor_id!==actor.id||reserved.request_digest!==digest))fail('OPERATION_CONFLICT');
  }
  if(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='knowledge_package_intents'").get()){const reserved=db.prepare('SELECT workspace_id,actor_id,request_digest FROM knowledge_package_intents WHERE operation_id=?').get(operationId);if(reserved&&(reserved.workspace_id!==workspaceId||reserved.actor_id!==actor.id||reserved.request_digest!==digest))fail('OPERATION_CONFLICT');}
  for(const table of ['knowledge_reception_intents','knowledge_reception_writes','knowledge_reception_steps'])if(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table)){const reserved=db.prepare(`SELECT workspace_id,actor_id,request_digest FROM ${table} WHERE operation_id=?`).get(operationId);if(reserved&&(reserved.workspace_id!==workspaceId||reserved.actor_id!==actor.id||reserved.request_digest!==digest))fail('OPERATION_CONFLICT');}
  const result=action();db.prepare('INSERT INTO root_operations VALUES (?,?,?,?,?,?)').run(operationId,workspaceId,actor.id,digest,JSON.stringify(result),new Date().toISOString());return result;
}

export function runTransaction<T>(db:DatabaseSync,action:()=>T,fail:Fail):T{
 db.exec('BEGIN IMMEDIATE');try{const value=action();db.exec('COMMIT');return value;}catch(error){try{db.exec('ROLLBACK');}catch{poisoned.add(db);try{db.close();}catch{/* Keep UNKNOWN. */}fail('STORAGE_UNKNOWN');}throw error;}
}
