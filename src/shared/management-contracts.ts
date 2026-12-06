import type { WorkspaceInfo } from './contracts.ts';
import type { CaseRoot, ProjectRoot, LocalActor, RootEvent, RootClosure } from './root-contracts.ts';

export interface ManagementDirectory {
  contract: 'aurora.management/1'; workspace: WorkspaceInfo; actor: LocalActor;
  cases: CaseRoot[]; projects: ProjectRoot[];
  taskCounts: Record<string, { total: number; done: number; review: number; unfinished: number }>;
}
export interface ManagementDetail {
  contract: 'aurora.detail/1'; item: CaseRoot | ProjectRoot;
  projects: ProjectRoot[]; parent: CaseRoot | null;
  taskSummary: { total: number; done: number; review: number; unfinished: number };
  events: RootEvent[]; closures: RootClosure[];
  milestoneSummary?: { total: number; unfinished: number } | null;
}
export interface ManagementMutation {
  contract: 'aurora.mutation/1'; item: CaseRoot | ProjectRoot;
}
