import {materialReferences} from './material-api.ts';
import type {BriefVersion,BriefDraft,BriefView,BriefReceipt,BriefSelection,BriefReference,BriefDraftInput,BriefSaveInput,BriefHistory,BriefAgreementUsage} from '../shared/brief-contracts.ts';
import {taskRoot} from './task-api.ts';
import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';

export function briefSelection(r:BriefSelection|BriefReference):BriefSelection{return r.kind==='input'?{kind:r.kind,workspaceId:r.workspaceId,id:r.id,title:r.title,note:r.note,url:r.url}:{kind:r.kind,workspaceId:r.workspaceId,caseId:r.caseId,recordId:r.recordId,version:r.version,...(r.kind==='agreement'?{projectId:r.projectId}:{})} as BriefSelection;}
export function briefReference(value:unknown,w:string,c:string|null):value is BriefReference{
 if(!v.record(value)||value.workspaceId!==w)return false;
 if(value.kind==='input')return v.id(value.id)&&v.str(value.title)&&!!value.title.trim()&&v.str(value.note)&&v.str(value.url)&&value.role==='input'&&['metadata','link'].includes(String(value.coverage));
 return c!==null&&value.caseId===c&&v.id(value.recordId)&&v.integer(value.version)&&value.version>0&&value.coverage==='full'&&(value.kind==='decision'&&value.role==='basis'||(value.kind==='case_agreement'||value.kind==='agreement'&&v.id(value.projectId))&&value.role==='constraint')&&v.record(value.metadata)&&v.str(value.metadata.label)&&v.instant(value.metadata.recordedAt)&&v.str(value.metadata.recordedBy);
}
function references(value:unknown,w:string,c:string|null):value is BriefReference[]{
 if(!Array.isArray(value)||value.length>64||!value.every(r=>briefReference(r,w,c)))return false;
 const keys=value.map(r=>r.kind==='input'?`input:${r.id}`:`${r.kind}:${r.recordId}:${r.version}`);return new Set(keys).size===keys.length;
}
function actor(value:unknown){return v.record(value)&&value.kind==='local'&&v.owner(value);}
export function briefVersion(value:unknown,w:string,t:string,c:string|null):value is BriefVersion{
 return v.record(value)&&v.id(value.id)&&value.workspaceId===w&&value.taskId===t&&(value.caseId===null||value.caseId===c)&&v.integer(value.version)&&value.version>0&&v.str(value.body)&&v.str(value.reason)&&v.str(value.providedBy)&&v.instant(value.savedAt)&&actor(value.actor)&&references(value.references,w,c)&&(value.materials===undefined||materialReferences(value.materials,w));
}
function draft(value:unknown,w:string,t:string,c:string|null):value is BriefDraft{
 return v.record(value)&&v.id(value.id)&&value.workspaceId===w&&value.taskId===t&&actor(value.actor)&&v.integer(value.revision)&&value.revision>0&&v.integer(value.baseVersion)&&value.baseVersion>=0&&v.integer(value.baseTaskRevision)&&value.baseTaskRevision>0&&v.str(value.body)&&v.str(value.reason)&&v.str(value.providedBy)&&v.instant(value.updatedAt)&&references(value.references,w,c)&&(value.materials===undefined||materialReferences(value.materials,w));
}
export function briefView(value:unknown,w:string,id:string):value is BriefView{
 return v.record(value)&&value.contract==='aurora.brief/1'&&taskRoot(value.item)&&value.item.workspaceId===w&&value.item.id===id&&actor(value.actor)&&(value.current===null||briefVersion(value.current,w,id,value.item.caseId))&&(value.draft===null||draft(value.draft,w,id,value.item.caseId)&&v.record(value.actor)&&value.draft.actor.id===value.actor.id);
}
export function createBriefClient(fetchRequest:typeof fetch=globalThis.fetch){
 const request=createManagementClient(fetchRequest).request;
 function receipt(value:unknown,input:BriefDraftInput|BriefSaveInput):value is BriefReceipt{
  return v.record(value)&&value.contract===('body' in input?'aurora.brief-draft-mutation/1':'aurora.brief-mutation/1')&&value.workspaceId===input.workspaceId&&value.taskId===input.id&&value.operationId===input.operationId&&typeof value.changed==='boolean'&&taskRoot(value.item)&&value.item.workspaceId===input.workspaceId&&value.item.id===input.id&&(value.current===null||briefVersion(value.current,input.workspaceId,input.id,value.item.caseId))&&draft(value.draft,input.workspaceId,input.id,value.item.caseId)
   &&('body' in input?value.draft.revision===input.expectedDraftRevision+(value.changed?1:0):value.current!==null&&v.record(value.current)&&value.current.version===input.expectedVersion+(value.changed?1:0)&&value.item.revision===input.expectedRevision+(value.changed?1:0)&&value.draft.revision===input.draftRevision+(value.changed?1:0));
 }
 function route(input:BriefDraftInput|BriefSaveInput){if(!v.id(input.id)||!v.id(input.workspaceId)||!v.id(input.operationId))throw new ManagementClientError('INVALID_INPUT');return `/api/tasks/${input.id}/brief/${'body' in input?'draft':'save'}`;}
 function write(input:BriefDraftInput|BriefSaveInput){const {id,...payload}=input;return request(route(input),(x):x is BriefReceipt=>receipt(x,input),payload);}
 return {
  view:(w:string,id:string,signal?:AbortSignal)=>request(`/api/tasks/${encodeURIComponent(id)}/brief`,(x):x is BriefView=>briefView(x,w,id),undefined,signal),
  version:(w:string,id:string,number:number,signal?:AbortSignal)=>request(`/api/tasks/${encodeURIComponent(id)}/brief/versions/${number}`,(x):x is {contract:'aurora.brief-version/1';item:BriefView['item'];version:BriefVersion}=>v.record(x)&&x.contract==='aurora.brief-version/1'&&taskRoot(x.item)&&x.item.workspaceId===w&&x.item.id===id&&briefVersion(x.version,w,id,x.item.caseId)&&x.version.version===number,undefined,signal),
  history:(w:string,id:string,before?:number,signal?:AbortSignal)=>request(`/api/tasks/${encodeURIComponent(id)}/brief/versions${before?'?before='+before:''}`,(x):x is BriefHistory=>{
   if(!v.record(x)||x.contract!=='aurora.brief-history/1'||!taskRoot(x.item)||x.item.workspaceId!==w||x.item.id!==id||!Array.isArray(x.versions)||x.versions.length>20)return false;
   const item=x.item,versions=x.versions;
   return versions.every((r,i)=>v.record(r)&&briefVersion({...r,body:'',references:[]},w,id,item.caseId)&&r.id===versions[0]?.id&&v.integer(r.referenceCount)&&r.referenceCount>=0&&r.referenceCount<=64&&(before===undefined||Number(r.version)<before)&&(i===0||v.record(versions[i-1])&&Number(versions[i-1].version)>Number(r.version)))&&(x.next===null||v.integer(x.next)&&x.next===versions.at(-1)?.version);
  },undefined,signal),
  write,
  agreementUsage:(w:string,c:string|null,p:string,r:string,n:number,signal?:AbortSignal)=>request(`/api/projects/${encodeURIComponent(p)}/brief-uses?recordId=${encodeURIComponent(r)}&version=${n}`,(x):x is BriefAgreementUsage=>v.record(x)&&x.contract==='aurora.brief-agreement-usage/1'&&x.workspaceId===w&&x.projectId===p&&x.recordId===r&&x.version===n&&Array.isArray(x.tasks)&&x.tasks.every(row=>v.record(row)&&taskRoot(row.task)&&row.task.workspaceId===w&&row.task.caseId===c&&Array.isArray(row.versions)&&row.versions.length>0&&row.versions.every(vn=>v.integer(vn)&&vn>0)),undefined,signal),
  async resolve(input:BriefDraftInput|BriefSaveInput){route(input);const found=await request(`/api/operations/${input.operationId}`,(x):x is {state:'committed'|'not_found';item:BriefReceipt|null}=>v.record(x)&&x.contract==='aurora.operation/1'&&(x.state==='committed'&&receipt(x.item,input)||x.state==='not_found'&&x.item===null));if(found.item)return found.item;
   try{return await write(input);}catch(error){if(error instanceof ManagementClientError&&['REVISION_CONFLICT','PARENT_CLOSED','INVALID_STATE','INVALID_INPUT','FORBIDDEN','NOT_FOUND'].includes(error.code))error.knownUnapplied=true;throw error;}
  },
 };
}
