import type { ManagementDirectory, ManagementDetail, ManagementMutation } from '../shared/management-contracts.ts';
import type { CaseRoot, ProjectRoot, RootOwner } from '../shared/root-contracts.ts';

export class ManagementClientError extends Error {
  code: string; status: number | undefined; current: CaseRoot | ProjectRoot | undefined;
  constructor(code: string, status?: number, current?: CaseRoot | ProjectRoot) {
    super(code); this.name = 'ManagementClientError'; this.code = code; this.status = status; this.current = current;
  }
}
function record(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function str(value: unknown): value is string { return typeof value === 'string'; }
function id(value: unknown): value is string { return str(value) && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(value); }
function integer(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) >= 0; }
function owner(value: unknown): value is RootOwner | null {
  return value === null || (record(value) && str(value.name) && !!value.name.trim()
    && (value.kind === 'person' || (value.kind === 'local' && str(value.id) && !!value.id)));
}
function root(value: unknown): value is CaseRoot | ProjectRoot {
  if (!record(value) || !id(value.id) || !id(value.workspaceId) || !str(value.name) || !str(value.code)
    || !integer(value.revision) || value.revision < 1 || !integer(value.round) || value.round < 1
    || !record(value.creator) || value.creator.kind !== 'local' || !owner(value.creator) || !owner(value.owner)
    || !str(value.createdAt) || !str(value.updatedAt) || !Number.isFinite(Date.parse(value.createdAt)) || !Number.isFinite(Date.parse(value.updatedAt))) return false;
  return value.kind === 'case'
    ? str(value.background) && str(value.expectedOutcome) && ['high', 'normal', 'low'].includes(String(value.priority)) && ['active', 'observing', 'closed'].includes(String(value.status))
    : value.kind === 'project' && id(value.caseId) && str(value.scope) && str(value.expectedDelivery) && (value.dueDate === null || (str(value.dueDate) && /^\d{4}-\d{2}-\d{2}$/u.test(value.dueDate)
      && Number.isFinite(Date.parse(`${value.dueDate}T00:00:00.000Z`)) && new Date(`${value.dueDate}T00:00:00.000Z`).toISOString().slice(0, 10) === value.dueDate)) && ['active', 'closed'].includes(String(value.status));
}
function counts(value: unknown): boolean {
  return record(value) && ['total', 'done', 'review', 'unfinished'].every(field => integer(value[field]));
}
function directory(value: unknown): value is ManagementDirectory {
  if (!record(value) || value.contract !== 'aurora.management/1' || !record(value.workspace) || !id(value.workspace.id) || !str(value.workspace.name)
    || !str(value.workspace.createdAt) || !record(value.actor) || value.actor.kind !== 'local' || !owner(value.actor)
    || !Array.isArray(value.cases) || !Array.isArray(value.projects) || !record(value.taskCounts)) return false;
  const workspaceId = value.workspace.id, totals = value.taskCounts;
  return value.cases.every(item => root(item) && item.kind === 'case' && item.workspaceId === workspaceId && counts(totals[item.id]))
    && value.projects.every(item => root(item) && item.kind === 'project' && item.workspaceId === workspaceId && counts(totals[item.id]));
}
function detail(value: unknown): value is ManagementDetail {
  if (!record(value) || value.contract !== 'aurora.detail/1' || !root(value.item) || !counts(value.taskSummary)
    || !Array.isArray(value.projects) || !Array.isArray(value.events) || !Array.isArray(value.closures)) return false;
  const workspaceId = value.item.workspaceId;
  const rootId = value.item.id;
  const caseId = value.item.kind === 'case' ? value.item.id : value.item.caseId;
  return (value.parent === null || (root(value.parent) && value.parent.kind === 'case' && value.parent.workspaceId === workspaceId && value.parent.id === caseId))
    && value.projects.every(item => root(item) && item.kind === 'project' && item.workspaceId === workspaceId && item.caseId === caseId)
    && value.events.every(event => record(event) && id(event.id) && event.workspaceId === workspaceId && id(event.caseId)
      && str(event.kind) && ['case', 'project', 'task'].includes(event.kind) && id(event.subjectId) && integer(event.revision)
      && ['created', 'renamed', 'updated', 'status_changed', 'closed', 'reopened'].includes(String(event.action))
      && record(event.changes) && Object.values(event.changes).every(change => record(change) && Object.hasOwn(change, 'before') && Object.hasOwn(change, 'after'))
      && str(event.occurredAt) && Number.isFinite(Date.parse(event.occurredAt)) && record(event.actor) && event.actor.kind === 'local' && owner(event.actor) && event.caseId === caseId)
    && value.closures.every(closure => record(closure) && id(closure.id) && closure.workspaceId === workspaceId && integer(closure.round)
      && ['completed', 'terminated'].includes(String(closure.outcome)) && str(closure.reason) && record(closure.actor) && closure.actor.kind === 'local' && owner(closure.actor)
      && str(closure.occurredAt) && Number.isFinite(Date.parse(closure.occurredAt)) && closure.rootId === rootId
      && record(closure.snapshot) && integer(closure.snapshot.unfinishedTasks) && integer(closure.snapshot.unfinishedProjects)
      && (closure.reopen === null || (record(closure.reopen) && id(closure.reopen.id) && integer(closure.reopen.newRound)
        && str(closure.reopen.reason) && str(closure.reopen.occurredAt) && record(closure.reopen.actor) && closure.reopen.actor.kind === 'local' && owner(closure.reopen.actor))));
}

/** One transport for explicit management reads/commands. No automatic write retries. */
export function createManagementClient(fetchRequest: typeof fetch = globalThis.fetch) {
  async function request<T>(path: string, validate: (value: unknown) => value is T, payload?: object, signal?: AbortSignal): Promise<T> {
    let response: Response;
    const activeSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000);
    try {
      response = await fetchRequest(path, { method: payload === undefined ? 'GET' : 'POST',
        ...(payload === undefined ? {} : { headers: { 'Content-Type': 'application/json', 'X-Aurora-Request': '1' }, body: JSON.stringify(payload) }),
        signal: activeSignal,
      });
    } catch { throw new ManagementClientError(signal?.aborted ? 'ABORTED' : payload ? 'OUTCOME_UNKNOWN' : 'NETWORK_ERROR'); }
    let value: unknown;
    try { value = await response.json(); }
    catch { throw new ManagementClientError(payload ? 'OUTCOME_UNKNOWN' : 'INVALID_RESPONSE', response.status); }
    if (!response.ok) {
      const allowedCodes = ['INVALID_INPUT', 'INVALID_HOST', 'INVALID_ORIGIN', 'INVALID_MEDIA_TYPE', 'BODY_TOO_LARGE', 'FORBIDDEN', 'NOT_FOUND', 'PARENT_CLOSED', 'INVALID_STATE', 'REVISION_CONFLICT', 'OPERATION_CONFLICT', 'STORAGE_UNKNOWN'];
      const code = record(value) && record(value.error) && str(value.error.code) && allowedCodes.includes(value.error.code) ? value.error.code : 'HTTP_ERROR';
      const current = record(value) && root(value.current) ? value.current : undefined;
      throw new ManagementClientError(payload && (response.status >= 500 || code === 'STORAGE_UNKNOWN') ? 'OUTCOME_UNKNOWN' : code, response.status, current);
    }
    if (!validate(value)) throw new ManagementClientError(payload ? 'OUTCOME_UNKNOWN' : 'INVALID_RESPONSE', response.status);
    return value;
  }
  const mutation = (value: unknown): value is ManagementMutation => record(value) && value.contract === 'aurora.mutation/1' && root(value.item);
  return {
    directory: (signal?: AbortSignal) => request('/api/management', directory, undefined, signal),
    detail: (kind: 'case' | 'project', rootId: string, signal?: AbortSignal) => request(`/api/${kind === 'case' ? 'cases' : 'projects'}/${encodeURIComponent(rootId)}`, detail, undefined, signal),
    write: (path: string, payload: object) => request(path, mutation, payload),
    async resolve(path: string, payload: { operationId: string } & object): Promise<ManagementMutation> {
      const result = await request(`/api/operations/${encodeURIComponent(payload.operationId)}`, (value: unknown): value is { state: 'committed' | 'not_found'; item: CaseRoot | ProjectRoot | null } =>
        record(value) && value.contract === 'aurora.operation/1' && ((value.state === 'committed' && root(value.item)) || (value.state === 'not_found' && value.item === null)));
      // Not-found alone is not failure. Only this wholly local, durable-idempotent command is safe to retry unchanged.
      return result.item ? { contract: 'aurora.mutation/1', item: result.item } : request(path, mutation, payload);
    },
  };
}
