import {declaredSource,readDeclarations} from './knowledge-declarations.ts';
import type {KnowledgeVersion} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeWrite} from '../shared/knowledge-input.ts';
import {projectKnowledgeDelivery} from '../shared/knowledge-reception-projection.ts';
import {qualifyReceptionDependencies} from './knowledge-reception-dependencies.ts';
import {createHash,randomUUID} from 'node:crypto';
import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {KnowledgeCommands,KnowledgeDraftSnapshot,KnowledgeWriteInput,KnowledgeReceipt} from '../shared/knowledge-contracts.ts';

import type {KnowledgeSourceSnapshot} from '../shared/knowledge-source-contracts.ts';
import type {KnowledgeReceptionInput,KnowledgeReceptionSelection,KnowledgeReceptionOperation,KnowledgeReceptionDirectory,KnowledgeReceptionItemReceipt} from '../shared/knowledge-reception-contracts.ts';
import type {KnowledgeReceptionReceipt,KnowledgeReceptionItemResult,KnowledgeDeliveryItem} from '../shared/knowledge-delivery-contracts.ts';
import {parseKnowledgeReception} from '../shared/knowledge-reception-input.ts';
import {KnowledgeInputError} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {requestDigest,runOperation,runTransaction,storageAvailable} from './reliable-operations.ts';
import {RootCommandError} from './root-commands.ts';
import type {PackageMaterialCommands,PackageMaterialBytes} from './knowledge-package-materials.ts';
import type {PackageMaterialReceipt} from '../shared/knowledge-package-contracts.ts';
const fail=(c:ConstructorParameters<typeof RootCommandError>[0]):never=>{
throw new RootCommandError(c);
};
type Row=Record<string,SQLOutputValue>;
function child(root:string,role:string,index:number){
const b=createHash('sha256').update(canonicalJson([root,role,index])).digest().subarray(0,16);
b[6]=(b[6]!&15)|64;
b[8]=(b[8]!&63)|128;
const s=b.toString('hex');
return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`;
}
const request=(input:KnowledgeReceptionInput)=>({action:'knowledge-package.receive',
input});
export interface KnowledgeReceptionCommands {
declaredSource(version:KnowledgeVersion):ReturnType<typeof declaredSource>;
readDeclarations(binding:NonNullable<ReturnType<typeof declaredSource>>,signal:AbortSignal):ReturnType<typeof readDeclarations>;
directory(w:string,offset?:number):KnowledgeReceptionDirectory;
receive(input:KnowledgeReceptionInput,bytes:PackageMaterialBytes,signal?:AbortSignal):Promise<KnowledgeReceptionReceipt>;
resume(w:string,id:string,signal?:AbortSignal):Promise<KnowledgeReceptionReceipt>;
operation(w:string,id:string):KnowledgeReceptionOperation|null;
}
export function createKnowledgeReception(db:DatabaseSync,w:string,supplied:LocalActor,materials:PackageMaterialCommands,knowledge:KnowledgeCommands):KnowledgeReceptionCommands{
 const actor=Object.freeze({...supplied});
 function scope(space:string){
if(space!==w)fail('FORBIDDEN');
if(!storageAvailable(db))fail('STORAGE_UNKNOWN');
}
 function row(space:string,id:string){
scope(space);
if(!/^[a-f0-9-]{36}$/u.test(id))fail('INVALID_INPUT');
const r=db.prepare('SELECT * FROM knowledge_reception_intents WHERE operation_id=?').get(id);
if(r&&(r.workspace_id!==w||r.actor_id!==actor.id))fail('FORBIDDEN');
return r;
}
 function original(r:Row){
const o=db.prepare('SELECT * FROM root_operations WHERE id=?').get(String(r.operation_id));
if(!o)return null;
if(o.workspace_id!==w||o.actor_id!==actor.id||o.request_digest!==r.request_digest)fail('STORAGE_UNKNOWN');
const result=JSON.parse(String(o.result_json)) as KnowledgeReceptionReceipt;
if(result.contract!=='aurora.knowledge-reception-receipt/1')fail('STORAGE_UNKNOWN');
return result;
}
 function savedItem(input:KnowledgeReceptionInput,selected:KnowledgeReceptionSelection,owner:LocalActor){
  const id=child(input.operationId,'result',selected.index);
  const prev=db.prepare('SELECT * FROM root_operations WHERE id=?').get(id);
  if(!prev)return null;
  const digest=requestDigest(w,owner,{action:'knowledge-package.item-result',parent:input.operationId,index:selected.index});
  if(prev.workspace_id!==w||prev.actor_id!==owner.id||prev.request_digest!==digest)fail('STORAGE_UNKNOWN');
  const saved=JSON.parse(String(prev.result_json)) as KnowledgeReceptionItemReceipt;
  if(saved.contract!=='aurora.knowledge-reception-item-receipt/1'||saved.workspaceId!==w||saved.operationId!==id||
    saved.parentOperationId!==input.operationId||saved.result.index!==selected.index)fail('STORAGE_UNKNOWN');
  return saved.result;
 }
 function operation(space:string,id:string){
const r=row(space,id);
if(!r)return null;
const input=JSON.parse(String(r.input_json)) as KnowledgeReceptionInput,receipt=original(r);
const owner={...actor,name:String(r.actor_name)},digest=requestDigest(w,owner,request(input));
if(input.workspaceId!==w||input.operationId!==id||digest!==r.request_digest)fail('STORAGE_UNKNOWN');
const material=materials.operation(w,input.material.operationId);
if(material&&canonicalJson(material.input)!==canonicalJson(input.material))fail('OPERATION_CONFLICT');
// The child write and its outcome are separate commits. Query both without sealing or replaying either.
const items:KnowledgeReceptionItemResult[]=[];
if(!receipt&&material?.receipt){
 for(const selected of input.items){
  const result=savedItem(input,selected,owner)??committedItem(input,selected,material.receipt);
  if(result)items.push(result);
 }
}
return {contract:'aurora.knowledge-reception-operation/1' as const,
workspaceId:w,
operationId:id,
status:receipt?'completed' as const:'pending' as const,
input,
materials:material,
progress:receipt?null:{actor:owner,requestDigest:digest,items},
receipt,
startedAt:String(r.started_at)};
}
 async function accept(input:KnowledgeReceptionInput,selected:KnowledgeReceptionSelection,material:PackageMaterialReceipt,originId:string,signal?:AbortSignal):Promise<KnowledgeReceptionItemResult>{
  const declaration=material.inspection.declaration?.items[selected.index],item=declaration?.item,inspected=material.inspection.items[selected.index],external=item&&declaration.fingerprint?{namespace:item.namespace,
item_id:item.item_id,
item_version:item.item_version,
fingerprint:declaration.fingerprint}:null,header=material.inspection.declaration?.header;
  const result:KnowledgeReceptionItemResult={index:selected.index,
external,
knowledge:{state:'blocked',
local:null},
semantics:{state:'not_requested',
reason:'未启用语义引擎。'},
reason:null,
actualScope:[],
nextStep:'核对原准确材料后，以新的明确选择提交。',
materials:material.materials.flatMap(m=>m.content?[m.content]:[]),
sourceMapping:null,
externalConfirmation:item?.snapshot.external_confirmation??null};
  if(canonicalJson(external)!==canonicalJson(selected.external))fail('REVISION_CONFLICT');
  if(!external||!header||!item||!inspected||declaration.state!=='valid'){
result.reason='所选声明、准确身份、指纹或正文未通过核对；保留原选择与材料。';
return result;
}
  const dependencies=await qualifyReceptionDependencies(db,w,originId,material,selected,knowledge.sources,signal);
if(!dependencies.ok){
result.reason=dependencies.reason;
return result;
}
  if(selected.scope==='body_declarations'&&(inspected.semantics.some(s=>s.state!=='checked'&&!(s.state==='blocked'&&s.inspection?.structure==='valid'))||inspected.problems.some(p=>p.severity==='error'&&!p.code.startsWith('DEPENDENCY_')))){
result.reason='所选声明范围存在语义或验证异常；可明确另选仅正文的新意图。';
result.semantics={state:inspected.semantics.some(s=>s.state==='unsupported')?'unsupported':'blocked',
reason:result.reason};
return result;
}
  if(selected.scope==='body_declarations'&&[...(item.snapshot.semantics??[]),...(item.snapshot.verification??[])].some(ref=>!material.materials.some(m=>m.state==='saved'&&m.content?.sha256===ref.sha256))){
result.reason='所选语义或验证声明材料尚未可靠保存；没有扩大原材料选择。可补齐后另作明确接收，或明确仅接收正文。';
return result;
}
  const bodyFile=material.materials.find(m=>m.content?.sha256===item.snapshot.body.sha256&&m.state==='saved');
if(!bodyFile?.content){
result.reason='未选到已可靠保存的准确正文材料。';
return result;
}
  const hashes=new Set<string>([item.snapshot.body.sha256]);
const visited=new Set<number>();
const declarations=material.inspection.declaration!.items;
const queue=[selected.index];
for(let offset=0;offset<queue.length;offset++){
const n=queue[offset]!;
if(visited.has(n))continue;visited.add(n);
const d=declarations[n]?.item;
if(!d)continue;hashes.add(d.snapshot.body.sha256);
if(n===selected.index&&selected.scope==='body_declarations'){
for(const ref of [...d.snapshot.semantics??[],...d.snapshot.verification??[]])hashes.add(ref.sha256);for(const source of d.snapshot.sources??[])if(source.sha256)hashes.add(source.sha256);
}for(const dep of d.snapshot.dependencies??[]){
if(dep.required_for!=='body'||dep.strength!=='required')continue;const idx=declarations.findIndex(x=>x.item?.namespace===dep.namespace&&x.item.item_id===dep.item_id&&x.item.item_version===dep.item_version&&(!dep.expected_fingerprint||x.fingerprint===dep.expected_fingerprint));
if(idx>=0&&!visited.has(idx))queue.push(idx);
}
}const itemMaterials=material.materials.flatMap(m=>m.content&&(m.role==='manifest'||hashes.has(m.content.sha256))?[m.content]:[]),index=material.materials.indexOf(bodyFile),{bytes}=await materials.readMaterial(w,material.operationId,index,signal);
let body:string;
try{
body=new TextDecoder('utf-8',{fatal:true,
ignoreBOM:true}).decode(bytes);
}catch{
result.reason='原正文不是有效UTF-8。';
return result;
}
  const scopeList=selected.scope==='body'?['body','exact_source']:['body','declared_metadata','exact_source',...(item.snapshot.semantics?.length?['declared_semantics']:[]),...(item.snapshot.verification?.length?['declared_verification']:[])];
  const existing=db.prepare(`SELECT s.snapshot_json,m.knowledge_id,m.version,m.fingerprint FROM knowledge_reception_mappings m JOIN knowledge_package_sources s ON s.id=m.source_id WHERE m.workspace_id=? AND json_extract(s.snapshot_json,'$.origin.originId')=? AND json_extract(s.snapshot_json,'$.origin.declaration.namespace')=? AND json_extract(s.snapshot_json,'$.origin.declaration.item_id')=? AND json_extract(s.snapshot_json,'$.reference.version')=? AND json_extract(s.snapshot_json,'$.reference.fingerprint')=? AND m.scope_json=? AND m.relation=? ORDER BY m.rowid LIMIT 1`).get(w,originId,external.namespace,external.item_id,external.item_version,external.fingerprint,JSON.stringify(scopeList),selected.relation);
  const packageConflict=db.prepare(`SELECT 1 FROM knowledge_package_sources s JOIN knowledge_reception_mappings m ON m.source_id=s.id WHERE s.workspace_id=? AND json_extract(s.snapshot_json,'$.origin.originId')=? AND json_extract(s.snapshot_json,'$.origin.package.producer_id')=? AND json_extract(s.snapshot_json,'$.origin.package.package_id')=? AND json_extract(s.snapshot_json,'$.origin.package.package_version')=? AND json_extract(s.snapshot_json,'$.origin.package.manifestDigest')<>? LIMIT 1`).get(w,originId,header.producer_id,header.package_id,header.package_version,material.inspection.declaration!.manifestDigest!);
const materialConflict=db.prepare(`SELECT 1 FROM knowledge_package_intents p JOIN root_operations o ON o.id=p.operation_id AND o.workspace_id=p.workspace_id AND o.actor_id=p.actor_id WHERE p.workspace_id=? AND p.actor_id=? AND json_extract(p.plan_json,'$.origin.id')=? AND json_extract(o.result_json,'$.contract')='aurora.knowledge-package-material-receipt/1' AND json_extract(p.plan_json,'$.inspection.declaration.header.producer_id')=? AND json_extract(p.plan_json,'$.inspection.declaration.header.package_id')=? AND json_extract(p.plan_json,'$.inspection.declaration.header.package_version')=? AND json_extract(p.plan_json,'$.inspection.declaration.manifestDigest')<>? LIMIT 1`).get(w,actor.id,originId,header.producer_id,header.package_id,header.package_version,material.inspection.declaration!.manifestDigest!);
if(packageConflict||materialConflict)fail('REVISION_CONFLICT');
  // A new import of an already adopted exact external version does not roll back a later enterprise edit.
  if(existing&&selected.action==='new'&&selected.snapshot===null){
const local={workspaceId:w,
id:String(existing.knowledge_id),
version:Number(existing.version),
fingerprint:String(existing.fingerprint)};
knowledge.version(w,local.id,local.version);
return {...result,
knowledge:{state:'unchanged',
local},
sourceMapping:{external,
local,
relation:selected.relation,
originId,
sourceReference:(JSON.parse(String(existing.snapshot_json)) as KnowledgeSourceSnapshot).reference as Extract<KnowledgeSourceSnapshot['reference'],{
kind:'package'
}>},
reason:null,
actualScope:scopeList,
nextStep:null};
}
  const writeId=child(input.operationId,'knowledge',selected.index),knownSource=existing?(JSON.parse(String(existing.snapshot_json)) as KnowledgeSourceSnapshot).reference.kind==='package'?(JSON.parse(String(existing.snapshot_json)) as KnowledgeSourceSnapshot).reference as Extract<KnowledgeSourceSnapshot['reference'],{
kind:'package'
}>:null:null;
const sourceId=knownSource?.id??child(input.operationId,'source',selected.index);
let sourceRow=db.prepare('SELECT snapshot_json FROM knowledge_package_sources WHERE workspace_id=? AND id=?').get(w,sourceId);
  if(!sourceRow){
const snapshot:KnowledgeSourceSnapshot={reference:{kind:'package',
workspaceId:w,
id:sourceId,
version:item.item_version,
fingerprint:external.fingerprint},
title:item.snapshot.name,
representation:{kind:'original_bytes'},
textSha256:item.snapshot.body.sha256,
content:bodyFile.content,
origin:{kind:'package',
actor:material.actor,
recordedAt:material.recordedAt,
operationId:material.operationId,
materialOperationId:material.operationId,
originOperationId:input.originOperationId,
originId,
relation:selected.relation,
trust:'unverified',
declaration:item,
package:{producer_id:header.producer_id,
package_id:header.package_id,
package_version:header.package_version,
manifestDigest:material.inspection.declaration!.manifestDigest!},
materials:itemMaterials,
actualScope:scopeList}};
runTransaction(db,()=>{
const prior=db.prepare('SELECT snapshot_json FROM knowledge_package_sources WHERE id=? AND workspace_id=?').get(sourceId,w);
if(prior){
if(canonicalJson(JSON.parse(String(prior.snapshot_json)))!==canonicalJson(snapshot))fail('OPERATION_CONFLICT');
return;
}db.prepare('INSERT INTO knowledge_package_sources VALUES(?,?,?,?,?,?,?)').run(sourceId,w,actor.id,material.operationId,selected.index,bodyFile.content!.id,JSON.stringify(snapshot));
},fail);
sourceRow={snapshot_json:JSON.stringify(snapshot)};
}
  const source=JSON.parse(String(sourceRow.snapshot_json)) as KnowledgeSourceSnapshot,fields=selected.snapshot??projectKnowledgeDelivery(item,body);
if(selected.action==='revise'&&selected.snapshot===null&&selected.baseline)fields.owner=knowledge.version(w,selected.id,selected.baseline.version).version.snapshot.owner;
if(selected.relation==='original'&&fields.body!==body){
result.reason='原样接收正文与原件不一致；请明确选择适配关系。';
return result;
}
  const write:KnowledgeWriteInput={workspaceId:w,
operationId:writeId,
id:selected.id,
expectedRevision:selected.baseline?.revision??0,
expectedVersion:selected.baseline?.version??0,
baseVersion:selected.baseline?.version??0,
snapshot:{...fields,
sources:[...new Map([...(fields.sources??[]),...dependencies.sources,source.reference].map(r=>[canonicalJson(r),r])).values()]},
reason:selected.reason};
  const old=db.prepare('SELECT result_json FROM root_operations WHERE id=?').get(writeId);
if(!old&&selected.baseline){
const current=knowledge.version(w,selected.id,selected.baseline.version);
if(current.version.fingerprint!==selected.baseline.fingerprint||current.item.currentVersion!==selected.baseline.version||current.item.revision!==selected.baseline.revision)fail('REVISION_CONFLICT');
}
  runTransaction(db,()=>{
const prior=db.prepare('SELECT request_digest FROM knowledge_reception_writes WHERE operation_id=?').get(writeId),digest=requestDigest(w,actor,{action:'knowledge-confirm',
input:write});
if(prior){
if(prior.request_digest!==digest)fail('OPERATION_CONFLICT');
return;
}db.prepare('INSERT INTO knowledge_reception_writes VALUES(?,?,?,?,?,?,?,?,?,?)').run(writeId,w,actor.id,digest,input.operationId,selected.index,sourceId,selected.relation,JSON.stringify(scopeList),JSON.stringify(write));
},fail);
  const confirmed=await knowledge.confirm(write,signal),mapping=db.prepare('SELECT * FROM knowledge_reception_mappings WHERE operation_id=?').get(writeId);
if(!mapping)fail('STORAGE_UNKNOWN');
const local={workspaceId:w,
id:confirmed.id,
version:confirmed.version.version,
fingerprint:confirmed.version.fingerprint};
return {...result,
knowledge:{state:confirmed.changed?'accepted':'unchanged',
local},
sourceMapping:{external,
local,
relation:selected.relation,
originId,
sourceReference:source.reference as Extract<KnowledgeSourceSnapshot['reference'],{
kind:'package'
}>},
reason:null,
actualScope:scopeList,
nextStep:null};

}
 function alreadyAdopted(input:KnowledgeReceptionInput,selected:KnowledgeReceptionSelection,material:PackageMaterialReceipt):KnowledgeReceptionItemResult|null{
 const intent=db.prepare('SELECT * FROM knowledge_reception_writes WHERE operation_id=?').get(child(input.operationId,'knowledge',selected.index));
if(!intent||selected.action!=='new'||selected.snapshot!==null)return null;
 const candidateRow=db.prepare('SELECT snapshot_json FROM knowledge_package_sources WHERE id=? AND workspace_id=?').get(String(intent.source_id),w);
if(!candidateRow)return fail('STORAGE_UNKNOWN');
const candidate=JSON.parse(String(candidateRow.snapshot_json)) as KnowledgeSourceSnapshot;
if(candidate.origin.kind!=='package'||candidate.reference.kind!=='package')return fail('STORAGE_UNKNOWN');
 const found=db.prepare(`SELECT s.snapshot_json,m.knowledge_id,m.version,m.fingerprint FROM knowledge_reception_mappings m JOIN knowledge_package_sources s ON s.id=m.source_id WHERE m.workspace_id=? AND json_extract(s.snapshot_json,'$.origin.originId')=? AND json_extract(s.snapshot_json,'$.origin.declaration.namespace')=? AND json_extract(s.snapshot_json,'$.origin.declaration.item_id')=? AND json_extract(s.snapshot_json,'$.reference.version')=? AND json_extract(s.snapshot_json,'$.reference.fingerprint')=? AND m.scope_json=? AND m.relation=? ORDER BY m.rowid LIMIT 1`).get(w,candidate.origin.originId,candidate.origin.declaration.namespace,candidate.origin.declaration.item_id,candidate.reference.version,candidate.reference.fingerprint,String(intent.scope_json),selected.relation);
if(!found)return null;
 const original=JSON.parse(String(found.snapshot_json)) as KnowledgeSourceSnapshot;
if(original.origin.kind!=='package'||original.reference.kind!=='package')return fail('STORAGE_UNKNOWN');
const local={workspaceId:w,
id:String(found.knowledge_id),
version:Number(found.version),
fingerprint:String(found.fingerprint)},external=selected.external;
if(!external||knowledge.version(w,local.id,local.version).version.fingerprint!==local.fingerprint)return fail('STORAGE_UNKNOWN');
return {index:selected.index,
external,
knowledge:{state:'unchanged',
local},
semantics:{state:'not_requested',
reason:'未启用语义引擎。'},
reason:null,
actualScope:JSON.parse(String(intent.scope_json)),
nextStep:null,
materials:material.materials.flatMap(m=>m.content?[m.content]:[]),
sourceMapping:{external,
local,
relation:selected.relation,
originId:original.origin.originId,
sourceReference:original.reference},
externalConfirmation:original.origin.declaration.snapshot.external_confirmation??null};
}
 function committedItem(input:KnowledgeReceptionInput,selected:KnowledgeReceptionSelection,material:PackageMaterialReceipt):KnowledgeReceptionItemResult|null{
  const writeId=child(input.operationId,'knowledge',selected.index),row=db.prepare('SELECT * FROM root_operations WHERE id=?').get(writeId);
if(!row)return null;
  const intent=db.prepare('SELECT * FROM knowledge_reception_writes WHERE operation_id=?').get(writeId),mapping=db.prepare('SELECT * FROM knowledge_reception_mappings WHERE operation_id=?').get(writeId);
if(!intent||!mapping)return fail('STORAGE_UNKNOWN');
if(row.workspace_id!==w||row.actor_id!==actor.id||row.request_digest!==intent.request_digest||intent.parent_operation_id!==input.operationId||intent.item_index!==selected.index)fail('STORAGE_UNKNOWN');
  const receipt=JSON.parse(String(row.result_json)) as KnowledgeReceipt,sourceRow=db.prepare('SELECT snapshot_json FROM knowledge_package_sources WHERE workspace_id=? AND id=?').get(w,String(intent.source_id));
if(!sourceRow||receipt.contract!=='aurora.knowledge-receipt/1'||receipt.workspaceId!==w||receipt.operationId!==writeId||receipt.id!==selected.id||mapping.knowledge_id!==receipt.id||mapping.version!==receipt.version.version||mapping.fingerprint!==receipt.version.fingerprint)fail('STORAGE_UNKNOWN');
  const source=JSON.parse(String(sourceRow!.snapshot_json)) as KnowledgeSourceSnapshot;
if(source.origin.kind!=='package'||source.reference.kind!=='package')return fail('STORAGE_UNKNOWN');
const external={namespace:source.origin.declaration.namespace,
item_id:source.origin.declaration.item_id,
item_version:source.origin.declaration.item_version,
fingerprint:source.reference.fingerprint};
if(canonicalJson(external)!==canonicalJson(selected.external))fail('STORAGE_UNKNOWN');
const local={workspaceId:w,
id:receipt.id,
version:receipt.version.version,
fingerprint:receipt.version.fingerprint};
return {index:selected.index,
external,
knowledge:{state:receipt.changed?'accepted':'unchanged',
local},
semantics:{state:'not_requested',
reason:'未启用语义引擎。'},
reason:null,
actualScope:JSON.parse(String(intent.scope_json)),
nextStep:null,
materials:material.materials.flatMap(m=>m.content?[m.content]:[]),
sourceMapping:{external,
local,
relation:source.origin.relation,
originId:source.origin.originId,
sourceReference:source.reference},
externalConfirmation:source.origin.declaration.snapshot.external_confirmation??null};

}
 async function continueSealedWrite(input:KnowledgeReceptionInput,selected:KnowledgeReceptionSelection,material:PackageMaterialReceipt,signal?:AbortSignal){
const id=child(input.operationId,'knowledge',selected.index),intent=db.prepare('SELECT * FROM knowledge_reception_writes WHERE operation_id=?').get(id);
if(!intent)return null;
if(intent.workspace_id!==w||intent.actor_id!==actor.id||intent.parent_operation_id!==input.operationId||intent.item_index!==selected.index)fail('STORAGE_UNKNOWN');
const write=parseKnowledgeWrite(JSON.parse(String(intent.input_json)));
if(write.operationId!==id||write.workspaceId!==w||write.id!==selected.id||requestDigest(w,actor,{action:'knowledge-confirm',
input:write})!==intent.request_digest)fail('STORAGE_UNKNOWN');
await knowledge.confirm(write,signal);
return committedItem(input,selected,material)??fail('STORAGE_UNKNOWN');
}
 async function finish(r:Row,bytes:PackageMaterialBytes,signal?:AbortSignal){
const input=JSON.parse(String(r.input_json)) as KnowledgeReceptionInput,done=original(r);
if(done)return done;
if(requestDigest(w,actor,request(input))!==r.request_digest)fail('OPERATION_CONFLICT');
signal?.throwIfAborted();
scope(w);
const prior=materials.operation(w,input.material.operationId);
const material=prior?.receipt??(bytes===null&&prior?await materials.resume(w,input.material.operationId,signal):await materials.save(input.material,bytes,signal));
if(canonicalJson(materials.operation(w,input.material.operationId)!.input)!==canonicalJson(input.material))fail('OPERATION_CONFLICT');
let originId=material.origin.id;
if(input.originOperationId){
const related=materials.operation(w,input.originOperationId);
if(!related?.receipt)fail('FORBIDDEN');
originId=related!.receipt!.origin.id;
}
  const items:KnowledgeReceptionItemResult[]=[];
for(const selected of input.items){
signal?.throwIfAborted();
scope(w);
const resultId=child(input.operationId,'result',selected.index),saved=savedItem(input,selected,actor);
if(saved){
items.push(saved);
continue;
}let result:KnowledgeReceptionItemResult;
try{
const committed=committedItem(input,selected,material);
if(committed)result=committed;
else{
if(input.originOperationId){
const basis=materials.operation(w,input.originOperationId);
if(!basis?.receipt||basis.receipt.origin.id!==originId||basis.sourceQualification==='changed'||basis.sourceQualification==='unavailable')fail('FORBIDDEN');
}result=await continueSealedWrite(input,selected,material,signal)??await accept(input,selected,material,originId,signal);
}
}catch(e){
if(signal?.aborted)throw e;
if(e instanceof RootCommandError&&e.code==='STORAGE_UNKNOWN')throw e;
const adopted=e instanceof Error&&e.message.includes('external already adopted')?alreadyAdopted(input,selected,material):null;
if(adopted){
result=adopted;
}else{
const d=material.inspection.declaration?.items[selected.index],item=d?.item;
const conflict=e instanceof RootCommandError&&['REVISION_CONFLICT','OPERATION_CONFLICT'].includes(e.code)||e instanceof Error&&e.message.includes('external same-version conflict');
result={index:selected.index,
external:item&&d?.fingerprint?{namespace:item.namespace,
item_id:item.item_id,
item_version:item.item_version,
fingerprint:d.fingerprint}:null,
knowledge:{state:conflict?'conflict':'failed',
local:null},
semantics:{state:'not_requested',
reason:'未启用语义引擎。'},
reason:conflict?'准确来源同版内容或本地基准已冲突；未覆盖原知识。':'本项未能确认；原材料与成功项保持。',
actualScope:[],
nextStep:'核对准确原因并作新的明确选择；不重放成功项。',
materials:material.materials.flatMap(m=>m.content?[m.content]:[]),
sourceMapping:null,
externalConfirmation:item?.snapshot.external_confirmation??null};
}
}items.push(runOperation(db,w,actor,resultId,{action:'knowledge-package.item-result',
parent:input.operationId,
index:selected.index},()=>({contract:'aurora.knowledge-reception-item-receipt/1' as const,
workspaceId:w,
operationId:resultId,
parentOperationId:input.operationId,
result:committedItem(input,selected,material)??result}),fail).result);
}
  return runOperation(db,w,actor,input.operationId,request(input),()=>({contract:'aurora.knowledge-reception-receipt/1',
receiptId:String(r.receipt_id),
operationId:input.operationId,
requestDigest:String(r.request_digest),
workspaceRef:w,
package:material.inspection.declaration?.header&&material.inspection.declaration.manifestDigest?{producer_id:material.inspection.declaration.header.producer_id,
package_id:material.inspection.declaration.header.package_id,
package_version:material.inspection.declaration.header.package_version,
manifestDigest:material.inspection.declaration.manifestDigest}:null,
items,
actor,
recordedAt:new Date().toISOString()} as KnowledgeReceptionReceipt),fail);

}
 return {operation,
 declaredSource(version){scope(version.workspaceId);return declaredSource(db,w,actor.id,version);},
 readDeclarations(binding,signal){scope(binding.source.reference.workspaceId);return readDeclarations(w,knowledge,materials,binding,signal);},
directory(space,offset=0){
scope(space);
if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)fail('INVALID_INPUT');
const total=Number(db.prepare('SELECT count(*) n FROM knowledge_reception_intents WHERE workspace_id=? AND actor_id=?').get(w,actor.id)!.n),rows=db.prepare('SELECT p.*,o.id completed FROM knowledge_reception_intents p LEFT JOIN root_operations o ON o.id=p.operation_id WHERE p.workspace_id=? AND p.actor_id=? ORDER BY p.started_at DESC,p.operation_id LIMIT 50 OFFSET ?').all(w,actor.id,offset);
const items=rows.map(r=>{
const input=JSON.parse(String(r.input_json)) as KnowledgeReceptionInput;
return {operationId:String(r.operation_id),
status:r.completed?'completed' as const:'pending' as const,
name:input.material.source.kind==='delivery'?'准确已接收包':input.material.source.name,
recordedAt:String(r.started_at)};
});
return {contract:'aurora.knowledge-receptions/1',
workspaceId:w,
offset,
total,
items,
nextOffset:offset+items.length<total?offset+items.length:null};
},
async receive(value,bytes,signal){
let input:KnowledgeReceptionInput;
try{
input=parseKnowledgeReception(value);
}catch(e){
if(e instanceof KnowledgeInputError)return fail('INVALID_INPUT');
throw e;
}scope(input.workspaceId);
const digest=requestDigest(w,actor,request(input));
let r=row(w,input.operationId);
if(r&&r.request_digest!==digest)fail('OPERATION_CONFLICT');
if(!r){
signal?.throwIfAborted();
runTransaction(db,()=>{
if(db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId)||db.prepare('SELECT 1 FROM content_intents WHERE operation_id=?').get(input.operationId)||db.prepare('SELECT 1 FROM knowledge_package_intents WHERE operation_id=?').get(input.operationId)||db.prepare('SELECT 1 FROM knowledge_reception_writes WHERE operation_id=?').get(input.operationId))fail('OPERATION_CONFLICT');
db.prepare('INSERT INTO knowledge_reception_intents VALUES(?,?,?,?,?,?,?,?)').run(input.operationId,w,actor.id,actor.name,digest,JSON.stringify(input),randomUUID(),new Date().toISOString());
for(const selected of input.items){
const id=child(input.operationId,'result',selected.index);
if(id===input.material.operationId)fail('OPERATION_CONFLICT');
db.prepare('INSERT INTO knowledge_reception_steps VALUES(?,?,?,?,?,?)').run(id,w,actor.id,requestDigest(w,actor,{action:'knowledge-package.item-result',
parent:input.operationId,
index:selected.index}),input.operationId,selected.index);
}
},fail);
r=row(w,input.operationId)!;
}return finish(r,bytes,signal);
},
async resume(space,id,signal){
const r=row(space,id);
if(!r)return fail('NOT_FOUND');
return finish(r,null,signal);
}};
}
