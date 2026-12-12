import type {MaterialReference,MaterialSelection} from './material-contracts.ts';
import type { CaseRoot, LocalActor } from './root-contracts.ts';

export type CaseRecordKind = 'decision' | 'feedback';
export type CaseRecordState = 'active' | 'replaced' | 'withdrawn' | 'inactive';
export interface CaseRecordRef {
  workspaceId: string; caseId: string; recordId: string; kind: CaseRecordKind; version: number;
}
export interface CaseRecord {
  id: string; workspaceId: string; caseId: string; kind: CaseRecordKind; code: string; round: number;
  version: number; state: CaseRecordState; content: string; detail: string; person: string;
  factAt: string; recordedAt: string; actor: LocalActor;
  change: 'created' | 'corrected' | 'replaced' | 'withdrawn' | 'inactivated'; changeReason: string | null;
  supersedes: { recordId: string; version: number } | null; replacedById: string | null;
  /** No real external source domain is available in I02B. Never trust free-text references. */
  refs: readonly [];
  materials?:MaterialReference[];
}
export interface SummarySelection {
  id: string; workspaceId: string; caseId: string; ref: CaseRecordRef; previousId: string | null;
  revision: number; selectedAt: string; actor: LocalActor; reason: string | null;
}
export interface CaseRecordsView {
  contract: 'aurora.case-records/1'; item: CaseRoot; records: CaseRecord[];
  summary: { selection: SummarySelection; record: CaseRecord; latestVersion: number; currentState: CaseRecordState } | null;
  summaryChanges: SummarySelection[];
}
export interface CaseRecordHistory {
  contract: 'aurora.case-record-history/1'; item: CaseRoot; versions: CaseRecord[];
}
interface RecordCommandBase {
  workspaceId: string; operationId: string; caseId: string; expectedRevision: number;
}
interface RecordContent { materials?:MaterialSelection[]; content: string; detail?: string; person?: string; factAt: string; }
interface RecordTarget { recordId: string; expectedVersion: number; }
export type CaseRecordCommand = RecordCommandBase & (
  | (RecordContent & { action: 'create'; kind: CaseRecordKind; selectSummary?: boolean })
  | (RecordContent & RecordTarget & { action: 'correct'; reason: string })
  | (RecordContent & RecordTarget & { action: 'replace'; reason: string; kind?: 'decision' })
  | (RecordTarget & { action: 'withdraw' | 'inactivate'; reason: string })
  | (RecordTarget & { action: 'select_summary'; selectedVersion: number; reason?: string })
);
export interface CaseRecordReceipt {
  contract: 'aurora.case-record-mutation/1'; operationId: string; workspaceId: string; caseId: string;
  item: CaseRoot; records: CaseRecord[]; summaryChange: SummarySelection | null;
}
export interface CaseRecordCommands {
  write(input: CaseRecordCommand): CaseRecordReceipt;
  writeWithMaterials(input:CaseRecordCommand,options?:{signal?:AbortSignal}):Promise<CaseRecordReceipt>;
  view(workspaceId: string, caseId: string): CaseRecordsView;
  history(workspaceId: string, caseId: string, recordId: string): CaseRecordHistory;
}
