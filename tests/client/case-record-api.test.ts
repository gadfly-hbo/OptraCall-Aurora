import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createManagementClient } from '../../src/client/management-api.ts';

function fixture() {
  const workspaceId = randomUUID(), caseId = randomUUID(), recordId = randomUUID(), operationId = randomUUID();
  const actor = { kind: 'local', id: 'synthetic', name: '合成记录人' }, at = '2026-12-05T00:00:00.000Z';
  const item = { kind: 'case', workspaceId, id: caseId, code: 'C-000001', name: '合成Case', creator: actor, owner: actor,
    revision: 2, createdAt: at, updatedAt: at, round: 1, status: 'active', priority: 'normal', background: '', expectedOutcome: '' };
  const record = { id: recordId, workspaceId, caseId, kind: 'feedback', code: 'F-000001', round: 1, version: 1, state: 'active',
    content: '合成观察', detail: '合成来源', person: actor.name, factAt: at, recordedAt: at, actor, change: 'created', changeReason: null,
    supersedes: null, replacedById: null, refs: [] };
  const selection = { id: randomUUID(), workspaceId, caseId, ref: { workspaceId, caseId, recordId, kind: 'feedback', version: 1 },
    previousId: null, revision: 2, selectedAt: at, actor, reason: null };
  const view = { contract: 'aurora.case-records/1', item, records: [record],
    summary: { selection, record, latestVersion: 1, currentState: 'active' }, summaryChanges: [selection] };
  const receipt = { contract: 'aurora.case-record-mutation/1', operationId, workspaceId, caseId, item, records: [record], summaryChange: selection };
  return { workspaceId, caseId, record, receipt, view, operationId };
}
const response = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });

test('I02B client: nested records/summary references and accurate history cannot cross their requested workspace/Case', async () => {
  const f = fixture(); let value: unknown = f.view;
  const api = createManagementClient(async () => response(value));
  assert.equal((await api.records(f.workspaceId, f.caseId)).summary!.record.version, 1);
  for (const bad of [
    { ...f.view, records: [{ ...f.record, workspaceId: randomUUID() }] },
    { ...f.view, summary: { ...f.view.summary, record: { ...f.record, caseId: randomUUID() } } },
    { ...f.view, summary: { ...f.view.summary, selection: { ...f.view.summary.selection, ref: { ...f.view.summary.selection.ref, version: 99 } } } },
    { ...f.view, item: { ...f.view.item, workspaceId: randomUUID() } },
  ]) {
    value = bad; await assert.rejects(api.records(f.workspaceId, f.caseId), { code: 'INVALID_RESPONSE' });
  }
  value = { contract: 'aurora.case-record-history/1', item: f.view.item, versions: [{ ...f.record, id: randomUUID() }] };
  await assert.rejects(api.recordHistory(f.workspaceId, f.caseId, f.record.id), { code: 'INVALID_RESPONSE' });
});

test('I02B client: lost acknowledgement resolves the original immutable receipt without posting or switching to latest', async () => {
  const f = fixture(), calls: string[] = [];
  const api = createManagementClient(async (url, init) => {
    calls.push(`${init?.method} ${url}`);
    if (init?.method === 'POST') throw new Error('synthetic dropped acknowledgement');
    return response({ contract: 'aurora.operation/1', state: 'committed', item: f.receipt });
  });
  const payload = Object.freeze({ workspaceId: f.workspaceId, operationId: f.operationId, expectedRevision: 1, action: 'create',
    kind: 'feedback', content: '合成观察', detail: '合成来源', factAt: '2026-12-04T00:00:00.000Z', selectSummary: true });
  await assert.rejects(api.writeRecord(f.workspaceId, f.caseId, payload), { code: 'OUTCOME_UNKNOWN' });
  assert.deepEqual(await api.resolveRecord(f.workspaceId, f.caseId, payload), f.receipt);
  assert.deepEqual(calls, [`POST /api/cases/${f.caseId}/records`, `GET /api/operations/${f.operationId}`]);
});

test('I02B client: only an atomically rejected original retry is known unapplied; inaccessible results stay unknown', async () => {
  const f = fixture(), payload = { workspaceId: f.workspaceId, operationId: f.operationId };
  for (const error of ['REVISION_CONFLICT', 'OPERATION_CONFLICT']) {
    const api = createManagementClient(async (_url, init) => init?.method === 'GET'
      ? response({ contract: 'aurora.operation/1', state: 'not_found', item: null })
      : new Response(JSON.stringify({ error: { code: error } }), { status: 409 }));
    await assert.rejects(api.resolveRecord(f.workspaceId, f.caseId, payload), (e: unknown) =>
      !!e && typeof e === 'object' && (e as { knownUnapplied?: boolean }).knownUnapplied === (error === 'REVISION_CONFLICT' ? true : undefined));
  }
  let posts = 0;
  const inaccessible = createManagementClient(async (_url, init) => { if (init?.method === 'POST') posts++;
    return new Response(JSON.stringify({ error: { code: 'FORBIDDEN' } }), { status: 403 }); });
  await assert.rejects(inaccessible.resolveRecord(f.workspaceId, f.caseId, payload), { code: 'FORBIDDEN' }); assert.equal(posts, 0);
});
