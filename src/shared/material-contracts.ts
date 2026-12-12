import type {LocalActor} from './root-contracts.ts';

/** Extended only alongside a real reader and its current-qualification checks. */
export type MaterialRef={kind:'goal_definition';workspaceId:string;goalId:string;version:number};
export type MaterialRange={kind:'full'}|{kind:'excerpt';start:number;end:number}|{kind:'summary';text:string}|{kind:'metadata'};
export interface MaterialSelection {reference:MaterialRef;range:MaterialRange}
export interface MaterialSnapshot extends MaterialSelection {
 title:string;versionLabel:string;sourceFingerprint:string;
 representation:'goal_definition';body:string|null;bodySha256:string|null;sourceBodySha256:string;
 actor:LocalActor;recordedAt:string;externalConfirmation:{by:string|null;at:string|null};
}
export interface MaterialPreview {
 contract:'aurora.material-source/1';workspaceId:string;state:'ready'|'body_missing';
 snapshot:MaterialSnapshot;currentVersion:number|null;currentState:string|null;warnings:string[];
}
export interface MaterialQuery {kind:MaterialRef['kind'];q:string;archived:'hidden'|'only'|'all';offset:number;limit:number}
export interface MaterialCandidate {reference:MaterialRef;title:string;versionLabel:string}
export interface MaterialDirectory {contract:'aurora.materials/1';workspaceId:string;query:MaterialQuery;totalReadable:number;matched:number;items:MaterialCandidate[];nextOffset:number|null}
export interface MaterialCommands {
 directory(workspaceId:string,query?:Partial<MaterialQuery>):MaterialDirectory;
 read(workspaceId:string,reference:MaterialRef,range?:MaterialRange,signal?:AbortSignal):Promise<MaterialPreview>;
}
