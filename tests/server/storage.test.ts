import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openWorkspaceStore } from '../../src/server/storage.ts';

function isolated(t: { after(fn: () => void): void }): string {
  const directory = mkdtempSync(join(tmpdir(), 'aurora-storage-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function digest(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

test('bootstrap persists one workspace and no business seed across reopen', (t) => {
  const dataDir = join(isolated(t), 'new-aurora');
  const first = openWorkspaceStore(dataDir);
  const original = { ...first.workspace };
  first.close();
  const reopened = openWorkspaceStore(dataDir);
  t.after(() => reopened.close());
  assert.deepEqual(reopened.workspace, original, 'workspace identity and creation time must survive a restart');
  const database = new DatabaseSync(join(dataDir, 'aurora.sqlite'), { readOnly: true });
  try {
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 1);
    assert.deepEqual(database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name), ['workspaces']);
    assert.equal(database.prepare('SELECT count(*) AS count FROM workspaces').get()?.count, 1);
  } finally {
    database.close();
  }
  assert.deepEqual(readdirSync(dataDir).filter((name) => name !== 'aurora.sqlite').sort(), ['contents', 'derived', 'native', 'staging']);
});

test('unsupported schema is rejected without modifying the existing database', (t) => {
  const dataDir = join(isolated(t), 'aurora');
  openWorkspaceStore(dataDir).close();
  const path = join(dataDir, 'aurora.sqlite');
  const database = new DatabaseSync(path);
  database.exec('PRAGMA user_version = 99');
  database.close();
  const before = digest(path);
  assert.throws(() => openWorkspaceStore(dataDir), /schema version/i);
  assert.equal(digest(path), before);
});

test('corrupt and foreign databases are rejected in place', (t) => {
  const root = isolated(t);
  const corrupt = join(root, 'corrupt');
  mkdirSync(corrupt);
  const corruptPath = join(corrupt, 'aurora.sqlite');
  writeFileSync(corruptPath, 'private pre-existing bytes');
  const corruptBefore = digest(corruptPath);
  assert.throws(() => openWorkspaceStore(corrupt), /storage|database/i);
  assert.equal(digest(corruptPath), corruptBefore);

  const foreign = join(root, 'foreign');
  mkdirSync(foreign);
  const foreignPath = join(foreign, 'aurora.sqlite');
  const database = new DatabaseSync(foreignPath);
  database.exec('CREATE TABLE private_records (value TEXT); INSERT INTO private_records VALUES (\'keep\')');
  database.close();
  const foreignBefore = digest(foreignPath);
  assert.throws(() => openWorkspaceStore(foreign), /storage|database|schema/i);
  assert.equal(digest(foreignPath), foreignBefore);
});

test('invalid directory and symlink paths preserve their original targets', (t) => {
  const root = isolated(t);
  const file = join(root, 'existing-file');
  writeFileSync(file, 'keep directory error evidence');
  assert.throws(() => openWorkspaceStore(file));
  assert.equal(readFileSync(file, 'utf8'), 'keep directory error evidence');

  const target = join(root, 'untouched');
  mkdirSync(target);
  const linked = join(root, 'linked');
  symlinkSync(target, linked);
  assert.throws(() => openWorkspaceStore(linked), /storage|directory|symbolic/i);
  assert.deepEqual(readdirSync(target), []);
});

test('normal close is idempotent and does not read sibling legacy data', (t) => {
  const root = isolated(t);
  const legacy = join(root, '.optracall');
  mkdirSync(legacy);
  writeFileSync(join(legacy, 'old.json'), '{ invalid legacy data');
  const store = openWorkspaceStore(join(root, 'aurora'));
  store.close();
  assert.doesNotThrow(() => store.close());
  assert.equal(readFileSync(join(legacy, 'old.json'), 'utf8'), '{ invalid legacy data');
});

test('invalid workspace metadata and missing singleton are not silently rebuilt', (t) => {
  const root = isolated(t);
  for (const mutation of ['DELETE FROM workspaces', "UPDATE workspaces SET created_at = 'unknown'"]) {
    const dataDir = join(root, mutation.startsWith('DELETE') ? 'missing' : 'invalid');
    openWorkspaceStore(dataDir).close();
    const path = join(dataDir, 'aurora.sqlite');
    const database = new DatabaseSync(path);
    database.exec(mutation);
    database.close();
    const before = digest(path);
    assert.throws(() => openWorkspaceStore(dataDir), /metadata/i);
    assert.equal(digest(path), before);
  }
});

test('reserved file directories and database symbolic links cannot redirect writes', (t) => {
  const root = isolated(t);
  const outside = join(root, 'outside');
  mkdirSync(outside);
  const dataDir = join(root, 'aurora');
  mkdirSync(dataDir);
  symlinkSync(outside, join(dataDir, 'contents'));
  assert.throws(() => openWorkspaceStore(dataDir), /directories|symbolic/i);
  assert.deepEqual(readdirSync(outside), []);
  assert.deepEqual(readdirSync(dataDir), ['contents']);

  const databaseDir = join(root, 'linked-database');
  mkdirSync(databaseDir);
  const original = join(outside, 'original-file');
  writeFileSync(original, 'do not replace');
  symlinkSync(original, join(databaseDir, 'aurora.sqlite'));
  assert.throws(() => openWorkspaceStore(databaseDir), /regular storage file/i);
  assert.equal(readFileSync(original, 'utf8'), 'do not replace');
});
