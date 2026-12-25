import type {MaterialSelection} from './material-contracts.ts';
/** Root storage seam. Revision is an edit baseline, never a Brief or knowledge version. */
import type { CaseRecordRef } from './case-record-contracts.ts';
import type { BriefSelection } from './brief-contracts.ts';
import type { TaskReference } from './task-contracts.ts';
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
  dueDate: string | null; status: 'active' | 'closed'; round: number;
}
export interface TaskRoot extends RootBase {
  kind: 'task'; caseId: string | null; projectId: string | null; summary: string; purpose: string;
  dueDate: string | null; priority: Priority;
  status: 'draft' | 'ready' | 'queued' | 'running' | 'review' | 'changes' | 'done' | 'terminated';
}
export type ManagementRoot = CaseRoot | ProjectRoot | TaskRoot;
export type RootByKind = { case: CaseRoot; project: ProjectRoot; task: TaskRoot };
export interface CreateRootInput {
  workspaceId: string; operationId: string; name: string; owner?: RootOwner | null;
}
export interface CreateCaseInput extends CreateRootInput { background?: string; expectedOutcome?: string; priority?: Priority; mainGoal?:{goalId:string;version:number;requireCurrent?:true}|null }
export interface CreateProjectInput extends CreateRootInput { caseId: string; scope?: string; expectedDelivery?: string; dueDate?: string | null }
export interface CreateTaskInput extends CreateRootInput { reviewOf?:{taskId:string;deliveryId:string;version:number;expectedRevision:number}; strategyId?:string|null;expectedCaseRevision?:number;expectedStrategyRevision?:number|null; caseId?: string | null; projectId?: string | null; summary?: string; purpose?: string; dueDate?: string | null; priority?: Priority; references?:TaskReference[];followupOf?:string|null;initialBrief?:{draftOnly?:boolean;body:string;references:BriefSelection[];providedBy:string;materials?:MaterialSelection[]} }
export interface RenameRootInput {
  workspaceId: string; operationId: string; id: string; expectedRevision: number; name: string; reason?: string;
}
export interface RootEvent {
  id: string; workspaceId: string; kind: RootKind; subjectId: string;
  caseId: string | null; projectId: string | null; taskId: string | null;
  revision: number; action: 'created' | 'renamed' | 'updated' | 'status_changed' | 'closed' | 'reopened'
    | 'decision_created' | 'decision_corrected' | 'decision_replaced' | 'decision_withdrawn'
    | 'self_completed' | 'self_corrected' | 'delivery_received' | 'delivery_repaired' | 'delivery_reviewed' | 'review_corrected' | 'gap_communicated' | 'review_task_created'
    | 'milestone_created' | 'milestone_changed' | 'agreement_saved' | 'task_organized' | 'task_terminated' | 'task_restored'
    | 'collaboration_changed' | 'brief_saved' | 'feedback_created' | 'feedback_corrected' | 'feedback_inactivated' | 'summary_selected'; actor: LocalActor;
  operationId: string; occurredAt: string; changes: Record<string, { before: unknown; after: unknown }>;
  reason?: string; recordId?: string;
}

export interface EditRootInput {
  workspaceId: string; operationId: string; id: string; expectedRevision: number;
  name?: string; owner?: RootOwner | null; background?: string; expectedOutcome?: string;
  scope?: string; expectedDelivery?: string; dueDate?: string | null; priority?: Priority; reason?: string;
}
export interface LifecycleInput { workspaceId: string; operationId: string; id: string; expectedRevision: number; reason: string }
export interface CloseRootInput extends LifecycleInput { outcome: 'completed' | 'terminated' }
export interface CaseStatusInput { workspaceId: string; operationId: string; id: string; expectedRevision: number; status: 'active' | 'observing' }
export interface RootClosure {
  id: string; workspaceId: string; kind: 'case' | 'project'; rootId: string;
  round: number; revision: number; outcome: 'completed' | 'terminated'; reason: string;
  actor: LocalActor; occurredAt: string;
  snapshot: { unfinishedTasks: number; unfinishedProjects: number; summaryRef?: CaseRecordRef | null; milestones?: { id: string; version: number; name: string; state: string }[] };
  reopen: { id: string; newRound: number; reason: string; actor: LocalActor; occurredAt: string } | null;
}
