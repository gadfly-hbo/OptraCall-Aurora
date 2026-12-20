import type { TaskRoot } from '../shared/root-contracts.ts';
import type { TaskDetail,TaskDirectory,TaskHistoryPage,TaskReference } from '../shared/task-contracts.ts';
import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';

import {taskRoot} from './task-validation.ts';
export {taskRoot} from './task-validation.ts';
import {casePlanningRecord} from './case-planning-api.ts';
function reference(value:unknown,w:string,c:string|null):value is TaskReference{
 return c!==null&&v.record(value)&&value.workspaceId===w&&value.caseId===c&&v.id(value.recordId)&&v.integer(value.version)&&value.version>0&&(value.kind==='decision'||value.kind==='case_agreement'||value.kind==='agreement'&&v.id(value.projectId));
}
export function taskDetail(value:unknown,w:string,id?:string):value is TaskDetail{
 if(!v.record(value)||value.contract!=='aurora.task-detail/1'||value.canAssociate!==undefined&&typeof value.canAssociate!=='boolean'||!taskRoot(value.item)||value.item.workspaceId!==w||id&&value.item.id!==id)return false;const item=value.item;
 const parent=(value:unknown,kind:'case'|'project',id:string)=>v.record(value)&&(value.state==='ready'?v.root(value.item)&&value.item.kind===kind&&value.item.workspaceId===w&&value.item.id===id&&(value.item.kind==='case'||value.item.caseId===item.caseId):['missing','unavailable'].includes(String(value.state))&&value.item===null);
 return (item.caseId===null?v.record(value.parent)&&value.parent.state==='none'&&value.parent.item===null:parent(value.parent,'case',item.caseId))&&(item.projectId===null?value.project===null:parent(value.project,'project',item.projectId))
  &&(value.professionalReviewOf===undefined||v.record(value.professionalReviewOf)&&v.id(value.professionalReviewOf.taskId)&&value.professionalReviewOf.taskId!==item.id&&v.id(value.professionalReviewOf.deliveryId)&&v.integer(value.professionalReviewOf.version)&&value.professionalReviewOf.version>0)
  &&(value.followupOf===null||v.id(value.followupOf))&&['never','unknown','recorded'].includes(String(value.externalHistory))&&['not_connected','market_snapshot'].includes(String(value.externalConnection))&&(value.executor===undefined||value.executor===null||v.str(value.executor)&&!!value.executor.trim())
  &&Array.isArray(value.references)&&value.references.length<=3&&new Set(value.references.map(r=>v.record(r)&&v.record(r.ref)?r.ref.kind:null)).size===value.references.length
  &&value.references.every(source=>{
   if(!v.record(source)||!reference(source.ref,w,item.caseId)||!(source.latestVersion===null||v.integer(source.latestVersion)&&source.latestVersion>0)||!(source.currentState===null||v.str(source.currentState)))return false;
   const ref=source.ref;
   if(source.state!=='ready')return ['missing','unavailable'].includes(String(source.state))&&source.record===null;
   if(!v.integer(source.latestVersion)||source.latestVersion<ref.version)return false;
   const record=source.record;
   if(ref.kind==='decision')return v.caseRecord(record,w,ref.caseId)&&record.kind==='decision'&&record.id===ref.recordId&&record.version===ref.version;
   if(ref.kind==='case_agreement')return casePlanningRecord(record,w,ref.caseId)&&record.kind==='agreement'&&record.id===ref.recordId&&record.version===ref.version;
   return v.projectRecord(record,{workspaceId:w,id:ref.projectId,caseId:ref.caseId,round:Number.MAX_SAFE_INTEGER})&&record.kind==='agreement'&&record.id===ref.recordId&&record.version===ref.version;
  });
}
function directory(value:unknown):value is TaskDirectory{
 if(!v.record(value)||value.contract!=='aurora.tasks/1'||!v.record(value.workspace)||!v.id(value.workspace.id)||!v.str(value.workspace.name)||!v.instant(value.workspace.createdAt))return false;
 const w=value.workspace.id;
 return v.record(value.actor)&&value.actor.kind==='local'&&v.owner(value.actor)&&Array.isArray(value.tasks)&&value.tasks.every(t=>taskDetail(t,w))&&new Set(value.tasks.map(t=>t.item.id)).size===value.tasks.length;
}
function history(value:unknown,w:string,id:string):value is TaskHistoryPage{
 if(!v.record(value)||value.contract!=='aurora.task-history/1'||!taskRoot(value.item)||value.item.workspaceId!==w||value.item.id!==id||!Array.isArray(value.events))return false;const item=value.item;
 return(value.next===null||v.id(value.next))&&value.events.length<=50&&new Set(value.events.map(e=>v.record(e)?e.id:null)).size===value.events.length&&value.events.every(e=>v.record(e)&&v.id(e.id)&&e.workspaceId===w&&e.kind==='task'&&e.subjectId===id&&e.taskId===id&&(e.caseId===null||e.caseId===item.caseId)&&(e.projectId===null||v.id(e.projectId))&&v.integer(e.revision)&&e.revision>0&&e.revision<=item.revision
  &&['created','renamed','updated','task_organized','task_terminated','task_restored','self_completed','self_corrected','delivery_received','delivery_repaired','delivery_reviewed','review_corrected','gap_communicated','review_task_created','brief_saved','collaboration_changed'].includes(String(e.action))&&v.record(e.actor)&&e.actor.kind==='local'&&v.owner(e.actor)&&v.instant(e.occurredAt)&&v.id(e.operationId)&&v.record(e.changes)&&Object.values(e.changes).every(c=>v.record(c)&&Object.hasOwn(c,'before')&&Object.hasOwn(c,'after'))&&(e.reason===undefined||v.str(e.reason)));
}
export function createTaskClient(fetchRequest:typeof fetch=globalThis.fetch){
 const transport=createManagementClient(fetchRequest),request=transport.request;
 type Payload={operationId:string;workspaceId:string}&Record<string,unknown>;
 function guard(path:string,input:Payload){const match=/^\/api\/tasks(?:\/([0-9a-f-]{36})\/(update|organize|associate|terminate|restore))?$/u.exec(path);if(!match||match[1]&&!v.id(match[1])||!v.id(input.operationId)||!v.id(input.workspaceId))throw new ManagementClientError('INVALID_INPUT');}
 function expected(item:unknown,path:string,input:Payload):item is TaskRoot{
  if(!taskRoot(item)||item.workspaceId!==input.workspaceId)return false;
  const match=/^\/api\/tasks(?:\/([0-9a-f-]{36})\/(update|organize|associate|terminate|restore))?$/u.exec(path);if(!match)return false;
  return match[1]?item.id===match[1]&&(match[2]!=='associate'||item.caseId===input.caseId):item.caseId===(input.caseId??null)&&item.projectId===(input.projectId??null);
 }
 function valid(value:unknown,path:string,input:Payload):value is {contract:'aurora.task-mutation/1';item:TaskRoot}{return v.record(value)&&value.contract==='aurora.task-mutation/1'&&expected(value.item,path,input);}
 return {
  directory:(signal?:AbortSignal)=>request('/api/tasks',directory,undefined,signal),
  detail:(w:string,id:string,signal?:AbortSignal)=>request(`/api/tasks/${encodeURIComponent(id)}`,(value):value is TaskDetail=>taskDetail(value,w,id),undefined,signal),
  history:(w:string,id:string,cursor?:string,signal?:AbortSignal)=>request(`/api/tasks/${encodeURIComponent(id)}/history${cursor?'?cursor='+encodeURIComponent(cursor):''}`,(value):value is TaskHistoryPage=>history(value,w,id),undefined,signal),
  write:(path:string,input:Payload)=>{guard(path,input);return request(path,(value):value is {contract:'aurora.task-mutation/1';item:TaskRoot}=>valid(value,path,input),input);},
  async lookupCreation(input:Payload){
   guard('/api/tasks',input);
   const result=await request('/api/operations/'+input.operationId,(x):x is {item:TaskRoot|null}=>
    v.record(x)&&x.contract==='aurora.operation/1'&&(x.state==='committed'&&expected(x.item,'/api/tasks',input)||x.state==='not_found'&&x.item===null));
   return result.item;
  },
  async resolve(path:string,input:Payload){
   guard(path,input);
   const result=await request(`/api/operations/${encodeURIComponent(input.operationId)}`,(value):value is {state:'committed'|'not_found';item:TaskRoot|null}=>v.record(value)&&value.contract==='aurora.operation/1'&&(value.state==='committed'&&expected(value.item,path,input)||value.state==='not_found'&&value.item===null));
   if(result.item)return {contract:'aurora.task-mutation/1' as const,item:result.item};
   if(path.endsWith('/organize')||input.projectId!=null){const e=new ManagementClientError('PROJECT_RETIRED');e.knownUnapplied=true;throw e;}
   try{return await request(path,(value):value is {contract:'aurora.task-mutation/1';item:TaskRoot}=>valid(value,path,input),input);}catch(error){if(error instanceof ManagementClientError&&['PROJECT_RETIRED','REVISION_CONFLICT','PARENT_CLOSED','INVALID_STATE','INVALID_INPUT','FORBIDDEN','NOT_FOUND'].includes(error.code))error.knownUnapplied=true;throw error;}
  },
 };
}
