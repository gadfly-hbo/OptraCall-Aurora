import {materialReferences} from './material-api.ts';
import {isKnowledgeManagementState} from '../shared/knowledge-management-contracts.ts';
import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';
import {storedContent} from './content-api.ts';
import {knowledgeSourceSnapshot} from './knowledge-source-api.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {knowledgeDraft,emptyKnowledgeSnapshot} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeWrite,parseKnowledgeSnapshot,parseKnowledgeQuery,parseKnowledgeName} from '../shared/knowledge-input.ts';
import type {KnowledgeAsset,KnowledgeVersion,KnowledgeDetail,KnowledgeWriteInput,KnowledgeReceipt,KnowledgeDirectory,KnowledgeQuery,KnowledgeHistory,KnowledgeNameCheck,KnowledgeSearch} from '../shared/knowledge-contracts.ts';
const hash=(x:unknown):x is string=>v.str(x)&&/^[a-f0-9]{64}$/u.test(x);
const actor=(x:unknown)=>v.record(x)&&x.kind==='local'&&v.str(x.id)&&!!x.id.trim()&&v.str(x.name)&&!!x.name.trim();
export function knowledgeAsset(x:unknown,w:string,id?:string):x is KnowledgeAsset{return v.record(x)&&v.id(x.id)&&(id===undefined||x.id===id)&&x.workspaceId===w&&v.integer(x.revision)&&x.revision>0&&v.integer(x.currentVersion)&&x.currentVersion>0&&x.currentVersion<=x.revision&&v.instant(x.createdAt)&&v.instant(x.updatedAt);}
export function knowledgeVersion(x:unknown,w:string,id:string,n?:number):x is KnowledgeVersion{
 try{
  if(!v.record(x)||x.id!==id||x.workspaceId!==w||!v.integer(x.version)||x.version<1||(n!==undefined&&x.version!==n)||!v.integer(x.baseVersion)||x.baseVersion>=x.version||!hash(x.fingerprint)||!hash(x.snapshotHash)||!v.str(x.reason)||!actor(x.actor)||!v.instant(x.recordedAt)||!v.id(x.operationId)||!v.record(x.snapshot)||!Array.isArray(x.snapshot.originals)||!x.snapshot.originals.every(c=>storedContent(c,w)))return false;
  const typed=x as unknown as KnowledgeVersion;if(typed.snapshot.materials!==undefined&&!materialReferences(typed.snapshot.materials,w))return false;if(typed.snapshot.sources!==undefined&&(!Array.isArray(typed.snapshot.sources)||typed.snapshot.sources.length===0||typed.snapshot.sources.length>64||!typed.snapshot.sources.every(s=>knowledgeSourceSnapshot(s,w))))return false;parseKnowledgeSnapshot(knowledgeDraft(typed.snapshot));return true;
 }catch{return false;}
}
async function digest(text:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');}
async function verify(version:KnowledgeVersion){if(await digest(canonicalJson(version.snapshot))!==version.snapshotHash||await digest(canonicalJson({namespace:`aurora.local:${version.workspaceId}`,item_id:version.id,item_version:version.version,snapshot:version.snapshot}))!==version.fingerprint)throw new ManagementClientError('INVALID_RESPONSE');}
export function knowledgeReceipt(x:unknown,i:KnowledgeWriteInput):x is KnowledgeReceipt{
 if(!v.record(x)||x.contract!=='aurora.knowledge-receipt/1'||x.action!=='confirm'||x.workspaceId!==i.workspaceId||x.operationId!==i.operationId||x.id!==i.id||x.expectedRevision!==i.expectedRevision||x.expectedVersion!==i.expectedVersion||x.baseVersion!==i.baseVersion||typeof x.changed!=='boolean'||!knowledgeAsset(x.item,i.workspaceId,i.id)||!knowledgeVersion(x.version,i.workspaceId,i.id,i.expectedVersion+(x.changed?1:0)))return false;
 const n=i.expectedVersion+(x.changed?1:0);if(x.item.revision!==i.expectedRevision+(x.changed?1:0)||x.item.currentVersion!==n||x.changed&&(x.version.operationId!==i.operationId||x.version.baseVersion!==i.baseVersion||x.version.reason!==i.reason.trim()))return false;
 try{const actual=knowledgeDraft(x.version.snapshot);if(i.snapshot.materials===undefined)delete actual.materials;const requested={...i.snapshot};if(requested.materials?.length===0)delete requested.materials;return canonicalJson(actual)===canonicalJson(requested);}catch{return false;}
}
export function createKnowledgeClient(fetchRequest:typeof fetch=globalThis.fetch){
 const request=createManagementClient(fetchRequest).request;
 function input(value:KnowledgeWriteInput){try{return parseKnowledgeWrite(value);}catch{throw new ManagementClientError('INVALID_INPUT');}}
 async function checked(receipt:KnowledgeReceipt,write=false){try{await verify(receipt.version);return receipt;}catch{throw new ManagementClientError(write?'OUTCOME_UNKNOWN':'INVALID_RESPONSE');}}
 async function write(value:KnowledgeWriteInput,signal?:AbortSignal){const i=input(value),{id,...payload}=i;return checked(await request(`/api/knowledge/${id}/confirm`,(x):x is KnowledgeReceipt=>knowledgeReceipt(x,i),payload,signal),true);}
 return {
  async nameMatches(w:string,value:string,excludeId:string,signal?:AbortSignal){let name:string;try{name=parseKnowledgeName(value);if(!v.id(w)||!v.id(excludeId))throw Error('Invalid identity');}catch{throw new ManagementClientError('INVALID_INPUT');}const params=new URLSearchParams({name,excludeId});return request('/api/knowledge/name-check?'+params,(x):x is KnowledgeNameCheck=>v.record(x)&&x.contract==='aurora.knowledge-name-check/1'&&x.workspaceId===w&&x.name===name&&x.excludeId===excludeId&&v.integer(x.matched),undefined,signal);},
  write,
  async version(w:string,id:string,n:number,signal?:AbortSignal,purpose?:'outbound'):Promise<KnowledgeDetail>{const result=await request(`/api/knowledge/${encodeURIComponent(id)}/versions/${n}${purpose==='outbound'?'?purpose=outbound':''}`,(x):x is KnowledgeDetail=>v.record(x)&&x.contract==='aurora.knowledge-version/1'&&knowledgeAsset(x.item,w,id)&&knowledgeVersion(x.version,w,id,n)&&x.item.currentVersion>=n,undefined,signal);await verify(result.version);signal?.throwIfAborted();return result;},
  current:(w:string,id:string,signal?:AbortSignal)=>request(`/api/knowledge/${encodeURIComponent(id)}`,(x):x is {contract:'aurora.knowledge/1';item:KnowledgeAsset}=>v.record(x)&&x.contract==='aurora.knowledge/1'&&knowledgeAsset(x.item,w,id),undefined,signal),
  directory(w:string,options:Partial<KnowledgeQuery>={},signal?:AbortSignal){const q=parseKnowledgeQuery(options),params=new URLSearchParams({q:q.q,category:q.category,tag:q.tag,owner:q.owner,body:q.body?'1':'0',offset:String(q.offset),limit:String(q.limit),archive:q.archive,sort:q.sort});if(q.extended)params.set('extended','1');if(q.provision)params.set('provision',q.provision);return request('/api/knowledge?'+params,(x):x is KnowledgeDirectory=>{
   if(!v.record(x)||x.contract!=='aurora.knowledge-directory/1'||x.workspaceId!==w||!v.record(x.query)||canonicalJson(x.query)!==canonicalJson(q)||!v.integer(x.totalReadable)||!v.integer(x.matched)||x.matched>x.totalReadable||!Array.isArray(x.items)||x.items.length>q.limit||x.items.length>Math.max(0,x.matched-q.offset))return false;
   if(!x.items.every(item=>{if(!knowledgeAsset(item,w)||!v.record(item)||!isKnowledgeManagementState(item.management))return false;try{parseKnowledgeSnapshot({...emptyKnowledgeSnapshot(),name:item.name,category:item.category,summary:item.summary,owner:item.owner,tags:item.tags,body:'validation only'});return true;}catch{return false;}})||new Set(x.items.map(item=>item.id)).size!==x.items.length)return false;
   return x.nextOffset===(q.offset+x.items.length<x.matched?q.offset+x.items.length:null);
  },undefined,signal);},
  search(w:string,options:Partial<KnowledgeQuery>={},signal?:AbortSignal){const q=parseKnowledgeQuery(options),params=new URLSearchParams({q:q.q,category:q.category,tag:q.tag,owner:q.owner,body:q.body?'1':'0',offset:String(q.offset),limit:String(q.limit),archive:q.archive,sort:q.sort});if(q.extended)params.set('extended','1');if(q.provision)params.set('provision',q.provision);return request('/api/knowledge/search?'+params,(x):x is KnowledgeSearch=>{
   if(!v.record(x)||x.contract!=='aurora.knowledge-search/1'||x.workspaceId!==w||!v.record(x.query)||canonicalJson(x.query)!==canonicalJson(q)||!v.integer(x.totalReadable)||!v.integer(x.matchedAssets)||x.matchedAssets>x.totalReadable||!v.integer(x.matchedVersions)||x.matchedVersions<x.matchedAssets||!x.matchedVersions&&x.matchedAssets!==0||!Array.isArray(x.items)||x.items.length!==Math.min(q.limit,Math.max(0,x.matchedVersions-q.offset)))return false;
   if(!x.items.every(row=>{if(!v.record(row)||!v.id(row.id)||!v.integer(row.version)||row.version<1||!hash(row.fingerprint)||!isKnowledgeManagementState(row.management))return false;try{parseKnowledgeSnapshot({...emptyKnowledgeSnapshot(),name:row.name,category:row.category,summary:row.summary,owner:row.owner,tags:row.tags,body:'validation only'});}catch{return false;}const s=row.snippet;return s===null||q.body&&!!q.q&&v.record(s)&&s.unit==='unicode-code-points'&&v.str(s.text)&&Array.from(s.text).length<=180&&v.integer(s.start)&&v.integer(s.end)&&s.end-s.start===Array.from(s.text).length;})||new Set(x.items.map(row=>row.id+':'+row.version)).size!==x.items.length)return false;
   return x.nextOffset===(q.offset+x.items.length<x.matchedVersions?q.offset+x.items.length:null);
  },undefined,signal);},
  history(w:string,id:string,before?:number,signal?:AbortSignal){return request(`/api/knowledge/${encodeURIComponent(id)}/versions${before?'?before='+before:''}`,(x):x is KnowledgeHistory=>{
   if(!v.record(x)||x.contract!=='aurora.knowledge-history/1'||!knowledgeAsset(x.item,w,id)||!Array.isArray(x.versions)||x.versions.length>20)return false;
   const item=x.item,versions=x.versions;
   return versions.every((row,index)=>v.record(row)&&row.id===id&&row.workspaceId===w&&v.integer(row.version)&&row.version>0&&(before===undefined||row.version<before)&&row.version<=item.currentVersion&&v.integer(row.baseVersion)&&row.baseVersion<row.version&&v.str(row.category)&&v.str(row.name)&&!!row.name.trim()&&v.str(row.reason)&&hash(row.snapshotHash)&&hash(row.fingerprint)&&actor(row.actor)&&v.instant(row.recordedAt)&&v.id(row.operationId)&&(index===0||Number(versions[index-1].version)>row.version))&&(x.next===null||x.next===versions.at(-1)?.version);
  },undefined,signal);},
  async resolve(value:KnowledgeWriteInput,signal?:AbortSignal,lookupOnly=false){const i=input(value),found=await request(`/api/operations/${i.operationId}`,(x):x is {state:'committed'|'not_found';item:KnowledgeReceipt|null}=>v.record(x)&&x.contract==='aurora.operation/1'&&x.workspaceId===i.workspaceId&&x.operationId===i.operationId&&(x.state==='committed'&&knowledgeReceipt(x.item,i)||x.state==='not_found'&&x.item===null),undefined,signal);
   if(found.item)return checked(found.item);
   if(lookupOnly)throw new ManagementClientError('OUTCOME_UNKNOWN');
   try{return await write(i,signal);}catch(e){if(e instanceof ManagementClientError&&['INVALID_INPUT','FORBIDDEN','NOT_FOUND','INVALID_STATE','REVISION_CONFLICT','OPERATION_CONFLICT'].includes(e.code))e.knownUnapplied=true;throw e;}
  },
  originalPath:(id:string,n:number,contentId:string)=>`/api/knowledge/${encodeURIComponent(id)}/versions/${n}/originals/${encodeURIComponent(contentId)}`,
 };
}
