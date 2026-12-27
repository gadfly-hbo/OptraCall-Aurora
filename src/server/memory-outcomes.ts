import type {HandoffSnapshot} from '../shared/collaboration-contracts.ts';
import {currentPayload} from './content-files.ts';
import {dirname} from 'node:path';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy} from '../shared/assistant.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import {materialSourceKey} from './assistant-source-key.ts';
import {outcomeFact} from './knowledge-impact.ts';
import {mayRecall,recalledRecord} from './case-memory.ts';
import {checksum,restrictedOutcome} from './memory-schema.ts';

export function originOf(key:string):Outcome|undefined{
 const [a,b,kind,taskId,record,n,...extra]=key.split(':');
 const returned=kind==='delivery'&&extra.length===2&&extra[0]==='supplement'&&/^[0-9a-f-]{36}$/.test(extra[1]!);
 if(a==='memory'&&b==='outcome'&&(kind==='delivery'||kind==='self')&&taskId&&record&&n&&/^[1-9]\d*$/.test(n)&&(!extra.length||returned))
  return {kind,taskId,record,version:Number(n)};
}

// Accepted text is resolved through the original delivery port, never through
// a cached report, attachment or prior model response.
export function outcomeRight(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[],checking=false,selection?:{materialId:string;receiptId:string|null;contentId:string;hash:string}){
 const o=originOf(key);
 if(!o||!mayRecall(p)||!p.grant?.memory)return;
 const {kind,record,taskId,version}=o;
 // An in-flight review can retain a bounded extract from this version.
 // It does not count as an accepted result and cannot be recalled until acceptance.
 // A return is evidence of the review, never an acceptance right.
 const reviewId=key.split(':')[7];
 if(reviewId&&(checking||selection))return;
 const fact=outcomeFact(db,w,actor,o,checking,!!selection,!!reviewId);
 if(!fact||restrictedOutcome(db,w,actor,o))return;
 const briefKey='brief:'+taskId+':'+fact.brief;
 if(p.limits[briefKey]||p.grant.excluded?.includes(briefKey)||exclude.includes(briefKey))return;
 const saved=db.prepare(`SELECT v.body,v.references_json FROM brief_documents b JOIN brief_versions v
  ON v.workspace_id=b.workspace_id AND v.document_id=b.id WHERE b.workspace_id=? AND b.task_id=?
  AND v.version=? AND v.actor_id=?`).get(w,taskId,fact.brief,actor);
 // The outbound snapshot can omit internal paragraphs and materials.
 // Never infer what was transmitted from an owner's local saved brief.
 const sent=kind==='delivery'?db.prepare(`SELECT d.handoff_id,h.snapshot_json FROM delivery_versions d
  LEFT JOIN handoffs h ON h.workspace_id=d.workspace_id AND h.task_id=d.task_id AND h.id=d.handoff_id AND h.brief_version=d.brief_version
  WHERE d.workspace_id=? AND d.task_id=? AND d.delivery_id=? AND d.version=?`).get(w,taskId,record,version):undefined;
 const snapshot:HandoffSnapshot|undefined=sent?.snapshot_json?JSON.parse(String(sent.snapshot_json)):undefined;
 if(sent?.handoff_id&&(!snapshot||snapshot.brief.version!==fact.brief))return;
 const review=kind==='delivery'&&!checking?db.prepare(`SELECT id,note,decision FROM delivery_reviews
  WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND actor_id=?
  ORDER BY task_revision DESC LIMIT 1`).get(w,taskId,record,version,actor):undefined;
 if(reviewId&&(!saved||review?.decision!=='supplement'||review.id!==reviewId))return;
 const inputs:{title:string;note:string}[]=[];
 const basisKeys:string[]=[];
 const selections:typeof fact.inputs=[];
 for(const ref of snapshot?snapshot.references.map(x=>x.reference):JSON.parse(String(saved?.references_json??'[]'))){
  if(ref.workspaceId!==w)return;
  if(ref.kind==='input'&&!ref.url){
   const k='input:'+ref.id;
   if(p.limits[k]||exclude.includes(k)||p.grant.excluded?.includes(k))return;
   inputs.push({title:ref.title,note:ref.note});
   continue;
  }
  if(ref.kind!=='decision')return;
  const k=['memory',ref.caseId,ref.recordId,ref.version].join(':');
  if(!recalledRecord(db,w,actor,p,k,exclude))return;
  basisKeys.push(k);
 }
 for(const m of snapshot?snapshot.materials??[]:fact.inputs){
  const r=m.reference;
  if('key' in m&&typeof m.key==='string'&&[materialSourceKey({reference:r,key:m.key}),'material:'+m.key].some(
   k=>p.limits[k]||p.grant?.excluded?.includes(k)||exclude.includes(k)))return;
  if(r.kind!=='case_record'||r.workspaceId!==w||m.origin?.kind==='package'||!['full','excerpt'].includes(m.range.kind))return;
  const k=['memory',r.caseId,r.recordId,r.version].join(':');
  if(!recalledRecord(db,w,actor,p,k,exclude,true))return;
  if(m.range.kind==='excerpt'){
   selections.push(m);
  }else basisKeys.push(k);
 }
 const task=db.prepare('SELECT name,case_id FROM tasks WHERE workspace_id=? AND id=? AND creator_id=?').get(w,taskId,actor);
 if(!task||[key,key.split(':supplement:')[0]!,'task:'+taskId,'case:'+task.case_id,'focus:'+task.case_id,fact.parent,fact.parent.replace('case:','focus:'),
  kind+':'+record+':'+version,kind+':'+taskId+':'+record+':'+version].some(x=>x&&(p.limits[x]||exclude.includes(x)||p.grant?.excluded?.includes(x))))return;
 // A decision can cite a file or a missing item later supplied under
 // the original task. Match the current receipt, never a similarly named file.
 const file=selection?db.prepare(`SELECT c.sha256 expected_sha256,c.size_bytes expected_size,c.id original_content_id
  FROM delivery_materials m LEFT JOIN delivery_material_receipts r ON r.id=(
   SELECT x.id FROM delivery_material_receipts x WHERE x.workspace_id=m.workspace_id AND x.task_id=m.task_id
   AND x.delivery_id=m.delivery_id AND x.version=m.version AND x.material_id=m.id ORDER BY x.task_revision DESC LIMIT 1)
  JOIN stored_contents c ON c.workspace_id=m.workspace_id AND c.id=coalesce(r.content_id,m.original_content_id)
  WHERE m.workspace_id=? AND m.task_id=? AND m.delivery_id=? AND m.version=? AND m.id=? AND r.id IS ?
  AND c.actor_id=? AND m.kind<>'link' AND c.sha256=coalesce(r.sha256,m.expected_sha256)
  AND c.size_bytes=coalesce(r.size_bytes,m.expected_size)`).get(w,taskId,record,version,selection.materialId,selection.receiptId,actor):
  kind==='delivery'?db.prepare("SELECT expected_sha256,expected_size,original_content_id FROM delivery_materials WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND kind='body'").get(w,taskId,record,version):null;
 const hash=file?.expected_sha256;
 if(selection&&(!hash||selection.hash!==hash||selection.contentId!==file?.original_content_id))return;
 if(kind==='delivery'){
  // The delete receipt is keyed to the verified bytes, even if a copy
  // arrives under a fresh task, before review or after a restore.
  if(hash&&db.prepare(`SELECT 1 FROM memory_versions v,json_each(v.data,'$.markers') m
   WHERE workspace_id=? AND actor_id=? AND json_extract(v.data,'$.blocked') IN ('delete','noLearn')
    AND m.value=? LIMIT 1`).get(w,actor,checksum(w,actor,'outcome-body',hash)))return;
  const location=db.location();
  if(!file||!hash||!location||!currentPayload(dirname(location),String(file.original_content_id),String(hash),Number(file.expected_size)))return;
 }
 return {basisKeys,inputs,selections,brief:fact.brief,requirements:snapshot?snapshot.brief.body:saved?String(saved.body):undefined,
  review:review?{id:String(review.id),note:String(review.note),decision:String(review.decision)}:undefined,contentId:file?.original_content_id,origin:o,name:String(task.name),text:fact.text,hash:hash?String(hash):undefined};
}

export function outcomeKeys(db:DatabaseSync,w:string,actor:string,p:Policy,q:string,exclude:readonly string[]){
 if(!mayRecall(p)||!p.grant?.memory||q.length<2)return [];
 const rows=db.prepare(`SELECT t.id, s.id record,s.task_revision version,'self' kind,s.recorded_at FROM tasks t JOIN task_self_completions s
 ON t.id=s.task_id AND t.workspace_id=s.workspace_id WHERE s.workspace_id=? AND s.actor_id=? AND s.action='complete'
 AND (instr(lower(t.name),?) OR instr(lower(s.note),?))
 UNION ALL SELECT t.id,d.delivery_id,d.version,'delivery',d.recorded_at FROM tasks t JOIN delivery_versions d
 ON t.id=d.task_id AND t.workspace_id=d.workspace_id WHERE d.workspace_id=? AND d.actor_id=? AND (instr(lower(t.name),?) OR instr(lower(d.title),?))
 ORDER BY recorded_at DESC,id,record,version`).iterate(w,actor,q,q,w,actor,q,q);
 const keys:string[]=[];
 for(const x of rows){
  const key=['memory','outcome',x.kind,x.id,x.record,x.version].join(':');
  if(outcomeRight(db,w,actor,p,key,exclude))keys.push(key);

 }
 return keys;
}
