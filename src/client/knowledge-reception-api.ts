import {parseKnowledgeSourceRef} from '../shared/knowledge-input.ts';
import {canonical} from '../shared/reliable-request-json.ts';
import type {KnowledgeReceptionInput,KnowledgeReceptionOperation,KnowledgeReceptionDirectory} from '../shared/knowledge-reception-contracts.ts';
import type {KnowledgeReceptionReceipt} from '../shared/knowledge-delivery-contracts.ts';
import {parseKnowledgeReception} from '../shared/knowledge-reception-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {packageMaterialOperation} from './knowledge-package-api.ts';
import type {PackageSelectedFiles} from './knowledge-package-api.ts';
import {managementValidation as v,ManagementClientError} from './management-api.ts';
import {storedContent} from './content-api.ts';
const hash=(x:unknown):x is string=>v.str(x)&&/^[a-f0-9]{64}$/u.test(x),local=(x:unknown,w:string)=>v.record(x)&&x.workspaceId===w&&v.id(x.id)&&v.integer(x.version)&&x.version>0&&hash(x.fingerprint);
export function receptionReceipt(x:unknown,w:string,id:string):x is KnowledgeReceptionReceipt{
return v.record(x)&&x.contract==='aurora.knowledge-reception-receipt/1'&&x.workspaceRef===w&&x.operationId===id&&v.id(x.receiptId)&&hash(x.requestDigest)&&v.instant(x.recordedAt)&&v.record(x.actor)&&x.actor.kind==='local'&&v.owner(x.actor)&&(x.package===null||v.record(x.package)&&v.str(x.package.producer_id)&&v.str(x.package.package_id)&&v.integer(x.package.package_version)&&x.package.package_version>0&&hash(x.package.manifestDigest))&&Array.isArray(x.items)&&x.items.length>0&&x.items.length<=2000&&x.items.every(i=>v.record(i)&&v.integer(i.index)&&(i.external===null||v.record(i.external)&&v.str(i.external.namespace)&&v.str(i.external.item_id)&&v.integer(i.external.item_version)&&i.external.item_version>0&&hash(i.external.fingerprint))&&v.record(i.knowledge)&&(['accepted','unchanged'].includes(String(i.knowledge.state))?i.external!==null&&local(i.knowledge.local,w)&&v.record(i.sourceMapping)&&canonicalJson(i.sourceMapping.external)===canonicalJson(i.external)&&canonicalJson(i.sourceMapping.local)===canonicalJson(i.knowledge.local)&&['original','adapted','derived'].includes(String(i.sourceMapping.relation))&&v.id(i.sourceMapping.originId)&&v.record(i.sourceMapping.sourceReference)&&i.sourceMapping.sourceReference.kind==='package'&&i.sourceMapping.sourceReference.workspaceId===w&&v.id(i.sourceMapping.sourceReference.id)&&v.record(i.external)&&i.sourceMapping.sourceReference.version===i.external.item_version&&i.sourceMapping.sourceReference.fingerprint===i.external.fingerprint:['blocked','conflict','failed','unknown'].includes(String(i.knowledge.state))&&i.knowledge.local===null&&i.sourceMapping===null)&&v.record(i.semantics)&&['not_requested','pending','unsupported','blocked','failed'].includes(String(i.semantics.state))&&(i.semantics.reason===null||v.str(i.semantics.reason))&&(i.reason===null||v.str(i.reason))&&(i.nextStep===null||v.str(i.nextStep))&&Array.isArray(i.actualScope)&&i.actualScope.every(v.str)&&Array.isArray(i.materials)&&i.materials.every(c=>storedContent(c,w)))&&new Set(x.items.map(i=>i.index)).size===x.items.length;
}
function receptionOperation(x:unknown,w:string,id:string):x is KnowledgeReceptionOperation{
try{
if(!v.record(x)||x.contract!=='aurora.knowledge-reception-operation/1'||x.workspaceId!==w||x.operationId!==id||!v.instant(x.startedAt))return false;
const input=parseKnowledgeReception(x.input);
if(input.workspaceId!==w||input.operationId!==id||x.materials!==null&&(!packageMaterialOperation(x.materials,w,input.material.operationId)||canonicalJson(x.materials.input)!==canonicalJson(input.material)))return false;
if(x.status==='pending')return x.receipt===null;
if(x.status!=='completed'||!receptionReceipt(x.receipt,w,id)||!packageMaterialOperation(x.materials,w,input.material.operationId)||!x.materials.receipt)return false;
const inspection=x.materials.inspection,header=inspection.declaration?.header,expectedPackage=header&&inspection.declaration?.manifestDigest?{producer_id:header.producer_id,
package_id:header.package_id,
package_version:header.package_version,
manifestDigest:inspection.declaration.manifestDigest}:null;
if(canonicalJson(x.receipt.package)!==canonicalJson(expectedPackage)||x.receipt.items.length!==input.items.length)return false;
return x.receipt.items.every((result,n)=>{
if(result.index!==input.items[n]?.index)return false;
const declaration=inspection.declaration?.items[result.index],item=declaration?.item,external=item&&declaration.fingerprint?{namespace:item.namespace,
item_id:item.item_id,
item_version:item.item_version,
fingerprint:declaration.fingerprint}:null;
return canonicalJson(result.external)===canonicalJson(external)&&canonicalJson(result.externalConfirmation)===canonicalJson(item?.snapshot.external_confirmation??null);
});
}catch{
return false;
}
}
export function createKnowledgeReceptionClient(fetchRequest:typeof fetch=globalThis.fetch){
async function request<T>(path:string,validate:(x:unknown)=>x is T,body?:BodyInit,signal?:AbortSignal,json=false){
let r:Response;
try{
r=await fetchRequest(path,{method:body?'POST':'GET',
headers:body?{'X-Aurora-Request':'1',
...(json?{'Content-Type':'application/json'}:{})}:{},
...(body?{body}:{}),
signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60000)]):AbortSignal.timeout(60000)});
}catch{
throw new ManagementClientError(body?'OUTCOME_UNKNOWN':'NETWORK_ERROR');
}let x:unknown;
try{
x=await r.json();
}catch{
throw new ManagementClientError(body?'OUTCOME_UNKNOWN':'INVALID_RESPONSE');
}if(!r.ok)throw new ManagementClientError(r.status>=500?'OUTCOME_UNKNOWN':v.record(x)&&v.record(x.error)&&v.str(x.error.code)?x.error.code:'INVALID_RESPONSE',r.status);
if(!validate(x))throw new ManagementClientError(body?'OUTCOME_UNKNOWN':'INVALID_RESPONSE');
return x;
}
 async function bound(r:KnowledgeReceptionReceipt,input:KnowledgeReceptionInput){
const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical({workspaceId:input.workspaceId,
actor:r.actor,
action:'knowledge-package.receive',
input}))),digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
if(digest!==r.requestDigest)throw new ManagementClientError('OUTCOME_UNKNOWN');
if(r.items.length!==input.items.length||r.items.some((i,n)=>i.index!==input.items[n]?.index||['accepted','unchanged'].includes(i.knowledge.state)&&canonicalJson(i.external)!==canonicalJson(input.items[n]?.external)))throw new ManagementClientError('OUTCOME_UNKNOWN');
for(const i of r.items)if(i.sourceMapping)try{
parseKnowledgeSourceRef(i.sourceMapping.sourceReference);
}catch{
throw new ManagementClientError('OUTCOME_UNKNOWN');
}return r;
}
 async function receive(value:KnowledgeReceptionInput,files:PackageSelectedFiles|null,signal?:AbortSignal){
const input=parseKnowledgeReception(value);
let body:BodyInit;
if(files!==null){
const form=new FormData();
form.append('request',new Blob([JSON.stringify(input)],{type:'application/json'}),'request.json');
files.forEach((f,n)=>form.append(`file${n}`,f.file,f.file.name));
body=form;
}else body=JSON.stringify(input);
return bound(await request('/api/knowledge-packages/receptions',(x):x is KnowledgeReceptionReceipt=>receptionReceipt(x,input.workspaceId,input.operationId),body,signal,files===null),input);
}
 return {async operation(w:string,id:string,signal?:AbortSignal){
const value=await request(`/api/knowledge-packages/receptions/${id}`,(x):x is KnowledgeReceptionOperation=>receptionOperation(x,w,id),undefined,signal);
if(value.receipt)await bound(value.receipt,value.input);
return value;
},
 
receive,
 
async resume(input:KnowledgeReceptionInput,signal?:AbortSignal,files:PackageSelectedFiles|null=null){
const found=await request(`/api/knowledge-packages/receptions/${input.operationId}`,(x):x is KnowledgeReceptionOperation=>receptionOperation(x,input.workspaceId,input.operationId)&&canonicalJson(x.input)===canonicalJson(input),undefined,signal);
if(found.receipt)return bound(found.receipt,input);
if(files!==null)return receive(input,files,signal);
return bound(await request(`/api/knowledge-packages/receptions/${input.operationId}/resume`,(x):x is KnowledgeReceptionReceipt=>receptionReceipt(x,input.workspaceId,input.operationId),JSON.stringify({workspaceId:input.workspaceId}),signal,true),input);
},
 
directory:(w:string,offset=0,signal?:AbortSignal)=>request(`/api/knowledge-packages/receptions?offset=${offset}`,(x):x is KnowledgeReceptionDirectory=>v.record(x)&&x.contract==='aurora.knowledge-receptions/1'&&x.workspaceId===w&&x.offset===offset&&v.integer(x.total)&&Array.isArray(x.items)&&x.items.length===Math.min(50,Math.max(0,x.total-offset))&&new Set(x.items.map(i=>v.record(i)?i.operationId:null)).size===x.items.length&&x.items.every(i=>v.record(i)&&v.id(i.operationId)&&v.str(i.name)&&['pending','completed'].includes(String(i.status))&&v.instant(i.recordedAt))&&x.nextOffset===(offset+x.items.length<x.total?offset+x.items.length:null),undefined,signal)};
}
