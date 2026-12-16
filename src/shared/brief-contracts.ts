import type {MaterialReference,MaterialSelection} from './material-contracts.ts';
import type {LocalActor,TaskRoot} from './root-contracts.ts';
import type {TaskReference} from './task-contracts.ts';

export type BriefSelection = TaskReference | {kind:'input';workspaceId:string;id:string;title:string;note:string;url:string};
export type BriefReference = (TaskReference & {role:'basis'|'constraint';coverage:'full';metadata:{label:string;recordedAt:string;recordedBy:string}})
  | {kind:'input';workspaceId:string;id:string;title:string;note:string;url:string;role:'input';coverage:'metadata'|'link'};
export interface BriefVersion {
  id:string;workspaceId:string;taskId:string;caseId:string|null;version:number;body:string;references:BriefReference[];materials?:MaterialReference[];
  reason:string;providedBy:string;savedAt:string;actor:LocalActor;
}
export interface BriefDraft {
  id:string;workspaceId:string;taskId:string;actor:LocalActor;revision:number;baseVersion:number;baseTaskRevision:number;
  body:string;references:BriefReference[];materials?:MaterialReference[];reason:string;providedBy:string;updatedAt:string;
}
export interface BriefView {
  knowledgeCategories?:Record<string,string>;
  contract:'aurora.brief/1';item:TaskRoot;actor:LocalActor;current:BriefVersion|null;draft:BriefDraft|null;
}
export interface BriefDraftInput {
  workspaceId:string;operationId:string;id:string;expectedDraftRevision:number;baseVersion:number;baseTaskRevision:number;
  body:string;references:BriefSelection[];materials?:MaterialSelection[];reason:string;providedBy:string;
}
export interface BriefSaveInput {workspaceId:string;operationId:string;id:string;expectedRevision:number;expectedVersion:number;draftRevision:number}
export interface BriefReceipt {
  knowledgeCategories?:Record<string,string>;
  contract:'aurora.brief-draft-mutation/1'|'aurora.brief-mutation/1';workspaceId:string;taskId:string;operationId:string;
  item:TaskRoot;current:BriefVersion|null;draft:BriefDraft|null;changed:boolean;
}
export interface BriefCommands {
  view(workspaceId:string,id:string):BriefView;
  version(workspaceId:string,id:string,version:number):{contract:'aurora.brief-version/1';item:TaskRoot;version:BriefVersion};
  history(workspaceId:string,id:string,before?:number):BriefHistory;
  caseAgreementUsage(workspaceId:string,caseId:string,recordId:string,version:number):BriefCaseAgreementUsage;
  agreementUsage(workspaceId:string,projectId:string,recordId:string,version:number):BriefAgreementUsage;
  saveMaterialDraft(input:BriefDraftInput,options?:{signal?:AbortSignal;checkCurrent?:boolean;verify?:()=>void}):Promise<BriefReceipt>;
  saveMaterialVersion(input:BriefSaveInput,options?:{signal?:AbortSignal}):Promise<BriefReceipt>;
  saveDraft(input:BriefDraftInput):BriefReceipt;
  save(input:BriefSaveInput):BriefReceipt;
}
export type BriefSummary=Omit<BriefVersion,'body'|'references'|'materials'>&{referenceCount:number;hasBody:boolean};
export interface BriefHistory {contract:'aurora.brief-history/1';item:TaskRoot;versions:BriefSummary[];next:number|null}
export interface BriefAgreementUsage {contract:'aurora.brief-agreement-usage/1';workspaceId:string;projectId:string;recordId:string;version:number;tasks:{task:TaskRoot;versions:number[]}[]}

export interface BriefCaseAgreementUsage {contract:'aurora.brief-case-agreement-usage/1';workspaceId:string;caseId:string;recordId:string;version:number;tasks:{task:TaskRoot;versions:number[]}[]}

export function briefSelection(r:BriefSelection|BriefReference):BriefSelection{return r.kind==='input'?{kind:r.kind,workspaceId:r.workspaceId,id:r.id,title:r.title,note:r.note,url:r.url}:{kind:r.kind,workspaceId:r.workspaceId,caseId:r.caseId,recordId:r.recordId,version:r.version,...(r.kind==='agreement'?{projectId:r.projectId}:{})} as BriefSelection;}
