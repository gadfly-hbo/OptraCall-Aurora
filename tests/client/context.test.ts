import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createAuroraClient } from '../../src/client/api.ts';
import { createAuroraBootstrap } from '../../src/client/bootstrap.ts';
import { useAuroraClient } from '../../src/client/context.ts';
import type { AuroraClient } from '../../src/client/api.ts';

test('the explicit React boundary provides transport without markup or network side effects', () => {
  let requests = 0;
  const suppliedClients: AuroraClient[] = [];
  function Consumer() {
    suppliedClients.push(useAuroraClient());
    return null;
  }
  const boundary = createAuroraBootstrap({
    children: createElement(Consumer),
    options: { fetch: async () => { requests += 1; throw new Error('Unexpected network work.'); } },
  });
  assert.equal(suppliedClients.length, 0);
  assert.equal(requests, 0);
  assert.equal(renderToStaticMarkup(boundary), '');
  assert.equal(typeof suppliedClients[0]?.getHealth, 'function');
  assert.equal(typeof suppliedClients[0]?.getWorkspace, 'function');
  assert.equal(requests, 0);
});

test('separate React boundaries preserve separately supplied clients', () => {
  const first = createAuroraClient({ baseUrl: 'http://127.0.0.1:4319' });
  const second = createAuroraClient({ baseUrl: 'http://127.0.0.1:4320' });
  const observed: AuroraClient[] = [];
  function Consumer() {
    observed.push(useAuroraClient());
    return null;
  }
  renderToStaticMarkup(createAuroraBootstrap({ client: first, children: createElement(Consumer) }));
  renderToStaticMarkup(createAuroraBootstrap({ client: second, children: createElement(Consumer) }));
  assert.deepEqual(observed, [first, second]);
});

test('a consumer outside an explicit boundary cannot silently create a global client', () => {
  function Consumer() {
    useAuroraClient();
    return null;
  }
  assert.throws(() => renderToStaticMarkup(createElement(Consumer)), /requires an AuroraClientProvider/u);
});
