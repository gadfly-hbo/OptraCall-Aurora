import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../../src/server/config.ts';

test('defaults are independent Aurora user data paths on Linux and macOS', () => {
  assert.deepEqual(loadConfig({}, 'linux', '/users/test'), { dataDir: '/users/test/.local/share/OptraCall-Aurora', host: '127.0.0.1', port: 4319 });
  assert.equal(loadConfig({ XDG_DATA_HOME: '/data/user' }, 'linux', '/users/test').dataDir, '/data/user/OptraCall-Aurora');
  assert.equal(loadConfig({}, 'darwin', '/Users/test').dataDir, '/Users/test/Library/Application Support/OptraCall-Aurora');
  assert.equal(loadConfig({ AURORA_DATA_DIR: '/temporary/aurora', AURORA_PORT: '0' }, 'linux', '/users/test').port, 0);
});

test('invalid data paths, ports and bind hosts are rejected', () => {
  for (const value of ['', 'relative', './data', '../old', '/path\0invalid']) {
    assert.throws(() => loadConfig({ AURORA_DATA_DIR: value }, 'linux', '/users/test'), /absolute/);
  }
  assert.throws(() => loadConfig({ XDG_DATA_HOME: 'relative' }, 'linux', '/users/test'), /absolute/);
  for (const value of ['', '-1', '65536', '3.14', ' 4319', '4319 ', 'NaN', '1e3', '99999999999999999']) {
    assert.throws(() => loadConfig({ AURORA_PORT: value }, 'linux', '/users/test'), /AURORA_PORT/);
  }
  assert.throws(() => loadConfig({ AURORA_HOST: '0.0.0.0' }, 'linux', '/users/test'), /127\.0\.0\.1/);
});
