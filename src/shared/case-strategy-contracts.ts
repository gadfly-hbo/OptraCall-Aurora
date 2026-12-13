import type {GoalRelation} from './goal-contracts.ts';
import type {CaseRoot,TaskRoot,LocalActor,CreateTaskInput} from './root-contracts.ts';

export interface CaseStrategy {id:string;workspaceId:string;caseId:string;code:string;caseRevision:number;revision:number;version:number;name:string;body:string;state:'active'|'inactive';action:'create'|'edit'|'correct'|'deactivate'|'restore';reason:string|null;actor:LocalActor;recordedAt:string}
export interface StrategyWrite {workspaceId:string;operationId:string;caseId:string;expectedCaseRevision:number;action:CaseStrategy['action'];strategyId?:string;expectedStrategyRevision?:number;name?:string;body?:string;reason?:string}
export interface StrategyReceipt {contract:'aurora.case-strategy-mutation/1';workspaceId:string;operationId:string;item:CaseRoot;strategy:CaseStrategy}
export interface TaskStrategyRelation {strategyId:string|null;strategyRevision:number|null;taskRevision:number;caseId:string;actor:LocalActor;recordedAt:string}
export interface TaskStrategyView {contract:'aurora.task-strategy/1';item:TaskRoot;strategy:CaseStrategy|null;history:TaskStrategyRelation[]}
export interface TaskStrategyInput {workspaceId:string;operationId:string;taskId:string;expectedRevision:number;expectedCaseRevision:number;strategyId:string|null;expectedStrategyRevision:number|null}
export interface TaskStrategyReceipt {contract:'aurora.task-strategy-mutation/1';workspaceId:string;operationId:string;item:TaskRoot;relation:TaskStrategyRelation|null}
export interface CaseTaskReference {id:string;caseId:string;taskId:string;caseRevision:number;action:'add'|'remove';reason:string|null;actor:LocalActor;recordedAt:string}
export interface CaseReferenceInput {workspaceId:string;operationId:string;caseId:string;expectedCaseRevision:number;taskId:string;action:'add'|'remove';reason?:string}
export interface CaseReferenceReceipt {contract:'aurora.case-task-reference/1';workspaceId:string;operationId:string;item:CaseRoot;reference:CaseTaskReference}
export interface CaseStrategyView {contract:'aurora.case-gsa/1';item:CaseRoot;strategies:CaseStrategy[];tasks:{item:TaskRoot;strategyId:string|null;canSelfComplete?:boolean}[];references:{reference:CaseTaskReference;task:{state:'ready';item:TaskRoot}|{state:'missing'|'forbidden'|'unavailable';item:null}}[];referenceHistory:CaseTaskReference[]}
export interface GoalGSAQuery {versions:'exact'|'all';status:'open'|'closed'|'all'}
export interface GoalGSAView {contract:'aurora.goal-gsa/1';workspaceId:string;goalId:string;version:number;query?:GoalGSAQuery;cases:(CaseStrategyView&{goal:GoalRelation})[];supplemental:{item:CaseRoot;materialVersion:number;versions:number[]}[];counts:{direct:number;done:number;references:number|null}}
export interface CaseStrategyCommands {goal(w:string,id:string,version:number,query?:GoalGSAQuery):GoalGSAView;write(input:StrategyWrite):StrategyReceipt;view(w:string,caseId:string):CaseStrategyView;history(w:string,caseId:string,id:string):CaseStrategy[];forTask(w:string,id:string):TaskStrategyView;assign(input:TaskStrategyInput):TaskStrategyReceipt;reference(input:CaseReferenceInput):CaseReferenceReceipt}
export interface StrategySelection {strategyId?:string|null;expectedCaseRevision?:number;expectedStrategyRevision?:number|null}
export type StrategyTaskCreation=CreateTaskInput&StrategySelection;
