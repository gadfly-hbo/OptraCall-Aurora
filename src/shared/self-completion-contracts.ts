import type {TaskRoot,LocalActor} from './root-contracts.ts';
export interface SelfCompletionRecord {
 id:string;workspaceId:string;taskId:string;caseId:string|null;projectId:string|null;taskRevision:number;
 action:'complete'|'correct';originalStatus:'draft'|'ready';note:string|null;reason:string|null;correctsId:string|null;
 actor:LocalActor;recordedAt:string;operationId:string;
}
export interface SelfCompletionView {
 contract:'aurora.self-completion/1';item:TaskRoot;current:SelfCompletionRecord|null;history:SelfCompletionRecord[];
 canComplete:boolean;canCorrect:boolean;qualification:'known_local'|'external_trace'|'history_unknown'|'parent_unavailable'|'parent_closed';
}
export type SelfCompletionInput={workspaceId:string;operationId:string;taskId:string;expectedRevision:number}&(
 {action:'complete';note:string}|{action:'correct';completionId:string;reason:string});
export interface SelfCompletionReceipt {contract:'aurora.self-completion-mutation/1';workspaceId:string;operationId:string;item:TaskRoot;record:SelfCompletionRecord}
export interface CaseSelfCompletions {
 contract:'aurora.case-self-completions/1';workspaceId:string;caseId:string;
 items:{task:TaskRoot;record:SelfCompletionRecord;correction:SelfCompletionRecord|null}[];
}
export interface SelfCompletionCommands {
 view(w:string,id:string):SelfCompletionView;write(input:SelfCompletionInput):SelfCompletionReceipt;caseFacts(w:string,id:string):CaseSelfCompletions;
}
