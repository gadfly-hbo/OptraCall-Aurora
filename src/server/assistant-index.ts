import type {Learning} from './case-insights.ts';
import {commitInsights,recordAssociations} from './business-memory.ts';
import {assistantPolicy} from './assistant-policy.ts';
import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';
import type {RootErrorCode} from './root-commands.ts';
import type {SavedModel} from '../shared/model-settings.ts';
import type {Thread,Topic,Turn,Range} from '../shared/assistant.ts';
import {canonical,runTransaction} from './reliable-operations.ts';

export interface TurnReceipt {contract:'aurora.assistant-intent/1';operationId:string;startedAt:string}
interface Port {
 workspaceId:string;actor:import('../shared/root-contracts.ts').LocalActor;
 scope(value:unknown):void;
 fail(code:RootErrorCode):never;
 operation<T extends TurnReceipt>(id:string,request:object,action:()=>T):T;
}
type Row=Record<string,SQLOutputValue>;
const time=()=>new Date().toISOString();
const empty:Range={include:[],exclude:[],temporary:''};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
function asThread(row:Row):Thread{
 return {conversation:String(row.conversation),target:JSON.parse(String(row.target)),input:String(row.input),
  revision:Number(row.revision),updatedAt:String(row.updated_at),scope:JSON.parse(String(row.scope))};
}
function asTurn(row:Row):Turn{
 // The same JSON column holds proposals. Structured task rows are never
 // actionable as legacy single-item suggestions.
 const proposals=JSON.parse(String(row.suggestions));
 const daily=proposals.filter((x:{daily?:unknown})=>x.daily).map((x:{daily:unknown})=>x.daily);
 const plans=proposals.filter((x:{plan?:unknown})=>x.plan).map((x:{plan:unknown})=>x.plan);
 return {operationId:String(row.operation_id),revision:Number(row.revision),state:row.state as Turn['state'],
  startedAt:String(row.started_at),finishedAt:row.finished_at as string|null,error:String(row.error),range:String(row.range_key),
  model:JSON.parse(String(row.model)),sources:JSON.parse(String(row.sources)),
  ...(daily.length?{daily}:{}),suggestions:daily.length||plans.length?proposals.filter((x:{plan?:unknown;daily?:unknown})=>!x.plan&&!x.daily):proposals,...(plans.length?{plans}:{}),activity:JSON.parse(String(row.activity))};
}
export function createAssistantIndex(db:DatabaseSync,p:Port){
 const {workspaceId,actor:{id:actorId},fail}=p;
 const owner=[workspaceId,actorId] as const;
 function check(id:string){
  p.scope(workspaceId);
  if(typeof id!=='string'||!uuid.test(id))fail('INVALID_INPUT');
 }
 function list(){
  p.scope(workspaceId);
  return db.prepare('SELECT * FROM assistant_threads WHERE workspace_id=? AND actor_id=? AND target IS NOT NULL ORDER BY updated_at DESC,rowid DESC')
   .all(...owner).map(asThread);
 }
 function read(id:string){
  check(id);
  const row=db.prepare('SELECT * FROM assistant_threads WHERE workspace_id=? AND actor_id=? AND conversation=? AND target IS NOT NULL').get(...owner,id);
  if(!row)return fail('NOT_FOUND');
  return asThread(row);
 }
 function create(id:string,target:Topic,resume=false){
  check(id);
  const data=canonical(target);
  // One local writer. Resolve the exact work after async authorization and before any yield.
  if(resume){
   const row=db.prepare('SELECT * FROM assistant_threads WHERE workspace_id=? AND actor_id=? AND target=? ORDER BY updated_at DESC,rowid DESC LIMIT 1')
    .get(...owner,data);
   if(row)return asThread(row);
  }
  db.prepare('INSERT INTO assistant_threads VALUES(?,?,?,?,1,?,?,?) ON CONFLICT(conversation) DO NOTHING')
   .run(id,...owner,data,'',JSON.stringify(empty),time());
  const result=read(id);
  if(canonical(result.target)!==data)fail('OPERATION_CONFLICT');
  return result;
 }
 function edit(id:string,revision:number,{input,scope}:Pick<Thread,'input'|'scope'>){
  check(id);
  if(typeof input!=='string'||input.length>30000||!scope||Object.keys(scope).sort().join()!=='exclude,include,temporary'||
   typeof scope.temporary!=='string'||scope.temporary.length>30000||![scope.include,scope.exclude].every(xs=>Array.isArray(xs)&&
    xs.length<=200&&xs.every(x=>typeof x==='string'&&x.length>0&&x.length<=500)&&new Set(xs).size===xs.length)||
   scope.include.some(k=>scope.exclude.includes(k)))fail('INVALID_INPUT');
  const result=db.prepare('UPDATE assistant_threads SET revision=revision+1,input=?,scope=?,updated_at=? WHERE workspace_id=? AND actor_id=? AND conversation=? AND revision=? AND target IS NOT NULL')
   .run(input,canonical(scope),time(),...owner,id,revision);
  const current=read(id);
  if(!result.changes&&(current.revision!==revision+1||current.input!==input||canonical(current.scope)!==canonical(scope)))fail('REVISION_CONFLICT');
  return current;
 }
 function turns(id:string){
  read(id);
  return db.prepare('SELECT * FROM assistant_turns WHERE conversation=? ORDER BY sequence').all(id).map(asTurn);
 }
 function activity(id:string,operationId:string):Turn['activity']{
  read(id);
  const row=db.prepare('SELECT activity FROM assistant_turns WHERE conversation=? AND operation_id=?').get(id,operationId);
  return row?JSON.parse(String(row.activity)):[];
 }
 function begin(id:string,revision:number,operationId:string,saved:Pick<SavedModel,'provider'|'route'|'model'|'revision'>,range='',intent:object={}){
  check(id);
  const model={provider:saved.provider,route:saved.route,model:saved.model,revision:saved.revision};
  let dispatch=false;
  p.operation(operationId,{action:'assistant-turn',id,revision,model,range,intent},()=>{
   const current=read(id);
   if(current.revision!==revision)fail('REVISION_CONFLICT');
   if(!current.input.trim())fail('INVALID_INPUT');
   if(db.prepare("SELECT 1 FROM assistant_turns WHERE conversation=? AND state='unknown'").get(id))fail('INVALID_STATE');
   const startedAt=time();
   db.prepare("INSERT INTO assistant_turns(conversation,operation_id,revision,model,started_at,state,error,range_key,sources,suggestions,activity) VALUES(?,?,?,?,?,'unknown','',?,'[]','[]','[]')")
    .run(id,operationId,revision,JSON.stringify(model),startedAt,range);
   db.prepare('UPDATE assistant_threads SET updated_at=? WHERE conversation=?').run(startedAt,id);
   dispatch=true;
   return {contract:'aurora.assistant-intent/1',operationId,startedAt};
  });
  return dispatch;
 }
 function amend(id:string,op:string,update:(turn:Turn)=>void){
  return runTransaction(db,()=>{
   read(id);
   const row=db.prepare('SELECT * FROM assistant_turns WHERE conversation=? AND operation_id=?').get(id,op);
   if(!row)return fail('NOT_FOUND');
   const turn=asTurn(row);
   update(turn);
   db.prepare('UPDATE assistant_turns SET sources=?,suggestions=?,activity=? WHERE conversation=? AND operation_id=?')
    .run(JSON.stringify(turn.sources),JSON.stringify([...turn.suggestions,...(turn.plans??[]).map(plan=>({plan})),...(turn.daily??[]).map(daily=>({daily}))]),JSON.stringify(turn.activity),id,op);
   return turn;
  },fail);
 }
 function finish(id:string,op:string,state:Exclude<Turn['state'],'unknown'>,error='',associations?:ReadonlyMap<string,'background'|'conflict'>,learning?:Learning){
  return runTransaction(db,()=>{
   const thread=read(id);
   const row=db.prepare("UPDATE assistant_turns SET state=?,error=?,finished_at=? WHERE conversation=? AND operation_id=? AND state='unknown' RETURNING revision")
    .get(state,error,time(),id,op);
   if(!row)return fail('INVALID_STATE');
   if(state==='done'&&learning&&(learning.items.size||learning.changes.size)&&thread.revision===row.revision&&!thread.scope.temporary&&!thread.scope.include.length){
    commitInsights(db,workspaceId,p.actor,op,learning,thread.scope.exclude,fail);
   }
   if(state==='done'&&associations?.size&&thread.revision===row.revision&&thread.target.part==='writing'&&
      !thread.scope.temporary&&!thread.scope.include.length){
    recordAssociations(db,workspaceId,p.actor,thread.target.object,op,associations,thread.scope.exclude,fail);
   }
   if(state==='done')db.prepare("UPDATE assistant_threads SET input='',revision=revision+1 WHERE conversation=? AND revision=?").run(id,Number(row.revision));
  },fail);
 }
 function forget(id:string){
  runTransaction(db,()=>{
   if(turns(id).some(t=>t.state==='unknown'||t.activity.some(a=>a.state==='unknown')||t.suggestions.some(s=>s.state==='unknown')))fail('INVALID_STATE');
   db.prepare('DELETE FROM assistant_turns WHERE conversation=?').run(id);
   // Never let a delayed create reuse a cleared conversation or its native filename.
   db.prepare("UPDATE assistant_threads SET target=NULL,input='',scope='{}',revision=revision+1 WHERE conversation=?").run(id);
  },fail);
 }
 return {policy:assistantPolicy(db,workspaceId,actorId,p.scope),create,edit,list,read,turns,activity,begin,amend,finish,forget};
}
