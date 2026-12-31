import {namedDelivery,wrapPredecessor} from './case-memory.ts';
import type {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import type {Policy} from '../shared/assistant.ts';

// Immutable business receipts are the journal. No chat turns, derived summaries,
// page views, ordinary task edits or queued timers enter these streams.
const streams={
 repairs:"SELECT rowid seq,id k,task_id parent FROM delivery_material_receipts",
 arrivals:"SELECT rowid seq,delivery_id k,task_id parent,version FROM delivery_versions",
 records:"SELECT rowid seq,recorded_at,'memory:'||case_id||':'||record_id||':'||version k,case_id parent FROM case_record_versions",
 receipts:"SELECT rowid seq,'memory:outcome:delivery:'||task_id||':'||delivery_id||':'||version k,task_id parent FROM delivery_versions",
 reviews:"SELECT rowid seq,recorded_at,'memory:outcome:delivery:'||task_id||':'||delivery_id||':'||version||CASE WHEN decision='supplement' THEN ':supplement:'||id ELSE '' END k,task_id parent FROM delivery_reviews",
 self:"SELECT rowid seq,'memory:outcome:self:'||task_id||':'||id||':'||task_revision k,task_id parent FROM task_self_completions"
};
type Stream=keyof typeof streams;
const names:Stream[]=['repairs','arrivals','records','receipts','reviews','self'];
export type Position=NonNullable<Policy['continuity']>['position'];
export type Work={id:string;epoch:number;permission:string;from:Position;to:Position;receipt?:true;keys:string[]};
function unreviewed(n:Stream){
 return n==='receipts'?` AND NOT EXISTS (SELECT 1 FROM delivery_reviews r WHERE
   r.workspace_id=delivery_versions.workspace_id AND r.task_id=delivery_versions.task_id AND
   r.delivery_id=delivery_versions.delivery_id AND r.version=delivery_versions.version)`:'';
}
export function watermark(db:DatabaseSync,w:string,actor:string,forStatus=false):Position{
 const at=(name:Stream)=>Number(db.prepare(streams[name]+' WHERE workspace_id=? AND actor_id=?'+(forStatus?unreviewed(name):'')+' ORDER BY rowid DESC LIMIT 1').get(w,actor)?.seq??0);
 return {records:at('records'),repairs:at('repairs'),arrivals:at('arrivals'),receipts:at('receipts'),reviews:at('reviews'),self:at('self')};
}
export function authorized(p:Policy,processor:string){
 const c=p.continuity,g=p.grant;
 return c&&processor&&p.state==='active'&&p.discovery&&g?.memory&&g.future&&g.business&&g.mode==='workspace'&&
  c.processor===processor&&g.processor===processor&&g.operation===c.grant?c:undefined;
}
// A cursor can advance past superseded versions without reading them.
// Only an actual dispatch in this grant can cover an equivalent later edit.
function covered(db:DatabaseSync,w:string,actor:string,p:Policy,grant:string,key:string,start:number,unchanged:Set<number>):boolean{
 const prefix=key.slice(0,key.lastIndexOf(':')+1);
 for(let version=Number(key.slice(prefix.length));version>1;version--){
  const prior=wrapPredecessor(db,w,actor,p,prefix+version);
  if(!prior)return false;
  if(prior>start)return unchanged.has(prior);
  if(db.prepare(`SELECT 1 FROM assistant_usage a JOIN json_each(a.payload,'$.learningSources') k
    WHERE a.workspace_id=? AND a.actor_id=? AND json_extract(a.payload,'$.purpose')='后台学习'
    AND json_extract(a.payload,'$.grantId')=? AND k.value=? LIMIT 1`).get(w,actor,grant,prefix+(version-1)))return true;
 }
 return false;
}
export function nextWindow(db:DatabaseSync,w:string,actor:string,p:Policy,processor:string,until?:Position):Work|undefined{
 const c=authorized(p,processor);
 if(!c||c.paused||!c.monthly&&!c.requests||c.pending&&!c.pendingTo)return;
 const from=c.pendingTo??c.position,to={...from};
 // Preserve attachment checks and the precedence of explicit decisions
 // over unreviewed deliveries. Merge accepted/returned work with records
 // by Host receipt time so later records cannot starve an earlier review.
 function head(n:'records'|'reviews'){
  if(from[n]===undefined)return;
  return db.prepare(streams[n]+' WHERE workspace_id=? AND actor_id=? AND rowid>? AND rowid<=? ORDER BY rowid LIMIT 1')
   .get(w,actor,from[n],until?.[n]??Number.MAX_SAFE_INTEGER)?.recorded_at;
 }
 const review=head('reviews');
 const order=review&&String(review)<=String(head('records')??'')?
  ['repairs','arrivals','reviews','records','receipts','self'] as const:names;
 for(const n of order){
  // A pre-upgrade grant has no authorized receipt cursor. Do not replay history.
  const start=from[n];
  if(start===undefined)continue;
  const rows=db.prepare(streams[n]+' WHERE workspace_id=? AND actor_id=? AND rowid>? AND rowid<=?'+unreviewed(n)+' ORDER BY rowid LIMIT 12').all(w,actor,start,until?.[n]??Number.MAX_SAFE_INTEGER);
  if(!rows.length)continue;
  const keys:string[]=[],unchanged=new Set<number>();
  for(const row of rows){
   if(row.parent!==rows[0]!.parent)break;
   to[n]=Number(row.seq);
   if(n==='records'&&covered(db,w,actor,p,c.grant,String(row.k),start,unchanged)){
    unchanged.add(Number(row.seq));continue;
   }
   if(n!=='repairs'&&n!=='arrivals'){keys.push(String(row.k));continue;}
   // Only revisit earlier, still-current decisions that explicitly name
   // a material or version from this very task. No inference on unrelated arrivals.
   const candidates=db.prepare(`SELECT v.case_id,v.record_id,v.version FROM case_record_versions v
    JOIN case_records r ON r.id=v.record_id AND r.kind='decision'
    JOIN tasks t ON t.workspace_id=v.workspace_id AND t.case_id=v.case_id
    WHERE v.workspace_id=? AND v.actor_id=? AND t.id=? AND v.state='active'
    AND v.rowid<=? AND (instr(v.content||char(10)||v.detail,t.name)>0 OR EXISTS(
      SELECT 1 FROM delivery_versions d WHERE d.workspace_id=t.workspace_id AND d.task_id=t.id
       AND instr(v.content||char(10)||v.detail,d.title)>0))`).all(w,actor,row.parent!,from.records);
   for(const d of candidates){
    const k=['memory',d.case_id,d.record_id,d.version].join(':');
    const m=namedDelivery(db,w,actor,p,k)?.reference;
    if(m?.taskId!==row.parent||!m)continue;
    const supplied=n==='repairs'?m.receiptId===row.k:!m.receiptId&&m.deliveryId===row.k&&m.version===row.version;
    if(supplied&&!keys.includes(k))keys.push(k);
   }
  }
  const id=createHash('sha256').update(JSON.stringify([w,actor,c.id,from,to,keys])).digest('hex');
  return {id,epoch:p.epoch,permission:c.id,...(n==='receipts'?{receipt:true as const}:{}),keys,from,to};
 }
}
