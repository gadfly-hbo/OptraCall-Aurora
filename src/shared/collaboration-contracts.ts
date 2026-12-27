import type {MaterialReference,MaterialRange,MaterialSnapshot} from './material-contracts.ts';
import type {CasePlanningRecord} from './case-planning-contracts.ts';
import type {BriefReference,BriefVersion} from './brief-contracts.ts';
import type {CaseRecord} from './case-record-contracts.ts';
import type {ProjectRecord} from './project-record-contracts.ts';
import type {StoredContent} from './content-contracts.ts';
import type {LocalActor,TaskRoot} from './root-contracts.ts';

export type HandoffKind='initial'|'update'|'reassign';
export type SharingVisibility='restricted'|'public';
export interface HandoffReference {key:string;reference:BriefReference;record:CaseRecord|ProjectRecord|CasePlanningRecord|null}
export type HandoffBrief=Omit<BriefVersion,'materials'>&{materialManifest?:(Pick<MaterialReference,'key'|'reference'|'title'|'versionLabel'|'sourceFingerprint'|'bodySha256'|'sourceBodySha256'>&{range:Exclude<MaterialRange,{kind:'summary'}>|{kind:'summary'}})[]};
export interface HandoffSnapshot {
 task:Pick<TaskRoot,'id'|'code'|'name'|'caseId'|'projectId'>;
 brief:HandoffBrief;materials?:MaterialSnapshot[];references:HandoffReference[];contents:StoredContent[];
}
export interface Handoff {
 id:string;workspaceId:string;taskId:string;caseId:string|null;projectId:string|null;sequence:number;
 kind:HandoffKind;predecessorId:string|null;recipient:string;visibility:SharingVisibility;publicSummary:string;note:string;
 snapshot:HandoffSnapshot;actor:LocalActor;preparedAt:string;
}
export type ManualFactKind='copied'|'exported'|'sent'|'resend'|'received'|'accepted'|'started'|'adopted'
 |'declined'|'expired'|'stopped'|'withdrawn'|'progress'|'question'|'awaiting_reply'|'blocked'|'unblocked'|'paused'|'resumed'|'local_terminated';
export interface ManualFact {
 undelivered?:true;
 id:string;workspaceId:string;taskId:string;handoffId:string;kind:ManualFactKind;revision:number;
 actor:LocalActor;source:'manual'|'email'|'local-preparation'|'github'|'device';supersedes?:string;
 github?:{actor:number;login:string;sha:string;kind:string;continued:boolean;inheritedFrom?:string};evidence:string;occurredAt:string|null;recordedAt:string;
 materialsProvided:boolean;rightsDisposition:string;priorStateBasis:string;applied:boolean;
}
export interface HandoffState {
 handoffId:string;send:'unrecorded'|'sent';external:'prepared'|'sent'|'received'|'accepted'|'running'|'declined'|'expired'|'stopped'|'withdrawn'|'superseded';
 accepted:boolean;started:boolean;blocked:boolean;paused:boolean;lastOccurredAt:string|null;lastRecordedAt:string|null;
}
export type CollaborationRequestKind='stop'|'withdraw'|'clarification';
export interface CollaborationRequest {
 email?:import('./dispatch.ts').GapStatus;
 id:string;workspaceId:string;taskId:string;handoffId:string;sequence:number;kind:CollaborationRequestKind;
 message:string;waitingFor:'local'|'external';actor:LocalActor;createdAt:string;
 state:'prepared'|'sent'|'answered'|'cancelled';response:string|null;updatedAt:string;
 updates:{id:string;action:'sent'|'cancel'|'answer';response:string;occurredAt:string|null;recordedAt:string;actor:LocalActor;source:'manual'}[];
}
export interface HandoffSummary extends Omit<Handoff,'snapshot'> {briefVersion:number;state:HandoffState}
export interface CollaborationView {
 nativeMail?:boolean;
 contract:'aurora.collaboration/1';item:TaskRoot;actor:LocalActor;revision:number;priorHistoryUnknown:boolean;
 currentHandoffId:string|null;adoptedHandoffId:string|null;handoffs:HandoffSummary[];
 facts:ManualFact[];requests:CollaborationRequest[];
}
export interface HandoffView {contract:'aurora.handoff/1';item:TaskRoot;handoff:Handoff;state:HandoffState}
export interface PrepareHandoffInput {
 omitBackground?:boolean;
 workspaceId:string;operationId:string;id:string;expectedRevision:number;expectedCollaborationRevision:number;expectedBriefVersion:number;
 kind:HandoffKind;predecessorId:string|null;recipient:string;visibility:SharingVisibility;publicSummary:string;
 referenceKeys:string[];contentIds:string[];requirementsConfirmed:boolean;note:string;
}
export interface CollaborationPreflight {
 contract:'aurora.handoff-preflight/1';snapshot:HandoffSnapshot;warnings:string[];item:TaskRoot;revision:number;
}
export interface ManualFactInput {
 undelivered?:true;
 workspaceId:string;operationId:string;id:string;expectedRevision:number;expectedCollaborationRevision:number;
 handoffId:string;kind:ManualFactKind;evidence:string;occurredAt:string|null;materialsProvided:boolean;rightsDisposition:string;priorStateBasis:string;
}
export interface CollaborationRequestInput {
 workspaceId:string;operationId:string;id:string;expectedRevision:number;expectedCollaborationRevision:number;
 handoffId:string;kind:CollaborationRequestKind;message:string;waitingFor:'local'|'external';sent:boolean;
}
export interface CollaborationRequestUpdate {
 workspaceId:string;operationId:string;id:string;expectedRevision:number;expectedCollaborationRevision:number;
 requestId:string;action:'sent'|'cancel'|'answer';response:string;occurredAt:string|null;
}
export type CollaborationInput=PrepareHandoffInput|ManualFactInput|CollaborationRequestInput|CollaborationRequestUpdate;
export interface CollaborationReceipt {
 contract:'aurora.collaboration-mutation/1';operationId:string;taskId:string;item:TaskRoot;revision:number;
 action:'prepare'|'fact'|'request'|'request-update';handoff:Handoff|null;recordId:string;changed:boolean;
}
export interface CollaborationCommands {
 accepted(workspaceId:string,id:string):boolean|null;
 view(workspaceId:string,taskId:string):CollaborationView;
 handoff(workspaceId:string,taskId:string,handoffId:string):HandoffView;
 preview(input:PrepareHandoffInput,options?:{signal?:AbortSignal}):Promise<CollaborationPreflight>;
 prepare(input:PrepareHandoffInput,options?:{signal?:AbortSignal;beforeCommit?:(h:Handoff)=>void}):Promise<CollaborationReceipt>;
 fact(input:ManualFactInput,options?:{signal?:AbortSignal;beforeCommit?:()=>void}):Promise<CollaborationReceipt>;
 request(input:CollaborationRequestInput):CollaborationReceipt;
 updateRequest(input:CollaborationRequestUpdate):CollaborationReceipt;
 inspect(workspaceId:string,taskId:string,handoffId:string,options?:{signal?:AbortSignal}):Promise<{contentId:string;state:'ready'|'unavailable'}[]>;
 markdown(workspaceId:string,taskId:string,handoffId:string):string;
}
export function handoffReferenceKey(r:BriefReference):string {
 return r.kind==='input'?`input:${r.id}`:`${r.kind}:${r.caseId}:${r.kind==='agreement'?r.projectId+':':''}${r.recordId}:${r.version}`;
}
