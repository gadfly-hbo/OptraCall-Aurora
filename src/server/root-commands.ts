import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync, SQLInputValue, SQLOutputValue } from 'node:sqlite';
import type {
  CreateCaseInput, CreateProjectInput, CreateTaskInput, LocalActor, ManagementRoot,
  RenameRootInput, RootByKind, RootEvent, RootKind, RootOwner,
} from '../shared/root-contracts.ts';

export type RootErrorCode = 'INVALID_INPUT' | 'FORBIDDEN' | 'NOT_FOUND' | 'PARENT_CLOSED'
  | 'REVISION_CONFLICT' | 'OPERATION_CONFLICT' | 'STORAGE_UNKNOWN';
export class RootCommandError extends Error {
  readonly code: RootErrorCode;
  readonly current: ManagementRoot | undefined;
  constructor(code: RootErrorCode, current?: ManagementRoot) {
    super(`Aurora root command: ${code}`);
    this.name = 'RootCommandError'; this.code = code; this.current = current;
  }
}
function fail(code: RootErrorCode, current?: ManagementRoot): never { throw new RootCommandError(code, current); }
type Row = Record<string, SQLOutputValue>;
const tables = { case: 'cases', project: 'projects', task: 'tasks' } as const;
const poisoned = new WeakSet<DatabaseSync>();
export function rootStorageAvailable(db: DatabaseSync): boolean {
  return !poisoned.has(db) && db.isOpen;
}
const commonKeys = ['workspaceId', 'operationId', 'name', 'owner'];

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function keys(value: unknown, allowed: readonly string[]): asserts value is Record<string, unknown> {
  if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) fail('INVALID_INPUT');
}
function text(value: unknown, max = 200, empty = false): string {
  if (typeof value !== 'string' || value.length > max || (!empty && !value.trim())) fail('INVALID_INPUT');
  return value;
}
function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(value)) fail('INVALID_INPUT');
  return value;
}
function owner(value: unknown): RootOwner | null {
  if (value === null) return null;
  if (!object(value)) fail('INVALID_INPUT');
  if (value.kind === 'local') {
    keys(value, ['kind', 'id', 'name']);
    return { kind: 'local', id: text(value.id), name: text(value.name) };
  }
  if (value.kind === 'person') {
    keys(value, ['kind', 'name']);
    return { kind: 'person', name: text(value.name) };
  }
  return fail('INVALID_INPUT');
}
function date(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)
    || !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`))
    || new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value) fail('INVALID_INPUT');
  return value;
}
function priority(value: unknown): 'high' | 'normal' | 'low' {
  if (value === undefined) return 'normal';
  if (value !== 'high' && value !== 'normal' && value !== 'low') fail('INVALID_INPUT');
  return value;
}
/** Internal request digest only; this is not KC48's RFC8785 content fingerprint. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (object(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
function fromRow<K extends RootKind>(kind: K, row: Row): RootByKind[K] {
  const base = {
    kind, id: String(row.id), workspaceId: String(row.workspace_id), code: String(row.code), name: String(row.name),
    creator: { kind: 'local' as const, id: String(row.creator_id), name: String(row.creator_name) },
    owner: row.owner_json === null ? null : owner(JSON.parse(String(row.owner_json))),
    revision: Number(row.revision), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
  const details = kind === 'case'
    ? { background: row.background, expectedOutcome: row.expected_outcome, priority: row.priority, status: row.status, round: row.round }
    : kind === 'project'
      ? { caseId: row.case_id, scope: row.scope, expectedDelivery: row.expected_delivery, dueDate: row.due_date, status: row.status }
      : { caseId: row.case_id, projectId: row.project_id, summary: row.summary, purpose: row.purpose, dueDate: row.due_date, priority: row.priority, status: row.status };
  return { ...base, ...details } as unknown as RootByKind[K];
}

/** Each repository owns one root table. The application coordinates shared short transactions. */
function repository<K extends RootKind>(db: DatabaseSync, workspaceId: string, kind: K) {
  const table = tables[kind];
  return {
    get(id: string): RootByKind[K] {
      const row = db.prepare(`SELECT * FROM ${table} WHERE workspace_id=? AND id=?`).get(workspaceId, uuid(id));
      return row ? fromRow(kind, row) : fail('NOT_FOUND');
    },
    list(): RootByKind[K][] {
      return db.prepare(`SELECT * FROM ${table} WHERE workspace_id=? ORDER BY code`).all(workspaceId).map(row => fromRow(kind, row));
    },
    insert(fields: Record<string, SQLInputValue>): RootByKind[K] {
      const columns = Object.keys(fields);
      db.prepare(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`).run(...Object.values(fields));
      return this.get(String(fields.id));
    },
    rename(before: RootByKind[K], name: string, time: string): RootByKind[K] {
      const result = db.prepare(`UPDATE ${table} SET name=?,revision=revision+1,updated_at=? WHERE workspace_id=? AND id=? AND revision=?`)
        .run(name, time, workspaceId, before.id, before.revision);
      if (result.changes !== 1) fail('REVISION_CONFLICT', this.get(before.id));
      return this.get(before.id);
    },
  };
}

export interface RootCommands {
  newOperationId(): string;
  createCase(input: CreateCaseInput): RootByKind['case'];
  createProject(input: CreateProjectInput): RootByKind['project'];
  createTask(input: CreateTaskInput): RootByKind['task'];
  get<K extends RootKind>(kind: K, workspaceId: string, id: string): RootByKind[K];
  list<K extends RootKind>(kind: K, workspaceId: string): RootByKind[K][];
  rename<K extends RootKind>(kind: K, input: RenameRootInput): RootByKind[K];
  events(workspaceId: string, caseId: string): RootEvent[];
}

/** Call only from trusted Host composition. This capability is never serialized to HTTP/Pi. */
export function createRootCommands(db: DatabaseSync, workspaceId: string, suppliedActor: LocalActor): RootCommands {
  uuid(workspaceId);
  const parsedActor = owner(suppliedActor);
  if (parsedActor?.kind !== 'local') fail('FORBIDDEN');
  const actor = Object.freeze(parsedActor);
  const repos = { case: repository(db, workspaceId, 'case'), project: repository(db, workspaceId, 'project'), task: repository(db, workspaceId, 'task') };
  function scope(input: unknown): void {
    if (input !== workspaceId) fail('FORBIDDEN');
    if (poisoned.has(db)) fail('STORAGE_UNKNOWN');
  }
  function rootKind(value: RootKind): void { if (!Object.hasOwn(tables, value)) fail('INVALID_INPUT'); }
  function operation<T extends ManagementRoot>(operationId: string, request: object, action: () => T): T {
    uuid(operationId);
    const digest = createHash('sha256').update(canonical({ workspaceId, actor, ...request })).digest('hex');
    db.exec('BEGIN IMMEDIATE');
    try {
      const previous = db.prepare('SELECT * FROM root_operations WHERE id=?').get(operationId);
      if (previous) {
        if (previous.workspace_id !== workspaceId || previous.actor_id !== actor.id || previous.request_digest !== digest) fail('OPERATION_CONFLICT');
        const original = JSON.parse(String(previous.result_json)) as T;
        db.exec('COMMIT');
        return original;
      }
      const result = action();
      db.prepare('INSERT INTO root_operations VALUES (?,?,?,?,?,?)')
        .run(operationId, workspaceId, actor.id, digest, JSON.stringify(result), new Date().toISOString());
      db.exec('COMMIT');
      return result;
    } catch (error) {
      try { db.exec('ROLLBACK'); }
      catch {
        // COMMIT may be durable with a lost acknowledgement. Quarantine every capability.
        poisoned.add(db);
        try { db.close(); } catch { /* Keep the original outcome unknown. */ }
        fail('STORAGE_UNKNOWN');
      }
      throw error;
    }
  }
  function appendEvent(root: ManagementRoot, operationId: string, before: string | null): void {
    db.prepare('INSERT INTO root_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
      randomUUID(), workspaceId, root.kind, root.id, root.kind === 'case' ? root.id : root.caseId,
      root.kind === 'project' ? root.id : root.kind === 'task' ? root.projectId : null,
      root.kind === 'task' ? root.id : null, root.revision, before === null ? 'created' : 'renamed',
      actor.id, actor.name, operationId, JSON.stringify({ name: { before, after: root.name } }), root.updatedAt,
    );
  }
  function parents(caseId: string, projectId: string | null): RootOwner {
    const parentCase = repos.case.get(caseId);
    if (parentCase.status === 'closed') fail('PARENT_CLOSED');
    if (projectId) {
      const project = repos.project.get(projectId);
      if (project.caseId !== caseId) fail('INVALID_INPUT');
      if (project.status === 'closed') fail('PARENT_CLOSED');
      return project.owner ?? parentCase.owner ?? actor;
    }
    return parentCase.owner ?? actor;
  }
  function create<K extends RootKind>(kind: K, input: CreateCaseInput | CreateProjectInput | CreateTaskInput): RootByKind[K] {
    rootKind(kind); scope(input.workspaceId);
    const extra = kind === 'case' ? ['background', 'expectedOutcome', 'priority']
      : kind === 'project' ? ['caseId', 'scope', 'expectedDelivery', 'dueDate']
        : ['caseId', 'projectId', 'summary', 'purpose', 'dueDate', 'priority'];
    keys(input, [...commonKeys, ...extra]);
    const data = input as unknown as Record<string, unknown>;
    const name = text(data.name).trim();
    const selectedOwner = data.owner === undefined ? undefined : owner(data.owner);
    const caseId = kind === 'case' ? null : uuid(data.caseId);
    const projectId = kind === 'task' && data.projectId !== undefined && data.projectId !== null ? uuid(data.projectId) : null;
    const details: Record<string, SQLInputValue> = kind === 'case'
      ? { background: text(data.background ?? '', 20000, true), expected_outcome: text(data.expectedOutcome ?? '', 20000, true), priority: priority(data.priority), status: 'active', round: 1 }
      : kind === 'project'
        ? { case_id: caseId, scope: text(data.scope ?? '', 20000, true), expected_delivery: text(data.expectedDelivery ?? '', 20000, true), due_date: date(data.dueDate), status: 'active' }
        : { case_id: caseId, project_id: projectId, summary: text(data.summary ?? '', 20000, true), purpose: text(data.purpose ?? '', 20000, true), due_date: date(data.dueDate), priority: priority(data.priority), status: 'draft' };
    return operation(input.operationId, { action: 'create', kind, name, owner: selectedOwner ?? null, inheritOwner: selectedOwner === undefined, ...details }, () => {
      const inherited = caseId ? parents(caseId, projectId) : actor;
      const resolvedOwner = selectedOwner === undefined ? inherited : selectedOwner;
      const next = db.prepare(`INSERT INTO root_counters VALUES (?,?,1)
        ON CONFLICT(workspace_id,kind) DO UPDATE SET value=value+1 RETURNING value`).get(workspaceId, kind);
      const time = new Date().toISOString();
      const result = repos[kind].insert({ id: randomUUID(), workspace_id: workspaceId,
        code: `${kind[0]!.toUpperCase()}-${String(next!.value).padStart(6, '0')}`, name,
        creator_id: actor.id, creator_name: actor.name, owner_json: resolvedOwner === null ? null : JSON.stringify(resolvedOwner),
        revision: 1, created_at: time, updated_at: time, ...details,
      }) as RootByKind[K];
      appendEvent(result, input.operationId, null);
      return result;
    });
  }
  return {
    newOperationId: () => randomUUID(),
    createCase: input => create('case', input),
    createProject: input => create('project', input),
    createTask: input => create('task', input),
    get(kind, targetWorkspace, id) {
      rootKind(kind); scope(targetWorkspace);
      return repos[kind].get(id) as RootByKind[typeof kind];
    },
    list(kind, targetWorkspace) {
      rootKind(kind); scope(targetWorkspace);
      return repos[kind].list() as RootByKind[typeof kind][];
    },
    rename(kind, input) {
      rootKind(kind); scope(input.workspaceId);
      keys(input, ['workspaceId', 'operationId', 'id', 'expectedRevision', 'name']);
      const id = uuid(input.id), name = text(input.name).trim();
      if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1) fail('INVALID_INPUT');
      return operation(input.operationId, { action: 'rename', kind, id, name, expectedRevision: input.expectedRevision }, () => {
        const repo = repos[kind];
        const before = repo.get(id);
        if (before.revision !== input.expectedRevision) fail('REVISION_CONFLICT', before);
        // Name correction remains possible for closed parents; no status/new-work mutation.
        if (before.name === name) return before as RootByKind[typeof kind];
        const after = repo.rename(before as never, name, new Date().toISOString());
        appendEvent(after, input.operationId, before.name);
        return after as RootByKind[typeof kind];
      });
    },
    events(targetWorkspace, caseId) {
      scope(targetWorkspace); repos.case.get(caseId);
      return db.prepare('SELECT * FROM root_events WHERE workspace_id=? AND case_id=? ORDER BY occurred_at,id').all(workspaceId, caseId).map(row => ({
        id: String(row.id), workspaceId, kind: row.kind as RootKind, subjectId: String(row.subject_id),
        caseId: String(row.case_id), projectId: row.project_id as string | null, taskId: row.task_id as string | null,
        revision: Number(row.revision), action: row.action as RootEvent['action'],
        actor: { kind: 'local', id: String(row.actor_id), name: String(row.actor_name) },
        operationId: String(row.operation_id), occurredAt: String(row.occurred_at), changes: JSON.parse(String(row.changes_json)) as RootEvent['changes'],
      }));
    },
  };
}
