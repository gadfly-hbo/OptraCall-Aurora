import type {LocalActor,TaskRoot} from './root-contracts.ts';
import type {BriefVersion} from './brief-contracts.ts';
import type {HandoffReference} from './collaboration-contracts.ts';
import type {StoredContent} from './content-contracts.ts';

export type DeliveryKind='stage'|'final';
export type DeliveryBasisChoice={kind:'handoff';handoffId:string}|{kind:'local-assessment';briefVersion:number};
export interface DeliverySource {author:string|null;occurredAt:string|null}
export type DeliveryMaterialInput=
 |{kind:'body';contentId:string;required:boolean}
 |{kind:'file';contentId:string;required:boolean}
 |{kind:'link';name:string;url:string;required:false}
 |{kind:'missing';name:string;required:boolean;expected:{sha256:string;sizeBytes:number}|null};
export interface DeliveryIdentity {deliveryId:string;version:number}
export interface ExternalVerification {
 url:string;revision:string;description:string;evidence:string;accessible:true;permitted:true;
}
export interface DeliveryReceiveInput {
 external?:ExternalVerification;
 workspaceId:string;operationId:string;taskId:string;expectedRevision:number;expectedCollaborationRevision:number;
 title:string;kind:DeliveryKind;summary:string;done:string;notDone:string;evidence:string;limits:string;
 source:DeliverySource;basis:DeliveryBasisChoice;materials:DeliveryMaterialInput[];
 replaces:DeliveryIdentity|null;respondsTo?:string;
}
export interface DeliveryBasis {
 external?:ExternalVerification&{verifiedBy:LocalActor;verifiedAt:string};
 kind:'handoff'|'local-assessment';handoffId:string|null;adoptionFactId:string|null;
 brief:BriefVersion;references:HandoffReference[];contents:StoredContent[];
}
export interface DeliveryMaterial {
 id:string;kind:'body'|'file'|'link'|'missing';name:string;required:boolean;url:string|null;
 originalContentId:string|null;expected:{sha256:string;sizeBytes:number}|null;
}
export interface DeliveryVersion {
 id:string;workspaceId:string;taskId:string;caseId:string|null;projectId:string|null;version:number;
 taskRevision:number;kind:DeliveryKind;title:string;summary:string;done:string;notDone:string;evidence:string;limits:string;
 source:DeliverySource;basis:DeliveryBasis;replaces:DeliveryIdentity|null;
 actor:LocalActor;recordedAt:string;operationId:string;materials:DeliveryMaterial[];
}
export interface DeliveryMaterialState {
 material:DeliveryMaterial;content:StoredContent|null;state:'ready'|'missing'|'forbidden'|'unavailable'|'link';
}
export interface DeliveryMaterialReceipt {id:string;contentId:string;actor:LocalActor;recordedAt:string;operationId:string}
/** Qualification for one explicit material; it never reads its siblings. */
export interface DeliverySelectedMaterial {delivery:DeliveryVersion;material:DeliveryMaterial;content:StoredContent;receipt:DeliveryMaterialReceipt|null}
export interface DeliveryResponseSource {gapId:string;deliveryId:string;version:number}
export interface DeliveryDetail {
 response?:DeliveryResponseSource|null|undefined;
 contract:'aurora.delivery/1';workspaceId:string;item:TaskRoot;delivery:DeliveryVersion;
 materials:DeliveryMaterialState[];integrity:'complete'|'partial'|'unavailable';
 /** External evidence does not mean the remote material is archived here. */
 acceptanceBasis?:'external'|'mixed';
 completeOriginal:boolean;
 supersededBy:DeliveryIdentity|null;
 body:{materialId:string;contentId:string;text:string;noticeOnly?:true}|null;
 linkedSubmission?:true;
 relation:'current'|'historical'|'local-assessment';
}
export interface DeliveryReviewSummary {id:string;decision:'accepted'|'supplement'|'rejected';corrected:boolean;completeTask:boolean;stateEffect:'keep'|'reopen';actor:LocalActor;recordedAt:string;gapCount:number}
export interface DeliverySummary {
 review?:DeliveryReviewSummary|null|undefined;response?:DeliveryResponseSource|null|undefined;
 id:string;workspaceId:string;taskId:string;version:number;kind:DeliveryKind;title:string;summary:string;
 basisKind:DeliveryBasis['kind'];handoffId:string|null;briefVersion:number;source:DeliverySource;
 actor:LocalActor;recordedAt:string;materialCount:number;replaces:DeliveryIdentity|null;supersededBy:DeliveryIdentity|null;
}
export interface DeliveryDirectory {contract:'aurora.deliveries/1';workspaceId:string;item:TaskRoot;deliveries:DeliverySummary[]}
export interface DeliveryReceipt {
 contract:'aurora.delivery-mutation/1';workspaceId:string;operationId:string;taskId:string;item:TaskRoot;
 response?:{gapId:string}|null;action:'receive'|'repair';delivery:DeliveryVersion;changed:boolean;repair:{materialId:string;contentId:string;reason:string}|null;
}
export interface DeliveryRepairInput {
 workspaceId:string;operationId:string;taskId:string;expectedRevision:number;deliveryId:string;version:number;
 materialId:string;contentId:string;reason:string;
}
export interface CaseDeliveries {contract:'aurora.case-deliveries/1';workspaceId:string;caseId:string;unavailableReferences:{taskId:string;state:'missing'|'forbidden'|'unavailable'}[];items:{task:TaskRoot;relation:'primary'|'reference';state:'ready'|'unavailable';deliveries:DeliverySummary[]|null}[]}
export interface DeliveryCommands {
 selectedMaterial(workspaceId:string,taskId:string,deliveryId:string,version:number,materialId:string):DeliverySelectedMaterial;
 readSelectedMaterial(workspaceId:string,taskId:string,deliveryId:string,version:number,materialId:string,signal?:AbortSignal):Promise<{selection:DeliverySelectedMaterial;bytes:Uint8Array}>;
 metadata(workspaceId:string,taskId:string,deliveryId:string,version:number):DeliveryVersion;
 caseFacts(workspaceId:string,caseId:string):CaseDeliveries;
 list(workspaceId:string,taskId:string):DeliveryDirectory;
 detail(workspaceId:string,taskId:string,deliveryId:string,version:number,options?:{signal?:AbortSignal}):Promise<DeliveryDetail>;
 receive(input:DeliveryReceiveInput,options?:{signal?:AbortSignal;beforeCommit?:()=>void;channelReceipt?:boolean}):Promise<DeliveryReceipt>;
 repair(input:DeliveryRepairInput,options?:{signal?:AbortSignal}):Promise<DeliveryReceipt>;
}
