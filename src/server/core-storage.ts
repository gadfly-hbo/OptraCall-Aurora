import {teamJournal} from './team.ts';
import {entrusted} from './entrusted.ts';
import {linkWork} from './link-work.ts';
import {MEMORY_SCHEMA,validMemory} from './memory-schema.ts';
import type {mailRecords} from './agent-mail-store.ts';
import {pendingDeviceJob} from './device-eligibility.ts';
import {AGENT_MAIL_SCHEMA} from './agent-mail-schema.ts';
import {MARKET_SCHEMA} from './market-schema.ts';
import {PROVISION_SCHEMA,CLOUD_SCHEMA} from './cloud/schema.ts';
import {ASSISTANT_SCHEMA,ASSISTANCE_SCHEMA} from './assistant-schema.ts';
import {WORKSPACE_HUB_SCHEMA,LOCAL_SETTINGS_SCHEMA,MARKET_SETTINGS_SCHEMA,MODEL_SETTINGS_SCHEMA} from './workspace-hub-schema.ts';
import {BUSINESS_MATERIAL_SCHEMA} from './business-material-schema.ts';
import {MATERIAL_SCHEMA} from './material-schema.ts';
import {GOAL_MANAGEMENT_SCHEMA} from './goal-management-schema.ts';
import type {KnowledgeReceptionCommands} from './knowledge-reception.ts';
import {KNOWLEDGE_RECEPTION_SCHEMA} from './knowledge-reception-schema.ts';
import {KNOWLEDGE_MANAGEMENT_SCHEMA,KNOWLEDGE_OUTBOUND_SCHEMA} from './knowledge-management-schema.ts';
import {migrateKnowledgePackageSchema} from './knowledge-package-schema.ts';
import {KNOWLEDGE_SCHEMA} from './knowledge-schema.ts';
import {KNOWLEDGE_SOURCE_SCHEMA} from './knowledge-source-schema.ts';
import {ACCEPTANCE_SCHEMA} from './acceptance-schema.ts';
import {DELIVERY_SCHEMA} from './delivery-schema.ts';
import {SELF_COMPLETION_SCHEMA} from './self-completion-schema.ts';
import {CASE_STRATEGY_SCHEMA} from './case-strategy-schema.ts';
import {GOAL_SCHEMA} from './goal-schema.ts';
import {migrateCaseTransfer} from './case-transfer-migration.ts';
import {backupBeforeCaseTransfer} from './case-transfer-backup.ts';
import {COLLABORATION_SCHEMA} from './collaboration-schema.ts';
import {createContentCommands} from './content-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {PackageMaterialCommands} from './knowledge-package-materials.ts';
import {CONTENT_SCHEMA} from './content-schema.ts';
import { BRIEF_SCHEMA } from './brief-schema.ts';
import { randomUUID } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, readlinkSync, realpathSync, constants } from 'node:fs';
import { dirname, join, parse, resolve, sep } from 'node:path';
import {buddyOutbox} from './buddy-outbox.ts';
import { DatabaseSync } from 'node:sqlite';
import type { WorkspaceInfo } from '../shared/contracts.ts';
import { validateDataDirectory } from './config.ts';
import { CASE_PROJECT_SCHEMA, ROOT_SCHEMA, SCHEMA_VERSION, WORKSPACE_SCHEMA, hasExpectedSchema } from './root-schema.ts';
import { PROJECT_RECORD_SCHEMA } from './project-record-schema.ts';
import { CASE_RECORD_SCHEMA } from './case-record-schema.ts';
import { TASK_SCHEMA } from './task-schema.ts';
import { createRootCommands, packageAccess, rootStorageAvailable } from './root-commands.ts';
import type { RootCommands, CoreCommands, RecordBinder } from './root-commands.ts';
import type { LocalActor } from '../shared/root-contracts.ts';
import {migrateTaskAlignmentSchema} from './task-alignment-schema.ts';

import {validDecisionStore,gsaDecisions} from './gsa-decisions.ts';
import {GSA_DECISION_SCHEMA} from './gsa-decision-schema.ts';
import {GSA_DRAFT_SCHEMA} from './gsa-draft-schema.ts';
import {gsaDrafts,validDraftStore} from './gsa-drafts.ts';
import {generation} from './workspace-generation.ts';
export interface WorkspaceStorage<Commands> {
  readonly dataDir:string;
  readonly rootDir:string;
  readonly workspace: WorkspaceInfo;
  readonly available: boolean;
  /** Trusted Host composition only; never populated from HTTP request fields. */
  personalInbox(actor:LocalActor):ReturnType<typeof entrusted>['personal'];
  outboxForActor(actor:LocalActor,commands:CoreCommands):ReturnType<typeof buddyOutbox>;
  forActor(actor: LocalActor): Commands;
  contentsForActor(actor:LocalActor):ContentCommands;
  packagesForActor(actor:LocalActor):PackageMaterialCommands;
  receptionsForActor(actor:LocalActor):KnowledgeReceptionCommands;
  close(): void;
}

const APPLICATION_ID = 0x41555241;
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

export function validateDatabase(database: DatabaseSync): { version: number; workspace: WorkspaceInfo } {
  const version = Number(database.prepare('PRAGMA user_version').get()?.user_version);
  if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, SCHEMA_VERSION].includes(version)) throw new StorageInitializationError('Unsupported Aurora schema version.');
  if (database.prepare('PRAGMA application_id').get()?.application_id !== APPLICATION_ID) {
    throw new StorageInitializationError('Existing database is not an Aurora storage database.');
  }
  if (!hasExpectedSchema(database, version)) throw new StorageInitializationError('Incompatible Aurora database schema.');
  if (database.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok'
    || (version>=36&&!validMemory(database)) || database.prepare('PRAGMA foreign_key_check').all().length > 0
    || (version>=37&&!validDraftStore(database,readWorkspace(database).id))
    || (version>=38&&!validDecisionStore(database,readWorkspace(database).id))) {
    throw new StorageInitializationError('Aurora database integrity check failed.');
  }
  return { version, workspace: readWorkspace(database) };
}

function checkDatabasePath(databasePath: string) {
  // SQLite may recover a hot journal while merely reading a PRAGMA. This
  // skeleton has no recovery/WAL workflow, so preserve every sidecar before
  // opening either a foreign database or an interrupted Aurora database.
  for (const suffix of SQLITE_SIDECARS) {
    if (statIfPresent(`${databasePath}${suffix}`)) {
      throw new StorageInitializationError('Pending SQLite sidecar files require explicit recovery; Aurora storage was not opened.');
    }
  }
  const existing = statIfPresent(databasePath);
  if (existing && (!existing.isFile() || existing.nlink !== 1 || existing.uid !== process.getuid?.() || existing.size === 0)) {
    throw new StorageInitializationError('Existing Aurora database is not a valid regular storage file.');
  }
  return existing;
}

export function originalWorkspaceId(root: string): string {
  // A generation token locates a directory. Only the retained original can establish ownership.
  const path = join(root, 'aurora.sqlite');
  if (!checkDatabasePath(path)) throw new StorageInitializationError('Missing original workspace identity.');
  const original = new DatabaseSync(path, { readOnly: true });
  try { return validateDatabase(original).workspace.id; }
  finally { original.close(); }
}

/** Host coordination needs a verified root before any generation or business file is opened. */
export function prepareWorkspaceRoot(dataDir: string): string {
  const root = checkStorageDirectoryPath(validateDataDirectory(dataDir));
  mkdirSync(root, { recursive: true, mode: 0o700 });
  if (realpathSync(root) !== root) throw new StorageInitializationError('Unsafe workspace root.');
  return root;
}

// Storage implementation for trusted callers only. Production root ownership
// and the active-generation check stay with the existing local Host.
type CoreStore=WorkspaceStorage<CoreCommands>;
export interface IndependentStore extends WorkspaceStorage<RootCommands>{
  decisionsForActor(actor:LocalActor,token:string,active:()=>string):ReturnType<typeof gsaDecisions>;
  draftsForActor(actor:LocalActor,token:string,active:()=>string):ReturnType<typeof gsaDrafts>;
  team:ReturnType<typeof teamJournal>;
  linkForActor(actor:LocalActor,commands:RootCommands):ReturnType<typeof linkWork>;
  mailForActor(actor:LocalActor):ReturnType<typeof mailRecords>;
}
type HostRecords={bind:RecordBinder;mail:typeof mailRecords};
export function openCoreStore(dataDir:string):CoreStore;
export function openCoreStore(dataDir:string,records:HostRecords):IndependentStore;
export function openCoreStore(dataDir:string,records?:HostRecords):CoreStore {
  let database: DatabaseSync | undefined;
  try {
    const rootDir=prepareWorkspaceRoot(dataDir);
    dataDir=generation(rootDir).dir;
    for (const name of FILE_DIRECTORIES) checkDirectory(join(dataDir, name));

    const databasePath = join(dataDir, 'aurora.sqlite');
    const existing = checkDatabasePath(databasePath);
    if (!existing && dataDir !== rootDir) throw new StorageInitializationError('Missing active generation.');
    if (!existing) {
      closeSync(openSync(databasePath, constants.O_CREAT | constants.O_EXCL | constants.O_RDWR, 0o600));
    }
    if (existing) {
      // Validate read-only before allowing SQLite to perform any write/recovery.
      database = new DatabaseSync(databasePath, { readOnly: true });
      const { workspace } = validateDatabase(database);
      if (dataDir !== rootDir && originalWorkspaceId(rootDir) !== workspace.id) {
        throw new StorageInitializationError('Restored workspace identity mismatch.');
      }
      database.close();
      database = undefined;
    }
    database = new DatabaseSync(databasePath);
    database.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000');
    if (!existing || validateDatabase(database).version < SCHEMA_VERSION) {
      // SQLite cannot change this setting within a transaction. Recheck the
      // complete old schema/data only AFTER acquiring the write lock below.
      database.exec('PRAGMA foreign_keys = OFF');
      database.exec('BEGIN IMMEDIATE');
      try {
        // Recheck under the write lock; another Host may already have upgraded.
        const version = existing ? validateDatabase(database).version : 0;
        if (version < SCHEMA_VERSION) {
          if(version>0)backupBeforeCaseTransfer(databasePath,dataDir,version);
          if (version === 0) {
            database.exec(WORKSPACE_SCHEMA);
            database.prepare('INSERT INTO workspaces (singleton, id, name, created_at) VALUES (1, ?, ?, ?)')
              .run(randomUUID(), 'Aurora', new Date().toISOString());
          }
          if (version < 2) database.exec(ROOT_SCHEMA);
          if (version < 3) database.exec(CASE_PROJECT_SCHEMA);
          if (version < 4) database.exec(CASE_RECORD_SCHEMA);
          if (version < 5) database.exec(PROJECT_RECORD_SCHEMA);
          if (version < 6) database.exec(TASK_SCHEMA);
          if (version < 7) database.exec(BRIEF_SCHEMA);
          if (version < 8) database.exec(CONTENT_SCHEMA);
          if (version < 9) database.exec(COLLABORATION_SCHEMA);
          if(version<10){
            if (!hasExpectedSchema(database, 9) || database.prepare('PRAGMA foreign_key_check').all().length) throw new StorageInitializationError('Incompatible Aurora database before Task migration.');
            migrateTaskAlignmentSchema(database);
          }
          if(version<11){
          if(!hasExpectedSchema(database,10))throw new StorageInitializationError('Incompatible Aurora database before Case transfer.');
          migrateCaseTransfer(database);
          }
          if(version<12)database.exec(GOAL_SCHEMA);
          if(version<13)database.exec(CASE_STRATEGY_SCHEMA);
          if(version<14)database.exec(SELF_COMPLETION_SCHEMA);
          if(version<15)database.exec(DELIVERY_SCHEMA);
          if(version<16)database.exec(ACCEPTANCE_SCHEMA);
          if(version<17)database.exec(KNOWLEDGE_SCHEMA);
          if(version<18)database.exec(KNOWLEDGE_SOURCE_SCHEMA);
          if(version<19)database.exec(KNOWLEDGE_MANAGEMENT_SCHEMA);
          if(version<20)migrateKnowledgePackageSchema(database);
          if(version<21)database.exec(KNOWLEDGE_RECEPTION_SCHEMA);
          if(version<22)database.exec(GOAL_MANAGEMENT_SCHEMA);
          if(version<23)database.exec(MATERIAL_SCHEMA);
          if(version<24)database.exec(BUSINESS_MATERIAL_SCHEMA);
          if(version<25)database.exec(WORKSPACE_HUB_SCHEMA);
          if(version<26)database.exec(LOCAL_SETTINGS_SCHEMA);
          if(version<27)database.exec(MODEL_SETTINGS_SCHEMA);
          if(version<28)database.exec(ASSISTANT_SCHEMA);
          if(version<29)database.exec(CLOUD_SCHEMA);
          if(version<30)database.exec(PROVISION_SCHEMA);
          if(version<31)database.exec(MARKET_SCHEMA);
          if(version<32)database.exec(KNOWLEDGE_OUTBOUND_SCHEMA);
          if(version<33)database.exec(MARKET_SETTINGS_SCHEMA);
          if(version<34)database.exec(AGENT_MAIL_SCHEMA);
          if(version<35)database.exec(ASSISTANCE_SCHEMA);
          if(version<36)database.exec(MEMORY_SCHEMA);
          if(version<37)database.exec(GSA_DRAFT_SCHEMA);
          if(version<38)database.exec(GSA_DECISION_SCHEMA);
          database.exec(`PRAGMA application_id = ${APPLICATION_ID}`);
          database.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
        }
        validateDatabase(database);
        database.exec('COMMIT');
      } catch (error) {
        if (database.isTransaction) database.exec('ROLLBACK');
        throw error;
      } finally {
        database.exec('PRAGMA foreign_keys = ON');
      }
    }
    const workspace = validateDatabase(database).workspace;
    for (const name of FILE_DIRECTORIES) mkdirSync(join(dataDir, name), { recursive: true, mode: 0o700 });
    let closed = false;
    let lastWorkspace = workspace;
    const openedDatabase = database;
    function contentsForActor(actor:LocalActor){
      if(closed)throw new StorageInitializationError('Aurora storage is closed.');
      return createContentCommands(openedDatabase,workspace.id,actor,dataDir);
    }
    function packages(actor:LocalActor){
      if(closed)throw new StorageInitializationError('Workspace store is closed.');
      return packageAccess(openedDatabase,workspace.id,actor,contentsForActor(actor));
    }
    return {
      rootDir,dataDir,
      get workspace() { if(!closed&&openedDatabase.isOpen)lastWorkspace=readWorkspace(openedDatabase);return lastWorkspace; },
      get available() { return !closed && rootStorageAvailable(openedDatabase); },
      personalInbox(actor){return entrusted(openedDatabase,workspace.id,actor).personal;},
      outboxForActor(actor,commands){return buddyOutbox(openedDatabase,workspace.id,actor,commands,contentsForActor(actor));},
      forActor(actor) {
        const contents=contentsForActor(actor);
        return records ? createRootCommands(openedDatabase,workspace.id,actor,contents,records.bind)
          : createRootCommands(openedDatabase,workspace.id,actor,contents,{deviceBusy:id=>pendingDeviceJob(rootDir,dataDir,workspace.id,id)});
      },
      ...(records&&{decisionsForActor:(actor:LocalActor,token:string,active:()=>string)=>gsaDecisions(openedDatabase,workspace.id,actor,token,active),
        draftsForActor:(actor:LocalActor,token:string,active:()=>string)=>
        gsaDrafts(openedDatabase,{workspaceId:workspace.id,actorId:actor.id,generation:token},active,actor),
        team:teamJournal(openedDatabase,workspace.id),linkForActor:(actor:LocalActor,commands:RootCommands)=>linkWork(openedDatabase,workspace.id,actor,commands,contentsForActor(actor)),mailForActor:(actor:LocalActor)=>records.mail(openedDatabase,workspace.id,actor.id)}),
      receptionsForActor(actor){return packages(actor).receptions();},
      packagesForActor(actor){return packages(actor).materials;},
      contentsForActor,
      close() {
        if (!closed) {
          if (openedDatabase.isOpen) {try{lastWorkspace=readWorkspace(openedDatabase);}catch{/* Preserve the last valid identity during shutdown/quarantine. */}openedDatabase.close();}
          closed = true;
        }
      },
    };
  } catch (error) {
    // Preserve the initialization cause even if releasing a live handle fails.
    try { if (database?.isOpen) database.close(); } catch { /* Original error wins. */ }
    if (error instanceof StorageInitializationError) throw error;
    throw new StorageInitializationError('Unable to initialize Aurora local storage.', error);
  }
}
