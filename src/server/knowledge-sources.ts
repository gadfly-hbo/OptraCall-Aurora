import {createHash} from 'node:crypto';
import type {DatabaseSync,SQLInputValue} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {KnowledgeDetail} from '../shared/knowledge-contracts.ts';
import type {DeliveryCommands,DeliverySelectedMaterial} from '../shared/delivery-contracts.ts';
import type {KnowledgeSources,KnowledgeSourceRef,KnowledgeSourceSnapshot,KnowledgeSourcePreview,KnowledgeSourceCandidate} from '../shared/knowledge-source-contracts.ts';
import {parseKnowledgeSourceRef,parseKnowledgeSourceQuery,KnowledgeInputError} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {RootErrorCode} from './root-commands.ts';
interface Port {workspaceId:string;actor:LocalActor;scope(w:unknown):void;fail(code:RootErrorCode):never;deliveries:DeliveryCommands;knowledge(id:string,n:number):KnowledgeDetail;packages?:{read(ref:Extract<KnowledgeSourceRef,{kind:'package'}>,signal?:AbortSignal):Promise<{snapshot:KnowledgeSourceSnapshot;body:string|null}>;verify(ref:Extract<KnowledgeSourceRef,{kind:'package'}>,snapshot:KnowledgeSourceSnapshot):void}}
const hash=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
export function deliverySnapshot(ref:Extract<KnowledgeSourceRef,{kind:'delivery'}>,selection:DeliverySelectedMaterial,textSha256:string|null):KnowledgeSourceSnapshot{
  const d=selection.delivery;
  return {reference:ref,title:selection.material.name,representation:selection.content.representation,content:selection.content,textSha256,
   origin:{kind:'delivery',actor:d.actor,recordedAt:d.recordedAt,operationId:d.operationId,externalSource:d.source,materialReceipt:selection.receipt?{id:selection.receipt.id,actor:selection.receipt.actor,recordedAt:selection.receipt.recordedAt,operationId:selection.receipt.operationId}:null}};
}
export function createKnowledgeSources(db:DatabaseSync,p:Port):KnowledgeSources{
 const w=p.workspaceId;
 function read<T>(fn:()=>T):T{const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const result=fn();if(own)db.exec('COMMIT');return result;}catch(e){if(own&&db.isTransaction)try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}p.fail('STORAGE_UNKNOWN');}throw e;}}
 function parse<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof KnowledgeInputError)p.fail('INVALID_INPUT');throw e;}}
 function reference(space:string,value:KnowledgeSourceRef){p.scope(space);const ref=parse(()=>parseKnowledgeSourceRef(value));if(ref.workspaceId!==w)p.fail('FORBIDDEN');return ref;}
 function delivery(ref:Extract<KnowledgeSourceRef,{kind:'delivery'}>,selection:DeliverySelectedMaterial,textSha256:string|null):KnowledgeSourceSnapshot{
  if(selection.content.id!==ref.contentId||(selection.receipt?.id??null)!==ref.receiptId)p.fail('REVISION_CONFLICT');
  return deliverySnapshot(ref,selection,textSha256);
 }
 function knowledge(ref:Extract<KnowledgeSourceRef,{kind:'knowledge'}>){
  const v=p.knowledge(ref.id,ref.version).version;if(v.fingerprint!==ref.fingerprint)p.fail('REVISION_CONFLICT');
  const snapshot:KnowledgeSourceSnapshot={reference:ref,title:v.snapshot.name,representation:{kind:'confirmed_body'},content:null,textSha256:hash(v.snapshot.body),origin:{kind:'knowledge',actor:v.actor,recordedAt:v.recordedAt,operationId:v.operationId,sourceDeclaration:v.snapshot.source,externalConfirmation:v.snapshot.externalConfirmation}};
  return {snapshot,body:v.snapshot.body};
 }
 return {
  directory(space,value){p.scope(space);return read(()=>{const q=parse(()=>parseKnowledgeSourceQuery(value)),like='%'+q.q.replace(/[\\%_]/gu,'\\$&')+'%';
   let from:string,fields:string,order:string,args:SQLInputValue[],match:string;
   if(q.kind==='knowledge'){
    from=' FROM knowledge_versions v WHERE v.workspace_id=?';args=[w];fields="v.knowledge_id id,v.version,v.fingerprint,json_extract(v.metadata_json,'$.category') category,CAST(json_extract(v.metadata_json,'$.name') AS BLOB) name";order='v.recorded_at DESC,v.knowledge_id,v.version DESC';match=" AND (json_extract(v.metadata_json,'$.name') LIKE ? ESCAPE '\\' OR json_extract(v.metadata_json,'$.summary') LIKE ? ESCAPE '\\')";
   }else{
    // The same current actor restriction as I06F; exact qualification is still
    // performed by DeliveryCommands before any selected body is returned.
    from=` FROM delivery_materials m JOIN delivery_versions v ON v.workspace_id=m.workspace_id AND v.task_id=m.task_id AND v.delivery_id=m.delivery_id AND v.version=m.version
     JOIN tasks t ON t.workspace_id=m.workspace_id AND t.id=m.task_id
     LEFT JOIN delivery_material_receipts r ON r.id=(SELECT r2.id FROM delivery_material_receipts r2 WHERE r2.workspace_id=m.workspace_id AND r2.task_id=m.task_id AND r2.delivery_id=m.delivery_id AND r2.version=m.version AND r2.material_id=m.id ORDER BY r2.task_revision DESC LIMIT 1)
     JOIN stored_contents c ON c.workspace_id=m.workspace_id AND c.id=coalesce(r.content_id,m.original_content_id)
     WHERE m.workspace_id=? AND c.actor_id=? AND m.kind<>'link' AND c.sha256=coalesce(r.sha256,m.expected_sha256) AND c.size_bytes=coalesce(r.size_bytes,m.expected_size)`;
    args=[w,p.actor.id];fields='m.task_id,m.delivery_id,m.version,m.id material_id,c.id content_id,r.id receipt_id,m.name';order='v.recorded_at DESC,m.delivery_id,m.version DESC,m.ordinal';match=" AND (m.name LIKE ? ESCAPE '\\' OR v.title LIKE ? ESCAPE '\\')";
   }
   const totalReadable=Number(db.prepare('SELECT count(*) n'+from).get(...args)!.n),where=q.q?from+match:from,filtered=q.q?[...args,like,like]:args,matched=Number(db.prepare('SELECT count(*) n'+where).get(...filtered)!.n);
   const rows=db.prepare('SELECT '+fields+where+' ORDER BY '+order+' LIMIT ? OFFSET ?').all(...filtered,q.limit,q.offset);
   const items:KnowledgeSourceCandidate[]=rows.map(row=>{const reference:KnowledgeSourceRef=q.kind==='knowledge'?{kind:'knowledge',workspaceId:w,id:String(row.id),version:Number(row.version),fingerprint:String(row.fingerprint)}:{kind:'delivery',workspaceId:w,taskId:String(row.task_id),deliveryId:String(row.delivery_id),version:Number(row.version),materialId:String(row.material_id),contentId:String(row.content_id),receiptId:row.receipt_id===null?null:String(row.receipt_id)};return {reference,...(reference.kind==='knowledge'?{category:String(row.category)}:{}),name:row.name instanceof Uint8Array?Buffer.from(row.name).toString('utf8'):String(row.name),label:`${q.kind==='knowledge'?'知识':'已接收材料'} · ${row.name instanceof Uint8Array?Buffer.from(row.name).toString('utf8'):String(row.name)} · v${Number(row.version)}`};});
   return {contract:'aurora.knowledge-sources/1',workspaceId:w,query:q,totalReadable,matched,items,nextOffset:q.offset+items.length<matched?q.offset+items.length:null};});
  },
  async read(space,value,signal){const ref=reference(space,value);signal?.throwIfAborted();let result:Omit<KnowledgeSourcePreview,'contract'|'workspaceId'>;
   if(ref.kind==='knowledge')result=knowledge(ref);
   else if(ref.kind==='package'){if(!p.packages)return p.fail('INVALID_STATE');result=await p.packages.read(ref,signal);}
   else{
    const {selection,bytes}=await p.deliveries.readSelectedMaterial(w,ref.taskId,ref.deliveryId,ref.version,ref.materialId,signal);let body:string|null=null;
    if(selection.content.representation.kind==='text'||/\.(md|txt)$/iu.test(selection.content.name)||['text/plain','text/markdown'].includes(selection.content.mediaType)){
     try{body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{p.fail('INVALID_STATE');}
    }
    result={snapshot:delivery(ref,selection,body===null?null:hash(body)),body};
   }
   signal?.throwIfAborted();p.scope(w);try{canonicalJson(result.snapshot);}catch{p.fail('INVALID_STATE');}return {contract:'aurora.knowledge-source/1',workspaceId:w,...result};
  },
  verify(space,snapshot){const ref=reference(space,snapshot.reference);if(ref.kind==='package'){if(!p.packages)return p.fail('INVALID_STATE');p.packages.verify(ref,snapshot);return;}const current=ref.kind==='knowledge'?knowledge(ref).snapshot:delivery(ref,p.deliveries.selectedMaterial(w,ref.taskId,ref.deliveryId,ref.version,ref.materialId),snapshot.textSha256);if(canonicalJson(current)!==canonicalJson(snapshot))p.fail('REVISION_CONFLICT');},
 };
}
