import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openWorkspaceStore } from '../../src/server/storage.ts';
import { createRootCommands, RootCommandError } from '../../src/server/root-commands.ts';

const actor = { kind: 'local' as const, id: 'synthetic-record-operator', name: '合成记录人' };
function setup(t: { after(fn: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), 'aurora-case-record-'));
  const store = openWorkspaceStore(dir);
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
  const c = store.forActor(actor), w = store.workspace.id;
  const item = c.createCase({ workspaceId: w, operationId: randomUUID(), name: '合成决定与观察' });
  const base = () => ({ workspaceId: w, operationId: randomUUID(), caseId: item.id, expectedRevision: c.get('case', w, item.id).revision });
  const decision = (content = '先验证已知范围') => ({ ...base(), action: 'create' as const, kind: 'decision' as const,
    content, detail: '合成理由', person: '合成决定人', factAt: '2026-12-04T10:30:00+08:00' });
  const feedback = (selectSummary = false) => ({ ...base(), action: 'create' as const, kind: 'feedback' as const,
    content: '初步事实，效果仍待验证', detail: '合成观察来源', factAt: '2026-12-03T09:00:00+08:00', selectSummary });
  return { dir, store, c, w, item, base, decision, feedback };
}
const code = (expected: string) => (e: unknown) => e instanceof RootCommandError && e.code === expected;

test('I02B: independent decisions persist and replay returns the exact original record receipt', t => {
  const { store, dir, c, w, item, decision } = setup(t);
  const input = decision();
  const first = c.caseRecords.write(input), second = c.caseRecords.write(decision('另一个议题同时有效'));
  assert.notEqual(first.records[0]!.id, second.records[0]!.id);
  assert.equal(c.caseRecords.view(w, item.id).records.filter(r => r.state === 'active').length, 2);
  assert.deepEqual(c.caseRecords.write(input), first);
  assert.deepEqual(c.operationResult(w, input.operationId), first);
  assert.throws(() => c.caseRecords.write({ ...input, content: '异请求' }), code('OPERATION_CONFLICT'));
  store.close(); const reopened = openWorkspaceStore(dir); t.after(() => reopened.close());
  const again = reopened.forActor(actor);
  assert.deepEqual(again.caseRecords.write(input), first);
  assert.equal(again.caseRecords.history(w, item.id, first.records[0]!.id).versions[0]!.content, input.content);
  assert.equal(again.caseRecords.view(w, item.id).records.length, 2);
});

test('I02B: correction, replacement and withdrawal preserve exact originals and unrelated decisions', t => {
  const { c, w, item, base, decision } = setup(t);
  const original = c.caseRecords.write(decision()).records[0]!;
  const independent = c.caseRecords.write(decision('其他议题')).records[0]!;
  const corrected = c.caseRecords.write({ ...base(), action: 'correct', recordId: original.id, expectedVersion: 1,
    content: '更正后的文字', detail: original.detail, person: original.person!, factAt: original.factAt, reason: '登记纠错' }).records[0]!;
  assert.equal(corrected.version, 2);
  const replaced = c.caseRecords.write({ ...decision('新的选择'), action: 'replace', recordId: original.id,
    expectedVersion: 2, reason: '经营选择变化' });
  const successor = replaced.records.find(r => r.id !== original.id)!;
  const old = replaced.records.find(r => r.id === original.id)!;
  assert.equal(old.state, 'replaced'); assert.equal(old.content, corrected.content);
  assert.deepEqual(successor.supersedes, { recordId: original.id, version: 2 });
  assert.equal(c.caseRecords.history(w, item.id, original.id).versions.find(r => r.version === 1)!.content, original.content);
  assert.equal(c.caseRecords.view(w, item.id).records.find(r => r.id === independent.id)!.state, 'active');
  const withdrawn = c.caseRecords.write({ ...base(), action: 'withdraw', recordId: successor.id, expectedVersion: 1, reason: '不再采用' }).records[0]!;
  assert.equal(withdrawn.state, 'withdrawn');
  const fixed = c.caseRecords.write({ ...base(), action: 'correct', recordId: successor.id, expectedVersion: 2,
    content: '撤回后的文字纠错', detail: withdrawn.detail, person: withdrawn.person!, factAt: withdrawn.factAt, reason: '只更正登记' }).records[0]!;
  assert.equal(fixed.state, 'withdrawn');
});

test('I02B: summary locks an exact feedback version and never follows corrections or inactivation', t => {
  const { c, w, item, base, feedback } = setup(t);
  const first = c.caseRecords.write(feedback(true)).records[0]!;
  c.caseRecords.write(feedback(false));
  assert.equal(c.caseRecords.view(w, item.id).summary!.record.content, first.content);
  const corrected = c.caseRecords.write({ ...base(), action: 'correct', recordId: first.id, expectedVersion: 1,
    content: '更正事实', detail: first.detail, factAt: first.factAt, reason: '更正记录' }).records[0]!;
  let view = c.caseRecords.view(w, item.id);
  assert.equal(view.summary!.record.version, 1); assert.equal(view.summary!.latestVersion, 2);
  c.caseRecords.write({ ...base(), action: 'select_summary', recordId: first.id, expectedVersion: 2, selectedVersion: 2 });
  view = c.caseRecords.view(w, item.id);
  assert.equal(view.summary!.record.content, corrected.content); assert.equal(view.summaryChanges.length, 2);
  c.caseRecords.write({ ...base(), action: 'inactivate', recordId: first.id, expectedVersion: 2, reason: '来源待复核' });
  view = c.caseRecords.view(w, item.id);
  assert.equal(view.summary!.record.version, 2); assert.equal(view.summary!.currentState, 'inactive');
  assert.throws(() => c.caseRecords.write({ ...base(), action: 'select_summary', recordId: first.id, expectedVersion: 3, selectedVersion: 1 }), code('INVALID_STATE'));
});

test('I02B: closed Case permits facts/corrections while stale forms and new business decisions are blocked', t => {
  const { c, w, item, base, decision, feedback } = setup(t);
  const d = c.caseRecords.write(decision()).records[0]!;
  const stale = decision('打开但尚未保存的决定');
  const current = c.get('case', w, item.id);
  c.closeRoot('case', { workspaceId: w, operationId: randomUUID(), id: item.id, expectedRevision: current.revision, outcome: 'completed', reason: '本轮结束' });
  assert.throws(() => c.caseRecords.write(stale), code('REVISION_CONFLICT'));
  assert.throws(() => c.caseRecords.write(decision()), code('PARENT_CLOSED'));
  c.caseRecords.write(feedback(true));
  const fixed = c.caseRecords.write({ ...base(), action: 'correct', recordId: d.id, expectedVersion: 1,
    content: '已结束后的留痕纠错', detail: d.detail, person: d.person!, factAt: d.factAt, reason: '仅纠错' });
  assert.equal(fixed.item.status, 'closed');
  assert.throws(() => c.caseRecords.write({ ...decision('不可借替代开新决定'), action: 'replace', recordId: d.id, expectedVersion: 2, reason: '新选择' }), code('PARENT_CLOSED'));
});

test('I02B: no-op, real connection CAS, scope and factual-time validation share the same authority', t => {
  const { c, store, dir, w, item, base, decision, feedback } = setup(t);
  const original = c.caseRecords.write(decision()).records[0]!;
  const before = c.get('case', w, item.id), events = c.events(w, item.id);
  const same = c.caseRecords.write({ ...base(), action: 'correct', recordId: original.id, expectedVersion: 1,
    content: original.content, detail: original.detail, person: original.person!, factAt: original.factAt, reason: '没有正式变化' });
  assert.equal(same.item.revision, before.revision); assert.equal(same.records[0]!.version, 1);
  assert.deepEqual(c.events(w, item.id), events);
  const otherStore = openWorkspaceStore(dir); t.after(() => otherStore.close());
  const other = otherStore.forActor(actor), stale = feedback(); c.caseRecords.write(feedback());
  assert.throws(() => other.caseRecords.write(stale), code('REVISION_CONFLICT'));
  assert.throws(() => c.caseRecords.view(randomUUID(), item.id), code('FORBIDDEN'));
  assert.throws(() => c.caseRecords.history(w, randomUUID(), original.id), code('NOT_FOUND'));
  assert.throws(() => store.forActor({ ...actor, id: 'other-actor' }).caseRecords.write({ ...decision(), operationId: same.operationId }), code('OPERATION_CONFLICT'));
  for (const factAt of ['2026-02-30T10:00:00+08:00', '2026-12-05', '2026-12-05T10:00:00', '']) {
    assert.throws(() => c.caseRecords.write({ ...feedback(), factAt }), code('INVALID_INPUT'));
  }
});

test('I02B: event failure rolls back record, summary, root revision, number and operation as one unit', t => {
  const { c, dir, w, item, feedback } = setup(t);
  const db = new DatabaseSync(join(dir, 'aurora.sqlite')); t.after(() => db.close());
  db.exec("CREATE TRIGGER injected_record_event_failure BEFORE INSERT ON case_record_events BEGIN SELECT RAISE(ABORT,'synthetic record event failure'); END");
  const input = feedback(true), before = c.get('case', w, item.id);
  assert.throws(() => c.caseRecords.write(input), /synthetic record event failure/u);
  assert.deepEqual(c.get('case', w, item.id), before);
  assert.equal(c.operationResult(w, input.operationId), null);
  for (const table of ['case_records', 'case_record_versions', 'case_summary_selections', 'case_record_events', 'case_record_counters']) {
    assert.equal(db.prepare(`SELECT count(*) n FROM ${table}`).get()?.n, 0);
  }
  db.exec('DROP TRIGGER injected_record_event_failure');
  assert.equal(c.caseRecords.write(input).records[0]!.code, 'F-000001');
});

test('I02B: lost COMMIT acknowledgement quarantines record reads/writes and restart finds original compound result', t => {
  const { c, store, dir, w, item, feedback } = setup(t);
  const input = feedback(true); store.close();
  const db = new DatabaseSync(join(dir, 'aurora.sqlite')); db.exec('PRAGMA foreign_keys=ON');
  const commands = createRootCommands(db, w, actor), other = createRootCommands(db, w, actor);
  const exec = db.exec.bind(db);
  db.exec = sql => { exec(sql); if (sql === 'COMMIT') throw new Error('synthetic lost record commit acknowledgement'); };
  assert.throws(() => commands.caseRecords.write(input), code('STORAGE_UNKNOWN'));
  assert.throws(() => other.caseRecords.view(w, item.id), code('STORAGE_UNKNOWN'));
  const restarted = openWorkspaceStore(dir); t.after(() => restarted.close());
  const actual = restarted.forActor(actor), original = actual.caseRecords.write(input);
  assert.equal(original.records[0]!.version, 1);
  assert.deepEqual(actual.operationResult(w, input.operationId), original);
  const view = actual.caseRecords.view(w, item.id);
  assert.equal(view.records.length, 1); assert.equal(view.summaryChanges.length, 1);
  assert.equal(actual.events(w, item.id).filter(e => e.action === 'feedback_created').length, 1);
  assert.equal(c.newOperationId().length, 36); // Identity generation carries no poisoned storage authority.
});

test('I02B: database independently protects exact versions, record kinds and feedback-only summary references', t => {
  const { c, dir, w, item, decision, feedback } = setup(t);
  const d = c.caseRecords.write(decision()).records[0]!; c.caseRecords.write(feedback(true));
  const db = new DatabaseSync(join(dir, 'aurora.sqlite')); t.after(() => db.close()); db.exec('PRAGMA foreign_keys=ON');
  for (const table of ['case_records', 'case_record_versions', 'case_summary_selections', 'case_record_events']) {
    assert.throws(() => db.exec(`DELETE FROM ${table}`), /immutable/u);
  }
  assert.throws(() => db.exec("UPDATE case_record_versions SET content='overwritten'"), /immutable/u);
  assert.throws(() => db.prepare(`INSERT INTO case_record_versions SELECT workspace_id,case_id,record_id,99,'inactive',content,detail,person,fact_at,recorded_at,actor_id,actor_name,change_kind,change_reason,supersedes_record_id,supersedes_version,replaced_by_id FROM case_record_versions WHERE record_id=?`).run(d.id), /record kind/u);
  assert.throws(() => db.prepare('INSERT INTO case_summary_selections VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(), w, item.id,
    d.id, 1, null, 99, new Date().toISOString(), actor.id, actor.name, null), /feedback/u);
});

test('I02B: invalid Unicode is rejected before SQLite can silently replace original text; valid Unicode round-trips exactly', t => {
  const { c, w, item, feedback } = setup(t);
  assert.throws(() => c.caseRecords.write({ ...feedback(), content: 'bad\ud800text' }), code('INVALID_INPUT'));
  assert.throws(() => c.createCase({ workspaceId: w, operationId: randomUUID(), name: 'bad\ud800name' }), code('INVALID_INPUT'));
  assert.equal(c.caseRecords.view(w, item.id).records.length, 0);
  const content = '真实原文🙂e\u0301中文';
  const result = c.caseRecords.write({ ...feedback(), content });
  assert.equal(result.records[0]!.content, content); assert.equal(c.caseRecords.view(w, item.id).records[0]!.content, content);
});
