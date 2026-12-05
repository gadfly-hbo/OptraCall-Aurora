import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { startLocalHost } from '../../src/server/local-host.ts';

test('I02B: real HTTP persists exact summary/history, protects input and resolves the original operation after restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'aurora-record-http-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  let host = await startLocalHost({ dataDir: dir, port: 0 }); t.after(() => host.close());
  const workspaceId = host.workspace.id;
  const item = host.management.createCase({ workspaceId, operationId: randomUUID(), name: '合成 HTTP Case' });
  const path = `/api/cases/${item.id}/records`, op = randomUUID();
  const payload = { workspaceId, operationId: op, expectedRevision: 1, action: 'create', kind: 'feedback',
    content: '真实HTTP的合成观察', detail: '手工测试来源', factAt: '2026-12-04T10:30:00+08:00', selectSummary: true };
  const post = (body: object, headers: Record<string, string> = {}) => fetch(host.origin + path, { method: 'POST',
    headers: { Origin: host.origin, 'Content-Type': 'application/json', 'X-Aurora-Request': '1', ...headers }, body: JSON.stringify(body) });
  assert.equal((await post(payload, { Origin: 'https://foreign.invalid' })).status, 403);
  assert.equal((await post({ ...payload, actor: { id: 'spoof' } })).status, 400);
  assert.equal((await post({ ...payload, refs: [{ id: 'claimed-knowledge', version: 1 }] })).status, 400);
  const response = await post(payload); assert.equal(response.status, 201);
  const receipt = await response.json();
  assert.equal(receipt.contract, 'aurora.case-record-mutation/1');
  const recordId = receipt.records[0].id;
  assert.equal((await post({ ...payload, content: 'same ID, different payload' })).status, 409);
  const correction = await post({ workspaceId, operationId: randomUUID(), expectedRevision: receipt.item.revision,
    action: 'correct', recordId, expectedVersion: 1, content: '更正后的事实', detail: payload.detail,
    factAt: payload.factAt, reason: '登记更正' });
  assert.equal(correction.status, 201);
  await host.close(); host = await startLocalHost({ dataDir: dir, port: 0 });
  const view = await (await fetch(host.origin + path)).json();
  assert.equal(view.summary.record.version, 1); assert.equal(view.summary.latestVersion, 2);
  const history = await (await fetch(`${host.origin}${path}/${recordId}`)).json();
  assert.deepEqual(history.versions.map((r: { version: number }) => r.version), [2, 1]);
  const recovered = await (await fetch(`${host.origin}/api/operations/${op}`)).json();
  assert.equal(recovered.state, 'committed'); assert.deepEqual(recovered.item, receipt);
  const other = host.management.createCase({ workspaceId, operationId: randomUUID(), name: '合成不同Case' });
  assert.equal((await fetch(`${host.origin}/api/cases/${other.id}/records/${recordId}`)).status, 404);
});
