import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ROOT_SCHEMA, WORKSPACE_SCHEMA } from '../../src/server/root-schema.ts';
import { openWorkspaceStore } from '../../src/server/storage.ts';

test('I02: recognized I01 schema2 upgrades without rewriting roots, old events or receipts', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aurora-v2-upgrade-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'aurora.sqlite'), workspaceId = randomUUID(), id = randomUUID(), op = randomUUID();
  const db = new DatabaseSync(path);
  db.exec(WORKSPACE_SCHEMA); db.exec(ROOT_SCHEMA);
  db.exec('PRAGMA application_id=1096110657; PRAGMA user_version=2; PRAGMA foreign_keys=ON');
  const time = '2026-12-05T00:00:00.000Z';
  db.prepare('INSERT INTO workspaces VALUES(1,?,?,?)').run(workspaceId, '合成原workspace', time);
  db.prepare(`INSERT INTO cases (id,workspace_id,code,name,creator_id,creator_name,revision,created_at,updated_at,background,expected_outcome,priority,status,round)
    VALUES (?,?,?,?,?,?,1,?,?,?,?,'normal','active',1)`).run(id, workspaceId, 'C-000001', '原Case', 'synthetic', '合成操作者', time, time, '原背景', '原预期');
  db.prepare('INSERT INTO root_operations VALUES (?,?,?,?,?,?)').run(op, workspaceId, 'synthetic', '0'.repeat(64), '{"original":true}', time);
  db.prepare('INSERT INTO root_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(), workspaceId, 'case', id, id, null, null, 1, 'created', 'synthetic', '合成操作者', op, '{"name":{"before":null,"after":"原Case"}}', time);
  db.prepare('INSERT INTO root_counters VALUES (?,?,?)').run(workspaceId, 'case', 1);
  const tables = ['cases', 'root_events', 'root_operations', 'root_counters'];
  const before = Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT * FROM ${table}`).all()]));
  db.close();
  const store = openWorkspaceStore(dir); t.after(() => store.close());
  assert.equal(store.workspace.id, workspaceId);
  const upgraded = new DatabaseSync(path, { readOnly: true }); t.after(() => upgraded.close());
  assert.equal(upgraded.prepare('PRAGMA user_version').get()?.user_version, 10);
  for (const table of tables) assert.deepEqual(upgraded.prepare(`SELECT * FROM ${table}`).all(), before[table]);
  const c = store.forActor({ kind: 'local', id: 'synthetic', name: '合成操作者' });
  assert.equal(c.createCase({ workspaceId, operationId: randomUUID(), name: '新Case' }).code, 'C-000002');
  const p = c.createProject({ workspaceId, operationId: randomUUID(), name: '新Project', caseId: id });
  assert.equal(p.round, 1);
});
