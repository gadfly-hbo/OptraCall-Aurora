import type {GoalDetails,GoalManagementCommands} from './goal-management-contracts.ts';
import type {CaseRoot,LocalActor} from './root-contracts.ts';
export interface GoalDefinition {id:string;workspaceId:string;code:string;version:number;revision:number;name:string;purpose:string;criterion:string;scope:string;period:string;actor:LocalActor;recordedAt:string;details?:GoalDetails;reason?:string;operationId?:string}
export interface GoalWrite {workspaceId:string;operationId:string;action:'create'|'revise';goalId?:string;expectedRevision?:number;name:string;purpose:string;criterion:string;scope:string;period:string}
export interface GoalReceipt {contract:'aurora.goal-mutation/1';workspaceId:string;operationId:string;definition:GoalDefinition}
export interface GoalLinkInput {unboundOnly?:true;workspaceId:string;operationId:string;caseId:string;expectedRevision:number;goalId:string|null;version:number|null}
export interface GoalRelation {id:string;caseId:string;goalId:string|null;version:number|null;caseRevision:number;actor:LocalActor;recordedAt:string}
export interface GoalLinkReceipt {contract:'aurora.goal-link/1';workspaceId:string;operationId:string;item:CaseRoot;relation:GoalRelation}
export interface CaseGoalView {item:CaseRoot;current:GoalRelation|null;history:GoalRelation[];definition:GoalDefinition|null}
export interface GoalCommands extends GoalManagementCommands {list(w:string):GoalDefinition[];version(w:string,id:string,version:number,requireCurrent?:boolean):GoalDefinition;history(w:string,id:string):GoalDefinition[];write(input:GoalWrite):GoalReceipt;link(input:GoalLinkInput):GoalLinkReceipt;caseView(w:string,id:string):CaseGoalView}
