import type {DatabaseSync} from 'node:sqlite';
import {CollaborationError} from './collaboration-errors.ts';
import type {Thread} from './agent-mail-store.ts';

// Query persisted eligibility at the point of use, regardless of channel availability.
export function channelEligibility(db:DatabaseSync,w:string){
 // A null handoff checks only pending outcomes, never settled history.
 function market(id:string,h:string|null){
  return Number(db.prepare('PRAGMA user_version').get()?.user_version)>=31&&!!db.prepare("SELECT 1 FROM market_intents WHERE workspace_id=? AND task_id=? AND (handoff_id=? OR state IN ('pending','unknown'))").get(w,id,h);
 }
 function assignedByMail(id:string,h:string){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='agent_mail_records'").get())return false;
  return !!db.prepare("SELECT 1 FROM agent_mail_records WHERE workspace_id=? AND task_id=? AND ((kind='thread' AND json_extract(payload,'$.handoffId')=?) OR (kind='seal' AND json_extract(payload,'$.mailAuthorization.handoff')=?))").get(w,id,h,h);
 }
 return {market,assignedByMail,guardDispatch:(task:string,authorized?:string)=>guardMailDispatch(db,w,task,authorized)};
}

// A crash can leave an address without a recorded dispatch. The original
// thread must first be reconciled before any other channel can take over.
export function unsettledSubmission(db:DatabaseSync,w:string,task:string,authorized?:string){
 const held=db.prepare(`SELECT 1 FROM root_operations i WHERE i.workspace_id=? AND
  json_extract(i.result_json,'$.contract')='aurora.buddy-dispatch/1' AND json_extract(i.result_json,'$.task')=?
  AND NOT EXISTS(SELECT 1 FROM root_operations o WHERE o.workspace_id=i.workspace_id AND o.actor_id=i.actor_id
  AND o.id=json_extract(i.result_json,'$.resolution') AND json_extract(o.result_json,'$.contract')='aurora.buddy-proof/1'
  AND json_extract(o.result_json,'$.round')=json_extract(i.result_json,'$.round')) LIMIT 1`).get(w,task);
 if(held)return true;
 const pending=db.prepare(`SELECT json_extract(i.result_json,'$.factId') fact,coalesce(json_extract(proof.result_json,'$.state'),json_extract(o.result_json,'$.state')) status
  FROM root_operations i LEFT JOIN root_operations o ON o.id=json_extract(i.result_json,'$.outcomeId')
    AND o.workspace_id=i.workspace_id AND o.actor_id=i.actor_id
    AND json_extract(o.result_json,'$.contract')='aurora.dispatch-result/1' AND json_extract(o.result_json,'$.operationId')=i.id
  LEFT JOIN root_operations proof ON proof.id=json_extract(i.result_json,'$.proofId') AND proof.actor_id=i.actor_id AND proof.workspace_id=i.workspace_id
    AND json_extract(proof.result_json,'$.contract')='aurora.dispatch-result/1' AND json_extract(proof.result_json,'$.manual')=1
    AND json_extract(proof.result_json,'$.operationId')=i.id
    AND (o.id IS NULL OR json_extract(o.result_json,'$.state')='unknown')
    AND (json_extract(proof.result_json,'$.state')='accepted' OR
      (json_extract(proof.result_json,'$.state')='rejected' AND length(trim(json_extract(proof.result_json,'$.nonSubmissionEvidence'))) BETWEEN 1 AND 500))
  WHERE i.workspace_id=? AND json_extract(i.result_json,'$.contract')='aurora.dispatch-send/1'
   AND json_extract(i.result_json,'$.taskId')=? AND NOT EXISTS(SELECT 1 FROM collaboration_facts f
    WHERE f.workspace_id=i.workspace_id AND f.task_id=? AND f.handoff_id=i.id
      AND f.operation_id=json_extract(i.result_json,'$.factId'))`).all(w,task,task);
 return pending.some(row=>row.status!=='rejected'&&!(authorized&&row.status==='accepted'&&row.fact===authorized));
}
function guardMailDispatch(db:DatabaseSync,w:string,task:string,authorized?:string){
 if(unsettledSubmission(db,w,task,authorized))throw new CollaborationError('MAIL_IN_FLIGHT');
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='agent_mail_records'").get())return;
 const rows=db.prepare("SELECT payload FROM agent_mail_records WHERE workspace_id=? AND task_id=? AND kind='thread'").all(w,task);
 for(const {payload} of rows){
  let t:Thread;
  try{t=JSON.parse(String(payload));}catch{throw new CollaborationError('MAIL_IN_FLIGHT');}
  if(t?.mode==='invite')continue;
  const first=t?.mode==='direct'&&Array.isArray(t.entries)?t.entries[0]:undefined;
  // Missing entries are not proof of release. Only the exact accepted
  // submission may register its own receipt before recorded becomes true.
  if(first?.key&&first.recorded===true&&(first.status==='sent'||first.status==='excluded'))continue;
  if(authorized&&first?.key===authorized&&first.status==='sent')continue;
  throw new CollaborationError('MAIL_IN_FLIGHT');
 }
}
