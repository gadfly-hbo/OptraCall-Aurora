import type {DatabaseSync} from 'node:sqlite';
import type {EmailIntent,EmailOutcome} from '../shared/dispatch.ts';

// Keep both projections on the same evidence without importing a channel or opening a credential.
export function submissionRows(db:DatabaseSync,w:string,actorId:string,task?:string,id?:string){
  const rows=db.prepare(`SELECT i.id,i.result_json intent,coalesce(o2.result_json,o.result_json) outcome,
    EXISTS(SELECT 1 FROM collaboration_facts f WHERE f.workspace_id=i.workspace_id AND f.task_id=json_extract(i.result_json,'$.taskId') AND f.handoff_id=i.id AND
     f.operation_id=json_extract(i.result_json,'$.factId')) registered
    FROM root_operations i LEFT JOIN root_operations o ON o.workspace_id=i.workspace_id AND o.actor_id=i.actor_id
     AND o.id=json_extract(i.result_json,'$.outcomeId')
    LEFT JOIN root_operations o2 ON o2.workspace_id=i.workspace_id AND o2.actor_id=i.actor_id
     AND o2.id=json_extract(i.result_json,'$.proofId') AND json_extract(o2.result_json,'$.manual')=1
     AND (o.id IS NULL OR json_extract(o.result_json,'$.state')='unknown')
     AND (json_extract(o2.result_json,'$.state')='accepted' OR
       (json_extract(o2.result_json,'$.state')='rejected' AND length(trim(json_extract(o2.result_json,'$.nonSubmissionEvidence'))) BETWEEN 1 AND 500))
    WHERE i.workspace_id=? AND i.actor_id=? AND json_extract(i.result_json,'$.contract')='aurora.dispatch-send/1'
     AND (? IS NULL OR json_extract(i.result_json,'$.taskId')=?) AND (? IS NULL OR i.id=?) ORDER BY i.rowid DESC`).all(w,actorId,task??null,task??null,id??null,id??null);
  return rows.map(row=>{
   const intent=JSON.parse(String(row.intent)) as EmailIntent;
   const outcome=row.outcome?JSON.parse(String(row.outcome)) as EmailOutcome:null;
   if(!(row.id===intent.operationId&&(!task||intent.taskId===task)&&(!outcome||outcome.contract==='aurora.dispatch-result/1'&&outcome.operationId===intent.operationId)))throw Error('CHECK_RESULT');
   return {intent,outcome,registered:!!row.registered};
  });
}
export function mailSignals(db:DatabaseSync,workspace:string,actor:string){
 const signals=new Map<string,'held'|'failed'|'sent'>();
 for(const {intent,outcome,registered} of submissionRows(db,workspace,actor)){
  if(!signals.has(intent.taskId))signals.set(intent.taskId,outcome?.state==='rejected'?'failed':registered&&outcome?.state==='accepted'?'sent':'held');
 }
 return signals;
}
