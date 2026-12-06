import type { LocalActor, ProjectRoot } from './root-contracts.ts';
export type ProjectRecordAction = 'create_node' | 'edit_node' | 'correct_node' | 'complete_node' | 'uncomplete_node' | 'cancel_node' | 'restore_node' | 'save_agreement';
export interface ProjectRecord {
  id: string; workspaceId: string; projectId: string; caseId: string; kind: 'milestone' | 'agreement';
  version: number; round: number; name: string; dueDate: string | null; content: string;
  state: 'pending' | 'done' | 'cancelled' | null; action: ProjectRecordAction;
  actor: LocalActor; recordedAt: string; reason: string | null; refs: readonly [];
}
export interface ProjectRecordCommand {
  workspaceId: string; projectId: string; operationId: string; expectedRevision: number; expectedRound: number;
  action: ProjectRecordAction; recordId?: string; expectedVersion?: number; name?: string; dueDate?: string | null;
  note?: string; content?: string; reason?: string;
}
export interface ProjectRecordReceipt {
  contract: 'aurora.project-record-mutation/1'; operationId: string; workspaceId: string; projectId: string;
  item: ProjectRoot; record: ProjectRecord;
}
export interface ProjectRecordsView {
  contract: 'aurora.project-records/1'; item: ProjectRoot; milestones: ProjectRecord[]; agreement: ProjectRecord | null;
}
export interface ProjectRecordHistory { contract: 'aurora.project-record-history/1'; item: ProjectRoot; versions: ProjectRecord[] }
export interface ProjectRecordCommands {
  write(input: ProjectRecordCommand): ProjectRecordReceipt;
  view(workspaceId: string, projectId: string): ProjectRecordsView;
  history(workspaceId: string, projectId: string, recordId: string): ProjectRecordHistory;
}
