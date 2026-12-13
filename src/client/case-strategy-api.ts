import type {CaseStrategy,CaseStrategyView,StrategyReceipt,TaskStrategyView,TaskStrategyReceipt,CaseReferenceReceipt,GoalGSAView,GoalGSAQuery} from '../shared/case-strategy-contracts.ts';
import {createManagementClient,managementValidation as v,ManagementClientError} from './management-api.ts';
import {taskRoot} from './task-validation.ts';
export type StrategyPayload={workspaceId:string;operationId:string}&Record<string,unknown>;
export type StrategyMutation=StrategyReceipt|TaskStrategyReceipt|CaseReferenceReceipt;
export function caseStrategy(x:unknown,w:string,c:string):x is CaseStrategy{return v.record(x)&&v.id(x.id)&&x.workspaceId===w&&x.caseId===c&&v.str(x.code)&&/^S[1-9][0-9]*$/u.test(x.code)&&v.integer(x.caseRevision)&&x.caseRevision>0&&v.integer(x.revision)&&x.revision>0&&x.version===x.revision&&v.str(x.name)&&!!x.name.trim()&&v.str(x.body)&&['active','inactive'].includes(String(x.state))&&['create','edit','correct','deactivate','restore'].includes(String(x.action))&&(x.reason===null||v.str(x.reason))&&v.instant(x.recordedAt)&&v.record(x.actor)&&x.actor.kind==='local'&&v.owner(x.actor);}
function reference(x:unknown,c:string){return v.record(x)&&v.id(x.id)&&x.caseId===c&&v.id(x.taskId)&&v.integer(x.caseRevision)&&x.caseRevision>0&&['add','remove'].includes(String(x.action))&&(x.reason===null||v.str(x.reason))&&v.instant(x.recordedAt)&&v.record(x.actor)&&x.actor.kind==='local'&&v.owner(x.actor);}
export function gsaView(x:unknown,w:string,c:string):x is CaseStrategyView{
 if(!v.record(x)||x.contract!=='aurora.case-gsa/1'||!v.root(x.item)||x.item.kind!=='case'||x.item.workspaceId!==w||x.item.id!==c||!Array.isArray(x.strategies)||!Array.isArray(x.tasks)||!Array.isArray(x.references)||!Array.isArray(x.referenceHistory))return false;
 const strategies=x.strategies,caseRoot=x.item;
 return strategies.every(s=>caseStrategy(s,w,c)&&s.caseRevision<=caseRoot.revision)&&new Set(x.strategies.map(s=>s.id)).size===x.strategies.length&&x.tasks.every(t=>v.record(t)&&(t.canSelfComplete===undefined||typeof t.canSelfComplete==='boolean')&&taskRoot(t.item)&&t.item.workspaceId===w&&t.item.caseId===c&&(t.strategyId===null||v.id(t.strategyId)&&strategies.some((s:CaseStrategy)=>s.id===t.strategyId)))&&new Set(x.tasks.map(t=>t.item.id)).size===x.tasks.length&&x.references.every(r=>v.record(r)&&reference(r.reference,c)&&v.record(r.reference)&&r.reference.action==='add'&&Number(r.reference.caseRevision)<=caseRoot.revision&&v.record(r.task)&&(r.task.state==='ready'&&taskRoot(r.task.item)&&r.task.item.workspaceId===w&&v.record(r.reference)&&r.task.item.id===r.reference.taskId&&r.task.item.caseId!==c||['missing','forbidden','unavailable'].includes(String(r.task.state))&&r.task.item===null))&&new Set(x.references.map(r=>r.reference.taskId)).size===x.references.length&&x.referenceHistory.every(r=>reference(r,c)&&Number(r.caseRevision)<=caseRoot.revision);
}
function taskView(x:unknown,w:string,id:string):x is TaskStrategyView {
 if(!v.record(x)||x.contract!=='aurora.task-strategy/1'||!taskRoot(x.item)||x.item.workspaceId!==w||x.item.id!==id||!Array.isArray(x.history))return false;
 const task=x.item,history=x.history;
 if(!history.every(h=>v.record(h)&&h.caseId===task.caseId&&v.id(h.caseId)&&(h.strategyId===null&&h.strategyRevision===null||v.id(h.strategyId)&&v.integer(h.strategyRevision)&&h.strategyRevision>0)&&v.integer(h.taskRevision)&&h.taskRevision>0&&h.taskRevision<=task.revision&&v.instant(h.recordedAt)&&v.record(h.actor)&&h.actor.kind==='local'&&v.owner(h.actor)))return false;
 if(history.some((h,i)=>i>0&&h.taskRevision>=history[i-1].taskRevision))return false;
 const head=history[0];
 if(!head||head.strategyId===null)return x.strategy===null;
 return task.caseId!==null&&caseStrategy(x.strategy,w,task.caseId)&&x.strategy.id===head.strategyId&&x.strategy.revision>=head.strategyRevision;
}
export function strategyReceipt(x:unknown,path:string,input:StrategyPayload):x is StrategyMutation {
 if(!v.record(x)||x.workspaceId!==input.workspaceId||x.operationId!==input.operationId)return false;
 const c=/^\/api\/cases\/([0-9a-f-]{36})\/(strategies|task-references)$/u.exec(path),t=/^\/api\/tasks\/([0-9a-f-]{36})\/strategy$/u.exec(path);
 if(c){
  if(!v.root(x.item)||x.item.kind!=='case'||x.item.workspaceId!==input.workspaceId||x.item.id!==c[1]||!v.integer(input.expectedCaseRevision)||![input.expectedCaseRevision,input.expectedCaseRevision+1].includes(x.item.revision))return false;
  if(c[2]==='task-references')return x.contract==='aurora.case-task-reference/1'&&reference(x.reference,c[1]!)&&v.record(x.reference)&&x.reference.taskId===input.taskId&&x.reference.action===input.action&&Number(x.reference.caseRevision)<=x.item.revision;
  if(x.contract!=='aurora.case-strategy-mutation/1'||!caseStrategy(x.strategy,input.workspaceId,c[1]!)||x.strategy.caseRevision>x.item.revision||input.action==='create'&&x.strategy.version!==1)return false;
  if(input.action!=='create'&&(x.strategy.id!==input.strategyId||!v.integer(input.expectedStrategyRevision)||x.strategy.revision<input.expectedStrategyRevision||x.strategy.revision>input.expectedStrategyRevision+1))return false;
  if(['create','edit','correct'].includes(String(input.action))&&(x.strategy.name!==String(input.name).trim()||x.strategy.body!==(input.body??'')))return false;
  return input.action==='deactivate'?x.strategy.state==='inactive':input.action==='restore'||input.action==='create'?x.strategy.state==='active':true;
 }
 if(!t||x.contract!=='aurora.task-strategy-mutation/1'||!taskRoot(x.item)||x.item.workspaceId!==input.workspaceId||x.item.id!==t[1]||x.item.caseId===null||!v.integer(input.expectedRevision)||![input.expectedRevision,input.expectedRevision+1].includes(x.item.revision))return false;
 if(x.relation===null)return input.strategyId===null;
 const r=x.relation;
 return v.record(r)&&v.id(r.caseId)&&r.caseId===x.item.caseId&&v.integer(r.taskRevision)&&r.taskRevision>0&&r.taskRevision<=x.item.revision&&r.strategyId===input.strategyId&&(r.strategyId===null?r.strategyRevision===null:v.id(r.strategyId)&&v.integer(r.strategyRevision)&&r.strategyRevision>0&&v.integer(input.expectedStrategyRevision)&&r.strategyRevision<=input.expectedStrategyRevision)&&v.instant(r.recordedAt)&&v.record(r.actor)&&r.actor.kind==='local'&&v.owner(r.actor);
}
function goalView(x:unknown,w:string,id:string,n:number,query?:GoalGSAQuery):x is GoalGSAView {
 if(!v.record(x)||x.contract!=='aurora.goal-gsa/1'||x.workspaceId!==w||x.goalId!==id||x.version!==n||!Array.isArray(x.cases)||!v.record(x.counts))return false;
 if(query?(!v.record(x.query)||x.query.versions!==query.versions||x.query.status!==query.status):x.query!==undefined)return false;
 if(!x.cases.every(c=>v.record(c)&&v.root(c.item)&&gsaView(c,w,c.item.id)&&v.record(c.goal)&&v.id(c.goal.id)&&c.goal.caseId===c.item.id&&c.goal.goalId===id&&v.integer(c.goal.version)&&c.goal.version>0&&(query?.versions==='all'||c.goal.version===n)&&(!query||query.status==='all'||(query.status==='closed')===(c.item.status==='closed'))&&v.integer(c.goal.caseRevision)&&c.goal.caseRevision>0&&c.goal.caseRevision<=c.item.revision&&v.instant(c.goal.recordedAt)&&v.record(c.goal.actor)&&c.goal.actor.kind==='local'&&v.owner(c.goal.actor)))return false;
 if(!Array.isArray(x.supplemental))return false;
 const seen=new Set<string>();
 for(const s of x.supplemental){
  if(!v.record(s)||!v.root(s.item)||s.item.kind!=='case'||s.item.workspaceId!==w||seen.has(s.item.id)
   ||(query&&query.status!=='all'&&(query.status==='closed')!==(s.item.status==='closed'))
   ||!v.integer(s.materialVersion)||s.materialVersion<1||!Array.isArray(s.versions)||!s.versions.length
   ||!s.versions.every(ver=>v.integer(ver)&&ver>0&&(query?.versions==='all'||ver===n))||new Set(s.versions).size!==s.versions.length)return false;
  seen.add(s.item.id);
 }
 const cases=x.cases as (CaseStrategyView&{goal:unknown})[],primary=cases.flatMap(c=>c.tasks),direct=new Set(primary.map(t=>t.item.id)),refs=cases.flatMap(c=>c.references),extra=new Set(refs.filter(r=>r.task.state==='ready'&&!direct.has(r.reference.taskId)).map(r=>r.reference.taskId));
 return new Set(cases.map(c=>c.item.id)).size===cases.length&&direct.size===primary.length&&x.counts.direct===direct.size&&x.counts.done===primary.filter(t=>t.item.status==='done').length&&(refs.some(r=>r.task.state!=='ready')?x.counts.references===null:x.counts.references===extra.size);
}
export function createCaseStrategyClient(fetcher:typeof fetch=globalThis.fetch){const api=createManagementClient(fetcher);return {
 goal:(w:string,id:string,n:number,signal?:AbortSignal,query?:GoalGSAQuery)=>api.request(`/api/goals/${id}/gsa/${n}${query?'?'+new URLSearchParams({...query}):''}`,(x):x is GoalGSAView=>goalView(x,w,id,n,query),undefined,signal),
 view:(w:string,c:string,signal?:AbortSignal)=>api.request(`/api/cases/${c}/gsa`,(x):x is CaseStrategyView=>gsaView(x,w,c),undefined,signal),
 history:(w:string,c:string,id:string,signal?:AbortSignal)=>api.request(`/api/cases/${c}/strategies/${id}`,(x):x is CaseStrategy[]=>Array.isArray(x)&&x.length>0&&x.every(s=>caseStrategy(s,w,c)&&s.id===id)&&new Set(x.map(s=>s.version)).size===x.length,undefined,signal),
 task:(w:string,id:string,signal?:AbortSignal)=>api.request(`/api/tasks/${id}/strategy`,(x):x is TaskStrategyView=>taskView(x,w,id),undefined,signal),
 write:(path:string,input:StrategyPayload)=>api.request(path,(x):x is StrategyMutation=>strategyReceipt(x,path,input),input),
 async resolve(path:string,input:StrategyPayload){const r=await api.request(`/api/operations/${input.operationId}`,(x):x is {item:StrategyMutation|null}=>v.record(x)&&x.contract==='aurora.operation/1'&&(x.state==='not_found'&&x.item===null||x.state==='committed'&&strategyReceipt(x.item,path,input)));if(r.item)return r.item;try{return await api.request(path,(x):x is StrategyMutation=>strategyReceipt(x,path,input),input);}catch(e){if(e instanceof ManagementClientError&&['INVALID_INPUT','NOT_FOUND','FORBIDDEN','PARENT_CLOSED','REVISION_CONFLICT','INVALID_STATE','OPERATION_CONFLICT'].includes(e.code))e.knownUnapplied=true;throw e;}}
 };}
