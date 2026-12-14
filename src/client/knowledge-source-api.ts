import {knowledgeTextLength} from '../shared/knowledge-input.ts';
import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';
import {storedContent} from './content-api.ts';
import {parseKnowledgeSourceRef,parseKnowledgeSourceQuery} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {KnowledgeSourceRef,KnowledgeSourceSnapshot,KnowledgeSourcePreview,KnowledgeSourceDirectory,KnowledgeSourceQuery} from '../shared/knowledge-source-contracts.ts';
const hash=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x);
const actor=(x:unknown)=>v.record(x)&&x.kind==='local'&&v.str(x.id)&&!!x.id.trim()&&v.str(x.name)&&!!x.name.trim();
const nullable=(x:unknown)=>x===null||v.str(x)&&x.length<=20000;
const keys=(x:Record<string,unknown>,names:string[])=>Object.keys(x).length===names.length&&Object.keys(x).every(k=>names.includes(k));
export const knowledgeSourceKey=(ref:KnowledgeSourceRef)=>canonicalJson(ref);
export function knowledgeSourceSnapshot(x:unknown,w:string):x is KnowledgeSourceSnapshot{
 try{
  if(!v.record(x)||!keys(x,['reference','title','representation','textSha256','content','origin'])||!v.str(x.title)||!x.title.trim()||knowledgeTextLength(x.title)>255||!v.record(x.origin)||!v.record(x.representation))return false;
  canonicalJson(x);
  const ref=parseKnowledgeSourceRef(x.reference);if(ref.workspaceId!==w||x.origin.kind!==ref.kind||!actor(x.origin.actor)||!v.instant(x.origin.recordedAt)||!v.id(x.origin.operationId))return false;
  if(ref.kind==='knowledge')return x.content===null&&x.representation.kind==='confirmed_body'&&keys(x.representation,['kind'])&&hash(x.textSha256)&&keys(x.origin,['kind','actor','recordedAt','operationId','sourceDeclaration','externalConfirmation'])&&v.str(x.origin.sourceDeclaration)&&x.origin.sourceDeclaration.length<=20000&&v.record(x.origin.externalConfirmation)&&keys(x.origin.externalConfirmation,['by','at'])&&nullable(x.origin.externalConfirmation.by)&&nullable(x.origin.externalConfirmation.at);
  if(ref.kind==='package')return storedContent(x.content,w)&&x.representation.kind==='original_bytes'&&canonicalJson(x.content.representation)===canonicalJson(x.representation)&&hash(x.textSha256)&&x.textSha256===x.content.sha256&&keys(x.origin,['kind','actor','recordedAt','operationId','materialOperationId','originOperationId','originId','relation','trust','declaration','package','materials','actualScope'])&&v.id(x.origin.materialOperationId)&&(x.origin.originOperationId===null||v.id(x.origin.originOperationId))&&v.id(x.origin.originId)&&['original','adapted','derived'].includes(String(x.origin.relation))&&x.origin.trust==='unverified'&&v.record(x.origin.declaration)&&v.str(x.origin.declaration.namespace)&&v.str(x.origin.declaration.item_id)&&x.origin.declaration.item_version===ref.version&&v.record(x.origin.declaration.snapshot)&&v.record(x.origin.declaration.snapshot.body)&&x.origin.declaration.snapshot.body.sha256===x.textSha256&&v.record(x.origin.package)&&v.str(x.origin.package.producer_id)&&v.str(x.origin.package.package_id)&&v.integer(x.origin.package.package_version)&&x.origin.package.package_version>0&&hash(x.origin.package.manifestDigest)&&Array.isArray(x.origin.materials)&&x.origin.materials.length<=2002&&x.origin.materials.every(c=>storedContent(c,w))&&x.origin.materials.some(c=>v.record(c)&&c.id===(x.content as Record<string,unknown>).id)&&Array.isArray(x.origin.actualScope)&&x.origin.actualScope.every(v.str);
  if(!storedContent(x.content,w)||x.content.id!==ref.contentId||canonicalJson(x.content.representation)!==canonicalJson(x.representation)||x.textSha256!==null&&!hash(x.textSha256)||!keys(x.origin,['kind','actor','recordedAt','operationId','externalSource','materialReceipt'])||!v.record(x.origin.externalSource)||!keys(x.origin.externalSource,['author','occurredAt'])||!nullable(x.origin.externalSource.author)||!nullable(x.origin.externalSource.occurredAt))return false;
  const receipt=x.origin.materialReceipt;
  return ref.receiptId===null?receipt===null:v.record(receipt)&&keys(receipt,['id','actor','recordedAt','operationId'])&&receipt.id===ref.receiptId&&actor(receipt.actor)&&v.instant(receipt.recordedAt)&&v.id(receipt.operationId);
 }catch{return false;}
}
async function textHash(text:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');}
export function createKnowledgeSourcesClient(fetchRequest:typeof fetch=globalThis.fetch){
 const request=createManagementClient(fetchRequest).request;
 return {
  directory(w:string,options:Partial<KnowledgeSourceQuery>={},signal?:AbortSignal){const q=parseKnowledgeSourceQuery(options),params=new URLSearchParams({kind:q.kind,q:q.q,offset:String(q.offset),limit:String(q.limit)});
   return request('/api/knowledge/sources?'+params,(x):x is KnowledgeSourceDirectory=>{
    if(!v.record(x)||x.contract!=='aurora.knowledge-sources/1'||x.workspaceId!==w||!v.record(x.query)||canonicalJson(x.query)!==canonicalJson(q)||!v.integer(x.totalReadable)||!v.integer(x.matched)||x.matched>x.totalReadable||!Array.isArray(x.items)||x.items.length>q.limit||x.items.length>Math.max(0,x.matched-q.offset))return false;
    try{if(!x.items.every(item=>v.record(item)&&v.str(item.name)&&!!item.name.trim()&&knowledgeTextLength(item.name)<=255&&(item.category===undefined||v.str(item.category))&&v.str(item.label)&&item.label.length<=1000&&parseKnowledgeSourceRef(item.reference).workspaceId===w&&parseKnowledgeSourceRef(item.reference).kind===q.kind)||new Set(x.items.map(item=>canonicalJson(item.reference))).size!==x.items.length)return false;}catch{return false;}
    return x.nextOffset===(q.offset+x.items.length<x.matched?q.offset+x.items.length:null);
   },undefined,signal);
  },
  async read(w:string,value:KnowledgeSourceRef,signal?:AbortSignal){const ref=parseKnowledgeSourceRef(value);if(ref.workspaceId!==w)throw new ManagementClientError('INVALID_INPUT');
   const result=await request('/api/knowledge/source?ref='+encodeURIComponent(JSON.stringify(ref)),(x):x is KnowledgeSourcePreview=>v.record(x)&&x.contract==='aurora.knowledge-source/1'&&x.workspaceId===w&&knowledgeSourceSnapshot(x.snapshot,w)&&knowledgeSourceKey(x.snapshot.reference)===knowledgeSourceKey(ref)&&(x.body===null?ref.kind==='delivery'&&x.snapshot.textSha256===null:v.str(x.body)&&new TextEncoder().encode(x.body).byteLength<=25*1024*1024&&hash(x.snapshot.textSha256)),undefined,signal);
   if(result.body!==null&&await textHash(result.body)!==result.snapshot.textSha256)throw new ManagementClientError('INVALID_RESPONSE');signal?.throwIfAborted();return result;
  },
 };
}
