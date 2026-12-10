import {historicalProject} from '../fixtures/historical-project.ts';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { CASE_PROJECT_SCHEMA, ROOT_SCHEMA, WORKSPACE_SCHEMA } from '../../src/server/root-schema.ts';
import { createRootCommands } from '../../src/server/root-commands.ts';
import { openWorkspaceStore } from '../../src/server/storage.ts';

test('I02B: recognized v3 upgrades additively without rewriting existing roots, CP events, receipts or workspace', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aurora-v3-record-upgrade-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'aurora.sqlite'), w = randomUUID(), actor = { kind: 'local' as const, id: 'synthetic', name: '合成旧数据记录人' };
  const db = new DatabaseSync(path);
  db.exec(WORKSPACE_SCHEMA); db.exec(ROOT_SCHEMA); db.exec(CASE_PROJECT_SCHEMA);
  db.exec('PRAGMA application_id=1096110657; PRAGMA user_version=3; PRAGMA foreign_keys=ON');
  db.prepare('INSERT INTO workspaces VALUES (1,?,?,?)').run(w, '合成原workspace', '2026-12-04T00:00:00.000Z');
  // Only unchanged pre-record root commands are used to populate the exact old DDL.
  const old = createRootCommands(db, w, actor);
  const a = old.createCase({ workspaceId: w, operationId: randomUUID(), name: '原Case' });
  const p = historicalProject(db,w,a.id,actor,{name:'原项目'});
  // Seed a genuine old-shape Task without invoking the new Task context service.
  const taskId=randomUUID(),operationId=randomUUID(),time='2026-12-04T01:00:00.000Z';
  db.exec('BEGIN IMMEDIATE');
  db.prepare(`INSERT INTO tasks (id,workspace_id,code,name,creator_id,creator_name,owner_json,revision,created_at,updated_at,case_id,project_id,summary,purpose,priority,status)
    VALUES (?,?,?,?,?,?,?,1,?,?,?,?,?,?,'normal','draft')`).run(taskId,w,'T-000001','原直属/项目Task',actor.id,actor.name,JSON.stringify(actor),time,time,a.id,p.id,'原摘要','');
  db.prepare('INSERT INTO root_counters VALUES (?,?,1)').run(w,'task');
  db.prepare('INSERT INTO root_operations VALUES (?,?,?,?,?,?)').run(operationId,w,actor.id,'0'.repeat(64),JSON.stringify({originalTask:taskId}),time);
  db.prepare('INSERT INTO root_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'task',taskId,a.id,p.id,taskId,1,'created',actor.id,actor.name,operationId,JSON.stringify({name:{before:null,after:'原直属/项目Task'}}),time);
  db.exec('COMMIT');
  old.update('case', { workspaceId: w, operationId: randomUUID(), id: a.id, expectedRevision: 1, background: '原背景' });
  const tables = ['workspaces', 'cases', 'projects', 'tasks', 'root_events', 'root_operations', 'root_counters', 'cp_events', 'root_closures', 'root_reopens'];
  const before = Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT * FROM ${table}`).all()])); db.close();
  const store = openWorkspaceStore(dir); t.after(() => store.close());
  const after = new DatabaseSync(path, { readOnly: true }); t.after(() => after.close());
  assert.equal(after.prepare('PRAGMA user_version').get()?.user_version, 15);
  for (const table of tables) assert.deepEqual(after.prepare(`SELECT * FROM ${table}`).all(), before[table]);
  assert.equal(store.workspace.id, w); assert.equal(store.forActor(actor).caseRecords.view(w, a.id).records.length, 0);
});
