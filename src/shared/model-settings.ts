export interface ModelSelection {provider:string;model:string;route:string}
export interface ModelOperation {workspaceId:string;actorId:string;operationId:string;expectedRevision:number}
export type SaveModel=ModelOperation&ModelSelection;
export type SavedModel=Omit<SaveModel,'expectedRevision'>&{contract:'aurora.model-settings/1';revision:number;savedAt:string};
export type CheckState='balance'|'organization'|'summary'|'parameter'|'unknown'|'verified'|'credential'|'auth'|'model'|'quota'|'network'|'cancelled'|'failed';
export interface ModelAttempt {usage?:{input:number;output:number;cacheRead:number;cacheWrite:number};operationId:string;revision:number;state:CheckState;startedAt:string;finishedAt:string|null}
export interface CheckReceipt {contract:'aurora.model-check/1';operationId:string;revision:number;startedAt:string}
export interface ModelRoute {provider:string;label:string;route:string;baseUrl:string;available:boolean;models:{id:string;name:string}[]}
export interface ModelView {
 contract:'aurora.model-view/1';workspaceId:string;actorId:string;routes:ModelRoute[];
 saved:SavedModel|null;latest:ModelAttempt|null;active:ModelAttempt|null;
}
