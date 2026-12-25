import {generation} from './workspace-generation.ts';
export const goalEntryPrefix=(w:string,a:string)=>['aurora.goal-entry',generation,w,encodeURIComponent(a),''].join('.');
import type {GoalConfirm} from '../shared/goal-management-contracts.ts';
import type {GoalReceipt,GoalWrite} from '../shared/goal-contracts.ts';
export function unchangedGoalReason(input:GoalWrite|GoalConfirm,receipt:GoalReceipt):string|null {return input.action==='revise'&&'reason'in input&&typeof input.reason==='string'&&input.reason.trim()&&receipt.definition.revision<=(input.expectedRevision??0)?input.reason:null;}
/** Prepare a followup, never submit it. Per-operation copy preserves existing/other-window drafts. */
export function preserveUnchangedGoalReason(input:GoalWrite|GoalConfirm,receipt:GoalReceipt,storage:Pick<Storage,'getItem'|'setItem'>=localStorage):void {
 const reason=unchangedGoalReason(input,receipt);if(reason===null)return;
 const key=`aurora.goal-management-draft.${input.workspaceId}.${receipt.definition.id}.${receipt.definition.version}.note.record.new`,copy=key+'.copy.definition-'+input.operationId;
 const draft={fields:{text:reason,source:''},sources:[],names:[],revision:input.expectedRevision,pending:null};
 const encoded=JSON.stringify(draft),previous=storage.getItem(copy);if(previous!==null&&previous!==encoded)throw Error('Original followup draft conflict');
 storage.setItem(copy,encoded);if(storage.getItem(key)===null)storage.setItem(key,encoded);
}
export function goalDefinitionDraftKey(w:string,id?:string,prior?:{goalId:string;version:number}){return `aurora.goal-draft.${w}.${id??(prior?`new-from.${prior.goalId}.v${prior.version}`:'new')}`;}
