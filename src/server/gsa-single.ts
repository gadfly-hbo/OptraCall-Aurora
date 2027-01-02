import type {DatabaseSync} from 'node:sqlite';
import {realDate} from '../shared/calendar.ts';
import {uuid} from '../shared/cloud-knowledge.ts';

// Read the actual task creation and original draft together. An operation number
// supplied by a client, or a personal calendar entry, cannot establish eligibility.
export function independentPlans(db:DatabaseSync,w:string,actor:string){
 const plans=new Map<string,string>();
 for(const row of db.prepare(`SELECT o.id,o.result_json,r.content,e.changes_json FROM gsa_drafts d
   JOIN root_operations o ON o.id=d.id AND o.workspace_id=d.workspace_id AND o.actor_id=d.actor_id
   LEFT JOIN gsa_revisions r ON r.draft_id=d.id AND r.revision=json_extract(o.result_json,'$.revision')
   LEFT JOIN root_events e ON e.workspace_id=d.workspace_id AND e.actor_id=d.actor_id AND e.kind='task'
    AND e.subject_id=json_extract(o.result_json,'$.taskId') AND e.action='created' AND e.case_id IS NULL
   WHERE d.workspace_id=? AND d.actor_id=? AND json_extract(o.result_json,'$.contract')='aurora.single/1'`).iterate(w,actor)){
  const r=JSON.parse(String(row.result_json)),change=JSON.parse(String(row.changes_json)),content=JSON.parse(String(row.content));
  if(!uuid(r.draftId)||r.draftId!==row.id||!uuid(r.origin)||!uuid(r.taskId)||plans.has(r.taskId)||
     ![r.day,r.due].every(x=>typeof x==='string'&&(!x||realDate(x)))||
     !content?.single||change?.name?.after!==content.single.title.trim()||change.dueDate.after!==(r.due||null))
   throw Error('Invalid independent task receipt');
  if(r.day)plans.set(r.taskId,'solo:'+r.draftId);
 }
 return plans;
}
