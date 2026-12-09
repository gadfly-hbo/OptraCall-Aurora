import {DatabaseSync} from 'node:sqlite';import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';import {join,dirname} from 'node:path';
import {WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA,hasExpectedSchema} from '../../src/server/root-schema.ts';
import {CASE_RECORD_SCHEMA} from '../../src/server/case-record-schema.ts';import {PROJECT_RECORD_SCHEMA} from '../../src/server/project-record-schema.ts';import {TASK_SCHEMA} from '../../src/server/task-schema.ts';import {BRIEF_SCHEMA} from '../../src/server/brief-schema.ts';import {CONTENT_SCHEMA} from '../../src/server/content-schema.ts';import {COLLABORATION_SCHEMA} from '../../src/server/collaboration-schema.ts';import {migrateTaskAlignmentSchema} from '../../src/server/task-alignment-schema.ts';
export const legacyV10=JSON.parse(readFileSync(new URL('./aurora-v10-case-transfer.json',import.meta.url),'utf8'));
/** Frozen synthetic rows authored by the actual pre-retirement v10 Host. No
 * production legacy-write mode: only this fixture helper loads its fixed rows. */
export function installLegacyV10(dir:string,version=10):void {
 mkdirSync(dir,{recursive:true});const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 try{if(version<2||version>10)throw Error('Unsupported historical fixture version');db.exec(WORKSPACE_SCHEMA);for(const [v,ddl] of [[2,ROOT_SCHEMA],[3,CASE_PROJECT_SCHEMA],[4,CASE_RECORD_SCHEMA],[5,PROJECT_RECORD_SCHEMA],[6,TASK_SCHEMA],[7,BRIEF_SCHEMA],[8,CONTENT_SCHEMA],[9,COLLABORATION_SCHEMA]] as const)if(version>=v)db.exec(ddl);db.exec('PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE');if(version>=10)migrateTaskAlignmentSchema(db);db.exec('COMMIT');
  const triggers=db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger'").all();db.exec('BEGIN IMMEDIATE');for(const t of triggers)db.exec(`DROP TRIGGER "${t.name}"`);
  for(const [table,rows]of Object.entries(legacyV10.tables) as [string,Record<string,string|number|null>[]][]){if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table))continue;const accepted=db.prepare(`PRAGMA table_info("${table}")`).all().map(c=>String(c.name));for(const row of rows){const columns=Object.keys(row).filter(k=>accepted.includes(k));db.prepare(`INSERT INTO "${table}" (${columns.map(k=>'"'+k+'"').join(',')}) VALUES (${columns.map(()=>'?').join(',')})`).run(...columns.map(k=>row[k]!));}}
  for(const t of triggers)db.exec(String(t.sql));db.exec(`PRAGMA application_id=1096110657;PRAGMA user_version=${version};COMMIT;PRAGMA foreign_keys=ON`);
  if(!hasExpectedSchema(db,version)||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Invalid immutable v10 fixture');
 }finally{db.close();}
 for(const n of ['contents','staging','native','derived'])mkdirSync(join(dir,n),{recursive:true});for(const f of legacyV10.files){const p=join(dir,f.path);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,Buffer.from(f.base64,'base64'));}
}
