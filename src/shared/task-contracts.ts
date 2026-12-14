import type {CasePlanningRecord} from './case-planning-contracts.ts';
import type { WorkspaceInfo } from './contracts.ts';
import type { CaseRecord } from './case-record-contracts.ts';
import type { ProjectRecord } from './project-record-contracts.ts';
import type { CaseRoot,ProjectRoot,TaskRoot,RootOwner,Priority,RootEvent,LocalActor } from './root-contracts.ts';

export type TaskReference = { workspaceId:string;caseId:string;recordId:string;version:number } & (
 {kind:'decision'} | {kind:'case_agreement'} | {kind:'agreement';projectId:string});
export type TaskParent<T> = {state:'ready';item:T} | {state:'none'|'missing'|'unavailable';item:null};
export type TaskSourceRecord=CaseRecord|ProjectRecord|CasePlanningRecord;
export interface TaskSourceView {ref:TaskReference;state:'ready'|'missing'|'unavailable';record:TaskSourceRecord|null;latestVersion:number|null;currentState:string|null}
export interface TaskDetail {
 canAssociate?:boolean;
 professionalReviewOf?:{taskId:string;deliveryId:string;version:number};
 contract:'aurora.task-detail/1';item:TaskRoot;
 parent:TaskParent<CaseRoot>;project:TaskParent<ProjectRoot>|null;
 references:TaskSourceView[];followupOf:string|null;
 executor?:string|null;
 externalHistory:'never'|'unknown'|'recorded';externalConnection:'not_connected'|'market_snapshot';
}
export interface TaskDirectory {
 contract:'aurora.tasks/1';workspace:WorkspaceInfo;actor:LocalActor;tasks:TaskDetail[];
}
export interface TaskUpdateInput {workspaceId:string;operationId:string;id:string;expectedRevision:number;name?:string;owner?:RootOwner|null;summary?:string;purpose?:string;dueDate?:string|null;priority?:Priority;reason?:string}
export interface TaskLifecycleInput {workspaceId:string;operationId:string;id:string;expectedRevision:number;reason:string}
export interface TaskOrganizeInput {workspaceId:string;operationId:string;id:string;expectedRevision:number;projectId:string|null}
export interface TaskHistoryPage {contract:'aurora.task-history/1';item:TaskRoot;events:RootEvent[];next:string|null}
export interface TaskCaseInput {strategyId?:string|null;expectedStrategyRevision?:number|null;workspaceId:string;operationId:string;id:string;expectedRevision:number;caseId:string;expectedCaseRevision:number}
export interface TaskManagementCommands {
 associate(input:TaskCaseInput):TaskRoot;
 detail(workspaceId:string,id:string):TaskDetail;
 update(input:TaskUpdateInput):TaskRoot;
 organize(input:TaskOrganizeInput):TaskRoot;
 terminate(input:TaskLifecycleInput):TaskRoot;
 restore(input:TaskLifecycleInput):TaskRoot;
 history(workspaceId:string,id:string,cursor?:string):TaskHistoryPage;
}
