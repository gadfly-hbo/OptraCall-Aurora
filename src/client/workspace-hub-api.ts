import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';
import {WORKSPACE_SEARCH_TYPES} from '../shared/workspace-hub-contracts.ts';import type {WorkspacePreferences,WorkspaceRenameInput,WorkspaceRenameReceipt,WorkspaceSearchResult,WorkspaceSearchQuery} from '../shared/workspace-hub-contracts.ts';
import {parseMaterialReference} from '../shared/material-input.ts';import {canonicalJson} from '../shared/canonical-json.ts';import {validProductLocation} from './device-preferences.ts';
import {workspaceHub} from './workspace-hub-validation.ts';import type {WorkspaceHub} from '../shared/workspace-hub-contracts.ts';
function preferences(x:unknown,w:string):x is Pick<WorkspacePreferences,'workspace'|'revision'>&Record<string,unknown> {return v.record(x)&&v.record(x.workspace)&&x.workspace.id===w&&v.str(x.workspace.name)&&!!x.workspace.name.trim()&&x.workspace.name.length<=200&&v.instant(x.workspace.createdAt)&&v.integer(x.revision)&&x.revision>=1;}
function receipt(x:unknown,i:WorkspaceRenameInput):x is WorkspaceRenameReceipt {return preferences(x,i.workspaceId)&&v.record(x)&&x.contract==='aurora.workspace-rename/1'&&x.operationId===i.operationId&&x.expectedRevision===i.expectedRevision&&typeof x.changed==='boolean'&&x.revision===i.expectedRevision+(x.changed?1:0)&&x.workspace.name===i.name.trim();}
function searchResult(x:unknown,w:string,q:WorkspaceSearchQuery):x is WorkspaceSearchResult {
 if(!v.record(x)||x.contract!=='aurora.workspace-search/1'||x.workspaceId!==w||x.scope!=='local'||!v.record(x.query)||canonicalJson(x.query)!==canonicalJson(q)||!v.record(x.remote)||x.remote.state!=='not_connected'||!v.integer(x.matchedObjects)||!v.integer(x.matchedVariants)||x.matchedVariants<x.matchedObjects||!Array.isArray(x.items)||x.items.length!==Math.min(q.limit,Math.max(0,x.matchedObjects-q.offset))||x.nextOffset!==(q.offset+x.items.length<x.matchedObjects?q.offset+x.items.length:null))return false;
 const counts=x.counts;
 if(!v.record(counts)||!WORKSPACE_SEARCH_TYPES.every(k=>v.integer(counts[k])&&counts[k]>=0)||
    counts[q.type]!==x.matchedObjects||counts.all!==WORKSPACE_SEARCH_TYPES.slice(1).reduce((total,k)=>total+Number(counts[k]),0))return false;
 const items=x.items;
 return new Set(items.map(i=>v.record(i)?i.kind+':'+i.id:'')).size===items.length&&items.every(i=>v.record(i)&&WORKSPACE_SEARCH_TYPES.includes(i.kind as never)&&i.kind!=='all'&&(q.type==='all'||i.kind===q.type)&&v.id(i.id)&&v.str(i.title)&&v.str(i.code)&&v.integer(i.matchedVariants)&&i.matchedVariants>=1&&Array.isArray(i.variants)&&i.variants.length===Math.min(20,i.matchedVariants)&&i.variants.every(r=>{
  if(!v.record(r)||!v.str(r.title)||!v.str(r.code)||!v.str(r.summary)||(r.version!==null&&(!v.integer(r.version)||r.version<1))||typeof r.current!=='boolean'||!v.str(r.path)||!validProductLocation(r.path)||!v.instant(r.recordedAt))return false;
  if(r.reference===null){if(!['case','task'].includes(String(i.kind))||r.version!==null||r.path.split('?')[0]!==`/${i.kind==='case'?'cases':'tasks'}/${i.id}`)return false;}else try{const ref=parseMaterialReference(r.reference);if(ref.workspaceId!==w||!('version'in ref)||ref.version!==r.version||!(i.kind==='knowledge'&&ref.kind==='knowledge'&&ref.id===i.id||i.kind==='goal'&&ref.kind==='goal_definition'&&ref.goalId===i.id||i.kind==='case_strategy'&&ref.kind==='case_strategy'&&ref.strategyId===i.id||i.kind==='task'&&ref.kind==='task_brief'&&ref.taskId===i.id))return false;}catch{return false;}
  return r.snippet===null||q.body&&v.record(r.snippet)&&r.snippet.unit==='unicode-code-points'&&r.snippet.scope==='search-preview'&&v.str(r.snippet.text)&&[...r.snippet.text].length<=240;
 }));
}
export function createWorkspaceHubClient(fetchRequest:typeof fetch=globalThis.fetch){const request=createManagementClient(fetchRequest).request;
 async function lookup(i:WorkspaceRenameInput,signal?:AbortSignal){const found=await request('/api/operations/'+i.operationId,(x):x is {state:'committed'|'not_found';item:WorkspaceRenameReceipt|null}=>v.record(x)&&x.contract==='aurora.operation/1'&&x.workspaceId===i.workspaceId&&x.operationId===i.operationId&&(x.state==='committed'&&receipt(x.item,i)||x.state==='not_found'&&x.item===null),undefined,signal);return found.item;}
 return {
  hub:(w:string,actorId:string,signal?:AbortSignal)=>request('/api/workspace/hub',(x):x is WorkspaceHub=>workspaceHub(x,w,actorId),undefined,signal),
  read:(w:string,signal?:AbortSignal)=>request('/api/workspace/preferences',(x):x is WorkspacePreferences=>preferences(x,w)&&v.record(x)&&x.contract==='aurora.workspace-preferences/1',undefined,signal),
  rename:(i:WorkspaceRenameInput,signal?:AbortSignal)=>request('/api/workspace/rename',(x):x is WorkspaceRenameReceipt=>receipt(x,i),i,signal),
  lookup,
  async resolve(i:WorkspaceRenameInput,signal?:AbortSignal){const found=await lookup(i,signal);if(found)return found;try{return await request('/api/workspace/rename',(x):x is WorkspaceRenameReceipt=>receipt(x,i),i,signal);}catch(e){if(e instanceof ManagementClientError&&['INVALID_INPUT','FORBIDDEN','REVISION_CONFLICT','OPERATION_CONFLICT'].includes(e.code))e.knownUnapplied=true;throw e;}},
  search(w:string,q:WorkspaceSearchQuery,signal?:AbortSignal){const query=new URLSearchParams({q:q.q,type:q.type,body:q.body?'1':'0',history:q.history?'1':'0',offset:String(q.offset),limit:String(q.limit)});return request('/api/workspace/search?'+query,(x):x is WorkspaceSearchResult=>searchResult(x,w,q),undefined,signal);},
 };
}
