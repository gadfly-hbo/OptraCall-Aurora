import type {MaterialReference,MaterialSelection} from './material-contracts.ts';
import type {DeliveryVersion} from './delivery-contracts.ts';
import type {CaseRoot,LocalActor,ProjectRoot,TaskRoot} from './root-contracts.ts';
export type CasePlanningAction='create_node'|'edit_node'|'correct_node'|'complete_node'|'uncomplete_node'|'cancel_node'|'restore_node'|'save_agreement';
export interface CaseTaskBasis {kind:'task';workspaceId:string;taskId:string;revision:number;snapshot:TaskRoot}
export interface CaseDeliveryBasis {kind:'delivery';workspaceId:string;taskId:string;deliveryId:string;version:number;snapshot:DeliveryVersion}
export interface CasePlanningRecord {
 id:string;workspaceId:string;caseId:string;kind:'milestone'|'agreement';version:number;
 caseRound:number|null;name:string;dueDate:string|null;content:string;state:'pending'|'done'|'cancelled'|null;
 action:CasePlanningAction;actor:LocalActor;recordedAt:string;reason:string|null;refs:(CaseTaskBasis|CaseDeliveryBasis)[];
 materials?:MaterialReference[];
 sourceProjectId:string|null;origin:{projectId:string;recordId:string;version:number;round:number}|null;
}
export interface CasePlanningInput {
 workspaceId:string;caseId:string;operationId:string;expectedRevision:number;expectedRound:number;
 action:CasePlanningAction;recordId?:string;expectedVersion?:number;name?:string;dueDate?:string|null;
 materials?:MaterialSelection[];
 note?:string;content?:string;reason?:string;deliveryBasis?:{taskId:string;deliveryId:string;version:number}|null;taskBasis?:{taskId:string;revision:number}|null;
}
export interface CasePlanningReceipt {contract:'aurora.case-planning-mutation/1';workspaceId:string;caseId:string;operationId:string;item:CaseRoot;record:CasePlanningRecord}
export interface CasePlanningView {contract:'aurora.case-planning/1';item:CaseRoot;milestones:CasePlanningRecord[];agreement:CasePlanningRecord|null;agreementSources:CasePlanningRecord[];legacyProjects:ProjectRoot[];outcomes:{state:'not_implemented'}|{state:'available';path:string}}
export interface CasePlanningHistory {contract:'aurora.case-planning-history/1';item:CaseRoot;versions:CasePlanningRecord[]}
export interface CasePlanningCommands {view(workspaceId:string,caseId:string):CasePlanningView;history(workspaceId:string,caseId:string,recordId:string):CasePlanningHistory;write(input:CasePlanningInput):CasePlanningReceipt;writeWithMaterials(input:CasePlanningInput,options?:{signal?:AbortSignal}):Promise<CasePlanningReceipt>}
