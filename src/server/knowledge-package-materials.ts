import {projectKnowledgeDelivery} from '../shared/knowledge-reception-projection.ts';
import {parsePackageKnowledgeDraft} from '../shared/knowledge-package-input.ts';
import type {PackageKnowledgeDraftInput,PackageKnowledgeDraft} from '../shared/knowledge-package-contracts.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {ContentCommands,StoreContentInput,StoredContent} from '../shared/content-contracts.ts';
import type {KnowledgeSources} from '../shared/knowledge-source-contracts.ts';
import type {PackagePreflightInput,PackageMaterialInput,PackagePreflight,PackageMaterialOperation,PackageMaterialReceipt,PackageMaterialDirectory,PackageMaterialPlan,PackageMaterialEntry} from '../shared/knowledge-package-contracts.ts';
import {RootCommandError} from './root-commands.ts';
import {createHash,randomUUID} from 'node:crypto';
import {MIMEType} from 'node:util';
import {canonicalJson} from '../shared/canonical-json.ts';
import {parsePackagePreflight,parsePackageMaterialInput} from '../shared/knowledge-package-input.ts';
import {knowledgeId as uuid,knowledgeInteger as integer,KnowledgeInputError} from '../shared/knowledge-input.ts';
import {readKnowledgePackage} from './knowledge-package-reader.ts';
import {checkPackageSignal} from './knowledge-package-transport.ts';
import {ContentError} from './content-errors.ts';
import {requestDigest,runOperation,runTransaction,storageAvailable} from './reliable-operations.ts';
import type {SQLOutputValue} from 'node:sqlite';
export type PackageMaterialBytes={kind:'zip';bytes:Uint8Array}|{kind:'directory';files:{path:string;bytes:Uint8Array}[]}|null;
export interface PackageMaterialCommands {
 draft(input:PackageKnowledgeDraftInput,bytes:PackageMaterialBytes,signal?:AbortSignal):Promise<PackageKnowledgeDraft>;
 inspect(input:PackagePreflightInput,bytes:PackageMaterialBytes,signal?:AbortSignal):Promise<PackagePreflight>;
 save(input:PackageMaterialInput,bytes:PackageMaterialBytes,signal?:AbortSignal):Promise<PackageMaterialReceipt>;
 resume(workspaceId:string,operationId:string,signal?:AbortSignal):Promise<PackageMaterialReceipt>;
 operation(workspaceId:string,operationId:string):PackageMaterialOperation|null;
 directory(workspaceId:string,offset?:number):PackageMaterialDirectory;
 readMaterial(workspaceId:string,operationId:string,index:number,signal?:AbortSignal):Promise<{content:StoredContent;bytes:Uint8Array}>;
}
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const fail=(code:ConstructorParameters<typeof RootCommandError>[0]):never=>{throw new RootCommandError(code);};
const request=(input:PackageMaterialInput)=>({action:'knowledge-package.materials.save',input});
function childId(root:string,role:string,path:string){const bytes=createHash('sha256').update(canonicalJson([root,role,path])).digest().subarray(0,16);bytes[6]=(bytes[6]!&15)|64;bytes[8]=(bytes[8]!&63)|128;const s=bytes.toString('hex');return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`;}
type Row=Record<string,SQLOutputValue>;
export function createPackageMaterialCommands(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor,contents:ContentCommands,sources:KnowledgeSources):PackageMaterialCommands {
 const actor=Object.freeze({...suppliedActor});
 function scope(w:string){if(w!==workspaceId)fail('FORBIDDEN');if(!storageAvailable(db))fail('STORAGE_UNKNOWN');}
 function parse<T>(fn:()=>T){try{return fn();}catch(e){if(e instanceof KnowledgeInputError)fail('INVALID_INPUT');throw e;}}
 async function prepare(value:PackagePreflightInput,bytes:PackageMaterialBytes,signal?:AbortSignal){
  const input=parse(()=>parsePackagePreflight(value));scope(input.workspaceId);checkPackageSignal(signal);let sourceBytes:Uint8Array|null=null,delivery:PackageMaterialPlan['origin']['delivery']=null;
  let rawFiles:{path:string;bytes:Uint8Array}[]=[];
  if(input.source.kind==='delivery'){
   if(bytes!==null)fail('INVALID_INPUT');const preview=await sources.read(workspaceId,input.source.reference,signal);delivery=preview.snapshot;
   if(!delivery.content||delivery.content.representation.kind!=='original_bytes')return fail('INVALID_STATE');
   const exact=await contents.read(workspaceId,delivery.content.id,signal?{signal}:{});sources.verify(workspaceId,delivery);sourceBytes=exact.bytes;
  }else if(input.source.kind==='zip'){
   if(bytes?.kind!=='zip')return fail('INVALID_INPUT');sourceBytes=Buffer.from(bytes.bytes);if(sourceBytes.byteLength!==input.source.sizeBytes||sha(sourceBytes)!==input.source.sha256)throw new ContentError('CONTENT_MISMATCH');
  }else{
   if(bytes?.kind!=='directory'||bytes.files.length!==input.source.files.length)return fail('INVALID_INPUT');rawFiles=bytes.files.map(f=>({path:f.path,bytes:Buffer.from(f.bytes)}));
   for(const [index,f]of rawFiles.entries()){checkPackageSignal(signal);const expected=input.source.files[index]!;if(f.path!==expected.path||f.bytes.byteLength!==expected.sizeBytes||sha(f.bytes)!==expected.sha256)throw new ContentError('CONTENT_MISMATCH');}
  }
  const read=sourceBytes?await readKnowledgePackage({kind:'zip',bytes:sourceBytes},signal?{signal}:{}):await readKnowledgePackage({kind:'directory',entries:(async function*(){for(const f of rawFiles)yield {path:f.path,kind:'file' as const,bytes:f.bytes};})()},signal?{signal}:{});
  if(delivery)sources.verify(workspaceId,delivery);scope(input.workspaceId);checkPackageSignal(signal);
  const preflight:PackagePreflight={contract:'aurora.knowledge-package-preflight/1',workspaceId,inspection:read.inspection,inspectionDigest:sha(canonicalJson(read.inspection))};
  return {input,read,sourceBytes,delivery,preflight};
 }
 function row(w:string,id:string){scope(w);if(!uuid(id))fail('INVALID_INPUT');const r=db.prepare('SELECT * FROM knowledge_package_intents WHERE operation_id=?').get(id);if(r&&(r.workspace_id!==workspaceId||r.actor_id!==actor.id))fail('FORBIDDEN');return r;}
 function data(r:Row){return {input:JSON.parse(String(r.input_json)) as PackageMaterialInput,plan:JSON.parse(String(r.plan_json)) as PackageMaterialPlan};}
 function qualification(plan:PackageMaterialPlan){scope(workspaceId);if(plan.origin.delivery)sources.verify(workspaceId,plan.origin.delivery);}
 function completed(r:Row):PackageMaterialReceipt|null{const previous=db.prepare('SELECT * FROM root_operations WHERE id=?').get(String(r.operation_id));if(!previous)return null;if(previous.workspace_id!==workspaceId||previous.actor_id!==actor.id||previous.request_digest!==r.request_digest)fail('STORAGE_UNKNOWN');const receipt=JSON.parse(String(previous.result_json)) as PackageMaterialReceipt;if(receipt.contract!=='aurora.knowledge-package-material-receipt/1')fail('STORAGE_UNKNOWN');return receipt;}
 function materials(plan:PackageMaterialPlan):PackageMaterialEntry[]{return plan.entries.map(e=>{
  if(e.reason)return {path:e.path,role:e.role,state:'blocked',reason:e.reason,content:null,operationId:null};
  if(e.existing)return {path:e.path,role:e.role,state:'saved',reason:null,content:e.existing,operationId:e.existing.operationId};
  const op=e.input?contents.operation(workspaceId,e.input.operationId):null;return {path:e.path,role:e.role,state:op?.receipt?'saved':'pending',reason:op?.receipt?null:'原保存结果尚待核对；未派发或查不到均不当作已明确未执行。',content:op?.receipt?.content??null,operationId:e.input?.operationId??null};
 });}
 function operation(w:string,id:string):PackageMaterialOperation|null{const r=row(w,id);if(!r)return null;const {input,plan}=data(r);let sourceQualification:PackageMaterialOperation['sourceQualification']='not_applicable';if(plan.origin.delivery){try{qualification(plan);sourceQualification='current';}catch(e){if(e instanceof RootCommandError&&e.code==='STORAGE_UNKNOWN')throw e;sourceQualification=e instanceof RootCommandError&&e.code==='REVISION_CONFLICT'?'changed':'unavailable';}}const receipt=completed(r);return {contract:'aurora.knowledge-package-operation/1',workspaceId,operationId:id,status:receipt?'completed':'pending',sourceQualification,input,inspection:plan.inspection,materials:receipt?.materials??materials(plan),receipt,startedAt:String(r.started_at)};}
 async function finish(r:Row,loaded:Awaited<ReturnType<typeof prepare>>|null,signal?:AbortSignal):Promise<PackageMaterialReceipt>{
  const {input,plan}=data(r);checkPackageSignal(signal);const previous=completed(r);if(previous)return previous;qualification(plan);
  for(const entry of plan.entries){checkPackageSignal(signal);qualification(plan);if(entry.reason)continue;
   if(entry.existing){await contents.read(workspaceId,entry.existing.id,signal?{signal}:{});continue;}
   const i=entry.input!;let bytes:Uint8Array|undefined;
   if(loaded)bytes=entry.role==='transport'?loaded.sourceBytes??undefined:entry.role==='manifest'?loaded.read.manifestBytes??undefined:loaded.read.payloads.get(entry.path);
   if(bytes){if(i.purpose==='knowledge_package_transport')await contents.savePackageTransport({...i,purpose:i.purpose},bytes,signal?{signal}:{});else await contents.save(i,bytes,signal?{signal}:{});}
   else{try{await contents.resume(workspaceId,i.operationId,signal?{signal}:{});}catch(e){if(e instanceof RootCommandError&&e.code==='NOT_FOUND')throw new ContentError('CONTENT_NOT_READY');throw e;}}
   const op=contents.operation(workspaceId,i.operationId);if(!op?.receipt)throw new ContentError('CONTENT_NOT_READY');await contents.read(workspaceId,op.receipt.content.id,signal?{signal}:{});
  }
  checkPackageSignal(signal);qualification(plan);const result=materials(plan);if(result.some(m=>m.state==='pending'))throw new ContentError('CONTENT_NOT_READY');
  return runOperation(db,workspaceId,actor,input.operationId,request(input),()=>({contract:'aurora.knowledge-package-material-receipt/1',receiptId:String(r.receipt_id),workspaceId,operationId:input.operationId,requestDigest:String(r.request_digest),intent:'save_materials',origin:plan.origin,inspection:plan.inspection,materials:result,actor:{kind:'local',id:String(r.actor_id),name:String(r.actor_name)},recordedAt:new Date().toISOString(),knowledge:'not_requested',semantics:'not_requested'} as PackageMaterialReceipt),fail);
 }
 return {
  async draft(value,bytes,signal){const input=parse(()=>parsePackageKnowledgeDraft(value)),prepared=await prepare({workspaceId:input.workspaceId,source:input.source},bytes,signal),row=prepared.read.inspection.declaration?.items[input.index],item=row?.item;if(!item||!row.fingerprint)fail('INVALID_STATE');const payload=[...prepared.read.payloads.values()].find(b=>sha(b)===item!.snapshot.body.sha256);if(!payload)fail('INVALID_STATE');let body:string;try{body=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(payload);}catch{return fail('INVALID_STATE');}return {contract:'aurora.knowledge-package-draft/1',workspaceId,index:input.index,inspectionDigest:prepared.preflight.inspectionDigest,external:{namespace:item!.namespace,item_id:item!.item_id,item_version:item!.item_version,fingerprint:row!.fingerprint!},bodySha256:item!.snapshot.body.sha256,snapshot:projectKnowledgeDelivery(item!,body),formalKnowledge:'not_requested',semantics:'not_requested'};},
  async inspect(value,bytes,signal){return (await prepare(value,bytes,signal)).preflight;},
  async save(value,bytes,signal){
   const input=parse(()=>parsePackageMaterialInput(value));scope(input.workspaceId);checkPackageSignal(signal);const digest=requestDigest(workspaceId,actor,request(input)),prior=row(workspaceId,input.operationId);if(prior&&prior.request_digest!==digest)fail('OPERATION_CONFLICT');
   const loaded=await prepare({workspaceId:input.workspaceId,source:input.source},bytes,signal);if(loaded.preflight.inspectionDigest!==input.inspectionDigest)fail('REVISION_CONFLICT');
   let r=prior;
   if(!r){const entries:PackageMaterialPlan['entries']=[],lookup=new Map(loaded.read.inspection.files.map(f=>[f.path,f]));
    const add=(path:string,role:PackageMaterialEntry['role'],payload:Uint8Array|null,mediaType:string,existing:StoredContent|null=null)=>{
     const base=role==='transport'&&input.source.kind==='zip'?input.source.name:path.split('/').at(-1)!;
     const name=base.length<=255?base:`知识包材料-${entries.length}.bin`;
     const intent:StoreContentInput|null=payload?{workspaceId,operationId:childId(input.operationId,role,path),name,sizeBytes:payload.byteLength,sha256:sha(payload),mediaType,representation:{kind:'original_bytes'},...(role==='transport'?{purpose:'knowledge_package_transport' as const}:{})}:null;
     entries.push({path,role,input:existing?null:intent,reason:!payload&&!existing?'所选清单文件缺失或真实bytes未通过核对，未保存该载荷。':null,existing});
    };
    if(loaded.sourceBytes){const existing=loaded.delivery?.content??null;add(input.source.kind==='zip'?input.source.name:existing?.name??'received.zip','transport',loaded.sourceBytes,'application/zip',existing);}
    for(const path of input.selectedPaths){if(path==='manifest.json'){add(path,'manifest',loaded.read.manifestBytes,'application/json');continue;}const f=lookup.get(path);if(!f)fail('INVALID_INPUT');add(path,'payload',loaded.read.payloads.get(path)??null,new MIMEType(f!.mediaType).essence);}
    const plan:PackageMaterialPlan={inspection:loaded.read.inspection,origin:{id:randomUUID(),trust:'unverified',source:input.source,delivery:loaded.delivery},entries};checkPackageSignal(signal);if(loaded.delivery)sources.verify(workspaceId,loaded.delivery);
    runTransaction(db,()=>{const latest=row(workspaceId,input.operationId);if(latest){if(latest.request_digest!==digest)fail('OPERATION_CONFLICT');return;}
     if(db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId)||db.prepare('SELECT 1 FROM content_intents WHERE operation_id=?').get(input.operationId))fail('OPERATION_CONFLICT');
     db.prepare('INSERT INTO knowledge_package_intents VALUES(?,?,?,?,?,?,?,?,?)').run(input.operationId,workspaceId,actor.id,actor.name,digest,JSON.stringify(input),JSON.stringify(plan),randomUUID(),new Date().toISOString());
    },fail);r=row(workspaceId,input.operationId)!;
   }
   return finish(r,loaded,signal);
  },
  async resume(w,id,signal){const r=row(w,id);if(!r)return fail('NOT_FOUND');return finish(r,null,signal);},
  operation,
  directory(w,offset=0){scope(w);if(!integer(offset)||offset>1000000)fail('INVALID_INPUT');const total=Number(db.prepare('SELECT count(*) n FROM knowledge_package_intents WHERE workspace_id=? AND actor_id=?').get(w,actor.id)!.n),rows=db.prepare('SELECT p.*,o.id completed FROM knowledge_package_intents p LEFT JOIN root_operations o ON o.id=p.operation_id WHERE p.workspace_id=? AND p.actor_id=? ORDER BY p.started_at DESC,p.operation_id LIMIT 50 OFFSET ?').all(w,actor.id,offset);
   const items=rows.map(r=>{const {input,plan}=data(r);const name=input.source.kind==='delivery'?plan.origin.delivery?.title??'准确已接收文件':input.source.name;return {operationId:String(r.operation_id),name,status:r.completed?'completed' as const:'pending' as const,recordedAt:String(r.started_at)};});return {contract:'aurora.knowledge-package-materials/1',workspaceId,offset,total,items,nextOffset:offset+items.length<total?offset+items.length:null};
  },
  async readMaterial(w,id,index,signal){const r=row(w,id);if(!r)return fail('NOT_FOUND');const {plan}=data(r);qualification(plan);if(!integer(index)||index>=plan.entries.length)fail('INVALID_INPUT');const material=(completed(r)?.materials??materials(plan))[index]!;if(!material.content)fail('INVALID_STATE');const exact=await contents.read(w,material.content!.id,signal?{signal}:{});qualification(plan);return exact;},
 };
}
