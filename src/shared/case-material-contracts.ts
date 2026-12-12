import type {CaseRoot,LocalActor} from './root-contracts.ts';import type {MaterialReference,MaterialSelection} from './material-contracts.ts';
export interface CaseMaterialVersion {workspaceId:string;caseId:string;version:number;caseRevision:number;actor:LocalActor;recordedAt:string;operationId:string;materials:MaterialReference[]}
export interface CaseMaterialView {contract:'aurora.case-materials/1';item:CaseRoot;current:CaseMaterialVersion|null;versions:CaseMaterialVersion[]}
export interface CaseMaterialInput {workspaceId:string;caseId:string;operationId:string;expectedRevision:number;expectedVersion:number;materials:MaterialSelection[]}
export interface CaseMaterialReceipt {contract:'aurora.case-material-mutation/1';workspaceId:string;caseId:string;operationId:string;item:CaseRoot;current:CaseMaterialVersion|null}
export interface CaseMaterialCommands {view(workspaceId:string,caseId:string):CaseMaterialView;write(input:CaseMaterialInput,options?:{signal?:AbortSignal}):Promise<CaseMaterialReceipt>}
