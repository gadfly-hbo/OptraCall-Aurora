import {knowledgeTextLength} from '../shared/knowledge-input.ts';
import {parseKnowledgeManagement,KNOWLEDGE_MANAGEMENT_ACTIONS} from '../shared/knowledge-management-contracts.ts';
import type {KnowledgeManagementInput,KnowledgeManagementReceipt} from '../shared/knowledge-management-contracts.ts';
import type {KnowledgeDraftSnapshot,KnowledgeWriteInput,KnowledgeReceipt} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeSnapshot,parseKnowledgeWrite,parseKnowledgeSourceRef,knowledgeId,knowledgeInteger,knowledgeObject} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {StoreContentInput,StoredContent} from '../shared/content-contracts.ts';
import {storedContent} from './content-api.ts';
import type {KnowledgeSourceRef} from '../shared/knowledge-source-contracts.ts';
export interface KnowledgeFileDraft {input:StoreContentInput;content:StoredContent|null}
export interface KnowledgeDraftState {
 method?:{actor:string;id:string;origin:import('../shared/knowledge-contracts.ts').Outcome;related:string[]};
 workspaceId:string;id:string;expectedRevision:number;expectedVersion:number;baseVersion:number;snapshot:KnowledgeDraftSnapshot;reason:string;files:KnowledgeFileDraft[];pendingOperation:string|null;sourceNames?:{reference:KnowledgeSourceRef;name:string}[]}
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
  if(x.method!==undefined){
   const m=x.method;
   if(!knowledgeObject(m)||!knowledgeId(m.id)||typeof m.actor!=='string'||!Array.isArray(m.related)||!m.related.every(knowledgeId)||
    !Array.isArray(x.snapshot.outcomes)||!x.snapshot.outcomes.some(o=>canonicalJson(o)===canonicalJson(m.origin)))return false;
  }
  if(knowledgeTextLength(x.snapshot.name)>200||x.snapshot.body.length>200000||!knowledgeObject(x.snapshot.semantics)||(x.snapshot.semantics.rawJson!==null&&(typeof x.snapshot.semantics.rawJson!=='string'||x.snapshot.semantics.rawJson.length>262144)))return false;
  // Unfinished optional JSON is a draft, not an already valid formal declaration.
  const snapshot=x.snapshot;
  if(['validFrom','validUntil'].some(k=>snapshot[k]!==null&&(typeof snapshot[k]!=='string'||!/^\d{4}-\d{2}-\d{2}$/u.test(snapshot[k] as string))))return false;
  parseKnowledgeSnapshot({...x.snapshot,name:x.snapshot.name.trim()?x.snapshot.name:'draft',body:x.snapshot.body.trim()?x.snapshot.body:'draft',validFrom:null,validUntil:null,semantics:{...x.snapshot.semantics,rawJson:null}});
  const sourceRefs=snapshot.sources;
  if(x.sourceNames!==undefined&&(!Array.isArray(x.sourceNames)||x.sourceNames.length>64||!x.sourceNames.every(row=>knowledgeObject(row)&&typeof row.name==='string'&&knowledgeTextLength(row.name)<=255&&parseKnowledgeSourceRef(row.reference).workspaceId===w&&Array.isArray(sourceRefs)&&sourceRefs.some(ref=>canonicalJson(ref)===canonicalJson(row.reference)))))return false;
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
export function readKnowledgePending(w:string,storage:Storage=localStorage):KnowledgePending[]{return allKnowledgePending(w,storage).filter((x):x is KnowledgePending=>!('kind'in x));}
/** Complete local preservation is a precondition for dispatch, never proof of a server commit. */
export function holdKnowledge(key:string,state:KnowledgeDraftState,input:KnowledgeWriteInput,storage:Storage=localStorage):KnowledgePending{
 const draft={...state,snapshot:input.snapshot,reason:input.reason,pendingOperation:input.operationId},entry={input,draftKey:key,draftRaw:JSON.stringify(draft)};
 if(!knowledgePending(entry,input.workspaceId))throw Error('Invalid original knowledge operation');const pendingKey=knowledgePendingPrefix(input.workspaceId)+input.operationId,prior=storage.getItem(pendingKey),raw=JSON.stringify(entry);if(prior!==null&&prior!==raw)throw Error('Original knowledge request changed');try{storage.setItem(pendingKey,raw);storage.setItem(key,entry.draftRaw);return entry;}finally{changed();}
}
export function settleKnowledge(entry:KnowledgePending,receipt:KnowledgeReceipt|null,storage:Storage=localStorage){settleKnowledgeEnvelope(entry,receipt===null||!receipt.changed&&!!entry.input.reason.trim(),storage);}
export function discardKnowledgeDraft(key:string,w:string,storage:Storage=localStorage){const state=readKnowledgeDraft(key,w,storage);if(state?.pendingOperation)throw Error('Original result must be resolved first');storage.removeItem(key);changed();}

export interface KnowledgeManagementDraft {workspaceId:string;id:string;name:string;action:KnowledgeManagementInput['action'];text:string;expectedRevision:number;expectedVersion:number;baseVersion:number;pendingOperation:string|null}
export interface KnowledgeManagementPending {kind:'management';input:KnowledgeManagementInput;draftKey:string;draftRaw:string}
export const knowledgeManagementDraftPrefix=(w:string)=>`aurora.knowledge.management-draft.${w}.`;
export const knowledgeManagementDraftKey=(w:string,win:string,id:string,action:KnowledgeManagementInput['action'],copyId?:string)=>knowledgeManagementDraftPrefix(w)+win+'.'+id+'.'+action+(copyId?'.'+copyId:'');
function managementSlot(key:string,w:string){const rest=key.slice(knowledgeManagementDraftPrefix(w).length).split('.');return key.startsWith(knowledgeManagementDraftPrefix(w))&&(rest.length===3||rest.length===4&&knowledgeId(rest[3]))&&knowledgeId(rest[0])&&knowledgeId(rest[1])&&KNOWLEDGE_MANAGEMENT_ACTIONS.includes(rest[2] as never);}
export function validKnowledgeManagementDraft(x:unknown,w:string):x is KnowledgeManagementDraft{
 try{if(!knowledgeObject(x)||x.workspaceId!==w||typeof x.name!=='string'||!x.name.trim()||knowledgeTextLength(x.name)>200||typeof x.text!=='string'||x.text.length>20000||/[\uD800-\uDFFF]/u.test(x.text)||x.pendingOperation!==null&&!knowledgeId(x.pendingOperation))return false;parseKnowledgeManagement({workspaceId:w,id:x.id,operationId:crypto.randomUUID(),expectedRevision:x.expectedRevision,expectedVersion:x.expectedVersion,baseVersion:x.baseVersion,action:x.action,text:x.text.trim()?x.text:'draft'});return true;}catch{return false;}
}
function managementDraftFromRaw(key:string,w:string,raw:string):KnowledgeManagementDraft{if(!managementSlot(key,w))throw Error('Invalid management draft slot');const value:unknown=JSON.parse(raw);if(!validKnowledgeManagementDraft(value,w))throw Error('Unreadable management draft preserved');const parts=key.slice(knowledgeManagementDraftPrefix(w).length).split('.');if(parts[1]!==value.id||parts[2]!==value.action)throw Error('Management draft scope mismatch');return value;}
export function readKnowledgeManagementDraft(key:string,w:string,storage:Storage=localStorage):KnowledgeManagementDraft|null{if(!managementSlot(key,w))throw Error('Invalid management draft slot');const raw=storage.getItem(key);return raw===null?null:managementDraftFromRaw(key,w,raw);}
export function saveKnowledgeManagementDraft(key:string,state:KnowledgeManagementDraft,storage:Storage=localStorage){if(!managementSlot(key,state.workspaceId)||!validKnowledgeManagementDraft(state,state.workspaceId))throw Error('Invalid management draft');const rest=key.slice(knowledgeManagementDraftPrefix(state.workspaceId).length).split('.');if(rest[1]!==state.id||rest[2]!==state.action)throw Error('Management draft scope mismatch');storage.setItem(key,JSON.stringify(state));changed();}
export function knowledgeManagementPending(x:unknown,w:string):x is KnowledgeManagementPending{
 try{if(!knowledgeObject(x)||x.kind!=='management'||typeof x.draftKey!=='string'||!managementSlot(x.draftKey,w)||typeof x.draftRaw!=='string')return false;const i=parseKnowledgeManagement(x.input),s:unknown=JSON.parse(x.draftRaw),parts=x.draftKey.slice(knowledgeManagementDraftPrefix(w).length).split('.');return i.workspaceId===w&&validKnowledgeManagementDraft(s,w)&&parts[1]===i.id&&parts[2]===i.action&&s.pendingOperation===i.operationId&&s.id===i.id&&s.action===i.action&&s.text===i.text&&s.expectedRevision===i.expectedRevision&&s.expectedVersion===i.expectedVersion&&s.baseVersion===i.baseVersion;}catch{return false;}
}
/** Both kinds share the existing knowledge pending namespace and exact settlement rules. */
export function knowledgeRequest(w:string,operationId:string,storage:Storage=localStorage):KnowledgePending|KnowledgeManagementPending|null{if(!knowledgeId(operationId))throw Error('Invalid knowledge operation');const raw=storage.getItem(knowledgePendingPrefix(w)+operationId);if(raw===null)return null;const x:unknown=JSON.parse(raw),management=knowledgeObject(x)&&Object.hasOwn(x,'kind');if(management?!knowledgeManagementPending(x,w):!knowledgePending(x,w))throw Error('Unreadable original knowledge operation preserved');const entry=x as KnowledgePending|KnowledgeManagementPending;if(entry.input.operationId!==operationId)throw Error('Original operation identity mismatch');return entry;}
export function knowledgePendingStatus(w:string,storage:Storage=localStorage){const prefix=knowledgePendingPrefix(w),items:(KnowledgePending|KnowledgeManagementPending)[]=[];let unreadable=false;for(let n=0;n<storage.length;n++){const key=storage.key(n);if(!key?.startsWith(prefix))continue;try{const entry=knowledgeRequest(w,key.slice(prefix.length),storage);if(entry)items.push(entry);}catch{unreadable=true;}}return {items,unreadable};}
function allKnowledgePending(w:string,storage:Storage){const result=knowledgePendingStatus(w,storage);if(result.unreadable)throw Error('Unreadable original knowledge operation preserved');return result.items;}
export function knowledgeConfirmationRequest(w:string,operationId:string,storage:Storage=localStorage){const entry=knowledgeRequest(w,operationId,storage);if(entry&&'kind'in entry)throw Error('Wrong knowledge operation kind');return entry;}
export function knowledgeManagementRequest(w:string,operationId:string,storage:Storage=localStorage){const entry=knowledgeRequest(w,operationId,storage);if(entry&&!('kind'in entry))throw Error('Wrong knowledge operation kind');return entry;}
export function readAllKnowledgeRequests(w:string,storage:Storage=localStorage){return allKnowledgePending(w,storage);}
export function readKnowledgeManagementPending(w:string,storage:Storage=localStorage){return allKnowledgePending(w,storage).filter((x):x is KnowledgeManagementPending=>'kind'in x);}
export function holdKnowledgeManagement(key:string,state:KnowledgeManagementDraft,input:KnowledgeManagementInput,storage:Storage=localStorage):KnowledgeManagementPending{
 const i=parseKnowledgeManagement(input),draft={...state,text:i.text,pendingOperation:i.operationId},entry:KnowledgeManagementPending={kind:'management',input:i,draftKey:key,draftRaw:JSON.stringify(draft)};if(!knowledgeManagementPending(entry,i.workspaceId))throw Error('Invalid original management request');const pendingKey=knowledgePendingPrefix(i.workspaceId)+i.operationId,prior=storage.getItem(pendingKey),raw=JSON.stringify(entry);if(prior!==null&&prior!==raw)throw Error('Original knowledge request changed');try{storage.setItem(pendingKey,raw);storage.setItem(key,entry.draftRaw);return entry;}finally{changed();}
}
export function settleKnowledgeManagement(entry:KnowledgeManagementPending,receipt:KnowledgeManagementReceipt|null,storage:Storage=localStorage){settleKnowledgeEnvelope(entry,receipt===null,storage);}
export function readKnowledgeManagementDrafts(w:string,storage:Storage=localStorage){const rows:{key:string;state:KnowledgeManagementDraft;raw:string}[]=[];for(let n=0;n<storage.length;n++){const key=storage.key(n);if(!key?.startsWith(knowledgeManagementDraftPrefix(w)))continue;const raw=storage.getItem(key);if(raw!==null)rows.push({key,state:managementDraftFromRaw(key,w,raw),raw});}return rows;}
function mutableManagementDraft(key:string,w:string,raw:string,storage:Storage){if(storage.getItem(key)!==raw)throw Error('Management draft changed');const state=managementDraftFromRaw(key,w,raw),pending=knowledgePendingStatus(w,storage);if(state.pendingOperation||pending.unreadable||pending.items.some(x=>x.draftKey===key))throw Error('Original result must be resolved first');return state;}
export function discardKnowledgeManagementDraft(key:string,w:string,win:string,raw:string,storage:Storage=localStorage){if(!knowledgeId(win)||!key.startsWith(knowledgeManagementDraftPrefix(w)+win+'.'))throw Error('Cannot discard another window draft');mutableManagementDraft(key,w,raw,storage);if(storage.getItem(key)!==raw)throw Error('Management draft changed');storage.removeItem(key);changed();}
export function copyKnowledgeManagementDraft(key:string,w:string,win:string,raw:string,storage:Storage=localStorage){if(!knowledgeId(win))throw Error('Invalid window');const state=mutableManagementDraft(key,w,raw,storage),copyKey=knowledgeManagementDraftKey(w,win,state.id,state.action,crypto.randomUUID());if(storage.getItem(copyKey)!==null)throw Error('Draft copy slot exists');saveKnowledgeManagementDraft(copyKey,state,storage);return {key:copyKey,state};}
function settleKnowledgeEnvelope(entry:KnowledgePending|KnowledgeManagementPending,keepDraft:boolean,storage:Storage){const key=knowledgePendingPrefix(entry.input.workspaceId)+entry.input.operationId;if(storage.getItem(key)!==JSON.stringify(entry))throw Error('Original knowledge request changed');if(storage.getItem(entry.draftKey)===entry.draftRaw){if(keepDraft){const s=JSON.parse(entry.draftRaw);storage.setItem(entry.draftKey,JSON.stringify({...s,pendingOperation:null}));}else storage.removeItem(entry.draftKey);}storage.removeItem(key);changed();}

// After restore the envelope may be the only remaining copy of the user's text.
export function hasOriginalDraft(entry:KnowledgePending|KnowledgeManagementPending){
 try{return localStorage.getItem(entry.draftKey)===entry.draftRaw;}catch{return false;}
}
export const restoredDraftNotice='恢复后的空间没有这条回执，未重发。原稿已保留，核对后可重新确认。';
