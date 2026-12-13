import type {DatabaseSync} from 'node:sqlite';
import type {RootErrorCode} from './root-commands.ts';
import type {SaveModel,SavedModel,ModelOperation,CheckReceipt,CheckState,ModelAttempt} from '../shared/model-settings.ts';
import {runTransaction} from './reliable-operations.ts';

interface Commands {
 workspaceId:string; actor:{id:string};
 scope(value:unknown):void;
 fail(code:RootErrorCode):never;
 operation<T extends SavedModel|CheckReceipt>(id:string,request:object,action:()=>T):T;
}
export function createModelSettings(db:DatabaseSync,p:Commands){
 const {workspaceId,actor:{id:actorId},scope,fail}=p;
 function validate(input:ModelOperation,keys:string){
  if(!input||Object.keys(input).sort().join()!==keys||input.actorId!==actorId||
    !Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)fail('INVALID_INPUT');
  scope(input.workspaceId);
 }
 function read():SavedModel|null{
  scope(workspaceId);
  const row=db.prepare('SELECT * FROM model_settings WHERE workspace_id=? AND actor_id=? ORDER BY revision DESC LIMIT 1').get(workspaceId,actorId);
  return row?{contract:'aurora.model-settings/1',workspaceId,actorId,operationId:String(row.operation_id),
   provider:String(row.provider),model:String(row.model),route:String(row.route),revision:Number(row.revision),savedAt:String(row.saved_at)}:null;
 }
 function save(input:SaveModel){
  validate(input,'actorId,expectedRevision,model,operationId,provider,route,workspaceId');
  const {operationId,provider,model,route,expectedRevision}=input;
  if(![provider,route,model].every(x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_:.+\/-]{0,199}$/iu.test(x)&&!x.includes('..')))fail('INVALID_INPUT');
  return p.operation(operationId,{action:'save-model',input},()=>{
   if((read()?.revision??0)!==expectedRevision)fail('REVISION_CONFLICT');
   db.prepare('INSERT INTO model_settings VALUES(?,?,?,?,?,?,?,?)')
    .run(workspaceId,actorId,expectedRevision+1,operationId,provider,model,route,new Date().toISOString());
   return read()!;
  });
 }
 function lookup(by:'operation_id'|'revision',value:string|number):ModelAttempt|null{
  scope(workspaceId);
  const row=db.prepare('SELECT * FROM model_checks WHERE workspace_id=? AND actor_id=? AND '+by+'=? ORDER BY sequence DESC LIMIT 1').get(workspaceId,actorId,value);
  return row?{operationId:String(row.operation_id),revision:Number(row.revision),state:row.state as CheckState,
   startedAt:String(row.started_at),...(row.usage===null?{}:{usage:JSON.parse(String(row.usage))}),finishedAt:row.finished_at===null?null:String(row.finished_at)}:null;
 }
 function begin(input:ModelOperation){
  validate(input,'actorId,expectedRevision,operationId,workspaceId');
  const {operationId,expectedRevision:revision}=input;
  let dispatch=false;
  const receipt=p.operation<CheckReceipt>(operationId,{action:'check-model',input},()=>{
   if(read()?.revision!==revision)fail('REVISION_CONFLICT');
   const startedAt=new Date().toISOString();
   db.prepare("INSERT INTO model_checks(workspace_id,actor_id,revision,operation_id,started_at,state) VALUES(?,?,?,?,?,'unknown')")
    .run(workspaceId,actorId,revision,operationId,startedAt);
   dispatch=true;
   return {contract:'aurora.model-check/1',operationId,revision,startedAt};
  });
  return {receipt,dispatch};
 }
 function finish(operationId:string,state:Exclude<CheckState,'unknown'>,usage?:ModelAttempt['usage']){
  scope(workspaceId);
  return runTransaction(db,()=>{
   const result=db.prepare("UPDATE model_checks SET finished_at=?,state=?,usage=? WHERE workspace_id=? AND actor_id=? AND operation_id=? AND state='unknown'")
    .run(new Date().toISOString(),state,usage?JSON.stringify(usage):null,workspaceId,actorId,operationId);
   if(result.changes!==1)fail('INVALID_STATE');
   return lookup('operation_id',operationId)!;
  },fail);
 }
 return {read,save,begin,finish,attempt:(id:string)=>lookup('operation_id',id),latest:(revision:number)=>lookup('revision',revision)};
}
