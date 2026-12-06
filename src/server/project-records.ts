import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { LocalActor, ManagementRoot, ProjectRoot } from '../shared/root-contracts.ts';
import type { ProjectRecord, ProjectRecordCommands, ProjectRecordReceipt } from '../shared/project-record-contracts.ts';
import type { CaseRecordReceipt } from '../shared/case-record-contracts.ts';
import type { RootErrorCode } from './root-commands.ts';

interface Port {
  workspaceId: string; actor: LocalActor; scope(workspace: unknown): void; getProject(id: string): ProjectRoot;
  baseline(id: string, revision: number): ProjectRoot; changed(before: ProjectRoot): ProjectRoot;
  assertNewWork(before: ProjectRoot): void;
  operation<T extends ManagementRoot | CaseRecordReceipt | ProjectRecordReceipt>(id: string, request: object, action: () => T): T;
  fail(code: RootErrorCode, current?: ManagementRoot): never;
}
export function createProjectRecordCommands(db: DatabaseSync, port: Port): ProjectRecordCommands {
  const { workspaceId: w, actor } = port, fail: Port['fail'] = port.fail;
  function uuid(value: unknown): string {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(value)) fail('INVALID_INPUT');
    return value;
  }
  function integer(value: unknown, zero = false): number {
    if (!Number.isSafeInteger(value) || Number(value) < (zero ? 0 : 1)) fail('INVALID_INPUT'); return Number(value);
  }
  function text(value: unknown, max: number, required = false): string {
    if (typeof value !== 'string' || /[\uD800-\uDFFF]/u.test(value) || value.length > max || (required && !value.trim())) fail('INVALID_INPUT');
    return value.trim();
  }
  function date(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)
      || !Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) || new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value) fail('INVALID_INPUT');
    return value;
  }
  function versions(projectId: string, recordId?: string): ProjectRecord[] {
    return db.prepare(`SELECT v.*,r.case_id,r.kind FROM project_record_versions v JOIN project_records r
      ON r.workspace_id=v.workspace_id AND r.project_id=v.project_id AND r.id=v.record_id
      WHERE v.workspace_id=? AND v.project_id=? ${recordId ? 'AND r.id=?' : ''} ORDER BY v.recorded_at DESC,v.record_id,v.version DESC`)
      .all(w, projectId, ...(recordId ? [recordId] : [])).map(row => ({ id: String(row.record_id), workspaceId: w,
        projectId, caseId: String(row.case_id), kind: row.kind as ProjectRecord['kind'], version: Number(row.version), round: Number(row.round),
        name: String(row.name), dueDate: row.due_date as string | null, content: String(row.content), state: row.state as ProjectRecord['state'],
        action: row.action as ProjectRecord['action'], actor: { kind: 'local', id: String(row.actor_id), name: String(row.actor_name) },
        recordedAt: String(row.recorded_at), reason: row.reason as string | null, refs: [] }));
  }
  function latest(projectId: string): ProjectRecord[] {
    const all = versions(projectId), result = new Map<string, ProjectRecord>();
    for (const r of all) if (!result.has(r.id) || result.get(r.id)!.version < r.version) result.set(r.id, r);
    return [...result.values()];
  }
  const ref = (r: ProjectRecord) => ({ workspaceId: w, projectId: r.projectId, recordId: r.id, kind: r.kind, version: r.version });
  return {
    view(workspace, projectId) {
      port.scope(workspace); const item = port.getProject(uuid(projectId)), all = latest(item.id);
      return { contract: 'aurora.project-records/1', item, milestones: all.filter(r => r.kind === 'milestone'), agreement: all.find(r => r.kind === 'agreement') ?? null };
    },
    history(workspace, projectId, recordId) {
      port.scope(workspace); const item = port.getProject(uuid(projectId)), all = versions(item.id, uuid(recordId)).sort((a,b) => b.version-a.version);
      if (!all.length) fail('NOT_FOUND'); return { contract: 'aurora.project-record-history/1', item, versions: all };
    },
    write(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_INPUT');
      port.scope(input.workspaceId); uuid(input.projectId); uuid(input.operationId); integer(input.expectedRevision); integer(input.expectedRound);
      const action = input.action;
      const fields = action === 'create_node' ? ['name','dueDate','note','reason']
        : action === 'edit_node' || action === 'correct_node' ? ['recordId','expectedVersion','name','dueDate','note','reason']
          : action === 'save_agreement' ? ['expectedVersion','content','reason']
            : ['complete_node','uncomplete_node','cancel_node','restore_node'].includes(action) ? ['recordId','expectedVersion','reason'] : fail('INVALID_INPUT');
      if (Object.keys(input).some(k => !['workspaceId','projectId','operationId','expectedRevision','expectedRound','action',...fields].includes(k))) fail('INVALID_INPUT');
      return port.operation(input.operationId, { action: 'project-record', input }, () => {
        const before = port.baseline(input.projectId, input.expectedRevision);
        if (before.round !== input.expectedRound) fail('REVISION_CONFLICT', before);
        const newWork = ['create_node','edit_node','restore_node','save_agreement'].includes(action);
        if (newWork) port.assertNewWork(before);
        const agreement = action === 'save_agreement';
        const old = action === 'create_node' ? null : agreement ? latest(before.id).find(r => r.kind === 'agreement') ?? null
          : versions(before.id, uuid(input.recordId)).sort((a,b) => b.version-a.version)[0] ?? fail('NOT_FOUND');
        if (action !== 'create_node' && (old?.version ?? 0) !== integer(input.expectedVersion, agreement)) fail('REVISION_CONFLICT', before);
        if (!agreement && old && old.kind !== 'milestone') fail('INVALID_INPUT');
        const reason = input.reason === undefined ? null : text(input.reason, 5000, true);
        if (['correct_node','cancel_node','restore_node'].includes(action) && !reason) fail('INVALID_INPUT');
        if (action === 'edit_node' && old?.state !== 'pending') fail('INVALID_STATE');
        if ((action === 'complete_node' || action === 'uncomplete_node') && old?.state !== (action === 'complete_node' ? 'pending' : 'done')) fail('INVALID_STATE');
        if (action === 'cancel_node' && old?.state === 'cancelled' || action === 'restore_node' && old?.state !== 'cancelled') fail('INVALID_STATE');
        const body = agreement ? { name: '', dueDate: null, content: text(input.content, 20000), state: null }
          : action === 'create_node' || action === 'edit_node' || action === 'correct_node'
            ? { name: text(input.name, 200, true), dueDate: date(input.dueDate), content: text(input.note ?? '', 20000), state: old?.state ?? 'pending' }
            : { name: old!.name, dueDate: old!.dueDate, content: old!.content, state: action === 'complete_node' ? 'done' : action === 'cancel_node' ? 'cancelled' : 'pending' };
        const receipt = (item: ProjectRoot, record: ProjectRecord): ProjectRecordReceipt => ({ contract: 'aurora.project-record-mutation/1', operationId: input.operationId, workspaceId: w, projectId: item.id, item, record });
        if (old && body.name === old.name && body.dueDate === old.dueDate && body.content === old.content && body.state === old.state) return receipt(before, old);
        const after = port.changed(before), id = old?.id ?? randomUUID();
        if (!old) db.prepare('INSERT INTO project_records VALUES (?,?,?,?,?)').run(id,w,before.caseId,before.id,agreement ? 'agreement' : 'milestone');
        const next: ProjectRecord = { id,workspaceId:w,projectId:before.id,caseId:before.caseId,kind:agreement ? 'agreement' : 'milestone',
          version:(old?.version ?? 0)+1,round:before.round,...body,state:body.state as ProjectRecord['state'],action,actor,recordedAt:after.updatedAt,reason,refs:[] };
        db.prepare('INSERT INTO project_record_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(w,before.id,id,next.version,next.round,next.name,next.dueDate,next.content,next.state,action,actor.id,actor.name,next.recordedAt,reason);
        db.prepare('INSERT INTO project_record_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'project',before.id,before.caseId,before.id,
          after.revision,agreement ? 'agreement_saved' : old ? 'milestone_changed' : 'milestone_created',actor.id,actor.name,input.operationId,
          JSON.stringify({ projectRecord:{ before:old ? ref(old) : null,after:ref(next) } }),after.updatedAt,reason,id);
        return receipt(after,next);
      });
    },
  };
}
