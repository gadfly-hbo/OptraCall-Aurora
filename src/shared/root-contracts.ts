/** Root storage seam. Revision is an edit baseline, never a Brief or knowledge version. */
export type RootKind = 'case' | 'project' | 'task';
export type Priority = 'high' | 'normal' | 'low';
export interface LocalActor { kind: 'local'; id: string; name: string }
export type RootOwner = LocalActor | { kind: 'person'; name: string };

interface RootBase {
  id: string; workspaceId: string; code: string; name: string;
  creator: LocalActor; owner: RootOwner | null;
  revision: number; createdAt: string; updatedAt: string;
}
export interface CaseRoot extends RootBase {
  kind: 'case'; background: string; expectedOutcome: string;
  priority: Priority; status: 'active' | 'observing' | 'closed'; round: number;
}
export interface ProjectRoot extends RootBase {
  kind: 'project'; caseId: string; scope: string; expectedDelivery: string;
  dueDate: string | null; status: 'active' | 'closed';
}
export interface TaskRoot extends RootBase {
  kind: 'task'; caseId: string; projectId: string | null; summary: string; purpose: string;
  dueDate: string | null; priority: Priority;
  status: 'draft' | 'ready' | 'queued' | 'running' | 'review' | 'changes' | 'done' | 'terminated';
}
export type ManagementRoot = CaseRoot | ProjectRoot | TaskRoot;
export type RootByKind = { case: CaseRoot; project: ProjectRoot; task: TaskRoot };
export interface CreateRootInput {
  workspaceId: string; operationId: string; name: string; owner?: RootOwner | null;
}
export interface CreateCaseInput extends CreateRootInput { background?: string; expectedOutcome?: string; priority?: Priority }
export interface CreateProjectInput extends CreateRootInput { caseId: string; scope?: string; expectedDelivery?: string; dueDate?: string | null }
export interface CreateTaskInput extends CreateRootInput { caseId: string; projectId?: string | null; summary?: string; purpose?: string; dueDate?: string | null; priority?: Priority }
export interface RenameRootInput {
  workspaceId: string; operationId: string; id: string; expectedRevision: number; name: string;
}
export interface RootEvent {
  id: string; workspaceId: string; kind: RootKind; subjectId: string;
  caseId: string; projectId: string | null; taskId: string | null;
  revision: number; action: 'created' | 'renamed'; actor: LocalActor;
  operationId: string; occurredAt: string; changes: { name: { before: string | null; after: string } };
}
