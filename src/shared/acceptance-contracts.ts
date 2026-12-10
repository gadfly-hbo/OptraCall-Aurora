import type {LocalActor,TaskRoot,CreateTaskInput} from './root-contracts.ts';
import type {DeliveryIdentity,DeliveryDetail,DeliveryBasis} from './delivery-contracts.ts';
export type AcceptanceDecision='accepted'|'supplement'|'rejected';
export interface ReviewSource extends DeliveryIdentity {taskId:string}
export interface ReviewOpinion {taskId:string;deliveryId:string|null;version:number|null;selfCompletionId:string|null}
export interface AcceptanceInput extends ReviewSource {
 workspaceId:string;operationId:string;expectedRevision:number;expectedCollaborationRevision:number;
 decision:AcceptanceDecision;note:string;completeTask:boolean;previousReviewId:string|null;
 correctionReason:string|null;stateEffect:'keep'|'reopen';supplementAndSend:boolean;opinions:ReviewOpinion[];
}
export interface AcceptanceRecord extends ReviewSource {
 id:string;workspaceId:string;taskRevision:number;decision:AcceptanceDecision;note:string;completeTask:boolean;
 correctsId:string|null;correctionReason:string|null;stateEffect:'keep'|'reopen';
 beforeStatus:TaskRoot['status'];afterStatus:TaskRoot['status'];actor:LocalActor;recordedAt:string;operationId:string;
 basis:DeliveryBasis;verifiedMaterials:{id:string;contentId:string|null;state:string}[];opinions:ReviewOpinion[];
}
export interface GapRecord extends ReviewSource {id:string;workspaceId:string;reviewId:string;note:string;basis:DeliveryBasis;actor:LocalActor;recordedAt:string}
export interface GapCommunication {id:string;gapId:string;taskRevision:number;kind:'copied'|'sent'|'reply';evidence:string;occurredAt:string|null;actor:LocalActor;recordedAt:string;operationId:string}
export interface GapResponse {gapId:string;taskId:string;deliveryId:string;version:number;operationId:string}
export interface ReviewTaskLink extends ReviewSource {reviewTaskId:string;operationId:string}
export interface AcceptanceView {
 contract:'aurora.acceptance/1';workspaceId:string;item:TaskRoot;delivery:DeliveryIdentity;
 current:AcceptanceRecord|null;history:AcceptanceRecord[];gaps:GapRecord[];communications:GapCommunication[];responses:GapResponse[];reviewTasks:ReviewTaskLink[];
}
export interface AcceptanceContext extends AcceptanceView {detail:DeliveryDetail;canAccept:boolean;basisState:'ready'|'forbidden'|'unavailable';canComplete:boolean;completionReason:string;canReopen:boolean}
export interface AcceptanceReceipt {contract:'aurora.acceptance-mutation/1';workspaceId:string;operationId:string;taskId:string;item:TaskRoot;record:AcceptanceRecord;gap:GapRecord|null;communication:GapCommunication|null}
export interface GapCommunicationInput {workspaceId:string;operationId:string;taskId:string;expectedRevision:number;gapId:string;kind:GapCommunication['kind'];evidence:string;occurredAt:string|null}
export interface GapCommunicationReceipt {contract:'aurora.gap-communication/1';workspaceId:string;operationId:string;taskId:string;item:TaskRoot;communication:GapCommunication}
export interface ProfessionalReviewDraft {contract:'aurora.professional-review-draft/1';workspaceId:string;source:ReviewSource;sourceRevision:number;name:string;body:string}
export interface AcceptanceCommands {
 view(workspaceId:string,taskId:string,deliveryId:string,version:number):AcceptanceView;
 context(workspaceId:string,taskId:string,deliveryId:string,version:number,options?:{signal?:AbortSignal}):Promise<AcceptanceContext>;
 write(input:AcceptanceInput,options?:{signal?:AbortSignal}):Promise<AcceptanceReceipt>;
 communicate(input:GapCommunicationInput):GapCommunicationReceipt;
 prepareReview(workspaceId:string,source:ReviewSource):ProfessionalReviewDraft;
 createdReview(task:TaskRoot,input:CreateTaskInput):void;
 validateResponse(taskId:string,gapId:string,basis:DeliveryBasis,replaces:DeliveryIdentity|null):void;
 receivedResponse(taskId:string,gapId:string,deliveryId:string,version:number,operationId:string):void;
}
