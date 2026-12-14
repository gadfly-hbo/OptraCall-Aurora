import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';import type {WorkspaceActivity} from '../shared/workspace-hub-contracts.ts';
const text=(v:SQLOutputValue|undefined)=>v instanceof Uint8Array?Buffer.from(v).toString('utf8'):String(v??'');
/** Five original business records; no preference/search/read log or copied event store. */
export function readWorkspaceActivity(db:DatabaseSync,w:string):WorkspaceActivity[]{
 const rootTables=['root_events','cp_events','task_events','case_record_events','case_plan_events','brief_events','collaboration_events','delivery_events','acceptance_events'];
 const sources=rootTables.map(t=>`SELECT id,action,kind object_kind,subject_id object_id,actor_id,actor_name,occurred_at recorded_at,NULL version,NULL record_id FROM ${t} WHERE workspace_id=$w`);
 sources.push("SELECT id,CASE action WHEN 'complete' THEN 'self_completed' ELSE 'self_corrected' END,'task',task_id,actor_id,actor_name,recorded_at,NULL,NULL FROM task_self_completions WHERE workspace_id=$w");
 // Legacy definitions predate details. Their composite accurate source identity is not an invented operation.
 sources.push("SELECT coalesce(x.operation_id,'goal-definition:'||d.goal_id||':'||d.version),'goal_definition_confirmed','goal',d.goal_id,d.actor_id,d.actor_name,d.recorded_at,d.version,NULL FROM goal_definitions d LEFT JOIN goal_definition_details x ON x.workspace_id=d.workspace_id AND x.goal_id=d.goal_id AND x.version=d.version WHERE d.workspace_id=$w");
 sources.push("SELECT id,'goal_'||kind||'_'||action,'goal',goal_id,actor_id,actor_name,recorded_at,goal_version,id FROM goal_records WHERE workspace_id=$w");
 sources.push("SELECT operation_id,'knowledge_confirmed','knowledge',knowledge_id,actor_id,actor_name,recorded_at,version,NULL FROM knowledge_versions WHERE workspace_id=$w");
 const management=Number(db.prepare('PRAGMA user_version').get()?.user_version)>=32?
  "CASE (SELECT blocked FROM knowledge_outbound_events WHERE event_id=knowledge_management_events.id) WHEN 1 THEN 'restrict' WHEN 0 THEN 'unrestrict' ELSE action END":"action";
 sources.push(`SELECT id,'knowledge_'||${management},'knowledge',knowledge_id,actor_id,actor_name,recorded_at,base_version,NULL FROM knowledge_management_events WHERE workspace_id=$w`);
 const rows=db.prepare(`WITH events AS (${sources.join(' UNION ALL ')}) SELECT * FROM events ORDER BY recorded_at DESC,id DESC LIMIT 5`).all({$w:w});
 return rows.map(r=>{const kind=r.object_kind as WorkspaceActivity['objectKind'],id=String(r.object_id);let name=id,path=`/${kind==='case'?'cases':kind==='task'?'tasks':'projects'}/${id}?${kind==='task'?'historyEvent=':'tab=history&event='}${encodeURIComponent(String(r.id))}`;
  if(kind==='case'||kind==='task'||kind==='project'){const row=db.prepare(`SELECT CAST(name AS BLOB) name FROM ${kind==='case'?'cases':kind==='task'?'tasks':'projects'} WHERE workspace_id=? AND id=?`).get(w,id);if(row)name=text(row.name);}
  else if(kind==='knowledge'){const row=db.prepare("SELECT CAST(json_extract(metadata_json,'$.name') AS BLOB) name FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? AND version=?").get(w,id,r.version!);if(row)name=text(row.name);path=`/knowledge?asset=${id}&version=${r.version}${r.action==='knowledge_confirmed'?'':'&managementEvent='+encodeURIComponent(String(r.id))}`;}
  else{const row=db.prepare('SELECT CAST(name AS BLOB) name FROM goal_definitions WHERE workspace_id=? AND goal_id=? AND version=?').get(w,id,r.version!);if(row)name=text(row.name);path=`/goals?goal=${id}&version=${r.version}${r.record_id?'&record='+r.record_id:''}`;}
  return {id:String(r.id),action:String(r.action),objectKind:kind,objectId:id,title:name,path,actor:{kind:'local',id:String(r.actor_id),name:text(r.actor_name)},recordedAt:String(r.recorded_at),source:'local_business_record'};
 });
}
