import type {KnowledgeDraftSnapshot,KnowledgeWriteInput,KnowledgeReceipt} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeSnapshot,parseKnowledgeWrite,parseKnowledgeSourceRef,knowledgeId,knowledgeInteger,knowledgeObject} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {StoreContentInput,StoredContent} from '../shared/content-contracts.ts';
import {storedContent} from './content-api.ts';
import type {KnowledgeSourceRef} from '../shared/knowledge-source-contracts.ts';
export interface KnowledgeFileDraft {input:StoreContentInput;content:StoredContent|null}
export interface KnowledgeDraftState {workspaceId:string;id:string;expectedRevision:number;expectedVersion:number;baseVersion:number;snapshot:KnowledgeDraftSnapshot;reason:string;files:KnowledgeFileDraft[];pendingOperation:string|null;sourceNames?:{reference:KnowledgeSourceRef;name:string}[]}
export interface KnowledgePending {input:KnowledgeWriteInput;draftKey:string;draftRaw:string}
export const knowledgePendingPrefix=(w:string)=>`aurora.knowledge.pending.${w}.`;
export const knowledgeDraftPrefix=(w:string)=>`aurora.knowledge.draft.${w}.`;
export const knowledgeDraftKey=(w:string,windowId:string,id:string|'new')=>knowledgeDraftPrefix(w)+windowId+'.'+id;
const changed=()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('aurora:knowledge-storage'));};
let windowId:string|null=null;
/** Fresh navigations (including duplicated tabs) fork identity; an actual reload
 * keeps this tab's slot. Ordinary drafts never share a writable window slot. */
export function knowledgeWindow(){if(windowId)return windowId;const key='aurora.knowledge.window',navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined,prior=sessionStorage.getItem(key),id=navigation?.type==='reload'&&knowledgeId(prior)?prior:crypto.randomUUID();sessionStorage.setItem(key,id);windowId=id;return id;}
export function validKnowledgeDraft(x:unknown,w:string):x is KnowledgeDraftState{
 try{
  if(!knowledgeObject(x)||x.workspaceId!==w||!knowledgeId(x.id)||!knowledgeInteger(x.expectedRevision)||!knowledgeInteger(x.expectedVersion)||!knowledgeInteger(x.baseVersion)||!knowledgeObject(x.snapshot)||typeof x.snapshot.name!=='string'||typeof x.snapshot.body!=='string'||typeof x.reason!=='string'||x.reason.length>5000||x.pendingOperation!==null&&!knowledgeId(x.pendingOperation)||!Array.isArray(x.files)||x.files.length>64)return false;
  if(x.snapshot.name.length>200||x.snapshot.body.length>200000||!knowledgeObject(x.snapshot.semantics)||(x.snapshot.semantics.rawJson!==null&&(typeof x.snapshot.semantics.rawJson!=='string'||x.snapshot.semantics.rawJson.length>262144)))return false;
  // Unfinished optional JSON is a draft, not an already valid formal declaration.
  const snapshot=x.snapshot;
  if(['validFrom','validUntil'].some(k=>snapshot[k]!==null&&(typeof snapshot[k]!=='string'||!/^\d{4}-\d{2}-\d{2}$/u.test(snapshot[k] as string))))return false;
  parseKnowledgeSnapshot({...x.snapshot,name:x.snapshot.name.trim()?x.snapshot.name:'draft',body:x.snapshot.body.trim()?x.snapshot.body:'draft',validFrom:null,validUntil:null,semantics:{...x.snapshot.semantics,rawJson:null}});
  const sourceRefs=snapshot.sources;
  if(x.sourceNames!==undefined&&(!Array.isArray(x.sourceNames)||x.sourceNames.length>64||!x.sourceNames.every(row=>knowledgeObject(row)&&typeof row.name==='string'&&row.name.length<=255&&parseKnowledgeSourceRef(row.reference).workspaceId===w&&Array.isArray(sourceRefs)&&sourceRefs.some(ref=>canonicalJson(ref)===canonicalJson(row.reference)))))return false;
  if(x.expectedVersion===0?(x.expectedRevision!==0||x.baseVersion!==0):(x.expectedRevision<1||x.baseVersion<1||x.baseVersion>x.expectedVersion))return false;
  return x.files.every(f=>{if(!knowledgeObject(f)||!knowledgeObject(f.input)||f.input.workspaceId!==w||!knowledgeId(f.input.operationId)||typeof f.input.name!=='string'||!knowledgeInteger(f.input.sizeBytes)||f.input.sizeBytes>25*1024*1024||typeof f.input.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(f.input.sha256)||typeof f.input.mediaType!=='string'||!knowledgeObject(f.input.representation))return false;return f.content===null||storedContent(f.content,w)&&f.content.operationId===f.input.operationId&&f.content.sha256===f.input.sha256&&f.content.sizeBytes===f.input.sizeBytes&&f.content.name===f.input.name;});
 }catch{return false;}
}
function slot(key:string,w:string){const rest=key.slice(knowledgeDraftPrefix(w).length).split('.');return key.startsWith(knowledgeDraftPrefix(w))&&rest.length===2&&knowledgeId(rest[0])&&(rest[1]==='new'||knowledgeId(rest[1]));}
export function readKnowledgeDraft(key:string,w:string,storage:Storage=localStorage):KnowledgeDraftState|null {if(!slot(key,w))throw Error('Invalid draft slot');const raw=storage.getItem(key);if(raw===null)return null;const value:unknown=JSON.parse(raw);if(!validKnowledgeDraft(value,w))throw Error('Unreadable knowledge draft preserved');return value;}
export function saveKnowledgeDraft(key:string,state:KnowledgeDraftState,storage:Storage=localStorage){if(!slot(key,state.workspaceId)||!validKnowledgeDraft(state,state.workspaceId))throw Error('Invalid knowledge draft');storage.setItem(key,JSON.stringify(state));changed();}
export function knowledgePending(value:unknown,w:string):value is KnowledgePending{
 try{if(!knowledgeObject(value)||typeof value.draftKey!=='string'||!slot(value.draftKey,w)||typeof value.draftRaw!=='string')return false;const input=parseKnowledgeWrite(value.input),draft:unknown=JSON.parse(value.draftRaw);return input.workspaceId===w&&validKnowledgeDraft(draft,w)&&draft.pendingOperation===input.operationId&&draft.id===input.id&&draft.expectedRevision===input.expectedRevision&&draft.expectedVersion===input.expectedVersion&&draft.baseVersion===input.baseVersion&&canonicalJson(draft.snapshot)===canonicalJson(input.snapshot)&&draft.reason===input.reason;}catch{return false;}
}
export function readKnowledgePending(w:string,storage:Storage=localStorage):KnowledgePending[]{const prefix=knowledgePendingPrefix(w),out:KnowledgePending[]=[];for(let n=0;n<storage.length;n++){const key=storage.key(n);if(!key?.startsWith(prefix))continue;const entry:unknown=JSON.parse(storage.getItem(key)??'null');if(!knowledgePending(entry,w)||key!==prefix+entry.input.operationId)throw Error('Unreadable original knowledge operation preserved');out.push(entry);}return out;}
/** Complete local preservation is a precondition for dispatch, never proof of a server commit. */
export function holdKnowledge(key:string,state:KnowledgeDraftState,input:KnowledgeWriteInput,storage:Storage=localStorage):KnowledgePending{
 const draft={...state,snapshot:input.snapshot,reason:input.reason,pendingOperation:input.operationId},entry={input,draftKey:key,draftRaw:JSON.stringify(draft)};
 if(!knowledgePending(entry,input.workspaceId))throw Error('Invalid original knowledge operation');const pendingKey=knowledgePendingPrefix(input.workspaceId)+input.operationId,prior=storage.getItem(pendingKey),raw=JSON.stringify(entry);if(prior!==null&&prior!==raw)throw Error('Original knowledge request changed');try{storage.setItem(pendingKey,raw);storage.setItem(key,entry.draftRaw);return entry;}finally{changed();}
}
export function settleKnowledge(entry:KnowledgePending,receipt:KnowledgeReceipt|null,storage:Storage=localStorage){
 const w=entry.input.workspaceId,key=knowledgePendingPrefix(w)+entry.input.operationId,raw=storage.getItem(key);if(raw!==JSON.stringify(entry))throw Error('Original knowledge request changed');
 // Another tab's newer draft is never removed by an old response.
 const keepExplanation=receipt!==null&&!receipt.changed&&!!entry.input.reason.trim();
 if(storage.getItem(entry.draftKey)===entry.draftRaw){if(receipt&&!keepExplanation)storage.removeItem(entry.draftKey);else{const state=JSON.parse(entry.draftRaw) as KnowledgeDraftState;storage.setItem(entry.draftKey,JSON.stringify({...state,pendingOperation:null}));}}
 storage.removeItem(key);changed();
}
export function discardKnowledgeDraft(key:string,w:string,storage:Storage=localStorage){const state=readKnowledgeDraft(key,w,storage);if(state?.pendingOperation)throw Error('Original result must be resolved first');storage.removeItem(key);changed();}
