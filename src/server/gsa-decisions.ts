import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {Content,PlanNode} from '../shared/gsa.ts';
import {briefForAction} from '../shared/gsa.ts';
import {storageAvailable} from './reliable-operations.ts';
import {checkDuties,dutyStore} from './gsa-duty.ts';
import {sqlText} from './sql-text.ts';
import {exact,strings} from './gsa-content.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {digest} from './assistant-source-key.ts';
import {RootCommandError} from './root-commands.ts';
import {gsaDrafts} from './gsa-drafts.ts';
import {preparePlanObjects,type ObjectPlan,type ObjectBinding,type ObjectReceipt} from './gsa-objects.ts';

type Confirmed=Omit<ObjectPlan,'authorization'|'content'>&{conversation:string;range:string;previous:string|null;accessStamp?:string;request?:string};
type Access={draftId:string;range:string;conversation:string;caseId:string;sources:string[]};
type Row=Record<string,SQLOutputValue>;
function conflict():never{throw new RootCommandError('REVISION_CONFLICT')}
function invalid():never{throw new RootCommandError('INVALID_STATE')}
function parse<T>(x:unknown):T{return JSON.parse(String(x)) as T}
function frozen(b:ObjectBinding,n:PlanNode,original?:{title:string;basis:string}){
 // A retained candidate is not a new instruction for the existing assignee.
 const assigned=b.effect==='new'&&b.kind==='action';
 return {...b,title:original?.title??n.title,proposedTitle:n.title,parent:n.parent,dependencies:n.dependencies,
  mode:assigned?n.mode??'':'',recipient:assigned?n.recipient??'':'',assignee:assigned?n.assignee:'',
  day:assigned?n.day??'':'',due:assigned?n.due:'',condition:assigned?n.condition??'':'',
  scope:assigned?n.scope??'private':null,
  basis:original?.basis??(n.kind==='action'?'':n.brief)};
}
function projection(content:Content,bindings:ObjectBinding[],originals:Snapshot['originals']){
 const byId=new Map(content.nodes!.map(n=>[n.nodeId,n]));
 return bindings.map(b=>frozen(b,byId.get(b.nodeId)??invalid(),originals[b.nodeId]));
}
function schedule(nodes:ReturnType<typeof projection>){
 return nodes.filter(n=>n.day).map(n=>({nodeId:n.nodeId,taskId:n.id,action:n.mode==='self'?'self' as const:'prepare' as const,day:n.day}));
}
// Include the exact creation evidence in the parent digest. Later revisions and
// the mutable personal editing copy must not affect the archived original.
function originalsDigest(db:DatabaseSync,w:string,actorId:string,out:ObjectReceipt,content:Content,newCase:boolean){
 const evidence:unknown[]=[];
 const created=db.prepare(`SELECT * FROM root_events WHERE workspace_id=? AND actor_id=? AND
  case_id=? AND kind=? AND subject_id=? AND action='created' AND revision=1`);
 const operations=db.prepare('SELECT * FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?');
 function original(kind:'task'|'case',id:string,op?:string|null){
  const events=created.all(w,actorId,out.caseId,kind,id);
  const first=events[0]??invalid();
  if(events.length!==1||op&&first.operation_id!==op)invalid();
  const receipt=operations.get(w,actorId,first.operation_id!)??invalid();
  const root=parse<{id:string;kind:string;revision:number;name:string}>(receipt.result_json);
  if(root.kind!==kind||root.id!==id||root.revision!==1||parse<{name:{after:string}}>(first.changes_json).name.after!==root.name)invalid();
  evidence.push(first,receipt);
 }
 if(newCase)original('case',out.caseId);
 for(const b of out.bindings){
  if(b.operationId)evidence.push(operations.get(w,actorId,b.operationId)??invalid());
  if(b.kind!=='action'||b.effect!=='new')continue;
  original('task',b.id,b.operationId);
  const n=content.nodes!.find(n=>n.nodeId===b.nodeId)??invalid(),expected=briefForAction(n);
  const events=db.prepare(`SELECT * FROM brief_events WHERE workspace_id=? AND actor_id=? AND case_id=? AND
    task_id=? AND operation_id=? AND revision=? AND action='brief_saved'`).all(w,actorId,out.caseId,b.id,b.operationId,b.revision);
  if(events.length!==1||b.revision!==1||b.version!==1)invalid();
  const version=db.prepare(`SELECT v.*,CAST(v.body AS BLOB) original,CAST(v.provided_by AS BLOB) provider
    FROM brief_documents d JOIN brief_versions v ON v.workspace_id=d.workspace_id AND v.document_id=d.id
    WHERE d.workspace_id=? AND d.task_id=? AND v.version=1 AND v.actor_id=?`).get(w,b.id,actorId)??invalid();
  const change=parse<{brief:{before:unknown;after:{id:string;version:number}}}>(events[0]!.changes_json).brief;
  if(change.before!==null||change.after.id!==version.document_id||change.after.version!==1||
   sqlText(version.original)!==(expected.draftOnly?'':expected.body)||
   sqlText(version.provider)!==(expected.draftOnly?'':expected.providedBy)||version.references_json!=='[]')invalid();
  const materials=db.prepare('SELECT * FROM brief_version_materials WHERE workspace_id=? AND document_id=? AND version=1 ORDER BY ordinal')
    .all(w,version.document_id!);
  if(materials.length!==(expected.draftOnly?0:n.materials?.length??0))invalid();
  const {original:body,provider,...fields}=version;
  evidence.push(events[0],fields,sqlText(body),sqlText(provider),materials);
 }
 return digest(evidence);
}

interface Snapshot {
 request?:string;accessStamp?:string;
 newCase:boolean;evidence:string;
 actor:LocalActor;at:string;caseName:string;range:string;conversation:string;
 key:string;confirmation:string;revisionDigest:string;sources:string[];
 originals:Record<string,{title:string;basis:string}>;
}
function decision(row:Row,receipt:ObjectReceipt,content:Content){
 const raw=parse<Snapshot>(row.snapshot);
 if(!exact(raw,['newCase','evidence','actor','at','caseName','range','conversation','key','confirmation','revisionDigest','sources','originals',...('request' in raw?['request']:[]),...('accessStamp' in raw?['accessStamp']:[])])||
    'accessStamp' in raw&&(typeof raw.accessStamp!=='string'||!/^[a-f0-9]{64}$/u.test(raw.accessStamp))||
    'request' in raw&&(typeof raw.request!=='string'||!/^[a-f0-9]{64}$/u.test(raw.request))||
    !strings(raw.sources)||!uuid(raw.conversation)||!exact(raw.actor,['id','name','kind']))invalid();
 const {originals,...snapshot}=raw,nodes=projection(content,receipt.bindings,originals);
 return {id:String(row.id),draftId:String(row.draft_id),revision:Number(row.revision),caseId:String(row.case_id),
  caseRevision:receipt.caseRevision,roundId:String(row.round_id),version:Number(row.version),previous:row.previous as string|null,
  ...snapshot,nodes,intents:schedule(nodes)};
}
function readReceipt(db:DatabaseSync,w:string,actorId:string,id:string){
 const row=db.prepare('SELECT result_json FROM root_operations WHERE id=? AND workspace_id=? AND actor_id=?').get(id,w,actorId);
 if(!row)return null;
 const data=parse<ObjectReceipt>(row.result_json);
 return data.contract==='aurora.gsa-objects/1'&&data.decisionDigest&&data.operationId===id?data:null;
}
function readDecision(db:DatabaseSync,w:string,row:Row){
 const receipt=readReceipt(db,w,String(row.actor_id),String(row.id))??invalid();
 const saved=db.prepare('SELECT content,digest FROM gsa_revisions WHERE draft_id=? AND revision=?').get(row.draft_id!,row.revision!)??invalid();
 const d=decision(row,receipt,parse<Content>(saved.content));
 if(!exact(receipt,['contract','operationId','caseId','caseRevision','bindings','decisionDigest'])||
    receipt.bindings.some(b=>!exact(b,['nodeId','kind','id','version','revision','effect','operationId']))||
    receipt.caseId!==d.caseId||saved.digest!==d.revisionDigest||digest(d)!==receipt.decisionDigest)invalid();
 return d;
}

export function gsaDecisions(db:DatabaseSync,w:string,identity:LocalActor,epoch:string,current:()=>string){
 const actor=structuredClone(identity),owner=[w,actor.id];
 const drafts=gsaDrafts(db,{workspaceId:w,actorId:actor.id,generation:epoch},current,actor);
 function active(){
  if(!storageAvailable(db))throw new RootCommandError('STORAGE_UNKNOWN');
  if(current()!==epoch)conflict();
 }
 function prior(caseId:string){
  active();
  return db.prepare('SELECT id,round_id,version FROM gsa_decisions WHERE workspace_id=? AND case_id=? ORDER BY version DESC LIMIT 1').get(w,caseId);
 }
 function latest(caseId:string){return prior(caseId)?.id as string|undefined??null}
 function byDraft(id:string){
  active();
  return db.prepare('SELECT id FROM gsa_decisions WHERE workspace_id=? AND actor_id=? AND draft_id=?').get(...owner,id)?.id as string|undefined??null;
 }
 function submission(draftId:string,operationId:string,request?:string):import('../shared/gsa.ts').Submission|null{
  active();
  const row=db.prepare('SELECT * FROM gsa_decisions WHERE workspace_id=? AND actor_id=? AND '+(operationId?'id=?':'draft_id=?'))
   .get(...owner,operationId||draftId);
  if(!row){
   if(operationId&&byDraft(draftId))conflict();
   return null;
  }
  const d=readDecision(db,w,row);
  if(draftId!==d.draftId||request!==undefined&&d.request!==request)conflict();
  return {state:'committed',draftId,operationId:d.id,version:d.version,caseId:d.caseId,newCase:d.newCase,
   bindings:d.nodes.map(({nodeId,kind,id,version,effect})=>({nodeId,kind,id,version,effect})),intents:d.intents};
 }
 function submittedCases(){
  active();
  return db.prepare('SELECT DISTINCT case_id FROM gsa_decisions WHERE workspace_id=? AND actor_id=?').all(...owner).map(row=>String(row.case_id));
 }
 function original(id:string,stamp:string){
  active();
  const row=db.prepare('SELECT * FROM gsa_decisions WHERE workspace_id=? AND actor_id=? AND id=?').get(...owner,id);
  if(!row||!stamp)return;
  const d=readDecision(db,w,row);
  if(d.accessStamp!==stamp)return;
  return parse<Content>(db.prepare('SELECT content FROM gsa_revisions WHERE draft_id=? AND revision=?').get(d.draftId,d.revision)?.content);
 }
 function lastSubmission(caseId:string){
  active();
  const id=db.prepare('SELECT draft_id FROM gsa_decisions WHERE workspace_id=? AND actor_id=? AND case_id=? ORDER BY version DESC LIMIT 1')
   .get(...owner,caseId)?.draft_id;
  return id?submission(String(id),''):null;
 }
 function receipt(id:string){
  active();
  const row=db.prepare('SELECT * FROM gsa_decisions WHERE workspace_id=? AND actor_id=? AND id=?').get(...owner,id);
  if(!row)return null;
  readDecision(db,w,row);
  return readReceipt(db,w,actor.id,id);
 }
 function history(caseId:string,canRead:(scope:Access)=>boolean){
  active();
  const rows=db.prepare('SELECT * FROM gsa_decisions WHERE workspace_id=? AND actor_id=? AND case_id=? ORDER BY version DESC').all(...owner,caseId);
  return rows.flatMap(row=>{
   const d=readDecision(db,w,row);
   const {range,conversation,draftId,sources}=d;
   if(canRead({caseId,range,conversation,draftId,sources:[...sources]})!==true)return [];
   active();return [d];
  });
 }
 function forTask(id:string,canRead:(scope:Access)=>boolean){
  active();
  const row=db.prepare(`SELECT d.case_id FROM gsa_decisions d JOIN gsa_bindings b ON b.decision_id=d.id
   WHERE d.workspace_id=? AND d.actor_id=? AND b.kind='action' AND b.object_id=? AND b.effect='new'`).get(...owner,id);
  return row?history(String(row.case_id),canRead).filter(d=>d.nodes.some(n=>n.kind==='action'&&n.id===id&&n.effect==='new')):[];
 }
 async function prepare(value:Confirmed,permitted:()=>boolean){
  const x=structuredClone(value),{impact:v,conversation,range,previous,operationId}=x;
  if(!uuid(conversation)||!range)conflict();
  function check(){
   active();
   const d=drafts.bound(conversation);
   if(!d.reviewing||d.project(range)||d.history.at(-1)?.pending||d.draftId!==v.draftId||d.revision!==v.revision||
      (d.target?.caseId??null)!==(v.target?.id??null)||(d.target?.version??null)!==(v.target?.revision??null)||
      previous!==(v.target?latest(v.target.id):null))conflict();
   return d;
  }
  const draft=check(),content=draft.content,confirmation=digest([epoch,x,content]);
  const plan=await preparePlanObjects(db,w,actor,{operationId,content,impact:v,goal:x.goal,materials:x.materials,
   ...(x.definition?{definition:x.definition}:{}),authorization:confirmation},()=>{
   if(permitted()!==true)return false;
   const live=check();
   return live.ownerBinding===draft.ownerBinding&&digest(live.content)===digest(content);
  });
  function commit(){
   active();
   return plan.commit(out=>{
    const last=prior(out.caseId);
    if((last?.id??null)!==previous)conflict();
    const revision=db.prepare('SELECT digest FROM gsa_revisions WHERE draft_id=? AND revision=?').get(v.draftId,v.revision)!;
    const originals:Snapshot['originals']={};
    for(const b of out.bindings)if(b.effect!=='new'){
     if(b.kind==='goal')originals[b.nodeId]={title:v.goal.name,basis:v.goal.criterion};
     else if(b.kind==='strategy'){
      const s=v.strategies.find(s=>s.nodeId===b.nodeId)!.candidates.find(c=>c.id===b.id)!;
      originals[b.nodeId]={title:s.name,basis:s.body};
     }else{
      const t=v.actions.find(a=>a.nodeId===b.nodeId)!.candidates.find(c=>c.id===b.id)!;
      originals[b.nodeId]={title:t.name,basis:''};
     }
    }
    const inherited=out.bindings.filter(b=>b.effect!=='new').map(b=>
     b.kind==='action'?'task:'+b.id:b.kind+':'+b.id+':'+b.version);
    const snapshot:Snapshot={...(x.accessStamp?{accessStamp:x.accessStamp}:{}),...(x.request?{request:x.request}:{}),newCase:!v.target,evidence:originalsDigest(db,w,actor.id,out,content,!v.target),actor,at:new Date().toISOString(),caseName:v.target?.name??v.goal.name.trim(),range,conversation,
     key:v.key,confirmation,revisionDigest:String(revision.digest),originals,
     sources:[...new Set([...draft.history.flatMap(h=>h.sources),...inherited,...x.materials.map(m=>'knowledge:'+m.id+':'+m.version)])]};
    const row=db.prepare('INSERT INTO gsa_decisions VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING *').get(
     operationId,...owner,v.draftId,v.revision,out.caseId,last?.round_id??operationId,Number(last?.version??0)+1,previous,JSON.stringify(snapshot))!;
    const result=decision(row,out,content);
    const add=db.prepare('INSERT INTO gsa_bindings VALUES (?,?,?,?,?,?,?,?)');
    for(const b of out.bindings)add.run(operationId,b.nodeId,b.kind,b.id,b.effect,b.version,b.revision,b.operationId);
    const schedule=db.prepare('INSERT INTO gsa_intents VALUES (?,?,?,?,?)');
    for(const i of result.intents)schedule.run(operationId,i.nodeId,i.taskId,i.action,i.day);
    return digest(result);
   });
  }
  return {commit};
 }
 return {duties:dutyStore(db,w,actor,epoch,active),prepare,latest,byDraft,receipt,history,forTask,submission,lastSubmission,submittedCases,original};
}
export type Decisions=ReturnType<typeof gsaDecisions>;

// Check both the immutable receipt and the independent domain evidence on open/import.
export function validDecisionStore(db:DatabaseSync,w:string){
 try{
  if(db.prepare(`SELECT 1 FROM root_operations o LEFT JOIN gsa_decisions d ON d.id=o.id
    WHERE json_extract(o.result_json,'$.contract')='aurora.gsa-objects/1' AND
    json_extract(o.result_json,'$.decisionDigest') IS NOT NULL AND d.id IS NULL LIMIT 1`).get())return false;
  const chain=new Map<string,{id:string;version:number;roundId:string}>();
  for(const row of db.prepare('SELECT * FROM gsa_decisions ORDER BY case_id,version').iterate()){
   const d=readDecision(db,w,row),last=chain.get(d.caseId);
   if(!uuid(d.id)||!uuid(d.key)||row.workspace_id!==w||row.actor_id!==d.actor.id||d.actor.kind!=='local'||
      d.previous!==(last?.id??null)||d.version!==(last?.version??0)+1||d.roundId!==(last?.roundId??d.id)||
      !d.range||!Number.isFinite(Date.parse(d.at))||!Number.isSafeInteger(d.caseRevision)||d.caseRevision<1)return false;
   chain.set(d.caseId,d);
   const source=db.prepare(`SELECT r.content,a.target FROM gsa_drafts a JOIN gsa_revisions r ON r.draft_id=a.id AND r.revision=a.head
     WHERE a.workspace_id=? AND a.actor_id=? AND a.id=? AND a.head=? AND a.conversation=? AND a.discarded=0`)
    .get(w,d.actor.id,d.draftId,d.revision,d.conversation);
   const content=parse<Content>(source?.content),nodes=content.nodes!;
   const target=parse<{caseId:string}|null>(source?.target);
   if(d.newCase!==(target===null)||target&&target.caseId!==d.caseId||
      originalsDigest(db,w,d.actor.id,readReceipt(db,w,d.actor.id,d.id)??invalid(),content,d.newCase)!==d.evidence)return false;
   if(d.nodes.length!==nodes.length||!db.prepare('SELECT 1 FROM cases WHERE workspace_id=? AND id=? AND revision>=?').get(w,d.caseId,d.caseRevision))return false;
   const actual=db.prepare('SELECT * FROM gsa_bindings WHERE decision_id=?').all(d.id);
   if(actual.length!==nodes.length||new Set(d.nodes.map(n=>n.nodeId)).size!==nodes.length)return false;
   for(const n of d.nodes){
    const b=actual.find(b=>b.node_id===n.nodeId);
    if(!b||!uuid(n.id)||n.kind!==nodes.find(x=>x.nodeId===n.nodeId)?.kind||n.kind!==b.kind||n.id!==b.object_id||
       n.effect!==b.effect||n.version!==b.version||n.revision!==b.revision||n.operationId!==b.operation_id||
       (n.effect==='new'&&!n.operationId)||(n.effect==='reuse'&&n.operationId))return false;
    if(n.operationId&&!db.prepare('SELECT 1 FROM root_operations WHERE workspace_id=? AND id=? AND actor_id=?').get(w,n.operationId,d.actor.id))return false;
    if(n.kind==='goal'){
     const link=db.prepare('SELECT goal_id,version FROM case_goal_relations WHERE workspace_id=? AND case_id=? AND case_revision<=? ORDER BY case_revision DESC LIMIT 1').get(w,d.caseId,d.caseRevision);
     if(link?.goal_id!==n.id||link.version!==n.version||n.effect==='reference')return false;
     if(n.operationId&&!db.prepare('SELECT 1 FROM goal_definition_details WHERE workspace_id=? AND goal_id=? AND version=? AND operation_id=?').get(w,n.id,n.version,n.operationId))return false;
    }else if(n.kind==='strategy'){
     const st=db.prepare('SELECT operation_id,state FROM case_strategy_versions WHERE workspace_id=? AND case_id=? AND strategy_id=? AND version=? AND case_revision<=?').get(w,d.caseId,n.id,n.version,d.caseRevision);
     if(st?.state!=='active'||n.revision!==n.version||n.effect==='reference'||n.operationId&&n.operationId!==st.operation_id)return false;
    }else{
     if(!db.prepare('SELECT 1 FROM tasks WHERE workspace_id=? AND id=? AND revision>=?').get(w,n.id,n.revision))return false;
     if(n.version&&!db.prepare('SELECT 1 FROM brief_documents WHERE workspace_id=? AND task_id=? AND current_version>=?').get(w,n.id,n.version))return false;
     if(n.effect==='reference'){
      const ref=db.prepare('SELECT action,operation_id FROM case_task_reference_events WHERE workspace_id=? AND case_id=? AND task_id=? AND case_revision<=? ORDER BY case_revision DESC LIMIT 1').get(w,d.caseId,n.id,d.caseRevision);
      if(ref?.action!=='add'||n.operationId&&n.operationId!==ref.operation_id)return false;
     }
     if(n.effect==='new'){
      const parent=d.nodes.find(s=>s.nodeId===n.parent);
      if(!parent||!db.prepare(`SELECT 1 FROM task_strategy_links WHERE workspace_id=? AND case_id=? AND task_id=? AND task_revision=?
       AND strategy_id=? AND strategy_revision=? AND operation_id=?`).get(w,d.caseId,n.id,n.revision,parent.id,parent.revision,n.operationId))return false;
     }
    }
   }
   const intentions=db.prepare('SELECT * FROM gsa_intents WHERE decision_id=?').all(d.id);
   if(intentions.length!==d.intents.length||d.intents.some(i=>!intentions.some(r=>r.node_id===i.nodeId&&
     r.task_id===i.taskId&&r.action===i.action&&r.day===i.day)))return false;
  }
  return checkDuties(db,w);
 }catch{return false}
}
