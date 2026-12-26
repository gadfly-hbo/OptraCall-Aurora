import {currentPayload} from './content-files.ts';
import {dirname} from 'node:path';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy} from '../shared/assistant.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import {outcomeFact} from './knowledge-impact.ts';
import {mayRecall} from './case-memory.ts';
import {restrictedOutcome} from './memory-schema.ts';

export function originOf(key:string):Outcome|undefined{
 const [a,b,kind,taskId,record,n,...extra]=key.split(':');
 if(a==='memory'&&b==='outcome'&&(kind==='delivery'||kind==='self')&&taskId&&record&&n&&/^[1-9]\d*$/.test(n)&&!extra.length)
  return {kind,taskId,record,version:Number(n)};
}

// Accepted text is resolved through the original delivery port, never through
// a cached report, attachment or prior model response.
export function outcomeRight(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]){
 const o=originOf(key);
 if(!o||!mayRecall(p)||!p.grant?.memory)return;
 const {kind,record,taskId,version}=o;
 const fact=outcomeFact(db,w,actor,o);
 if(!fact||fact.inputs.length||restrictedOutcome(db,w,actor,o))return;
 const task=db.prepare('SELECT name,case_id FROM tasks WHERE workspace_id=? AND id=? AND creator_id=?').get(w,taskId,actor);
 if(!task||[key,'task:'+taskId,'case:'+task.case_id,'focus:'+task.case_id,fact.parent,fact.parent.replace('case:','focus:'),
  kind+':'+record+':'+version,kind+':'+taskId+':'+record+':'+version].some(x=>x&&(p.limits[x]||exclude.includes(x)||p.grant?.excluded?.includes(x))))return;
 const file=kind==='delivery'?db.prepare("SELECT expected_sha256,expected_size,original_content_id FROM delivery_materials WHERE workspace_id=? AND task_id=? AND delivery_id=? AND version=? AND kind='body'").get(w,taskId,record,version):null;
 const hash=file?.expected_sha256;
 if(kind==='delivery'){
  const location=db.location();
  if(!file||!hash||!location||!currentPayload(dirname(location),String(file.original_content_id),String(hash),Number(file.expected_size)))return;
 }
 return {origin:o,name:String(task.name),text:fact.text,hash:hash?String(hash):undefined};
}

export function outcomeKeys(db:DatabaseSync,w:string,actor:string,p:Policy,q:string,exclude:readonly string[]){
 if(!mayRecall(p)||!p.grant?.memory||q.length<2)return [];
 const rows=db.prepare(`SELECT t.id, s.id record,s.task_revision version,'self' kind,s.recorded_at FROM tasks t JOIN task_self_completions s
 ON t.id=s.task_id AND t.workspace_id=s.workspace_id WHERE s.workspace_id=? AND s.actor_id=? AND s.action='complete'
 AND (instr(lower(t.name),?) OR instr(lower(s.note),?))
 UNION ALL SELECT t.id,d.delivery_id,d.version,'delivery',d.recorded_at FROM tasks t JOIN delivery_versions d
 ON t.id=d.task_id AND t.workspace_id=d.workspace_id WHERE d.workspace_id=? AND d.actor_id=? AND (instr(lower(t.name),?) OR instr(lower(d.title),?))
 ORDER BY recorded_at DESC,id,record,version`).iterate(w,actor,q,q,w,actor,q,q);
 const keys:string[]=[];
 for(const x of rows){
  const key=['memory','outcome',x.kind,x.id,x.record,x.version].join(':');
  if(outcomeRight(db,w,actor,p,key,exclude))keys.push(key);

 }
 return keys;
}
