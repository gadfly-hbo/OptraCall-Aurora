import type {HandoffState,ManualFactKind,CollaborationReceipt,HandoffSnapshot,PrepareHandoffInput} from './collaboration-contracts.ts';

// Manual follow-up can record the original assignment only. A new offer
// or an adoption still requires the normal dispatch and version checks.
export function historicalFeedback(state:HandoffState,kind:ManualFactKind){
 if(state.send!=='sent')return false;
 if(kind==='progress'||kind==='blocked'||kind==='unblocked')return true;
 if(!state.accepted)return kind==='accepted'||kind==='declined'||kind==='withdrawn';
 return kind==='stopped'||kind==='started'&&!state.started;
}
export type PacketInput=Omit<PrepareHandoffInput,'recipient'|'visibility'|'publicSummary'|'requirementsConfirmed'> & {
 format:'copy'|'markdown'|'zip';returnTo:string;
};
export type RegisterPacket=Pick<PacketInput,'workspaceId'|'id'|'operationId'|'expectedRevision'|'expectedCollaborationRevision'> & {
 packetId:string;recipient:string;occurredAt:string;files:string[];
 feedback?:{kind:'accepted'|'received'|'declined'|'adopted';evidence:string};
};
export interface PacketRecord {
 contract:'aurora.prepared-packet/1';operationId:string;taskId:string;input:PacketInput;snapshot:HandoffSnapshot;
 preparedAt:string;text:string;dueDate:string|null;
}
export interface PacketSummary {
 id:string;version:number;preparedAt:string;updateOf?:string;format:PacketInput['format'];files:{id:string;name:string}[];
}
export interface PacketOutput {operationId:string;text:string;zip?:string;warnings:string[]}
export type ImportPacket={workspaceId:string;kind:'zip'|'markdown';data:string;source:string;code:string;version:string;confirm?:string};
type ImportedFile={name:string;size:number;sha256:string};
export type ImportOrigin={source:string;code:string;version:number|null;digest:string;files:(ImportedFile&{id:string})[]};
export type ImportPreview=Omit<ImportOrigin,'files'>&{name:string;text:string;files:ImportedFile[];taskId:string|null;conflict:boolean};
export interface DispatchCommands {
 entrusted(workspace:string,task:string,a:import('./entrusted.ts').EntrustedInput):import('./entrusted.ts').Entrusted;
 feedbackFact(input:import('./collaboration-contracts.ts').ManualFactInput):Promise<CollaborationReceipt>;
 emailPacket(input:PacketInput,signal?:AbortSignal):Promise<{record:PacketRecord;warnings:string[];originals:Uint8Array[];verify():void}>;
 registerEmail(intent:EmailIntent,outcome:EmailOutcome):CollaborationReceipt;
 importPacket(input:ImportPacket,signal?:AbortSignal):Promise<ImportPreview>;
 source(workspace:string,task:string):ImportOrigin|null;
 list(workspace:string,task:string):PacketSummary[];
 document(input:PacketInput,signal?:AbortSignal):Promise<PacketOutput>;
 prepare(input:PacketInput,signal?:AbortSignal):Promise<PacketOutput>;
 register(input:RegisterPacket,signal?:AbortSignal):Promise<CollaborationReceipt>;
}
export const packetLimits={bytes:20*1024**2,document:1024**2,files:49,manifest:65536};

export interface EmailSelection{localEpoch?:string;packet:PacketInput;account:string;accountRevision:number;to:string}
export interface EmailConfirmation{workspaceId:string;id:string;operationId:string;token:string}
export interface EmailPreview{
 dueDate?:string;
 token:string;operationId:string;from:string;to:string;subject:string;text:string;document:string;
 files:{name:string;size:number}[];warnings:string[];
}
export type EmailStatus={
 state:'accepted'|'unknown'|'rejected'|'pending';operationId:string;from:string;to:string;at:string;
 account?:string;subject:string;registered:boolean;manual?:boolean;nonSubmissionEvidence?:string;retrySeconds?:number;reference?:string;
};
export type EmailIntent={
 relay?:{agent:string;recipient:string};
 contract:'aurora.dispatch-send/1';taskId:string;operationId:string;account:string;grant:string;
 from:string;to:string;subject:string;packet:PacketRecord;at:string;messageId:string;sha256:string;
 outcomeId:string;factId:string;proofId:string;tokenDigest:string;
};
export type EmailOutcome={
 contract:'aurora.dispatch-result/1';manual?:boolean;nonSubmissionEvidence?:string;operationId:string;at:string;state:'accepted'|'unknown'|'rejected';
 reference?:string;thread?:string;retrySeconds?:number;
};

export type ReplyDecision={
 workspaceId:string;operationId:string;roundId:string;key:string;action:'link'|'exclude';verified:boolean;expectedRevision:number;reason:string;
};
export type ReplyReview={revision:number;action:'link'|'exclude';roundId:string;at:string;reason:string};
export type ReplyHint={
 archived?:boolean;files?:string[];
 blocked?:boolean;
 comparison?:{sentAt:string;to:string;server:'missing'|'same'|'different'|'conflict';reference:'sent'|'ledger'|'other'|'none'};
 review?:ReplyReview;originalSubject?:string;recipient?:string;
 key:string;task:string;operation:string;subject:string;at:string;from:string;junk:boolean;matched:boolean;reason:string;
};
export type ReplyCheck={
 at:string;
 results:{email:string;scope:string;retryAt?:string;state:'checked'|'partial'|'failed'|'authorization'|'limited';items:ReplyHint[]}[];
};
export type SavedReply=Pick<ReplyHint,'key'|'operation'|'subject'|'from'|'at'>&{digest:string};
export type ReplyOriginal={
 briefVersion?:number;registered?:ReplyFeedback['action'];supplement?:true;attached?:true;identityConflict?:true;
 digest:string;
 from:string;to:string;at:string;subject:string;text:string;
 files:{name:string;size:number;part:number;sha256:string;contentId?:string}[];
};

export interface ReplyFeedback{
 response?:import('./delivery-contracts.ts').DeliveryResponseSource;
 external?:import('./delivery-contracts.ts').ExternalVerification;
 workspaceId:string;key:string;roundId:string;digest:string;
 action:'accepted'|'declined'|'started'|'progress'|'question'|'awaiting_reply'|'blocked'|'paused'|'stage'|'final';
 verified:boolean;body:boolean;
}

export interface GapTarget{round:string;from:string;to:string;subject:string;reply?:{key:string;digest:string;at:string;revision:number}}
export interface GapSend{
 workspaceId:string;id:string;operationId:string;gapId:string;deliveryId:string;version:number;
 note:string;message?:string;target:GapTarget;previous:string|null;
}
export type NoticeSend=Omit<GapSend,'gapId'|'deliveryId'|'version'>&{reviewId:string;message:string};
export type RequestSend=Omit<GapSend,'message'|'gapId'|'deliveryId'|'version'>&{requestId:string};
export interface GapStatus{
 operationId:string;state:'accepted'|'unknown'|'rejected';at:string;to:string;retrySeconds?:number;
}

export type ReplyComparison={
 kind:'none'|'exact'|'spacing'|'conflict'|'incomplete';
 issue?:'files'|'body'|'round';version?:number;difference?:number;stamp?:string;attached?:boolean;original?:string;
};
