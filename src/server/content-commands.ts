import {randomUUID} from 'node:crypto';
import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';
import {contentByteLimit} from '../shared/content-contracts.ts';
import type {ContentCommands,ContentReceipt,ContentOperation,StoreContentInput,StoredContent} from '../shared/content-contracts.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import {RootCommandError} from './root-commands.ts';
import {requestDigest,runOperation,runTransaction,storageAvailable} from './reliable-operations.ts';
import {createContentFiles} from './content-files.ts';
import {ContentError,checkContentSignal} from './content-errors.ts';
function fail(code:ConstructorParameters<typeof RootCommandError>[0]):never{throw new RootCommandError(code);}
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(x);
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function keys(x:unknown,allowed:string[]):asserts x is Record<string,unknown>{if(!record(x)||Object.keys(x).length!==allowed.length||Object.keys(x).some(k=>!allowed.includes(k)))fail('INVALID_INPUT');}
function input(value:StoreContentInput,transport=false):StoreContentInput {
 keys(value,['workspaceId','operationId','name','sizeBytes','sha256','mediaType','representation',...(transport?['purpose']:[])]);
 if(!uuid(value.workspaceId)||!uuid(value.operationId)||typeof value.name!=='string'||!value.name.trim()||value.name.length>255||/[/\\\u0000-\u001f\u007f\uD800-\uDFFF]/u.test(value.name)||value.name==='.'||value.name==='..'||!Number.isSafeInteger(value.sizeBytes)||value.sizeBytes<0||typeof value.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(value.sha256)||typeof value.mediaType!=='string'||value.mediaType.length>127||! /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/u.test(value.mediaType))fail('INVALID_INPUT');
 if(!record(value.representation))fail('INVALID_INPUT');const r=value.representation;
 if(r.kind==='original_bytes')keys(r,['kind']);else if(r.kind==='text'){keys(r,['kind','coverage']);if(typeof r.coverage!=='string'||!['full','excerpt','summary'].includes(r.coverage)||!['text/plain','text/markdown'].includes(value.mediaType))fail('INVALID_INPUT');}else fail('INVALID_INPUT');
 if(transport&&(value.purpose!=='knowledge_package_transport'||value.mediaType!=='application/zip'||r.kind!=='original_bytes'||!value.name.toLowerCase().endsWith('.zip')))fail('INVALID_INPUT');
 if(value.sizeBytes>contentByteLimit(value))throw new ContentError('CONTENT_TOO_LARGE');return structuredClone(value);
}
type Row=Record<string,SQLOutputValue>;
function metadata(r:Row):StoredContent{return {...(r.purpose==='knowledge_package_transport'?{purpose:'knowledge_package_transport' as const}:{}),id:String(r.id),workspaceId:String(r.workspace_id),operationId:String(r.operation_id),name:String(r.name),sizeBytes:Number(r.size_bytes),sha256:String(r.sha256),mediaType:String(r.media_type),representation:r.representation==='text'?{kind:'text',coverage:r.coverage as 'full'|'excerpt'|'summary'}:{kind:'original_bytes'},actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},savedAt:String(r.saved_at)};}
/** Host composition supplies the actor and private directory, never the request. */
export function createContentCommands(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor,dataDir:string):ContentCommands {
 if(!uuid(workspaceId)||!record(suppliedActor)||Object.keys(suppliedActor).sort().join(',')!=='id,kind,name'||suppliedActor.kind!=='local'||typeof suppliedActor.id!=='string'||!suppliedActor.id||typeof suppliedActor.name!=='string'||!suppliedActor.name)fail('FORBIDDEN');const actor=Object.freeze({...suppliedActor}),files=createContentFiles(dataDir);
 function scope(w:string){if(w!==workspaceId)fail('FORBIDDEN');if(!storageAvailable(db))fail('STORAGE_UNKNOWN');}
 function operation(w:string,id:string):ContentOperation|null{scope(w);if(!uuid(id))fail('INVALID_INPUT');const r=db.prepare('SELECT * FROM content_intents WHERE operation_id=?').get(id);if(!r)return null;if(r.workspace_id!==w||r.actor_id!==actor.id)fail('FORBIDDEN');const saved=db.prepare('SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,id);return {contract:'aurora.content-operation/1',operationId:id,status:saved?'completed':'pending',input:JSON.parse(String(r.input_json)) as StoreContentInput,contentId:String(r.content_id),startedAt:String(r.started_at),receipt:saved?JSON.parse(String(saved.result_json)) as ContentReceipt:null};}
 function begin(i:StoreContentInput):ContentOperation{scope(i.workspaceId);const request={action:'content.save',input:i},digest=requestDigest(workspaceId,actor,request);runTransaction(db,()=>{const previous=db.prepare('SELECT * FROM content_intents WHERE operation_id=?').get(i.operationId);if(previous){if(previous.workspace_id!==workspaceId||previous.actor_id!==actor.id||previous.request_digest!==digest)fail('OPERATION_CONFLICT');}else{if(db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(i.operationId)||db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='knowledge_package_intents'").get()&&db.prepare('SELECT 1 FROM knowledge_package_intents WHERE operation_id=?').get(i.operationId))fail('OPERATION_CONFLICT');db.prepare('INSERT INTO content_intents VALUES(?,?,?,?,?,?,?,?)').run(i.operationId,workspaceId,actor.id,actor.name,digest,JSON.stringify(i),randomUUID(),new Date().toISOString());}},fail);return operation(workspaceId,i.operationId)!;}
 function get(w:string,id:string){scope(w);if(!uuid(id))fail('INVALID_INPUT');const r=db.prepare("SELECT c.*,json_extract(i.input_json,'$.purpose') purpose FROM stored_contents c JOIN content_intents i ON i.operation_id=c.operation_id WHERE c.workspace_id=? AND c.id=?").get(w,id);if(!r)fail('NOT_FOUND');if(r.actor_id!==actor.id)fail('FORBIDDEN');return metadata(r);}
 function commit(op:ContentOperation,signal?:AbortSignal):ContentReceipt{scope(op.input.workspaceId);checkContentSignal(signal);const i=op.input;return runOperation(db,workspaceId,actor,i.operationId,{action:'content.save',input:i},()=>{const at=new Date().toISOString();db.prepare('INSERT INTO stored_contents VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(op.contentId,workspaceId,i.operationId,i.name,i.sizeBytes,i.sha256,i.mediaType,i.representation.kind,i.representation.kind==='text'?i.representation.coverage:null,actor.id,actor.name,at);return {contract:'aurora.content-receipt/1',operationId:i.operationId,content:get(workspaceId,op.contentId)} as ContentReceipt;},fail);}
 async function save(value:StoreContentInput,source:AsyncIterable<Uint8Array>|Uint8Array,options:{signal?:AbortSignal}={},transport=false){const i=input(value,transport);scope(i.workspaceId);checkContentSignal(options.signal);const op=begin(i);if(op.receipt){await files.validateSource(i,source,options.signal);scope(i.workspaceId);return op.receipt;}await files.publish(op.contentId,i,source,options.signal);scope(i.workspaceId);return commit(op,options.signal);}
 return {operation,get,
  save:(value,source,options)=>save(value,source,options),
  savePackageTransport:(value,source,options)=>save(value,source,options,true),
  async resume(w,id,options={}){scope(w);checkContentSignal(options.signal);const op=operation(w,id);if(!op)fail('NOT_FOUND');if(op.receipt)return op.receipt;try{await files.durable(op.contentId,op.input,options.signal);}catch(e){if(e instanceof ContentError&&e.code==='CONTENT_MISSING')throw new ContentError('CONTENT_NOT_READY');throw e;}scope(w);return commit(op,options.signal);},
  async read(w,id,options={}){const content=get(w,id),bytes=await files.exact(id,content,options.signal);scope(w);return {content,bytes};}
 };
}
