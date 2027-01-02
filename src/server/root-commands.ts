import {businessMemory,type MemoryReceipt,type LessonUse} from './business-memory.ts';
import type {PacketRecord,ImportOrigin} from '../shared/dispatch.ts';
import {channelEligibility} from './channel-eligibility.ts';
import {createKnowledgeReception} from './knowledge-reception.ts';
import type {marketHistory} from './market-store.ts';
import type {provisionStore} from './cloud/provision-store.ts';
import type {Enqueued} from '../shared/cloud-knowledge.ts';
import type {cloudConnections} from './cloud/connections.ts';
import type {CloudReceipt} from '../shared/cloud.ts';
import type {createAssistantIndex,TurnReceipt} from './assistant-index.ts';
import type {SavedModel,CheckReceipt} from '../shared/model-settings.ts';
import type {createModelSettings} from './model-settings.ts';
import {readMailbox} from './mail.ts';
import type {MailDirectory} from '../shared/mail-contracts.ts';
import {readWorkspaceHub} from './workspace-hub.ts';
import type {WorkspaceHub} from '../shared/workspace-hub-contracts.ts';
import {readWorkspaceSearch} from './workspace-search.ts';
import type {WorkspaceSearchQuery,WorkspaceSearchResult} from '../shared/workspace-hub-contracts.ts';
import {createLocalSettings} from './local-settings.ts';
import type {SettingsReceipt} from '../shared/local-settings.ts';
import {createWorkspaceSettings} from './workspace-settings.ts';
import type {WorkspaceSettingsCommands,WorkspaceRenameReceipt} from '../shared/workspace-hub-contracts.ts';
import {readMaterialUsage} from './material-usage.ts';
import {createCaseMaterialCommands} from './case-materials.ts';
import type {CaseMaterialCommands,CaseMaterialReceipt} from '../shared/case-material-contracts.ts';
import {qualifyMaterialSelections} from './material-consumers.ts';
import type {MaterialReference} from '../shared/material-contracts.ts';
import {createMaterialSources} from './material-sources.ts';
import type {MaterialCommands} from '../shared/material-contracts.ts';
import type {GoalManagementReceipt} from '../shared/goal-management-contracts.ts';
import type {KnowledgeReceptionReceipt} from '../shared/knowledge-delivery-contracts.ts';
import type {KnowledgeReceptionItemReceipt} from '../shared/knowledge-reception-contracts.ts';
import type {PackageMaterialReceipt} from '../shared/knowledge-package-contracts.ts';
import {createPackageMaterialCommands} from './knowledge-package-materials.ts';
import {createPackageSourceReader} from './knowledge-package-source.ts';
import {createKnowledgeManagement} from './knowledge-management.ts';
import type {KnowledgeManagementReceipt} from '../shared/knowledge-management-contracts.ts';
import {createKnowledgeCommands,knowledgeReader} from './knowledge.ts';
import {createKnowledgeSources} from './knowledge-sources.ts';
import type {KnowledgeCommands,KnowledgeReceipt} from '../shared/knowledge-contracts.ts';
import {createAcceptanceCommands} from './acceptance.ts';
import type {AcceptanceReceipt,GapCommunicationReceipt} from '../shared/acceptance-contracts.ts';
import {deliveryTableExists} from './delivery-schema.ts';
import {createDeliveryCommands} from './deliveries.ts';
import type {DeliveryReceipt} from '../shared/delivery-contracts.ts';
import {readDecisionMap} from './decision-map.ts';
import type {DecisionMap} from '../shared/decision-map-contracts.ts';
import {createSelfCompletionCommands} from './self-completions.ts';
import {SELF_COMPLETION_EVENTS} from './self-completion-schema.ts';
import type {SelfCompletionCommands,SelfCompletionReceipt} from '../shared/self-completion-contracts.ts';
import {createCaseStrategyCommands} from './case-strategies.ts';
import type {CaseStrategy,CaseStrategyCommands,StrategyReceipt,TaskStrategyReceipt,CaseReferenceReceipt} from '../shared/case-strategy-contracts.ts';
import type {GoalConfirm} from '../shared/goal-management-contracts.ts';
import {createGoalService} from './goals.ts';
import type {GoalCommands,GoalReceipt,GoalLinkReceipt} from '../shared/goal-contracts.ts';
import type {TaskReference,TaskSourceRecord} from '../shared/task-contracts.ts';
import {createCasePlanningCommands} from './case-planning.ts';
import type {CasePlanningCommands,CasePlanningReceipt} from '../shared/case-planning-contracts.ts';
import {createCollaborationCommands,collaborationTableExists} from './collaboration-commands.ts';
import type {CollaborationCommands,CollaborationReceipt} from '../shared/collaboration-contracts.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import { createBriefCommands } from './brief-commands.ts';
import type { BriefCommands,BriefReceipt } from '../shared/brief-contracts.ts';
import { randomUUID } from 'node:crypto';
import {runOperation,runOperationInTransaction,requestDigest,isStoragePoisoned,storageAvailable,canonical} from './reliable-operations.ts';
import type {ContentReceipt} from '../shared/content-contracts.ts';
import type { DatabaseSync, SQLInputValue, SQLOutputValue } from 'node:sqlite';
import { createProjectRecordCommands } from './project-records.ts';
import type { ProjectRecordCommands, ProjectRecordReceipt } from '../shared/project-record-contracts.ts';
import { createCaseRecordCommands } from './case-records.ts';
import type { CaseRecordCommands, CaseRecordReceipt } from '../shared/case-record-contracts.ts';
import { createTaskManagement } from './task-management.ts';
import type { TaskManagementCommands } from '../shared/task-contracts.ts';
import type {
  CreateCaseInput, CreateProjectInput, CreateTaskInput, LocalActor, ManagementRoot,
  RenameRootInput, RootByKind, RootEvent, RootKind, RootOwner,
  EditRootInput, LifecycleInput, CloseRootInput, CaseStatusInput, RootClosure,
} from '../shared/root-contracts.ts';

export type RootStoredResult = import('./gsa-objects.ts').ObjectReceipt | MemoryReceipt | PacketRecord | Enqueued | CloudReceipt | TurnReceipt | SavedModel | CheckReceipt | SettingsReceipt | WorkspaceRenameReceipt | CaseMaterialReceipt | GoalManagementReceipt | KnowledgeReceptionReceipt | KnowledgeReceptionItemReceipt | PackageMaterialReceipt | KnowledgeManagementReceipt | KnowledgeReceipt | AcceptanceReceipt | GapCommunicationReceipt | DeliveryReceipt | SelfCompletionReceipt | StrategyReceipt | TaskStrategyReceipt | CaseReferenceReceipt | GoalReceipt | GoalLinkReceipt | CasePlanningReceipt | ManagementRoot | CaseRecordReceipt | ProjectRecordReceipt | BriefReceipt | ContentReceipt | CollaborationReceipt;
export type RootErrorCode = 'PROJECT_RETIRED' | 'INVALID_INPUT' | 'FORBIDDEN' | 'NOT_FOUND' | 'PARENT_CLOSED'
  | 'REVISION_CONFLICT' | 'OPERATION_CONFLICT' | 'STORAGE_UNKNOWN' | 'INVALID_STATE';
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
export function rootStorageAvailable(db: DatabaseSync): boolean { return storageAvailable(db); }
const commonKeys = ['workspaceId', 'operationId', 'name', 'owner'];

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function keys(value: unknown, allowed: readonly string[]): asserts value is Record<string, unknown> {
  if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) fail('INVALID_INPUT');
}
function text(value: unknown, max = 200, empty = false): string {
  if (typeof value !== 'string' || /[\uD800-\uDFFF]/u.test(value) || value.length > max || (!empty && !value.trim())) fail('INVALID_INPUT');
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
      ? { caseId: row.case_id, scope: row.scope, expectedDelivery: row.expected_delivery, dueDate: row.due_date, status: row.status, round: Number(row.round) }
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
    update(before: RootByKind[K], fields: Record<string, SQLInputValue>, time: string): RootByKind[K] {
      const columns = Object.keys(fields);
      const result = db.prepare(`UPDATE ${table} SET ${columns.map(column => `${column}=?,`).join('')}revision=revision+1,updated_at=? WHERE workspace_id=? AND id=? AND revision=?`)
        .run(...Object.values(fields), time, workspaceId, before.id, before.revision);
      if (result.changes !== 1) fail('REVISION_CONFLICT', this.get(before.id));
      return this.get(before.id);
    },
  };
}

export interface RootCommands {
  readonly memory:Omit<ReturnType<typeof businessMemory>,'commitUse'|'boundRequest'>;
  mailbox(workspaceId:string):MailDirectory;
  workspaceHub(workspaceId:string):WorkspaceHub;
  workspaceSearch(workspaceId:string,query:Partial<WorkspaceSearchQuery>):WorkspaceSearchResult;
  readonly market:ReturnType<typeof marketHistory>;
  readonly provision:ReturnType<typeof provisionStore>;
  readonly cloud:ReturnType<typeof cloudConnections>;
  readonly assistant:ReturnType<typeof createAssistantIndex>;
  readonly modelSettings:ReturnType<typeof createModelSettings>;
  readonly localSettings:ReturnType<typeof createLocalSettings>;
  readonly workspaceSettings:WorkspaceSettingsCommands;
  readonly materials:MaterialCommands;
  readonly knowledge:KnowledgeCommands;
  readonly acceptance:ReturnType<typeof createAcceptanceCommands>;
  readonly deliveries:ReturnType<typeof createDeliveryCommands>;
  decisionMap(workspaceId:string):DecisionMap;
  readonly selfCompletions:SelfCompletionCommands;
  readonly strategies:CaseStrategyCommands;
  readonly goals:GoalCommands;
  readonly casePlanning:CasePlanningCommands;
  readonly caseRecords: CaseRecordCommands;
  readonly caseMaterials:CaseMaterialCommands;
  readonly projectRecords: ProjectRecordCommands;
  readonly tasks: TaskManagementCommands;
  readonly briefs: BriefCommands;
  readonly collaboration:CollaborationCommands;
  readonly dispatchDirectory:ReturnType<typeof import('./dispatch-accounts.ts').dispatchDirectory>;
  readonly mailCollaboration:Pick<ReturnType<typeof createCollaborationCommands>,'dispatch'|'prepareDirect'|'directFact'|'bindDirect'|'prepareMail'|'mailFact'|'verifyMarket'>;
  newOperationId(): string;
  createCase(input: CreateCaseInput): RootByKind['case'];
  createProject(input: CreateProjectInput): RootByKind['project'];
  createTask(input: CreateTaskInput): RootByKind['task'];
  createTaskWithMaterials(input:CreateTaskInput,options?:{signal?:AbortSignal}):Promise<RootByKind['task']>;
  get<K extends RootKind>(kind: K, workspaceId: string, id: string): RootByKind[K];
  list<K extends RootKind>(kind: K, workspaceId: string): RootByKind[K][];
  rename<K extends RootKind>(kind: K, input: RenameRootInput): RootByKind[K];
  events(workspaceId: string, caseId: string, projectId?: string): RootEvent[];
  update<K extends 'case' | 'project'>(kind: K, input: EditRootInput): RootByKind[K];
  setCaseStatus(input: CaseStatusInput): RootByKind['case'];
  closeRoot<K extends 'case' | 'project'>(kind: K, input: CloseRootInput): RootByKind[K];
  reopenRoot<K extends 'case' | 'project'>(kind: K, input: LifecycleInput): RootByKind[K];
  closures(kind: 'case' | 'project', workspaceId: string, id: string): RootClosure[];
  operationResult(workspaceId: string, operationId: string, expectedRequest?: object): RootStoredResult | null;
}

// Bind the same local identity and storage fault boundary for active and snapshot reads.
function bindWorkspace(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor){
  uuid(workspaceId);
  const parsedActor = owner(suppliedActor);
  if (parsedActor?.kind !== 'local') fail('FORBIDDEN');
  const actor = Object.freeze(parsedActor);
  function scope(input: unknown): void {
    if (input !== workspaceId) fail('FORBIDDEN');
    if (isStoragePoisoned(db)) fail('STORAGE_UNKNOWN');
  }
  return {actor,scope};
}

export function snapshotOriginals(db:DatabaseSync,workspaceId:string,actor:LocalActor){
  const {scope}=bindWorkspace(db,workspaceId,actor);
  const {version,read}=knowledgeReader(db,{workspaceId,scope,uuid,fail});
  return (id:string,n:number)=>read(()=>version(workspaceId,id,n).version.snapshot.originals);
}

type BusinessCommands=Omit<RootCommands,'dispatchDirectory'|'mailCollaboration'|'market'|'provision'|'cloud'|'assistant'|'modelSettings'|'localSettings'>;

function assembleBusiness(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor,contents?:ContentCommands,run=runOperation,bindings?:ReadonlyMap<string,Background>){
  const {actor,scope}=bindWorkspace(db,workspaceId,suppliedActor);
  const {market,guardDispatch,assignedByMail}=channelEligibility(db,workspaceId);
  const repos = { case: repository(db, workspaceId, 'case'), project: repository(db, workspaceId, 'project'), task: repository(db, workspaceId, 'task') };
  function rootKind(value: RootKind): void { if (!Object.hasOwn(tables, value)) fail('INVALID_INPUT'); }
  const {commitUse,boundRequest,...memory}=businessMemory(db,workspaceId,actor,scope,fail,bindings);
  function operation<T extends RootStoredResult>(operationId: string, request: object, action: () => T): T {
    return run(db,workspaceId,actor,operationId,boundRequest(operationId,request),()=>{
      const result=action();
      commitUse(operationId,()=>{
        const id='kind' in result&&result.kind==='task'?result.id:
          'contract' in result&&(result.contract==='aurora.brief-mutation/1'||result.contract==='aurora.brief-draft-mutation/1')?result.taskId:fail('INVALID_INPUT');
        const view=briefCommands.view(workspaceId,id);
        return {id,draft:view.draft?.revision??0,version:view.current?.version??0};
      });
      return result;
    },fail);
  }
  function appendEvent(root: ManagementRoot, operationId: string, before: string | null,strategy?:CaseStrategy|null): void {
    db.prepare('INSERT INTO root_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
      randomUUID(), workspaceId, root.kind, root.id, root.kind === 'case' ? root.id : root.caseId,
      root.kind === 'project' ? root.id : root.kind === 'task' ? root.projectId : null,
      root.kind === 'task' ? root.id : null, root.revision, before === null ? 'created' : 'renamed',
      actor.id, actor.name, operationId, JSON.stringify({ name: { before, after: root.name },...(strategy?{strategy:{before:null,after:{caseId:strategy.caseId,strategyId:strategy.id,version:strategy.version}}}:{}),
        ...(root.kind==='task'&&before===null?Object.fromEntries((['owner','dueDate','priority','summary','purpose','status'] as const).map(key=>[key,{before:null,after:root[key]}])):{}),
      }), root.updatedAt,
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
  function create<K extends RootKind>(kind: K, input: CreateCaseInput | CreateProjectInput | CreateTaskInput,prepared?:{materials:MaterialReference[];verify():void},dispatchSource?:ImportOrigin): RootByKind[K] {
    rootKind(kind); scope(input.workspaceId);
    const extra = kind === 'case' ? ['background', 'expectedOutcome', 'priority','mainGoal']
      : kind === 'project' ? ['caseId', 'scope', 'expectedDelivery', 'dueDate']
        : ['caseId', 'projectId', 'summary', 'purpose', 'dueDate', 'priority', 'references', 'followupOf', 'initialBrief','strategyId','expectedCaseRevision','expectedStrategyRevision','reviewOf'];
    keys(input, [...commonKeys, ...extra]);
    const data = input as unknown as Record<string, unknown>;
    const mainGoal=kind==='case'?data.mainGoal:undefined;if(mainGoal!==undefined&&mainGoal!==null){keys(mainGoal,['goalId','version','requireCurrent']);if(mainGoal.requireCurrent!==undefined&&mainGoal.requireCurrent!==true)fail('INVALID_INPUT');uuid(mainGoal.goalId);if(!Number.isSafeInteger(mainGoal.version)||Number(mainGoal.version)<1)fail('INVALID_INPUT');}
    const name = text(data.name).trim();
    const selectedOwner = data.owner === undefined ? undefined : owner(data.owner);
    const caseId = kind === 'case' || kind === 'task' && (data.caseId === undefined || data.caseId === null) ? null : uuid(data.caseId);
    const projectId = kind === 'task' && data.projectId !== undefined && data.projectId !== null ? uuid(data.projectId) : null;
    if (projectId && !caseId) fail('INVALID_INPUT');
    const details: Record<string, SQLInputValue> = kind === 'case'
      ? { background: text(data.background ?? '', 20000, true), expected_outcome: text(data.expectedOutcome ?? '', 20000, true), priority: priority(data.priority), status: 'active', round: 1 }
      : kind === 'project'
        ? { case_id: caseId, scope: text(data.scope ?? '', 20000, true), expected_delivery: text(data.expectedDelivery ?? '', 20000, true), due_date: date(data.dueDate), status: 'active' }
        : { case_id: caseId, project_id: projectId, summary: text(data.summary ?? '', 20000, true), purpose: text(data.purpose ?? '', 20000, true), due_date: date(data.dueDate), priority: priority(data.priority), status: 'draft' };
    const context = kind === 'task' ? { ...(data.references === undefined ? {} : { references:data.references }), ...(data.followupOf === undefined ? {} : { followupOf:data.followupOf }), ...(data.initialBrief === undefined ? {} : { initialBrief:data.initialBrief }), ...(data.reviewOf===undefined?{}:{reviewOf:data.reviewOf}), ...Object.fromEntries(['strategyId','expectedCaseRevision','expectedStrategyRevision'].filter(k=>data[k]!==undefined).map(k=>[k,data[k]])) } : kind==='case'&&mainGoal!==undefined?{mainGoal}:{};
    return operation(input.operationId, { action: 'create', kind, name, owner: selectedOwner ?? null, inheritOwner: selectedOwner === undefined, ...details, ...context, ...(dispatchSource?{dispatchSource}:{}) }, () => {
      prepared?.verify();if(kind==='task'&&(input as CreateTaskInput).initialBrief?.materials?.length&&!prepared)fail('INVALID_INPUT');
      if(kind==='project'||projectId)fail('PROJECT_RETIRED');
      if(kind==='case'&&object(mainGoal))goals.version(workspaceId,String(mainGoal.goalId),Number(mainGoal.version),mainGoal.requireCurrent===true);
      const inherited = caseId ? parents(caseId, null) : actor;
      const resolvedOwner = selectedOwner === undefined ? inherited : selectedOwner;
      const next = db.prepare(`INSERT INTO root_counters VALUES (?,?,1)
        ON CONFLICT(workspace_id,kind) DO UPDATE SET value=value+1 RETURNING value`).get(workspaceId, kind);
      const time = new Date().toISOString();
      const result = repos[kind].insert({ id: randomUUID(), workspace_id: workspaceId,
        code: `${kind[0]!.toUpperCase()}-${String(next!.value).padStart(6, '0')}`, name,
        creator_id: actor.id, creator_name: actor.name, owner_json: resolvedOwner === null ? null : JSON.stringify(resolvedOwner),
        revision: 1, created_at: time, updated_at: time, ...details,
      }) as RootByKind[K];
      if(result.kind==='case'&&object(mainGoal))db.prepare('INSERT INTO case_goal_relations VALUES(?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),workspaceId,result.id,String(mainGoal.goalId),Number(mainGoal.version),result.revision,actor.id,actor.name,result.updatedAt,input.operationId);
      let selectedStrategy:CaseStrategy|null=null;
      if (result.kind === 'task') { taskManagement.created(result, input as CreateTaskInput); briefCommands.created(result,input.operationId,(input as CreateTaskInput).initialBrief,prepared?.materials); selectedStrategy=strategies.created(result,input as CreateTaskInput,input.operationId); acceptance.createdReview(result,input as CreateTaskInput); }
      appendEvent(result, input.operationId, null,selectedStrategy);
      return dispatchSource?{...result,dispatchSource}:result;
    });
  }
  function baseline(kind: 'case' | 'project', input: { id: string; expectedRevision: number }) {
    if (kind !== 'case' && kind !== 'project') fail('INVALID_INPUT');
    if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1) fail('INVALID_INPUT');
    const before = repos[kind].get(uuid(input.id));
    if (before.revision !== input.expectedRevision) fail('REVISION_CONFLICT', before);
    return before;
  }
  function cpEvent(root: RootByKind['case'] | RootByKind['project'], op: string, action: RootEvent['action'], changes: RootEvent['changes'], reason?: string, recordId?: string) {
    db.prepare('INSERT INTO cp_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(), workspaceId,
      root.kind, root.id, root.kind === 'case' ? root.id : root.caseId, root.kind === 'project' ? root.id : null,
      root.revision, action, actor.id, actor.name, op, JSON.stringify(changes), root.updatedAt, reason ?? null, recordId ?? null);
  }
  function changedRoot(kind: 'case' | 'project', before: RootByKind['case'] | RootByKind['project'], fields: Record<string, SQLInputValue>) {
    return repos[kind].update(before as never, fields, new Date().toISOString());
  }
  function qualifyEdit(before: RootByKind['case'] | RootByKind['project'], fields: string[], reason: string | undefined) {
    const parentClosed = before.kind === 'project' && repos.case.get(before.caseId).status === 'closed';
    if (before.status === 'closed' || parentClosed) {
      if (fields.some(field => field !== 'name')) fail('PARENT_CLOSED');
      if (!reason) fail('INVALID_INPUT');
    }
  }
  function lifecycle<K extends 'case' | 'project'>(kind: K, input: CloseRootInput | LifecycleInput, action: 'close' | 'reopen'): RootByKind[K] {
    scope(input.workspaceId);
    keys(input, ['workspaceId', 'operationId', 'id', 'expectedRevision', 'reason', ...(action === 'close' ? ['outcome'] : [])]);
    const reason = text(input.reason, 5000).trim();
    const outcome = 'outcome' in input ? input.outcome : null;
    if (action === 'close' && outcome !== 'completed' && outcome !== 'terminated') fail('INVALID_INPUT');
    return operation(input.operationId, { action, kind, id: uuid(input.id), expectedRevision: input.expectedRevision, reason, outcome }, () => {
      if(kind==='project')fail('PROJECT_RETIRED');
      const before = baseline(kind, input);
      if ((action === 'close') === (before.status === 'closed')) fail('INVALID_STATE');
      if (action === 'reopen' && before.kind === 'project') parents(before.caseId, null);
      const after = changedRoot(kind, before, { status: action === 'close' ? 'closed' : 'active', ...(action === 'reopen' ? { round: before.round + 1 } : {}) });
      const recordId = randomUUID();
      if (action === 'close') {
        const caseId = before.kind === 'case' ? before.id : before.caseId;
        const unfinishedTasks = repos.task.list().filter(task => task.caseId === caseId && (before.kind === 'case' || task.projectId === before.id) && !['done', 'terminated'].includes(task.status)).length;
        const unfinishedProjects = 0; // Project is historical; old closure JSON remains untouched.
        db.prepare('INSERT INTO root_closures VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(recordId, workspaceId, kind, before.id,
          caseId, before.kind === 'project' ? before.id : null, before.round, after.revision, String(outcome), reason, actor.id, actor.name, after.updatedAt,
          JSON.stringify({ unfinishedTasks, unfinishedProjects, ...(before.kind === 'project' ? { milestones: projectRecords.view(workspaceId, before.id).milestones.filter(n => n.state === 'pending').map(n => ({ id:n.id,version:n.version,name:n.name,state:n.state! })) } : {}), ...(before.kind === 'case' ? { milestones:casePlanning.view(workspaceId,before.id).milestones.filter(n=>n.state==='pending').map(n=>({id:n.id,version:n.version,name:n.name,state:n.state!})),summaryRef: caseRecords.view(workspaceId, before.id).summary?.selection.ref ?? null } : {}) }));
      } else {
        const closure = db.prepare('SELECT id FROM root_closures WHERE workspace_id=? AND kind=? AND root_id=? AND round=?').get(workspaceId, kind, before.id, before.round);
        if (!closure) fail('INVALID_STATE');
        db.prepare('INSERT INTO root_reopens VALUES (?,?,?,?,?,?,?,?)').run(recordId, workspaceId, String(closure.id), after.round, reason, actor.id, actor.name, after.updatedAt);
      }
      cpEvent(after, input.operationId, action === 'close' ? 'closed' : 'reopened', {
        status: { before: before.status, after: after.status }, round: { before: before.round, after: after.round },
      }, reason, recordId);
      return after as RootByKind[K];
    });
  }
  const caseRecords = createCaseRecordCommands(db, { materialSources:()=>materials,workspaceId, actor, scope, operation, fail,
    getCase: id => repos.case.get(id),
    baseline: (caseId, revision) => baseline('case', { id: caseId, expectedRevision: revision }) as RootByKind['case'],
    changedCase: before => changedRoot('case', before, {}) as RootByKind['case'],
  });
  const caseMaterials=createCaseMaterialCommands(db,{workspaceId,actor,scope,operation,fail,uuid,materialSources:()=>materials,getCase:id=>repos.case.get(id),baseline:(id,revision)=>baseline('case',{id,expectedRevision:revision}) as RootByKind['case'],changed:before=>changedRoot('case',before,{}) as RootByKind['case']});
  const projectRecords = createProjectRecordCommands(db, { workspaceId, actor, scope, operation, fail,
    getProject: id => repos.project.get(id),
    baseline: (id, revision) => baseline('project', { id, expectedRevision: revision }) as RootByKind['project'],
    changed: before => changedRoot('project', before, {}) as RootByKind['project'],
    assertNewWork: before => { if (before.status === 'closed') fail('PARENT_CLOSED'); parents(before.caseId, null); },
  });
  const selfCompletions=createSelfCompletionCommands(db,{workspaceId,actor,scope,operation,fail,uuid,text,getTask:id=>repos.task.get(id),getCase:id=>repos.case.get(id),tasks:()=>repos.task.list(),updateTask:(before,fields)=>repos.task.update(before,fields,new Date().toISOString())});
  const strategies=createCaseStrategyCommands(db,{canSelfComplete:t=>!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='task_self_completions' AND type='table'").get()&&selfCompletions.view(workspaceId,t.id).canComplete,workspaceId,actor,scope,operation,fail,uuid,text,getCase:id=>repos.case.get(id),getTask:id=>repos.task.get(id),tasks:()=>repos.task.list(),cases:()=>repos.case.list(),goalVersion:(id,n)=>goals.version(workspaceId,id,n),caseGoal:id=>goals.caseView(workspaceId,id),caseBaseline:(id,revision)=>baseline('case',{id,expectedRevision:revision}) as RootByKind['case'],changedCase:before=>changedRoot('case',before,{}) as RootByKind['case'],changedTask:before=>repos.task.update(before,{},new Date().toISOString())});
  const {goals,prepareGoal}=createGoalService(db,{workspaceId,actor,scope,operation,fail,uuid,text,sources:()=>knowledge.sources,getCase:id=>repos.case.get(id),baseline:(id,revision)=>baseline('case',{id,expectedRevision:revision}) as RootByKind['case'],changed:before=>changedRoot('case',before,{}) as RootByKind['case']});
  const casePlanning=createCasePlanningCommands(db,{materialSources:()=>materials,delivery:(taskId,id,n)=>deliveries.metadata(workspaceId,taskId,id,n),workspaceId,actor,scope,operation,fail,uuid,text,date,canonical,getCase:id=>repos.case.get(id),getTask:id=>repos.task.get(id),projects:()=>repos.project.list(),baseline:(id,revision)=>baseline('case',{id,expectedRevision:revision}) as RootByKind['case'],changed:before=>changedRoot('case',before,{}) as RootByKind['case']});
  const sourceHistory=(ref:TaskReference):TaskSourceRecord[]=>{
    scope(ref.workspaceId);
    if(ref.kind==='decision')return caseRecords.history(workspaceId,ref.caseId,ref.recordId).versions;
    if(ref.kind==='case_agreement')return casePlanning.history(workspaceId,ref.caseId,ref.recordId).versions;
    if(repos.project.get(ref.projectId).caseId!==ref.caseId)fail('FORBIDDEN');
    return projectRecords.history(workspaceId,ref.projectId,ref.recordId).versions;
  };
  const taskManagement = createTaskManagement(db, { workspaceId,actor,scope,operation,fail,caseRecords,projectRecords,sourceHistory,
    strategyCreated:strategies.created,getTask:id=>repos.task.get(id),getCase:id=>repos.case.get(id),getProject:id=>repos.project.get(id),
    updateTask:(before,fields)=>repos.task.update(before,fields,new Date().toISOString()),text,uuid,date,owner,priority,canonical,
  });
  const briefCommands=createBriefCommands(db,{materialSources:()=>materials,workspaceId,actor,scope,operation,fail,uuid,text,canonical,caseRecords,projectRecords,sourceHistory,
    getTask:id=>repos.task.get(id),projectCase:id=>repos.project.get(id).caseId,creationReferences:id=>taskManagement.detail(workspaceId,id).references.map(r=>r.ref),
    qualifyCorrection:taskManagement.qualifyCorrection,updateTask:(before,fields)=>repos.task.update(before,fields,new Date().toISOString()),
  });
  const collaboration=createCollaborationCommands(db,{
    createImported:(input,origin)=>create('task',input,undefined,origin),market,guardDispatch,materialSources:()=>materials,workspaceId,actor,scope,operation,fail,uuid,text,canonical,briefs:briefCommands,caseRecords,projectRecords,sourceHistory,
    getTask:id=>repos.task.get(id),getCase:id=>repos.case.get(id),getProject:id=>repos.project.get(id),
    updateTask:(before,fields)=>repos.task.update(before,fields,new Date().toISOString()),...(contents?{contents}:{}),
  });
  const deliveries=createDeliveryCommands(db,{validateResponse:(taskId,gapId,basis,replaces)=>acceptance.validateResponse(taskId,gapId,basis,replaces),receivedResponse:(taskId,gapId,deliveryId,version,op)=>acceptance.receivedResponse(taskId,gapId,deliveryId,version,op),tasks:()=>repos.task.list(),strategies,workspaceId,actor,scope,operation,fail,uuid,text,canonical,getTask:id=>repos.task.get(id),getCase:id=>repos.case.get(id),updateTask:(before,fields)=>repos.task.update(before,fields,new Date().toISOString()),sourceHistory,briefs:briefCommands,collaboration,...(contents?{contents}:{})});
  function packageMaterials(){
    if(!contents)fail('FORBIDDEN');
    return createPackageMaterialCommands(db,workspaceId,actor,contents,knowledge.sources);
  }
  const knowledge:KnowledgeCommands=createKnowledgeCommands(db,{materialSources:()=>materials,workspaceId,actor,scope,operation,fail,uuid,management:createKnowledgeManagement(db,{workspaceId,actor,scope,operation,fail,uuid,get:(space,id)=>knowledge.get(space,id),version:(space,id,n)=>knowledge.version(space,id,n)}),...(contents?{contents}:{}),sources:createKnowledgeSources(db,{workspaceId,actor,scope,fail,deliveries,...(contents?{packages:createPackageSourceReader(db,workspaceId,actor.id,packageMaterials,contents)}:{}),knowledge:(id,n)=>knowledge.version(workspaceId,id,n)})});
  const acceptance=createAcceptanceCommands(db,{assignedByMail,workspaceId,actor,scope,operation,fail,uuid,text,canonical,sourceHistory,getTask:id=>repos.task.get(id),getCase:id=>repos.case.get(id),updateTask:(before,fields)=>repos.task.update(before,fields,new Date().toISOString()),deliveries,collaboration,briefs:briefCommands,...(contents?{contents}:{})});
  const materials=createMaterialSources({uses:ref=>readMaterialUsage(db,workspaceId,ref,fail,(taskId,id)=>{
    try{collaboration.checkHandoffAccess(taskId,id);return true;}
    catch(error){if(error instanceof RootCommandError&&error.code==='FORBIDDEN')return false;throw error;}
  }),knowledge:()=>knowledge,workspaceId,scope,uuid,text,fail,goals:()=>goals,cases:()=>repos.case.list(),tasks:()=>repos.task.list(),strategies:()=>strategies,records:()=>caseRecords,planning:()=>casePlanning,briefs:()=>briefCommands});
  async function qualifyTask<T>(value:CreateTaskInput,signal:AbortSignal|undefined,finish:(write:(placement:Placement)=>RootByKind['task'])=>T){
    const input=structuredClone(value);
    scope(input.workspaceId);uuid(input.operationId);
    const qualified=db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId)
      ?undefined:await qualifyMaterialSelections(workspaceId,input.initialBrief?.materials??[],[],materials,fail,signal);
    return finish(placement=>create('task',{...input,...placement},qualified));
  }
  const prepareTask=(value:CreateTaskInput,signal?:AbortSignal)=>qualifyTask(value,signal,write=>write);
  const business:BusinessCommands={
    memory,
    workspaceHub(space){scope(space);return readWorkspaceHub(db,workspaceId,actor,{cases:()=>repos.case.list(),tasks:()=>repos.task.list(),collaboration,deliveries,acceptance,fail});},
    mailbox(space){scope(space);return readMailbox({briefs:briefCommands,acceptance,selfCompletions,list:(_kind,space)=>{scope(space);return repos.task.list();},fail,tasks:taskManagement,deliveries,collaboration,workspaceHub:space=>{scope(space);return readWorkspaceHub(db,workspaceId,actor,{cases:()=>repos.case.list(),tasks:()=>repos.task.list(),collaboration,deliveries,acceptance,fail});}},createWorkspaceSettings(db,{workspaceId,scope,uuid,text,fail,operation}).read(space).workspace,actor,db);},
    workspaceSearch(space,query){scope(space);return readWorkspaceSearch(db,workspaceId,query,fail);},
    workspaceSettings:createWorkspaceSettings(db,{workspaceId,scope,uuid,text,fail,operation}),
    caseMaterials,materials,knowledge,acceptance,deliveries,
    decisionMap(space){scope(space);const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const result=readDecisionMap({workspaceId,cases:()=>repos.case.list(),tasks:()=>repos.task.list(),goals:()=>goals.list(workspaceId),caseGoal:id=>goals.caseView(workspaceId,id),caseGSA:id=>strategies.view(workspaceId,id),accepted:id=>collaboration.accepted(workspaceId,id)});if(own)db.exec('COMMIT');return result;}catch(e){if(own&&db.isTransaction){try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}fail('STORAGE_UNKNOWN');}}throw e;}},
    selfCompletions,strategies,goals,casePlanning,caseRecords, projectRecords, tasks:taskManagement,briefs:briefCommands,collaboration,
    newOperationId: () => randomUUID(),
    operationResult(targetWorkspace, operationId, expectedRequest) {
      scope(targetWorkspace);
      const row = db.prepare('SELECT result_json, request_digest FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(workspaceId, actor.id, uuid(operationId));
      if(row&&expectedRequest&&row.request_digest!==requestDigest(workspaceId,actor,expectedRequest))fail('OPERATION_CONFLICT');
      const result=row ? JSON.parse(String(row.result_json)) as RootStoredResult : null;
      if(result&&'contract' in result&&(String(result.contract).startsWith('aurora.dispatch-')||['aurora.link-entry/1','aurora.link-plan/1','aurora.gsa-duty/1'].includes(String(result.contract))))fail('FORBIDDEN');
      return result;
    },
    createCase: input => create('case', input),
    createProject: input => create('project', input),
    createTask: input => create('task', input),
    createTaskWithMaterials(value,options={}){return qualifyTask(value,options.signal,write=>write({}));},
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
      keys(input, ['workspaceId', 'operationId', 'id', 'expectedRevision', 'name', 'reason']);
      const id = uuid(input.id), name = text(input.name).trim();
      const reason = input.reason === undefined ? undefined : text(input.reason, 5000).trim();
      if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1) fail('INVALID_INPUT');
      return operation(input.operationId, { action: 'rename', kind, id, name, expectedRevision: input.expectedRevision, ...(reason === undefined ? {} : { reason }) }, () => {
        if(kind==='project')fail('PROJECT_RETIRED');
        const repo = repos[kind];
        const before = repo.get(id);
        if (before.revision !== input.expectedRevision) fail('REVISION_CONFLICT', before);
        // Name correction remains possible for closed parents; no status/new-work mutation.
        if (before.name === name) return before as RootByKind[typeof kind];
        if (before.kind !== 'task') qualifyEdit(before, ['name'], reason);
        else taskManagement.qualifyCorrection(before,reason);
        const after = repo.rename(before as never, name, new Date().toISOString());
        if (after.kind === 'task' && before.kind === 'task') taskManagement.renamed(before,after,input.operationId,reason);
        else if (after.kind !== 'task' && reason) cpEvent(after, input.operationId, 'updated', { name: { before: before.name, after: after.name } }, reason);
        else appendEvent(after, input.operationId, before.name);
        return after as RootByKind[typeof kind];
      });
    },
    update(kind, input) {
      scope(input.workspaceId);
      if (kind !== 'case' && kind !== 'project') fail('INVALID_INPUT');
      const editable = kind === 'case' ? ['name', 'background', 'expectedOutcome', 'owner', 'priority'] : ['name', 'scope', 'expectedDelivery', 'owner', 'dueDate'];
      keys(input, ['workspaceId', 'operationId', 'id', 'expectedRevision', 'reason', ...editable]);
      const values: Record<string, unknown> = {};
      for (const field of editable) {
        if (!Object.hasOwn(input, field)) continue;
        const value = (input as unknown as Record<string, unknown>)[field];
        values[field] = field === 'owner' ? owner(value) : field === 'priority' ? priority(value) : field === 'dueDate' ? date(value)
          : text(value, field === 'name' ? 200 : 20000, field !== 'name');
        if (field === 'name') values[field] = String(values[field]).trim();
      }
      const reason = input.reason === undefined ? undefined : text(input.reason, 5000).trim();
      return operation(input.operationId, { action: 'edit', kind, id: uuid(input.id), expectedRevision: input.expectedRevision, values, reason: reason ?? null }, () => {
        if(kind==='project')fail('PROJECT_RETIRED');
        const before = baseline(kind, input);
        const changes: RootEvent['changes'] = {};
        const fields: Record<string, SQLInputValue> = {};
        const columns: Record<string, string> = { name: 'name', owner: 'owner_json', background: 'background', expectedOutcome: 'expected_outcome', priority: 'priority', scope: 'scope', expectedDelivery: 'expected_delivery', dueDate: 'due_date' };
        for (const [field, value] of Object.entries(values)) {
          const old = (before as unknown as Record<string, unknown>)[field];
          if (canonical(old) === canonical(value)) continue;
          changes[field] = { before: old, after: value };
          fields[columns[field]!] = field === 'owner' && value !== null ? JSON.stringify(value) : value as SQLInputValue;
        }
        if (!Object.keys(changes).length) return before as RootByKind[typeof kind];
        qualifyEdit(before, Object.keys(changes), reason);
        const after = changedRoot(kind, before, fields);
        cpEvent(after, input.operationId, 'updated', changes, reason);
        return after as RootByKind[typeof kind];
      });
    },
    setCaseStatus(input) {
      scope(input.workspaceId); keys(input, ['workspaceId', 'operationId', 'id', 'expectedRevision', 'status']);
      if (input.status !== 'active' && input.status !== 'observing') fail('INVALID_INPUT');
      return operation(input.operationId, { action: 'case-status', id: uuid(input.id), status: input.status, expectedRevision: input.expectedRevision }, () => {
        const before = baseline('case', input) as RootByKind['case'];
        if (before.status === 'closed') fail('PARENT_CLOSED');
        if (before.status === input.status) return before;
        const after = changedRoot('case', before, { status: input.status }) as RootByKind['case'];
        cpEvent(after, input.operationId, 'status_changed', { status: { before: before.status, after: after.status } });
        return after;
      });
    },
    closeRoot: (kind, input) => lifecycle(kind, input, 'close'),
    reopenRoot: (kind, input) => lifecycle(kind, input, 'reopen'),
    closures(kind, targetWorkspace, id) {
      scope(targetWorkspace); baseline(kind, { id, expectedRevision: repos[kind].get(id).revision });
      return db.prepare(`SELECT c.*,r.id AS reopen_id,r.new_round,r.reason AS reopen_reason,r.actor_id AS reopen_actor_id,r.actor_name AS reopen_actor_name,r.occurred_at AS reopened_at
        FROM root_closures c LEFT JOIN root_reopens r ON r.workspace_id=c.workspace_id AND r.closure_id=c.id
        WHERE c.workspace_id=? AND c.kind=? AND c.root_id=? ORDER BY c.round DESC`).all(workspaceId, kind, id).map(row => ({
          id: String(row.id), workspaceId, kind, rootId: id, round: Number(row.round), revision: Number(row.revision),
          outcome: row.outcome as RootClosure['outcome'], reason: String(row.reason), occurredAt: String(row.occurred_at),
          actor: { kind: 'local', id: String(row.actor_id), name: String(row.actor_name) }, snapshot: JSON.parse(String(row.snapshot_json)) as RootClosure['snapshot'],
          reopen: row.reopen_id === null ? null : { id: String(row.reopen_id), newRound: Number(row.new_round), reason: String(row.reopen_reason),
            actor: { kind: 'local', id: String(row.reopen_actor_id), name: String(row.reopen_actor_name) }, occurredAt: String(row.reopened_at) },
        }));
    },
    events(targetWorkspace, caseId, projectId) {
      scope(targetWorkspace);
      if (projectId) { if (repos.project.get(projectId).caseId !== caseId) fail('FORBIDDEN'); } else repos.case.get(caseId);
      const hasAcceptance=!!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='acceptance_events'").get();const hasDelivery=deliveryTableExists(db);
      const hasSelf=!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='task_self_completions' AND type='table'").get();
      const hasStrategies=!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='case_strategy_versions' AND type='table'").get();
      const strategyEvents=hasStrategies?`UNION ALL SELECT operation_id,workspace_id,'case',case_id,case_id,NULL,NULL,case_revision,'updated',actor_id,actor_name,operation_id,
        json_object('strategy',json_object('before',CASE WHEN version=1 THEN NULL ELSE json_object('caseId',case_id,'strategyId',strategy_id,'version',version-1) END,'after',json_object('caseId',case_id,'strategyId',strategy_id,'version',version))),recorded_at,reason,strategy_id FROM case_strategy_versions WHERE workspace_id=? AND case_id=?
        UNION ALL SELECT id,workspace_id,'case',case_id,case_id,NULL,NULL,case_revision,'updated',actor_id,actor_name,operation_id,
        json_object('taskReference',json_object('before',NULL,'after',json_object('taskId',task_id,'action',action))),recorded_at,reason,NULL FROM case_task_reference_events WHERE workspace_id=? AND case_id=?`:'';
      return db.prepare(`SELECT *,NULL AS reason,NULL AS record_id FROM root_events WHERE workspace_id=? AND case_id=?
        UNION ALL SELECT id,workspace_id,kind,subject_id,case_id,project_id,NULL AS task_id,revision,action,actor_id,actor_name,operation_id,changes_json,occurred_at,reason,record_id
        FROM cp_events WHERE workspace_id=? AND case_id=?
        UNION ALL SELECT id,workspace_id,kind,subject_id,case_id,project_id,NULL AS task_id,revision,action,actor_id,actor_name,operation_id,changes_json,occurred_at,reason,record_id
        FROM case_record_events WHERE workspace_id=? AND case_id=?
        UNION ALL SELECT id,workspace_id,kind,subject_id,case_id,project_id,NULL AS task_id,revision,action,actor_id,actor_name,operation_id,changes_json,occurred_at,reason,record_id
        FROM project_record_events WHERE workspace_id=? AND case_id=?
        UNION ALL SELECT id,workspace_id,kind,subject_id,case_id,project_id,NULL AS task_id,revision,action,actor_id,actor_name,operation_id,changes_json,occurred_at,reason,record_id FROM case_plan_events WHERE workspace_id=? AND case_id=?
        UNION ALL SELECT *,NULL AS record_id FROM task_events WHERE workspace_id=? AND case_id=?
        UNION ALL SELECT *,NULL AS record_id FROM brief_events WHERE workspace_id=? AND case_id=? ${collaborationTableExists(db)?'UNION ALL SELECT *,NULL AS record_id FROM collaboration_events WHERE workspace_id=? AND case_id=?':''} ${hasDelivery?'UNION ALL SELECT *,NULL AS record_id FROM delivery_events WHERE workspace_id=? AND case_id=?':''} ${hasAcceptance?'UNION ALL SELECT *,NULL AS record_id FROM acceptance_events WHERE workspace_id=? AND case_id=?':''} ${strategyEvents} ${hasSelf?'UNION ALL SELECT *,NULL AS record_id FROM ('+SELF_COMPLETION_EVENTS+') WHERE workspace_id=? AND case_id=?':''} ORDER BY occurred_at DESC,id DESC`).all(workspaceId, caseId, workspaceId, caseId, workspaceId, caseId, workspaceId, caseId,workspaceId,caseId,workspaceId,caseId,workspaceId,caseId,...(collaborationTableExists(db)?[workspaceId,caseId]:[]),...(hasDelivery?[workspaceId,caseId]:[]),...(hasAcceptance?[workspaceId,caseId]:[]),...(hasStrategies?[workspaceId,caseId,workspaceId,caseId]:[]),...(hasSelf?[workspaceId,caseId]:[])).map<RootEvent>(row => ({
        id: String(row.id), workspaceId, kind: row.kind as RootKind, subjectId: String(row.subject_id),
        caseId: String(row.case_id), projectId: row.project_id as string | null, taskId: row.task_id as string | null,
        revision: Number(row.revision), action: row.action as RootEvent['action'],
        actor: { kind: 'local', id: String(row.actor_id), name: String(row.actor_name) },
        operationId: String(row.operation_id), occurredAt: String(row.occurred_at), changes: JSON.parse(String(row.changes_json)) as RootEvent['changes'],
        ...(row.reason === null ? {} : { reason: String(row.reason) }), ...(row.record_id === null ? {} : { recordId: String(row.record_id) }),
      })).filter(event => projectId === undefined || event.projectId === projectId
        || event.action==='task_organized' && event.changes.projectId?.after===projectId);
    },
  };
  return {business,actor,scope,operation,collaboration,packageMaterials,prepareGoal,prepareTask};
}

type Background=Pick<LessonUse,'selection'|'published'>;
interface CompositionInput {
 operationId:string;
 /** Immutable Host intent including the source draft and every nonprepared write. */
 request:object;
 children:string[];
 goal?:GoalConfirm;
 tasks:CreateTaskInput[];
 backgrounds?:(Background&{operationId:string})[];
}
// Only called inside the authenticated independent-task confirmation transaction.
export function createIndependentTask(db:DatabaseSync,w:string,actor:LocalActor,name:string,due:string){
 if(!db.isTransaction)fail('INVALID_STATE');
 const {business}=assembleBusiness(db,w,actor,undefined,runOperationInTransaction);
 return business.createTask({workspaceId:w,operationId:randomUUID(),name,dueDate:due||null,caseId:null,priority:'normal',purpose:''});
}

type Placement=Pick<CreateTaskInput,'caseId'|'strategyId'|'expectedCaseRevision'|'expectedStrategyRevision'>;
interface CompositionWrites {
 confirmGoal():GoalReceipt;
 createCase:RootCommands['createCase'];
 linkGoal:GoalCommands['link'];
 strategy:CaseStrategyCommands['write'];
 reference:CaseStrategyCommands['reference'];
 createTask(operationId:string,placement:Placement):RootByKind['task'];
}

/** Server only. No public commands, transaction handle or async work inside the commit. */
export async function prepareComposition(db:DatabaseSync,w:string,actor:LocalActor,value:CompositionInput,signal?:AbortSignal){
 const plan=structuredClone(value),parent=uuid(plan.operationId);
 const ids=new Set(plan.children.map(uuid));
 if(ids.has(parent)||ids.size!==plan.children.length)fail('OPERATION_CONFLICT');
 const preparedIds=[...(plan.goal?[plan.goal.operationId]:[]),...plan.tasks.map(t=>t.operationId)];
 // A confirmed all-reuse decision has a parent receipt but no domain mutations.
 if(new Set(preparedIds).size!==preparedIds.length||preparedIds.some(id=>!ids.has(id)))fail('INVALID_INPUT');
 const exists=(id:string)=>db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(id);
 let next:number|undefined;
 const child:typeof runOperation=(connection,space,owner,id,request,action,error)=>{
  if(next===undefined||!db.isTransaction)fail('INVALID_STATE');
  if(uuid(id)!==plan.children[next]||exists(id))fail('OPERATION_CONFLICT');
  const result=runOperationInTransaction(connection,space,owner,id,request,action,error);
  next++;
  return result;
 };
 const bindings=new Map<string,Background>();
 for(const {operationId,selection,published} of plan.backgrounds??[]){
  if(bindings.has(operationId)||!plan.tasks.some(task=>task.operationId===operationId))fail('INVALID_INPUT');
  bindings.set(operationId,{selection,published});
 }
 const graph=assembleBusiness(db,w,actor,undefined,child,bindings);
 graph.scope(w);
 if(db.isTransaction)fail('INVALID_STATE');
 const {business,prepareGoal,prepareTask}=graph;
 const request={action:'gsa-composition',plan};
 const replay=!!exists(parent);
 const tasks=new Map<string,Awaited<ReturnType<typeof prepareTask>>>();
 let goal:(()=>GoalReceipt)|undefined;
 if(!replay){
  signal?.throwIfAborted();
  // File and package access cannot be pinned by this SQLite transaction.
  if(plan.goal?.details.sources.some(ref=>ref.kind!=='knowledge')||
    plan.tasks.some(t=>t.initialBrief?.materials?.some(m=>m.reference.kind==='delivery')))fail('INVALID_STATE');
  if(plan.goal)goal=await prepareGoal(plan.goal,signal);
  for(const task of plan.tasks)tasks.set(task.operationId,await prepareTask(task,signal));
 }
 function commit<T extends object>(work:(writes:CompositionWrites)=>T):T{
  graph.scope(w);
  if(db.isTransaction)fail('INVALID_STATE');
  return runOperation(db,w,graph.actor,parent,request,()=>{
   if(replay)fail('STORAGE_UNKNOWN');
   signal?.throwIfAborted();
   let active=true,failed=false;
   function guarded<R>(apply:()=>R):R{
    if(!active||failed)fail('INVALID_STATE');
    try{return apply();}catch(error){failed=true;throw error;}
   }
   function unprepared<I extends {operationId:string},R>(input:I,apply:(v:I)=>R){
    return guarded(()=>{
     if(preparedIds.includes(input.operationId))fail('OPERATION_CONFLICT');
     return apply(input);
    });
   }
   next=0;
   try{
    const result=work({
     confirmGoal:()=>guarded(()=>goal?goal():fail('INVALID_STATE')),
     createCase:input=>unprepared(input,business.createCase),
     linkGoal:input=>unprepared(input,business.goals.link),
     strategy:input=>unprepared(input,business.strategies.write),
     reference:input=>unprepared(input,business.strategies.reference),
     createTask:(id,placement)=>guarded(()=>{
      keys(placement,['caseId','strategyId','expectedCaseRevision','expectedStrategyRevision']);
      const create=tasks.get(id)??fail('INVALID_INPUT');
      return create(placement);
     }),
    });
    if(!object(result)||typeof result.then==='function')fail('INVALID_INPUT');
    if(failed||next!==plan.children.length)fail('INVALID_STATE');
    signal?.throwIfAborted();
    return result;
   }finally{active=false;next=undefined;}
  },fail);
 }
 return {commit};
}

// Package ingestion shares the business graph, without constructing independent-app services.
export function packageAccess(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor,contents:ContentCommands){
  const {business,actor,packageMaterials}=assembleBusiness(db,workspaceId,suppliedActor,contents);
  const materials=packageMaterials();
  return {materials,receptions:()=>createKnowledgeReception(db,workspaceId,actor,materials,business.knowledge)};
}

type PrivateRecords=Pick<RootCommands,'dispatchDirectory'|'assistant'|'modelSettings'|'market'|'mailCollaboration'|'cloud'|'provision'>;
export type CoreCommands=Omit<RootCommands,keyof PrivateRecords>;
export type RecordBinder=(db:DatabaseSync,port:{
  workspaceId:string;actor:LocalActor;scope(value:unknown):void;fail:typeof fail;
  collaboration:ReturnType<typeof createCollaborationCommands>;contents:ContentCommands|undefined;
  knowledge:RootCommands['knowledge'];deliveries:RootCommands['deliveries'];
  operation<T extends RootStoredResult>(id:string,request:object,action:()=>T):T;
})=>PrivateRecords;

/** Trusted Host composition only. The independent app binds its own private records. */
export function createRootCommands(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor,contents:ContentCommands,records:RecordBinder):RootCommands;
export function createRootCommands(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor,contents?:ContentCommands,local?:{deviceBusy(id:string):boolean}):CoreCommands;
export function createRootCommands(db:DatabaseSync,workspaceId:string,suppliedActor:LocalActor,contents?:ContentCommands,records?:RecordBinder|{deviceBusy(id:string):boolean}):CoreCommands & Partial<PrivateRecords>{
  const {business,actor,scope,operation,collaboration}=assembleBusiness(db,workspaceId,suppliedActor,contents);
  const localSettings=createLocalSettings(db,{scope,actor,fail,operation});
  if(typeof records==='function'){
    const {knowledge,deliveries}=business;
    return {...business,...records(db,{workspaceId,scope,actor,fail,operation,knowledge,deliveries,collaboration,contents}),localSettings};
  }
  if(records)collaboration.bindDirect(records.deviceBusy);
  // Exclude channel methods and the internal enqueue/source arguments of prepare and fact.
  const {accepted,view,handoff,preview,prepare,fact,request,updateRequest,inspect,markdown}=collaboration;
  return {
    ...business,localSettings,
    collaboration:{accepted,view,handoff,preview,request,updateRequest,inspect,markdown,
      prepare:(input,options)=>prepare(input,options),
      fact:(input,options)=>fact(input,options)},
    operationResult(space,id,expected){
      const receipt=business.operationResult(space,id,expected);
      if(receipt&&'contract' in receipt&&[
        'aurora.model-settings/1','aurora.model-check/1','aurora.assistant-intent/1',
        'aurora.cloud-receipt/1','aurora.provision-intent/1',
      ].includes(receipt.contract))fail('FORBIDDEN');
      return receipt;
    },
  };
}
