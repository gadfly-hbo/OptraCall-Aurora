import type {SelfCompletionRecord,SelfCompletionView,SelfCompletionInput,SelfCompletionReceipt,CaseSelfCompletions} from '../shared/self-completion-contracts.ts';
import {createManagementClient,managementValidation as v,ManagementClientError} from './management-api.ts';
import {taskRoot} from './task-validation.ts';
export function selfRecord(x:unknown,w:string,id:string):x is SelfCompletionRecord {
 return v.record(x)&&v.id(x.id)&&x.workspaceId===w&&x.taskId===id&&(x.caseId===null||v.id(x.caseId))&&(x.projectId===null||v.id(x.projectId))&&v.integer(x.taskRevision)&&x.taskRevision>0
 &&['draft','ready'].includes(String(x.originalStatus))&&v.record(x.actor)&&x.actor.kind==='local'&&v.owner(x.actor)&&v.instant(x.recordedAt)&&v.id(x.operationId)
 &&(x.action==='complete'&&v.str(x.note)&&x.note.trim().length>0&&x.note.length<=20000&&x.reason===null&&x.correctsId===null
 ||x.action==='correct'&&x.note===null&&v.str(x.reason)&&x.reason.trim().length>0&&x.reason.length<=5000&&v.id(x.correctsId));
}
export function selfView(x:unknown,w:string,id:string):x is SelfCompletionView {
 if(!v.record(x)||x.contract!=='aurora.self-completion/1'||!taskRoot(x.item)||x.item.workspaceId!==w||x.item.id!==id||!Array.isArray(x.history)
 ||!['known_local','external_trace','history_unknown','parent_unavailable','parent_closed'].includes(String(x.qualification)))return false;
 const item=x.item,rows=x.history;
 if(!rows.every(r=>selfRecord(r,w,id)&&r.taskRevision<=item.revision)||new Set(rows.map(r=>r.id)).size!==rows.length
 ||rows.some((r,i)=>i>0&&r.taskRevision>=rows[i-1].taskRevision))return false;
 const actual=x.current;
 const head=rows[0],current=head?.action==='complete'?head:null;
 if(current?(!selfRecord(actual,w,id)||(['id','workspaceId','taskId','caseId','projectId','taskRevision','action','originalStatus','note','reason','correctsId','recordedAt','operationId'] as const).some(k=>actual[k]!==current[k])||actual.actor.id!==current.actor.id||actual.actor.name!==current.actor.name||item.status!=='done'):x.current!==null)return false;
 return x.canComplete===((x.qualification==='known_local'||x.qualification==='parent_closed')&&['draft','ready'].includes(item.status)&&current===null)
 &&x.canCorrect===(x.qualification==='known_local'&&item.status==='done'&&current!==null);
}
export function selfReceipt(x:unknown,input:SelfCompletionInput):x is SelfCompletionReceipt {
 if(!v.record(x)||x.contract!=='aurora.self-completion-mutation/1'||x.workspaceId!==input.workspaceId||x.operationId!==input.operationId
 ||!taskRoot(x.item)||x.item.workspaceId!==input.workspaceId||x.item.id!==input.taskId||x.item.revision!==input.expectedRevision+1
 ||!selfRecord(x.record,input.workspaceId,input.taskId))return false;
 const r=x.record;
 if(r.taskRevision!==x.item.revision||r.caseId!==x.item.caseId||r.projectId!==x.item.projectId||r.operationId!==input.operationId||r.action!==input.action)return false;
 return input.action==='complete'?x.item.status==='done'&&r.note===input.note.trim():r.correctsId===input.completionId&&r.reason===input.reason.trim()&&x.item.status===r.originalStatus;
}
export function createSelfCompletionClient(fetcher:typeof fetch=globalThis.fetch){const api=createManagementClient(fetcher);return {
 view:(w:string,id:string,signal?:AbortSignal)=>api.request(`/api/tasks/${id}/self-completions`,(x):x is SelfCompletionView=>selfView(x,w,id),undefined,signal),
 caseFacts:(w:string,id:string,signal?:AbortSignal)=>api.request(`/api/cases/${id}/self-completions`,(x):x is CaseSelfCompletions=>v.record(x)&&x.contract==='aurora.case-self-completions/1'&&x.workspaceId===w&&x.caseId===id&&Array.isArray(x.items)&&x.items.every(i=>v.record(i)&&taskRoot(i.task)&&i.task.workspaceId===w&&i.task.caseId===id&&selfRecord(i.record,w,i.task.id)&&i.record.action==='complete'&&(i.correction===null||selfRecord(i.correction,w,i.task.id)&&i.correction.action==='correct'&&i.correction.correctsId===i.record.id&&i.correction.taskRevision>i.record.taskRevision))&&new Set(x.items.map(i=>i.record.id)).size===x.items.length,undefined,signal),
 write:(input:SelfCompletionInput)=>api.request(`/api/tasks/${input.taskId}/self-completions`,(x):x is SelfCompletionReceipt=>selfReceipt(x,input),Object.fromEntries(Object.entries(input).filter(([k])=>k!=='taskId'))),
 async resolve(input:SelfCompletionInput){
  const r=await api.request(`/api/operations/${input.operationId}`,(x):x is {item:SelfCompletionReceipt|null}=>v.record(x)&&x.contract==='aurora.operation/1'&&x.workspaceId===input.workspaceId&&x.operationId===input.operationId&&(x.state==='not_found'&&x.item===null||x.state==='committed'&&selfReceipt(x.item,input)));
  if(r.item)return r.item;
  try{return await this.write(input);}catch(e){if(e instanceof ManagementClientError&&['INVALID_INPUT','NOT_FOUND','FORBIDDEN','PARENT_CLOSED','REVISION_CONFLICT','INVALID_STATE','OPERATION_CONFLICT'].includes(e.code))throw Object.assign(e,{knownUnapplied:true});throw e;}
 },
 };}
