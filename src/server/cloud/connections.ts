import type {DatabaseSync} from 'node:sqlite';
import type {CloudRequest,CloudRoute,CloudReceipt,CloudState} from '../../shared/cloud.ts';
import type {RootErrorCode} from '../root-commands.ts';

// Keep the original operation as the only receipt. This index pins revision and owner.
export const CLOUD_SCHEMA='CREATE TABLE cloud_connections ('+
 'workspace_id TEXT NOT NULL REFERENCES workspaces(id), actor_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),'+
 'operation_id TEXT NOT NULL UNIQUE REFERENCES root_operations(id) DEFERRABLE INITIALLY DEFERRED,'+
 'PRIMARY KEY(workspace_id,actor_id,revision)) STRICT;';
interface Port {
 workspaceId:string;actor:{id:string};scope(w:unknown):void;fail(code:RootErrorCode):never;
 operation<T extends CloudReceipt>(id:string,request:object,action:()=>T):T;
}
export function cloudConnections(db:DatabaseSync,p:Port){
 const {workspaceId,actor:{id:actorId}}=p;
 function current():CloudReceipt|null{
  p.scope(workspaceId);
  const row=db.prepare('SELECT result_json FROM cloud_connections c JOIN root_operations r ON r.id=c.operation_id AND r.actor_id=c.actor_id AND r.workspace_id=c.workspace_id WHERE c.workspace_id=? AND c.actor_id=? ORDER BY revision DESC LIMIT 1').get(workspaceId,actorId);
  return row?JSON.parse(String(row.result_json)):null;
 }
 function validate(input:CloudRequest){
  p.scope(input.workspaceId);
  if(input.actorId!==actorId)p.fail('FORBIDDEN');
  if(typeof input.operationId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(input.operationId)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||typeof input.target!=='string'||
    !['save','disconnect','verify'].includes(input.action)||input.previous!==undefined&&typeof input.previous!=='string'||
    input.action==='save'&&(typeof input.name!=='string'||!input.name.trim()||input.name.length>80))p.fail('INVALID_INPUT');
  const keys=['workspaceId','actorId','operationId','expectedRevision','target','action'];
  if(input.action==='save')keys.push('name');
  if(input.action!=='verify'&&input.previous!==undefined)keys.push('previous');
  if(keys.sort().join()!==Object.keys(input).sort().join())p.fail('INVALID_INPUT');
 }
 function original(input:CloudRequest):CloudReceipt|null{
  validate(input);
  const row=db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId);
  return row?p.operation(input.operationId,{cloud:input},()=>p.fail('OPERATION_CONFLICT')):null;
 }
 function baseline(input:CloudRequest){
  const prior=current(),bound=prior&&prior.state!=='disconnected'?prior:null;
  if(input.expectedRevision!==(prior?.revision??0)||
    input.action!=='save'&&input.target!==bound?.route.key||
    input.action==='disconnect'&&input.previous!==input.target||
    input.action==='save'&&input.previous!==(bound&&input.target!==bound.route.key?bound.route.key:undefined))p.fail('REVISION_CONFLICT');
  return bound;
 }
 function record(input:CloudRequest,route:CloudRoute,state:CloudState){
  validate(input);
  return p.operation<CloudReceipt>(input.operationId,{cloud:input},()=>{
   const prior=baseline(input);
   if(route.key!==input.target)p.fail('INVALID_INPUT');
   const revision=input.expectedRevision+1;
   db.prepare('INSERT INTO cloud_connections VALUES(?,?,?,?)').run(workspaceId,actorId,revision,input.operationId);
   return {contract:'aurora.cloud-receipt/1',workspaceId,actorId,operationId:input.operationId,revision,
    name:input.name?.trim()??prior!.name,route,state,recordedAt:new Date().toISOString()};
  });
 }
 return {current,original,baseline,record};
}
