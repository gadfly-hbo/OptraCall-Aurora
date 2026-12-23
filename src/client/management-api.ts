import {generation} from './workspace-generation.ts';
import {materialReferences} from './material-api.ts';
import {announceLocalChange} from './local-change.ts';
import type { ManagementDirectory, ManagementDetail, ManagementMutation } from '../shared/management-contracts.ts';
import type { CaseRoot, ProjectRoot, RootOwner } from '../shared/root-contracts.ts';
import type { CaseRecord, CaseRecordHistory, CaseRecordReceipt, CaseRecordsView, SummarySelection } from '../shared/case-record-contracts.ts';
import type { ProjectRecord, ProjectRecordHistory, ProjectRecordReceipt, ProjectRecordsView } from '../shared/project-record-contracts.ts';

export class ManagementClientError extends Error {
  /** Set only after a checked-not-found original local command is safely retried and rejected atomically. */
  knownUnapplied?: boolean;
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
  if (value.milestoneSummary !== undefined && value.milestoneSummary !== null && (!record(value.milestoneSummary)
    || !integer(value.milestoneSummary.total) || !integer(value.milestoneSummary.unfinished))) return false;
  return (value.parent === null || (root(value.parent) && value.parent.kind === 'case' && value.parent.workspaceId === workspaceId && value.parent.id === caseId))
    && value.projects.every(item => root(item) && item.kind === 'project' && item.workspaceId === workspaceId && item.caseId === caseId)
    && value.events.every(event => record(event) && id(event.id) && event.workspaceId === workspaceId && id(event.caseId)
      && str(event.kind) && ['case', 'project', 'task'].includes(event.kind) && id(event.subjectId) && integer(event.revision)
      && ['created', 'renamed', 'updated', 'status_changed', 'closed', 'reopened', 'decision_created', 'decision_corrected', 'decision_replaced', 'decision_withdrawn',
        'feedback_created', 'feedback_corrected', 'feedback_inactivated', 'summary_selected', 'milestone_created', 'milestone_changed', 'agreement_saved', 'brief_saved','collaboration_changed','task_organized','task_terminated','task_restored','self_completed','self_corrected','delivery_received','delivery_repaired','delivery_reviewed','review_corrected','gap_communicated','review_task_created'].includes(String(event.action))
      && record(event.changes) && Object.values(event.changes).every(change => record(change) && Object.hasOwn(change, 'before') && Object.hasOwn(change, 'after'))
      && str(event.occurredAt) && Number.isFinite(Date.parse(event.occurredAt)) && record(event.actor) && event.actor.kind === 'local' && owner(event.actor) && event.caseId === caseId)
    && value.closures.every(closure => record(closure) && id(closure.id) && closure.workspaceId === workspaceId && integer(closure.round)
      && ['completed', 'terminated'].includes(String(closure.outcome)) && str(closure.reason) && record(closure.actor) && closure.actor.kind === 'local' && owner(closure.actor)
      && str(closure.occurredAt) && Number.isFinite(Date.parse(closure.occurredAt)) && closure.rootId === rootId
      && record(closure.snapshot) && integer(closure.snapshot.unfinishedTasks) && integer(closure.snapshot.unfinishedProjects)
      && (closure.snapshot.milestones === undefined || Array.isArray(closure.snapshot.milestones) && closure.snapshot.milestones.every(n =>
        record(n) && id(n.id) && integer(n.version) && n.version > 0 && str(n.name) && n.state === 'pending'))
      && (closure.reopen === null || (record(closure.reopen) && id(closure.reopen.id) && integer(closure.reopen.newRound)
        && str(closure.reopen.reason) && str(closure.reopen.occurredAt) && record(closure.reopen.actor) && closure.reopen.actor.kind === 'local' && owner(closure.reopen.actor))));
}

function instant(value: unknown): value is string {
  return str(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}
function caseRecord(value: unknown, workspaceId: string, caseId: string): value is CaseRecord {
  if (!record(value) || value.workspaceId !== workspaceId || value.caseId !== caseId || !id(value.id)
    || !str(value.code) || !integer(value.round) || value.round < 1 || !integer(value.version) || value.version < 1
    || value.materials!==undefined&&!materialReferences(value.materials,workspaceId)
    || !str(value.content) || !value.content.trim() || !str(value.detail) || !str(value.person) || !value.person.trim()
    || !instant(value.factAt) || !instant(value.recordedAt) || !record(value.actor) || value.actor.kind !== 'local' || !owner(value.actor)
    || !['created', 'corrected', 'replaced', 'withdrawn', 'inactivated'].includes(String(value.change))
    || !(value.changeReason === null || str(value.changeReason)) || !Array.isArray(value.refs) || value.refs.length !== 0) return false;
  if (value.kind === 'decision') {
    return ['active', 'replaced', 'withdrawn'].includes(String(value.state))
      && (value.supersedes === null || (record(value.supersedes) && id(value.supersedes.recordId) && integer(value.supersedes.version) && value.supersedes.version > 0))
      && (value.replacedById === null || id(value.replacedById));
  }
  return value.kind === 'feedback' && ['active', 'inactive'].includes(String(value.state)) && !!value.detail.trim()
    && value.supersedes === null && value.replacedById === null;
}
function selection(value: unknown, workspaceId: string, caseId: string): value is SummarySelection {
  return record(value) && id(value.id) && value.workspaceId === workspaceId && value.caseId === caseId
    && record(value.ref) && value.ref.workspaceId === workspaceId && value.ref.caseId === caseId && value.ref.kind === 'feedback'
    && id(value.ref.recordId) && integer(value.ref.version) && value.ref.version > 0
    && (value.previousId === null || id(value.previousId)) && integer(value.revision) && value.revision > 0
    && instant(value.selectedAt) && record(value.actor) && value.actor.kind === 'local' && owner(value.actor)
    && (value.reason === null || str(value.reason));
}
function recordsView(value: unknown, workspaceId: string, caseId: string): value is CaseRecordsView {
  if (!record(value) || value.contract !== 'aurora.case-records/1' || !root(value.item) || value.item.kind !== 'case'
    || value.item.workspaceId !== workspaceId || value.item.id !== caseId) return false;
  const item = value.item;
  if (!Array.isArray(value.records)
    || !value.records.every(r => caseRecord(r, workspaceId, caseId)) || !Array.isArray(value.summaryChanges)
    || !value.summaryChanges.every(s => selection(s, workspaceId, caseId) && s.revision <= item.revision)
    || new Set(value.records.map(r => r.id)).size !== value.records.length) return false;
  if (value.summary === null) return value.summaryChanges.length === 0;
  const summary = value.summary;
  if (!record(summary) || !selection(summary.selection, workspaceId, caseId) || !caseRecord(summary.record, workspaceId, caseId)
    || summary.record.kind !== 'feedback' || summary.selection.ref.recordId !== summary.record.id || summary.selection.ref.version !== summary.record.version
    || value.summaryChanges[0]?.id !== summary.selection.id || !integer(summary.latestVersion) || summary.latestVersion < summary.record.version) return false;
  const selected = summary.record;
  const latest = value.records.find(r => r.id === selected.id);
  return !!latest && latest.version === summary.latestVersion && latest.state === summary.currentState;
}
function recordHistory(value: unknown, workspaceId: string, caseId: string, recordId: string): value is CaseRecordHistory {
  return record(value) && value.contract === 'aurora.case-record-history/1' && root(value.item) && value.item.kind === 'case'
    && value.item.workspaceId === workspaceId && value.item.id === caseId && Array.isArray(value.versions) && value.versions.length > 0
    && value.versions.every(r => caseRecord(r, workspaceId, caseId) && r.id === recordId)
    && new Set(value.versions.map(r => r.version)).size === value.versions.length;
}
function recordReceipt(value: unknown, workspaceId: string, caseId: string, operationId: string): value is CaseRecordReceipt {
  if (!(record(value) && value.contract === 'aurora.case-record-mutation/1' && value.operationId === operationId
    && value.workspaceId === workspaceId && value.caseId === caseId && root(value.item) && value.item.kind === 'case'
    && value.item.workspaceId === workspaceId && value.item.id === caseId && Array.isArray(value.records) && value.records.length > 0
    && value.records.every(r => caseRecord(r, workspaceId, caseId)))) return false;
  const change = value.summaryChange;
  return change === null || (selection(change, workspaceId, caseId)
      && value.records.some(r => r.id === change.ref.recordId && r.version === change.ref.version));
}

function projectRecord(value: unknown, item: Pick<ProjectRoot,'id'|'workspaceId'|'caseId'|'round'>): value is ProjectRecord {
  return record(value) && id(value.id) && value.workspaceId === item.workspaceId && value.projectId === item.id && value.caseId === item.caseId
    && integer(value.version) && value.version > 0 && integer(value.round) && value.round > 0 && value.round <= item.round
    && str(value.name) && str(value.content) && (value.reason === null || str(value.reason)) && instant(value.recordedAt)
    && record(value.actor) && value.actor.kind === 'local' && owner(value.actor) && Array.isArray(value.refs) && value.refs.length === 0
    && (value.kind === 'milestone' ? !!value.name.trim() && ['pending','done','cancelled'].includes(String(value.state))
      && ['create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node'].includes(String(value.action))
      && (value.dueDate === null || (str(value.dueDate) && /^\d{4}-\d{2}-\d{2}$/u.test(value.dueDate) && Number.isFinite(Date.parse(value.dueDate)) && new Date(value.dueDate).toISOString().slice(0,10) === value.dueDate))
      : value.kind === 'agreement' && value.state === null && value.name === '' && value.dueDate === null && value.action === 'save_agreement');
}
function projectEnvelope(value: unknown, workspaceId: string, projectId: string): value is Record<string, unknown> & { item: ProjectRoot } {
  return record(value) && root(value.item) && value.item.kind === 'project' && value.item.workspaceId === workspaceId && value.item.id === projectId;
}
function projectView(value: unknown, workspaceId: string, projectId: string): value is ProjectRecordsView {
  return projectEnvelope(value,workspaceId,projectId) && value.contract === 'aurora.project-records/1'
    && Array.isArray(value.milestones) && value.milestones.every(r => projectRecord(r,value.item) && r.kind === 'milestone')
    && new Set(value.milestones.map(r => r.id)).size === value.milestones.length
    && (value.agreement === null || projectRecord(value.agreement,value.item) && value.agreement.kind === 'agreement');
}
function projectReceipt(value: unknown, workspaceId: string, projectId: string, payload: { operationId: string } & object): value is ProjectRecordReceipt {
  if (!projectEnvelope(value,workspaceId,projectId) || value.contract !== 'aurora.project-record-mutation/1' || value.operationId !== payload.operationId
    || value.workspaceId !== workspaceId || value.projectId !== projectId || !projectRecord(value.record,value.item)) return false;
  const input = payload as Record<string,unknown>;
  return (input.recordId === undefined || value.record.id === input.recordId)
    && value.record.kind === (input.action === 'save_agreement' ? 'agreement' : 'milestone');
}

// Missing from a restored snapshot says nothing about an earlier delivery.
// Retain only the generation of an outstanding request, never its body or authority.
// Existing drafts keep their original keys. Unreadable evidence permits lookup only.
export function operationScope(w:string,id:string){
  const key='aurora.pending-scope.'+w+'.'+id;
  return {
    current(){if(!generation)return true;try{return localStorage.getItem(key)===generation;}catch{return false;}},
    start(){if(!generation)return;try{if(localStorage.getItem(key)===null)localStorage.setItem(key,generation);}catch{/* lookup only */}},
    finish(){if(!generation)return;try{if(this.current())localStorage.removeItem(key);}catch{/* no business effect */}}
  };
}

/** One transport for explicit management reads/commands. No automatic write retries. */
export function createManagementClient(fetchRequest: typeof fetch = globalThis.fetch) {
  async function request<T>(path: string, validate: (value: unknown) => value is T, payload?: object, signal?: AbortSignal): Promise<T> {
    const scope=generation&&record(payload)&&str(payload.workspaceId)&&id(payload.operationId)
      ?operationScope(payload.workspaceId,payload.operationId):undefined;
    scope?.start();
    let response: Response;
    const timeout=AbortSignal.timeout(path==='/api/dispatch/accounts'?315_000:path.startsWith('/api/dispatch/mail/')||path.startsWith('/api/dispatch/replies')?120_000:15_000);
    const activeSignal = signal ? AbortSignal.any([signal,timeout]) : timeout;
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
      const allowedCodes = ['MARKET_NETWORK','PROJECT_RETIRED','INVALID_INPUT', 'INVALID_HOST', 'INVALID_ORIGIN', 'INVALID_MEDIA_TYPE', 'BODY_TOO_LARGE', 'FORBIDDEN', 'NOT_FOUND', 'PARENT_CLOSED', 'INVALID_STATE', 'REVISION_CONFLICT', 'OPERATION_CONFLICT', 'STORAGE_UNKNOWN','OUTBOUND_BLOCKED','MATERIAL_UNAVAILABLE','REQUIREMENTS_CONFIRMATION','ACTIVE_EXECUTOR','INVALID_REFERENCE','HANDOFF_CONFLICT','MAIL_IN_FLIGHT','CONTENT_NOT_READY','CONTENT_CHANGED','CONTENT_MISSING','ABORTED'];
      const code = record(value) && record(value.error) && str(value.error.code) && allowedCodes.includes(value.error.code) ? value.error.code : 'HTTP_ERROR';
      const current = record(value) && root(value.current) ? value.current : undefined;
      if(response.status<500&&code!=='STORAGE_UNKNOWN')scope?.finish();
      throw new ManagementClientError(payload && (response.status >= 500 || code === 'STORAGE_UNKNOWN') ? 'OUTCOME_UNKNOWN' : code, response.status, current);
    }
    if (!validate(value)) throw new ManagementClientError(payload ? 'OUTCOME_UNKNOWN' : 'INVALID_RESPONSE', response.status);
    scope?.finish();
    if(generation&&record(value)&&value.contract==='aurora.operation/1'){
      const original=str(value.workspaceId)&&id(value.operationId)&&path==='/api/operations/'+value.operationId
        ?operationScope(value.workspaceId,value.operationId):undefined;
      if(value.state==='not_found'&&!original?.current())throw new ManagementClientError('RESTORED_DRAFT');
      if(value.state==='committed')original?.finish();
    }
    const receipt=record(value)&&value.contract==='aurora.operation/1'?value.item:value;
    const privateWrite=path.startsWith('/api/workspace/model')||record(receipt)&&(receipt.contract==='aurora.model-settings/1'||receipt.contract==='aurora.model-check/1'||receipt.contract==='aurora.brief-draft-mutation/1'||receipt.contract==='aurora.local-settings/1');
    if(!privateWrite&&record(value)&&record(payload)&&str(payload.workspaceId)&&id(payload.operationId)&&(value.operationId===payload.operationId||['aurora.mutation/1','aurora.task-mutation/1'].includes(String(value.contract))))announceLocalChange(payload.workspaceId);
    else if(!privateWrite&&record(value)&&value.contract==='aurora.operation/1'&&value.state==='committed'&&str(value.workspaceId))announceLocalChange(value.workspaceId);
    return value;
  }
  const mutation = (value: unknown): value is ManagementMutation => record(value) && value.contract === 'aurora.mutation/1' && root(value.item);
  return {
    request,
    projectRecords: (workspaceId: string, projectId: string, signal?: AbortSignal) => request(`/api/projects/${encodeURIComponent(projectId)}/records`,
      (value: unknown): value is ProjectRecordsView => projectView(value,workspaceId,projectId),undefined,signal),
    projectHistory: (workspaceId: string, projectId: string, recordId: string, signal?: AbortSignal) => request(`/api/projects/${encodeURIComponent(projectId)}/records/${encodeURIComponent(recordId)}`,
      (value: unknown): value is ProjectRecordHistory => projectEnvelope(value,workspaceId,projectId) && value.contract === 'aurora.project-record-history/1'
        && Array.isArray(value.versions) && value.versions.length > 0 && value.versions.every(r => projectRecord(r,value.item) && r.id === recordId)
        && new Set(value.versions.map(r => r.version)).size === value.versions.length,undefined,signal),
    writeProjectRecord: (workspaceId: string, projectId: string, payload: { operationId: string } & object) => request(`/api/projects/${encodeURIComponent(projectId)}/records`,
      (value: unknown): value is ProjectRecordReceipt => projectReceipt(value,workspaceId,projectId,payload),payload),
    async resolveProjectRecord(workspaceId: string, projectId: string, payload: { operationId: string } & object): Promise<ProjectRecordReceipt> {
      const result = await request(`/api/operations/${encodeURIComponent(payload.operationId)}`, (value: unknown): value is { state: string; item: ProjectRecordReceipt | null } =>
        record(value) && value.contract === 'aurora.operation/1' && (value.state === 'committed' && projectReceipt(value.item,workspaceId,projectId,payload)
          || value.state === 'not_found' && value.item === null));
      if (result.item) return result.item;
      const retired=new ManagementClientError('PROJECT_RETIRED');retired.knownUnapplied=true;throw retired;
    },
    records: (workspaceId: string, caseId: string, signal?: AbortSignal) => request(`/api/cases/${encodeURIComponent(caseId)}/records`,
      (value: unknown): value is CaseRecordsView => recordsView(value, workspaceId, caseId), undefined, signal),
    recordHistory: (workspaceId: string, caseId: string, recordId: string, signal?: AbortSignal) => request(`/api/cases/${encodeURIComponent(caseId)}/records/${encodeURIComponent(recordId)}`,
      (value: unknown): value is CaseRecordHistory => recordHistory(value, workspaceId, caseId, recordId), undefined, signal),
    writeRecord: (workspaceId: string, caseId: string, payload: { operationId: string } & object) => request(`/api/cases/${encodeURIComponent(caseId)}/records`,
      (value: unknown): value is CaseRecordReceipt => recordReceipt(value, workspaceId, caseId, payload.operationId), payload),
    async resolveRecord(workspaceId: string, caseId: string, payload: { operationId: string } & object): Promise<CaseRecordReceipt> {
      const result = await request(`/api/operations/${encodeURIComponent(payload.operationId)}`, (value: unknown): value is { state: 'committed' | 'not_found'; item: CaseRecordReceipt | null } =>
        record(value) && value.contract === 'aurora.operation/1' && ((value.state === 'committed' && recordReceipt(value.item, workspaceId, caseId, payload.operationId)) || (value.state === 'not_found' && value.item === null)));
      if (result.item) return result.item;
      try {
        return await request(`/api/cases/${encodeURIComponent(caseId)}/records`,
          (value: unknown): value is CaseRecordReceipt => recordReceipt(value, workspaceId, caseId, payload.operationId), payload);
      } catch (error) {
        if (error instanceof ManagementClientError && ['REVISION_CONFLICT', 'PARENT_CLOSED', 'INVALID_STATE'].includes(error.code)) error.knownUnapplied = true;
        throw error;
      }
    },
    directory: (signal?: AbortSignal) => request('/api/management', directory, undefined, signal),
    detail: (kind: 'case' | 'project', rootId: string, signal?: AbortSignal) => request(`/api/${kind === 'case' ? 'cases' : 'projects'}/${encodeURIComponent(rootId)}`, detail, undefined, signal),
    write: (path: string, payload: object) => request(path, mutation, payload),
    async resolve(path: string, payload: { operationId: string } & object): Promise<ManagementMutation> {
      const result = await request(`/api/operations/${encodeURIComponent(payload.operationId)}`, (value: unknown): value is { state: 'committed' | 'not_found'; item: CaseRoot | ProjectRoot | null } =>
        record(value) && value.contract === 'aurora.operation/1' && ((value.state === 'committed' && root(value.item)) || (value.state === 'not_found' && value.item === null)));
      // Not-found alone is not failure. Only this wholly local, durable-idempotent command is safe to retry unchanged.
      if(result.item)return {contract:'aurora.mutation/1',item:result.item};
      if(path.startsWith('/api/projects')){const e=new ManagementClientError('PROJECT_RETIRED');e.knownUnapplied=true;throw e;}
      try{return await request(path,mutation,payload);}catch(error){if(error instanceof ManagementClientError&&['INVALID_INPUT','INVALID_HOST','INVALID_ORIGIN','INVALID_MEDIA_TYPE','BODY_TOO_LARGE','FORBIDDEN','NOT_FOUND','PARENT_CLOSED','INVALID_STATE','REVISION_CONFLICT','OPERATION_CONFLICT'].includes(error.code))error.knownUnapplied=true;throw error;}
    },
  };
}

/** Shared runtime primitives; domain envelopes still validate their own scope. */
export const managementValidation={record,str,id,integer,owner,root,instant,caseRecord,projectRecord};
