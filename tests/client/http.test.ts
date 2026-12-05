import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createAuroraClient } from '../../src/client/api.ts';
import { startLocalHost } from '../../src/server/local-host.ts';

test('the typed client reads the real local service and preserves workspace identity after restart', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'aurora-client-http-'));
  try {
    const first = await startLocalHost({ dataDir, host: '127.0.0.1', port: 0 });
    let firstWorkspace;
    try {
      const client = createAuroraClient({ baseUrl: first.origin });
      const health = await client.getHealth();
      assert.equal(health.storage.state, 'ready');
      assert.equal(health.integrations.pi.state, 'not_connected');
      assert.equal(health.integrations.semantica.state, 'not_connected');
      assert.equal(health.integrations.cloudKnowledge.state, 'not_configured');
      assert.equal(health.integrations.externalExecution.state, 'not_configured');
      firstWorkspace = await client.getWorkspace();
      assert.deepEqual(firstWorkspace.workspace, first.workspace);
      const cancelled = new AbortController();
      cancelled.abort();
      await assert.rejects(client.getWorkspace({ signal: cancelled.signal }), { code: 'ABORTED' });
    } finally {
      await first.close();
    }
    const reopened = await startLocalHost({ dataDir, host: '127.0.0.1', port: 0 });
    try {
      const client = createAuroraClient({ baseUrl: reopened.origin });
      assert.deepEqual(await client.getWorkspace(), firstWorkspace);
    } finally {
      await reopened.close();
    }
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});
