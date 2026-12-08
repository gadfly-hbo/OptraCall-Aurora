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
  const item = c.createProject({ workspaceId: w, operationId: randomUUID(), caseId: parent.id, name: '合成 Project' });
  const base = () => ({ workspaceId: w, operationId: randomUUID(), projectId: item.id, expectedRevision: c.get('project', w, item.id).revision, expectedRound: c.get('project', w, item.id).round });
  return { dir, store, c, w, parent, item, base };
}
const code = (expected: string) => (e: unknown) => e instanceof RootCommandError && e.code === expected;
test('PC01/03: stable node versions, exact replay, no-op and reopening preserve originals', t => {
  const { dir, store, c, w, item, base } = setup(t);
  const input = { ...base(), action: 'create_node' as const, name: '人工节点', dueDate: '2026-12-18', note: '原说明' };
  const first = c.projectRecords.write(input), node = first.record;
  assert.equal(node.kind, 'milestone'); assert.deepEqual(c.projectRecords.write(input), first);
  assert.throws(() => c.projectRecords.write({ ...input, name: '不同' }), code('OPERATION_CONFLICT'));
  const noop = c.projectRecords.write({ ...base(), action: 'edit_node', recordId: node.id, expectedVersion: 1, name: '人工节点', dueDate: '2026-12-18', note: '原说明' });
  assert.equal(noop.item.revision, first.item.revision); assert.equal(noop.record.version, 1);
  const done = c.projectRecords.write({ ...base(), action: 'complete_node', recordId: node.id, expectedVersion: 1 });
  assert.equal(done.record.version, 2);
  assert.throws(() => c.projectRecords.write({ ...base(), action: 'correct_node', recordId: node.id, expectedVersion: 2, name: '更正', dueDate: null, note: '' }), code('INVALID_INPUT'));
  c.projectRecords.write({ ...base(), action: 'correct_node', recordId: node.id, expectedVersion: 2, name: '更正', dueDate: null, note: '', reason: '纠错' });
  assert.equal(c.projectRecords.history(w, item.id, node.id).versions.find(v => v.version === 1)!.name, '人工节点');
  assert.equal(c.events(w, item.caseId).filter(e => e.action === 'milestone_created').length, 1);
  store.close(); const reopened = openWorkspaceStore(dir); t.after(() => reopened.close());
  assert.deepEqual(reopened.forActor(actor).projectRecords.write(input), first);
});
test('PC02/04/05: agreements immutable, closed work guarded, legacy node facts allowed and closure exact', t => {
  const { c, w, parent, item, base } = setup(t);
  const first = c.projectRecords.write({ ...base(), action: 'save_agreement', expectedVersion: 0, content: '原约定' });
  const second = c.projectRecords.write({ ...base(), action: 'save_agreement', expectedVersion: 1, content: '' });
  assert.equal(second.record.version, 2); assert.equal(c.projectRecords.history(w, item.id, first.record.id).versions.find(v => v.version === 1)!.content, '原约定');
  assert.equal(c.projectRecords.write({ ...base(), action: 'save_agreement', expectedVersion: 2, content: '' }).record.version, 2);
  const node = c.projectRecords.write({ ...base(), action: 'create_node', name: '未完成节点' }).record;
  c.closeRoot('project', { workspaceId: w, operationId: randomUUID(), id: item.id, expectedRevision: base().expectedRevision, reason: '明确结束', outcome: 'completed' });
  assert.equal(c.closures('project', w, item.id)[0]!.snapshot.milestones![0]!.id, node.id);
  c.closeRoot('case', { workspaceId: w, operationId: randomUUID(), id: parent.id, expectedRevision: c.get('case', w, parent.id).revision, reason: '结束 Case', outcome: 'completed' });
  assert.throws(() => c.projectRecords.write({ ...base(), action: 'create_node', name: '新计划' }), code('PARENT_CLOSED'));
  assert.throws(() => c.projectRecords.write({ ...base(), action: 'save_agreement', expectedVersion: 2, content: '新约定' }), code('PARENT_CLOSED'));
  const done = c.projectRecords.write({ ...base(), action: 'complete_node', recordId: node.id, expectedVersion: 1 });
  assert.equal(done.record.state, 'done');
  const cancel = c.projectRecords.write({ ...base(), action: 'cancel_node', recordId: node.id, expectedVersion: 2, reason: '取消遗留计划' });
  assert.throws(() => c.projectRecords.write({ ...base(), action: 'restore_node', recordId: node.id, expectedVersion: cancel.record.version, reason: '新计划' }), code('PARENT_CLOSED'));
});
test('PC03/04: scope, strict input, dates, CAS and old-round forms rejected without partial writes', t => {
  const { c, w, item, base } = setup(t);
  assert.throws(() => c.projectRecords.write({ ...base(), action: 'create_node', name: '无效日期', dueDate: '2026-02-30' }), code('INVALID_INPUT'));
  assert.throws(() => c.projectRecords.write({ ...base(), action: 'create_node', name: '越权', workspaceId: randomUUID() }), code('FORBIDDEN'));
  const stale = base(); c.projectRecords.write({ ...base(), action: 'create_node', name: '先保存' });
  assert.throws(() => c.projectRecords.write({ ...stale, action: 'create_node', name: '过期' }), code('REVISION_CONFLICT'));
  assert.throws(() => c.projectRecords.write({ ...base(), expectedRound: 2, action: 'create_node', name: '旧轮' }), code('REVISION_CONFLICT'));
  assert.equal(c.projectRecords.view(w, item.id).milestones.length, 1);
});

test('PC03: event failure rolls back versions/root/identity/operation; database guards immutable records', t => {
  const { c, dir, w, item, base } = setup(t), db = new DatabaseSync(join(dir,'aurora.sqlite')); t.after(()=>db.close());
  db.exec("CREATE TRIGGER injected_project_event_failure BEFORE INSERT ON project_record_events BEGIN SELECT RAISE(ABORT,'synthetic Project event failure'); END");
  const input={...base(),action:'create_node' as const,name:'原请求'},before=c.get('project',w,item.id);
  assert.throws(()=>c.projectRecords.write(input),/synthetic Project event failure/);
  assert.deepEqual(c.get('project',w,item.id),before);assert.equal(c.operationResult(w,input.operationId),null);
  for(const table of ['project_records','project_record_versions','project_record_events'])assert.equal(db.prepare(`SELECT count(*) n FROM ${table}`).get()?.n,0);
  db.exec('DROP TRIGGER injected_project_event_failure');c.projectRecords.write(input);
  for(const table of ['project_records','project_record_versions','project_record_events'])assert.throws(()=>db.exec(`DELETE FROM ${table}`),/immutable/);
  assert.throws(()=>db.exec("UPDATE project_record_versions SET content='overwrite'"),/immutable/);
});
test('PC03: lost COMMIT acknowledgement quarantines all capabilities and original result is found after restart', t => {
  const{store,dir,c,w,item,base}=setup(t),input={...base(),action:'create_node' as const,name:'未知保存'};store.close();
  const db=new DatabaseSync(join(dir,'aurora.sqlite'));db.exec('PRAGMA foreign_keys=ON');const command=createRootCommands(db,w,actor),other=createRootCommands(db,w,actor),exec=db.exec.bind(db);
  db.exec=sql=>{exec(sql);if(sql==='COMMIT')throw new Error('synthetic lost Project COMMIT acknowledgement');};
  assert.throws(()=>command.projectRecords.write(input),code('STORAGE_UNKNOWN'));assert.throws(()=>other.projectRecords.view(w,item.id),code('STORAGE_UNKNOWN'));
  const reopened=openWorkspaceStore(dir);t.after(()=>reopened.close());const actual=reopened.forActor(actor),receipt=actual.projectRecords.write(input);
  assert.equal(receipt.record.version,1);assert.deepEqual(actual.operationResult(w,input.operationId),receipt);assert.equal(actual.projectRecords.view(w,item.id).milestones.length,1);
});
test('PC03/06: exact v4 upgrades preserve all original rows/receipts and parent failure does not block old node facts', t => {
  const dir=mkdtempSync(join(tmpdir(),'aurora-project-v4-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const db=new DatabaseSync(join(dir,'aurora.sqlite')),w=randomUUID();db.exec(WORKSPACE_SCHEMA);db.exec(ROOT_SCHEMA);db.exec(CASE_PROJECT_SCHEMA);db.exec(CASE_RECORD_SCHEMA);
  db.exec('PRAGMA application_id=1096110657;PRAGMA user_version=4;PRAGMA foreign_keys=ON');db.prepare('INSERT INTO workspaces VALUES(1,?,?,?)').run(w,'原工作空间','2026-12-04T00:00:00.000Z');
  const old=createRootCommands(db,w,actor),a=old.createCase({workspaceId:w,operationId:randomUUID(),name:'原 Case'}),p=old.createProject({workspaceId:w,operationId:randomUUID(),caseId:a.id,name:'原 Project'});
  old.caseRecords.write({workspaceId:w,caseId:a.id,operationId:randomUUID(),expectedRevision:a.revision,action:'create',kind:'feedback',content:'原反馈',detail:'原来源',factAt:'2026-12-04T00:00:00Z',selectSummary:true});
  const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>String(r.name)),before=Object.fromEntries(tables.map(name=>[name,db.prepare(`SELECT * FROM ${name}`).all()]));db.close();
  const store=openWorkspaceStore(dir);t.after(()=>store.close());const after=new DatabaseSync(join(dir,'aurora.sqlite'));t.after(()=>after.close());
  for(const table of tables)assert.deepEqual(after.prepare(`SELECT * FROM ${table}`).all(),before[table]);assert.equal(after.prepare('PRAGMA user_version').get()?.user_version,10);
  const command=store.forActor(actor),node=command.projectRecords.write({workspaceId:w,projectId:p.id,operationId:randomUUID(),expectedRevision:1,expectedRound:1,action:'create_node',name:'已有节点'}).record;
  // Deliberate connection-local read failure, never a production bypass or fixture database deletion.
  const prepare=after.prepare.bind(after);after.prepare=sql=>{if(sql.includes('SELECT * FROM cases'))throw new Error('synthetic parent unavailable');return prepare(sql);};
  const unavailable=createRootCommands(after,w,actor);assert.throws(()=>unavailable.projectRecords.write({workspaceId:w,projectId:p.id,operationId:randomUUID(),expectedRevision:2,expectedRound:1,action:'create_node',name:'新计划'}),/parent unavailable/);
  const done=unavailable.projectRecords.write({workspaceId:w,projectId:p.id,operationId:randomUUID(),expectedRevision:2,expectedRound:1,action:'complete_node',recordId:node.id,expectedVersion:1});assert.equal(done.record.state,'done');assert.equal(unavailable.events(w,a.id,p.id).filter(e=>e.projectId===p.id).length,3);
});
