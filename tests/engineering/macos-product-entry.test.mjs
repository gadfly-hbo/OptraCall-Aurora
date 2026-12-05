import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openProductPage, productUrl } from '../../scripts/macos/open-product.mjs';
const commit = 'a'.repeat(40);
const item = { port: 4387, commit };
const healthy = async url => url.endsWith('/api/health')
  ? Response.json({ contract: 'aurora.health/1', service: 'optracall-aurora-local', status: 'ok', runtime: { commit } })
  : new Response('<html>actual product</html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
test('Mac UI: fixed loopback product URL rejects arbitrary ports and command text', () => {
  assert.equal(productUrl(4387), 'http://127.0.0.1:4387/cases');
  for (const port of [0, -1, 65536, 1.5, '4387', '4387;open elsewhere', '4387@external.invalid']) assert.throws(() => productUrl(port));
});
test('Mac UI: exact healthy product uses system open directly once with bounded timeout', async () => {
  const requests = [], opens = [];
  const result = await openProductPage(item, { platform: 'darwin', fetcher: async (url, options) => {
    requests.push(url); assert.equal(options.redirect, 'error'); assert.ok(options.signal instanceof AbortSignal); return healthy(url);
  }, execute: async (...args) => { opens.push(args); } });
  assert.deepEqual(requests, ['http://127.0.0.1:4387/api/health', 'http://127.0.0.1:4387/cases']);
  assert.equal(result.state, 'requested'); assert.equal(result.url, productUrl(4387));
  assert.equal(opens.length, 1); assert.equal(opens[0][0], '/usr/bin/open'); assert.deepEqual(opens[0][1], [result.url]);
  assert.equal(opens[0][2].timeout, 5000); assert.equal(opens[0][2].shell, undefined);
});
test('Mac UI: wrong version, failed health, missing HTML and unreadable endpoint never open', async () => {
  for (const fetcher of [async () => Response.json({ contract:'aurora.health/1',service:'optracall-aurora-local',status:'ok',runtime:{commit:'b'.repeat(40)} }),
    async () => new Response('', { status:503 }), async url => url.endsWith('/api/health') ? healthy(url) : new Response('', { status:404 }),
    async url => url.endsWith('/api/health') ? healthy(url) : Response.json({}), async () => { throw new Error('synthetic network failure'); }]) {
    let opened = false; const result = await openProductPage(item, { platform:'darwin', fetcher, execute:async () => { opened=true; } });
    assert.equal(opened, false); assert.equal(result.state, 'manual'); assert.equal(result.url, productUrl(item.port));
  }
});
test('Mac UI: native error or timeout retains manual URL without throwing Host failure', async () => {
  for (const code of ['ENOENT', 'ETIMEDOUT']) {
    const result = await openProductPage(item, { platform:'darwin', fetcher:healthy, execute:async () => { throw Object.assign(new Error('synthetic open error'), {code}); } });
    assert.equal(result.state, 'manual'); assert.equal(result.reason, 'automatic_open_failed'); assert.equal(result.url, productUrl(item.port));
  }
});
test('Mac UI: Linux checks return a manual address and never invoke a native browser', async () => {
  let opened=false; const result=await openProductPage(item,{platform:'linux',fetcher:healthy,execute:async()=>{opened=true;}});
  assert.equal(opened,false); assert.equal(result.state,'manual'); assert.equal(result.reason,'not_macos');
});
