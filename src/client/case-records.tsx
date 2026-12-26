import {uiText,uiLabel,locale} from './language.ts';
import {Writing} from './six-writing.tsx';
import {PrepareKnowledge} from './material-work.tsx';
import {MaterialPicker,MaterialReferences} from './material-sources.tsx';
import type {MaterialSelection} from '../shared/material-contracts.ts';
import {materialSelections} from './material-api.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { CaseRoot } from '../shared/root-contracts.ts';
import type { CaseRecord, CaseRecordHistory, CaseRecordsView } from '../shared/case-record-contracts.ts';
import { createManagementClient, ManagementClientError } from './management-api.ts';
import { Dialog, Empty, Icon, Panel, errorText, savePreference } from './ui.tsx';

const api = createManagementClient();
export const recordTime = (value: string) => new Intl.DateTimeFormat(locale(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short' }).format(new Date(value));
const stateLabels = { active: '有效', replaced: '已替代', withdrawn: '已撤回', inactive: '不再采用' };
type Action = 'create' | 'correct' | 'replace' | 'withdraw' | 'inactivate' | 'select_summary';
type Fields = { content: string; detail: string; person: string; factAt: string; reason: string };
type Payload = Record<string, unknown> & { operationId: string };
type Draft = { version: 1; workspaceId: string; caseId: string; kind: CaseRecord['kind']; action: Action; recordId: string | null;
  recordVersion: number; selectedVersion: number; round: number; revision: number; sourceKey: string; pendingKey: string;
  materials?:MaterialSelection[];readError?:true;
  fields: Fields; originalFactAt: string | null; initialFactInput: string; pending: Payload | null };
type Request = { proposal?:import('./assistant-destinations.ts').Preparation; action: Action; kind: CaseRecord['kind']; record?: CaseRecord; preview?: CaseRecord; selectedVersion?: number; recovery?: Draft };
const actions: Action[] = ['create', 'correct', 'replace', 'withdraw', 'inactivate', 'select_summary'];
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(v);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function parseDraft(value: unknown, workspaceId: string): Draft | null {
  if (!obj(value) || value.version !== 1 || value.workspaceId !== workspaceId || !uuid(value.caseId)
    || !['decision', 'feedback'].includes(String(value.kind)) || !actions.includes(value.action as Action)
    || !(value.recordId === null || uuid(value.recordId)) || ![value.recordVersion, value.selectedVersion, value.round, value.revision].every(n => Number.isSafeInteger(n) && Number(n) >= 0)
    || !obj(value.fields) || !['content', 'detail', 'person', 'factAt', 'reason'].every(key => typeof (value.fields as Record<string, unknown>)[key] === 'string')
    || !(value.originalFactAt === null || typeof value.originalFactAt === 'string') || typeof value.initialFactInput !== 'string'
    || typeof value.sourceKey !== 'string' || !value.sourceKey.startsWith(`aurora.record-draft.${workspaceId}.${value.caseId}.`)
    || typeof value.pendingKey !== 'string' || value.pendingKey !== `aurora.record-pending.${workspaceId}.${value.caseId}.${value.kind}.${value.action}.${value.recordId ?? 'new'}`) return null;
  if(value.materials!==undefined&&!materialSelections(value.materials,workspaceId))return null;
  if(obj(value.pending)&&value.pending.materials!==undefined&&(!materialSelections(value.pending.materials,workspaceId)||canonicalJson(value.pending.materials)!==canonicalJson(value.materials??[])))return null;
  if (value.pending !== null && (!obj(value.pending) || !uuid(value.pending.operationId) || value.pending.workspaceId !== workspaceId
    || value.pending.action !== value.action || value.pending.expectedRevision !== value.revision
    || (value.action !== 'create' && (value.pending.recordId !== value.recordId || value.pending.expectedVersion !== value.recordVersion)))) return null;
  return value as Draft;
}
function pendingRecords(workspaceId: string): { drafts: Draft[]; unavailable: boolean } {
  const drafts: Draft[] = []; let unavailable = false;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i); if (!key?.startsWith(`aurora.record-pending.${workspaceId}.`)) continue;
      try {
        const value = parseDraft(JSON.parse(localStorage.getItem(key) ?? 'null'), workspaceId);
        if (!value || !value.pending || `${value.pendingKey}.${value.pending.operationId}` !== key) { unavailable = true; continue; }
        drafts.push(value);
      } catch { unavailable = true; }
    }
  } catch { unavailable = true; }
  return { drafts, unavailable };
}
const signalPending = () => window.dispatchEvent(new Event('aurora-record-pending'));
const localTime = (value: string) => { const date = new Date(value); return new Date(date.valueOf() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const actionTitle = (request: Pick<Request, 'action' | 'kind'>) => request.action === 'create' ? request.kind === 'decision' ? '记录一次决定' : '记录实际反馈'
  : request.action === 'correct' ? request.kind === 'decision' ? '更正决定记录' : '更正实际反馈'
    : request.action === 'replace' ? '记录替代决定' : request.action === 'withdraw' ? '撤回这项决定' : request.action === 'inactivate' ? '这份反馈不再采用' : '设为当前结果摘要';

export function RecordPendingRecovery({ workspaceId, navigate }: { workspaceId: string; navigate(path: string): void }) {
  const [, changed] = useState(0);
  useEffect(() => { const update = () => changed(n => n + 1); window.addEventListener('aurora-record-pending', update); window.addEventListener('storage', update);
    return () => { window.removeEventListener('aurora-record-pending', update); window.removeEventListener('storage', update); }; }, []);
  const saved = pendingRecords(workspaceId);
  return <>{saved.unavailable && <p className="callout warning" role="alert">{uiText("部分记录待核信息暂不可读。请保留设备存储并恢复读取，未自动重放。")}</p>}
    {!!saved.drafts.length && <section className="callout warning" aria-label={uiText("待核记录保存")}><p>{uiText("有 ")}{saved.drafts.length}{uiText(" 项决定或观察保存结果待核对，原操作身份仍保留。")}</p><ul className="pending-saves">{saved.drafts.map(d => <li key={d.pending!.operationId}><button className="text-link" onClick={() => navigate(`/cases/${d.caseId}?recordRecovery=${d.pending!.operationId}&open=${crypto.randomUUID()}`)}>{uiText("核对记录保存结果 · ")}{d.kind === 'decision' ? uiText('决定') : uiText('观察')}{d.fields.content ? `：${d.fields.content.slice(0, 45)}` : ''}</button></li>)}</ul></section>}</>;
}

// Supply the same observed Case to planning and records before the outer read catches up.
export function useCaseRecordSnapshot(item: CaseRoot | null) {
  const [view, update] = useState<CaseRecordsView | null>(null);
  const setView = (next: CaseRecordsView) => update(old => old && old.item.workspaceId === next.item.workspaceId
    && old.item.id === next.item.id && old.item.revision > next.item.revision ? old : next);
  // A second form can open before the directory or records have reloaded.
  // Carry only the confirmed root forward. Never rebase an already open draft.
  const [committed, setCommitted] = useState<CaseRoot | null>(null);
  const current = [item, view?.item, committed].reduce<CaseRoot | null>((latest, root) =>
    root && root.id === item?.id && root.workspaceId === item.workspaceId && (!latest || root.revision > latest.revision) ? root : latest, null);
  return {view, setView, current, setCommitted};
}

export function useCaseRecordUI({view, setView, setCommitted}: ReturnType<typeof useCaseRecordSnapshot>, current: CaseRoot | null, actorName: string, changed: () => void, recoveryKey: string,prepareTask?: (record:CaseRecord)=>void) {
  const [error, setError] = useState<ManagementClientError | null>(null);
  const [reload, setReload] = useState(0), [request, setRequest] = useState<Request | null>(null);
  const [reader, setReader] = useState<{ id: string; version?: number } | null>(null);
  const [notice, setNotice] = useState('');
  const lastRecovery = useRef('');
  useEffect(()=>{const query=new URLSearchParams(recoveryKey),id=query.get('caseRecord'),number=Number(query.get('version'));if(current&&id&&uuid(id)&&Number.isSafeInteger(number)&&number>0){setRequest(null);setReader({id,version:number});}},[current?.id,recoveryKey]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => {
    if (!current) return;
    const abort = new AbortController(); let active = true;
    void api.records(current.workspaceId, current.id, abort.signal).then(value => { if (!active) return; setView(value); setError(null); if (value.item.revision > current.revision) changed(); })
      .catch(e => { if (active && e.code !== 'ABORTED') setError(e); });
    return () => { active = false; abort.abort(); };
  }, [current?.id, current?.revision, reload]);
  useEffect(() => {
    if (!current || !recoveryKey || recoveryKey === lastRecovery.current) return;
    const operationId = new URLSearchParams(recoveryKey).get('recordRecovery'); if (!operationId) return;
    const draft = pendingRecords(current.workspaceId).drafts.find(d => d.caseId === current.id && d.pending!.operationId === operationId);
    if (draft) { lastRecovery.current = recoveryKey; setReader(null); setRequest({ action: draft.action, kind: draft.kind, recovery: draft }); }
  }, [current?.id, recoveryKey]);
  const retry = () => setReload(n => n + 1);
  const open = (next: Request) => { setReader(null); setRequest(next); setNotice(''); };
  const read = (id: string, version?: number) => { setRequest(null); setReader(version === undefined ? { id } : { id, version }); };
  function close() { setRequest(null); setReader(null); requestAnimationFrame(() => { if (document.activeElement === document.body) document.getElementById('main-content')?.focus({ preventScroll: true }); }); }
  const dialogs = current && <>{request && <RecordForm key={`${request.action}.${request.record?.id ?? request.recovery?.pending?.operationId ?? request.kind}`} item={current} actorName={actorName} request={request} onClose={close} onContextChanged={fresh => { setView(fresh); changed(); }} onSaved={root => { setCommitted(old => old && old.id===root.id && old.workspaceId===root.workspaceId && old.revision>root.revision ? old : root); close(); retry(); changed(); setNotice('记录已实际保存。'); }}/>} {reader && <RecordReader key={`${reader.id}.${reader.version ?? 'history'}`} workspaceId={current.workspaceId} caseId={current.id} recordId={reader.id} version={reader.version} onClose={close} onRead={read} onSelect={selected => {
    const latest = view?.records.find(r => r.id === selected.id);
    if (latest) open({ action: 'select_summary', kind: 'feedback', record: latest, preview: selected, selectedVersion: selected.version });
  }}/>}</>;
  return { view, item: current, error, retry, open, read, dialogs, notice,prepareTask };
}
type Controller = ReturnType<typeof useCaseRecordUI>;

export function RecordReadState({ control }: { control: Controller }) {
  const stale = control.view && control.item && control.item.revision > control.view.item.revision;
  return <>{control.notice && <p role="status" className="notice-toast record-notice">{uiLabel(control.notice)}</p>}{control.error && <div role="alert" className="callout warning"><p>{uiLabel(errorText[control.error.code]) ?? uiText('记录暂不可读，已有内容保留。')}</p><button className="btn secondary small" onClick={control.retry}>{uiText("重试记录读取")}</button></div>}{stale && !control.error && <div className="callout warning"><p>{uiText("记录视图待更新，已有内容保留；操作资格沿当前 Case 状态。")}</p><button className="btn secondary small" onClick={control.retry}>{uiText("核对记录更新")}</button></div>}{!control.view && !control.error && <p className="muted small">{uiText("正在读取决定、观察与摘要…")}</p>}</>;
}
export function RecordSummary({ control }: { control: Controller }) {
  const summary = control.view?.summary;
  return <Panel title={uiText("当前业务结果")} className="record-summary" action={<button className="btn quiet small" disabled={!control.view} onClick={() => control.open({ action: 'create', kind: 'feedback' })}>{control.item?.status === 'closed' ? uiText('补录反馈') : uiText('记录反馈')}</button>}>
    <div className="card-body">{!control.view ? <p className="small muted">{uiText("结果摘要暂不可得。")}</p> : summary ? <><span className="badge subtle">{uiText("采用反馈 v")}{summary.record.version}</span><p className="body-copy">{summary.record.content}</p>
      {(summary.currentState === 'inactive' || summary.latestVersion !== summary.record.version) && <p className="callout warning record-warning">{summary.currentState === 'inactive' && uiText('来源反馈已不再采用。当前摘要仍保留原固定版本，请核对。')}{summary.latestVersion !== summary.record.version && `${uiText(" 来源已有 v")}${summary.latestVersion}${uiText("；摘要仍固定 v")}${summary.record.version}${uiText("，未自动升级。")}`}</p>}
      <dl><div><dt>{uiText("依据")}</dt><dd>{summary.record.detail}</dd></div><div><dt>{uiText("更新时间")}</dt><dd><time title={summary.selection.selectedAt}>{recordTime(summary.selection.selectedAt)}</time></dd></div></dl><button className="text-link small" onClick={() => control.read(summary.record.id, summary.record.version)}>{uiText("查看采用的准确反馈")}<Icon name="chevron" size={12}/></button>
    </> : <><span className="badge subtle">{uiText("尚未设置摘要")}</span><p className="body-copy">{uiText("尚未采用一条反馈作为当前摘要；可以先持续记录实际观察。")}</p></>}
    <p className="small muted">{uiText("结果摘要与任务完成数分别记录，不自动判定经营效果。")}</p>
    {!!control.view?.summaryChanges.length && <details className="summary-history"><summary>{uiText("摘要更替记录 · ")}{control.view.summaryChanges.length}</summary>{control.view.summaryChanges.map(s => <div key={s.id}><button className="text-link small" onClick={() => control.read(s.ref.recordId, s.ref.version)}>{uiText("反馈 v")}{s.ref.version}<Icon name="chevron" size={11}/></button><small>{s.actor.name} · {recordTime(s.selectedAt)}</small>{s.reason && <p>{s.reason}</p>}</div>)}</details>}</div>
  </Panel>;
}
function RecordCard({ record: r, control, compact = false }: { record: CaseRecord; control: Controller; compact?: boolean }) {
  const closed = control.item?.status === 'closed', decision = r.kind === 'decision';
  const adopted = control.view?.summary?.record.id === r.id && control.view.summary.record.version === r.version;
  const labels = { active: decision ? '有效决定' : '实际观察', replaced: '已替代', withdrawn: '已撤回', inactive: '不再采用' };
  return <article className={`case-record ${r.state !== 'active' ? 'record-inactive' : ''}`} data-kind={r.kind} data-record-id={r.id}>
    <div className="record-head"><span className={`badge ${r.state === 'active' ? 'subtle' : 'record-gray'}`}>{uiLabel(labels[r.state])}</span><span>v{r.version}</span>{adopted && <small>{uiText("当前摘要来源")}</small>}{r.supersedes && <small>{uiText("替代关系已保留")}</small>}</div>
    <button className={`record-copy ${decision ? 'decision-copy' : ''}`} onClick={() => control.read(r.id, r.version)}>{r.content}</button>
    {decision ? <>{r.detail && <p className="record-rationale">{r.detail}</p>}<p className="record-meta">{uiText("决定人 ")}{r.person} <time title={r.factAt}>{recordTime(r.factAt)}</time></p></> : <dl className="record-facts"><div><dt>{uiText("观察时间")}</dt><dd><time title={r.factAt}>{recordTime(r.factAt)}</time></dd></div><div><dt>{uiText("来源说明")}</dt><dd>{r.detail}</dd></div><div><dt>{uiText("记录人／时间")}</dt><dd>{r.actor.name} · <time title={r.recordedAt}>{recordTime(r.recordedAt)}</time></dd></div></dl>}
    {!compact && <div className="record-actions"><button className="btn quiet small" onClick={() => control.open({ action: 'correct', kind: r.kind, record: r })}>{uiText("更正")}</button>
      {decision && r.state === 'active' && <><button className="btn quiet small" disabled={closed} title={closed ? uiText('新的经营决定需先重开 Case') : undefined} onClick={() => control.open({ action: 'replace', kind: r.kind, record: r })}>{uiText("以新决定替代")}</button><button className="btn quiet small" onClick={() => control.open({ action: 'withdraw', kind: r.kind, record: r })}>{uiText("撤回")}</button></>}
      {!decision && r.state === 'active' && <button className="btn quiet small" onClick={() => control.open({ action: 'inactivate', kind: r.kind, record: r })}>{uiText("不再采用")}</button>}
      <button className="btn quiet small" onClick={() => control.read(r.id)}>{uiText("版本记录")}</button>
      {decision && r.state === 'active' && <button className="btn secondary small record-last-action" disabled={!control.prepareTask||control.item?.status==='closed'} onClick={()=>control.prepareTask?.(r)}>{uiText("准备任务草稿")}</button>}
      {!decision && r.state === 'active' && !adopted && <button className="btn secondary small record-last-action" onClick={() => control.open({ action: 'select_summary', kind: r.kind, record: r, selectedVersion: r.version })}>{uiText("设为当前摘要")}</button>}
    </div>}
  </article>;
}
export function ActiveDecisions({ control, all }: { control: Controller; all(): void }) {
  const records = control.view?.records.filter(r => r.kind === 'decision' && r.state === 'active') ?? [];
  return records.length ? <Panel title={<>{uiText("当前有效决定 ")}<small>{records.length}</small></>} action={<button className="btn quiet small" onClick={all}>{uiText("查看全部")}<Icon name="arrow" size={13}/></button>}>{records.slice(0, 3).map(r => <RecordCard key={r.id} record={r} control={control} compact/>)}</Panel> : null;
}
export function CaseRecordSections({ control }: { control: Controller }) {
  const records = control.view?.records, closed = control.item?.status === 'closed';
  return <div className="detail-grid records-layout"><div className="stack main-column">{(['decision', 'feedback'] as const).map(kind => {
    const selected = records?.filter(r => r.kind === kind), decision = kind === 'decision';
    return <Panel key={kind} title={<>{decision ? uiText('决策与取舍') : uiText('实际观察与反馈')}<small className="record-section-hint">{decision ? `${selected?.filter(r => r.state === 'active').length ?? '—'}${uiText(" 项有效决定 · 不同议题可以同时有效")}` : uiText('默认追加观察，采用为当前摘要需明确选择。')}</small></>} action={<button className="btn secondary small" disabled={!records || (decision && closed)} onClick={() => control.open({ action: 'create', kind })}><Icon name="plus" size={14}/>{decision ? uiText('记录决定') : closed ? uiText('补录反馈') : uiText('记录反馈')}</button>}>
      {selected?.length ? selected.map(r => <RecordCard key={r.id} record={r} control={control}/>) : <Empty title={!records ? uiText('记录暂不可得') : decision ? uiText('尚未记录决定') : uiText('尚未记录实际观察')}>{!records ? uiText('可以重试读取，不能把读取失败当成没有记录。') : decision ? uiText('可以先开展任务，信息足够时再记录选择、理由和准确依据。') : uiText('记录实际发生的事实、观察时间和来源。')}</Empty>}
    </Panel>;
  })}</div><aside className="stack side-column"><RecordSummary control={control}/><Panel title={uiText("记录、采纳和执行分开")}><div className="card-body small muted">{uiText("更正、替代或撤回保留原文和关系。准备任务草稿不会自动创建任务、外发或改变业务结果。")}</div></Panel></aside></div>;
}

function RecordForm({ item, actorName, request: req, onClose, onSaved, onContextChanged }: { item: CaseRoot; actorName: string; request: Request; onClose(): void; onSaved(root: CaseRoot): void; onContextChanged(fresh: CaseRecordsView): void }) {
  const [initial] = useState<Draft>(() => {
    if (req.recovery) return req.recovery;
    const prefix = `${item.workspaceId}.${item.id}.${req.kind}.${req.action}.${req.record?.id ?? 'new'}`;
    const sourceKey = `aurora.record-draft.${prefix}.v${req.record?.version ?? 0}.selected${req.selectedVersion ?? 0}.round${item.round}${req.proposal?'.pi.'+req.proposal.id:''}`, pendingKey = `aurora.record-pending.${prefix}`;
    const target = req.action === 'correct' || req.action === 'select_summary' ? req.preview ?? req.record : null;
    const fields: Fields = { content: req.proposal?.text ?? target?.content ?? '', detail: target?.detail ?? '', person: target?.person ?? actorName,
      factAt: target ? localTime(target.factAt) : req.kind === 'decision' ? localTime(new Date().toISOString()) : '', reason: '' };
    const fallback: Draft = { version: 1, workspaceId: item.workspaceId, caseId: item.id, kind: req.kind, action: req.action,
      recordId: req.record?.id ?? null, recordVersion: req.record?.version ?? 0, selectedVersion: req.selectedVersion ?? 0,
      round: item.round, revision: item.revision, sourceKey, pendingKey, fields,...(target?.materials?.length?{materials:target.materials.map(m=>({reference:m.reference,range:m.range}))}:{}), originalFactAt: target?.factAt ?? null, initialFactInput: fields.factAt, pending: null };
    try {
      const outstanding = pendingRecords(item.workspaceId).drafts.find(d => d.pendingKey === pendingKey);
      if (outstanding) return outstanding;
      for (const key of [sourceKey]) {
        const raw=localStorage.getItem(key);const draft = parseDraft(JSON.parse(raw ?? 'null'), item.workspaceId);if(raw!==null&&!draft)return {...fallback,readError:true};
        if (draft && draft.caseId === item.id && draft.kind === req.kind && draft.action === req.action && draft.recordId === fallback.recordId
          && (draft.pending || (draft.round === item.round && draft.recordVersion === fallback.recordVersion && draft.selectedVersion === fallback.selectedVersion))) return draft;
      }
    } catch { return {...fallback,readError:true}; }
    return fallback;
  });
  const [fields, setFields] = useState(initial.fields), [revision, setRevision] = useState(initial.revision), [recordVersion, setRecordVersion] = useState(initial.recordVersion);
  const [materials,setMaterials]=useState<MaterialSelection[]>(initial.materials??[]);
  const [sourceKey, setSourceKey] = useState(initial.sourceKey);
  const [comparison, setComparison] = useState<{ item: CaseRoot; record: CaseRecord | null } | null>(null);
  const [pending, setPending] = useState(initial.pending), [unknown, setUnknown] = useState(!!initial.pending), [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ManagementClientError | null>(initial.pending ? new ManagementClientError('OUTCOME_UNKNOWN') : null), [draftFailed, setDraftFailed] = useState(false);
  const priorRound = initial.round !== item.round, contentAction = ['create', 'correct', 'replace'].includes(initial.action), decision = initial.kind === 'decision';
  const businessBlocked = item.status === 'closed' && (initial.action === 'replace' || (initial.action === 'create' && decision));
  const comparisonBlocked = comparison && (comparison.item.round !== initial.round
    || (comparison.item.status === 'closed' && (initial.action === 'replace' || (initial.action === 'create' && decision)))
    || (['replace', 'withdraw', 'inactivate', 'select_summary'].includes(initial.action) && comparison.record?.state !== 'active'));
  const snapshot = (operation: Payload | null): Draft => ({ ...initial, sourceKey, fields,materials, revision, recordVersion, pending: operation });
  function persist(operation = pending) {
    if(initial.readError){setDraftFailed(true);return false;}
    const saved = savePreference(sourceKey, snapshot(operation));
    // Each original operation survives other windows and later revisions/rounds.
    const stable = operation ? savePreference(`${initial.pendingKey}.${operation.operationId}`, snapshot(operation)) : true;
    setDraftFailed(!saved || !stable); if (operation) signalPending(); return saved && stable;
  }
  function clearPending(operation: Payload) {
    const key = `${initial.pendingKey}.${operation.operationId}`;
    try { const current = parseDraft(JSON.parse(localStorage.getItem(key) ?? 'null'), item.workspaceId);
      if (current?.pending?.operationId === operation.operationId) localStorage.removeItem(key);
    } catch { /* Keep the original identity when storage is unreadable. */ }
    signalPending();
  }
  useEffect(() => { persist(); }, [fields,materials, revision, recordVersion, sourceKey]);
  const change = (field: keyof Fields, value: string) => setFields(old => ({ ...old, [field]: value }));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || (!unknown && (priorRound || businessBlocked))) return;
    let operation = pending;
    if (!unknown) {
      operation = { workspaceId: item.workspaceId, operationId: crypto.randomUUID(), expectedRevision: revision, action: initial.action };
      if (initial.action === 'create') operation.kind = initial.kind;
      else { operation.recordId = initial.recordId; operation.expectedVersion = recordVersion; }
      if (contentAction) {
        const date = new Date(fields.factAt);
        if (!fields.factAt || !Number.isFinite(date.valueOf()) || localTime(date.toISOString()) !== fields.factAt) { setFailure(new ManagementClientError('INVALID_INPUT')); return; }
        const factAt = fields.factAt === initial.initialFactInput && initial.originalFactAt ? initial.originalFactAt : date.toISOString();
        Object.assign(operation, { content: fields.content, detail: fields.detail, factAt,materials });
        if (decision) operation.person = fields.person;
      }
      if (initial.action !== 'create') {
        if (initial.action === 'select_summary') { operation.selectedVersion = initial.selectedVersion; if (fields.reason.trim()) operation.reason = fields.reason; }
        else operation.reason = fields.reason;
      } else if (!decision) operation.selectSummary = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('name') === 'selectSummary';
      if (!persist(operation)) return;
      setPending(operation);
    }
    if (!operation) return;
    setBusy(true); setFailure(null);
    try {
      const receipt = unknown ? await api.resolveRecord(item.workspaceId, item.id, operation)
        : await api.writeRecord(item.workspaceId, item.id, operation);
      clearPending(operation); try { localStorage.removeItem(sourceKey); } catch { /* Saved business receipt is authoritative. */ }
      onSaved(receipt.item);
    } catch (e) {
      const error = e instanceof ManagementClientError ? e : new ManagementClientError('OUTCOME_UNKNOWN');
      const unresolved = error.code === 'OUTCOME_UNKNOWN' || (unknown && !error.knownUnapplied);
      setFailure(error); setUnknown(unresolved);
      if (unresolved) { setPending(operation); persist(operation); }
      else { clearPending(operation); setPending(null); savePreference(sourceKey, snapshot(null)); }
    } finally { setBusy(false); }
  }
  async function rebase() {
    setBusy(true);
    try {
      const fresh = await api.records(item.workspaceId, item.id);
      let current: CaseRecord | null = null;
      if (initial.recordId) {
        current = fresh.records.find(r => r.id === initial.recordId) ?? null; if (!current) throw new ManagementClientError('NOT_FOUND');
      }
      setComparison({ item: fresh.item, record: current }); onContextChanged(fresh);
    } catch (e) { setFailure(e as ManagementClientError); } finally { setBusy(false); }
  }
  const submitLabel = unknown ? '核对原操作' : initial.action === 'create' ? decision ? '保存决定' : '保存观察'
    : initial.action === 'correct' ? '保存更正版本' : initial.action === 'replace' ? '保存替代决定' : initial.action === 'withdraw' ? '确认撤回决定' : initial.action === 'inactivate' ? '确认不再采用' : '确认采用为当前摘要';
  return <Dialog extra={contentAction&&<Writing disabled={busy||unknown||priorRound} fields={[[decision?'决定':'反馈',fields.content,s=>change('content',s)]]}/>} title={uiLabel(actionTitle(initial))} wide={contentAction || initial.action === 'select_summary'} busy={busy} onClose={onClose}
    description={initial.action === 'replace' ? uiText('原决定与新决定建立替代关系；其他议题的有效决定继续保留。')
      : initial.action === 'withdraw' ? uiText('保留决定原文和版本，记录为何不再采用。不会取消在途任务。')
        : initial.action === 'inactivate' ? uiText('保留反馈原文和当前摘要引用；既有事实不会被删除。')
          : initial.action === 'correct' ? decision ? uiText('更正保留旧版本，不改变它已被替代或撤回的状态。') : uiText('更正保留旧版本，既有摘要不会自动换版。')
            : initial.action === 'create' ? decision ? uiText('记录本次选择，理由和版本依据可以按需补充。') : uiText('记录实际观察；默认追加，是否设为当前摘要由你明确选择。')
              : uiText('固定引用所选准确反馈，保留摘要更替历史。')}>
    <form onSubmit={event => { void submit(event); }}><div className="dialog-body">
      {priorRound && <p className="callout warning">{uiText("这份草稿或原请求属于第 ")}{initial.round}{uiText(" 轮。")}{unknown ? uiText('只核对原操作，不作为新一轮提交。') : uiText('保留原输入供复制；请关闭后从当前轮重新打开。')}</p>}
      {businessBlocked && !unknown && <p className="callout warning">{uiText("Case 已结束，新的经营决定需先重新推进；这份稿件继续保留。")}</p>}
      {failure && <div className="callout warning" role="alert"><p>{uiLabel(errorText[unknown ? 'OUTCOME_UNKNOWN' : failure.code]) ?? uiText('暂时未能保存，原输入已保留。')}</p>{!unknown && !priorRound && ['REVISION_CONFLICT', 'PARENT_CLOSED', 'INVALID_STATE'].includes(failure.code) && <button type="button" className="btn secondary small" disabled={busy} onClick={() => { void rebase(); }}>{uiText("读取当前基准与差异")}</button>}</div>}
      {comparison && <div className="record-conflict"><h3>{uiText("当前已保存的基准")}</h3><p className="small muted">{uiText("第 ")}{comparison.item.round}{uiText(" 轮 · ")}{comparison.item.status === 'closed' ? uiText('已结束') : uiText('未结束')}{uiText("。下面的当前内容与你的稿件分别保留。")}</p>{comparison.record && <><p className="body-copy">{comparison.record.content}</p><dl><div><dt>{uiText("版本／状态")}</dt><dd>v{comparison.record.version} · {uiLabel(stateLabels[comparison.record.state])}</dd></div><div><dt>{decision ? uiText('理由与依据') : uiText('来源说明')}</dt><dd>{comparison.record.detail || uiText('未提供')}</dd></div><div><dt>{uiText("事实时间")}</dt><dd>{recordTime(comparison.record.factAt)}</dd></div>{decision && <div><dt>{uiText("决定人")}</dt><dd>{comparison.record.person}</dd></div>}</dl></>}
        {comparisonBlocked ? <p className="callout warning">{uiText("当前状态或推进轮次已不允许继续这项动作。原稿保留，请关闭后处理当前记录。")}</p> : <button type="button" className="btn secondary small" disabled={busy} onClick={() => { const nextVersion = comparison.record?.version ?? 0; setRevision(comparison.item.revision); setRecordVersion(nextVersion); setSourceKey(sourceKey.replace(/\.v\d+\./u, `.v${nextVersion}.`)); setComparison(null); setFailure(null); }}>{uiText("已核对，继续使用我的稿件")}</button>}
      </div>}
      {draftFailed && <p className="callout warning" role="alert">{unknown ? uiText('设备存储暂不可写，原请求结果仍待核。请保留当前页面和原操作身份，恢复存储后继续核对。') : uiText('设备存储未能保留草稿或原操作；尚未发出新的保存。请先复制输入并恢复存储。')}</p>}
      <fieldset disabled={busy || unknown}>
        {contentAction && <><label className="field"><span>{decision ? uiText('本次决定') : uiText('实际观察')}</span>{decision ? <input name="content" required maxLength={20000} value={fields.content} onChange={e => change('content', e.target.value)}/> : <textarea name="content" required maxLength={20000} rows={4} value={fields.content} onChange={e => change('content', e.target.value)}/>}</label>
          {decision && <label className="field"><span>{uiText("理由与依据 ")}<small>{uiText("可选")}</small></span><textarea name="detail" rows={3} maxLength={20000} value={fields.detail} onChange={e => change('detail', e.target.value)}/></label>}
          <div className={decision ? 'record-form-grid' : ''}>{decision && <label className="field"><span>{uiText("决定人")}</span><input name="person" required maxLength={200} value={fields.person} onChange={e => change('person', e.target.value)}/></label>}
            <label className="field"><span>{decision ? uiText('决定时间') : uiText('观察时间')}</span><input type="datetime-local" name="factAt" required value={fields.factAt} onChange={e => change('factAt', e.target.value)}/><small className="muted">{uiText("按当前设备时区 ")}{Intl.DateTimeFormat().resolvedOptions().timeZone}{uiText(" 记录。")}{!decision && uiText('填写实际观察时间，不用录入时间替代。')}</small></label></div>
          {!decision && <label className="field"><span>{uiText("来源说明")}</span><textarea name="detail" required rows={3} maxLength={5000} value={fields.detail} onChange={e => change('detail', e.target.value)}/></label>}
          <p className="form-hint">{uiText("本次记录人：")}{actorName}{uiText("。内容中的人员、事实时间与实际保存信息分别记录。")}</p>
        </>}
        {initial.action === 'select_summary' && <div className="callout"><strong>{uiText("固定反馈 v")}{initial.selectedVersion}</strong><p className="body-copy">{fields.content}</p><p>{uiText("后续更正不会自动替换此引用。")}</p></div>}
        {initial.action !== 'create' && <label className="field"><span>{initial.action === 'select_summary' ? uiText('摘要更替说明（可选）') : initial.action === 'correct' ? uiText('更正原因') : initial.action === 'replace' ? uiText('替代原因') : uiText('原因')}</span><textarea name="reason" required={initial.action !== 'select_summary'} maxLength={5000} rows={3} value={fields.reason} onChange={e => change('reason', e.target.value)}/></label>}
        {contentAction && <fieldset className="record-ref-empty"><legend>{uiText("引用依据 · 可选，仅引用准确版本")}</legend><MaterialPicker workspaceId={item.workspaceId} selected={materials} known={req.record?.materials??[]} disabled={busy||unknown||draftFailed} onChange={setMaterials}/></fieldset>}
      </fieldset>
    </div><footer className="dialog-footer record-form-footer">{initial.action === 'create' && !decision && !unknown && !priorRound && <button className="btn secondary" type="submit" name="selectSummary" value="yes" disabled={busy}>{uiText("保存并设为当前摘要")}</button>}<button className="btn secondary" type="button" disabled={busy} onClick={onClose}>{unknown ? uiText('稍后核对') : uiText('取消')}</button><button className="btn primary" type="submit" disabled={busy || (!unknown && (priorRound || businessBlocked))}>{busy ? uiText('正在保存…') : submitLabel}</button></footer></form>
  </Dialog>;
}

export function RecordReader({ workspaceId, caseId, recordId, version, onClose, onRead, onSelect, drawer = false }: { workspaceId: string; caseId: string; recordId: string; version?: number | undefined; onClose(): void; onRead(id: string, version?: number): void; onSelect?(record: CaseRecord): void; drawer?: boolean }) {
  const [history, setHistory] = useState<CaseRecordHistory | null>(null), [error, setError] = useState<ManagementClientError | null>(null);
  const [selected, setSelected] = useState<number | null>(version ?? null), [reload, setReload] = useState(0);
  useEffect(() => { const abort = new AbortController(); let active = true;
    void api.recordHistory(workspaceId, caseId, recordId, abort.signal).then(value => { if (active) { setHistory(value); setError(null); } })
    .catch(e => { if (active && e.code !== 'ABORTED') setError(e); }); return () => { active = false; abort.abort(); }; }, [workspaceId, caseId, recordId, reload]);
  const current = history?.versions.find(r => r.version === (selected ?? history.versions[0]?.version));
  return <Dialog drawer={drawer} title={selected ? `${uiText("准确记录 v")}${selected}` : uiText('记录的版本历史')} wide onClose={onClose} description={uiText("所有版本保留，查看不会重新采用或更改引用。")}><div className="dialog-body record-reader">
    {error && <div className="callout warning" role="alert"><p>{uiLabel(errorText[error.code]) ?? uiText('准确记录暂不可读；没有换用其他版本。')}</p><button className="btn secondary small" onClick={() => setReload(n => n + 1)}>{uiText("重试准确读取")}</button></div>}
    {!history && !error && <p className="muted">{uiText("正在读取准确历史…")}</p>}
    {history && <><nav className="record-version-list" aria-label={uiText("记录版本")}>{history.versions.map(r => <button className={`btn small ${current?.version === r.version ? 'primary' : 'secondary'}`} key={r.version} onClick={() => setSelected(r.version)}>v{r.version}</button>)}</nav>{current ? <><span className="badge subtle">{current.kind === 'decision' ? uiText('决定') : uiText('反馈')} v{current.version}{uiText(" · 第 ")}{current.round}{uiText(" 轮 · 当时")}{uiLabel(stateLabels[current.state])}</span><h3 className="record-reader-title">{current.kind === 'decision' ? uiText('决定内容') : uiText('实际观察')}</h3><p className="body-copy">{current.content}</p><dl><div><dt>{current.kind === 'decision' ? uiText('理由与依据') : uiText('来源说明')}</dt><dd>{current.detail || uiText('未提供')}</dd></div><div><dt>{uiText("事实时间")}</dt><dd><time title={current.factAt}>{recordTime(current.factAt)}</time></dd></div><div><dt>{uiText("记录人／时间")}</dt><dd>{current.actor.name} · {recordTime(current.recordedAt)}</dd></div>{current.kind === 'decision' && <div><dt>{uiText("决定人")}</dt><dd>{current.person}</dd></div>}{current.changeReason && <div><dt>{uiText("变更原因")}</dt><dd>{current.changeReason}</dd></div>}</dl><PrepareKnowledge selection={{reference:{kind:'case_record',workspaceId,caseId,recordId:current.id,version:current.version},range:{kind:'full'}}}/>{!!current.materials?.length&&<section aria-label={uiText("本版准确材料")}><h3>{uiText("本版引用依据")}</h3><MaterialReferences materials={current.materials}/></section>}{current.supersedes && <p><button className="text-link small" onClick={() => onRead(current.supersedes!.recordId, current.supersedes!.version)}>{uiText("查看被替代的准确决定 v")}{current.supersedes.version}<Icon name="chevron" size={12}/></button></p>}{current.replacedById && <p><button className="text-link small" onClick={() => onRead(current.replacedById!, 1)}>{uiText("查看替代决定 v1")}<Icon name="chevron" size={12}/></button></p>}{onSelect && current.kind === 'feedback' && current.state === 'active' && history.versions[0]?.state === 'active' && <button className="btn secondary small" onClick={() => onSelect(current)}>{uiText("设此准确反馈为当前摘要")}</button>}</> : <p className="callout warning">{uiText("所选准确版本缺失。原定位保留，没有自动切换到其他版本。")}</p>}</>}
  </div>{!drawer && <footer className="dialog-footer"><button className="btn secondary" onClick={onClose}>{uiText("关闭")}</button></footer>}</Dialog>;
}
