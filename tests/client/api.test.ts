import assert from 'node:assert/strict';
import test from 'node:test';
import { AuroraClientError, createAuroraClient } from '../../src/client/api.ts';

function health() {
  return {
    contract: 'aurora.health/1', service: 'optracall-aurora-local', status: 'ok',
    storage: { state: 'ready', schemaVersion: 38 },
    integrations: {
      pi: { targetVersion: '1.10.0', state: 'not_connected' },
      semantica: { targetVersion: '0.7.0', state: 'not_connected' },
      cloudKnowledge: { state: 'not_configured' },
      externalExecution: { state: 'not_configured' },
    },
  };
}

function workspace() {
  return { contract: 'aurora.workspace/1', workspace: { id: 'workspace-new', name: 'Local workspace', createdAt: '2026-12-05T10:00:00.000Z' } };
}

function rejectsWith(code: string, status?: number) {
  return (error: unknown) => {
    assert.ok(error instanceof AuroraClientError);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    assert.ok(!error.message.includes('sensitive'));
    assert.equal(error.cause, undefined);
    return true;
  };
}

test('uses read-only same-origin routes and preserves explicit integration states', async () => {
  const requests: { url: string; method: string | undefined }[] = [];
  const fetchRequest: typeof fetch = async (input, init) => {
    requests.push({ url: String(input), method: init?.method });
    return Response.json(String(input).endsWith('/health') ? health() : workspace());
  };
  const client = createAuroraClient({ fetch: fetchRequest });
  assert.deepEqual(await client.getHealth(), health());
  assert.deepEqual(await client.getWorkspace(), workspace());
  assert.deepEqual(requests, [
    { url: '/api/health', method: 'GET' },
    { url: '/api/workspace', method: 'GET' },
  ]);
});

test('rejects incompatible health contracts and misleading integration readiness', async () => {
  const candidates = [
    { ...health(), contract: 'aurora.health/2' },
    { ...health(), status: 'error' },
    { ...health(), storage: { state: 'error', schemaVersion: 1 } },
    { ...health(), storage: { state: 'ready', schemaVersion: 1 } },
    { ...health(), storage: { state: 'ready', schemaVersion: 7 } },
    { ...health(), storage: { state: 'ready', schemaVersion: 37 } },
    { ...health(), storage: { state: 'ready', schemaVersion: 33 } },
    { ...health(), storage: { state: 'ready', schemaVersion: 36 } },
    { ...health(), integrations: { ...health().integrations, pi: { targetVersion: '1.10.0', state: 'ready' } } },
    { ...health(), integrations: { ...health().integrations, semantica: { targetVersion: '0.8.0', state: 'not_connected' } } },
    { ...health(), integrations: { ...health().integrations, cloudKnowledge: { state: 'ready' } } },
    { ...health(), integrations: { ...health().integrations, externalExecution: { state: 'ready' } } },
    { ...health(), integrations: null },
    null,
  ];
  for (const body of candidates) {
    const client = createAuroraClient({ fetch: async () => Response.json(body) });
    await assert.rejects(client.getHealth(), rejectsWith('INVALID_RESPONSE'));
  }
});

test('rejects invalid workspace identity and metadata instead of inventing defaults', async () => {
  const candidates = [
    { ...workspace(), contract: 'aurora.workspace/0' },
    { ...workspace(), workspace: { ...workspace().workspace, id: '' } },
    { ...workspace(), workspace: { ...workspace().workspace, name: '   ' } },
    { ...workspace(), workspace: { ...workspace().workspace, createdAt: 'not-a-date' } },
    { ...workspace(), workspace: null },
  ];
  for (const body of candidates) {
    const client = createAuroraClient({ fetch: async () => Response.json(body) });
    await assert.rejects(client.getWorkspace(), rejectsWith('INVALID_RESPONSE'));
  }
});

test('reports HTTP failure safely without echoing a response body or retrying', async () => {
  let requests = 0;
  const client = createAuroraClient({ fetch: async () => {
    requests += 1;
    return new Response('sensitive internal path and token', { status: 403 });
  } });
  await assert.rejects(client.getHealth(), rejectsWith('HTTP_ERROR', 403));
  assert.equal(requests, 1);
});

test('distinguishes invalid JSON from transport failure without leaking errors', async () => {
  const invalid = createAuroraClient({ fetch: async () => new Response('sensitive malformed JSON') });
  await assert.rejects(invalid.getHealth(), rejectsWith('INVALID_RESPONSE'));
  const unavailable = createAuroraClient({ fetch: async () => { throw new Error('sensitive URL'); } });
  await assert.rejects(unavailable.getWorkspace(), rejectsWith('NETWORK_ERROR'));
});

test('passes the original AbortSignal to fetch and preserves cancellation as cancellation', async () => {
  const controller = new AbortController();
  let requests = 0;
  const client = createAuroraClient({ fetch: async (_input, init) => {
    requests += 1;
    assert.equal(init?.signal, controller.signal);
    return await new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
    });
  } });
  const pending = client.getWorkspace({ signal: controller.signal });
  controller.abort(new Error('sensitive user-supplied abort reason'));
  await assert.rejects(pending, rejectsWith('ABORTED'));
  assert.equal(requests, 1);
});

test('an already cancelled request performs no network work', async () => {
  const controller = new AbortController();
  controller.abort();
  let requests = 0;
  const client = createAuroraClient({ fetch: async () => { requests += 1; return Response.json(health()); } });
  await assert.rejects(client.getHealth({ signal: controller.signal }), rejectsWith('ABORTED'));
  assert.equal(requests, 0);
});

test('an explicit service URL is used without copying credentials or query data', async () => {
  const requests: string[] = [];
  const client = createAuroraClient({ baseUrl: 'http://127.0.0.1:4319/', fetch: async input => {
    requests.push(String(input));
    return Response.json(workspace());
  } });
  await client.getWorkspace();
  assert.deepEqual(requests, ['http://127.0.0.1:4319/api/workspace']);
  for (const baseUrl of ['file:///sensitive', 'http://user:sensitive@localhost/', 'http://localhost/?sensitive=1', 'http://localhost/#sensitive']) {
    assert.throws(() => createAuroraClient({ baseUrl }), rejectsWith('INVALID_CONFIGURATION'));
  }
});
