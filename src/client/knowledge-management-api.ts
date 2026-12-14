import {knowledgeTextLength} from '../shared/knowledge-input.ts';
import {createManagementClient,managementValidation as v,ManagementClientError} from './management-api.ts';
import {knowledgeAsset} from './knowledge-api.ts';
import {KNOWLEDGE_MANAGEMENT_ACTIONS,parseKnowledgeManagement,isKnowledgeManagementState} from '../shared/knowledge-management-contracts.ts';
import type {KnowledgeManagementInput,KnowledgeManagementEvent,KnowledgeManagementReceipt,KnowledgeManagementView,KnowledgeManagementHistory,KnowledgeKnownReferences} from '../shared/knowledge-management-contracts.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
const hash=(x:unknown)=>v.str(x)&&/^[a-f0-9]{64}$/u.test(x);
function validEvent(x:unknown,w:string,id:string):x is KnowledgeManagementEvent{
 if(!v.record(x)||!v.id(x.id)||x.workspaceId!==w||x.knowledgeId!==id||!v.integer(x.revision)||x.revision<2||!v.integer(x.version)||x.version<1||x.version>x.revision||!KNOWLEDGE_MANAGEMENT_ACTIONS.includes(x.action as never)||!v.str(x.text)||x.text.length>20000||x.text!==x.text.trim()||['note','retire'].includes(String(x.action))&&!x.text.trim()||!isKnowledgeManagementState(x.state)||!v.record(x.actor)||x.actor.kind!=='local'||!v.str(x.actor.id)||!x.actor.id.trim()||!v.str(x.actor.name)||!x.actor.name.trim()||!v.instant(x.recordedAt)||!v.id(x.operationId))return false;
 if(x.action==='restrict'&&!x.state.outboundBlocked||x.action==='unrestrict'&&x.state.outboundBlocked||x.action==='archive'&&!x.state.archived||x.action==='unarchive'&&x.state.archived||x.action==='retire'&&(!x.state.retired||x.state.retirementNote!==x.text)||x.action==='restore'&&x.state.retired)return false;
 try{canonicalJson(x);return true;}catch{return false;}
}
export function knowledgeManagementReceipt(x:unknown,i:KnowledgeManagementInput):x is KnowledgeManagementReceipt{
 if(!v.record(x)||x.contract!=='aurora.knowledge-management-receipt/1'||x.workspaceId!==i.workspaceId||x.id!==i.id||x.operationId!==i.operationId||x.action!==i.action||x.text!==i.text||x.expectedRevision!==i.expectedRevision||x.expectedVersion!==i.expectedVersion||x.baseVersion!==i.baseVersion||typeof x.changed!=='boolean'||!knowledgeAsset(x.item,i.workspaceId,i.id)||x.item.currentVersion!==i.expectedVersion||x.item.revision!==i.expectedRevision+(x.changed?1:0)||!isKnowledgeManagementState(x.state))return false;
 if(i.action==='restrict'&&!x.state.outboundBlocked||i.action==='unrestrict'&&x.state.outboundBlocked||i.action==='archive'&&!x.state.archived||i.action==='unarchive'&&x.state.archived||i.action==='retire'&&(!x.state.retired||x.state.retirementNote!==i.text)||i.action==='restore'&&x.state.retired)return false;
 if(!x.changed)return !i.text&&x.event===null;
 return validEvent(x.event,i.workspaceId,i.id)&&x.event.operationId===i.operationId&&x.event.revision===x.item.revision&&x.event.version===i.baseVersion&&x.event.action===i.action&&x.event.text===i.text&&x.event.recordedAt===x.item.updatedAt&&canonicalJson(x.event.state)===canonicalJson(x.state);
}
export function createKnowledgeManagementClient(fetchRequest:typeof fetch=globalThis.fetch){
 const request=createManagementClient(fetchRequest).request;
 const parse=(x:KnowledgeManagementInput)=>{try{return parseKnowledgeManagement(x);}catch{throw new ManagementClientError('INVALID_INPUT');}};
 const write=(value:KnowledgeManagementInput,signal?:AbortSignal)=>{const i=parse(value),{id,...payload}=i;return request(`/api/knowledge/${id}/manage`,(x):x is KnowledgeManagementReceipt=>knowledgeManagementReceipt(x,i),payload,signal);};
 return {
  write,
  view:(w:string,id:string,signal?:AbortSignal)=>request(`/api/knowledge/${encodeURIComponent(id)}/management`,(x):x is KnowledgeManagementView=>v.record(x)&&x.contract==='aurora.knowledge-management/1'&&x.workspaceId===w&&x.id===id&&knowledgeAsset(x.item,w,id)&&isKnowledgeManagementState(x.state),undefined,signal),
  history(w:string,id:string,before?:number,signal?:AbortSignal){return request(`/api/knowledge/${encodeURIComponent(id)}/management/events${before?'?before='+before:''}`,(x):x is KnowledgeManagementHistory=>{
   if(!v.record(x)||x.contract!=='aurora.knowledge-management-history/1'||x.workspaceId!==w||x.id!==id||!knowledgeAsset(x.item,w,id)||!Array.isArray(x.events)||x.events.length>20)return false;const item=x.item,rows=x.events;
   return rows.every((e,j)=>validEvent(e,w,id)&&e.version<=item.currentVersion&&e.revision<=item.revision&&(before===undefined||e.revision<before)&&(j===0||Number(rows[j-1].revision)>e.revision))&&new Set(rows.map(e=>e.id)).size===rows.length&&(x.next===null||rows.length===20&&x.next===rows.at(-1)?.revision);
  },undefined,signal);},
  references(w:string,id:string,n:number,fingerprint:string,offset=0,signal?:AbortSignal){return request(`/api/knowledge/${encodeURIComponent(id)}/references/${n}?offset=${offset}`,(x):x is KnowledgeKnownReferences=>{
   if(!v.record(x)||x.contract!=='aurora.knowledge-known-references/1'||x.workspaceId!==w||x.id!==id||x.version!==n||x.fingerprint!==fingerprint||x.offset!==offset||x.scope!=='local-knowledge-source-links'||!Array.isArray(x.unknownScope)||x.unknownScope.length>16||!x.unknownScope.every(s=>v.str(s)&&!!s.trim()&&s.length<=20000)||!v.integer(x.total)||!Array.isArray(x.items)||x.items.length!==Math.min(20,Math.max(0,x.total-offset)))return false;
   return x.items.every(row=>v.record(row)&&v.id(row.id)&&v.integer(row.version)&&row.version>0&&(row.state==='unavailable'||row.state==='ready'&&v.str(row.name)&&!!row.name.trim()&&knowledgeTextLength(row.name)<=200&&hash(row.fingerprint)))&&new Set(x.items.map(row=>row.id+':'+row.version)).size===x.items.length&&x.nextOffset===(offset+x.items.length<x.total?offset+x.items.length:null);
  },undefined,signal);},
  async resolve(value:KnowledgeManagementInput,signal?:AbortSignal){const i=parse(value),found=await request(`/api/operations/${i.operationId}`,(x):x is {state:'committed'|'not_found';item:KnowledgeManagementReceipt|null}=>v.record(x)&&x.contract==='aurora.operation/1'&&x.workspaceId===i.workspaceId&&x.operationId===i.operationId&&(x.state==='committed'&&knowledgeManagementReceipt(x.item,i)||x.state==='not_found'&&x.item===null),undefined,signal);if(found.item)return found.item;try{return await write(i,signal);}catch(e){if(e instanceof ManagementClientError&&['INVALID_INPUT','FORBIDDEN','NOT_FOUND','INVALID_STATE','REVISION_CONFLICT','OPERATION_CONFLICT'].includes(e.code))e.knownUnapplied=true;throw e;}}
 };
}
