import type {DatabaseSync} from 'node:sqlite';
import type {MaterialSnapshot} from '../shared/material-contracts.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import type {KnowledgeImpact} from '../shared/knowledge-impact.ts';
import type {Limit} from '../shared/assistant.ts';
import {outboundBlocked} from './knowledge-outbound.ts';

export function outcomeFact(db:DatabaseSync,w:string,a:string,o:Outcome,pending=false,selection=false,returned=false){
 if(!o||typeof o.taskId!=='string'||typeof o.record!=='string'||!Number.isSafeInteger(o.version)||o.version<1)return;
 const row=o.kind==='self'?db.prepare(`SELECT s.note,s.case_id FROM task_self_completions s
  WHERE s.workspace_id=? AND s.actor_id=? AND s.task_id=? AND s.id=? AND s.task_revision=? AND s.action='complete'
  AND NOT EXISTS(SELECT 1 FROM task_self_completions c WHERE c.corrects_id=s.id)`).get(w,a,o.taskId,o.record,o.version):
  o.kind==='delivery'?db.prepare(`SELECT d.case_id,d.brief_version FROM delivery_versions d
  WHERE d.workspace_id=? AND d.actor_id=? AND d.task_id=? AND d.delivery_id=? AND d.version=?
  AND (? OR NOT EXISTS(SELECT 1 FROM delivery_versions n WHERE n.workspace_id=d.workspace_id AND n.task_id=d.task_id AND n.replaces_id=d.delivery_id AND n.replaces_version=d.version))
  AND COALESCE((SELECT decision FROM delivery_reviews r WHERE r.workspace_id=d.workspace_id AND r.task_id=d.task_id AND r.delivery_id=d.delivery_id AND r.version=d.version ORDER BY task_revision DESC LIMIT 1),'pending') IN (?,?)`).get(w,a,o.taskId,o.record,o.version,Number(selection||returned),returned?'supplement':pending?'pending':'accepted',returned?'supplement':selection||pending?'pending':'accepted'):undefined;
 if(!row)return;
 const brief=Number(row.brief_version??db.prepare(`SELECT json_extract(changes_json,'$.brief.after.version') n FROM brief_events
  WHERE workspace_id=? AND task_id=? AND revision<=? ORDER BY revision DESC LIMIT 1`).get(w,o.taskId,o.version)?.n??1);
 const inputs=db.prepare(`SELECT m.reference_json FROM brief_version_materials m JOIN brief_documents b
 ON m.workspace_id=b.workspace_id AND m.document_id=b.id WHERE b.workspace_id=? AND b.task_id=? AND m.version=?`).all(w,o.taskId,brief)
  .map(x=>JSON.parse(String(x.reference_json)) as MaterialSnapshot);
 return {text:String(row.note??''),parent:row.case_id?'case:'+row.case_id:'',brief,inputs};
}

export function confirmedMethod(db:DatabaseSync,w:string,a:string,o:Outcome){
 if(!outcomeFact(db,w,a,o))return null;
 const row=db.prepare(`SELECT k.id,k.current_version FROM knowledge_assets k JOIN knowledge_versions v
 ON v.workspace_id=k.workspace_id AND v.knowledge_id=k.id AND v.version=k.current_version,
 json_each(v.metadata_json,'$.outcomes') x
 WHERE k.workspace_id=? AND json_extract(x.value,'$.taskId')=? AND json_extract(x.value,'$.record')=? AND
 json_extract(x.value,'$.version')=? AND json_extract(x.value,'$.kind')=? ORDER BY k.updated_at DESC LIMIT 1`).get(w,o.taskId,o.record,o.version,o.kind);
 return row?{id:String(row.id),version:Number(row.current_version)}:null;
}
export function availableOutcomes(db:DatabaseSync,w:string,a:string){
 const rows=db.prepare(`SELECT 'self' kind,s.id record,s.task_revision version,s.task_id,t.name,s.recorded_at FROM task_self_completions s
 JOIN tasks t ON t.workspace_id=s.workspace_id AND t.id=s.task_id WHERE s.workspace_id=? AND s.actor_id=? AND s.action='complete'
 UNION ALL SELECT 'delivery',d.delivery_id,d.version,d.task_id,t.name,d.recorded_at FROM delivery_versions d
 JOIN tasks t ON t.workspace_id=d.workspace_id AND t.id=d.task_id WHERE d.workspace_id=? AND d.actor_id=?
 AND EXISTS(SELECT 1 FROM delivery_materials m WHERE m.delivery_id=d.delivery_id AND m.version=d.version AND m.kind='body')
 ORDER BY recorded_at DESC`).all(w,a,w,a);
 return rows.flatMap(row=>{
  const origin:Outcome={kind:row.kind==='self'?'self':'delivery',taskId:String(row.task_id),record:String(row.record),version:Number(row.version)};
  return outcomeFact(db,w,a,origin)?[{origin,name:String(row.name),at:String(row.recorded_at)}]:[];
 });
}

// Re-evaluate the actual source version, including sources reached through another method.
export function restrictedMethod(db:DatabaseSync,w:string,a:string,id:string,version:number,limits:Record<string,Limit>,seen=new Set<string>(),inheritedOnly=false):boolean{
 const key=id+':'+version;
 if(seen.has(key))return false;
 if(seen.size>=256)return true;
 seen.add(key);
 const blocked=(k:string)=>!!limits[k]?.outbound||limits[k]?.mode==='local';
 const state=db.prepare('SELECT retired FROM knowledge_management_events WHERE workspace_id=? AND knowledge_id=? ORDER BY asset_revision DESC LIMIT 1').get(w,id);
 // RF07 keeps a direct, previously selected version available for explicit
 // manual review with a warning. A retired upstream cannot authorize a derivative.
 if(state?.retired&&seen.size>1||blocked('knowledge:'+id)||!inheritedOnly&&outboundBlocked(db,w,id))return true;
 const row=db.prepare('SELECT metadata_json FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? AND version=?').get(w,id,version);
 if(!row)return true;
 // A corrected decision must not silently re-authorize a previously published rule.
 const changed=db.prepare(`SELECT 1 FROM root_operations o JOIN delivery_reviews v
   ON v.workspace_id=o.workspace_id AND v.id=json_extract(o.result_json,'$.reviewId')
   WHERE o.workspace_id=? AND o.actor_id=? AND json_extract(o.result_json,'$.contract')='aurora.link-method/1'
    AND json_extract(o.result_json,'$.id')=? AND json_extract(o.result_json,'$.version')<=?
    AND EXISTS(SELECT 1 FROM delivery_reviews n WHERE n.workspace_id=v.workspace_id AND n.corrects_id=v.id)`).get(w,a,id,version);
 if(changed)return true;
 const origins:Outcome[]=JSON.parse(String(row.metadata_json)).outcomes??[];
 for(const o of origins){
  const fact=outcomeFact(db,w,a,o);
  if(!fact||blocked('task:'+o.taskId)||blocked(fact.parent))return true;
  for(const {reference:r} of fact.inputs){
   if(r.kind==='knowledge'&&restrictedMethod(db,w,a,r.id,r.version,limits,seen))return true;
   if('caseId' in r&&blocked('case:'+r.caseId)||'taskId' in r&&blocked('task:'+r.taskId))return true;
  }
 }
 const inputs=db.prepare(`SELECT snapshot_json entry FROM knowledge_version_sources WHERE workspace_id=? AND knowledge_id=? AND version=?
 UNION ALL SELECT reference_json FROM knowledge_version_business_materials WHERE workspace_id=? AND knowledge_id=? AND version=?`).all(w,id,version,w,id,version);
 for(const x of inputs){
  const r=JSON.parse(String(x.entry)).reference;
  if(r.kind==='knowledge'&&restrictedMethod(db,w,a,r.id,r.version,limits,seen))return true;
  if(r.caseId&&blocked('case:'+r.caseId))return true;
  if(r.taskId){
   const task=db.prepare('SELECT case_id FROM tasks WHERE workspace_id=? AND id=?').get(w,r.taskId);
   if(!task||blocked('task:'+r.taskId)||blocked('case:'+task.case_id))return true;
  }
 }
 return false;
}

export function methodImpact(db:DatabaseSync,w:string,a:string,ids:string[],limits:Record<string,Limit>):KnowledgeImpact[]{
 const result=new Map<string,KnowledgeImpact>();
 for(const id of new Set(ids)){
  const row=db.prepare(`SELECT v.version,json_extract(v.metadata_json,'$.scope') scope FROM knowledge_assets k JOIN knowledge_versions v
  ON v.workspace_id=k.workspace_id AND v.knowledge_id=k.id AND v.version=k.current_version WHERE k.workspace_id=? AND k.id=?`).get(w,id);
  if(!row)continue;
  const current=Number(row.version);
  const restricted=restrictedMethod(db,w,a,id,current,limits);
  const alerts:KnowledgeImpact['alerts']=[];
  const latest=db.prepare('SELECT retired FROM knowledge_management_events WHERE workspace_id=? AND knowledge_id=? ORDER BY asset_revision DESC LIMIT 1').get(w,id);
  if(latest?.retired)alerts.push({kind:'停用',version:current});
  if(restricted)alerts.push({kind:outboundBlocked(db,w,id)?'禁止外发':'来源受限',version:current});
  for(const e of db.prepare("SELECT version FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? AND reason LIKE '【重大纠错】%' ORDER BY version DESC").all(w,id))
   alerts.push({kind:'重大纠错',version:Number(e.version)});
  result.set(id,{id,current,scope:String(row.scope),restricted,alerts,references:[],handoffs:[],usage:[]});
 }
 const rows=db.prepare(`SELECT b.task_id,coalesce(c.name||' · ','')||t.name||' · '||t.code name,t.status,b.current_version,m.version,json_extract(m.reference_json,'$.reference.id') id,
 json_extract(m.reference_json,'$.reference.version') v,json_extract(m.reference_json,'$.range.kind') coverage
 FROM brief_version_materials m JOIN brief_documents b ON b.id=m.document_id AND b.workspace_id=m.workspace_id
 JOIN tasks t ON t.workspace_id=b.workspace_id AND t.id=b.task_id
 LEFT JOIN cases c ON c.workspace_id=t.workspace_id AND c.id=t.case_id
 WHERE m.workspace_id=? AND json_extract(m.reference_json,'$.reference.kind')='knowledge'
 AND json_extract(m.reference_json,'$.reference.id') IN (SELECT value FROM json_each(?)) ORDER BY m.version DESC`).all(w,JSON.stringify(ids));
 for(const r of rows){
  const item=result.get(String(r.id));if(!item)continue;
  const task=String(r.task_id),version=Number(r.v),brief=Number(r.version),name=String(r.name);
  const current=r.current_version===r.version&&!['done','terminated'].includes(String(r.status));
  const old=item.references.find(x=>x.task===task&&x.version===version&&x.current===current);
  if(!old)item.references.push({task,name,version,brief,current,range:String(r.coverage)});
  else if(!old.range.split('、').includes(String(r.coverage)))old.range+='、'+r.coverage;
  for(const h of db.prepare(`SELECT h.sequence,EXISTS(SELECT 1 FROM collaboration_facts f WHERE f.handoff_id=h.id AND f.kind IN ('sent','resend')) sent,
   EXISTS(SELECT 1 FROM json_each(h.snapshot_json,'$.materials') m WHERE json_extract(m.value,'$.reference.id')=? AND json_extract(m.value,'$.reference.version')=?) provided
   FROM handoffs h WHERE h.workspace_id=? AND h.task_id=? AND h.brief_version=?`).all(item.id,version,w,task,brief)){
   if(!item.handoffs.some(x=>x.task===task&&x.sequence===h.sequence&&x.version===version))
    item.handoffs.push({task,name,version,sequence:Number(h.sequence),sent:!!h.sent,provided:!!h.provided});
  }
 }
 // Only the requesting actor's saved working copies, never a handoff or an official citation.
 for(const r of db.prepare(`SELECT t.id, t.name||' · '||t.code name,
 json_extract(m.reference_json,'$.reference.id') asset,json_extract(m.reference_json,'$.reference.version') v,
 json_extract(m.reference_json,'$.range.kind') coverage
 FROM brief_draft_materials m JOIN tasks t ON t.workspace_id=m.workspace_id AND t.id=m.task_id
 JOIN brief_drafts d ON d.workspace_id=m.workspace_id AND d.task_id=m.task_id AND d.actor_id=m.actor_id
 LEFT JOIN brief_documents b ON b.workspace_id=m.workspace_id AND b.task_id=m.task_id
 LEFT JOIN brief_versions v ON v.workspace_id=b.workspace_id AND v.document_id=b.id AND v.version=b.current_version
 WHERE m.workspace_id=? AND m.actor_id=? AND json_extract(m.reference_json,'$.reference.kind')='knowledge'
 AND (v.version IS NULL OR d.body!=v.body OR d.references_json!=v.references_json OR d.provided_by!=v.provided_by
  OR (SELECT group_concat(md.reference_json ORDER BY md.ordinal) FROM brief_draft_materials md
     WHERE md.workspace_id=m.workspace_id AND md.task_id=m.task_id AND md.actor_id=m.actor_id)
    IS NOT (SELECT group_concat(mv.reference_json ORDER BY mv.ordinal) FROM brief_version_materials mv
     WHERE mv.workspace_id=b.workspace_id AND mv.document_id=b.id AND mv.version=b.current_version))
 AND json_extract(m.reference_json,'$.reference.id') IN (SELECT value FROM json_each(?))`).all(w,a,JSON.stringify(ids))){
  const item=result.get(String(r.asset));if(!item)continue;
  const drafts=item.drafts??=[],task=String(r.id),version=Number(r.v);
  if(!drafts.some(d=>d.task===task&&d.version===version))drafts.push({task,name:String(r.name),version,range:String(r.coverage)});
 }
 const usage=db.prepare(`SELECT json_extract(a.payload,'$.operation') op,json_extract(a.payload,'$.state') state,
 max(json_extract(a.payload,'$.at')) at_time,json_extract(a.payload,'$.object') target,json_extract(a.payload,'$.purpose') purpose,k.value ref FROM assistant_usage a,json_each(a.payload,'$.sources') k
 WHERE workspace_id=? AND actor_id=? AND json_extract(a.payload,'$.state') IN ('本机检索','确认接收') AND k.value LIKE 'knowledge:%:%'
 AND substr(k.value,11,36) IN (SELECT value FROM json_each(?)) GROUP BY op,state,ref ORDER BY at_time DESC`).all(w,a,JSON.stringify(ids));
 for(const r of usage){
  const [,id,v]=String(r.ref).split(':');
  const item=result.get(id!);
  if(!item)continue;
  const [type,object]=String(r.target).split(':');
  const task=type==='task'&&object?db.prepare(`SELECT coalesce(c.name||' · ','')||t.name||' · '||t.code label FROM tasks t
   LEFT JOIN cases c ON c.workspace_id=t.workspace_id AND c.id=t.case_id WHERE t.workspace_id=? AND t.id=?`).get(w,object):undefined;
  const parent=type==='case'&&object?db.prepare('SELECT name||\' · \'||code label FROM cases WHERE workspace_id=? AND id=?').get(w,object):undefined;
  item.usage.push({work:String(task?.label??parent?.label??(type==='knowledge'?'知识详情':'知识目录')),at:String(r.at_time),version:Number(v),purpose:String(r.purpose),kind:r.state==='本机检索'?'本机检索':'辅助使用'});
 }
 return [...result.values()];
}
