import { randomUUID } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, readlinkSync, constants } from 'node:fs';
import { dirname, join, parse, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { WorkspaceInfo } from '../shared/contracts.ts';
import { validateDataDirectory } from './config.ts';

export interface WorkspaceStore {
  readonly workspace: WorkspaceInfo;
  close(): void;
}

const APPLICATION_ID = 0x41555241;
const SCHEMA_VERSION = 1;
const FILE_DIRECTORIES = ['contents', 'staging', 'native', 'derived'] as const;
const SQLITE_SIDECARS = ['-journal', '-wal', '-shm'] as const;

export class StorageInitializationError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'StorageInitializationError';
  }
}

function statIfPresent(path: string): ReturnType<typeof lstatSync> | undefined {
  try {
    return lstatSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

function checkDirectory(path: string): void {
  const stat = statIfPresent(path);
  if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) {
    throw new StorageInitializationError('Aurora storage requires real directories, not symbolic links or files.');
  }
}

function checkStorageDirectoryPath(path: string): string {
  // macOS owns these aliases. Normalize only their verified system targets;
  // user-created links anywhere else remain a storage initialization error.
  if (process.platform === 'darwin') {
    for (const [alias, target] of [['/tmp', '/private/tmp'], ['/var', '/private/var']] as const) {
      if ((path === alias || path.startsWith(`${alias}/`))
        && statIfPresent(alias)?.isSymbolicLink()
        && resolve(dirname(alias), readlinkSync(alias)) === target) {
        path = `${target}${path.slice(alias.length)}`;
        break;
      }
    }
  }
  let current = parse(path).root;
  checkDirectory(current);
  for (const component of path.slice(current.length).split(sep).filter(Boolean)) {
    current = join(current, component);
    checkDirectory(current);
  }
  return path;
}

function readWorkspace(database: DatabaseSync): WorkspaceInfo {
  const tables = database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
  if (tables.length !== 1 || tables[0]?.name !== 'workspaces') {
    throw new StorageInitializationError('Incompatible Aurora database schema.');
  }
  const columns = database.prepare('PRAGMA table_info(workspaces)').all();
  if (columns.map((row) => `${row.name}:${row.type}:${row.notnull}:${row.pk}`).join('|') !== 'singleton:INTEGER:1:1|id:TEXT:1:0|name:TEXT:1:0|created_at:TEXT:1:0') {
    throw new StorageInitializationError('Incompatible Aurora database schema.');
  }
  const rows = database.prepare('SELECT singleton, id, name, created_at FROM workspaces').all();
  const row = rows[0];
  if (rows.length !== 1 || row?.singleton !== 1 || typeof row.id !== 'string'
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(row.id)
    || typeof row.name !== 'string' || row.name.trim().length === 0 || row.name.length > 200
    || typeof row.created_at !== 'string' || !Number.isFinite(Date.parse(row.created_at))
    || new Date(row.created_at).toISOString() !== row.created_at) {
    throw new StorageInitializationError('Incompatible Aurora workspace metadata.');
  }
  return Object.freeze({ id: row.id, name: row.name, createdAt: row.created_at });
}

export function openWorkspaceStore(dataDir: string): WorkspaceStore {
  let database: DatabaseSync | undefined;
  try {
    dataDir = checkStorageDirectoryPath(validateDataDirectory(dataDir));
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    for (const name of FILE_DIRECTORIES) checkDirectory(join(dataDir, name));

    const databasePath = join(dataDir, 'aurora.sqlite');
    // SQLite may recover a hot journal while merely reading a PRAGMA. This
    // skeleton has no recovery/WAL workflow, so preserve every sidecar before
    // opening either a foreign database or an interrupted Aurora database.
    for (const suffix of SQLITE_SIDECARS) {
      if (statIfPresent(`${databasePath}${suffix}`)) {
        throw new StorageInitializationError('Pending SQLite sidecar files require explicit recovery; Aurora storage was not opened.');
      }
    }
    const existing = statIfPresent(databasePath);
    if (existing && (!existing.isFile() || existing.isSymbolicLink() || existing.size === 0)) {
      throw new StorageInitializationError('Existing Aurora database is not a valid regular storage file.');
    }
    if (!existing) {
      closeSync(openSync(databasePath, constants.O_CREAT | constants.O_EXCL | constants.O_RDWR, 0o600));
    }
    database = new DatabaseSync(databasePath, { readOnly: existing !== undefined });
    const version = database.prepare('PRAGMA user_version').get()?.user_version;
    const applicationId = database.prepare('PRAGMA application_id').get()?.application_id;
    if (existing && version !== SCHEMA_VERSION) {
      throw new StorageInitializationError('Unsupported Aurora schema version.');
    }
    if (existing && applicationId !== APPLICATION_ID) {
      throw new StorageInitializationError('Existing database is not an Aurora storage database.');
    }
    if (!existing) {
      database.exec('BEGIN IMMEDIATE');
      try {
        database.exec(`CREATE TABLE workspaces (
          singleton INTEGER NOT NULL PRIMARY KEY CHECK (singleton = 1),
          id TEXT NOT NULL UNIQUE CHECK (length(id) > 0),
          name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
          created_at TEXT NOT NULL
        ) STRICT`);
        database.prepare('INSERT INTO workspaces (singleton, id, name, created_at) VALUES (1, ?, ?, ?)')
          .run(randomUUID(), 'Aurora', new Date().toISOString());
        database.exec(`PRAGMA application_id = ${APPLICATION_ID}; PRAGMA user_version = ${SCHEMA_VERSION}; COMMIT`);
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
    if (database.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok') {
      throw new StorageInitializationError('Aurora database integrity check failed.');
    }
    database.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000');
    const workspace = readWorkspace(database);
    for (const name of FILE_DIRECTORIES) mkdirSync(join(dataDir, name), { recursive: true, mode: 0o700 });
    let closed = false;
    const openedDatabase = database;
    return {
      workspace,
      close() {
        if (!closed) {
          openedDatabase.close();
          closed = true;
        }
      },
    };
  } catch (error) {
    database?.close();
    if (error instanceof StorageInitializationError) throw error;
    throw new StorageInitializationError('Unable to initialize Aurora local storage.', error);
  }
}
