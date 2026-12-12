import {readBusinessMaterials,saveBusinessMaterials,materialField} from './business-material-relations.ts';
import {qualifyMaterialSelections} from './material-consumers.ts';
import type {MaterialWritePort} from './material-source-types.ts';
import type {MaterialReference} from '../shared/material-contracts.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {sqlText} from './sql-text.ts';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type { CaseRoot, LocalActor, ManagementRoot, RootEvent } from '../shared/root-contracts.ts';
import type {
  CaseRecord, CaseRecordCommand, CaseRecordCommands, CaseRecordReceipt, CaseRecordRef,
  SummarySelection,
} from '../shared/case-record-contracts.ts';
import type { RootErrorCode } from './root-commands.ts';

type Row = Record<string, SQLOutputValue>;
/** Host injects the existing Case aggregate/operation authority, never a client capability. */
export interface CaseRecordPort {
  materialSources():MaterialWritePort;
  workspaceId: string; actor: LocalActor;
  scope(workspaceId: unknown): void;
  getCase(id: string): CaseRoot;
  baseline(caseId: string, revision: number): CaseRoot;
  changedCase(before: CaseRoot): CaseRoot;
  operation<T extends ManagementRoot | CaseRecordReceipt>(id: string, request: object, action: () => T): T;
  fail(code: RootErrorCode, current?: ManagementRoot): never;
}

export function createCaseRecordCommands(db: DatabaseSync, port: CaseRecordPort): CaseRecordCommands {
  const { workspaceId: w, actor } = port;
  const fail: (code: RootErrorCode, current?: ManagementRoot) => never = port.fail;
  function uuid(value: unknown): string {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(value)) fail('INVALID_INPUT');
    return value;
  }
  function integer(value: unknown): number {
    if (!Number.isSafeInteger(value) || Number(value) < 1) fail('INVALID_INPUT');
    return Number(value);
  }
  function text(value: unknown, max: number, required = true): string {
    if (typeof value !== 'string' || /[\uD800-\uDFFF]/u.test(value) || value.length > max || (required && !value.trim())) fail('INVALID_INPUT');
    return value.trim();
  }
  function time(value: unknown): string {
    const raw = text(value, 40), m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/u.exec(raw);
    if (!m) fail('INVALID_INPUT');
    const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number);
    const date = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00.000Z`);
    if (!Number.isFinite(date.valueOf()) || date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day
      || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59
      || (m[8] !== 'Z' && (Number(m[8]!.slice(1, 3)) > 23 || Number(m[8]!.slice(4)) > 59))
      || !Number.isFinite(Date.parse(raw))) fail('INVALID_INPUT');
    return new Date(raw).toISOString();
  }
  function ref(record: CaseRecord): CaseRecordRef {
    return { workspaceId: w, caseId: record.caseId, recordId: record.id, kind: record.kind, version: record.version };
  }
  function fromRow(row: Row): CaseRecord {
    return {
      id: String(row.record_id), workspaceId: w, caseId: String(row.case_id), kind: row.kind as CaseRecord['kind'],
      code: String(row.code), round: Number(row.round), version: Number(row.version), state: row.state as CaseRecord['state'],
      content: sqlText(row.content_bytes), detail: sqlText(row.detail_bytes), person: sqlText(row.person_bytes), factAt: String(row.fact_at),
      recordedAt: String(row.recorded_at), actor: { kind: 'local', id: String(row.actor_id), name: sqlText(row.actor_name_bytes) },
      change: row.change_kind as CaseRecord['change'], changeReason: row.change_reason_bytes===null?null:sqlText(row.change_reason_bytes),
      supersedes: row.supersedes_record_id === null ? null : { recordId: String(row.supersedes_record_id), version: Number(row.supersedes_version) },
      replacedById: row.replaced_by_id as string | null, refs: [], ...materialField(readBusinessMaterials(db,'case_record_materials',[w,String(row.case_id),String(row.record_id),Number(row.version)])),
    };
  }
  function versions(caseId: string, recordId?: string): CaseRecord[] {
    const extra = recordId ? 'AND v.record_id=?' : '';
    return db.prepare(`SELECT v.*,CAST(v.content AS BLOB) content_bytes,CAST(v.detail AS BLOB) detail_bytes,CAST(v.person AS BLOB) person_bytes,CAST(v.change_reason AS BLOB) change_reason_bytes,CAST(v.actor_name AS BLOB) actor_name_bytes,r.kind,r.code,r.round FROM case_record_versions v
      JOIN case_records r ON r.workspace_id=v.workspace_id AND r.case_id=v.case_id AND r.id=v.record_id
      WHERE v.workspace_id=? AND v.case_id=? ${extra} ORDER BY v.record_id,v.version DESC`)
      .all(w, caseId, ...(recordId ? [recordId] : [])).map(fromRow);
  }
  function current(caseId: string, recordId: string): CaseRecord {
    return versions(caseId, recordId)[0] ?? fail('NOT_FOUND');
  }
  function selections(caseId: string): SummarySelection[] {
    return db.prepare('SELECT *,CAST(actor_name AS BLOB) actor_name_bytes FROM case_summary_selections WHERE workspace_id=? AND case_id=? ORDER BY revision DESC')
      .all(w, caseId).map(row => ({ id: String(row.id), workspaceId: w, caseId,
        ref: { workspaceId: w, caseId, kind: 'feedback', recordId: String(row.record_id), version: Number(row.version) },
        previousId: row.previous_id as string | null, revision: Number(row.revision), selectedAt: String(row.selected_at),
        actor: { kind: 'local', id: String(row.actor_id), name: sqlText(row.actor_name_bytes) }, reason: row.reason as string | null }));
  }
  function saveVersion(record: CaseRecord): void {
    db.prepare('INSERT INTO case_record_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(w, record.caseId, record.id, record.version, record.state, record.content, record.detail, record.person,
        record.factAt, record.recordedAt, actor.id, actor.name, record.change, record.changeReason,
        record.supersedes?.recordId ?? null, record.supersedes?.version ?? null, record.replacedById);
    saveBusinessMaterials(db,'case_record_materials',[w,record.caseId,record.id,record.version],record.materials??[]);
  }
  function identity(item: CaseRoot, kind: CaseRecord['kind']): Pick<CaseRecord, 'id' | 'code' | 'round'> {
    const id = randomUUID();
    const number = db.prepare(`INSERT INTO case_record_counters VALUES (?,?,1)
      ON CONFLICT(workspace_id,kind) DO UPDATE SET value=value+1 RETURNING value`).get(w, kind)!;
    const code = `${kind === 'decision' ? 'D' : 'F'}-${String(number.value).padStart(6, '0')}`;
    db.prepare('INSERT INTO case_records VALUES (?,?,?,?,?,?)').run(id, w, item.id, kind, code, item.round);
    return { id, code, round: item.round };
  }
  function select(item: CaseRoot, record: CaseRecord, reason: string | null): SummarySelection {
    const result: SummarySelection = { id: randomUUID(), workspaceId: w, caseId: item.id, ref: ref(record),
      previousId: selections(item.id)[0]?.id ?? null, revision: item.revision,
      selectedAt: item.updatedAt, actor, reason };
    db.prepare('INSERT INTO case_summary_selections VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(result.id, w, item.id,
      record.id, record.version, result.previousId, item.revision, result.selectedAt, actor.id, actor.name, reason);
    return result;
  }
  function event(item: CaseRoot, operationId: string, action: RootEvent['action'], record: CaseRecord,
    before: CaseRecord | null, selection: SummarySelection | null, previousSummary: SummarySelection | null, reason: string | null) {
    const changes: RootEvent['changes'] = { record: { before: before ? ref(before) : null, after: ref(record) } };
    if (selection) changes.summary = { before: previousSummary?.ref ?? null, after: selection.ref };
    db.prepare('INSERT INTO case_record_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
      randomUUID(), w, 'case', item.id, item.id, null, item.revision, action, actor.id, actor.name,
      operationId, JSON.stringify(changes), item.updatedAt, reason, record.id,
    );
  }
  return {
    view(targetWorkspace, caseId) {
      port.scope(targetWorkspace); const item = port.getCase(uuid(caseId));
      const all = versions(caseId), latest = new Map<string, CaseRecord>();
      for (const record of all) if (!latest.has(record.id)) latest.set(record.id, record);
      const summaryChanges = selections(caseId), selection = summaryChanges[0];
      const selected = selection && all.find(r => r.id === selection.ref.recordId && r.version === selection.ref.version);
      if (selection && !selected) fail('STORAGE_UNKNOWN'); // Never substitute another version.
      const source = selected && latest.get(selected.id)!;
      return { contract: 'aurora.case-records/1', item, records: [...latest.values()].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt) || b.code.localeCompare(a.code)),
        summary: selection && selected && source ? { selection, record: selected, latestVersion: source.version, currentState: source.state } : null, summaryChanges };
    },
    history(targetWorkspace, caseId, recordId) {
      port.scope(targetWorkspace); const item = port.getCase(uuid(caseId));
      const found = versions(caseId, uuid(recordId)); if (!found.length) fail('NOT_FOUND');
      return { contract: 'aurora.case-record-history/1', item, versions: found };
    },
    write(input){return writeCore(input);},
    async writeWithMaterials(value,options={}){const input=structuredClone(value);port.scope(input.workspaceId);uuid(input.caseId);uuid(input.operationId);
      if(db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId))return port.operation(input.operationId,{action:'case-record',input},()=>fail('INVALID_STATE'));
      if(input.action!=='create'&&input.action!=='correct'&&input.action!=='replace'){if(Object.hasOwn(input,'materials'))fail('INVALID_INPUT');return writeCore(input);}
      const prior=input.action==='create'?[]:current(input.caseId,input.recordId).materials??[],selected=input.materials??prior.map(m=>({reference:m.reference,range:m.range})),q=await qualifyMaterialSelections(w,selected,prior,port.materialSources(),fail,options.signal);
      return writeCore(input,q);
    },
  };
  function writeCore(input:CaseRecordCommand,prepared?:{materials:MaterialReference[];verify():void}):CaseRecordReceipt {
      if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_INPUT');
      port.scope(input.workspaceId); uuid(input.caseId); uuid(input.operationId); integer(input.expectedRevision);
      const action = input.action;
      const extra = action === 'create' ? ['kind', 'content', 'detail', 'person', 'factAt', 'selectSummary', 'materials']
        : action === 'correct' || action === 'replace' ? ['recordId', 'expectedVersion', 'content', 'detail', 'person', 'factAt', 'reason', 'materials', ...(action === 'replace' ? ['kind'] : [])]
          : action === 'withdraw' || action === 'inactivate' ? ['recordId', 'expectedVersion', 'reason']
            : action === 'select_summary' ? ['recordId', 'expectedVersion', 'selectedVersion', 'reason'] : fail('INVALID_INPUT');
      if (Object.keys(input).some(key => !['workspaceId', 'operationId', 'caseId', 'expectedRevision', 'action', ...extra].includes(key))) fail('INVALID_INPUT');
      // Request identity includes the exact original fields and bases; no later data refills it.
      return port.operation(input.operationId, { action: 'case-record', input }, () => {
        if(Object.hasOwn(input,'materials')&&!prepared)fail('INVALID_INPUT');prepared?.verify();
        const item = port.baseline(input.caseId, input.expectedRevision);
        const previousSummary = selections(item.id)[0] ?? null;
        const receipt = (root: CaseRoot, records: CaseRecord[], summaryChange: SummarySelection | null): CaseRecordReceipt => ({
          contract: 'aurora.case-record-mutation/1', operationId: input.operationId, workspaceId: w, caseId: item.id, item: root, records, summaryChange,
        });
        let old: CaseRecord | null = null;
        if (action !== 'create') {
          const target = input as CaseRecordCommand & { recordId: string; expectedVersion: number };
          old = current(item.id, uuid(target.recordId));
          if (old.version !== integer(target.expectedVersion)) fail('REVISION_CONFLICT', item);
        }
        const contentAction = action === 'create' || action === 'replace' || action === 'correct';
        const data = input as CaseRecordCommand & { kind?: CaseRecord['kind']; content?: string; detail?: string; person?: string; factAt?: string; selectSummary?: boolean; reason?: string; selectedVersion?: number };
        const kind = action === 'create' ? data.kind : old!.kind;
        if (kind !== 'decision' && kind !== 'feedback') fail('INVALID_INPUT');
        const reason = data.reason === undefined ? null : text(data.reason, 5000);
        if (action !== 'create' && action !== 'select_summary' && !reason) fail('INVALID_INPUT');
        if ((action === 'replace' || (action === 'create' && kind === 'decision')) && item.status === 'closed') fail('PARENT_CLOSED');
        if ((action === 'replace' || action === 'withdraw') && (kind !== 'decision' || old!.state !== 'active')) fail('INVALID_STATE');
        if (action === 'replace' && data.kind !== undefined && data.kind !== 'decision') fail('INVALID_INPUT');
        if (action === 'inactivate' && (kind !== 'feedback' || old!.state !== 'active')) fail('INVALID_STATE');
        if (data.selectSummary !== undefined && (typeof data.selectSummary !== 'boolean' || kind !== 'feedback')) fail('INVALID_INPUT');
        if (kind === 'feedback' && Object.hasOwn(data, 'person')) fail('INVALID_INPUT');

        if (action === 'select_summary') {
          if (kind !== 'feedback' || old!.state !== 'active') fail('INVALID_STATE');
          const selected = versions(item.id, old!.id).find(r => r.version === integer(data.selectedVersion));
          if (!selected) fail('NOT_FOUND');
          if (selected.state !== 'active') fail('INVALID_STATE');
          if (previousSummary?.ref.recordId === selected.id && previousSummary.ref.version === selected.version) return receipt(item, [selected], null);
          const after = port.changedCase(item), selection = select(after, selected, reason);
          event(after, input.operationId, 'summary_selected', selected, old, selection, previousSummary, reason);
          return receipt(after, [selected], selection);
        }
        const body = contentAction ? { content: text(data.content, 20000), detail: text(data.detail ?? '', kind === 'feedback' ? 5000 : 20000, kind === 'feedback'),
          person: kind === 'decision' ? text(data.person, 200) : old?.person ?? actor.name, factAt: time(data.factAt) } : null;
        const materials=prepared?.materials??old?.materials??[];
        if (action === 'correct' && old && body && canonicalJson(old.materials??[])===canonicalJson(materials) && ['content', 'detail', 'person', 'factAt'].every(key => old![key as keyof typeof body] === body[key as keyof typeof body])) return receipt(item, [old], null);

        const after = port.changedCase(item), at = after.updatedAt;
        const records: CaseRecord[] = [];
        let record: CaseRecord;
        if (action === 'create' || action === 'replace') {
          record = { ...identity(item, kind), workspaceId: w, caseId: item.id, kind, version: 1, state: 'active',
            ...body!, recordedAt: at, actor, change: 'created', changeReason: reason,
            supersedes: old ? { recordId: old.id, version: old.version } : null, replacedById: null, refs: [],...materialField(materials) };
          saveVersion(record); records.push(record);
          if (old) {
            const prior: CaseRecord = { ...old, version: old.version + 1, state: 'replaced', change: 'replaced', changeReason: reason,
              replacedById: record.id, actor, recordedAt: at };
            saveVersion(prior); records.push(prior);
          }
        } else {
          const {materials:_oldMaterials,...original}=old!;
          record = { ...original, ...(body ?? {}),...materialField(materials), version: old!.version + 1, actor, recordedAt: at, changeReason: reason,
            change: action === 'correct' ? 'corrected' : action === 'withdraw' ? 'withdrawn' : 'inactivated',
            state: action === 'correct' ? old!.state : action === 'withdraw' ? 'withdrawn' : 'inactive' };
          saveVersion(record); records.push(record);
        }
        const selection = data.selectSummary ? select(after, record, null) : null;
        const eventAction = `${kind}_${action === 'create' ? 'created' : action === 'correct' ? 'corrected' : action === 'replace' ? 'replaced' : action === 'withdraw' ? 'withdrawn' : 'inactivated'}` as RootEvent['action'];
        event(after, input.operationId, eventAction, record, old, selection, previousSummary, reason);
        return receipt(after, records, selection);
      });

  }
}
