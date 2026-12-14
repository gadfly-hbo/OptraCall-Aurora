import type {ModelSelection} from './model-settings.ts';

export interface Topic {
 kind:'workspace'|'case'|'task'|'goal'|'knowledge';
 object:string;
 version:number;
 part?:'brief'|'draft'|'strategy'|'delivery'|'handoff';
 record?:string;
 revision?:number;
}
export interface Range {exclude:string[];include:string[];temporary:string}
export interface Thread {
 conversation:string;target:Topic;revision:number;input:string;scope:Range;updatedAt:string;
}
export interface Source {key:string;title:string;level:'metadata'|'full'|'excerpt'|'summary'|'missing'|'denied'|'unavailable';digest:string;link:string}
export interface Suggestion {
 id:string;kind:'brief'|'selection'|'task'|'decision'|'feedback'|'agreement'|'milestone'|'strategy'|'goal'|'knowledge'|'review'|'reviewTask'|'case';
 title:string;text:string;state:'pending'|'prepared'|'discarded'|'applied'|'unknown';baseline:string;reviewedBaseline?:string;operationId?:string;selection?:TextSelection;appliedDigest?:string;
}
export interface Activity {
 label:string;state:string;field?:'name'|'priority'|'dueDate';operationId?:string;before?:string;after?:string;at:string;
}
export interface Turn {
 operationId:string;revision:number;model:ModelSelection&{revision:number};
 startedAt:string;finishedAt:string|null;state:'unknown'|'cancelled'|'failed'|'done';
 error:string;range:string;sources:Source[];suggestions:Suggestion[];activity:Activity[];
}
export interface Exchange {operationId:string;question:string;answer:string}


export interface TextSelection {start:number;end:number;text:string}
export interface AssistantView {
 contract:'aurora.assistant/1';thread:Thread;title:string;stale:boolean;
 model:(ModelSelection&{revision:number})|null;
 range:string;catalog:Source[];authorized:string[];turns:Turn[];exchanges:Exchange[];
 active:string|null;historyUnavailable:boolean;
}
