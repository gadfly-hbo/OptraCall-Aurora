import type {LocalActor} from './root-contracts.ts';
import type {GoalDefinition,GoalWrite,GoalReceipt} from './goal-contracts.ts';
import type {KnowledgeSourceRef,KnowledgeSourceSnapshot} from './knowledge-source-contracts.ts';
export interface GoalDetails {priorGoal?:{goalId:string;version:number};kind:'quantitative'|'qualitative';direction:'gte'|'lte'|null;target:number|null;unit:string;owner:string;caliber:string;source:string;confirmedBy:string;confirmedAt:string|null;sources:KnowledgeSourceSnapshot[]}
export type GoalDetailsInput=Omit<GoalDetails,'sources'>&{sources:KnowledgeSourceRef[]};
export interface GoalConfirm extends GoalWrite {details:GoalDetailsInput;reason:string}
export interface GoalState {id:string;workspaceId:string;code:string;revision:number;currentVersion:number;tracking:'active'|'ended';round:number;archived:boolean;updatedAt:string}
export interface GoalObservation {value:number|null;text:string;observedAt:string|null;source:string;caliber:string;period:string;scope:string;unit:string;sample:string;limits:string;comparability:'confirmed'|'unknown'|'not_comparable';maturity:'confirmed'|'unknown'|'immature'}
export interface GoalNote {text:string;source:string}
export interface GoalJudgement extends GoalNote {conclusion:'achieved'|'not_achieved'|'undetermined';judgedBy:string;judgedAt:string|null;evidence:string[]}
export interface GoalTracking {text:string;judgementId:string|null}
export interface GoalSelection {observationId:string|null}
export type GoalRecordKind='observation'|'note'|'judgement'|'tracking'|'archive'|'summary';
export type GoalRecordAction='record'|'correct'|'withdraw'|'end'|'restore'|'archive'|'unarchive'|'select'|'automatic';
export type GoalRecordData=GoalObservation|{text:string}|GoalNote|GoalJudgement|GoalTracking|GoalSelection;
export interface GoalRecord {id:string;workspaceId:string;goalId:string;goalVersion:number;revision:number;round:number;kind:GoalRecordKind;action:GoalRecordAction;targetId:string|null;reason:string;data:GoalRecordData;sources:KnowledgeSourceSnapshot[];actor:LocalActor;recordedAt:string;operationId:string;effective:boolean;sourceState?:'ready'|'unavailable'}
export interface GoalManage {workspaceId:string;operationId:string;goalId:string;goalVersion:number;expectedRevision:number;kind:GoalRecordKind;action:GoalRecordAction;targetId?:string|null;reason?:string;data:GoalRecordData;sources:KnowledgeSourceRef[]}
export interface GoalManagementReceipt {contract:'aurora.goal-management/1';workspaceId:string;operationId:string;item:GoalState;record:GoalRecord|null;changed:boolean}
export interface GoalSummary {state:'none'|'ready'|'pending';mode:'automatic'|'manual';record:GoalRecord|null;reason:string;selection:GoalRecord|null}
export interface GoalDetail {contract:'aurora.goal-detail/1';workspaceId:string;item:GoalState;definition:GoalDefinition;mainCaseCount:number;summary:GoalSummary;observations:GoalRecord[];judgements:GoalRecord[];notes:GoalRecord[];lastEnd:GoalRecord|null}
export interface GoalDirectoryQuery {q:string;owner:string;tracking:'active'|'ended'|'all';archived:'hidden'|'only'|'all';offset:number;limit:number}
export interface GoalDirectory {contract:'aurora.goal-directory/1';workspaceId:string;query:GoalDirectoryQuery;totalReadable:number;matched:number;items:GoalDetail[];nextOffset:number|null}
export interface GoalRecordHistory {contract:'aurora.goal-record-history/1';workspaceId:string;goalId:string;items:GoalRecord[];next:number|null}
export interface GoalNameCheck {contract:'aurora.goal-name-check/1';workspaceId:string;name:string;excludeId:string|null;matched:number}
export interface GoalManagementCommands {
 nameMatches(w:string,name:string,excludeId?:string):GoalNameCheck;
 confirm(input:GoalConfirm,signal?:AbortSignal):Promise<GoalReceipt>;
 manage(input:GoalManage,signal?:AbortSignal):Promise<GoalManagementReceipt>;
 state(w:string,id:string):GoalState;
 detail(w:string,id:string,version?:number):Promise<GoalDetail>;
 directory(w:string,query?:Partial<GoalDirectoryQuery>):Promise<GoalDirectory>;
 records(w:string,id:string,before?:number):GoalRecordHistory;
 /** Original record and declarations; does not load referenced source bodies. */
 recordData(w:string,id:string,recordId:string):GoalRecord;
 record(w:string,id:string,recordId:string):Promise<GoalRecord>;
}
