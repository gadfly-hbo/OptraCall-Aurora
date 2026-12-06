import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { startLocalHost } from '../../src/server/local-host.ts';

async function fixture(t: { after(fn: () => void | Promise<void>): void }) {
  const dataDir = mkdtempSync(join(tmpdir(), 'aurora-i02-http-'));
  const host = await startLocalHost({ dataDir, port: 0 });
  t.after(async () => { await host.close(); rmSync(dataDir, { recursive: true, force: true }); });
  async function request(path: string, body?: object, headers?: Record<string, string>) {
    const response = await fetch(host.origin + path, body === undefined ? {} : {
      method: 'POST', headers: { Origin: host.origin, 'Content-Type': 'application/json', 'X-Aurora-Request': '1', ...headers }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as any };
  }
  const input = (name = '合成事项') => ({ workspaceId: host.workspace.id, operationId: randomUUID(), name });
  return { dataDir, host, request, input };
}

test('I02 HTTP: real C/P creation, explicit owner and idempotent original receipt persist across Host reopen', async t => {
  const { host, dataDir, request, input } = await fixture(t);
  const empty = await request('/api/management');
  assert.equal(empty.status, 200); assert.deepEqual(empty.body.cases, []); assert.deepEqual(empty.body.projects, []);
  const create = input();
  const first = await request('/api/cases', create);
  assert.equal(first.status, 201);
  const a = first.body.item;
  assert.equal(a.revision, 1); assert.equal(a.kind, 'case'); assert.equal(a.creator.kind, 'local');
  const project = await request('/api/projects', { ...input('合成项目'), caseId: a.id, owner: null, dueDate: '2028-02-29' });
  assert.equal(project.status, 201); assert.equal(project.body.item.owner, null);
  assert.equal((await request(`/api/cases/${a.id}/update`, { ...input('已改名'), expectedRevision: 1 })).status, 200);
  const replay = await request('/api/cases', create);
  assert.deepEqual(replay.body.item, a);
  assert.equal((await request('/api/cases', { ...create, name: '同键异载荷' })).status, 409);
  await host.close();
  const reopened = await startLocalHost({ dataDir, port: 0 }); t.after(() => reopened.close());
  const detail = await (await fetch(`${reopened.origin}/api/projects/${project.body.item.id}`)).json() as any;
  assert.equal(detail.item.caseId, a.id); assert.equal(detail.item.dueDate, '2028-02-29');
});

test('I02 HTTP: revision conflicts preserve input/current basis; no-op does not add event', async t => {
  const { request, input } = await fixture(t);
  const created = await request('/api/cases', input()); assert.equal(created.status, 201);
  const id = created.body.item.id;
  const a = await request(`/api/cases/${id}/update`, { ...input('更正名称'), background: '真实保存背景', expectedRevision: 1 });
  assert.equal(a.status, 200); assert.equal(a.body.item.revision, 2);
  const stale = Object.freeze({ ...input('保留我的输入'), expectedRevision: 1 });
  const conflict = await request(`/api/cases/${id}/update`, stale);
  assert.equal(conflict.status, 409); assert.equal(conflict.body.error.code, 'REVISION_CONFLICT');
  assert.equal(conflict.body.current.revision, 2); assert.equal(stale.name, '保留我的输入');
  const before = await request(`/api/cases/${id}`);
  assert.equal((await request(`/api/cases/${id}/update`, { ...input('更正名称'), background: '真实保存背景', expectedRevision: 2 })).body.item.revision, 2);
  assert.equal((await request(`/api/cases/${id}`)).body.events.length, before.body.events.length);
});

test('I02 HTTP: close/reopen retains rounds, does not cascade and rechecks closed parent for new work', async t => {
  const { request, input } = await fixture(t);
  const created = await request('/api/cases', input()); assert.equal(created.status, 201);
  const a = created.body.item;
  const project = await request('/api/projects', { ...input(), caseId: a.id }); assert.equal(project.status, 201);
  const p = project.body.item;
  assert.equal((await request(`/api/cases/${a.id}/status`, { ...input(), name: undefined, expectedRevision: 1, status: 'observing' })).status, 200);
  assert.equal((await request(`/api/cases/${a.id}/close`, { workspaceId: a.workspaceId, operationId: randomUUID(), expectedRevision: 2, outcome: 'completed', reason: '合成结束依据' })).status, 200);
  assert.equal((await request(`/api/projects/${p.id}`)).body.item.status, 'active');
  assert.equal((await request('/api/projects', { ...input(), caseId: a.id })).status, 409);
  assert.equal((await request(`/api/projects/${p.id}/update`, { workspaceId: a.workspaceId, operationId: randomUUID(), expectedRevision: 1, scope: '扩大范围' })).status, 409);
  const correction = await request(`/api/projects/${p.id}/update`, { ...input('名称纠错'), expectedRevision: 1, reason: '更正错字' });
  assert.equal(correction.status, 200);
  const closedProject = await request(`/api/projects/${p.id}/close`, { workspaceId: a.workspaceId, operationId: randomUUID(), expectedRevision: 2, outcome: 'terminated', reason: '保留项目结束事实' });
  assert.equal(closedProject.status, 200);
  const reopenProject = { workspaceId: a.workspaceId, operationId: randomUUID(), expectedRevision: 3, reason: '开始新一轮' };
  assert.equal((await request(`/api/projects/${p.id}/reopen`, reopenProject)).status, 409);
  const reopened = await request(`/api/cases/${a.id}/reopen`, { workspaceId: a.workspaceId, operationId: randomUUID(), expectedRevision: 3, reason: '新一轮验证' });
  assert.equal(reopened.body.item.round, 2);
  assert.equal((await request(`/api/projects/${p.id}`)).body.item.status, 'closed');
  assert.equal((await request(`/api/projects/${p.id}/reopen`, reopenProject)).body.item.round, 2);
  const history = (await request(`/api/cases/${a.id}`)).body;
  assert.equal(history.closures[0].reason, '合成结束依据');
  assert.equal(history.closures[0].reopen.reason, '新一轮验证');
  assert.equal(new Set(history.events.map((e: any) => e.id)).size, history.events.length);
});

test('I02 HTTP: write guards reject forged scope/actor, absent or hostile Origin, wrong media/header and malformed/oversize JSON', async t => {
  const { host, request, input } = await fixture(t);
  const created = await request('/api/cases', input()); assert.equal(created.status, 201);
  assert.equal((await request('/api/cases', { ...input(), workspaceId: randomUUID() })).status, 403);
  assert.equal((await request('/api/cases', { ...input(), actor: { id: 'spoof' } })).status, 400);
  assert.equal((await request('/api/cases', input(), { Origin: 'http://evil.invalid' })).status, 403);
  assert.equal((await request('/api/cases', input(), { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await request('/api/cases', input(), { 'X-Aurora-Request': '' })).status, 403);
  for (const [body, expected] of [['{broken', 400], ['x'.repeat(140000), 413]] as const) {
    const response = await fetch(host.origin + '/api/cases', { method: 'POST', headers: { Origin: host.origin, 'Content-Type': 'application/json', 'X-Aurora-Request': '1' }, body });
    assert.equal(response.status, expected); assert.ok(!(await response.text()).includes('Error:'));
  }
  assert.equal((await fetch(host.origin + '/api/cases', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Aurora-Request': '1' }, body: '{}' })).status, 403);
  assert.equal((await request(`/api/cases/${randomUUID()}`)).status, 404);
});

test('I02 HTTP: business event failure rolls back closure, state, revision and operation; original operation can then be retried', async t => {
  const { request, input, dataDir } = await fixture(t);
  const created = await request('/api/cases', input()); assert.equal(created.status, 201);
  const a = created.body.item;
  const db = new DatabaseSync(join(dataDir, 'aurora.sqlite')); t.after(() => db.close());
  db.exec("CREATE TRIGGER cp_failure BEFORE INSERT ON cp_events BEGIN SELECT RAISE(ABORT,'synthetic cp event failure'); END");
  const close = { workspaceId: a.workspaceId, operationId: randomUUID(), expectedRevision: 1, outcome: 'terminated', reason: '结束依据' };
  const failed = await request(`/api/cases/${a.id}/close`, close);
  assert.equal(failed.status, 500); assert.ok(!JSON.stringify(failed.body).includes('synthetic'));
  assert.equal((await request(`/api/cases/${a.id}`)).body.item.status, 'active');
  assert.equal(db.prepare('SELECT count(*) AS n FROM root_closures').get()?.n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM root_operations WHERE id=?').get(close.operationId)?.n, 0);
  db.exec('DROP TRIGGER cp_failure');
  assert.equal((await request(`/api/cases/${a.id}/close`, close)).status, 200);
});

test('PC03/06 HTTP: Project records use URL scope, immutable exact history, same events and survive Host restart', async t => {
  const {host,dataDir,request,input}=await fixture(t),a=(await request('/api/cases',input())).body.item;
  const p=(await request('/api/projects',{...input('真实 Project'),caseId:a.id})).body.item;
  const payload={workspaceId:host.workspace.id,operationId:randomUUID(),expectedRevision:1,expectedRound:1,action:'create_node',name:'真实节点',dueDate:'2028-02-29'};
  const route=`/api/projects/${p.id}/records`,created=await request(route,payload);assert.equal(created.status,201);
  const node=created.body.record;assert.equal(node.caseId,a.id);assert.equal(node.projectId,p.id);
  assert.equal((await request(route,{...payload,operationId:randomUUID(),projectId:p.id})).status,400);
  assert.equal((await request(route,{...payload,operationId:randomUUID(),actor:{id:'forged'}})).status,400);
  assert.equal((await request(route,{...payload,operationId:randomUUID(),refs:[{kind:'delivery',version:1}]})).status,400);
  assert.equal((await request(route,{...payload,operationId:randomUUID()},{Origin:'http://foreign.invalid'})).status,403);
  assert.equal((await request(`/api/cases/${a.id}`)).body.events.filter((e:any)=>e.id&&e.action==='milestone_created').length,1);
  const other=(await request('/api/projects',{...input('其他 Project'),caseId:a.id})).body.item;assert.equal((await request(`/api/projects/${other.id}/records/${node.id}`)).status,404);
  assert.equal((await request(route,{...payload,operationId:randomUUID(),expectedRevision:2,action:'complete_node',recordId:node.id,expectedVersion:1,name:undefined,dueDate:undefined})).status,201);
  await host.close();const reopened=await startLocalHost({dataDir,port:0});t.after(()=>reopened.close());
  const history=await(await fetch(`${reopened.origin}${route}/${node.id}`)).json() as any;assert.deepEqual(history.versions.map((r:any)=>r.version),[2,1]);assert.equal(history.versions[1].name,'真实节点');
  const original=await(await fetch(`${reopened.origin}/api/operations/${payload.operationId}`)).json() as any;assert.deepEqual(original.item,created.body);
});
