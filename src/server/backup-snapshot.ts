import {createHash} from 'node:crypto';
import {closeSync,constants,lstatSync,openSync,readSync,readdirSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {uuid} from '../shared/cloud-knowledge.ts';
import type {BackupCounts,WorkspacePersonal} from '../shared/backup.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import {verifyMailRecords,verifyMailFiles} from './agent-mail-backup.ts';
import {plannedAction} from '../shared/daily.ts';
import {independentPlans} from './gsa-single.ts';
import {validDecisionStore} from './gsa-decisions.ts';
import {SCHEMA_VERSION} from './root-schema.ts';
import {validateDatabase} from './core-storage.ts';
import {snapshotOriginals} from './root-commands.ts';
export interface SessionBackup {
 sessionKey(w:string,actor:string,identity:import('../shared/assistant.ts').Topic&{conversation:string}):string;
 validate(dir:string,id:string,file:string):Promise<void>;
}
import {regular} from './workspace-generation.ts';
import {RequestError} from './collaboration-http.ts';

export function ensure(value:unknown):asserts value {
 if(!value)throw new RequestError(422,'INVALID_BACKUP');
}
export function* chunks(path:string){
 const size=regular(path).size;
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  for(let left=size;left>0;){
   const b=Buffer.allocUnsafe(Math.min(512*1024,left));
   const n=readSync(fd,b);ensure(n);left-=n;yield b.subarray(0,n);
  }
 }finally{closeSync(fd);}
}
export function digest(path:string){
 const h=createHash('sha256');
 for(const b of chunks(path))h.update(b);
 return h.digest('hex');
}
export interface Part {key:string;size:number;sha:string}
export function part(path:string,key:string):Part{return {key,size:regular(path).size,sha:digest(path)};}
function checkedDir(dir:string){
 ensure(lstatSync(dir).isDirectory()&&realpathSync(dir)===dir);
}
export function counts(db:DatabaseSync,personal?:WorkspacePersonal):BackupCounts{
 const count=(table:string)=>Number(db.prepare('SELECT count(*) n FROM '+table).get()!.n);
 return {cases:count('cases'),tasks:count('tasks'),goals:count('goals'),knowledge:count('knowledge_assets'),
  versions:count('knowledge_versions'),operations:count("root_operations WHERE id NOT GLOB 'team/v1/*'"),drafts:count('brief_drafts'),
  contents:count('stored_contents'),bytes:Number(db.prepare('SELECT coalesce(sum(size_bytes),0) n FROM stored_contents').get()!.n),
  threads:count('assistant_threads WHERE target IS NOT NULL'),sessions:0,unavailable:0,
  damaged:0,pendingFiles:count('content_intents')-count('stored_contents'),receipts:count('knowledge_reception_mappings'),
  pending:count("market_intents WHERE state IN ('pending','unknown')")+count("cloud_knowledge WHERE phase IN ('unknown','queued','retry')")+
   count("assistant_turns WHERE state='unknown'")+count("model_checks WHERE state='unknown'"),
  pins:personal?.pins.length??0,reminders:Object.keys(personal?.notifications??{}).length};
}
export function verifyDatabase(db:DatabaseSync,w:string,actor:LocalActor,expected=SCHEMA_VERSION){
 const {version,workspace}=validateDatabase(db);
 ensure((expected===32||expected===33||expected===34||expected===35||expected===36||expected===37||expected===SCHEMA_VERSION)&&version===expected&&workspace.id===w&&db.prepare('PRAGMA integrity_check(1)').get()?.integrity_check==='ok');
 // No personal archive may supply even a self-attributed team operation.
 ensure(!db.prepare("SELECT 1 FROM root_operations WHERE id GLOB 'team/v1/*' LIMIT 1").get());
 // A local archive may not give the importing operator another user's history.
 for(const table of ['root_operations','content_intents','assistant_threads','local_settings','cloud_knowledge','market_intents']){
  ensure(!db.prepare('SELECT 1 FROM '+table+' WHERE workspace_id<>? OR actor_id<>? LIMIT 1').get(w,actor.id));
 }
 if(version>=37)ensure(!db.prepare('SELECT 1 FROM gsa_drafts WHERE workspace_id<>? OR actor_id<>? LIMIT 1').get(w,actor.id));
 if(version>=35)for(const table of ['assistant_preferences','assistant_usage']){
  ensure(!db.prepare('SELECT 1 FROM '+table+' WHERE workspace_id<>? OR actor_id<>? LIMIT 1').get(w,actor.id));
 }
 if(version>=34)verifyMailRecords(db,w,actor);
 ensure(!db.prepare('SELECT 1 FROM knowledge_assets a WHERE NOT EXISTS (SELECT 1 FROM knowledge_versions v WHERE v.knowledge_id=a.id AND v.version=a.current_version)').get());
 // A management note alone must never grant, remove, or silently lose an outbound decision.
 ensure(!db.prepare(`SELECT 1 FROM knowledge_management_events e
  JOIN root_operations r ON r.workspace_id=e.workspace_id AND r.id=e.operation_id
  LEFT JOIN knowledge_outbound_events o ON o.event_id=e.id
  WHERE o.blocked IS NOT CASE json_extract(r.result_json,'$.action') WHEN 'restrict' THEN 1 WHEN 'unrestrict' THEN 0 END
  OR (o.blocked IS NOT NULL AND (e.action<>'note' OR json_extract(r.result_json,'$.event.id') IS NOT e.id)) LIMIT 1`).get());
 const originalsAt=snapshotOriginals(db,w,actor);
 const related=db.prepare('SELECT content_id,sha256,size_bytes FROM knowledge_version_files f JOIN stored_contents c ON c.id=f.content_id WHERE knowledge_id=? AND version=? ORDER BY ordinal');
 for(const r of db.prepare('SELECT knowledge_id,version FROM knowledge_versions').iterate()){
  const id=String(r.knowledge_id),n=Number(r.version);
  const originals=originalsAt(id,n);
  const rows=related.all(id,n);
  ensure(rows.length===originals.length&&rows.every((row,i)=>row.content_id===originals[i]!.id&&row.sha256===originals[i]!.sha256&&row.size_bytes===originals[i]!.sizeBytes));
 }
 return workspace;
}
// The original Host supplies its own native reader. Never infer compatibility
// from a model setting, directory name or an installed package alone.
function sessionReader(pi:SessionBackup|undefined){
 if(typeof pi?.sessionKey!=='function'||typeof pi.validate!=='function')throw new RequestError(422,'SESSION_VALIDATOR_REQUIRED');
 return pi;
}
export function resources(db:DatabaseSync,w:string,actor:LocalActor,pi:SessionBackup|undefined){
 const contents=new Map<string,{size:number;sha:string;required:boolean}>();
 for(const row of db.prepare('SELECT i.*,s.id,s.sha256,s.size_bytes,r.result_json FROM content_intents i LEFT JOIN stored_contents s ON i.content_id=s.id LEFT JOIN root_operations r ON r.id=i.operation_id ORDER BY i.content_id').iterate()){
  const input=JSON.parse(String(row.input_json));
  ensure(uuid(row.content_id)&&input.operationId===row.operation_id&&input.workspaceId===w);
  const required=row.id!==null;
  ensure(required===(row.result_json!==null));
  if(required){
   const receipt=JSON.parse(String(row.result_json));
   ensure(row.sha256===input.sha256&&row.size_bytes===input.sizeBytes&&receipt.operationId===input.operationId&&
    receipt.content.id===row.id&&receipt.content.sha256===row.sha256&&receipt.content.sizeBytes===row.size_bytes);
  }
  contents.set(row.content_id,{size:input.sizeBytes,sha:input.sha256,required});
 }
 const sessions=new Map<string,string>();
 for(const row of db.prepare('SELECT conversation,target FROM assistant_threads WHERE target IS NOT NULL ORDER BY conversation').iterate()){
  const conversation=row.conversation;ensure(uuid(conversation));
  const key=sessionReader(pi).sessionKey(w,actor.id,{...JSON.parse(String(row.target)),conversation});
  sessions.set(key,conversation);
 }
 return {contents,sessions};
}
export async function inspect(dir:string,db:DatabaseSync,w:string,actor:LocalActor,pi:SessionBackup|undefined,personal?:WorkspacePersonal,current=false){
 const independent=Number(db.prepare('PRAGMA user_version').get()!.user_version)>=38?independentPlans(db,w,actor.id):new Map<string,string>();
 for(const item of [...personal?.removedPlans??[],...personal?.days?.flatMap(d=>d.items)??[]]){
  if(!plannedAction(item.action))continue;
  const [action,decision,node]=item.action.split(':');
  if(action==='solo'){ensure(independent.get(item.task)===item.action);continue}
  ensure(Number(db.prepare('PRAGMA user_version').get()!.user_version)>=38&&!!db.prepare(`SELECT 1 FROM gsa_intents i
   JOIN gsa_decisions d ON d.id=i.decision_id WHERE d.workspace_id=? AND d.actor_id=? AND i.decision_id=?
   AND i.node_id=? AND i.task_id=? AND i.action=?`).get(w,actor.id,decision!,node!,item.task,action!));
 }
 const {contents,sessions}=resources(db,w,actor,pi);
 for(const name of ['contents','pi-sessions']){
  const path=join(dir,name);if(lstatSync(path,{throwIfNoEntry:false}))checkedDir(path);
 }
 if(!pi&&lstatSync(join(dir,'pi-sessions'),{throwIfNoEntry:false})&&readdirSync(join(dir,'pi-sessions')).length)
  throw new RequestError(422,'SESSION_VALIDATOR_REQUIRED');
 const stats=counts(db,personal),files:{path:string;entry:Part}[]=[];
 for(const [id,expected] of contents){
  const base=join(dir,'contents',id),path=join(base,'payload');
  const present=lstatSync(base,{throwIfNoEntry:false});
  if(present)checkedDir(base);
  if(!present||!lstatSync(path,{throwIfNoEntry:false})){
   if(!expected.required)continue;
   ensure(current);stats.damaged++;stats.contents--;stats.bytes-=expected.size;continue;
  }
  const entry=part(path,id);
  if(entry.sha!==expected.sha||entry.size!==expected.size){
   ensure(current);stats.damaged++;
   if(expected.required){stats.contents--;stats.bytes-=expected.size;}
  }
  files.push({path,entry});
 }
 // Mail attachments can only be compared to their original bytes once the archive has been extracted.
 if(!current&&Number(db.prepare('PRAGMA user_version').get()!.user_version)>=34)await verifyMailFiles(dir,db,w,actor);
 for(const [key,id] of sessions){
  const base=join(dir,'pi-sessions',key);
  const exists=lstatSync(base,{throwIfNoEntry:false});
  if(exists)checkedDir(base);
  const names=exists?readdirSync(base):[];
  if(!names.length){
   if(db.prepare('SELECT 1 FROM assistant_turns WHERE conversation=?').get(id))stats.unavailable++;
   continue;
  }
  const name=names[0];
  ensure(names.length===1&&name?.endsWith('_'+id+'.jsonl'));
  const path=join(base,name!);
  ensure(regular(path).size<=128*1024*1024);
  await sessionReader(pi).validate(base,id,path);
  files.push({path,entry:part(path,key)});stats.sessions++;
 }
 return {stats,files};
}

// Replace local records only. A newer external receipt, dispatch or unresolved operation must stay queryable.
export function protectOperations(current:DatabaseSync,incoming:DatabaseSync){
 function retain(table:string,where=''){
  // The two executable schemas have been checked. Use the complete key, including version and owner.
  const keys=current.prepare('SELECT name FROM pragma_table_info(?) WHERE pk>0 ORDER BY pk').all(table).map(r=>String(r.name));
  ensure(keys.length);
  const lookup=incoming.prepare('SELECT * FROM '+table+' WHERE '+keys.map(key=>key+'=?').join(' AND '));
  for(const row of current.prepare('SELECT * FROM '+table+' '+where).iterate()){
   if(JSON.stringify(row)!==JSON.stringify(lookup.get(...keys.map(k=>row[k]!))))throw new RequestError(409,'OPERATIONS_CHANGED');
  }
 }
 // Rebinding may change the generation and binding digest, never the owner,
 // original target or conversation. Compare all saved work before activation.
 if(current.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='gsa_drafts'").get()&&
    current.prepare('SELECT 1 FROM gsa_drafts LIMIT 1').get()){
  if(Number(incoming.prepare('PRAGMA user_version').get()!.user_version)<37)throw new RequestError(409,'OPERATIONS_CHANGED');
  const match=incoming.prepare(`SELECT 1 FROM gsa_drafts WHERE id=? AND workspace_id=? AND actor_id=?
   AND conversation=? AND target=? AND head>=? AND discarded>=?`);
  for(const row of current.prepare('SELECT * FROM gsa_drafts').iterate()){
   if(!match.get(row.id!,row.workspace_id!,row.actor_id!,row.conversation!,row.target!,row.head!,row.discarded!))
    throw new RequestError(409,'OPERATIONS_CHANGED');
  }
  retain('gsa_revisions');
  retain('gsa_conflicts');
  if(Number(current.prepare('PRAGMA user_version').get()!.user_version)>=38&&current.prepare('SELECT 1 FROM gsa_decisions LIMIT 1').get()){
   if(Number(incoming.prepare('PRAGMA user_version').get()!.user_version)<38)throw new RequestError(409,'OPERATIONS_CHANGED');
   const workspace=String(current.prepare('SELECT id FROM workspaces').get()!.id);
   if(!validDecisionStore(incoming,workspace))throw new RequestError(409,'OPERATIONS_CHANGED');
   for(const table of ['gsa_decisions','gsa_bindings','gsa_intents'])retain(table);
   retain('root_operations',"WHERE json_extract(result_json,'$.contract')='aurora.gsa-duty/1'");
   retain('root_operations','WHERE id IN (SELECT id FROM gsa_decisions UNION SELECT operation_id FROM gsa_bindings)');
  }
  retain('root_operations',"WHERE json_extract(result_json,'$.contract')='aurora.gsa-draft/1'");
 }
 if(current.prepare('SELECT 1 FROM memory_versions LIMIT 1').get()){
  if(Number(incoming.prepare('PRAGMA user_version').get()!.user_version)<36)throw new RequestError(409,'OPERATIONS_CHANGED');
  retain('memory_versions');
  retain('memory_links');
  retain('root_operations',"WHERE json_extract(result_json,'$.contract')='aurora.memory/1'");
 }
 for(const table of ['assistant_preferences','assistant_usage']){
  if(current.prepare('SELECT 1 FROM '+table+' LIMIT 1').get()){
   if(Number(incoming.prepare('PRAGMA user_version').get()!.user_version)<35)throw new RequestError(409,'OPERATIONS_CHANGED');
   retain(table);
  }
 }
 // A snapshot can replace preferences and directory entries. Never drop a newer
 // work product, its exact materials or a saved personal draft in that swap.
 // Both preview and restore pass here, including after a concurrent save.
 for(const table of ['brief_versions','brief_version_materials','brief_drafts','brief_draft_materials',
  'task_self_completions','delivery_reviews','acceptance_events','stored_contents',
  'knowledge_versions','knowledge_version_files','knowledge_version_sources','knowledge_version_package_sources',
  'case_record_versions','case_strategy_versions','case_plan_versions','case_material_versions',
  'project_record_versions','goal_definitions','goal_records'])retain(table);
 retain('assistant_threads',"WHERE input<>'' OR json_extract(scope,'$.temporary')<>''");
 // Schema 32 and 33 archives have no mail ledger. Never discard a newer action or unknown receipt.
 if(current.prepare('SELECT 1 FROM agent_mail_records LIMIT 1').get()){
  if(Number(incoming.prepare('PRAGMA user_version').get()!.user_version)<34)throw new RequestError(409,'OPERATIONS_CHANGED');
  retain('agent_mail_records');
 }
 retain('knowledge_outbound_events');
 retain('knowledge_management_events','WHERE id IN (SELECT event_id FROM knowledge_outbound_events)');
 // Restoring a personal archive preserves local publications. It must also
 // preserve their retirement history, even after personal use resumes.
 retain('knowledge_management_events',`WHERE action='retire' AND knowledge_id IN (
  SELECT json_extract(result_json,'$.event.terms.id') FROM root_operations
  WHERE id GLOB 'team/v1/*' AND actor_id GLOB 'team/v1/*'
   AND json_extract(result_json,'$.event.kind')='published'
 )`);
 for(const table of ['cloud_knowledge','market_intents','market_receipts','cloud_connections',
  'collaboration_facts','collaboration_requests','collaboration_request_events','delivery_versions','delivery_materials',
  'delivery_material_receipts','gap_communications','gap_responses','review_opinions','professional_review_sources'])retain(table);
 retain('model_checks',"WHERE state='unknown'");
 retain('assistant_turns',"WHERE state='unknown' OR EXISTS (SELECT 1 FROM json_each(activity) WHERE json_extract(value,'$.state')='unknown') OR EXISTS (SELECT 1 FROM json_each(suggestions) WHERE json_extract(value,'$.state')='unknown')");
 for(const table of ['content_intents','knowledge_package_intents','knowledge_reception_intents','knowledge_reception_writes','knowledge_reception_steps']){
  retain(table,'WHERE NOT EXISTS (SELECT 1 FROM root_operations WHERE id='+table+'.operation_id)');
 }
 const check=incoming.prepare('SELECT request_digest,result_json FROM root_operations WHERE id=?');
 for(const r of current.prepare('SELECT id,request_digest,result_json FROM root_operations').iterate()){
  const old=check.get(r.id!);
  if(old&&(old.request_digest!==r.request_digest||old.result_json!==r.result_json))throw new RequestError(409,'OPERATIONS_CHANGED');
 }
}
