import {materialSourceKey} from './assistant-source-key.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy} from '../shared/assistant.ts';
import {checksum} from './memory-schema.ts';
import {currentCaseMemory,changedEvidence,mayRecall} from './case-memory.ts';

// Start at the owner's actual adoption receipt. Only a save of that exact
// draft can carry the link into an immutable version. No title or time joins.
const adopted=`SELECT t.id,t.case_id,json_extract(a.payload,'$.at') adoptedAt,json_extract(r.result_json,'$.draft.id') draftId,
 json_extract(r.result_json,'$.draft.revision') draft,json_extract(r.result_json,'$.draft.body') body,
 substr(json_extract(r.result_json,'$.draft.body'),1+coalesce(json_extract(a.payload,'$.priorCharacters'),0)) affected,
 json_extract(a.payload,'$.retained') retained,json_extract(a.payload,'$.adoption') adoption,json_extract(a.payload,'$.background') background
 FROM assistant_usage a JOIN root_operations r ON r.workspace_id=a.workspace_id
 AND r.actor_id=a.actor_id AND r.id=json_extract(a.payload,'$.operation')
 JOIN tasks t ON t.workspace_id=a.workspace_id AND t.id=json_extract(r.result_json,'$.taskId')
 WHERE a.workspace_id=? AND a.actor_id=? AND json_extract(a.payload,'$.state')='本人稿采用'
 AND json_extract(a.payload,'$.object')='task:'||t.id
 AND json_extract(r.result_json,'$.contract')='aurora.brief-draft-mutation/1'
 AND json_extract(r.result_json,'$.changed')=1 AND json_array_length(a.payload,'$.background')>0`;

// Only an unambiguous replacement releases a previous background. A
// changed reason, extra paragraph or partial edit is not such evidence.
// Do not infer that old drafts without a usable receipt are independent.
export function independentText(before:unknown,after:string){
 if(typeof before!=='string')return false;
 // Compare normalized fragments, not whitespace-delimited tokens. A unit
 // suffix, separators or formatting do not turn a copied amount into new text.
 const normalize=(body:string)=>body.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const prior=normalize(before),next=normalize(after);
 if(!prior||!next||prior.includes(next)||next.includes(prior))return false;
 const quantities=(value:string)=>[...value.normalize('NFKC').replace(/[,，]/gu,'').matchAll(/\d+(?:\.\d+)?[ ]*[万亿千]?/gu)].map(m=>{
  const number=parseFloat(m[0]);
  return Math.round(number*(m[0].endsWith('万')?1e4:m[0].endsWith('亿')?1e8:m[0].endsWith('千')?1e3:1)*100);
 });
 const numbers=new Set(quantities(before));
 if(quantities(after).some(n=>numbers.has(n)))return false;
 const fragments=(body:string)=>body.match(/\p{N}+|(?:(?!\p{Script=Han})\p{L})+/gu)??[];
 const retained=new Set<string>(fragments(prior));
 for(const m of prior.matchAll(/(?=(\p{Script=Han}{2}))/gu))retained.add(m[1]!);
 if(fragments(next).some(x=>retained.has(x)))return false;
 for(const m of next.matchAll(/(?=(\p{Script=Han}{2}))/gu))if(retained.has(m[1]!))return false;
 return true;
}

export function draftAllowed(db:DatabaseSync,w:string,actor:string,p:Policy,task:string,draft:string,revision:number,body:string){
 const rows=db.prepare(adopted+` AND t.id=? AND draftId=? AND draft<=?`).iterate(w,actor,task,draft,revision);
 for(const row of rows){
  if(Number(row.draft)<revision&&independentText(row.affected,body))continue;
  const sources:string[]=JSON.parse(String(row.background));
  if(sources.some(k=>!currentCaseMemory(db,w,actor,p,k)))return false;
 }
 return true;
}

export function consequences(db:DatabaseSync,w:string,actor:string,id:string,version:number|null){
 const handoffs=version===null?[]:db.prepare(`SELECT id FROM handoffs WHERE workspace_id=? AND actor_id=?
  AND task_id=? AND brief_version=? ORDER BY sequence`).all(w,actor,id,version).map(h=>({
   id:String(h.id),facts:db.prepare(`SELECT kind FROM collaboration_facts WHERE workspace_id=? AND task_id=?
    AND handoff_id=? ORDER BY revision`).all(w,id,h.id!).map(f=>String(f.kind))
  }));
 const deliveries=version===null?[]:db.prepare(`SELECT d.delivery_id,d.version,d.handoff_id FROM delivery_versions d
  WHERE d.workspace_id=? AND d.task_id=? AND d.brief_version=? AND d.actor_id=? ORDER BY d.rowid`).all(w,id,version,actor)
  .filter(d=>!d.handoff_id||handoffs.some(h=>h.id===d.handoff_id)).map(d=>({
   id:String(d.delivery_id),version:Number(d.version),handoff:d.handoff_id?String(d.handoff_id):null,
   reviews:db.prepare(`SELECT decision,corrects_id FROM delivery_reviews WHERE workspace_id=? AND task_id=?
    AND delivery_id=? AND version=? AND actor_id=? ORDER BY task_revision`).all(w,id,d.delivery_id!,d.version!,actor)
    .map(r=>({decision:String(r.decision),correction:!!r.corrects_id}))
  }));
 return {handoffs,deliveries,businessEffect:'unknown' as const};
}

export function memoryImpact(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,exclude:readonly string[]){
 if(!currentCaseMemory(db,w,actor,p,source,exclude))return [];
 const rows=db.prepare(adopted+` AND EXISTS(SELECT 1 FROM json_each(a.payload,'$.background') WHERE value=?)`).all(w,actor,source);
 const saved=publication(db);
 return rows.flatMap(r=>{
  if(['task:'+r.id,'case:'+r.case_id,'focus:'+r.case_id].some(k=>p.limits[k]||exclude.includes(k)||p.grant?.excluded?.includes(k)))return [];
  const id=String(r.id),draft=Number(r.draft);
  // A successful publication replaces the editing draft with its next mirror.
  const receipt=saved.get(w,actor,id,r.draftId!,draft+1,r.body!,draft+1,r.body!);
  const version=receipt?Number(receipt.version):null;
  const retained:{start:number;end:number}[]=r.retained&&JSON.parse(String(r.background)).length===1?JSON.parse(String(r.retained)):[];
  return [{id,draft,version,...(typeof r.adoptedAt==='string'?{adoptedAt:r.adoptedAt}:{}),...(retained.length?{retained}:{}),adoption:String(r.adoption),...consequences(db,w,actor,id,version)}];
 });
}

function publication(db:DatabaseSync){
 return db.prepare(`SELECT json_extract(r.result_json,'$.current.version') version FROM brief_events b
  JOIN root_operations r ON b.operation_id=r.id AND r.workspace_id=b.workspace_id AND r.actor_id=b.actor_id
  WHERE b.workspace_id=? AND b.actor_id=? AND b.task_id=? AND json_extract(r.result_json,'$.draft.id')=?
  AND json_extract(r.result_json,'$.draft.revision')>=? AND json_extract(r.result_json,'$.changed')=1
  AND json_extract(r.result_json,'$.contract')='aurora.brief-mutation/1'
  AND json_extract(r.result_json,'$.draft.body')=?
  AND NOT EXISTS(SELECT 1 FROM root_operations later WHERE later.workspace_id=b.workspace_id
   AND later.actor_id=b.actor_id AND json_extract(later.result_json,'$.taskId')=b.task_id
   AND json_extract(later.result_json,'$.draft.id')=json_extract(r.result_json,'$.draft.id')
   AND json_extract(later.result_json,'$.changed')=1
   AND json_extract(later.result_json,'$.draft.revision') BETWEEN ? AND json_extract(r.result_json,'$.draft.revision')-1
   AND (json_extract(later.result_json,'$.draft.body') IS NOT ? OR
    json_extract(later.result_json,'$.contract')='aurora.brief-mutation/1'))
  ORDER BY json_extract(r.result_json,'$.draft.revision') LIMIT 1`);
}

// This projection is for the owner only. It deliberately returns no old
// wording, source identifiers, recipients or out-of-scope counts.
type Occurrence={id:string;origin:string;state:'needsEvidence'|'replacementDraft'|'replaced';history:boolean;
 current:number;version:number|null;draft?:number;retained?:{start:number;end:number}[];referenceOnly?:true};

// A private projection over receipts, before notification grouping. Only
// changes from this Case are in scope. No withdrawn text or internal keys.
export function caseChanges(db:DatabaseSync,w:string,actor:string,p:Policy,caseId:string,exclude:readonly string[]){
 if(!mayRecall(p)||p.grant?.excerpt)return [];
 if(!db.prepare(`SELECT 1 FROM case_record_versions WHERE workspace_id=? AND actor_id=? AND case_id=?
  AND (state<>'active' OR version>1) LIMIT 1`).get(w,actor,caseId))return [];
 const record=db.prepare(`SELECT r.code FROM case_records r JOIN case_record_versions v
  ON v.workspace_id=r.workspace_id AND v.case_id=r.case_id AND v.record_id=r.id
  WHERE r.workspace_id=? AND r.case_id=? AND r.id=? AND v.version=? AND v.actor_id=?`);
 const task=db.prepare('SELECT code,name FROM tasks WHERE workspace_id=? AND creator_id=? AND id=?');
 const rows:string[]=[];
 const blocked=new Set([...exclude,...p.grant?.excluded??[],...Object.keys(p.limits)]);
 memoryChanges(db,w,actor,p,exclude,undefined,false,x=>{
  const [,origin,id,v]=x.origin.split('@')[0]!.split(':');
  if(origin!==caseId||!id||!v||blocked.has('brief:'+x.id+':'+x.current)||
    x.version!==null&&blocked.has('brief:'+x.id+':'+x.version))return;
  const r=record.get(w,caseId,id,v,actor),t=task.get(w,actor,x.id);
  if(!r||!t)return;
  const state=x.referenceOnly?'仅引用，使用待核':x.state==='replaced'?'已保存替代版，新依据另核':
   x.state==='replacementDraft'?'仅有替代稿，未正式替换':'仍缺有效依据';
  const part=x.retained?.length?'，原稿位置 '+x.retained.map(s=>s.start+'–'+s.end).join('、'):'';
  const target=x.referenceOnly?'引用':('采用稿 r'+x.draft+part);
  rows.push(r.code+' v'+v+' → '+t.name+' '+t.code+' · '+target+
   (x.version===null?'（未证实保存）':' v'+x.version)+'，现 v'+x.current+'，'+state+(x.history?'，曾交接，历史保留':''));
 },caseId);
 return rows;
}

export function memoryChanges(db:DatabaseSync,w:string,actor:string,p:Policy,exclude:readonly string[],task?:string,bySource=false,detail?:(row:Occurrence)=>void,originCase?:string){
 type Change={origin?:string;referenceOnly?:true;id:string;state:'needsEvidence'|'replacementDraft'|'replaced';history:boolean;stamp:string;at:string};
 const result=new Map<string,Change>();
 if(!mayRecall(p))return [];
 const blocked=(key:string)=>exclude.includes(key)||p.limits[key]||p.grant?.excluded?.includes(key);
 const saved=publication(db);
 const current=db.prepare(`SELECT d.current_version,v.body,b.body draft,b.id draftId,b.revision,v.actor_id
   FROM brief_documents d JOIN brief_versions v ON v.document_id=d.id AND v.workspace_id=d.workspace_id AND v.version=d.current_version
   LEFT JOIN brief_drafts b ON b.workspace_id=d.workspace_id AND b.task_id=d.task_id AND b.actor_id=?
   WHERE d.workspace_id=? AND d.task_id=?`);
 const rows=db.prepare(adopted+(task?' AND t.id=?':'')+' AND t.creator_id=? ORDER BY a.rowid DESC').iterate(w,actor,...(task?[task]:[]),actor);
 for(const r of rows){
  const id=String(r.id);
  if(['task:'+id,'case:'+r.case_id,'focus:'+r.case_id].some(blocked))continue;
  for(const key of JSON.parse(String(r.background)) as string[]){
   if(originCase&&!key.startsWith('memory:'+originCase+':')&&
      !(p.grant?.memory&&key.startsWith('memory:insight:')))continue;
   if(!key.startsWith('memory:')||blocked(key)||currentCaseMemory(db,w,actor,p,key,exclude))continue;
   const evidence=changedEvidence(db,w,actor,p,key,exclude)
    .filter(e=>!originCase||e.origin.startsWith('memory:'+originCase+':'));
   if(!evidence.length)continue;
   const change=evidence[0]!.at;
   const doc=current.get(actor,w,id);
   if(!doc||doc.actor_id!==actor)continue;
   const from=saved.get(w,actor,id,r.draftId!,Number(r.draft)+1,r.body!,Number(r.draft)+1,r.body!);
   const history=!!from&&consequences(db,w,actor,id,Number(from.version)).handoffs.some(h=>h.facts.includes('sent'));
   const stillInUse=!independentText(r.affected,String(doc.body));
   const draft=doc.draft!==null&&doc.draft!==doc.body;
   // A discarded, never published proposal must not turn into a warning
   // on another draft. An edit alone is not proof of a new saved version.
   if(!from&&(!draft||doc.draftId!==r.draftId||Number(doc.revision)<Number(r.draft)))continue;
   const state=from&&Number(doc.current_version)>Number(from.version)&&!stillInUse&&
    (!draft||independentText(r.affected,String(doc.draft)))?'replaced':
    draft&&independentText(r.affected,String(doc.draft))?'replacementDraft':'needsEvidence';
   if(detail){
    const spans=r.retained&&JSON.parse(String(r.background)).length===1?JSON.parse(String(r.retained)):[];
    for(const {origin} of evidence)detail({id,origin,state,history,current:Number(doc.current_version),version:from?Number(from.version):null,draft:Number(r.draft),retained:spans});
   }
   const group=bySource?id+key:id;
   const before=result.get(group);
   if(!before||before.state==='replaced'&&state!=='replaced'||before.state==='replacementDraft'&&state==='needsEvidence')
    result.set(group,{id,origin:key,state,history:history||!!before?.history,stamp:checksum(w,actor,id,key,change),at:change});
   else if(history)before.history=true;
  }
 }
 // Explicit business selections exist even when there has never been
 // an assistant draft. A link proves reliance, not loss or urgency.
 const selected=db.prepare(`SELECT t.id,t.case_id,v.version,v.references_json,b.id doc
  FROM tasks t JOIN brief_documents b ON b.workspace_id=t.workspace_id AND b.task_id=t.id
  JOIN brief_versions v ON v.workspace_id=b.workspace_id AND v.document_id=b.id AND v.version=b.current_version
  WHERE t.workspace_id=? AND t.creator_id=? AND v.actor_id=?`+(task?' AND t.id=?':''));
 const materials=db.prepare('SELECT reference_json FROM brief_version_materials WHERE workspace_id=? AND document_id=? AND version=?');
 for(const row of selected.iterate(w,actor,actor,...(task?[task]:[]))){
  const id=String(row.id),prior=result.get(id);
  if(!detail&&prior?.state==='needsEvidence'||['task:'+id,'case:'+row.case_id,'focus:'+row.case_id,'brief:'+id+':'+row.version].some(blocked))continue;
  const refs=JSON.parse(String(row.references_json)).filter((r:{kind:string})=>r.kind==='decision');
  for(const input of materials.all(w,row.doc!,row.version!)){
   const m=JSON.parse(String(input.reference_json));
   if(m.reference.kind==='case_record'&&m.range.kind!=='metadata'&&!blocked('material:'+m.key)&&!blocked(materialSourceKey(m)))refs.push(m.reference);
  }
  for(const r of refs){
   if(r.workspaceId!==w||originCase&&r.caseId!==originCase)continue;
   const key=['memory',r.caseId,r.recordId,r.version].join(':');
   const at=changedEvidence(db,w,actor,p,key,exclude)[0]?.at;
   if(!at)continue;
   const history=consequences(db,w,actor,id,Number(row.version)).handoffs.some(h=>h.facts.includes('sent'));
   detail?.({id,origin:key,state:'needsEvidence',history,current:Number(row.version),version:Number(row.version),referenceOnly:true});
   result.set(bySource?id+key:id,{id,origin:key,state:'needsEvidence',referenceOnly:true,history,stamp:checksum(w,actor,id,key,at),at});
   if(!bySource&&!detail)break;
  }
 }
 return [...result.values()];
}
