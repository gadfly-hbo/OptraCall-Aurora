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
      return port.operation(input.operationId, {action:'project-record',input},()=>fail('PROJECT_RETIRED'));
    },
  };
}
