import type {DatabaseSync} from 'node:sqlite';
import type {AttentionItem,WorkspaceActivity} from '../../shared/workspace-hub-contracts.ts';
import type {LocalActor} from '../../shared/root-contracts.ts';
import type {CloudReceipt} from '../../shared/cloud.ts';
import {isCatalogue} from '../../shared/cloud-knowledge.ts';
import type {KnowledgeQuery} from '../../shared/knowledge-contracts.ts';

// Metadata only. No knowledge body, recipient list or credential in W/H.
export function projectProvision(db:DatabaseSync,w:string,actor:LocalActor){
 const rows=db.prepare(`SELECT k.operation_id id,k.asset_id asset,k.phase,k.reason,k.updated_at,
  json_extract(r.result_json,'$.action') action,json_extract(r.result_json,'$.name') name,
  json_extract(k.receipt,'$.at') confirmed_at FROM cloud_knowledge k JOIN root_operations r
  ON r.id=k.operation_id AND r.workspace_id=k.workspace_id AND r.actor_id=k.actor_id
  WHERE k.workspace_id=? AND k.actor_id=? AND k.phase!='cancelled'`).all(w,actor.id);
 const reminders:AttentionItem[]=[],events:WorkspaceActivity[]=[];
 for(const row of rows){
  const id=String(row.id),withdraw=row.action==='withdraw',name=String(row.name);
  const base={actor,objectKind:'knowledge' as const,objectId:String(row.asset),path:'/knowledge?provisionOp='+id};
  if(row.phase==='confirmed'){
   events.push({...base,id,action:'cloud_'+row.action,title:name,recordedAt:String(row.confirmed_at),source:'local_business_record'});
  }else if(row.phase!=='failed'){
   reminders.push({...base,id:'provision:'+id,type:'sync',title:withdraw?'知识撤回待核对':'知识发布待核对',
    objectName:name,mine:true,urgent:withdraw,taskId:null,caseId:null,recordedAt:String(row.updated_at),factAt:null,
    nextStep:'查看原提供操作',reason:String(row.reason)||'尚未发送，原有效授权保持。',source:{kind:'provision',id}});
  }
 }
 return {reminders,events};
}

// Filtering precedes pagination and uses the last checked catalogue for this actor and route.
export function provisionFilter(db:DatabaseSync,w:string,a:string,filter:NonNullable<KnowledgeQuery['provision']>){
 const local=db.prepare('SELECT asset_id,phase FROM cloud_knowledge WHERE workspace_id=? AND actor_id=?').all(w,a);
 const ids=new Set<string>();
 if(!['provided','partial','local'].includes(filter)){
  for(const op of local){
   if(filter===op.phase||filter==='unknown'&&op.phase==='retry'||filter==='pending'&&!['cancelled','confirmed','failed'].includes(String(op.phase)))ids.add(String(op.asset_id));
  }
  return ids;
 }
 const row=db.prepare('SELECT result_json FROM cloud_connections c JOIN root_operations r ON r.id=c.operation_id AND r.actor_id=c.actor_id AND r.workspace_id=c.workspace_id WHERE c.workspace_id=? AND c.actor_id=? ORDER BY revision DESC LIMIT 1').get(w,a);
 const connection:CloudReceipt|null=row?JSON.parse(String(row.result_json)):null;
 if(!connection||connection.state==='disconnected'){
  if(filter==='local')for(const op of local)if(op.phase!=='cancelled')ids.add(String(op.asset_id));
  return ids;
 }
 const cached=db.prepare('SELECT catalogue FROM cloud_catalogues WHERE workspace_id=? AND actor_id=? AND route=?').get(w,a,connection.route.key);
 if(!cached||['denied','credential','mismatch'].includes(connection.state))throw Error('No verified catalogue');
 const data:unknown=JSON.parse(String(cached.catalogue));
 if(!isCatalogue(data)||data.workspaceId!==w)throw Error('Unknown catalogue');
 const now=new Date().toISOString();
 for(const p of data.publications){
  if(!p.active.length||p.access.expiresAt&&p.access.expiresAt<=now)continue;
  if(filter!=='partial'||p.withdrawn.length||p.scope!=='full')ids.add(p.assetId);
 }
 return ids;
}
