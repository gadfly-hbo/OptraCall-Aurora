import {outcomeRight} from './memory-outcomes.ts';
import {readInsights} from './case-insights.ts';
import {createHash} from 'node:crypto';
import {checksum,restrictedOutcome} from './memory-schema.ts';
import {outcomeFact} from './knowledge-impact.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy} from '../shared/assistant.ts';

// A recorded choice is evidence about that case, never a standing instruction.
// Project the original revision directly. No second copy, generation or implicit
// permission for its attachments. The same check is used at handoff.
const cases=`SELECT v.recorded_at,v.case_id,v.record_id,v.version,v.fact_at,v.content,v.detail,r.kind,c.name,c.expected_outcome,c.revision case_revision,c.creator_id
 FROM case_record_versions v JOIN case_records r ON r.id=v.record_id
 JOIN cases c ON c.id=v.case_id AND c.workspace_id=v.workspace_id
 WHERE v.workspace_id=? AND v.actor_id=? AND v.state='active'
 AND NOT EXISTS(SELECT 1 FROM case_record_versions n WHERE n.workspace_id=v.workspace_id AND n.case_id=v.case_id AND n.record_id=v.record_id AND n.version>v.version)
 AND NOT EXISTS(SELECT 1 FROM case_record_materials m WHERE m.workspace_id=v.workspace_id AND m.case_id=v.case_id AND m.record_id=v.record_id AND m.version=v.version)`;

export function mayRecall(p:Policy){
 return p.state==='active'&&p.discovery&&p.grant?.mode==='workspace'&&p.grant.business&&p.grant.future;
}
export function currentEvidence(db:DatabaseSync,w:string,actor:string,id:string,record:string,version:number){
 const row=db.prepare(cases+' AND v.case_id=? AND v.record_id=? AND v.version=?').get(w,actor,id,record,version);
 return !!row&&!String(row.detail).includes('依据 · ');
}
function excluded(p:Policy,exclude:readonly string[],source:string){
 return [...exclude,...(p.grant?.excluded??[]),...Object.keys(p.limits).filter(k=>p.limits[k])]
  .some(k=>k.split('@')[0]===source);
}
function permitted(p:Policy,exclude:readonly string[],id:string,ref:string){
 return mayRecall(p)&&!excluded(p,exclude,'memory:'+id+':'+ref)&&['case:'+id,'focus:'+id,'record:'+ref,'memory:'+id+':'+ref]
  .every(key=>!p.limits[key]&&!p.grant?.excluded?.includes(key)&&!exclude.includes(key));
}
function personal(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,exclude:readonly string[]){
 const [kind,taskId,record,v]=source.split(':');
 const text=p.experiences?.[source]?.text;
 if(!mayRecall(p)||!p.grant?.knowledge||(kind!=='self'&&kind!=='delivery')||!taskId||!record||
    !text?.trim()||text.length>3000)return;
 const fact=outcomeFact(db,w,actor,{kind,taskId,record,version:Number(v)});
 // A composite legacy note cannot safely express the rights of its attachments.
 if(!fact||fact.inputs.length||restrictedOutcome(db,w,actor,{kind,taskId,record,version:Number(v)}))return;
 const fingerprint=createHash('sha256').update(JSON.stringify([source,text])).digest('hex');
 const key='memory:personal:'+source+':'+fingerprint;
 if(excluded(p,exclude,key)||[key,kind+':'+record+':'+v,'task:'+taskId,fact.parent,fact.parent.replace('case:','focus:')]
   .some(x=>x&&(exclude.includes(x)||p.grant?.excluded?.includes(x)||p.limits[x])))return;
 return {key,text,title:'本人经验 · 成果 v'+v,link:'/tasks/'+taskId};
}
function associations(db:DatabaseSync,w:string,actor:string,p:Policy,exclude:readonly string[],id?:string){
 const rows=db.prepare(`SELECT v.id,t.id task,t.name,t.case_id,
   json_extract(v.data,'$.association') association FROM memory_versions v
   JOIN tasks t ON t.workspace_id=v.workspace_id AND t.id=json_extract(v.data,'$.taskId') AND t.creator_id=v.actor_id
   WHERE v.workspace_id=? AND v.actor_id=? AND json_type(v.data,'$.association')='object'
   AND json_type(v.data,'$.blocked') IS NULL AND NOT EXISTS(SELECT 1 FROM memory_versions n
   WHERE n.workspace_id=v.workspace_id AND n.actor_id=v.actor_id AND n.id=v.id AND n.version>v.version)`+
   (id?' AND v.id=?':'')).iterate(w,actor,...(id?[id]:[]));
 const result:{id:string;source:string;role:string;title:string;task:string}[]=[];
 for(const row of rows){
  const entry=JSON.parse(String(row.association));
  if(entry.titleDigest!==checksum(row.name)||['task:'+row.task,'case:'+row.case_id,'focus:'+row.case_id]
     .some(k=>exclude.includes(k)||p.grant?.excluded?.includes(k)||p.limits[k]))continue;
  result.push({id:String(row.id),task:String(row.task),source:entry.source,role:entry.role,title:String(row.name)});
 }
 return result;
}

export function currentCaseMemory(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]=[]){
 if(key.startsWith('memory:outcome:'))return !!outcomeRight(db,w,actor,p,key,exclude);
 if(key.startsWith('memory:insight:'))return readInsights(db,w,actor,p,'','',exclude,key).length===1;
 const [original,via,...extraPath]=key.split('@');
 if(via!==undefined){
  if(!via||extraPath.length||!original||!mayRecall(p)||
     exclude.includes(key)||p.limits[key]||p.grant?.excluded?.includes(key))return false;
  if(via.startsWith('goal-')){
   const row=db.prepare('SELECT revision FROM cases WHERE workspace_id=? AND id=? AND creator_id=?').get(w,original.split(':')[1]??'',actor);
   if(!row||via!=='goal-'+row.revision)return false;
  }else if(associations(db,w,actor,p,exclude,via)[0]?.source!==original)return false;
  key=original;
 }
 if(key.startsWith('memory:personal:'))return personal(db,w,actor,p,key.split(':').slice(2,-1).join(':'),exclude)?.key===key;
 const [prefix,id,record,version,...extra]=key.split(':');
 return prefix==='memory'&&!!id&&!!record&&!!version&&!extra.length&&permitted(p,exclude,id,record+':'+version)&&
  !!db.prepare(cases+' AND v.case_id=? AND v.record_id=? AND v.version=?').get(w,actor,id,record,version);
}
// Resolve a locator from an earlier authorized tool call without persisting
// its query, an inferred synonym, or a second copy of the underlying text.
export function recalledRecord(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]){
 if(!currentCaseMemory(db,w,actor,p,key,exclude))return;
 const [base,via]=key.split('@'),[,id,record,version]=base!.split(':');
 if(id==='personal'){
  const hit=personal(db,w,actor,p,base!.split(':').slice(2,-1).join(':'),exclude);
  return hit?{...hit,key}:undefined;
 }
 const row=db.prepare(cases+' AND v.case_id=? AND v.record_id=? AND v.version=?').get(w,actor,id!,record!,version!);
 if(!row||String(row.content).length+String(row.detail).length>3000)return;
 return {key,title:'历史个案 · '+row.name+' · v'+version+(via?' · 关联线索，待核适用性':''),
  link:'/cases/'+id+'?caseRecord='+record+'&version='+version,
  text:JSON.stringify({kind:row.kind,at:row.fact_at,observation:row.content,context:row.detail})};
}
// Optional browse, never an assertion that an unranked example is relevant.
// Walk only current references. Apply the same owner and source tests as
// exact retrieval before counting offsets, and materialize just one page.
export function exploreMemory(db:DatabaseSync,w:string,actor:string,p:Policy,exclude:readonly string[],start:number){
 const page:{key:string;title:string;text:string;link:string}[]=[];
 if(!mayRecall(p))return page;
 const candidates=db.prepare(`SELECT locator FROM (
  SELECT 'memory:insight:'||v.id||':'||v.version locator,v.recorded at_time FROM memory_versions v
   WHERE v.workspace_id=? AND v.actor_id=? AND json_type(v.data,'$.insight')='object'
    AND json_extract(v.data,'$.blocked') IS NULL AND json_extract(v.data,'$.archived') IS NOT 1
    AND NOT EXISTS(SELECT 1 FROM memory_versions n WHERE n.workspace_id=v.workspace_id AND n.actor_id=v.actor_id AND n.id=v.id AND n.version>v.version)
  UNION ALL
  SELECT 'memory:'||v.case_id||':'||v.record_id||':'||v.version,v.recorded_at FROM (`+
    cases+
  `) v WHERE v.kind IN ('decision','feedback')
 ) ORDER BY at_time DESC,locator`).iterate(w,actor,w,actor);
 for(const row of candidates){
  const key=String(row.locator);
  const hit=key.startsWith('memory:insight:')?readInsights(db,w,actor,p,'','',exclude,key)[0]:recalledRecord(db,w,actor,p,key,exclude);
  if(!hit)continue;
  if(start>0){start--;continue}
  page.push(hit);
  if(page.length===9)break;
 }
 return page;
}

export function relatedDecisions(db:DatabaseSync,w:string,actor:string,p:Policy,query:string,skip:string,exclude:readonly string[],currentTask?:string){
 const results:{key:string;title:string;link:string;text:string;score:number}[]=[];
 if(!mayRecall(p))return results;
 const terms=new Set([...query.toLowerCase().matchAll(/(?=(\p{Script=Han}{2}))|[a-z0-9]{3,}/gu)].map(m=>m[1]??m[0]));
 if(!terms.size)return results;
 const related=new Map<string,{id:string;score:number;role:string}>();
 for(const prior of associations(db,w,actor,p,exclude)){
  if(prior.task===currentTask)continue;
  const score=[...terms].filter(term=>prior.title.toLowerCase().includes(term)).length;
  if(score>(related.get(prior.source)?.score??0))related.set(prior.source,{...prior,score});
 }
 function ranked(row:{key:string;text:string;title:string;link:string},score:number){
  const via=related.get(row.key);
  if(!score&&via){
   const key=row.key+'@'+via.id;
   if(!exclude.includes(key)&&!p.limits[key]&&!p.grant?.excluded?.includes(key))
    results.push({...row,key,score:via.score,title:row.title+(via.role==='conflict'?' · 历史冲突，需重核':' · 相关任务曾参考')});
  }else if(score)results.push({...row,score});
 }
 for(const [source,x] of Object.entries(p.experiences??{})){
  const score=[...terms].filter(term=>x.text.toLowerCase().includes(term)).length;
  if(!score&&!related.size)continue;
  const saved=personal(db,w,actor,p,source,exclude);
  if(saved)ranked(saved,score);
 }
 results.sort((a,b)=>b.score-a.score);
 results.splice(3);
 for(const row of db.prepare(cases+' AND v.case_id<>? ORDER BY v.recorded_at DESC').iterate(w,actor,skip)){
  const id=String(row.case_id),ref=row.record_id+':'+row.version;
  if(!permitted(p,exclude,id,ref))continue;
  const body=String(row.content);
  if(body.length+String(row.detail).length>3000)continue;
  const hay=(row.name+' '+body+' '+row.detail).toLowerCase();
  const direct=[...terms].filter(x=>hay.includes(x)).length;
  const goal=row.creator_id===actor?String(row.expected_outcome).toLowerCase():'';
  const goalScore=goal?[...terms].filter(x=>goal.includes(x)).length:0;
  const viaGoal=!direct&&goalScore>0;
  const key='memory:'+id+':'+ref+(viaGoal?'@goal-'+row.case_revision:'');
  if(exclude.includes(key)||p.limits[key]||p.grant?.excluded?.includes(key))continue;
  if(!direct&&!viaGoal&&!related.has(key))continue;
  const score=viaGoal?goalScore:direct+(hay.includes(query.toLowerCase())?terms.size+1:0);
  ranked({key,title:'历史个案 · '+row.name+' · v'+row.version+(viaGoal?' · 原案目标相关，待核适用性':''),
   link:'/cases/'+id+'?caseRecord='+row.record_id+'&version='+row.version,
   text:JSON.stringify({kind:row.kind,at:row.fact_at,observation:body,context:row.detail})},score);
  results.sort((a,b)=>b.score-a.score);
  if(results.length>3)results.pop();
 }
 return results;
}

// Distinguish an actual correction/withdrawal from a change of visibility.
// Only the first may produce a reminder. Never infer it from a failed read.
export function changedEvidence(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]){
 if(!mayRecall(p)||excluded(p,exclude,key))return;
 let change:string|undefined;
 if(key.startsWith('memory:insight:')){
  const [,,insight,n]=key.split(':');
  const row=db.prepare(`SELECT json_extract(data,'$.insight.source') source FROM memory_versions
   WHERE workspace_id=? AND actor_id=? AND id=? AND version=?`).get(w,actor,insight!,n!);
  if(!row?.source)return;
  const latest=db.prepare(`SELECT version,recorded,json_extract(data,'$.blocked') blocked,json_extract(data,'$.archived') archived
   FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=? ORDER BY version DESC LIMIT 1`).get(w,actor,insight!);
  if(!latest||latest.archived||latest.blocked&&latest.blocked!=='stop'||excluded(p,exclude,'memory:insight:'+insight+':'+latest.version))return;
  if(Number(latest.version)>Number(n))change=String(latest.recorded);
  key=String(row.source);
 }
 const [,id,record,v]=key.split('@')[0]!.split(':');
 if(!id||!record||!v||id==='personal'||!permitted(p,exclude,id,record+':'+v))return;
 const row=db.prepare(`SELECT version,actor_id,recorded_at FROM case_record_versions
   WHERE workspace_id=? AND case_id=? AND record_id=? ORDER BY version DESC LIMIT 1`).get(w,id,record);
 if(!row||row.actor_id!==actor||!permitted(p,exclude,id,record+':'+row.version))return;
 return Number(row.version)>Number(v)?String(row.recorded_at):change;
}
