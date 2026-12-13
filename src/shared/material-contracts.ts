import type {KnowledgeSourceRef,KnowledgeSourceSnapshot,KnowledgeSourceOrigin} from './knowledge-source-contracts.ts';
import type {LocalActor} from './root-contracts.ts';

/** Extended only alongside a real reader and its current-qualification checks. */
export type MaterialRef={kind:'goal_definition';workspaceId:string;goalId:string;version:number}
 |{kind:'goal_judgement';workspaceId:string;goalId:string;goalVersion:number;recordId:string}
 |{kind:'goal_observation';workspaceId:string;goalId:string;goalVersion:number;recordId:string}
 |{kind:'case_strategy';workspaceId:string;caseId:string;strategyId:string;version:number}
 |{kind:'case_record';workspaceId:string;caseId:string;recordId:string;version:number}
 |{kind:'case_planning';workspaceId:string;caseId:string;recordId:string;version:number}
 |{kind:'task_brief';workspaceId:string;taskId:string;version:number}
 |Extract<KnowledgeSourceRef,{kind:'knowledge'|'delivery'}>;
export type MaterialRange={kind:'full'}|{kind:'excerpt';start:number;end:number}|{kind:'summary';text:string}|{kind:'metadata'};
export interface MaterialSelection {reference:MaterialRef;range:MaterialRange}
export interface MaterialSnapshot extends MaterialSelection {
 title:string;versionLabel:string;sourceFingerprint:string;
 representation:MaterialRef['kind'];body:string|null;bodySha256:string|null;sourceBodySha256:string|null;sourceRepresentation?:KnowledgeSourceSnapshot['representation'];content?:KnowledgeSourceSnapshot['content'];origin?:KnowledgeSourceOrigin;
 factAt:string|null;
 actor:LocalActor;recordedAt:string;externalConfirmation:{by:string|null;at:string|null};
}
export interface MaterialPreview {
 contract:'aurora.material-source/1';workspaceId:string;state:'ready'|'body_missing';
 snapshot:MaterialSnapshot;currentVersion:number|null;currentState:string|null;warnings:string[];
}
export interface MaterialQuery {kind:MaterialRef['kind'];q:string;archived:'hidden'|'only'|'all';offset:number;limit:number;caseId?:string}
export interface MaterialCandidate {reference:MaterialRef;title:string;versionLabel:string;currentState:string|null;sourceContext?:{caseId:string|null;caseName:string|null;taskName?:string}}
export interface MaterialDirectory {contract:'aurora.materials/1';workspaceId:string;query:MaterialQuery;totalReadable:number;matched:number;items:MaterialCandidate[];nextOffset:number|null}
export interface MaterialVersions {contract:'aurora.material-versions/1';workspaceId:string;reference:MaterialRef;before:number|null;items:MaterialCandidate[];next:number|null}
export interface MaterialCommands {
 usage(workspaceId:string,reference:MaterialRef):MaterialUsage;
 versions(workspaceId:string,reference:MaterialRef,before?:number):MaterialVersions;
 directory(workspaceId:string,query?:Partial<MaterialQuery>):MaterialDirectory;
 read(workspaceId:string,reference:MaterialRef,range?:MaterialRange,signal?:AbortSignal):Promise<MaterialPreview>;
}

/** Exact source metadata bound to a consumer; source body is re-read only when selected. */
export type MaterialReference=Omit<MaterialSnapshot,'body'>&{key:string};

export interface MaterialUse {slot:'case_material'|'case_record'|'case_planning'|'case_main_goal'|'task_brief'|'task_handoff'|'task_origin'|'knowledge'|'goal_definition'|'goal_record';recordId:string|null;version:number|null;current:boolean;currentState:string|null;sourceRef:MaterialRef|null}
export interface MaterialUsageItem {kind:'case'|'task'|'knowledge'|'goal';id:string;title:string;uses:MaterialUse[]}
export interface MaterialUsage {contract:'aurora.material-usage/1';workspaceId:string;reference:MaterialRef;scope:'local_saved_references';counts:{cases:number;mainGoalCases:number;materialCases:number;tasks:number;knowledge:number;goals:number};items:MaterialUsageItem[];excluded:string[]}
