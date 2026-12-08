import {createHash} from 'node:crypto';
import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';

/** v9 definitions remain the authority for every historical schema signature.
 * Only these tables need rebuilding to separate Task identity from its mutable,
 * optional first Case binding. Occurrence-time/source columns keep their values. */
const rebuiltTables=['tasks','root_events','task_origins','task_decision_refs','task_agreement_refs','task_events','brief_documents','brief_drafts','brief_events','handoffs','collaboration_events'] as const;
const nullableCase=new Set<string>(rebuiltTables.filter(name=>!['task_decision_refs','task_agreement_refs'].includes(name)));
const identifier=(name:string)=>`"${name.replaceAll('"','""')}"`;
interface Definition {type:string;name:string;tbl_name:string;sql:string}

function tableDefinition(name:string,sql:string):string {
 let next=nullableCase.has(name)?sql.replace(/case_id TEXT NOT NULL/u,'case_id TEXT'):sql;
 next=next.replace(/FOREIGN KEY\(workspace_id,\s*case_id,\s*(task_id|followup_of)\) REFERENCES tasks\(workspace_id,\s*case_id,\s*id\)/gu,
  'FOREIGN KEY(workspace_id,$1) REFERENCES tasks(workspace_id,id)');
 const constraints:string[]=[];
 if(name!=='tasks'&&!/FOREIGN KEY\(workspace_id,\s*case_id\) REFERENCES cases\(/u.test(next))constraints.push('FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT');
 // Composite FKs skip a row if any child column is NULL. Never let that hide a
 // missing Project or a Project without its occurrence-time Case.
 if(/\bproject_id TEXT/u.test(next))constraints.push('CHECK(project_id IS NULL OR case_id IS NOT NULL)');
 if(name==='root_events'){
  const old=/CHECK\(\(kind='case'[\s\S]*?\(kind='task' AND subject_id=task_id\)\),/u;
  if(!old.test(next))throw Error('Unexpected v9 root event constraint.');
  next=next.replace(old,`CHECK((kind='case' AND case_id IS NOT NULL AND subject_id=case_id AND project_id IS NULL AND task_id IS NULL)
    OR (kind='project' AND case_id IS NOT NULL AND project_id IS NOT NULL AND subject_id=project_id AND task_id IS NULL)
    OR (kind='task' AND task_id IS NOT NULL AND subject_id=task_id)),`);
 }
 return next.replace(/\) STRICT$/u,`,\n ${constraints.join(',\n ')}\n) STRICT`).replace(/,\s*\n\s*\n\) STRICT$/u,'\n) STRICT');
}

function encoded(value:SQLOutputValue):unknown {
 if(typeof value==='bigint')return ['integer',value.toString()];
 if(value instanceof Uint8Array)return ['blob',Buffer.from(value).toString('hex')];
 return [value===null?'null':typeof value,value];
}
/** Hash typed values in stable primary-key order, never parsed/re-serialized JSON. */
function dataDigests(db:DatabaseSync):Map<string,string>{
 const result=new Map<string,string>();
 for(const row of db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name").all()){
  const name=String(row.name),columns=db.prepare(`PRAGMA table_info(${identifier(name)})`).all();
  const primary=columns.filter(c=>Number(c.pk)>0).sort((a,b)=>Number(a.pk)-Number(b.pk)).map(c=>identifier(String(c.name)));
  if(!primary.length)throw Error('Migration requires a stable table identity.');
  const hash=createHash('sha256').update(JSON.stringify(columns.map(c=>c.name))),statement=db.prepare(`SELECT * FROM main.${identifier(name)} ORDER BY ${primary.join(',')}`);statement.setReadBigInts(true);
  for(const value of statement.iterate())hash.update(JSON.stringify(Object.values(value).map(encoded))+'\n');
  result.set(name,hash.digest('hex'));
 }
 return result;
}

/** Caller must verify the exact v9 schema and integrity under its write lock.
 * FK disabling belongs OUTSIDE the transaction; all DDL/data changes here stay
 * in that one transaction. TEMP copies preserve rows without rewriting refs or
 * invoking business/history triggers. No table rename can retarget old FKs. */
export function migrateTaskAlignmentSchema(db:DatabaseSync):void {
 if(!db.isTransaction||db.prepare('PRAGMA foreign_keys').get()!.foreign_keys!==0)throw Error('Task migration requires a locked transaction with FK enforcement suspended.');
 const definitions=db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*' ORDER BY type,name").all() as unknown as Definition[];
 const changed=new Set<string>(rebuiltTables),before=dataDigests(db);
 for(const name of rebuiltTables){
  if(!definitions.some(d=>d.type==='table'&&d.name===name))throw Error('Missing v9 Task migration table.');
  db.exec(`CREATE TEMP TABLE ${identifier('task_align_saved_'+name)} AS SELECT * FROM main.${identifier(name)}`);
 }
 for(const name of rebuiltTables)db.exec(`DROP TABLE ${identifier(name)}`);
 for(const name of rebuiltTables){const original=definitions.find(d=>d.type==='table'&&d.name===name)!;db.exec(tableDefinition(name,original.sql));}
 for(const name of rebuiltTables){
  const columns=db.prepare(`PRAGMA table_info(${identifier(name)})`).all().map(c=>identifier(String(c.name))).join(',');
  db.exec(`INSERT INTO main.${identifier(name)} (${columns}) SELECT ${columns} FROM temp.${identifier('task_align_saved_'+name)}`);
 }
 for(const d of definitions){
  if(!changed.has(d.tbl_name)||d.type==='table')continue;
  const sql=d.name==='tasks_identity'?d.sql.replace(/,case_id ON tasks/u,' ON tasks'):d.sql;db.exec(sql);
 }
 db.exec(`CREATE TRIGGER tasks_primary_case BEFORE UPDATE OF case_id ON tasks
 WHEN OLD.case_id IS NOT NULL OR NEW.case_id IS NULL
 BEGIN SELECT RAISE(ABORT,'immutable Task primary Case'); END;`);
 // Exact sources retain their own Case/Project FKs; a NEW selection must still
 // belong to the Task's current Case. Existing selections are never rewritten.
 for(const name of ['task_decision_refs','task_agreement_refs'])db.exec(`CREATE TRIGGER ${name}_task_case BEFORE INSERT ON ${name}
 WHEN NOT EXISTS(SELECT 1 FROM tasks WHERE workspace_id=NEW.workspace_id AND id=NEW.task_id AND case_id=NEW.case_id)
 BEGIN SELECT RAISE(ABORT,'invalid Task source Case'); END;`);
 const after=dataDigests(db);
 if(before.size!==after.size||[...before].some(([name,digest])=>after.get(name)!==digest))throw Error('Task migration changed existing data.');
 if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Task migration failed foreign key validation.');
 for(const name of rebuiltTables)db.exec(`DROP TABLE temp.${identifier('task_align_saved_'+name)}`);
}
