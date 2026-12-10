import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, mkdirSync, renameSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openWorkspaceStore, StorageInitializationError } from '../../src/server/storage.ts';

function isolated(t: { after(fn: () => void): void }): string {
  const root = mkdtempSync(join(tmpdir(), 'aurora-i01-schema-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function legacy(path: string): string {
  const db = new DatabaseSync(path);
  const id = randomUUID();
  db.exec(`CREATE TABLE workspaces (
    singleton INTEGER NOT NULL PRIMARY KEY CHECK (singleton = 1),
    id TEXT NOT NULL UNIQUE CHECK (length(id) > 0),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    created_at TEXT NOT NULL
  ) STRICT; PRAGMA application_id = 1096110657; PRAGMA user_version = 1`);
  db.prepare('INSERT INTO workspaces VALUES (1, ?, ?, ?)').run(id, 'Aurora', '2026-12-05T00:00:00.000Z');
  db.close();
  return id;
}

test('I01: new workspace has independent empty roots and current schema', t => {
  const root = isolated(t);
  openWorkspaceStore(root).close();
  const db = new DatabaseSync(join(root, 'aurora.sqlite'), { readOnly: true });
  t.after(() => db.close());
  assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, 16);
  for (const table of ['cases', 'projects', 'tasks', 'root_events', 'root_operations', 'root_counters']) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n, 0, `${table} must start empty`);
  }
});

test('I01: known skeleton v1 upgrades without replacing workspace or metadata', t => {
  const root = isolated(t);
  const id = legacy(join(root, 'aurora.sqlite'));
  const store = openWorkspaceStore(root);
  assert.deepEqual(store.workspace, { id, name: 'Aurora', createdAt: '2026-12-05T00:00:00.000Z' });
  store.close();
  const bytes = readFileSync(join(root, 'aurora.sqlite'));
  openWorkspaceStore(root).close();
  assert.deepEqual(readFileSync(join(root, 'aurora.sqlite')), bytes, 'warm v2 open must not write');
  const db = new DatabaseSync(join(root, 'aurora.sqlite'), { readOnly: true });
  t.after(() => db.close());
  assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, 16);
});

test('I01: unexpected trigger in v1 is rejected before any schema upgrade', t => {
  const root = isolated(t);
  const path = join(root, 'aurora.sqlite');
  legacy(path);
  const db = new DatabaseSync(path);
  db.exec('CREATE TRIGGER unexpected AFTER INSERT ON workspaces BEGIN SELECT 1; END');
  db.close();
  const bytes = readFileSync(path);
  assert.throws(() => openWorkspaceStore(root), /schema/i);
  assert.deepEqual(readFileSync(path), bytes);
});

test('I01: write-lock failure during upgrade preserves v1 bytes; a later explicit open can upgrade', t => {
  const root = isolated(t), path = join(root, 'aurora.sqlite');
  const id = legacy(path);
  const before = readFileSync(path);
  const blocker = new DatabaseSync(path);
  blocker.exec('BEGIN IMMEDIATE');
  try {
    assert.throws(() => openWorkspaceStore(root), /storage/u);
    assert.deepEqual(readFileSync(path), before);
    assert.equal(blocker.prepare('PRAGMA user_version').get()?.user_version, 1);
    assert.deepEqual(blocker.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row => row.name), ['workspaces']);
  } finally { blocker.exec('ROLLBACK'); blocker.close(); }
  const store = openWorkspaceStore(root); t.after(() => store.close());
  assert.equal(store.workspace.id, id);
});

test('I01: failed writable reopen preserves the real initialization error instead of double-close masking it', t => {
  const root = isolated(t), path = join(root, 'aurora.sqlite'), saved = `${path}.saved`;
  openWorkspaceStore(root).close();
  const bytes = readFileSync(path);
  const close = DatabaseSync.prototype.close;
  let pending = true;
  DatabaseSync.prototype.close = function() {
    close.call(this);
    if (pending) { pending = false; renameSync(path, saved); mkdirSync(path); }
  };
  try {
    assert.throws(() => openWorkspaceStore(root), (error: unknown) => error instanceof StorageInitializationError
      && error.cause instanceof Error && (error.cause as NodeJS.ErrnoException).code !== 'ERR_INVALID_STATE');
  } finally {
    DatabaseSync.prototype.close = close;
    rmdirSync(path); renameSync(saved, path);
  }
  assert.deepEqual(readFileSync(path), bytes);
});
