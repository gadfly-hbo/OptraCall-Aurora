import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {DutyChange} from '../shared/gsa.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {exact} from './gsa-content.ts';
import {requestDigest,runOperation} from './reliable-operations.ts';
import {RootCommandError} from './root-commands.ts';
import {digest} from './assistant-source-key.ts';

const contract='aurora.gsa-duty/1';
type Event={contract:typeof contract;actor:LocalActor;decision:string;task:string;revision:number;version:number;
 previous:string;change:DutyChange};
function conflict():never{throw new RootCommandError('REVISION_CONFLICT')}
export function validChange(value:unknown):value is DutyChange{
 if(!exact(value,['key','operationId','kind','mode','recipient']))return false;
 const x=value as DutyChange;
 return uuid(x.operationId)&&typeof x.key==='string'&&/^[a-f0-9]{64}$/u.test(x.key)&&typeof x.recipient==='string'&&
  (x.kind==='assign'||x.kind==='prepare')&&(x.mode==='self'?x.kind==='assign'&&x.recipient==='':
   x.mode==='handoff'&&!!x.recipient&&x.recipient.trim()===x.recipient&&x.recipient.length<=200&&!/[\p{Cc}]/u.test(x.recipient));
}

// One private receipt per explicit change. No second mutable Task or handoff.
export function dutyLog(db:DatabaseSync,w:string,owner?:string){
 const latest=new Map<string,Event>();
 const query="SELECT * FROM root_operations WHERE json_extract(result_json,'$.contract')=?"+(owner?' AND actor_id=?':'')+
  " ORDER BY rowid";
 for(const r of db.prepare(query).iterate(contract,...(owner?[owner]:[]))){
  const e=JSON.parse(String(r.result_json)) as Event;
  const prior=latest.get(e.task);
  if(!exact(e,['contract','actor','decision','task','revision','version','previous','change'])||
     !exact(e.actor,['kind','id','name'])||typeof e.actor.name!=='string'||e.actor.kind!=='local'||r.workspace_id!==w||r.actor_id!==e.actor.id||
     !validChange(e.change)||e.change.operationId!==r.id||!uuid(e.task)||!uuid(e.decision)||
     !Number.isSafeInteger(e.revision)||e.revision<(prior?.revision??1)||!Number.isSafeInteger(e.version)||e.version<(prior?.version??1)||
     e.version>e.revision||prior&&(e.decision!==prior.decision||e.actor.id!==prior.actor.id)||
     e.previous!==(prior?.change.operationId??'')||requestDigest(w,e.actor,{action:contract,event:e})!==r.request_digest)conflict();
  latest.set(e.task,e);
 }
 return latest;
}
export function checkDuties(db:DatabaseSync,w:string){
 const bindings=db.prepare(`SELECT 1 FROM gsa_decisions d JOIN gsa_bindings b ON d.id=b.decision_id
  JOIN tasks t ON t.id=b.object_id AND t.workspace_id=d.workspace_id
  JOIN brief_documents v ON v.task_id=t.id AND v.workspace_id=t.workspace_id
  WHERE d.workspace_id=? AND d.actor_id=? AND d.id=? AND b.kind='action' AND b.effect='new'
  AND b.object_id=? AND t.revision>=? AND v.current_version>=?`);
 for(const e of dutyLog(db,w).values())if(!bindings.get(w,e.actor.id,e.decision,e.task,e.revision,e.version))return false;
 return true;
}

export function dutyStore(db:DatabaseSync,w:string,actor:LocalActor,generation:string,active:()=>void){
 const log=()=>{active();return dutyLog(db,w,actor.id)};
 function key(task:string,decision:string,revision:number,version:number,previous:string){
  active();return digest([generation,w,actor.id,task,decision,revision,version,previous]);
 }
 function save(task:string,decision:string,revision:number,version:number,previous:string,change:DutyChange,verify:()=>void){
  const event:Event={contract,actor,decision,task,revision,version,previous,change};
  return runOperation(db,w,actor,change.operationId,{action:contract,event},()=>{
   active();
   if(!validChange(change)||change.key!==key(task,decision,revision,version,previous)||
    (log().get(task)?.change.operationId??'')!==previous)conflict();
   verify();return event;
  },code=>{throw new RootCommandError(code)});
 }
 return {key,log,save};
}
