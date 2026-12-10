import type {TaskRoot} from '../shared/root-contracts.ts';
import type {BriefReference} from '../shared/brief-contracts.ts';
import type {TaskReference,TaskSourceRecord} from '../shared/task-contracts.ts';
import {handoffReferenceKey} from '../shared/collaboration-contracts.ts';
import type {HandoffReference} from '../shared/collaboration-contracts.ts';
/** Existing I04H exact-source resolver, shared without its outbound lifecycle gate. */
export function resolveAccurateReferences(task:TaskRoot,refs:BriefReference[],selected:string[],p:{workspaceId:string;sourceHistory(ref:TaskReference):TaskSourceRecord[];forbidden():never;invalid():never}):HandoffReference[]{
 return selected.map(key=>{
  const reference=refs.find(r=>handoffReferenceKey(r)===key);if(!reference)p.invalid();
  if(reference.workspaceId!==p.workspaceId||reference.kind!=='input'&&reference.caseId!==task.caseId)p.forbidden();
  if(reference.kind==='input')return {key,reference,record:null};if(!task.caseId)p.forbidden();
  try{const versions=p.sourceHistory(reference),record=versions.find(r=>r.version===reference.version&&r.kind===(reference.kind==='case_agreement'?'agreement':reference.kind));if(!record)p.invalid();return {key,reference,record};}
  catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='FORBIDDEN')throw e;p.invalid();}
 });
}
