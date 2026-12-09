import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openWorkspaceStore } from '../../src/server/storage.ts';
import { RootCommandError } from '../../src/server/root-commands.ts';
import { createRootCommands } from '../../src/server/root-commands.ts';
import { DatabaseSync } from 'node:sqlite';
import { CASE_PROJECT_SCHEMA, ROOT_SCHEMA, WORKSPACE_SCHEMA } from '../../src/server/root-schema.ts';
import { CASE_RECORD_SCHEMA } from '../../src/server/case-record-schema.ts';

const actor = { kind: 'local' as const, id: 'project-test', name: '合成操作者' };
function setup(t: test.TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'aurora-project-records-')), store = openWorkspaceStore(dir);
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
  const c = store.forActor(actor), w = store.workspace.id;
  const parent = c.createCase({ workspaceId: w, operationId: randomUUID(), name: '合成 Case' });
  const item=parent;
  const base = () => ({ workspaceId: w, operationId: randomUUID(), caseId: item.id, expectedRevision: c.get('case', w, item.id).revision, expectedRound: c.get('case', w, item.id).round });
  return { dir, store, c, w, parent, item, base };
}
const code = (expected: string) => (e: unknown) => e instanceof RootCommandError && e.code === expected;
test('XF02/03 (PC01/03): stable node versions, exact replay, no-op and reopening preserve originals', t => {
  const { dir, store, c, w, item, base } = setup(t);
  const input = { ...base(), action: 'create_node' as const, name: '人工节点', dueDate: '2026-12-18', note: '原说明' };
  const first = c.casePlanning.write(input), node = first.record;
  assert.equal(node.kind, 'milestone'); assert.deepEqual(c.casePlanning.write(input), first);
  assert.throws(() => c.casePlanning.write({ ...input, name: '不同' }), code('OPERATION_CONFLICT'));
  const noop = c.casePlanning.write({ ...base(), action: 'edit_node', recordId: node.id, expectedVersion: 1, name: '人工节点', dueDate: '2026-12-18', note: '原说明' });
  assert.equal(noop.item.revision, first.item.revision); assert.equal(noop.record.version, 1);
  const done = c.casePlanning.write({ ...base(), action: 'complete_node', recordId: node.id, expectedVersion: 1 });
  assert.equal(done.record.version, 2);
  assert.throws(() => c.casePlanning.write({ ...base(), action: 'correct_node', recordId: node.id, expectedVersion: 2, name: '更正', dueDate: null, note: '' }), code('INVALID_INPUT'));
  c.casePlanning.write({ ...base(), action: 'correct_node', recordId: node.id, expectedVersion: 2, name: '更正', dueDate: null, note: '', reason: '纠错' });
  assert.equal(c.casePlanning.history(w, item.id, node.id).versions.find(v => v.version === 1)!.name, '人工节点');
  assert.equal(c.events(w, item.id).filter(e => e.action === 'milestone_created').length, 1);
  store.close(); const reopened = openWorkspaceStore(dir); t.after(() => reopened.close());
  assert.deepEqual(reopened.forActor(actor).casePlanning.write(input), first);
});
test('XF02/03 (PC02/04/05): agreements immutable, closed work guarded, legacy node facts allowed and closure exact', t => {
  const { c, w, parent, item, base } = setup(t);
  const first = c.casePlanning.write({ ...base(), action: 'save_agreement', expectedVersion: 0, content: '原约定' });
  const second = c.casePlanning.write({ ...base(), action: 'save_agreement', expectedVersion: 1, content: '' });
  assert.equal(second.record.version, 2); assert.equal(c.casePlanning.history(w, item.id, first.record.id).versions.find(v => v.version === 1)!.content, '原约定');
  assert.equal(c.casePlanning.write({ ...base(), action: 'save_agreement', expectedVersion: 2, content: '' }).record.version, 2);
  const node = c.casePlanning.write({ ...base(), action: 'create_node', name: '未完成节点' }).record;
  c.closeRoot('case', { workspaceId: w, operationId: randomUUID(), id: item.id, expectedRevision: base().expectedRevision, reason: '明确结束', outcome: 'completed' });
  assert.equal(c.closures('case', w, item.id)[0]!.snapshot.milestones![0]!.id, node.id);

  assert.throws(() => c.casePlanning.write({ ...base(), action: 'create_node', name: '新计划' }), code('PARENT_CLOSED'));
  assert.throws(() => c.casePlanning.write({ ...base(), action: 'save_agreement', expectedVersion: 2, content: '新约定' }), code('PARENT_CLOSED'));
  const done = c.casePlanning.write({ ...base(), action: 'complete_node', recordId: node.id, expectedVersion: 1 });
  assert.equal(done.record.state, 'done');
  const cancel = c.casePlanning.write({ ...base(), action: 'cancel_node', recordId: node.id, expectedVersion: 2, reason: '取消遗留计划' });
  assert.throws(() => c.casePlanning.write({ ...base(), action: 'restore_node', recordId: node.id, expectedVersion: cancel.record.version, reason: '新计划' }), code('PARENT_CLOSED'));
});
test('XF02/03 (PC03/04): scope, strict input, dates, CAS and old-round forms rejected without partial writes', t => {
  const { c, w, item, base } = setup(t);
  assert.throws(() => c.casePlanning.write({ ...base(), action: 'create_node', name: '无效日期', dueDate: '2026-02-30' }), code('INVALID_INPUT'));
  assert.throws(() => c.casePlanning.write({ ...base(), action: 'create_node', name: '越权', workspaceId: randomUUID() }), code('FORBIDDEN'));
  const stale = base(); c.casePlanning.write({ ...base(), action: 'create_node', name: '先保存' });
  assert.throws(() => c.casePlanning.write({ ...stale, action: 'create_node', name: '过期' }), code('REVISION_CONFLICT'));
  assert.throws(() => c.casePlanning.write({ ...base(), expectedRound: 2, action: 'create_node', name: '旧轮' }), code('REVISION_CONFLICT'));
  assert.equal(c.casePlanning.view(w, item.id).milestones.length, 1);
});

test('XF02/03 (PC03): event failure rolls back versions/root/identity/operation; database guards immutable records', t => {
  const { c, dir, w, item, base } = setup(t), db = new DatabaseSync(join(dir,'aurora.sqlite')); t.after(()=>db.close());
  db.exec("CREATE TRIGGER injected_project_event_failure BEFORE INSERT ON case_plan_events BEGIN SELECT RAISE(ABORT,'synthetic Project event failure'); END");
  const input={...base(),action:'create_node' as const,name:'原请求'},before=c.get('case',w,item.id);
  assert.throws(()=>c.casePlanning.write(input),/synthetic Project event failure/);
  assert.deepEqual(c.get('case',w,item.id),before);assert.equal(c.operationResult(w,input.operationId),null);
  for(const table of ['case_plan_records','case_plan_versions','case_plan_events'])assert.equal(db.prepare(`SELECT count(*) n FROM ${table}`).get()?.n,0);
  db.exec('DROP TRIGGER injected_project_event_failure');c.casePlanning.write(input);
  for(const table of ['case_plan_records','case_plan_versions','case_plan_events'])assert.throws(()=>db.exec(`DELETE FROM ${table}`),/immutable/);
  assert.throws(()=>db.exec("UPDATE case_plan_versions SET content='overwrite'"),/immutable/);
});
test('XF02/03 (PC03): lost COMMIT acknowledgement quarantines all capabilities and original result is found after restart', t => {
  const{store,dir,c,w,item,base}=setup(t),input={...base(),action:'create_node' as const,name:'未知保存'};store.close();
  const db=new DatabaseSync(join(dir,'aurora.sqlite'));db.exec('PRAGMA foreign_keys=ON');const command=createRootCommands(db,w,actor),other=createRootCommands(db,w,actor),exec=db.exec.bind(db);
  db.exec=sql=>{exec(sql);if(sql==='COMMIT')throw new Error('synthetic lost Project COMMIT acknowledgement');};
  assert.throws(()=>command.casePlanning.write(input),code('STORAGE_UNKNOWN'));assert.throws(()=>other.casePlanning.view(w,item.id),code('STORAGE_UNKNOWN'));
  const reopened=openWorkspaceStore(dir);t.after(()=>reopened.close());const actual=reopened.forActor(actor),receipt=actual.casePlanning.write(input);
  assert.equal(receipt.record.version,1);assert.deepEqual(actual.operationResult(w,input.operationId),receipt);assert.equal(actual.casePlanning.view(w,item.id).milestones.length,1);
});
