import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openWorkspaceStore } from '../../src/server/storage.ts';
import { createRootCommands, RootCommandError } from '../../src/server/root-commands.ts';
import type { CreateTaskInput, LocalActor, RootKind } from '../../src/shared/root-contracts.ts';

const actor: LocalActor = { kind: 'local', id: 'synthetic-operator', name: '合成操作者' };
function setup(t: { after(fn: () => void): void }) {
  const dataDir = mkdtempSync(join(tmpdir(), 'aurora-i01-command-'));
  const store = openWorkspaceStore(dataDir);
  t.after(() => { store.close(); rmSync(dataDir, { recursive: true, force: true }); });
  const commands = store.forActor(actor);
  return { dataDir, store, commands, workspaceId: store.workspace.id,
    input: (name = '合成事项') => ({ workspaceId: store.workspace.id, operationId: randomUUID(), name }) };
}
function code(expected: string) { return (error: unknown) => error instanceof RootCommandError && error.code === expected; }

test('roots have independent identity/numbering and Case-direct or optional-Project tasks without model/session', t => {
  const { commands: c, workspaceId: w, input } = setup(t);
  const parent = c.createCase(input());
  const duplicate = c.createCase(input());
  const project = c.createProject({ ...input(), caseId: parent.id });
  const direct = c.createTask({ ...input(), caseId: parent.id });
  const grouped = c.createTask({ ...input(), caseId: parent.id, projectId: project.id });
  assert.notEqual(parent.id, duplicate.id);
  assert.deepEqual([parent.code, duplicate.code, project.code, direct.code, grouped.code], ['C-000001', 'C-000002', 'P-000001', 'T-000001', 'T-000002']);
  for (const root of [parent, duplicate, project, direct, grouped]) {
    assert.match(root.id, /^[0-9a-f-]{36}$/u); assert.equal(root.revision, 1);
    assert.deepEqual(root.creator, actor); assert.deepEqual(root.owner, actor);
    assert.equal(root.workspaceId, w);
  }
  assert.equal(direct.projectId, null); assert.equal(grouped.projectId, project.id);
  assert.equal(direct.status, 'draft'); assert.equal(parent.status, 'active');
  assert.equal(c.events(w, parent.id).length, 6);
});

test('owner precedence preserves explicit null and distinguishes manual name from identity', t => {
  const { commands: c, input } = setup(t);
  const parentOwner = { kind: 'person' as const, name: '合成负责人A' };
  const projectOwner = { kind: 'person' as const, name: '合成负责人B' };
  const parent = c.createCase({ ...input(), owner: parentOwner });
  const project = c.createProject({ ...input(), caseId: parent.id, owner: projectOwner });
  assert.deepEqual(c.createTask({ ...input(), caseId: parent.id }).owner, parentOwner);
  assert.deepEqual(c.createTask({ ...input(), caseId: parent.id, projectId: project.id }).owner, projectOwner);
  assert.equal(c.createTask({ ...input(), caseId: parent.id, projectId: project.id, owner: null }).owner, null);
  const unassigned = c.createProject({ ...input(), caseId: parent.id, owner: null });
  assert.equal(unassigned.owner, null);
  assert.deepEqual(c.createTask({ ...input(), caseId: parent.id, projectId: unassigned.id }).owner, parentOwner);
  const unassignedCase = c.createCase({ ...input(), owner: null });
  assert.deepEqual(c.createProject({ ...input(), caseId: unassignedCase.id }).owner, actor);
});

test('wrong workspace, missing Case, foreign Project and hidden identity fields are rejected without changing input', t => {
  const { commands: c, workspaceId: w, input } = setup(t);
  const a = c.createCase(input()), b = c.createCase(input());
  const p = c.createProject({ ...input(), caseId: a.id });
  const request = Object.freeze({ ...input(), caseId: b.id, projectId: p.id });
  assert.throws(() => c.createTask(request), code('INVALID_INPUT'));
  assert.throws(() => c.createTask({ ...input(), caseId: a.id, workspaceId: randomUUID() }), code('FORBIDDEN'));
  assert.throws(() => c.createTask({ ...input(), caseId: randomUUID() }), code('NOT_FOUND'));
  assert.throws(() => c.createTask({ ...input(), caseId: a.id, actor } as CreateTaskInput), code('INVALID_INPUT'));
  assert.throws(() => c.list('task', undefined as unknown as string), code('FORBIDDEN'));
  assert.throws(() => c.get('case', randomUUID(), a.id), code('FORBIDDEN'));
  assert.throws(() => c.events(randomUUID(), a.id), code('FORBIDDEN'));
  assert.equal(c.list('task', w).length, 0);
  assert.equal(request.projectId, p.id);
});

test('strict creation rejects impossible dates, invalid owner/priority/status/model but accepts complete leap date', t => {
  const { commands: c, input } = setup(t);
  const a = c.createCase(input());
  for (const value of ['2026-02-29', '2026-04-31', '12-05', '2026-12-05T00:00Z', '']) {
    assert.throws(() => c.createTask({ ...input(), caseId: a.id, dueDate: value }), code('INVALID_INPUT'));
  }
  for (const extra of [{ priority: 'urgent' }, { owner: { kind: 'local', name: 'spoof' } }, { status: 'running' }, { model: 'x' }, { caseId: '' }, { name: ' ' }]) {
    assert.throws(() => c.createTask({ ...input(), caseId: a.id, ...extra } as CreateTaskInput), code('INVALID_INPUT'));
  }
  assert.equal(c.createTask({ ...input(), caseId: null }).caseId, null); // CA05 supersedes the former mandatory parent.
  const leap = c.createTask({ ...input(), caseId: a.id, dueDate: '2028-02-29' });
  assert.equal(leap.dueDate, '2028-02-29');
});

test('two connections use revision CAS, no-op keeps revision/history, replay returns original exact result', t => {
  const { commands: c, store, dataDir, workspaceId: w, input } = setup(t);
  const original = c.createCase(input());
  const second = openWorkspaceStore(dataDir);
  t.after(() => second.close());
  const other = second.forActor(actor);
  const stale = Object.freeze({ ...input('stale'), id: original.id, expectedRevision: 1 });
  const rename = { ...input('updated'), id: original.id, expectedRevision: 1 };
  const updated = c.rename('case', rename);
  assert.equal(updated.revision, 2);
  assert.throws(() => other.rename('case', stale), (error: unknown) => code('REVISION_CONFLICT')(error)
    && (error as RootCommandError).current?.revision === 2);
  assert.equal(stale.name, 'stale');
  assert.deepEqual(c.rename('case', { ...input('updated'), id: original.id, expectedRevision: 2 }), updated);
  assert.equal(c.events(w, original.id).length, 2);
  assert.deepEqual(c.rename('case', rename), updated);
  assert.throws(() => c.rename('case', { ...rename, name: 'different' }), code('OPERATION_CONFLICT'));
  assert.throws(() => store.forActor({ ...actor, id: 'different-actor' }).rename('case', rename), code('OPERATION_CONFLICT'));
});

test('roots, events and idempotent creation results survive close/reopen without following latest', t => {
  const { commands: c, store, dataDir, workspaceId: w, input } = setup(t);
  const create = input();
  const a = c.createCase(create);
  const p = c.createProject({ ...input(), caseId: a.id, dueDate: '2026-12-20' });
  const task = c.createTask({ ...input(), caseId: a.id, projectId: p.id, summary: 'summary' });
  const renamed = c.rename('task', { ...input('revised'), id: task.id, expectedRevision: 1 });
  c.rename('case', { ...input('case revised'), id: a.id, expectedRevision: 1 });
  const events = c.events(w, a.id);
  const taskEvent = events.find(event => event.subjectId === task.id && event.action === 'renamed');
  assert.equal(taskEvent?.projectId, p.id); assert.equal(taskEvent?.caseId, a.id);
  store.close();
  const reopen = openWorkspaceStore(dataDir);
  t.after(() => reopen.close());
  const next = reopen.forActor(actor);
  assert.deepEqual(next.get('task', w, task.id), renamed);
  assert.deepEqual(next.createCase(create), a, 'receipt must preserve original revision/name');
  assert.deepEqual(next.events(w, a.id), events);
  assert.equal(next.createTask({ ...input(), caseId: a.id }).code, 'T-000002');
});

test('database constraints enforce same workspace/Case and immutable root identity independently of commands', t => {
  const { commands: c, dataDir, input } = setup(t);
  const a = c.createCase(input()), b = c.createCase(input());
  const p = c.createProject({ ...input(), caseId: a.id });
  const task = c.createTask({ ...input(), caseId: b.id });
  const db = new DatabaseSync(join(dataDir, 'aurora.sqlite'));
  t.after(() => db.close()); db.exec('PRAGMA foreign_keys=ON');
  assert.throws(() => db.prepare('UPDATE tasks SET project_id=? WHERE id=?').run(p.id, task.id), /FOREIGN KEY/u);
  for (const table of ['projects', 'tasks']) {
    assert.throws(() => db.prepare(`UPDATE ${table} SET case_id=?`).run(b.id), /immutable/u);
  }
  for (const table of ['cases', 'projects', 'tasks']) {
    for (const [column, value] of [['workspace_id', randomUUID()], ['id', randomUUID()], ['code', 'fake']]) {
      assert.throws(() => db.prepare(`UPDATE ${table} SET ${column}=?`).run(value!), /immutable/u);
    }
    assert.throws(() => db.exec(`DELETE FROM ${table}`), /cannot be deleted/u);
  }
  assert.throws(() => db.exec('DELETE FROM root_events'), /immutable/u);
  assert.throws(() => db.exec("UPDATE root_operations SET result_json='{}'"), /immutable/u);
});

test('parent qualification is checked inside creation while closed-parent name correction stays possible', t => {
  const { commands: c, dataDir, input } = setup(t);
  const a = c.createCase(input());
  const p = c.createProject({ ...input(), caseId: a.id });
  const db = new DatabaseSync(join(dataDir, 'aurora.sqlite')); t.after(() => db.close());
  db.prepare("UPDATE projects SET status='closed' WHERE id=?").run(p.id);
  assert.throws(() => c.createTask({ ...input(), caseId: a.id, projectId: p.id }), code('PARENT_CLOSED'));
  db.prepare("UPDATE cases SET status='closed' WHERE id=?").run(a.id);
  assert.throws(() => c.createProject({ ...input(), caseId: a.id }), code('PARENT_CLOSED'));
  assert.throws(() => c.createTask({ ...input(), caseId: a.id }), code('PARENT_CLOSED'));
  assert.throws(() => c.rename('project', { ...input('name correction'), id: p.id, expectedRevision: 1 }), code('INVALID_INPUT'));
  assert.equal(c.rename('project', { ...input('name correction'), id: p.id, expectedRevision: 1, reason: '合成名称纠错' }).revision, 2);
});

test('event write failure rolls back root, number and receipt together', t => {
  const { commands: c, dataDir, workspaceId: w, input } = setup(t);
  const db = new DatabaseSync(join(dataDir, 'aurora.sqlite')); t.after(() => db.close());
  db.exec("CREATE TRIGGER injected_event_failure BEFORE INSERT ON root_events BEGIN SELECT RAISE(ABORT,'synthetic event failure'); END");
  const request = input();
  assert.throws(() => c.createCase(request), /synthetic event failure/u);
  assert.equal(c.list('case', w).length, 0);
  for (const table of ['root_events', 'root_operations', 'root_counters']) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n, 0);
  db.exec('DROP TRIGGER injected_event_failure');
  assert.equal(c.createCase(request).code, 'C-000001');
});

test('lost COMMIT acknowledgement quarantines all capabilities; reopen resolves original operation without replay', t => {
  const { store, dataDir, workspaceId: w, input } = setup(t);
  store.close();
  const db = new DatabaseSync(join(dataDir, 'aurora.sqlite'));
  db.exec('PRAGMA foreign_keys=ON');
  const first = createRootCommands(db, w, actor), second = createRootCommands(db, w, actor);
  const exec = db.exec.bind(db);
  db.exec = (sql: string) => { exec(sql); if (sql === 'COMMIT') throw new Error('synthetic lost acknowledgement'); };
  const request = input();
  assert.throws(() => first.createCase(request), code('STORAGE_UNKNOWN'));
  assert.throws(() => second.list('case', w), code('STORAGE_UNKNOWN'));
  const reopened = openWorkspaceStore(dataDir); t.after(() => reopened.close());
  const commands = reopened.forActor(actor);
  const receipt = commands.createCase(request);
  assert.equal(receipt.code, 'C-000001');
  assert.equal(commands.list('case', w).length, 1);
  assert.equal(commands.events(w, receipt.id).length, 1);
});
