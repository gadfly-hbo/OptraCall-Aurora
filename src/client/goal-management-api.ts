import type {GoalInputPort} from '../shared/goal-input.ts';
import {goalDetails,goalManage} from '../shared/goal-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import type {GoalDefinition} from '../shared/goal-contracts.ts';
import type {GoalDetail,GoalDirectory,GoalDirectoryQuery,GoalRecord,GoalState,GoalManagementReceipt,GoalManage,GoalRecordHistory,GoalNameCheck} from '../shared/goal-management-contracts.ts';
import {knowledgeSourceSnapshot} from './knowledge-source-api.ts';
/** Shared input schema is also used for restored drafts; it carries no platform dependency. */
export const goalDraftPort:GoalInputPort={fail(){throw Error('Original Goal draft invalid');},text(x,max=200,empty=false){if(typeof x!=='string'||/[\uD800-\uDFFF]/u.test(x)||x.length>max||!empty&&!x.trim())throw Error('Original Goal field invalid');return x;},uuid(x){if(!v.id(x))throw Error('Original Goal identity invalid');return x;}};
export function goalDefinition(x:unknown):x is GoalDefinition{
 try{
  if(!v.record(x)||!v.id(x.id)||!v.id(x.workspaceId)||!v.str(x.code)||!v.integer(x.version)||x.version<1||!v.integer(x.revision)||x.revision<x.version||!v.instant(x.recordedAt)||!v.record(x.actor)||x.actor.kind!=='local'||!v.owner(x.actor))return false;
  for(const k of ['name','purpose','criterion','scope','period'])goalDraftPort.text(x[k],k==='name'?200:k==='period'?500:20000,k==='purpose'||k==='scope'||k==='period');
  if(x.details!==undefined){if(!v.record(x.details)||!Array.isArray(x.details.sources)||!x.details.sources.every(s=>knowledgeSourceSnapshot(s,String(x.workspaceId))))return false;goalDetails({...x.details,sources:x.details.sources.map(s=>s.reference)},goalDraftPort);}
  return true;
 }catch{return false;}
}
export function goalState(x:unknown,w:string):x is GoalState{return v.record(x)&&x.workspaceId===w&&v.id(x.id)&&v.str(x.code)&&v.integer(x.revision)&&x.revision>0&&v.integer(x.currentVersion)&&x.currentVersion>0&&x.currentVersion<=x.revision&&['active','ended'].includes(String(x.tracking))&&v.integer(x.round)&&x.round>0&&typeof x.archived==='boolean'&&v.instant(x.updatedAt);}
export function goalRecord(x:unknown,w:string,id:string):x is GoalRecord{
 try{
  if(!v.record(x)||x.workspaceId!==w||x.goalId!==id||!v.id(x.id)||!v.integer(x.goalVersion)||x.goalVersion<1||!v.integer(x.revision)||x.revision<2||!v.integer(x.round)||x.round<1||!Array.isArray(x.sources)||!x.sources.every(s=>knowledgeSourceSnapshot(s,w))||!v.record(x.actor)||x.actor.kind!=='local'||!v.owner(x.actor)||!v.instant(x.recordedAt)||!v.id(x.operationId)||typeof x.effective!=='boolean'||x.sourceState!==undefined&&!['ready','unavailable'].includes(String(x.sourceState)))return false;
  goalManage({workspaceId:w,operationId:x.operationId,goalId:id,goalVersion:x.goalVersion,expectedRevision:x.revision-1,kind:x.kind,action:x.action,targetId:x.targetId,reason:x.reason,data:x.data,sources:x.sources.map(s=>s.reference)},goalDraftPort);return true;
 }catch{return false;}
}
export function goalManagementReceipt(x:unknown,input:GoalManage):x is GoalManagementReceipt{
 try{
  const expected=goalManage(input,goalDraftPort),w=input.workspaceId,id=input.goalId;
  if(!v.record(x)||x.contract!=='aurora.goal-management/1'||x.workspaceId!==w||x.operationId!==input.operationId||!goalState(x.item,w)||x.item.id!==id||typeof x.changed!=='boolean'||x.item.revision!==input.expectedRevision+(x.changed?1:0)||x.item.currentVersion<input.goalVersion)return false;
  if(!x.changed)return x.record===null;
  return goalRecord(x.record,w,id)&&x.record.goalVersion===input.goalVersion&&x.record.revision===x.item.revision&&x.record.round===x.item.round&&x.record.operationId===input.operationId&&x.record.kind===input.kind&&x.record.action===input.action&&x.record.targetId===expected.targetId&&x.record.reason===expected.reason&&canonicalJson(x.record.data)===canonicalJson(expected.data)&&canonicalJson(x.record.sources.map(s=>s.reference))===canonicalJson(expected.sources)&&x.record.effective===(input.action!=='withdraw');
 }catch{return false;}
}
function detail(x:unknown,w:string,id?:string,version?:number):x is GoalDetail{
 if(!v.record(x)||x.contract!=='aurora.goal-detail/1'||x.workspaceId!==w||!goalState(x.item,w)||id&&x.item.id!==id||!goalDefinition(x.definition)||x.definition.id!==x.item.id||x.definition.workspaceId!==w||x.definition.version!==(version??x.item.currentVersion)||x.definition.version>x.item.currentVersion||!v.record(x.summary)||!['none','ready','pending'].includes(String(x.summary.state))||!['automatic','manual'].includes(String(x.summary.mode))||!v.str(x.summary.reason))return false;
 const item=x.item,definition=x.definition,summary=x.summary;
 if(summary.record!==null&&(!goalRecord(summary.record,w,item.id)||summary.record.kind!=='observation'||summary.record.goalVersion!==definition.version)||summary.state==='ready'&&(summary.record===null||!v.record(summary.record)||summary.record.effective!==true||summary.record.sourceState!=='ready')||summary.state==='none'&&summary.record!==null)return false;
 if(summary.selection!==null&&(!goalRecord(summary.selection,w,item.id)||summary.selection.kind!=='summary'||summary.selection.goalVersion!==definition.version||summary.selection.action!==(summary.mode==='manual'?'select':'automatic'))||summary.mode==='manual'&&summary.selection===null)return false;
 const arrays=[['observations','observation'],['judgements','judgement'],['notes','note']] as const,ids=new Set<string>();
 for(const [key,kind] of arrays){const records=x[key];if(!Array.isArray(records))return false;for(const r of records){if(!goalRecord(r,w,item.id)||r.goalVersion!==definition.version||r.kind!==kind||r.revision>item.revision||r.round>item.round||ids.has(r.id))return false;ids.add(r.id);}}
 return x.lastEnd===null||goalRecord(x.lastEnd,w,item.id)&&x.lastEnd.kind==='tracking'&&x.lastEnd.action==='end'&&x.lastEnd.revision<=item.revision&&x.lastEnd.round<=item.round;
}
export function createGoalManagementClient(fetchRequest:typeof fetch=globalThis.fetch){const api=createManagementClient(fetchRequest);return {
 nameMatches(w:string,name:string,excludeId?:string,signal?:AbortSignal){const params=new URLSearchParams({name,...(excludeId?{excludeId}:{})});return api.request('/api/goals/name-check?'+params,(x):x is GoalNameCheck=>v.record(x)&&x.contract==='aurora.goal-name-check/1'&&x.workspaceId===w&&x.name===name&&x.excludeId===(excludeId??null)&&v.integer(x.matched)&&x.matched>=0,undefined,signal);},
 detail(w:string,id:string,version?:number,signal?:AbortSignal){return api.request(`/api/goals/${id}/detail${version?`?version=${version}`:''}`,(x):x is GoalDetail=>detail(x,w,id,version),undefined,signal);},
 directory(w:string,query:Partial<GoalDirectoryQuery>={},signal?:AbortSignal){const expected={q:'',owner:'',tracking:'active',archived:'hidden',offset:0,limit:20,...query},params=new URLSearchParams(Object.entries(query).map(([k,value])=>[k,String(value)]));return api.request('/api/goals/directory?'+params,(x):x is GoalDirectory=>v.record(x)&&x.contract==='aurora.goal-directory/1'&&x.workspaceId===w&&v.record(x.query)&&canonicalJson(x.query)===canonicalJson(expected)&&v.integer(x.totalReadable)&&x.totalReadable>=0&&v.integer(x.matched)&&x.matched>=0&&x.matched<=x.totalReadable&&Array.isArray(x.items)&&x.items.length<=expected.limit&&x.items.length<=Math.max(0,x.matched-expected.offset)&&x.items.every(d=>detail(d,w))&&new Set(x.items.map(d=>d.item.id)).size===x.items.length&&x.nextOffset===(expected.offset+x.items.length<x.matched?expected.offset+x.items.length:null),undefined,signal);},
 manage(input:GoalManage){const {goalId,...body}=input;return api.request(`/api/goals/${goalId}/manage`,(x):x is GoalManagementReceipt=>goalManagementReceipt(x,input),body);},
 records(w:string,id:string,before?:number,signal?:AbortSignal){return api.request(`/api/goals/${id}/records${before?`?before=${before}`:''}`,(x):x is GoalRecordHistory=>{if(!v.record(x)||x.contract!=='aurora.goal-record-history/1'||x.workspaceId!==w||x.goalId!==id||!Array.isArray(x.items)||x.items.length>20||!x.items.every(r=>goalRecord(r,w,id))||new Set(x.items.map(r=>r.id)).size!==x.items.length)return false;const rows=x.items as GoalRecord[];return rows.every((r,i)=>r.revision<(i?rows[i-1]!.revision:before??Infinity))&&(x.next===null||rows.length===20&&x.next===rows.at(-1)!.revision);},undefined,signal);},
 record(w:string,id:string,rid:string,signal?:AbortSignal){return api.request(`/api/goals/${id}/records/${rid}`,(x):x is GoalRecord=>goalRecord(x,w,id)&&x.id===rid&&(x.sourceState==='ready'||x.sourceState==='unavailable'),undefined,signal);},
 };
}
