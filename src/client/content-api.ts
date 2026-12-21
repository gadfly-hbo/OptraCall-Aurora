import type {StoredContent,StoreContentInput,ContentReceipt,ContentOperation} from '../shared/content-contracts.ts';
import {CONTENT_MAX_BYTES,contentByteLimit} from '../shared/content-contracts.ts';
import {createManagementClient,ManagementClientError,operationScope,managementValidation as v} from './management-api.ts';
export function storedContent(x:unknown,w:string):x is StoredContent{
 return v.record(x)&&x.workspaceId===w&&v.id(x.id)&&v.id(x.operationId)&&v.str(x.name)&&!!x.name.trim()&&v.integer(x.sizeBytes)&&v.str(x.sha256)&&/^[a-f0-9]{64}$/u.test(x.sha256)&&v.str(x.mediaType)&&v.instant(x.savedAt)&&v.record(x.actor)&&x.actor.kind==='local'&&v.owner(x.actor)&&v.record(x.representation)&&(x.representation.kind==='original_bytes'||x.representation.kind==='text'&&['full','excerpt','summary'].includes(String(x.representation.coverage)))&&(x.purpose===undefined||x.purpose==='knowledge_package_transport'&&x.mediaType==='application/zip'&&x.representation.kind==='original_bytes')&&x.sizeBytes<=contentByteLimit(x as unknown as StoreContentInput);
}
export function sameContent(x:StoredContent,i:StoreContentInput){return x.operationId===i.operationId&&x.workspaceId===i.workspaceId&&x.name===i.name&&x.sizeBytes===i.sizeBytes&&x.sha256===i.sha256&&x.mediaType===i.mediaType&&JSON.stringify(x.representation)===JSON.stringify(i.representation);}
export async function fileInput(w:string,file:File,signal?:AbortSignal):Promise<StoreContentInput>{
 if(file.size>CONTENT_MAX_BYTES)throw new ManagementClientError('CONTENT_TOO_LARGE');
 const bytes=await file.arrayBuffer();signal?.throwIfAborted();const hash=await crypto.subtle.digest('SHA-256',bytes);signal?.throwIfAborted();
 return {workspaceId:w,operationId:crypto.randomUUID(),name:file.name,sizeBytes:file.size,sha256:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join(''),mediaType:file.type||'application/octet-stream',representation:{kind:'original_bytes'}};
}
export function createContentClient(fetchRequest:typeof fetch=globalThis.fetch){
 const request=createManagementClient(fetchRequest).request;
 const receipt=(x:unknown,i:StoreContentInput):x is ContentReceipt=>v.record(x)&&x.contract==='aurora.content-receipt/1'&&x.operationId===i.operationId&&storedContent(x.content,i.workspaceId)&&sameContent(x.content,i);
 function guard(i:StoreContentInput){if(!v.id(i.operationId)||!v.id(i.workspaceId))throw new ManagementClientError('INVALID_INPUT');}
 async function upload(i:StoreContentInput,file:File,signal?:AbortSignal){
  guard(i);signal?.throwIfAborted();const actual=await fileInput(i.workspaceId,file,signal);if(actual.name!==i.name||actual.sha256!==i.sha256||actual.sizeBytes!==i.sizeBytes||actual.mediaType!==i.mediaType)throw new ManagementClientError('CONTENT_MISMATCH');
  const bytes=new TextEncoder().encode(JSON.stringify(i)),header=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/u,'');
  const scope=operationScope(i.workspaceId,i.operationId);scope.start();
  let response:Response;try{response=await fetchRequest('/api/contents',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Aurora-Request':'1','X-Aurora-Content':header},body:file,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(60_000)]):AbortSignal.timeout(60_000)});}catch{throw new ManagementClientError('OUTCOME_UNKNOWN');}
  let value:unknown;try{value=await response.json();}catch{throw new ManagementClientError('OUTCOME_UNKNOWN');}
  if(!response.ok){const code=v.record(value)&&v.record(value.error)&&['INVALID_INPUT','FORBIDDEN','OPERATION_CONFLICT','CONTENT_TOO_LARGE','CONTENT_MISMATCH','INVALID_CONTENT','CONTENT_NOT_READY','CONTENT_CHANGED','ABORTED'].includes(String(value.error.code))?String(value.error.code):'OUTCOME_UNKNOWN';throw new ManagementClientError(response.status>=500?'OUTCOME_UNKNOWN':code,response.status);}
  if(!receipt(value,i))throw new ManagementClientError('OUTCOME_UNKNOWN');scope.finish();return value;
 }
 return {upload,
  get:(w:string,id:string,signal?:AbortSignal)=>request(`/api/contents/${id}`,(x):x is {content:StoredContent}=>v.record(x)&&x.contract==='aurora.content/1'&&storedContent(x.content,w)&&x.content.id===id,undefined,signal),
  async resolve(i:StoreContentInput,file?:File,signal?:AbortSignal):Promise<ContentReceipt>{
   guard(i);const scope=operationScope(i.workspaceId,i.operationId);let found:ContentOperation;
   try{found=await request(`/api/contents/operations/${i.operationId}`,(x):x is ContentOperation=>v.record(x)&&x.contract==='aurora.content-operation/1'&&x.operationId===i.operationId&&v.id(x.contentId)&&v.instant(x.startedAt)&&v.record(x.input)&&Object.keys(i).every(k=>JSON.stringify((x.input as Record<string,unknown>)[k])===JSON.stringify(i[k as keyof StoreContentInput]))&&(x.status==='completed'&&receipt(x.receipt,i)&&x.receipt.content.id===x.contentId||x.status==='pending'&&x.receipt===null),undefined,signal);}
   catch(e){if(e instanceof ManagementClientError&&e.code==='NOT_FOUND'){if(!scope.current())throw new ManagementClientError('RESTORED_DRAFT');if(file)return upload(i,file,signal);throw new ManagementClientError('RESELECT_FILE');}throw e;}
   if(found.receipt){scope.finish();return found.receipt;}
   if(!scope.current()&&!file)throw new ManagementClientError('RESELECT_FILE');
   try{const result=await request(`/api/contents/operations/${i.operationId}/resume`,(x):x is ContentReceipt=>receipt(x,i),{workspaceId:i.workspaceId},signal);scope.finish();return result;}catch(e){if(e instanceof ManagementClientError&&e.code==='CONTENT_NOT_READY'&&file)return upload(i,file,signal);throw e;}
  },
 };
}
