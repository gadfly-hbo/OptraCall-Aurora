import type {DatabaseSync} from 'node:sqlite';
import type {CloudRoute} from '../../shared/cloud.ts';
import type {KnowledgeCommands} from '../../shared/knowledge-contracts.ts';
import type {CollaborationCommands} from '../../shared/collaboration-contracts.ts';
import type {LocalActor} from '../../shared/root-contracts.ts';
import type {RootErrorCode} from '../root-commands.ts';
import {affected,affects,validChange,type CloudAck,type CloudCatalogue,type CloudChange,type Enqueued,type Plan,
 type ProvisionOperation,type ProvisionPhase,type ReleasedItem,type Selection} from '../../shared/cloud-knowledge.ts';
import {checksum} from './publications.ts';

export const PROVISION_SCHEMA='CREATE TABLE cloud_catalogues(workspace_id TEXT,actor_id TEXT,route TEXT,catalogue TEXT NOT NULL,PRIMARY KEY(workspace_id,actor_id,route)) STRICT;'+
 'CREATE TABLE cloud_knowledge(operation_id TEXT PRIMARY KEY REFERENCES root_operations(id) DEFERRABLE INITIALLY DEFERRED,'+
 'workspace_id TEXT NOT NULL,actor_id TEXT NOT NULL,route TEXT NOT NULL,asset_id TEXT NOT NULL,selection TEXT NOT NULL,'+
 'destination TEXT NOT NULL,payload TEXT NOT NULL,phase TEXT NOT NULL,reason TEXT NOT NULL,updated_at TEXT NOT NULL,receipt TEXT) STRICT;'+
 'CREATE INDEX cloud_knowledge_owner ON cloud_knowledge(workspace_id,actor_id,route,asset_id);';

export type CheckRelease=(route:string,s:Extract<Selection,{action:'publish'}>)=>boolean;
interface Port {
 workspaceId:string;actor:LocalActor;scope(w:unknown):void;fail(code:RootErrorCode):never;
 operation<T extends Enqueued>(id:string,request:object,action:()=>T):T;
 knowledge:KnowledgeCommands;collaboration:CollaborationCommands;
}
export function provisionStore(db:DatabaseSync,p:Port){
 const w=p.workspaceId,a=p.actor.id;
 function catalogue(route:string):CloudCatalogue|null{
  p.scope(w);
  const row=db.prepare('SELECT catalogue FROM cloud_catalogues WHERE workspace_id=? AND actor_id=? AND route=?').get(w,a,route);
  return row?JSON.parse(String(row.catalogue)):null;
 }
 function update(route:string,next:CloudCatalogue){
  const prior=catalogue(route);
  if(prior&&(prior.sequence>next.sequence||prior.sequence===next.sequence&&prior.checkedAt>next.checkedAt))p.fail('REVISION_CONFLICT');
  db.prepare('INSERT INTO cloud_catalogues VALUES(?,?,?,?) ON CONFLICT(workspace_id,actor_id,route) DO UPDATE SET catalogue=excluded.catalogue').run(w,a,route,JSON.stringify(next));
 }
 function forget(route:string){
  p.scope(w);
  db.prepare('DELETE FROM cloud_catalogues WHERE workspace_id=? AND actor_id=? AND route=?').run(w,a,route);
 }
 function history(id?:string):ProvisionOperation[]{
  p.scope(w);
  return db.prepare('SELECT r.result_json,k.selection,k.destination,k.phase,k.reason,k.updated_at,k.receipt FROM cloud_knowledge k JOIN root_operations r ON k.operation_id=r.id AND k.workspace_id=r.workspace_id AND k.actor_id=r.actor_id WHERE k.workspace_id=? AND k.actor_id=?'+
   (id?' AND k.operation_id=?':'')+' ORDER BY k.rowid DESC').all(w,a,...id?[id]:[]).map(row=>({
    ...JSON.parse(String(row.result_json)),selection:JSON.parse(String(row.selection)),destination:row.destination,phase:row.phase,
    reason:row.reason,updatedAt:row.updated_at,receipt:row.receipt?JSON.parse(String(row.receipt)):null}));
 }
 function get(id:string){
  return history(id)[0]??p.fail('NOT_FOUND');
 }
 function item(asset:string,s:Extract<Selection,{action:'publish'}>,route:string,checked:CheckRelease):ReleasedItem{
  const {version:v}=p.knowledge.version(w,asset,s.version);
  if(v.fingerprint!==s.fingerprint)p.fail('REVISION_CONFLICT');
  const policy=p.knowledge.management.view(w,asset).state;
  if(policy.retired||policy.outboundBlocked)p.fail('FORBIDDEN');
  const k=v.snapshot;
  // No implied permission to redistribute linked files, third-party declarations or handoff originals.
  if((k.originals.length||k.source.trim()||k.sources?.length||k.materials?.length)&&!checked(route,s))p.fail('FORBIDDEN');
  for(const src of k.sources??[])p.knowledge.sources.verify(w,src);
  if(s.scope==='excerpt'&&!k.body.includes(s.excerpt))p.fail('INVALID_INPUT');
  const access=s.access;
  if(access.expiresAt&&access.expiresAt<=new Date().toISOString())p.fail('FORBIDDEN');
  if(access.resource==='task'){
   if(!access.expiresAt)p.fail('FORBIDDEN');
   const c=p.collaboration.view(w,access.taskId),ref=c.handoffs.find(h=>h.id===access.handoffId);
   if(!ref||c.adoptedHandoffId!==ref.id||!['accepted','running'].includes(ref.state.external)||
     ['done','terminated'].includes(c.item.status))p.fail('FORBIDDEN');
  }
  return {name:k.name,version:v.version,fingerprint:v.fingerprint,summary:k.summary,scope:s.scope,
   body:s.scope==='full'?k.body:s.scope==='excerpt'?s.excerpt:'',source:'',conditions:k.conditions,
   terms:s.scope==='full'?[k.semantics.concepts,k.semantics.aliases,k.semantics.entities].flatMap(x=>x.split(/[，,、\n]/u).map(t=>t.trim()).filter(Boolean)):[]};
 }
 function enqueue(plan:Plan,route:CloudRoute,checked:CheckRelease){
  p.scope(plan.workspaceId);
  if(plan.actorId!==a||route.key!==plan.route)p.fail('FORBIDDEN');
  const {operationId,assetId,action}=plan;
  return p.operation(operationId,{provision:plan},()=>{
   const directory=catalogue(route.key)??p.fail('INVALID_STATE');
   const {account,space,grant}=route;
   const common={identity:{account,space,grant},workspaceId:w,actorId:checksum([w,a]),assetId,operationId};
   let change:CloudChange,selection:Selection,name:string;
   if(plan.action==='publish'){
    const {version,fingerprint,scope,excerpt,access}=plan;
    if(access.subjects.some(s=>!directory.subjects.some(x=>x.id===s)))p.fail('FORBIDDEN');
    selection={action:'publish',version,fingerprint,scope,excerpt,access};
    const frozen=item(assetId,selection,route.key,checked);
    change={...common,action:'publish',item:frozen,access,barrier:directory.barriers[assetId]??0};
    name=frozen.name;
   }else{
    const t=plan.target,rows=directory.publications.filter(r=>r.assetId===assetId&&affects(t,r)&&r.active.length);
    if(!rows.length||t.kind==='grant'&&t.subjects.some(s=>!rows[0]!.active.includes(s)))p.fail('INVALID_STATE');
    const expected=affected(rows,assetId,t);
    if(checksum(expected)!==checksum(plan.expected))p.fail('REVISION_CONFLICT');
    name=rows[0]!.name;selection={action:'withdraw',target:t,expected};
    change={...common,...selection};
   }
   if(!validChange(change))p.fail('INVALID_INPUT');
   const queuedAt=new Date().toISOString();
   const prior=db.prepare("SELECT operation_id FROM cloud_knowledge WHERE workspace_id=? AND actor_id=? AND route=? AND asset_id=? AND phase IN ('queued','unknown','blocked','retry') ORDER BY rowid DESC LIMIT 1").get(w,a,route.key,assetId);
   db.prepare("INSERT INTO cloud_knowledge VALUES(?,?,?,?,?,?,?,?,'queued','',?,NULL)").run(operationId,w,a,route.key,assetId,
    JSON.stringify(selection),account+' / '+space+' · '+route.address,JSON.stringify(change),queuedAt);
   const result:Enqueued={contract:'aurora.provision-intent/1',workspaceId:w,actorId:a,route:route.key,
    name,action,operationId,assetId,digest:checksum(change),queuedAt,dependency:prior?String(prior.operation_id):null};
   return result;
  });
 }
 function prepare(op:ProvisionOperation,checked:CheckRelease){
  const row=db.prepare('SELECT payload FROM cloud_knowledge WHERE operation_id=? AND workspace_id=? AND actor_id=?').get(op.operationId,w,a);
  if(!row)return p.fail('NOT_FOUND');
  const payload:CloudChange=JSON.parse(String(row.payload));
  if(checksum(payload)!==op.digest)p.fail('INVALID_STATE');
  if(op.selection.action==='publish'){
   if(payload.action!=='publish'||checksum(item(op.assetId,op.selection,op.route,checked))!==checksum(payload.item))p.fail('FORBIDDEN');
  }
  return payload;
 }
 function mark(op:ProvisionOperation,phase:ProvisionPhase,reason='',receipt?:CloudAck){
  p.scope(w);
  if(!db.prepare('UPDATE cloud_knowledge SET phase=?,reason=?,receipt=?,updated_at=? WHERE workspace_id=? AND actor_id=? AND operation_id=? AND phase=?').run(
   phase,reason,receipt?JSON.stringify(receipt):null,new Date().toISOString(),w,a,op.operationId,op.phase).changes)p.fail('REVISION_CONFLICT');
  return get(op.operationId);
 }
 return {history,catalogue,forget,update,enqueue,get,prepare,mark};
}
