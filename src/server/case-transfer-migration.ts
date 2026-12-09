import type {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {CASE_PLANNING_SCHEMA} from './case-planning-schema.ts';
/** Every pre-existing typed row is hashed in PK order without parsing JSON. */
export function historicalDigests(db:DatabaseSync):Record<string,string>{
 const result:Record<string,string>={};for(const row of db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name").all()){
  const name=String(row.name),quoted='"'+name.replaceAll('"','""')+'"',pk=db.prepare(`PRAGMA table_info(${quoted})`).all().filter(c=>Number(c.pk)>0).sort((a,b)=>Number(a.pk)-Number(b.pk)).map(c=>'"'+String(c.name)+'"');
  if(!pk.length)throw Error('Missing stable migration identity');const hash=createHash('sha256'),s=db.prepare(`SELECT * FROM ${quoted} ORDER BY ${pk.join(',')}`);s.setReadBigInts(true);
  for(const value of s.iterate())hash.update(JSON.stringify(Object.entries(value).map(([k,v])=>[k,typeof v==='bigint'?['integer',v.toString()]:v instanceof Uint8Array?['blob',Buffer.from(v).toString('hex')]:[typeof v,v]]))+'\n');result[name]=hash.digest('hex');
 }return result;
}
export function migrateCaseTransfer(db:DatabaseSync):void {
 if(!db.isTransaction)throw Error('Case transfer needs the existing locked transaction');const before=historicalDigests(db);
 db.exec(CASE_PLANNING_SCHEMA);
 const source=db.prepare('INSERT INTO retired_project_sources VALUES(?,?,?,?)');
 for(const row of db.prepare('SELECT * FROM projects ORDER BY workspace_id,id').all())source.run(row.workspace_id!,row.case_id!,row.id!,JSON.stringify(row));
 db.exec(`INSERT INTO case_plan_records SELECT id,workspace_id,case_id,kind,project_id FROM project_records;
 INSERT INTO case_plan_versions SELECT v.workspace_id,r.case_id,v.record_id,v.version,NULL,v.name,v.due_date,v.content,v.state,v.action,v.actor_id,v.actor_name,v.recorded_at,v.reason,'[]',v.version,v.round FROM project_record_versions v JOIN project_records r ON r.workspace_id=v.workspace_id AND r.project_id=v.project_id AND r.id=v.record_id;
 INSERT INTO case_plan_agreements SELECT workspace_id,case_id,MIN(id) FROM case_plan_records WHERE kind='agreement' GROUP BY workspace_id,case_id HAVING COUNT(*)=1;`);
 const after=historicalDigests(db);for(const [name,digest] of Object.entries(before))if(after[name]!==digest)throw Error('Case transfer changed historical data');
 if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Case transfer reference validation failed');
}
