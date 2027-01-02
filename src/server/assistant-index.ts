import {createHash} from 'node:crypto';
import type {Insight,Change,Learning} from './case-insights.ts';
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
function publicModel(raw:string){
 const {provider,route,model,revision}=JSON.parse(raw);
 return {provider,route,model,revision};
}
function asTurn(row:Row):Turn{
 // The same JSON column holds proposals. Structured task rows are never
 // actionable as legacy single-item suggestions.
 const proposals=JSON.parse(String(row.suggestions));
 const daily=proposals.filter((x:{daily?:unknown})=>x.daily).map((x:{daily:unknown})=>x.daily);
 const plans=proposals.filter((x:{plan?:unknown})=>x.plan).map((x:{plan:unknown})=>x.plan);
 return {operationId:String(row.operation_id),revision:Number(row.revision),state:row.state as Turn['state'],
  startedAt:String(row.started_at),finishedAt:row.finished_at as string|null,range:String(row.range_key),
  ...(row.error==='GSA_LIMIT'?{error:'QUOTA',localBudget:true as const}:{error:String(row.error)}),
  model:publicModel(String(row.model)),sources:JSON.parse(String(row.sources)),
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
  // A Host reservation cannot be claimed by a different assistant topic.
  const reserved=db.prepare('SELECT workspace_id,actor_id,discarded FROM gsa_drafts WHERE conversation=?').get(id);
  if(target.part==='gsa'){
   if(resume||!reserved||reserved.workspace_id!==workspaceId||reserved.actor_id!==actorId||reserved.discarded)fail('INVALID_INPUT');
  }else if(reserved)fail('OPERATION_CONFLICT');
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
 function begin(id:string,revision:number,operationId:string,saved:Pick<SavedModel,'provider'|'route'|'model'|'revision'>,range='',intent:object={},boundary?:{restart:boolean;privateTurn:boolean;omitted?:string[]}){
  check(id);
  const model={provider:saved.provider,route:saved.route,model:saved.model,revision:saved.revision};
  let dispatch=false;
  p.operation(operationId,{action:'assistant-turn',id,revision,model,range,intent},()=>{
   const current=read(id);
   if(current.revision!==revision)fail('REVISION_CONFLICT');
   if(!current.input.trim())fail('INVALID_INPUT');
   if(db.prepare("SELECT 1 FROM assistant_turns WHERE conversation=? AND state='unknown'").get(id))fail('INVALID_STATE');
   if(boundary?.omitted&&current.target.kind==='task')policy.claim(current.target.object,boundary.omitted);
   const startedAt=time();
   db.prepare("INSERT INTO assistant_turns(conversation,operation_id,revision,model,started_at,state,error,range_key,sources,suggestions,activity) VALUES(?,?,?,?,?,'unknown','',?,'[]','[]','[]')")
    .run(id,operationId,revision,JSON.stringify({...model,...boundary}),startedAt,range);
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
 function contextTurns(id:string){
  if(!db.prepare('SELECT 1 FROM assistant_threads WHERE workspace_id=? AND actor_id=? AND conversation=?').get(...owner,id))return [];
  return db.prepare("SELECT * FROM assistant_turns WHERE conversation=? AND sequence>=coalesce((SELECT max(sequence) FROM assistant_turns WHERE conversation=? AND state='done' AND json_extract(model,'$.restart')=1),0) ORDER BY sequence").all(id,id).map(asTurn);
 }
 function wasPrivate(id:string){
  read(id);
  return !!db.prepare("SELECT json_extract(model,'$.privateTurn') AS flag FROM assistant_turns WHERE conversation=? ORDER BY sequence DESC LIMIT 1").get(id)?.flag;
 }
 // Recovery journal contains offsets and keys only. Never copy a passage or owner instruction.
 function stage(id:string,op:string,b:Learning){
  const th=read(id);
  const pointer=(s:string)=>({start:th.input.indexOf(s),length:s.length});
  // An inference is not a source offset. Never journal its prose in the thread.
  const items=[...b.items].map(([key,{statement,agreement,delivery,inference,...item}])=>[key,{...item,
   ...(inference?{bases:inference.bases}:{}),
   ...(statement?{owner:pointer(statement.quote)}:{}),
   ...(agreement?{owner:pointer(agreement.quote),year:agreement.year}:{}),...(delivery?{hash:delivery.hash}:{})}]);
  const changes=[...b.changes].map(([key,{qualification,...change}])=>[key,{...change,span:pointer(qualification)}]);
  db.prepare("UPDATE assistant_turns SET model=json_set(model,'$.pending',json(?)) WHERE conversation=? AND operation_id=? AND revision=? AND state='unknown'")
    .run(JSON.stringify({epoch:b.epoch,items,changes}),id,op,th.revision);
 }
 // Bind recovery to the last outbound request. Persist no passage or provider payload.
 function coverage(id:string,op:string,proof?:string){
  const th=read(id);
  if(proof!==undefined){
   db.prepare("UPDATE assistant_turns SET model=json_set(model,'$.coverage',?) WHERE conversation=? AND operation_id=? AND revision=? AND state='unknown'")
    .run(proof,id,op,th.revision);
   return proof;
  }
  return db.prepare("SELECT json_extract(model,'$.coverage') AS proof FROM assistant_turns WHERE conversation=? AND operation_id=? AND revision=? AND state='unknown'").get(id,op,th.revision)?.proof;
 }
 function pending(){
  return db.prepare("SELECT t.conversation AS id,t.operation_id AS op FROM assistant_turns t JOIN assistant_threads a USING(conversation) WHERE a.workspace_id=? AND a.actor_id=? AND a.target IS NOT NULL AND t.state='unknown' AND json_type(t.model,'$.pending')='object' ORDER BY t.sequence LIMIT 16").all(...owner) as {id:string;op:string}[];
 }
 function recover(id:string,op:string,current:Learning|undefined,bodies:Map<string,string>,inferences:readonly string[]=[]){
  const th=read(id);
  const raw=db.prepare("SELECT json_extract(model,'$.pending') AS journal FROM assistant_turns WHERE conversation=? AND operation_id=? AND revision=? AND state='unknown'").get(id,op,th.revision)?.journal;
  if(!raw||!current)return;
  type Offset={start:number;length:number};
  const journal=JSON.parse(String(raw)) as {epoch:number;items:[string,Insight&{bases?:string[];owner?:Offset;year?:number;hash?:string}][];changes:[string,Change&{span:Offset}][]};
  if(journal.epoch!==current.epoch)return;
  const part=(text:string,s:Offset)=>text.slice(s.start,s.start+s.length);
  for(const [key,{owner,year,hash,bases,...item}] of journal.items){
   if(owner&&!year){
    if(th.target.kind!=='case'||item.source.split(':')[1]!==th.target.object)continue;
    const quote=part(th.input,owner);
    if(!quote||quote!==th.input.trim())continue;
    item.statement={caseId:th.target.object,quote};
   }
   if(owner&&year)item.agreement={quote:part(th.input,owner),year};
   if(hash){
    const body=bodies.get(item.source);
    if(!body)continue;
    item.delivery={hash,quote:part(body,item.excerpt),condition:item.condition?part(body,item.condition):''};
   }
   if(bases){
    // Only the same successful native operation may fill a staged
    // digest. No tools are replayed. Never import an unstaged call.
    const {turn,...anchor}=item;
    if(turn!==op)continue;
    for(const raw of inferences){
     try{
      const {method,boundary,counter,revisit}=JSON.parse(raw);
      const inference={method,boundary,counter,revisit,bases};
      if(createHash('sha256').update(canonical({...anchor,inference})).digest('hex')===key){
       item.inference=inference;break;
      }
     }catch{ /* Ignore invalid model arguments. */ }
    }
    if(!item.inference)continue;
   }
   current.items.set(key,item);
  }
  for(const [key,{span,...change}] of journal.changes)current.changes.set(key,{...change,qualification:part(th.input,span)});
  return current;
 }
 function finish(id:string,op:string,state:Exclude<Turn['state'],'unknown'>,error='',associations?:ReadonlyMap<string,'background'|'conflict'>,learning?:Learning,saveProposal?:()=>void){
  return runTransaction(db,()=>{
   const thread=read(id);
   const row=db.prepare("UPDATE assistant_turns SET model=json_remove(model,'$.pending','$.coverage'),state=?,error=?,finished_at=? WHERE conversation=? AND operation_id=? AND state='unknown' RETURNING revision")
    .get(state,error,time(),id,op);
   if(!row)return fail('INVALID_STATE');
   if(saveProposal){
    if(state!=='done'||thread.target.part!=='gsa'||thread.revision!==row.revision)fail('REVISION_CONFLICT');
    saveProposal();
   }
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
 const policy=assistantPolicy(db,workspaceId,actorId,p.scope,p.actor);
 function omissions(id:string){
  const items=new Map<string,string[]>();
  for(const r of db.prepare(`SELECT operation_id,json_extract(model,'$.omitted') omitted FROM assistant_turns
   JOIN assistant_threads USING(conversation) WHERE workspace_id=? AND actor_id=? AND conversation=?
   AND json_array_length(model,'$.omitted')>0`).iterate(...owner,id))
   items.set(String(r.operation_id),JSON.parse(String(r.omitted)));
  return items;
 }
 return {policy,omissions,create,edit,list,read,turns,contextTurns,stage,coverage,pending,recover,wasPrivate,activity,begin,amend,finish,forget};
}
