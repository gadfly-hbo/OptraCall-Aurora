import {selection,matchesVersion} from './decision-material.ts';
import {readBusinessMaterials} from './business-material-relations.ts';
import {materialSourceKey} from './assistant-source-key.ts';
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
const records=`SELECT v.recorded_at,v.case_id,v.record_id,v.version,v.fact_at,v.content,v.detail,r.kind,c.name,c.expected_outcome,c.revision case_revision,c.creator_id
 FROM case_record_versions v JOIN case_records r ON r.id=v.record_id
 JOIN cases c ON c.id=v.case_id AND c.workspace_id=v.workspace_id
 WHERE v.workspace_id=? AND v.actor_id=? AND v.state='active'
 AND NOT EXISTS(SELECT 1 FROM case_record_versions n WHERE n.workspace_id=v.workspace_id AND n.case_id=v.case_id AND n.record_id=v.record_id AND n.version>v.version) `;
const cases=records+` AND NOT EXISTS(SELECT 1 FROM case_record_materials m WHERE m.workspace_id=v.workspace_id AND m.case_id=v.case_id AND m.record_id=v.record_id AND m.version=v.version)`;

export function mayRecall(p:Policy){
 return p.state==='active'&&p.discovery&&p.grant?.mode==='workspace'&&p.grant.business&&p.grant.future;
}
// A quotation needs attribution in the source itself. A shared clause, an
// Agent's label or a matching amount alone never establishes a dependency.
function citedOrigin(db:DatabaseSync,w:string,actor:string,key:string,allowParaphrase=false){
 const [kind,id,record,v,extra]=key.split(':');
 if(kind!=='memory'||!id||!record||!v||extra!==undefined)return;
 const row=db.prepare(`SELECT v.rowid seq,v.content,v.detail,v.fact_at,v.recorded_at,c.name
   FROM case_record_versions v JOIN cases c ON c.workspace_id=v.workspace_id AND c.id=v.case_id
   WHERE v.workspace_id=? AND v.actor_id=? AND v.case_id=? AND v.record_id=? AND v.version=? AND v.state='active'`)
   .get(w,actor,id,record,v);
 if(!row)return;
 const text=String(row.content);
 const attributionMarker=/(?<![非未不])(?:复述|转述|转录|照录|引自|摘自|下附[^。！？\n]*?原件|quoted from\b)/iu;
 const marker=attributionMarker.exec(text);
 if(!marker)return;
 const after=text.slice(marker.index+marker[0].length).trim();
 // Resolve against versions in force when the referring record was created.
 // Later copies and corrections cannot change the original's identity.
 const candidates=db.prepare(`SELECT v.case_id,v.record_id,v.version,v.content,v.detail,v.fact_at,
   (SELECT json_extract(e.changes_json,'$.name.after') FROM (
     SELECT workspace_id,subject_id,occurred_at,revision,changes_json FROM root_events WHERE kind='case'
     UNION ALL
     SELECT workspace_id,subject_id,occurred_at,revision,changes_json FROM cp_events WHERE kind='case'
    ) e WHERE e.workspace_id=v.workspace_id AND e.subject_id=v.case_id AND e.occurred_at<=?
    AND json_type(e.changes_json,'$.name.after')='text' ORDER BY e.revision DESC LIMIT 1) name
   FROM case_record_versions v
   WHERE v.workspace_id=? AND v.actor_id=? AND v.record_id<>? AND v.rowid<? AND v.state='active'
   AND length(v.content)>0 AND (instr(?,v.content)>0 OR (? AND v.detail=? AND v.fact_at=?))
   AND NOT EXISTS(SELECT 1 FROM case_record_versions later WHERE later.workspace_id=v.workspace_id
     AND later.record_id=v.record_id AND later.version>v.version AND later.rowid<?)`)
   .all(row.recorded_at!,w,actor,record,row.seq!,after,Number(allowParaphrase&&!!row.detail),row.detail!,row.fact_at!,row.seq!);
 const quoted=candidates.filter(m=>{
  const content=String(m.content),pos=after.indexOf(content);
  return pos>=0&&(!pos||/[：:。！？「“"\n]\s*$/u.test(after.slice(0,pos)))&&
    (pos+content.length===after.length||/^[。」”"\n]/u.test(after.slice(pos+content.length)));
 });
 // Never substitute a text match for a different named source. Resolve the
 // name as of the quotation, so later renames cannot revive a withdrawn copy.
 const subject=after.split(/[：:，,。\n]/u)[0]!.trim();
 let matches=quoted.filter(m=>{
  const attribution=after.slice(0,after.indexOf(String(m.content))).replace(/[：:。！？「“"\s]+$/u,'');
  return !attribution||!!m.name&&(attribution===m.name||attribution===m.name+'原件');
 });
 // A source can also precede the quotation marker. Require the unique
 // entire original, its recorded title and document label, not a shared
 // fragment. A competing name after the marker remains authoritative.
 if(!matches.length&&quoted.length===1&&/^[，,]/u.test(after)){
  const m=quoted[0]!,label=String(m.detail??'');
  const before=text.slice(0,marker.index).split(/[。！？；，,:：\n]/u).at(-1)!.replace(/的$/u,'').replace(/同一[份张项条]?/gu,'');
  const title=String(m.name??'');
  const start=before.lastIndexOf(title),labelStart=before.length-label.length;
  const introduction=after.slice(0,after.indexOf(String(m.content)));
  if(title&&label&&!/[不非未]/u.test(before)&&!attributionMarker.test(introduction)&&
     before.endsWith(label)&&start>=0&&start<=labelStart&&start+title.length>=labelStart&&
     String(row.detail).includes(label)&&m.fact_at===row.fact_at&&after.endsWith(String(m.content)))
   matches=[m];
 }
 if(!quoted.length&&allowParaphrase&&row.detail&&subject){
  // A matching title and reporting period alone cannot identify the speaker.
  const reference=subject.replace(/^本次/u,'');
  matches=candidates.filter(m=>m.detail===row.detail&&m.fact_at===row.fact_at&&!!m.name&&
    String(row.name).startsWith(String(m.name))&&(String(m.content).startsWith(subject)||
     !!reference&&String(m.name).endsWith(reference)));
 }
 if(matches.length!==1)return;
 const origin=matches[0]!;
 return 'memory:'+origin.case_id+':'+origin.record_id+':'+origin.version;
}
export function canRetell(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,origin:string,exclude:readonly string[]){
 return !!p.grant?.memory&&source!==origin&&currentCaseMemory(db,w,actor,p,source,exclude)&&
  currentCaseMemory(db,w,actor,p,origin,exclude)&&citedOrigin(db,w,actor,source,true)===origin;
}
export function origins(db:DatabaseSync,w:string,actor:string,key:string){
 const linked=db.prepare(`SELECT DISTINCT coalesce(json_extract(data,'$.insight.retells'),json_extract(data,'$.dependency.retells')) origin
   FROM memory_versions WHERE workspace_id=? AND actor_id=?
   AND coalesce(json_extract(data,'$.insight.source'),json_extract(data,'$.dependency.source'))=?
   AND origin IS NOT NULL`).all(w,actor,key).map(row=>String(row.origin));
 const quoted=citedOrigin(db,w,actor,key);
 if(quoted&&!linked.includes(quoted))linked.push(quoted);
 return linked;
}
export function dependenciesCurrent(db:DatabaseSync,w:string,actor:string,key:string,p?:Policy,exclude:readonly string[]=[]){
 const queue=[key],seen=new Set<string>();
 while(queue.length){
  const next=queue.pop()!;
  if(seen.has(next))continue;
  seen.add(next);
  const [,id,record,v]=next.split(':');
  if(!id||!record||!v)return false;
  if(next===key&&!db.prepare(`SELECT 1 FROM case_record_versions v WHERE workspace_id=? AND case_id=? AND record_id=? AND version=?
    AND NOT EXISTS(SELECT 1 FROM case_record_versions n WHERE n.workspace_id=v.workspace_id AND n.case_id=v.case_id
    AND n.record_id=v.record_id AND n.version>v.version)`).get(w,id,record,v))return false;
  if(next!==key&&((p&&!permitted(p,exclude,id,record+':'+v))||
    !db.prepare(cases+' AND v.case_id=? AND v.record_id=? AND v.version=?').get(w,actor,id,record,v)))return false;
  queue.push(...origins(db,w,actor,next));
 }
 return true;
}
export function currentEvidence(db:DatabaseSync,w:string,actor:string,id:string,record:string,version:number){
 const row=db.prepare(cases+' AND v.case_id=? AND v.record_id=? AND v.version=?').get(w,actor,id,record,version);
 return !!row&&!String(row.detail).includes('依据 · ')&&dependenciesCurrent(db,w,actor,'memory:'+id+':'+record+':'+version);
}
function excluded(p:Policy,exclude:readonly string[],source:string){
 return [...exclude,...(p.grant?.excluded??[]),...Object.keys(p.limits).filter(k=>p.limits[k])]
  .some(k=>k.split('@')[0]===source);
}
function permitted(p:Policy,exclude:readonly string[],id:string,ref:string){
 return mayRecall(p)&&!excluded(p,exclude,'memory:'+id+':'+ref)&&['case:'+id,'focus:'+id,'record:'+ref,'memory:'+id+':'+ref]
  .every(key=>!p.limits[key]&&!p.grant?.excluded?.includes(key)&&!exclude.includes(key));
}
// Skip only unambiguous inline wraps. Preserve indentation, paragraphs,
// structured data, numbers, list boundaries and all business metadata.
function prose(text:string){
 if(/[\r\t|#>*\x60~]|^\s|[ ]$/mu.test(text))return text;
 return text.replace(/([，。；！？、])\n(?=\p{Script=Han})/gu,'$1');
}
export function wrapPredecessor(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]=[]){
 const [,id,record,version]=key.split(':');
 if(!id||!record||!version||Number(version)<2||!permitted(p,exclude,id,record+':'+version)||
    !permitted(p,exclude,id,record+':'+(Number(version)-1)))return;
 const row=db.prepare(`SELECT a.rowid seq,a.content prior,b.content edited
  FROM case_record_versions b JOIN case_records r ON r.id=b.record_id AND r.kind='feedback'
  JOIN case_record_versions a ON a.workspace_id=b.workspace_id AND a.case_id=b.case_id AND a.record_id=b.record_id AND a.version=b.version-1
  WHERE b.workspace_id=? AND b.actor_id=? AND b.case_id=? AND b.record_id=? AND b.version=?
   AND b.change_kind='corrected' AND a.state='active' AND b.state='active'
   AND a.actor_id=b.actor_id AND a.person=b.person AND a.fact_at=b.fact_at AND a.detail=b.detail
   AND NOT EXISTS(SELECT 1 FROM case_record_materials m WHERE m.workspace_id=b.workspace_id AND m.case_id=b.case_id
    AND m.record_id=b.record_id AND m.version IN (a.version,b.version))`).get(w,actor,id,record,version);
 const prior=['memory',id,record,Number(version)-1].join(':');
 if(row&&prose(String(row.prior))===prose(String(row.edited))&&!origins(db,w,actor,prior).length&&!origins(db,w,actor,key).length)return Number(row.seq);
}

// Preserve original offsets only for already learned excerpts. This never
// makes the obsolete record itself current or bypasses later restrictions.
export function retainedExcerpt(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,exclude:readonly string[]){
 const [,id,record,v]=source.split(':');
 const latest=db.prepare('SELECT max(version) n FROM case_record_versions WHERE workspace_id=? AND case_id=? AND record_id=?').get(w,id!,record!);
 const n=Number(latest?.n);
 if(n<=Number(v)||!currentCaseMemory(db,w,actor,p,['memory',id,record,n].join(':'),exclude))return false;
 for(let i=n;i>Number(v);i--){
  if(!wrapPredecessor(db,w,actor,p,['memory',id,record,i].join(':'),exclude))return false;
 }
 return true;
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

// Exact decision lookup only. A reference does not authorize reading other
// versions, the rest of the report, or any unselected attachment.
function decisionSource(db:DatabaseSync,w:string,actor:string,p:Policy,id:string,record:string,version:string,exclude:readonly string[]){
 const row=db.prepare(records+' AND v.case_id=? AND v.record_id=? AND v.version=?').get(w,actor,id,record,version);
 if(!row)return;
 const selections=readBusinessMaterials(db,'case_record_materials',[w,id,record,Number(version)]);
 if(selections.length){
  if(row.kind!=='decision'||row.creator_id!==actor)return;
  const path=[...exclude,'memory:'+id+':'+record+':'+version];
  for(const m of selections){
   const r=m.reference;
   if(r.kind!=='delivery'||r.workspaceId!==w||m.origin?.kind==='package'||!['full','excerpt'].includes(m.range.kind)||
    [materialSourceKey(m),'material:'+m.key].some(k=>p.limits[k]||exclude.includes(k)||p.grant?.excluded?.includes(k)))return;
   const key=['memory','outcome','delivery',r.taskId,r.deliveryId,r.version].join(':');
   // Only this active decision can use these exact bytes and ranges.
   // Upload order cannot confer acceptance or supersede a different purpose.
   if(!m.sourceBodySha256)return;
   const right=outcomeRight(db,w,actor,p,key,path,false,{materialId:r.materialId,receiptId:r.receiptId,contentId:r.contentId,hash:m.sourceBodySha256});
   if(!right||right.contentId!==r.contentId||!right.hash||right.hash!==m.sourceBodySha256)return;
  }
 }
 return {row,selections};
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
  dependenciesCurrent(db,w,actor,key,p,exclude)&&
  !!decisionSource(db,w,actor,p,id,record,version,exclude);
}
// A time-bound read is never an eligible current source. Follow only an
// uninterrupted, presently authorized chain of plain local corrections.
export function recordAsOf(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,asOf:string,exclude:readonly string[]){
 if(!p.grant?.memory||!/^memory:[a-f0-9-]{36}:[a-f0-9-]{36}:[1-9]\d*$/u.test(key)||
    !currentCaseMemory(db,w,actor,p,key,exclude)||!Number.isFinite(Date.parse(asOf))||
    new Date(asOf).toISOString()!==asOf)return;
 const [,id,record,current]=key.split(':');
 const rows=db.prepare(`SELECT v.version,v.recorded_at,v.fact_at,v.content,v.detail,v.change_reason,v.change_kind,r.kind
  FROM case_record_versions v JOIN case_records r ON r.workspace_id=v.workspace_id AND r.id=v.record_id
  JOIN cases c ON c.workspace_id=v.workspace_id AND c.id=v.case_id
  WHERE v.workspace_id=? AND v.case_id=? AND v.record_id=? AND v.actor_id=? AND c.creator_id=?
  AND r.kind IN ('decision','feedback') AND v.state='active'
  AND NOT EXISTS (SELECT 1 FROM case_record_materials m WHERE m.workspace_id=v.workspace_id
   AND m.case_id=v.case_id AND m.record_id=v.record_id AND m.version=v.version)
  ORDER BY v.version DESC`).iterate(w,id!,record!,actor,actor);
 let expected=Number(current),later=Infinity;
 let snapshot;
 for(const row of rows){
  const known=String(row.recorded_at),time=Date.parse(known);
  if(row.version!==expected||!Number.isFinite(time)||time>=later||
     !permitted(p,exclude,id!,record+':'+expected)||String(row.detail).includes('依据 · ')||
     origins(db,w,actor,['memory',id,record,expected].join(':')).length)return;
  if(!snapshot&&time<=Date.parse(asOf))snapshot={version:expected,kind:row.kind,known,effective:row.fact_at,
   content:row.content,detail:row.detail,reason:row.change_reason};
  // A clock rollback can precede the selected revision. Check the chain
  // before releasing even a matching snapshot.
  if(expected===1)return snapshot;
  if(row.change_kind!=='corrected')return;
  expected--;later=time;
 }
}

// Resolve a locator from an earlier authorized tool call without persisting
// its query, an inferred synonym, or a second copy of the underlying text.
export function recalledRecord(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[],paged=false){
 if(!currentCaseMemory(db,w,actor,p,key,exclude))return;
 const [base,via]=key.split('@'),[,id,record,version]=base!.split(':');
 if(id==='personal'){
  const hit=personal(db,w,actor,p,base!.split(':').slice(2,-1).join(':'),exclude);
  return hit?{...hit,key}:undefined;
 }
 const evidence=decisionSource(db,w,actor,p,id!,record!,version!,exclude);
 const row=evidence?.row;
 if(!row||!paged&&String(row.content).length+String(row.detail).length>3000)return;
 return {key,...(paged?{known:String(row.recorded_at)}:{}),...(paged&&evidence.selections.length?{selections:evidence.selections}:{}),title:'历史个案 · '+row.name+' · v'+version+(via?' · 关联线索，待核适用性':''),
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
  SELECT 'memory:insight:'||v.id||':'||v.version locator,v.recorded at_time,
    CASE WHEN json_extract(v.data,'$.insight.kind') IN ('method','agreement','counter')
     OR json_type(v.data,'$.insight.qualification')='text' THEN 0 ELSE 1 END tier FROM memory_versions v
   WHERE v.workspace_id=? AND v.actor_id=? AND json_type(v.data,'$.insight')='object'
    AND json_extract(v.data,'$.blocked') IS NULL AND json_extract(v.data,'$.archived') IS NOT 1
    AND NOT EXISTS(SELECT 1 FROM memory_versions n WHERE n.workspace_id=v.workspace_id AND n.actor_id=v.actor_id AND n.id=v.id AND n.version>v.version)
  UNION ALL
  SELECT 'memory:'||v.case_id||':'||v.record_id||':'||v.version,v.recorded_at,2 FROM (`+
    cases+
  `) v WHERE v.kind IN ('decision','feedback')
 ) ORDER BY tier,at_time DESC,locator`).iterate(w,actor,w,actor);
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

export function relatedDecisions(db:DatabaseSync,w:string,actor:string,p:Policy,query:string,skip:string,exclude:readonly string[],currentTask?:string,workingSet=false){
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
 // Keep directly matched decisions available alongside ordinary search
 // hits. This only supplies candidates, never a current choice or a grant.
 const decisions:typeof results=[];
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
  if(!dependenciesCurrent(db,w,actor,key.split('@')[0]!,p,exclude))continue;
  const score=viaGoal?goalScore:direct+(hay.includes(query.toLowerCase())?terms.size+1:0);
  const hit={key,title:'历史个案 · '+row.name+' · v'+row.version+(viaGoal?' · 原案目标相关，待核适用性':''),
   link:'/cases/'+id+'?caseRecord='+row.record_id+'&version='+row.version,
   text:JSON.stringify({kind:row.kind,at:row.fact_at,observation:body,context:row.detail})};
  if(workingSet&&row.kind==='decision'&&direct){
   decisions.push({...hit,score});
   decisions.sort((a,b)=>b.score-a.score);
   if(decisions.length>3)decisions.pop();
  }
  ranked(hit,score);
  results.sort((a,b)=>b.score-a.score);
  if(results.length>3)results.pop();
 }
 for(const decision of decisions)if(!results.some(x=>x.key===decision.key))results.push(decision);
 return results;
}

// Distinguish an actual correction/withdrawal from a change of visibility.
// Only the first may produce a reminder. Never infer it from a failed read.
export function changedEvidence(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]){
 type Change={at:string;origin:string};
 if(!mayRecall(p))return [];
 const changes=new Map<string,Change>(),seen=new Set<string>();
 const pending=[key];
 // Walk only explicit versioned dependencies. A hidden or unverifiable
 // co-basis must not reveal a relationship through the visible endpoint.
 while(pending.length){
  let origin=pending.pop()!;
  if(seen.has(origin))continue;
  seen.add(origin);
  if(excluded(p,exclude,origin))return [];
  let change:string|undefined;
  if(origin.startsWith('memory:insight:')){
   if(!p.grant?.memory)return [];
   const [,,insight,n]=origin.split(':');
   const row=db.prepare(`SELECT json_extract(data,'$.insight.source') source,
     json_extract(data,'$.insight.inference.bases') bases FROM memory_versions
     WHERE workspace_id=? AND actor_id=? AND id=? AND version=?`).get(w,actor,insight!,n!);
   if(!row?.source)return [];
   const latest=db.prepare(`SELECT version,recorded,json_extract(data,'$.blocked') blocked,json_extract(data,'$.archived') archived
    FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=? ORDER BY version DESC LIMIT 1`).get(w,actor,insight!);
   if(!latest||latest.archived||latest.blocked&&latest.blocked!=='stop'||excluded(p,exclude,'memory:insight:'+insight+':'+latest.version))return [];
   if(Number(latest.version)>Number(n))change=String(latest.recorded);
   if(row.bases)pending.push(...JSON.parse(String(row.bases)));
   origin=String(row.source);
  }
  if(origin.startsWith('memory:outcome:')){
   if(!currentCaseMemory(db,w,actor,p,origin,exclude))return [];
   continue;
  }
  const [,id,record,v]=origin.split('@')[0]!.split(':');
  if(!id||!record||!v||id==='personal'||!permitted(p,exclude,id,record+':'+v))return [];
  const row=db.prepare(`SELECT version,actor_id,recorded_at FROM case_record_versions
    WHERE workspace_id=? AND case_id=? AND record_id=? ORDER BY version DESC LIMIT 1`).get(w,id,record);
  if(!row||row.actor_id!==actor||!permitted(p,exclude,id,record+':'+row.version))return [];
  if(Number(row.version)===Number(v)&&!currentCaseMemory(db,w,actor,p,origin,exclude))return [];
  // A superseded record cannot itself be current. Its explicit upstream
  // evidence still has to be visible before disclosing any downstream use.
  if(Number(row.version)>Number(v)&&origins(db,w,actor,origin.split('@')[0]!).some(
   source=>!currentCaseMemory(db,w,actor,p,source,exclude)))return [];
  const at=Number(row.version)>Number(v)?String(row.recorded_at):change;
  if(at&&at>(changes.get(origin)?.at??''))changes.set(origin,{at,origin});
 }
 return [...changes.values()].sort((a,b)=>b.at.localeCompare(a.at));
}

// An unambiguous local filename and its exact business owner are a lookup,
// not a new decision. Never disambiguate using recency or read permission.
export function namedDelivery(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]=[]){
 const [,id,record,version]=key.split(':');
 if(!id||!record||!version||key.includes('@')||!mayRecall(p)||!p.grant?.memory||exclude.includes(key)||
   !permitted(p,exclude,id,record+':'+version))return;
 const decision=db.prepare(cases+" AND r.kind='decision' AND v.case_id=? AND v.record_id=? AND v.version=?").get(w,actor,id,record,version);
 if(!decision||decision.creator_id!==actor)return;
 const text=String(decision.content)+'\n'+String(decision.detail);
 // Resolve the complete identifier before consulting inventory. Otherwise
 // an unavailable newer file can make an older one look unique.
 const target=selection(text);
 if(!target)return;
 const {filename,pages}=target;
 const matches=db.prepare(`SELECT t.name owner,d.title,m.task_id,m.delivery_id,m.version,m.id material_id,m.name,r.id receipt_id,
   coalesce(r.content_id,m.original_content_id) content_id,coalesce(r.sha256,m.expected_sha256) hash
   FROM delivery_versions d JOIN delivery_materials m USING(workspace_id,task_id,delivery_id,version)
   JOIN tasks t ON t.workspace_id=d.workspace_id AND t.id=d.task_id
   LEFT JOIN delivery_material_receipts r ON r.id=(SELECT x.id FROM delivery_material_receipts x
     WHERE x.workspace_id=m.workspace_id AND x.task_id=m.task_id AND x.delivery_id=m.delivery_id
     AND x.version=m.version AND x.material_id=m.id ORDER BY x.task_revision DESC LIMIT 1)
   WHERE d.workspace_id=? AND d.case_id=? AND d.actor_id=? AND t.case_id=d.case_id AND m.kind<>'link'
   AND (? IS NULL OR m.name=?) AND (instr(?,t.name)>0 OR instr(?,d.title)>0)`).all(w,id,actor,filename,filename,text,text).filter(row=>{
   if(filename)return target.owner===row.owner||target.owner===row.title||
    target.owner===row.owner+'任务的'+row.title||target.owner===row.owner+'任务';
   return (target.owner===row.owner||target.owner===row.title)&&matchesVersion(String(row.name),Number(row.version),target.label!);
  });
 const m=matches[0];
 if(matches.length!==1||!m?.content_id||!m.hash||!String(m.name).includes('.'))return;
 // A separate superseding record can make an inferred attachment unsafe
 // before a replacement file arrives. Suspend only the approximation; never
 // rewrite the original acceptance or choose an alternative by recency.
 const later=db.prepare(records+` AND r.kind='decision' AND v.case_id=?
   AND v.rowid>(SELECT rowid FROM case_record_versions WHERE workspace_id=? AND case_id=? AND record_id=? AND version=?)
   AND (instr(v.content,?)>0 OR instr(v.content,?)>0)`).all(w,actor,id,w,id,record,version,m.owner!,m.title!);
 if(later.some(row=>{
  const [scope,change]=String(row.content).split(/[，,；;。]/u).map(s=>s.trim());
  if(!scope||!change||!/^(?:取代|替代|代替)(?:此前|原|之前|先前|上次)(?:的)?(?:决定|选择|版本)/u.test(change))return false;
  const prefix=target.owner+target.use;
  return scope.startsWith(prefix)&&/^(?:已)?改用/u.test(scope.slice(prefix.length).trim());
 }))return;
 const reference={kind:'delivery' as const,workspaceId:w,taskId:String(m.task_id),deliveryId:String(m.delivery_id),
  version:Number(m.version),materialId:String(m.material_id),contentId:String(m.content_id),receiptId:m.receipt_id===null?null:String(m.receipt_id)};
 const origin=['memory','outcome','delivery',reference.taskId,reference.deliveryId,reference.version].join(':');
 if(!outcomeRight(db,w,actor,p,origin,[...exclude,key],false,{...reference,hash:String(m.hash)}))return;
 return {reference,name:String(m.name),hash:String(m.hash),...(pages?{pages}:{})};
}
