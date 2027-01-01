import { hasExpectedSchema } from '../../src/server/root-schema.ts';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openWorkspaceStore } from '../../src/server/storage.ts';

function isolated(t: { after(fn: () => void): void }): string {
  const directory = mkdtempSync(join(tmpdir(), 'aurora-storage-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function digest(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

test('bootstrap persists one workspace and no business seed across reopen', (t) => {
  const dataDir = join(isolated(t), 'new-aurora');
  const first = openWorkspaceStore(dataDir);
  const original = { ...first.workspace };
  first.close();
  const reopened = openWorkspaceStore(dataDir);
  t.after(() => reopened.close());
  assert.deepEqual(reopened.workspace, original, 'workspace identity and creation time must survive a restart');
  const database = new DatabaseSync(join(dataDir, 'aurora.sqlite'), { readOnly: true });
  try {
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 38);
    assert.deepEqual(database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name), ['acceptance_events','agent_mail_records','assistant_preferences','assistant_threads','assistant_turns','assistant_usage','brief_documents','brief_draft_materials','brief_drafts','brief_events','brief_version_materials','brief_versions','case_goal_relations','case_material_references','case_material_versions','case_plan_agreements','case_plan_events','case_plan_materials','case_plan_records','case_plan_versions','case_record_counters', 'case_record_events','case_record_materials', 'case_record_versions', 'case_records', 'case_strategies','case_strategy_versions','case_summary_selections','case_task_reference_events', 'cases', 'cloud_catalogues','cloud_connections','cloud_knowledge','collaboration_events', 'collaboration_facts', 'collaboration_heads', 'collaboration_request_events', 'collaboration_requests', 'content_intents', 'cp_events', 'deliveries', 'delivery_events', 'delivery_gaps', 'delivery_material_receipts', 'delivery_materials', 'delivery_reviews','delivery_versions', 'gap_communications','gap_responses','goal_definition_details','goal_definition_sources','goal_definitions','goal_record_sources','goal_records', 'goals', 'gsa_bindings', 'gsa_conflicts', 'gsa_decisions', 'gsa_drafts', 'gsa_intents', 'gsa_revisions', 'handoff_contents', 'handoffs', 'knowledge_assets', 'knowledge_management_events', 'knowledge_outbound_events', 'knowledge_package_intents', 'knowledge_package_sources', 'knowledge_reception_intents', 'knowledge_reception_mappings', 'knowledge_reception_steps', 'knowledge_reception_writes', 'knowledge_version_business_materials','knowledge_version_files', 'knowledge_version_package_sources', 'knowledge_version_sources', 'knowledge_versions', 'local_settings', 'market_intents', 'market_receipts', 'memory_links', 'memory_versions', 'model_checks', 'model_settings', 'professional_review_sources','project_record_events', 'project_record_versions', 'project_records', 'projects', 'retired_project_sources','review_opinions','root_closures', 'root_counters', 'root_events', 'root_operations', 'root_reopens', 'stored_contents', 'task_agreement_refs', 'task_case_agreement_refs','task_decision_refs', 'task_events', 'task_origins','task_self_completions','task_strategy_links', 'tasks', 'workspace_settings', 'workspaces']);
    assert.equal(database.prepare('SELECT count(*) AS count FROM workspaces').get()?.count, 1);
    for (const table of ['gsa_bindings','gsa_conflicts','gsa_decisions','gsa_drafts','gsa_intents','gsa_revisions','memory_links','memory_versions','agent_mail_records','market_intents','market_receipts','cloud_catalogues','cloud_knowledge','cloud_connections','assistant_preferences','assistant_threads','assistant_turns','assistant_usage','model_checks','model_settings','local_settings','case_material_references','case_material_versions','case_plan_materials','case_record_materials','knowledge_version_business_materials','goal_definition_details','goal_definition_sources','goal_record_sources','goal_records','knowledge_package_sources','knowledge_reception_intents','knowledge_reception_mappings','knowledge_reception_steps','knowledge_reception_writes','knowledge_version_package_sources','knowledge_assets','knowledge_version_files','knowledge_version_sources','knowledge_versions','task_self_completions','case_strategies','case_strategy_versions','case_task_reference_events','task_strategy_links','goals','goal_definitions','case_goal_relations','collaboration_events','collaboration_facts','collaboration_heads','collaboration_request_events','collaboration_requests','handoffs','handoff_contents','content_intents','stored_contents','brief_documents','brief_draft_materials','brief_drafts','brief_events','brief_version_materials','brief_versions','task_origins','task_decision_refs','task_agreement_refs','task_events','project_records', 'project_record_versions', 'project_record_events', 'case_records', 'case_record_versions', 'case_summary_selections', 'case_record_counters', 'case_record_events']) {
      assert.equal(database.prepare(`SELECT count(*) n FROM ${table}`).get()?.n, 0, 'new Case records must start empty');
    }
  } finally {
    database.close();
  }
  assert.deepEqual(readdirSync(dataDir).filter((name) => name !== 'aurora.sqlite').sort(), ['contents', 'derived', 'native', 'staging']);
});

test('unsupported schema is rejected without modifying the existing database', (t) => {
  const dataDir = join(isolated(t), 'aurora');
  openWorkspaceStore(dataDir).close();
  const path = join(dataDir, 'aurora.sqlite');
  const database = new DatabaseSync(path);
  database.exec('PRAGMA user_version = 99');
  database.close();
  const before = digest(path);
  assert.throws(() => openWorkspaceStore(dataDir), /schema version/i);
  assert.equal(digest(path), before);
});

test('corrupt and foreign databases are rejected in place', (t) => {
  const root = isolated(t);
  const corrupt = join(root, 'corrupt');
  mkdirSync(corrupt);
  const corruptPath = join(corrupt, 'aurora.sqlite');
  writeFileSync(corruptPath, 'private pre-existing bytes');
  const corruptBefore = digest(corruptPath);
  assert.throws(() => openWorkspaceStore(corrupt), /storage|database/i);
  assert.equal(digest(corruptPath), corruptBefore);

  const foreign = join(root, 'foreign');
  mkdirSync(foreign);
  const foreignPath = join(foreign, 'aurora.sqlite');
  const database = new DatabaseSync(foreignPath);
  database.exec('CREATE TABLE private_records (value TEXT); INSERT INTO private_records VALUES (\'keep\')');
  database.close();
  const foreignBefore = digest(foreignPath);
  assert.throws(() => openWorkspaceStore(foreign), /storage|database|schema/i);
  assert.equal(digest(foreignPath), foreignBefore);
});

test('invalid directory and symlink paths preserve their original targets', (t) => {
  const root = isolated(t);
  const file = join(root, 'existing-file');
  writeFileSync(file, 'keep directory error evidence');
  assert.throws(() => openWorkspaceStore(file));
  assert.equal(readFileSync(file, 'utf8'), 'keep directory error evidence');

  const target = join(root, 'untouched');
  mkdirSync(target);
  const linked = join(root, 'linked');
  symlinkSync(target, linked);
  assert.throws(() => openWorkspaceStore(linked), /storage|directory|symbolic/i);
  assert.deepEqual(readdirSync(target), []);
});

test('normal close is idempotent and does not read sibling legacy data', (t) => {
  const root = isolated(t);
  const legacy = join(root, '.optracall');
  mkdirSync(legacy);
  writeFileSync(join(legacy, 'old.json'), '{ invalid legacy data');
  const store = openWorkspaceStore(join(root, 'aurora'));
  store.close();
  assert.doesNotThrow(() => store.close());
  assert.equal(readFileSync(join(legacy, 'old.json'), 'utf8'), '{ invalid legacy data');
});

test('invalid workspace metadata and missing singleton are not silently rebuilt', (t) => {
  const root = isolated(t);
  for (const mutation of ['DELETE FROM workspaces', "UPDATE workspaces SET created_at = 'unknown'"]) {
    const dataDir = join(root, mutation.startsWith('DELETE') ? 'missing' : 'invalid');
    openWorkspaceStore(dataDir).close();
    const path = join(dataDir, 'aurora.sqlite');
    const database = new DatabaseSync(path);
    database.exec('PRAGMA foreign_keys=OFF'); // Deliberately corrupt the isolated copy, bypassing the new valid FK.
    database.exec(mutation);
    database.close();
    const before = digest(path);
    assert.throws(() => openWorkspaceStore(dataDir), mutation.startsWith('DELETE') ? /integrity/i : /metadata/i);
    assert.equal(digest(path), before);
  }
});

test('reserved file directories and database symbolic links cannot redirect writes', (t) => {
  const root = isolated(t);
  const outside = join(root, 'outside');
  mkdirSync(outside);
  const dataDir = join(root, 'aurora');
  mkdirSync(dataDir);
  symlinkSync(outside, join(dataDir, 'contents'));
  assert.throws(() => openWorkspaceStore(dataDir), /directories|symbolic/i);
  assert.deepEqual(readdirSync(outside), []);
  assert.deepEqual(readdirSync(dataDir), ['contents']);

  const databaseDir = join(root, 'linked-database');
  mkdirSync(databaseDir);
  const original = join(outside, 'original-file');
  writeFileSync(original, 'do not replace');
  symlinkSync(original, join(databaseDir, 'aurora.sqlite'));
  assert.throws(() => openWorkspaceStore(databaseDir), /regular storage file/i);
  assert.equal(readFileSync(original, 'utf8'), 'do not replace');
});

test('a foreign hot rollback journal is rejected without recovery or any byte changes', (t) => {
  const dataDir = join(isolated(t), 'foreign-interrupted-transaction');
  mkdirSync(dataDir);
  const databasePath = join(dataDir, 'aurora.sqlite');
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { DatabaseSync } from 'node:sqlite';
    const database = new DatabaseSync(process.argv[1]);
    database.exec('PRAGMA journal_mode = DELETE; PRAGMA cache_size = 10; CREATE TABLE private_records (value TEXT); BEGIN IMMEDIATE');
    const insert = database.prepare('INSERT INTO private_records VALUES (?)');
    for (let index = 0; index < 2000; index += 1) insert.run(('synthetic-' + index).padEnd(3000, 'x'));
    database.exec("COMMIT; BEGIN IMMEDIATE; UPDATE private_records SET value = 'uncommitted-' || value");
    process.kill(process.pid, 'SIGKILL');
  `, databasePath], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(child.error, undefined, child.error?.message);
  assert.equal(child.signal, 'SIGKILL', child.stderr);
  const journalPath = `${databasePath}-journal`;
  const databaseBefore = readFileSync(databasePath);
  const journalBefore = readFileSync(journalPath);
  assert.ok(journalBefore.length > 512, 'the interrupted transaction must leave a real rollback journal');
  assert.deepEqual(journalBefore.subarray(0, 8), Buffer.from('d9d505f920a163d7', 'hex'), 'journal must have the hot-journal header');
  const filesBefore = readdirSync(dataDir).sort();

  assert.throws(() => openWorkspaceStore(dataDir), /storage|schema|recovery/i);
  assert.ok(readFileSync(databasePath).equals(databaseBefore), 'rejection must not recover the foreign database');
  assert.deepEqual(readdirSync(dataDir).sort(), filesBefore, 'rejection must preserve the journal and create no storage directories');
  assert.ok(readFileSync(journalPath).equals(journalBefore), 'rejection must preserve every journal byte');
});

test('each pending SQLite sidecar blocks opening and is preserved, including orphan sidecars', (t) => {
  const root = isolated(t);
  for (const suffix of ['-journal', '-wal', '-shm']) {
    const dataDir = join(root, suffix.slice(1));
    openWorkspaceStore(dataDir).close();
    const databasePath = join(dataDir, 'aurora.sqlite');
    const sidecarPath = `${databasePath}${suffix}`;
    const databaseBefore = readFileSync(databasePath);
    writeFileSync(sidecarPath, `synthetic pending ${suffix}`);
    const sidecarBefore = readFileSync(sidecarPath);
    assert.throws(() => openWorkspaceStore(dataDir), /recovery|sidecar/i);
    assert.deepEqual(readFileSync(databasePath), databaseBefore);
    assert.deepEqual(readFileSync(sidecarPath), sidecarBefore);
  }
  const orphanDir = join(root, 'orphan');
  mkdirSync(orphanDir);
  writeFileSync(join(orphanDir, 'aurora.sqlite-wal'), 'keep orphaned transaction evidence');
  assert.throws(() => openWorkspaceStore(orphanDir), /recovery|sidecar/i);
  assert.deepEqual(readdirSync(orphanDir), ['aurora.sqlite-wal']);
});

test('a symbolic-link ancestor is rejected before creating any target directories or files', (t) => {
  const root = isolated(t);
  const target = join(root, 'target');
  mkdirSync(target);
  const link = join(root, 'ancestor-link');
  symlinkSync(target, link);
  assert.throws(() => openWorkspaceStore(join(link, 'new-parent', 'aurora')), /directories|symbolic/i);
  assert.deepEqual(readdirSync(target), [], 'the symlink target must remain completely untouched');
});

test('Agent Mail adds an empty owner-scoped table to schema 33, preserving the previous receipt and migration backup', t => {
  const dir = isolated(t);
  const store = openWorkspaceStore(dir);
  const actor = {kind: 'local' as const, id: 'local:715', name: '合成用户'};
  const input = {workspaceId: store.workspace.id, operationId: randomUUID(), name: '原任务资料'};
  const original = store.forActor(actor).createCase(input);
  store.close();
  const path = join(dir, 'aurora.sqlite');
  const source = new DatabaseSync(path);
  source.exec('DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links;DROP TABLE memory_versions;DROP TABLE IF EXISTS assistant_preferences;DROP TABLE IF EXISTS assistant_usage;DROP TABLE IF EXISTS agent_mail_records; PRAGMA user_version=33;');
  assert.ok(hasExpectedSchema(source, 33));
  source.close();

  const migrated = openWorkspaceStore(dir);
  try {
    assert.deepEqual(migrated.forActor(actor).operationResult(input.workspaceId, input.operationId), original);
  } finally { migrated.close(); }
  const check = new DatabaseSync(path, {readOnly: true});
  try {
    assert.equal(check.prepare('PRAGMA user_version').get()!.user_version, 38);
    assert.ok(hasExpectedSchema(check, 38));
    assert.equal(check.prepare('SELECT count(*) n FROM agent_mail_records').get()!.n, 0);
    assert.deepEqual(check.prepare("PRAGMA index_info('agent_mail_by_task')").all().map(r=>r.name), ['workspace_id','actor','task_id','kind']);
    assert.deepEqual(check.prepare('PRAGMA foreign_key_check').all(), []);
  } finally { check.close(); }
  const backup = readdirSync(join(dir,'backups')).find(n => n.startsWith('case-transfer-schema33-') && !n.endsWith('.partial'));
  assert.ok(backup);
  const before = new DatabaseSync(join(dir,'backups',backup,'aurora.sqlite'), {readOnly:true});
  try {
    assert.ok(hasExpectedSchema(before, 33));
    assert.deepEqual(JSON.parse(String(before.prepare('SELECT result_json FROM root_operations WHERE id=?').get(input.operationId)!.result_json)), original);
  } finally { before.close(); }
});

test('04 interrupted 36 to 37 migration preserves the old database and its rollback copy',t=>{
 const dir=isolated(t),file=join(dir,'aurora.sqlite'),store=openWorkspaceStore(dir);
 const actor={kind:'local' as const,id:'local:931',name:'本人'},workspaceId=store.workspace.id;
 const operation={workspaceId,operationId:randomUUID(),name:'保留原案'};
 const original=store.forActor(actor).createCase(operation);store.close();
 const old=new DatabaseSync(file);
 old.exec('DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;PRAGMA user_version=36');
 assert(hasExpectedSchema(old,36));old.close();
 const exec=DatabaseSync.prototype.exec;
 let injected=false;
 DatabaseSync.prototype.exec=function(sql:string){
  if(!injected&&this.location()!==null&&sql.includes('CREATE TABLE gsa_revisions')){
   injected=true;Reflect.apply(exec,this,[sql.slice(0,sql.indexOf('CREATE TABLE gsa_revisions'))]);
   throw Error('synthetic revision migration fault');
  }
  return Reflect.apply(exec,this,[sql]);
 };
 try{assert.throws(()=>openWorkspaceStore(dir),/Unable to initialize/);}finally{DatabaseSync.prototype.exec=exec;}
 assert(injected);
 const rollback=readdirSync(join(dir,'backups')).find(f=>f.startsWith('case-transfer-schema36-')&&!f.endsWith('partial'));
 assert(rollback);
 for(const path of [file,join(dir,'backups',rollback,'aurora.sqlite')]){
  const db=new DatabaseSync(path,{readOnly:true});
  try{
   assert.equal(db.prepare('PRAGMA user_version').get()!.user_version,36);assert(hasExpectedSchema(db,36));
   assert.equal(db.prepare('SELECT name FROM cases WHERE id=?').get(original.id)?.name,original.name);
   assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  }finally{db.close();}
 }
 const next=openWorkspaceStore(dir);t.after(()=>next.close());
 assert.deepEqual(next.forActor(actor).createCase(operation),original);
 const upgraded=new DatabaseSync(file,{readOnly:true});
 try{assert(hasExpectedSchema(upgraded,38));assert(!hasExpectedSchema(upgraded,36));}finally{upgraded.close();}
});
