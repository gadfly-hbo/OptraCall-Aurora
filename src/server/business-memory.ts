import {originOf,outcomeRight} from './memory-outcomes.ts';
import {annualScope,readInsights,summarizeEvidence,restorable,statementCase,marker,bodyMarker,type Insight,type Learning} from './case-insights.ts';
import {canRetell,currentCaseMemory,currentEvidence} from './case-memory.ts';
import {readPolicy} from './assistant-policy.ts';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import {checksum,outcomeMarker} from './memory-schema.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {outcomeFact} from './knowledge-impact.ts';
import {randomUUID} from 'node:crypto';
import {canonical,runOperation,runOperationInTransaction} from './reliable-operations.ts';
import type {Lesson} from './legacy-experience.ts';

export type MemoryReceipt={contract:'aurora.memory/1';operationId:string};
export type MemoryRef={id:string;version:number};
const relations=['scope','evidence','answer','correction','use','result','formal'] as const;
type Link=MemoryRef&{relation:typeof relations[number];part:string};
const kinds=['situation','observation','question','method','hypothesis','progress','usage','outcome'] as const;
export type LessonUse={id:string;draft:number;version:number;published:boolean;
 selection:{items:(MemoryRef&{purpose:string})[];background?:MemoryRef;backgrounds?:MemoryRef[];parts?:(MemoryRef&{start:number;end:number})[]}};
type Comparison={population:string;measure:string;baseline:string;window:string};
type Evidence=Comparison&{observation:string;position:'support'|'counter'|'unknown'};
export type MemoryInput={
 evidence?:Evidence;use?:LessonUse;changeDigest?:string;
 id:string;expected:number;kind:typeof kinds[number];text:string;taskId?:string;caseId?:string;personal?:true;
 origin?:Outcome;lesson?:Lesson;links?:Link[];conditions?:string;exceptions?:string;at?:string;
 status?:'waiting'|'partial'|'answered'|'shelved'|'disproved'|'contested';author?:'owner'|'agent';
};
type Association={source:string;role:'background'|'conflict';titleDigest:string;turn:string};
type Data=Omit<MemoryInput,'id'|'expected'|'links'>&{insight?:Insight;association?:Association;links:Link[];blocked?:'stop'|'delete'|'noLearn';archived?:boolean;organizationOnly?:boolean;markers?:string[]};
type Item=Data&MemoryRef&{recorded:string};
type Access={history?:boolean;exclude?:readonly string[];allowed?:(item:Item)=>boolean};
type Control={lessonOnly?:true;relearn?:"allow"|"case";id:string;expected:number;action:'stop'|'restore'|'delete'|'noLearn'|'archive'|'unarchive'};
type Fail=(code:'INVALID_INPUT'|'FORBIDDEN'|'OPERATION_CONFLICT'|'REVISION_CONFLICT'|'STORAGE_UNKNOWN')=>never;
const clean=(s:unknown)=>typeof s==='string'&&!!s.trim()&&s.length<=16000;
const key=(x:MemoryRef)=>x.id+':'+x.version;

export function businessMemory(db:DatabaseSync,w:string,actor:LocalActor,scope:(w:string)=>void,fail:Fail,initial?:ReadonlyMap<string,Pick<LessonUse,'selection'|'published'>>){
 const owner=[w,actor.id] as const;
 function get(id:string,version?:number):Item|undefined{
  const row=db.prepare('SELECT version,recorded,data FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=? '+
   (version===undefined?'ORDER BY version DESC LIMIT 1':'AND version=?')).get(...owner,id,...(version===undefined?[]:[version]));
  if(row)return {...JSON.parse(String(row.data)),id,version:Number(row.version),recorded:String(row.recorded)};
 }
 // Each dependency is checked today, including when asking what was known yesterday.
 // Traverse iteratively. A ranking limit never limits the authority check.
 function read(space:string,ref:MemoryRef,access:Access={}){
  scope(space);
  const pending=[ref],seen=new Set<string>();
  let first:Item|undefined;
  while(pending.length){
   const next=pending.pop()!;
   if(seen.has(key(next)))continue;
   seen.add(key(next));
   const head=get(next.id);
   if(!access.history&&head?.lesson?.agreementYear!==undefined&&head.lesson.agreementYear!==new Date().getFullYear())return;
   if(!head||head.blocked||head.lesson?.retired&&!access.history)return;
   if(!access.history&&head.version!==next.version&&db.prepare(`SELECT 1 FROM memory_versions WHERE
    workspace_id=? AND actor_id=? AND id=? AND version>? AND json_extract(data,'$.organizationOnly') IS NOT 1`).get(...owner,next.id,next.version))return;
   const item=head.version===next.version?head:get(next.id,next.version);
   if(!item||item.blocked||!access.history&&(item.status==='disproved'||item.lesson?.retired))return;
   if(access.exclude?.some(id=>id===item.id||id===item.taskId||id===item.caseId||id===item.origin?.record||
     item.lesson?.sources.some(s=>s.id===id||s.taskId===id||s.caseId===id)))return;
   if(item.insight&&!currentCaseMemory(db,w,actor.id,readPolicy(db,...owner),'memory:insight:'+item.id+':'+item.version,access.exclude))return;
   if(item.lesson?.sources.some(s=>s.caseId&&!currentEvidence(db,w,actor.id,s.caseId,s.id,s.version)))return;
   if(item.origin&&!outcomeFact(db,w,actor.id,item.origin)||access.allowed&&!access.allowed(item))return;
   first??=item;
   for(const link of item.links)pending.push(link);
  }
  return first;
 }
 function impact(space:string,ref:MemoryRef,access:Access={}){
  scope(space);
  const pending=[ref],seen=new Set([key(ref)]),items:(MemoryRef&{relation:string;part:string})[]=[];
  const lookup=db.prepare('SELECT id,version,relation,part FROM memory_links WHERE workspace_id=? AND actor_id=? AND target=? AND revision=?');
  while(pending.length){
   const next=pending.pop()!;
   for(const row of lookup.all(...owner,next.id,next.version)){
    const child={id:String(row.id),version:Number(row.version)};
    if(!read(space,child,{...access,history:true}))continue;
    items.push({...child,relation:String(row.relation),part:String(row.part)});
    if(!seen.has(key(child))){seen.add(key(child));pending.push(child)}
   }
  }
  return items;
 }
 function append(operationId:string,id:string,version:number,data:Data){
  return appendMemory(db,owner,operationId,id,version,data);
 }
 function markers(input:Pick<Data,'origin'|'evidence'|'lesson'|'insight'>){
  if(input.insight)return [marker(...owner,input.insight.source)];
  const ids:string[]=[];
  if(input.lesson?.agreementYear!==undefined)ids.push(checksum(...owner,'agreement',input.lesson.agreementYear,input.lesson.advice));
  if(input.origin)ids.push(outcomeMarker(w,actor.id,input.origin));
  if(input.evidence)ids.push(checksum(...owner,'observation',input.evidence.observation));
  for(const s of input.lesson?.sources??[]){
   ids.push(checksum(...owner,s.caseId?'record':'report',s.caseId??s.taskId,s.id,s.version));
   if(s.bodyDigest)ids.push(checksum(...owner,'report-body',s.bodyDigest));
  }
  return ids;
 }
 function save(space:string,operationId:string,input:MemoryInput,access:Access={}){
  scope(space);
  function checkAccess(item:Item){
   if(access.allowed&&!access.allowed(item)||access.exclude?.some(x=>[item.id,item.taskId,item.caseId,item.origin?.record].includes(x)||
    item.lesson?.sources.some(s=>s.id===x||s.taskId===x||s.caseId===x)))fail('FORBIDDEN');
  }
  if(access.allowed||access.exclude?.length)checkAccess({...input,links:input.links??[],version:input.expected+1,recorded:new Date().toISOString()});
  return runOperation(db,w,actor,operationId,{memory:input},()=>{
   const {id,expected,links=[],...rest}=input;
   const data:Data={...rest,links};
   if(!uuid(id)||!Number.isSafeInteger(expected)||expected<0||!kinds.includes(data.kind)||!clean(data.text)||
      !Array.isArray(links)||'blocked'in input||'archived'in input||'organizationOnly'in input||'insight'in input||'association'in input||'markers'in input||data.lesson&&data.lesson.id!==id)fail('INVALID_INPUT');
   if(data.lesson?.agreementYear!==undefined&&(!Number.isSafeInteger(data.lesson.agreementYear)||data.lesson.sources.length||
      data.taskId||data.caseId||!data.personal||data.author!=='owner'||data.kind!=='method'))fail('INVALID_INPUT');
   if(data.lesson&&['archive','unarchive'].includes(data.lesson.change))data.organizationOnly=true;
   if(data.taskId!==undefined&&(!uuid(data.taskId)||!db.prepare('SELECT 1 FROM tasks WHERE workspace_id=? AND id=?').get(w,data.taskId)))fail('FORBIDDEN');
   if(data.caseId!==undefined&&(!uuid(data.caseId)||!db.prepare('SELECT 1 FROM cases WHERE workspace_id=? AND id=?').get(w,data.caseId)))fail('FORBIDDEN');
   if(!data.taskId&&!data.caseId&&!(data.personal===true&&data.author==='owner'))fail('FORBIDDEN');
   if(data.evidence){
    const e=data.evidence;
    if(data.kind!=='outcome'||!uuid(e.observation)||!['support','counter','unknown'].includes(e.position)||
     ![e.population,e.baseline,e.measure,e.window].every(clean))fail('INVALID_INPUT');
   }
   const protectedIds=markers(data);
   for(const s of data.lesson?.sources??[])if(s.caseId)protectedIds.push(checksum(...owner,'case',s.caseId));
   if(protectedIds.length&&db.prepare(`SELECT 1 FROM memory_versions v,json_each(v.data,'$.markers') m
    WHERE workspace_id=? AND actor_id=? AND json_extract(v.data,'$.blocked') IN ('delete','noLearn')
    AND m.value IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM memory_versions n
    WHERE n.workspace_id=v.workspace_id AND n.actor_id=v.actor_id AND n.id=v.id AND n.version>v.version) LIMIT 1`)
    .get(...owner,JSON.stringify(protectedIds)))fail('FORBIDDEN');
   const old=get(id);
   if((old?.version??0)!==expected)fail('REVISION_CONFLICT');
   if(old&&(old.blocked||old.insight||old.association||old.kind!==data.kind||old.taskId!==data.taskId||old.caseId!==data.caseId||
      canonical({origin:old.origin??null})!==canonical({origin:data.origin??null})))fail('FORBIDDEN');
   if(old&&old.lesson?.agreementYear!==data.lesson?.agreementYear)fail('FORBIDDEN');
   if(old?.links.some(prior=>!links.some(link=>canonical(link)===canonical(prior))))fail('FORBIDDEN');
   if(old?.lesson?.sources.some(s=>!data.lesson?.sources.some(x=>canonical(x)===canonical(s)||
    s.incomplete===true&&!!s.bodyDigest&&Number.isSafeInteger(x.end)&&x.end!>s.end!&&typeof x.incomplete==='boolean'&&
    canonical({...x,end:s.end,incomplete:true})===canonical(s))))fail('FORBIDDEN');
   if(old?.archived)data.archived=true;
   if(data.origin&&(data.taskId!==data.origin.taskId||!outcomeFact(db,w,actor.id,data.origin)))fail('FORBIDDEN');
   for(const link of links){
    if(link.id===id||!uuid(link.id)||!Number.isSafeInteger(link.version)||!relations.includes(link.relation)||!clean(link.part))fail('INVALID_INPUT');
    if(!read(w,link,{...access,history:false}))fail('REVISION_CONFLICT');
   }
   const item={...data,id,version:expected+1,recorded:new Date().toISOString()};
   checkAccess(item);
   return append(operationId,id,expected+1,data);
  },fail);
 }
 function control(space:string,operationId:string,input:Control,verifiedBodies:string[]=[]){
  scope(space);
  return (db.isTransaction?runOperationInTransaction:runOperation)(db,w,actor,operationId,{memoryControl:input},()=>{
   const {action,id,expected}=input;
   const prev=get(id);
   if(!prev||prev.version!==expected)return fail('REVISION_CONFLICT');
   if(input.lessonOnly&&(!prev.lesson||prev.lesson.version!==expected||action!=='delete'))fail('FORBIDDEN');
   const {recorded,version,id:prior,...data}=prev;
   if(data.blocked==='delete')fail('FORBIDDEN');
   delete data.organizationOnly;
   switch(action){
    case 'archive': case 'unarchive':data.archived=action==='archive';data.organizationOnly=true;break;
    case 'stop':case 'noLearn':
     if(data.blocked==='noLearn'&&action==='stop')fail('FORBIDDEN');
     data.blocked=action;
     data.markers=[...new Set([...(data.markers??[]),...markers(data)])];
     break;
    case 'delete':{
     // No retained quotation or searchable derivative. Old archives cannot replace this tombstone.
     const affected=db.prepare(`WITH RECURSIVE affected(id) AS (
       SELECT ? UNION SELECT l.id FROM memory_links l JOIN affected a ON l.target=a.id WHERE workspace_id=? AND actor_id=?)
       SELECT * FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id IN affected`).all(id,...owner,...owner);
     const protectedIds=new Set<string>();
     if(input.lessonOnly&&input.relearn!=='allow'){
      for(const digest of verifiedBodies)protectedIds.add(checksum(...owner,'report-body',digest));
     }
     if(data.insight&&input.relearn!=='allow'){
      const token=bodyMarker(db,...owner,readPolicy(db,...owner),data.insight.source,[]);
      if(token)protectedIds.add(token);
     }
     if(input.relearn==='case'){
      if(!data.caseId||!data.insight&&(!data.lesson||data.lesson.sources.some(s=>s.caseId!==data.caseId)))fail('INVALID_INPUT');
      protectedIds.add(checksum(...owner,'case',data.caseId));
     }
     const scrub=db.prepare('UPDATE memory_versions SET data=?,checksum=? WHERE operation_id=?');
     for(const row of affected){
      const old=JSON.parse(String(row.data));
      const {kind,links}=old;
      if(old.blocked==='delete')continue;
      if(old.origin&&!old.insight){
       const path='$.experiences."'+outcomeKey(old.origin)+'"';
       db.prepare(`UPDATE assistant_preferences SET settings=json_set(json_remove(settings,?),
        '$.revision',json_extract(settings,'$.revision')+1,'$.epoch',json_extract(settings,'$.epoch')+1)
        WHERE workspace_id=? AND actor_id=? AND json_type(settings,?) IS NOT NULL`).run(path,...owner,path);
      }
      const retained=input.relearn==='allow'?[]:[...new Set([...(old.markers??[]),...markers(old)])];
      if(row.id===id)for(const token of retained)protectedIds.add(token);
      // Adopted version pointers contain no lesson text. Dropping them would
      // let a stale brief pass outbound checks after losing the connector log.
      const json=JSON.stringify({kind,links,blocked:'delete',text:'',markers:retained,
       // Keep only the two revision pointers needed for withdrawal checks.
       ...(old.insight?.retells?{dependency:{source:old.insight.source,retells:old.insight.retells}}:{}),
       ...(old.use?{use:old.use}:{})});
      scrub.run(json,checksum(...owner,row.id,row.version,row.operation_id,row.recorded,json),row.operation_id!);
     }
     return append(operationId,id,expected+1,{kind:data.kind,links:[],blocked:'delete',text:'',markers:[...protectedIds]});
    }
    case 'restore':
     if(!data.blocked||data.origin&&!outcomeFact(db,w,actor.id,data.origin)||data.links.some(link=>!read(w,link)))fail('FORBIDDEN');
     delete data.blocked;delete data.markers;break;
    default:fail('INVALID_INPUT');
   }
   return append(operationId,id,expected+1,data);
  },fail);
 }
 function search(space:string,query:string,access:Access={},limit=6){
  scope(space);
  const items:Item[]=[];
  if(!clean(query)||!Number.isSafeInteger(limit)||limit<1)return items;
  const rows=db.prepare(`SELECT id,version FROM memory_versions v WHERE workspace_id=? AND actor_id=?
   AND instr(lower(json_extract(data,'$.text')),lower(?))>0 AND NOT EXISTS(
    SELECT 1 FROM memory_versions n WHERE n.workspace_id=v.workspace_id AND n.actor_id=v.actor_id AND n.id=v.id AND n.version>v.version)
   ORDER BY recorded DESC,rowid DESC`);
  for(const row of rows.iterate(...owner,query)){
   const item=read(w,{id:String(row.id),version:Number(row.version)},access);
   if(item&&!item.archived)items.push(item);
   if(items.length>=limit)break;
  }
  return items;
 }
 // Only the owner-side library consumes these records. It reopens every source
 // before model use. A host receipt is not a second copy of the lesson.
 // Invalidate only Agent source-read receipts. No source identity is kept
 // for a deletion that explicitly permits future learning.
 function deletionEpoch(space:string){
  scope(space);
  return db.prepare(`SELECT operation_id FROM memory_versions WHERE workspace_id=? AND actor_id=?
   AND json_extract(data,'$.blocked')='delete' AND json_array_length(data,'$.markers')=0
   AND version=(SELECT max(n.version) FROM memory_versions n WHERE n.workspace_id=memory_versions.workspace_id
    AND n.actor_id=memory_versions.actor_id AND n.id=memory_versions.id) ORDER BY rowid DESC LIMIT 1`).get(...owner)?.operation_id;
 }
 function lessonHistory(space:string){
  scope(space);
  return db.prepare(`SELECT json_extract(data,'$.lesson') lesson FROM memory_versions
   WHERE workspace_id=? AND actor_id=? AND json_type(data,'$.lesson')='object'
   AND NOT EXISTS (SELECT 1 FROM memory_versions n WHERE n.workspace_id=memory_versions.workspace_id
   AND n.actor_id=memory_versions.actor_id AND n.id=memory_versions.id AND n.version=(SELECT max(v.version)
   FROM memory_versions v WHERE v.workspace_id=n.workspace_id AND v.actor_id=n.actor_id AND v.id=n.id)
   AND json_extract(n.data,'$.blocked') IS NOT NULL) ORDER BY rowid`).all(...owner)
   .map(row=>JSON.parse(String(row.lesson)) as Lesson);
 }
 // Compare only explicitly linked observations. Repetition is not replication,
 // and absence of a counterexample cannot establish a result.
 function evaluate(space:string,ref:MemoryRef,scope:Comparison,access:Access={}){
  const question=read(space,ref,access);
  if(!question||!['question','hypothesis'].includes(question.kind))return;
  const evidence:Evidence[]=[];
  const rows=db.prepare(`SELECT DISTINCT id,version FROM memory_links WHERE workspace_id=? AND actor_id=?
   AND target=? AND revision=? AND relation='answer'`).all(...owner,ref.id,ref.version);
  for(const row of rows){
   const current=read(space,{id:String(row.id),version:Number(row.version)},access);
   if(current?.evidence)evidence.push(current.evidence);
  }
  return summarizeEvidence(scope,evidence);
 }
 const bindings=new Map<string,Pick<LessonUse,'selection'|'published'>>(initial);
 async function withBackground<T>(space:string,op:string,selection:LessonUse['selection'],published:boolean,work:()=>Promise<T>){
  scope(space);
  if(bindings.has(op))fail('OPERATION_CONFLICT');
  bindings.set(op,{selection:structuredClone(selection),published});
  try{return await work()}finally{bindings.delete(op)}
 }
 function boundRequest(op:string,request:object){
  const binding=bindings.get(op);
  return binding?{...request,personalBackground:binding}:request;
 }
 function commitUse(op:string,target:()=>Omit<LessonUse,'selection'|'published'>){
  const binding=bindings.get(op);
  if(!binding)return;
  const use={...target(),...binding};
  if(!db.isTransaction)fail('STORAGE_UNKNOWN');
  const refs=use.selection.backgrounds??(use.selection.background?[use.selection.background]:[]);
  const links:Link[]=[];
  for(const ref of refs){
   const head=get(ref.id);
   // A pre-36 receipt has no Core revision. Never invent a relationship.
   if(head?.blocked)fail('REVISION_CONFLICT');
   if(!head?.lesson)continue;
   if(head.lesson.agreementYear!==undefined&&head.lesson.agreementYear!==new Date().getFullYear()||head.lesson.retired||head.lesson.version<ref.version)fail('REVISION_CONFLICT');
   const row=db.prepare(`SELECT version FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=?
    AND json_extract(data,'$.lesson.version')=? ORDER BY version DESC LIMIT 1`).get(...owner,ref.id,ref.version);
   if(!row){
    // Old plugin versions may predate the first Core revision.
    if(db.prepare(`SELECT 1 FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=?
     AND json_extract(data,'$.organizationOnly') IS NOT 1`).get(...owner,ref.id))fail('REVISION_CONFLICT');
    continue;
   }
   const exact={id:ref.id,version:Number(row.version)};
   if(!read(w,exact))fail('REVISION_CONFLICT');
   const area=use.selection.parts?.find(p=>p.id===ref.id&&p.version===ref.version);
   links.push({...exact,relation:'use',part:(use.published?'保存版 '+use.version:'编辑稿 '+use.draft)+(area?' ['+area.start+','+area.end+')':'')});
  }
  const prior=db.prepare(`SELECT json_extract(data,'$.use') u FROM memory_versions
   WHERE workspace_id=? AND actor_id=? AND json_extract(data,'$.use.id')=?
   AND json_extract(data,'$.use.version')=? AND json_extract(data,'$.use.draft')=?
   AND json_extract(data,'$.use.published')=? ORDER BY rowid DESC LIMIT 1`)
   .get(...owner,use.id,use.version,use.draft,Number(use.published));
  if(prior&&canonical(JSON.parse(String(prior.u)))===canonical(use))return;
  const operationId=randomUUID();
  runOperationInTransaction(db,w,actor,operationId,{op,use},()=>append(operationId,operationId,1,{
   kind:'usage',taskId:use.id,text:use.published?'本人保存背景参考':'编辑稿背景参考',use,links}),fail);
 }
 function lessonUses(space:string):LessonUse[]{
  scope(space);
  return db.prepare(`SELECT json_extract(data,'$.use') u FROM memory_versions WHERE workspace_id=?
   AND actor_id=? AND json_type(data,'$.use')='object' ORDER BY rowid`).all(...owner).map(r=>JSON.parse(String(r.u)));
 }
 function changeReceipt(space:string,operation:string,changeDigest:string){
  scope(space);
  const row=db.prepare(`SELECT id,json_extract(data,'$.lesson.version') version,json_extract(data,'$.changeDigest') digest
   FROM memory_versions WHERE workspace_id=? AND actor_id=? AND operation_id=?`).get(...owner,operation);
  if(!row)return;
  if(!row.version||row.digest!==changeDigest)fail('OPERATION_CONFLICT');
  return {id:String(row.id),version:Number(row.version),unchanged:true};
 }
 return {read,search,impact,save,control,deletionEpoch,lessonHistory,evaluate,withBackground,commitUse,boundRequest,lessonUses,changeReceipt};
}

function appendMemory(db:DatabaseSync,owner:readonly [string,string],operationId:string,id:string,version:number,data:Data):MemoryReceipt{
  const row=[...owner,id,version,operationId,new Date().toISOString(),JSON.stringify(data)] as const;
  db.prepare('INSERT INTO memory_versions VALUES(?,?,?,?,?,?,?,?)').run(...row,checksum(...row));
  for(const link of data.links)db.prepare('INSERT INTO memory_links VALUES(?,?,?,?,?,?,?,?)')
   .run(...owner,id,version,link.id,link.version,link.relation,link.part);
  return {contract:'aurora.memory/1',operationId};
 }

// A draft can teach the relationship between two independently retained
// objects. Neither the user's prompt, the generated draft nor a quote belongs
// in this index. Resolve both endpoints afresh on every subsequent use.
export function recordAssociations(db:DatabaseSync,w:string,actor:LocalActor,taskId:string,turn:string,
 selected:ReadonlyMap<string,Association['role']>,exclude:readonly string[],fail:Fail){
 const owner=[w,actor.id] as const;
 const p=readPolicy(db,...owner);
 const task=db.prepare('SELECT name,case_id FROM tasks WHERE workspace_id=? AND id=? AND creator_id=?').get(w,taskId,actor.id);
 if(!task||['task:'+taskId,'case:'+task.case_id,'focus:'+task.case_id].some(k=>p.limits[k]||exclude.includes(k)||p.grant?.excluded?.includes(k)))return;
 const titleDigest=checksum(task.name);
 for(const [source,role] of selected){
  if(!currentCaseMemory(db,w,actor.id,p,source,exclude))continue;
  if(source.includes('@')||source.startsWith('memory:insight:'))continue; // An indirect match is not independent evidence.
  const original=source;
  const identity=checksum(...owner,taskId,titleDigest,original,role);
  if(db.prepare("SELECT 1 FROM memory_versions WHERE workspace_id=? AND actor_id=? AND json_extract(data,'$.changeDigest')=?")
    .get(...owner,identity))continue;
  const operation=randomUUID();
  const data:Data={taskId,kind:'usage',text:'提议背景',author:'agent',links:[],changeDigest:identity,
   association:{source:original,role,titleDigest,turn}};
  runOperationInTransaction(db,w,actor,operation,{association:identity},()=>appendMemory(db,owner,operation,operation,1,data),fail);
 }
}

export function commitInsights(db:DatabaseSync,w:string,actor:LocalActor,turn:string,batch:Learning,
 exclude:readonly string[],fail:Fail,ownerEdit=false){
 const owner=[w,actor.id] as const;
 const policy=readPolicy(db,...owner);
 if(ownerEdit){
  if(!policy.grant||batch.items.size||batch.changes.size!==1||![...batch.changes.values()].every(x=>['correct','stop','restore','delete'].includes(x.action)))fail('FORBIDDEN');
  // Only check the selected owner's original locally. Never persist this view.
  policy.state='active';policy.discovery=true;
 }
 if(batch.epoch!==policy.epoch)return;
 for(const change of batch.changes.values()){
  // A stopped item can be removed locally by its owner without a
  // transient restoration or any new permission for an assistant turn.
  const ownerDelete=ownerEdit&&change.action==='delete';
  if(ownerDelete&&!readInsights(db,...owner,policy,'','',exclude,change.key,false,undefined,1,'all').length)continue;
  if(change.action==='restore'?!restorable(db,...owner,policy,change.key,exclude):!ownerDelete&&
     !currentCaseMemory(db,...owner,policy,change.key,exclude))continue;
  const [,,id,n]=change.key.split(':');
  if(!id||!n||!change.key.startsWith('memory:insight:'))continue;
  const row=db.prepare('SELECT data FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=? AND version=?').get(...owner,id,n);
  if(!row)continue;
  const data=JSON.parse(String(row.data)) as Data;
  if(!data.insight)continue;
  if(change.action==='delete'){
   businessMemory(db,w,actor,space=>{if(space!==w)fail('FORBIDDEN')},fail).control(w,randomUUID(),{id,expected:Number(n),action:'delete',...(change.relearn?{relearn:change.relearn}:{})});
   continue;
  }
  if(change.action==='restore'){delete data.blocked;delete data.archived;delete data.organizationOnly;}
  if(change.action==='stop')data.blocked='stop';
  if(change.action==='archive'){data.archived=true;data.organizationOnly=true}
  if(change.action==='correct'){
   if(data.insight.qualification===change.qualification)continue;
   data.insight.qualification=change.qualification;
   data.author='owner';
  }
  data.insight.changedBy=turn;
  const operation=randomUUID();
  runOperationInTransaction(db,w,actor,operation,{turn,change},()=>appendMemory(db,owner,operation,id,Number(n)+1,data),fail);
 }
 if(!policy.grant?.memory)return;
 for(const [identity,insight] of batch.items){
  if(insight.turn!==turn)continue;
  if(insight.statement){
   if(!statementCase(db,...owner,policy,insight,exclude))continue;
   const last=db.prepare(`SELECT json_extract(data,'$.insight.source') source FROM memory_versions
    WHERE workspace_id=? AND actor_id=? AND json_extract(data,'$.insight.statement.caseId')=?
    AND json_extract(data,'$.insight.kind')=? ORDER BY rowid DESC LIMIT 1`).get(...owner,insight.statement.caseId,insight.kind);
   if(last?.source===insight.source)continue;
  }else if(insight.agreement){
   if(!policy.grant?.memory||!policy.discovery||policy.state!=='active'||insight.agreement.year!==new Date().getFullYear()||!annualScope(insight.agreement.quote))continue;
  }else if(insight.review){
   if(insight.commission&&(!policy.auto||!policy.continuity?.review||policy.continuity.grant!==policy.grant.operation||policy.checks?.id!==insight.commission||
     policy.checks.processor!==policy.grant.processor))continue;
   const check=outcomeRight(db,...owner,policy,insight.source,exclude,true);
   if(!check?.hash||check.hash!==insight.delivery?.hash||!['observation','question','hypothesis','method'].includes(insight.kind))continue;
  }else if(!currentCaseMemory(db,...owner,policy,insight.source,exclude))continue;
  if(insight.retells&&!canRetell(db,...owner,policy,insight.source,insight.retells,exclude))continue;
  if(insight.revises&&(!policy.grant?.memory||!currentCaseMemory(db,...owner,policy,insight.revises,exclude)))continue;
  const bases=insight.inference?.bases??[];
  if(insight.inference&&(!policy.grant?.memory||bases.some(k=>!currentCaseMemory(db,...owner,policy,k,exclude))))continue;
  // Pending and accepted are two receipt states of the same evidence.
  // A review changes the use right, not the identity of an unchanged extract.
  if(insight.delivery&&!insight.inference&&db.prepare(`SELECT 1 FROM memory_versions WHERE workspace_id=? AND actor_id=?
   AND json_extract(data,'$.insight.source')=? AND json_extract(data,'$.insight.kind')=?
   AND json_extract(data,'$.insight.delivery.hash')=? AND json_extract(data,'$.insight.delivery.quote')=?
   AND json_extract(data,'$.insight.delivery.condition')=? AND json_extract(data,'$.insight.target') IS ? LIMIT 1`)
   .get(...owner,insight.source,insight.kind,insight.delivery.hash,insight.delivery.quote,insight.delivery.condition,insight.target??null))continue;
  const stamp=marker(...owner,insight.source);
  // Re-selecting the same passage with a different condition must not undo
  // owner control. Keep a different question or independent evidence separate.
  const {field,start,length}=insight.excerpt;
  if(db.prepare(`SELECT 1 FROM memory_versions WHERE workspace_id=? AND actor_id=?
    AND json_extract(data,'$.insight.source')=? AND json_extract(data,'$.insight.kind')=?
    AND json_extract(data,'$.insight.target') IS ?
    AND json_extract(data,'$.insight.excerpt.field')=? AND json_extract(data,'$.insight.excerpt.start')=?
    AND json_extract(data,'$.insight.excerpt.length')=? AND
    (json_extract(data,'$.blocked')='stop' OR json_extract(data,'$.archived')=1 OR
     json_extract(data,'$.insight.qualification') IS NOT NULL)`).get(...owner,insight.source,insight.kind,
      insight.target??null,field,start,length))continue;
  if(db.prepare(`SELECT 1 FROM memory_versions v WHERE v.workspace_id=? AND v.actor_id=? AND
   (json_extract(data,'$.changeDigest')=? OR (json_extract(data,'$.blocked') IN ('noLearn','delete')
    AND EXISTS(SELECT 1 FROM json_each(data,'$.markers') WHERE value IN (?,?,?))))`).get(...owner,identity,stamp,bodyMarker(db,...owner,policy,insight.source,exclude)??null,checksum(...owner,'case',insight.source.split(':')[1])))continue;
  const operation=randomUUID();
  const links:Link[]=[];
  for(const k of bases){
   if(!k.startsWith('memory:insight:'))continue; // Raw versions are checked directly by currentCaseMemory.
   const [,,id,n]=k.split(':');
   links.push({id:id!,version:Number(n),relation:'evidence',part:'method'});
  }
  if(insight.target){
   if(!currentCaseMemory(db,...owner,policy,insight.target,exclude))continue;
   const [,,id,n]=insight.target.split(':');
   if(!id||!n)continue;
   links.push({id,version:Number(n),relation:'answer',part:insight.kind});
  }
  const origin=originOf(insight.source);
  // Bind only server-resolved relationships from the actual handoff version.
  if(origin&&insight.inference){
   const right=outcomeRight(db,...owner,policy,insight.source,exclude,!!insight.review);
   if(!right)continue;
   if(right.basisKeys.length)insight.handoff=right.basisKeys;
  }
  // Updates linked through an earlier delivery keep the agreement locator,
  // but the new observation remains local to the Case that reported it.
  if(!origin&&insight.inference?.origins){
   const related=new Set<string>();
   for(const source of insight.inference.origins){
    if(!originOf(source))continue;
    const right=outcomeRight(db,...owner,policy,source,exclude);
    if(right)for(const key of right.basisKeys)related.add(key);
   }
   if(related.size)insight.handoff=[...related];
  }
  const data:Data={...(insight.agreement?{personal:true as const}:origin?{taskId:origin.taskId,origin}:{caseId:insight.source.split(':')[1]!}),...(insight.comparison?{evidence:insight.comparison}:{}),kind:insight.target&&insight.kind!=='hypothesis'?'outcome':['alternative','choice'].includes(insight.kind)?'observation':insight.kind as Data['kind'],
    text:'原件片段',author:insight.agreement||insight.statement?'owner':'agent',links,
    insight,markers:[stamp],changeDigest:identity,...(insight.kind==='question'?{status:'waiting'}:{})};
  runOperationInTransaction(db,w,actor,operation,{learning:identity},()=>appendMemory(db,owner,operation,operation,1,data),fail);
 }
}
