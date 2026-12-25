import {createHash} from 'node:crypto';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import type {DatabaseSync} from 'node:sqlite';

export const MEMORY_SCHEMA=`
CREATE TABLE memory_versions (
 workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL, id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version>0), operation_id TEXT NOT NULL UNIQUE,
 recorded TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
 checksum TEXT NOT NULL, PRIMARY KEY(workspace_id,actor_id,id,version),
 FOREIGN KEY(operation_id) REFERENCES root_operations(id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE memory_links (
 workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL,
 target TEXT NOT NULL, revision INTEGER NOT NULL, relation TEXT NOT NULL, part TEXT NOT NULL,
 PRIMARY KEY(workspace_id,actor_id,id,version,target,revision,relation,part),
 FOREIGN KEY(workspace_id,actor_id,id,version) REFERENCES memory_versions(workspace_id,actor_id,id,version),
 FOREIGN KEY(workspace_id,actor_id,target,revision) REFERENCES memory_versions(workspace_id,actor_id,id,version)
) STRICT;
CREATE INDEX memory_dependents ON memory_links(workspace_id,actor_id,target,revision);
CREATE INDEX memory_activity ON memory_versions(workspace_id,actor_id,recorded DESC);
`;

// The ledger and both directions must agree, even on first open of an imported archive.
export const checksum=(...values:unknown[])=>createHash('sha256').update(JSON.stringify(values)).digest('hex');
export const outcomeMarker=(w:string,a:string,o:Outcome)=>checksum(w,a,'outcome',o.kind,o.taskId,o.record,o.version);
export function restrictedOutcome(db:DatabaseSync,w:string,a:string,o:Outcome){
 return !!db.prepare(`SELECT 1 FROM memory_versions v,json_each(v.data,'$.markers') m
  WHERE workspace_id=? AND actor_id=? AND json_extract(v.data,'$.blocked') IS NOT NULL
  AND m.value=? AND NOT EXISTS (SELECT 1 FROM memory_versions n WHERE n.workspace_id=v.workspace_id
  AND n.actor_id=v.actor_id AND n.id=v.id AND n.version>v.version) LIMIT 1`).get(w,a,outcomeMarker(w,a,o));
}
export function validMemory(db:DatabaseSync){
 for(const row of db.prepare('SELECT * FROM memory_versions').iterate()){
  if(row.checksum!==checksum(row.workspace_id,row.actor_id,row.id,row.version,row.operation_id,row.recorded,row.data))return false;
 }
 return !db.prepare(`SELECT 1 FROM memory_versions v LEFT JOIN root_operations r ON v.operation_id=r.id
 WHERE r.workspace_id IS NOT v.workspace_id OR r.actor_id IS NOT v.actor_id
 OR json_extract(r.result_json,'$.contract') IS NOT 'aurora.memory/1'
 OR json_extract(r.result_json,'$.operationId') IS NOT v.operation_id
 OR (v.version>1 AND NOT EXISTS(SELECT 1 FROM memory_versions p WHERE p.workspace_id=v.workspace_id AND
 p.actor_id=v.actor_id AND p.id=v.id AND p.version=v.version-1))
 OR (SELECT count(*) FROM memory_links l WHERE l.workspace_id=v.workspace_id AND l.actor_id=v.actor_id
 AND l.id=v.id AND l.version=v.version) IS NOT json_array_length(v.data,'$.links')
 OR EXISTS(SELECT 1 FROM json_each(v.data,'$.links') j WHERE NOT EXISTS(
 SELECT 1 FROM memory_links l WHERE l.workspace_id=v.workspace_id AND l.actor_id=v.actor_id AND l.id=v.id AND
 l.version=v.version AND l.target=json_extract(j.value,'$.id') AND l.revision=json_extract(j.value,'$.version')
 AND l.relation=json_extract(j.value,'$.relation') AND l.part=json_extract(j.value,'$.part'))) LIMIT 1`).get()
 &&!db.prepare(`SELECT 1 FROM root_operations r WHERE json_extract(result_json,'$.contract')='aurora.memory/1'
 AND NOT EXISTS(SELECT 1 FROM memory_versions v WHERE v.operation_id=r.id) LIMIT 1`).get();
}
