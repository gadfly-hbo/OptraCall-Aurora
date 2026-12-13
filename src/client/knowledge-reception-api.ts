import {parseKnowledgeSourceRef} from '../shared/knowledge-input.ts';
import {canonical} from '../shared/reliable-request-json.ts';
import {receptionScope} from '../shared/knowledge-reception-projection.ts';
import type {KnowledgeReceptionSelection,KnowledgeReceptionInput,KnowledgeReceptionOperation,KnowledgeReceptionDirectory} from '../shared/knowledge-reception-contracts.ts';
import type {KnowledgeReceptionReceipt,KnowledgeReceptionItemResult} from '../shared/knowledge-delivery-contracts.ts';
import {parseKnowledgeReception} from '../shared/knowledge-reception-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {packageMaterialOperation} from './knowledge-package-api.ts';
import type {PackageSelectedFiles} from './knowledge-package-api.ts';
import {managementValidation as v,ManagementClientError} from './management-api.ts';
import {storedContent} from './content-api.ts';
const hash=(x:unknown):x is string=>v.str(x)&&/^[a-f0-9]{64}$/u.test(x),local=(x:unknown,w:string)=>v.record(x)&&x.workspaceId===w&&v.id(x.id)&&v.integer(x.version)&&x.version>0&&hash(x.fingerprint);
export function receptionReceipt(x:unknown,w:string,id:string):x is KnowledgeReceptionReceipt{
return v.record(x)&&x.contract==='aurora.knowledge-reception-receipt/1'&&x.workspaceRef===w&&x.operationId===id&&v.id(x.receiptId)&&hash(x.requestDigest)&&v.instant(x.recordedAt)&&v.record(x.actor)&&x.actor.kind==='local'&&v.owner(x.actor)&&(x.package===null||v.record(x.package)&&v.str(x.package.producer_id)&&v.str(x.package.package_id)&&v.integer(x.package.package_version)&&x.package.package_version>0&&hash(x.package.manifestDigest))&&validItems(x.items,w)&&x.items.length>0;
}
function validItems(items:unknown,w:string):items is KnowledgeReceptionItemResult[]{
return Array.isArray(items)&&items.length<=2000&&items.every(i=>v.record(i)&&v.integer(i.index)&&(i.external===null||v.record(i.external)&&v.str(i.external.namespace)&&v.str(i.external.item_id)&&v.integer(i.external.item_version)&&i.external.item_version>0&&hash(i.external.fingerprint))&&
 v.record(i.knowledge)&&(['accepted','unchanged'].includes(String(i.knowledge.state))?i.external!==null&&local(i.knowledge.local,w)&&
 v.record(i.sourceMapping)&&canonicalJson(i.sourceMapping.external)===canonicalJson(i.external)&&canonicalJson(i.sourceMapping.local)===canonicalJson(i.knowledge.local)&&['original','adapted','derived'].includes(String(i.sourceMapping.relation))&&v.id(i.sourceMapping.originId)&&
 v.record(i.sourceMapping.sourceReference)&&i.sourceMapping.sourceReference.kind==='package'&&i.sourceMapping.sourceReference.workspaceId===w&&v.id(i.sourceMapping.sourceReference.id)&&
 v.record(i.external)&&i.sourceMapping.sourceReference.version===i.external.item_version&&i.sourceMapping.sourceReference.fingerprint===i.external.fingerprint:['blocked','conflict','failed','unknown'].includes(String(i.knowledge.state))&&i.knowledge.local===null&&i.sourceMapping===null)&&
 v.record(i.semantics)&&['not_requested','pending','unsupported','blocked','failed'].includes(String(i.semantics.state))&&(i.semantics.reason===null||v.str(i.semantics.reason))&&(i.reason===null||v.str(i.reason))&&(i.nextStep===null||v.str(i.nextStep))&&Array.isArray(i.actualScope)&&i.actualScope.every(v.str)&&Array.isArray(i.materials)&&i.materials.every(c=>storedContent(c,w)))&&new Set(items.map(i=>i.index)).size===items.length;
}
function matchesSelection(result:KnowledgeReceptionItemResult,selection:KnowledgeReceptionSelection){
 if(result.index!==selection.index)return false;
 if(!result.knowledge.local)return !result.actualScope.length;
 if(!result.sourceMapping||result.sourceMapping.relation!==selection.relation||
    canonicalJson(selection.external)!==canonicalJson(result.external))return false;
 const {local,state}=result.knowledge,base=selection.baseline;
 if(state==='accepted'&&(local.id!==selection.id||local.version!==(base?.version??0)+1))return false;
 // Unchanged new selections may point at a different, already adopted exact local version.
 if(state==='unchanged'&&base&&(local.id!==selection.id||local.version!==base.version||local.fingerprint!==base.fingerprint))return false;
 const actual=result.actualScope;
 return canonicalJson(actual)===canonicalJson(receptionScope(selection.scope,actual.includes('declared_semantics'),actual.includes('declared_verification')));
}
function receptionOperation(x:unknown,w:string,id:string):x is KnowledgeReceptionOperation{
try{
if(!v.record(x)||x.contract!=='aurora.knowledge-reception-operation/1'||x.workspaceId!==w||x.operationId!==id||!v.instant(x.startedAt))return false;
const input=parseKnowledgeReception(x.input);
if(input.workspaceId!==w||input.operationId!==id||x.materials!==null&&(!packageMaterialOperation(x.materials,w,input.material.operationId)||canonicalJson(x.materials.input)!==canonicalJson(input.material)))return false;
const pending=x.status==='pending';
let items:KnowledgeReceptionItemResult[];
if(pending){
 const progress=x.progress;
 if(x.receipt!==null||!v.record(progress)||!v.record(progress.actor)||progress.actor.kind!=='local'||
   !v.owner(progress.actor)||!hash(progress.requestDigest)||!validItems(progress.items,w))return false;
 items=progress.items;
 if(items.length===0)return true;
}else{
 if(x.status!=='completed'||x.progress!==null||!receptionReceipt(x.receipt,w,id))return false;
 items=x.receipt.items;
}
if(!packageMaterialOperation(x.materials,w,input.material.operationId)||!x.materials.receipt)return false;
const contents=x.materials.receipt.materials.flatMap(m=>m.content?[m.content]:[]);
const saved=new Map(contents.map(c=>[c.id,canonicalJson(c)]));
const inspection=x.materials.inspection,header=inspection.declaration?.header,expectedPackage=header&&inspection.declaration?.manifestDigest?{producer_id:header.producer_id,
package_id:header.package_id,
package_version:header.package_version,
manifestDigest:inspection.declaration.manifestDigest}:null;
if(!pending&&(!v.record(x.receipt)||canonicalJson(x.receipt.package)!==canonicalJson(expectedPackage)||items.length!==input.items.length))return false;
let cursor=0;
return items.every(result=>{
while(pending&&cursor<input.items.length&&input.items[cursor]?.index!==result.index)cursor++;
const selection=input.items[cursor++];
if(!selection||!matchesSelection(result,selection))return false;
if(result.materials.some(m=>canonicalJson(m)!==saved.get(m.id)))return false;
if(result.sourceMapping)parseKnowledgeSourceRef(result.sourceMapping.sourceReference);
const declaration=inspection.declaration?.items[result.index],item=declaration?.item,external=item&&declaration.fingerprint?{namespace:item.namespace,
item_id:item.item_id,
item_version:item.item_version,
fingerprint:declaration.fingerprint}:null;
if(result.knowledge.local&&(!item||!result.materials.some(m=>m.sha256===item.snapshot.body.sha256)||
 canonicalJson(result.actualScope)!==canonicalJson(receptionScope(selection.scope,!!item.snapshot.semantics?.length,!!item.snapshot.verification?.length))))return false;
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
 async function verifyDigest(r:Pick<KnowledgeReceptionReceipt,'actor'|'requestDigest'>,input:KnowledgeReceptionInput){
const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical({workspaceId:input.workspaceId,
actor:r.actor,
action:'knowledge-package.receive',
input}))),digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
if(digest!==r.requestDigest)throw new ManagementClientError('OUTCOME_UNKNOWN');
}
 async function bound(r:KnowledgeReceptionReceipt,input:KnowledgeReceptionInput){
await verifyDigest(r,input);
if(r.items.length!==input.items.length||r.items.some((i,n)=>!matchesSelection(i,input.items[n]!)))throw new ManagementClientError('OUTCOME_UNKNOWN');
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
if(value.progress)await verifyDigest(value.progress,value.input);
if(value.receipt)await bound(value.receipt,value.input);
return value;
},

receive,

async resume(input:KnowledgeReceptionInput,signal?:AbortSignal,files:PackageSelectedFiles|null=null){
const found=await request(`/api/knowledge-packages/receptions/${input.operationId}`,(x):x is KnowledgeReceptionOperation=>receptionOperation(x,input.workspaceId,input.operationId)&&canonicalJson(x.input)===canonicalJson(input),undefined,signal);
if(found.progress)await verifyDigest(found.progress,input);
if(found.receipt)return bound(found.receipt,input);
if(files!==null)return receive(input,files,signal);
return bound(await request(`/api/knowledge-packages/receptions/${input.operationId}/resume`,(x):x is KnowledgeReceptionReceipt=>receptionReceipt(x,input.workspaceId,input.operationId),JSON.stringify({workspaceId:input.workspaceId}),signal,true),input);
},

directory:(w:string,offset=0,signal?:AbortSignal)=>request(`/api/knowledge-packages/receptions?offset=${offset}`,(x):x is KnowledgeReceptionDirectory=>v.record(x)&&x.contract==='aurora.knowledge-receptions/1'&&x.workspaceId===w&&x.offset===offset&&v.integer(x.total)&&Array.isArray(x.items)&&x.items.length===Math.min(50,Math.max(0,x.total-offset))&&new Set(x.items.map(i=>v.record(i)?i.operationId:null)).size===x.items.length&&x.items.every(i=>v.record(i)&&v.id(i.operationId)&&v.str(i.name)&&['pending','completed'].includes(String(i.status))&&v.instant(i.recordedAt))&&x.nextOffset===(offset+x.items.length<x.total?offset+x.items.length:null),undefined,signal)};
}
