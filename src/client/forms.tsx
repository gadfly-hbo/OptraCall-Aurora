import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { CaseRoot, ProjectRoot } from '../shared/root-contracts.ts';
import type { ManagementDetail, ManagementDirectory } from '../shared/management-contracts.ts';
import { createManagementClient, ManagementClientError } from './management-api.ts';
import { Dialog, errorText, savePreference } from './ui.tsx';

export type FormRequest = { kind: 'case' | 'project'; mode: 'create' | 'edit' | 'correct' | 'close' | 'reopen'; item?: CaseRoot | ProjectRoot; parent?: CaseRoot; detail?: ManagementDetail };
type Fields = { name: string; background: string; expectedOutcome: string; scope: string; expectedDelivery: string; owner: string; dueDate: string; priority: string; reason: string; outcome: string };
type Pending = { path: string; payload: Record<string, unknown> & { operationId: string } };
export type PendingSave = { kind: 'case' | 'project'; mode: FormRequest['mode']; subjectId: string; operationId: string; draftName: string | null };
/** Discover receipts, including modes no longer offered by the current business state. No writes or retries. */
export function readPendingSaves(workspaceId: string): { pending: PendingSave[]; unavailable: boolean } {
  const found = new Map<string, PendingSave>(); let unavailable = false;
  const pattern = new RegExp(`^aurora\\.draft\\.${workspaceId}\\.(case|project)\\.(create|edit|correct|close|reopen)\\.([0-9a-f-]{36}|new)(?:\\.pending)?$`, 'u');
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index), match = key && pattern.exec(key); if (!match) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key!) ?? 'null') as { pending?: Pending } | null;
        const pending = value?.pending; if (!pending) continue;
        const kind = match[1] as PendingSave['kind'], mode = match[2] as PendingSave['mode'], subjectId = match[3]!;
        const collection = kind === 'case' ? 'cases' : 'projects';
        const expectedPath = `/api/${collection}${mode === 'create' ? '' : `/${subjectId}/${mode === 'correct' || mode === 'edit' ? 'update' : mode}`}`;
        if (pending.path !== expectedPath || !pending.payload || pending.payload.workspaceId !== workspaceId
          || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(pending.payload.operationId)
          || (mode === 'create' && kind === 'project' && pending.payload.caseId !== subjectId)) { unavailable = true; continue; }
        found.set(pending.payload.operationId, { kind, mode, subjectId, operationId: pending.payload.operationId, draftName: typeof pending.payload.name === 'string' ? pending.payload.name : null });
      } catch { unavailable = true; }
    }
  } catch { unavailable = true; }
  return { pending: [...found.values()], unavailable };
}
const api = createManagementClient();
const empty: Fields = { name: '', background: '', expectedOutcome: '', scope: '', expectedDelivery: '', owner: '', dueDate: '', priority: 'normal', reason: '', outcome: 'completed' };
function defaults(request: FormRequest, directory: ManagementDirectory): Fields {
  const item = request.item;
  return { ...empty, name: item?.name ?? '', owner: (item ? item.owner : request.parent?.owner ?? directory.actor)?.name ?? '',
    ...(item?.kind === 'case' ? { background: item.background, expectedOutcome: item.expectedOutcome, priority: item.priority } : {}),
    ...(item?.kind === 'project' ? { scope: item.scope, expectedDelivery: item.expectedDelivery, dueDate: item.dueDate ?? '' } : {}),
  };
}
function fieldRecord(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && Object.keys(empty).every(key => typeof (value as Record<string, unknown>)[key] === 'string');
}

export function ManagementForm({ request, directory, onClose, onSaved }: {
  request: FormRequest; directory: ManagementDirectory; onClose(): void; onSaved(item: CaseRoot | ProjectRoot, notice?: string): void;
}) {
  const { mode, kind, item } = request;
  const baseKey = `aurora.draft.${directory.workspace.id}.${kind}.${mode}.${item?.id ?? request.parent?.id ?? 'new'}`;
  const context = `${item?.round ?? request.parent?.round ?? 0}:${kind === 'project' ? (request.parent ?? request.detail?.parent)?.round ?? 0 : 0}`;
  const draftKey = `${baseKey}.round.${context}`;
  // A stable pending slot survives round changes; ordinary drafts stay in their exact round.
  const pendingKey = `${baseKey}.pending`;
  const [initial] = useState(() => {
    const fallback = { initial: defaults(request, directory), values: defaults(request, directory), revision: item?.revision ?? 0, pending: null as Pending | null, context,sourceKey:draftKey,rawSource:null as string|null};
    try {
      for (const storageKey of [pendingKey, draftKey, baseKey]) {
        const rawSource=localStorage.getItem(storageKey);const draft:unknown=JSON.parse(rawSource??'null');
        if (!draft || typeof draft !== 'object') continue;
        const value = draft as Record<string, unknown>;
        if (!fieldRecord(value.values) || !fieldRecord(value.initial) || !Number.isSafeInteger(value.revision)) continue;
        const pending = value.pending as Pending | null;
        if (pending && (!/^\/api\/(cases|projects)(?:\/[0-9a-f-]{36}\/(update|close|reopen))?$/u.test(pending.path)
          || !pending.payload || pending.payload.workspaceId !== directory.workspace.id || typeof pending.payload.operationId !== 'string')) continue;
        if (!pending && (storageKey !== draftKey || value.context !== context)) continue;
        return {rawSource,initial: value.initial, values: { ...value.values, outcome: pending ? value.values.outcome : 'completed' }, revision: Number(value.revision), pending,
          context: typeof value.context === 'string' ? value.context : 'unbound', sourceKey: typeof value.draftKey === 'string' && value.draftKey.startsWith(baseKey) ? value.draftKey : storageKey };
      }
      return fallback;
    } catch { return fallback; }
  });
  const priorRound = initial.context !== context;
  const [values, setValues] = useState<Fields>(initial.values);
  const [revision, setRevision] = useState(initial.revision);
  const [pending, setPending] = useState<Pending | null>(initial.pending);
  const [unknown, setUnknown] = useState(!!initial.pending);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ManagementClientError | null>(initial.pending ? new ManagementClientError('OUTCOME_UNKNOWN') : null);
  const [draftFailed, setDraftFailed] = useState(false);
  const title = mode === 'create' ? `新建${kind === 'case' ? ' Case' : '项目'}` : mode === 'edit' ? kind === 'case' ? '编辑事项' : '编辑项目'
    : mode === 'correct' ? '更正名称' : mode === 'close' ? `结束${kind === 'case' ? ' Case' : '项目'}` : kind === 'case' ? '重新推进 Case' : '恢复项目';
  function persist(nextPending = pending) {
    const value = { initial: initial.initial, values, revision, pending: nextPending, context: initial.context, draftKey: initial.sourceKey };
    const ordinary = savePreference(initial.sourceKey, value);
    const saved = nextPending ? savePreference(pendingKey, value) && ordinary : ordinary;
    setDraftFailed(!saved); return saved;
  }
  function clearPending(operation: Pending) {
    try {
      const saved = JSON.parse(localStorage.getItem(pendingKey) ?? 'null') as { pending?: Pending } | null;
      if (saved?.pending?.payload.operationId === operation.payload.operationId) localStorage.removeItem(pendingKey);
    } catch { /* A retained exact operation remains safe to check again. */ }
  }
  useEffect(()=>{if(kind==='case')persist();},[values,revision]);
  function change(field: keyof Fields, value: string) { setValues(previous => ({ ...previous, [field]: value })); }
  const editable = kind === 'case' ? ['name', 'background', 'expectedOutcome', 'owner', 'priority'] as const : ['name', 'scope', 'expectedDelivery', 'owner', 'dueDate'] as const;
  const changed = editable.filter(field => values[field] !== initial.initial[field]);
  const normalizedName = values.name.normalize('NFKC').trim().toLowerCase();
  const duplicateName = !!normalizedName && (kind === 'case' ? directory.cases : directory.projects).some(root =>
    root.id !== item?.id && root.name.normalize('NFKC').trim().toLowerCase() === normalizedName);
  function payload(): Pending {
    const base = { workspaceId: directory.workspace.id, operationId: crypto.randomUUID() };
    const collection = kind === 'case' ? 'cases' : 'projects';
    if (mode === 'close' || mode === 'reopen') return { path: `/api/${collection}/${item!.id}/${mode}`, payload: { ...base, expectedRevision: revision, reason: values.reason, ...(mode === 'close' ? { outcome: values.outcome } : {}) } };
    const fields: Record<string, unknown> = {};
    for (const field of editable) {
      if (mode !== 'create' && !changed.includes(field)) continue;
      // Omitted owner inherits the current parent at commit; explicit clear remains null.
      if (field === 'owner') { if (values.owner !== initial.initial.owner) fields.owner = values.owner.trim() ? { kind: 'person', name: values.owner.trim() } : null; }
      else if (field === 'dueDate') fields.dueDate = values.dueDate || null;
      else fields[field] = values[field];
    }
    if (mode === 'correct') return { path: `/api/${collection}/${item!.id}/update`, payload: { ...base, expectedRevision: revision, name: values.name, reason: values.reason } };
    return { path: mode === 'create' ? `/api/${collection}` : `/api/${collection}/${item!.id}/update`, payload: { ...base, ...fields,
      ...(mode === 'create' && kind === 'project' ? { caseId: request.parent!.id } : {}), ...(mode === 'create' ? {} : { expectedRevision: revision }),
    } };
  }
  async function submit(event?:FormEvent) {
    event?.preventDefault(); if(busy||(kind==='case'&&priorRound&&!unknown))return;
    const operation = unknown && pending ? pending : payload();
    if(kind==='project'&&!pending)return;
    if(kind==='case'&&!persist(operation))return;
    setPending(operation); setBusy(true); setFailure(null);
    try {
      const result=kind==='project'||unknown?await api.resolve(operation.path,operation.payload):await api.write(operation.path,operation.payload);
      if (result.item.workspaceId !== directory.workspace.id || result.item.kind !== kind || (item && result.item.id !== item.id)) throw new ManagementClientError('OUTCOME_UNKNOWN');
      clearPending(operation);
      try{if(kind==='case'||initial.sourceKey===baseKey&&localStorage.getItem(baseKey)===initial.rawSource)localStorage.removeItem(initial.sourceKey);}catch{/* Retired ordinary drafts and any newer original remain untouched. */}
      onSaved(result.item, priorRound ? '已核对此前轮次的原结果，未重提当前轮次。' : undefined);
    } catch (error) {
      const problem = error instanceof ManagementClientError ? error : new ManagementClientError('OUTCOME_UNKNOWN');
      setFailure(problem); setUnknown(kind==='project'||problem.code==='OUTCOME_UNKNOWN');
      if(kind==='case'&&problem.code!=='OUTCOME_UNKNOWN') { clearPending(operation); setPending(null); persist(null); }
    } finally { setBusy(false); }
  }
  const current = failure?.current;
  const readCurrent = (field: keyof Fields) => {
    const value = (current as unknown as Record<string, unknown> | undefined)?.[field];
    if (field === 'owner') return current?.owner?.name ?? '待指定';
    return value === null || value === undefined || value === '' ? '未填写' : String(value);
  };
  const field = (name: keyof Fields, label: string, area = false, required = false) => <label className="field" key={name}><span>{label}</span>{area
    ? <textarea name={name} value={values[name]} onChange={event => change(name, event.target.value)} required={required} maxLength={name === 'reason' ? 5000 : 20000}/>
    : <input name={name} value={values[name]} onChange={event => change(name, event.target.value)} type={name === 'dueDate' ? 'date' : 'text'} required={required} maxLength={200} placeholder={name === 'name' && mode === 'create' ? '先用一句话说明值得推进的事' : name === 'owner' ? '可留空，稍后指定' : undefined}/>}</label>;
  if(kind==='project')return <Dialog title="原Project操作 · 历史核对" onClose={onClose}><div className="dialog-body"><p>Project模块已退役。原输入保留；仅核对原请求结果，不创建或改写Project。</p><dl className="task-exact-meta">{(['name','scope','expectedDelivery','owner','dueDate','reason'] as const).map(k=><div key={k}><dt>{{name:'原输入名称',scope:'原输入范围',expectedDelivery:'原输入预期交付',owner:'原输入负责人',dueDate:'原输入日期',reason:'原输入说明'}[k]}</dt><dd className="body-copy">{values[k]||'原输入为空'}</dd></div>)}</dl>{failure&&<p role="alert">{errorText[failure.code]??failure.code}</p>}{pending&&<button className="btn secondary" disabled={busy} onClick={()=>{void submit();}}>核对原操作结果</button>}</div></Dialog>;
  return <Dialog title={title} description={mode === 'create' ? kind === 'case' ? '先把事项记下来，其余信息可以逐步补充。' : '为需要共同协调的一组工作明确交付边界。仅项目名称必填。'
    : mode === 'close' ? `记录第 ${item!.round} 轮的业务结束判断。任务完成数不代替业务结果。`
      : mode === 'reopen' ? `保留原结束依据，重开后进入第 ${item!.round + 1} 轮。` : undefined}
    busy={busy} wide={mode === 'close' || mode === 'reopen'} onClose={onClose}>
    <form onSubmit={event => { void submit(event); }}>
      <div className="dialog-body">{mode==='edit'&&<p className="callout">本地属性修订不会追改说明书、交接材料或任务日期。背景、范围或预期变化后，请核对本事项的在途任务，再决定是否修订并明确交接新版要求。</p>}
        {request.parent && <p className="form-hint">所属 Case：{request.parent.name}</p>}
        {priorRound && <p className="callout warning" role="status">这里保留的是此前推进轮次的待核操作。先核对原结果；不会用这些输入提交当前轮次。{!unknown && '原操作未提交。旧输入仍保留，请关闭后重新打开当前表单。'}</p>}
        {draftFailed && <p role="alert" className="callout warning">当前设备无法保全待保存输入。输入仍在页面，请恢复浏览器存储后再保存。</p>}
        {failure && <div role="alert" className="callout warning"><p>{failure.code === 'REVISION_CONFLICT' ? `对象已更新至修订 ${current?.revision ?? '未知'}。你的输入仍在此处。` : errorText[failure.code] ?? '保存未完成。当前输入已保留，请核对后重试。'}</p>
          {current && !priorRound && <><details open><summary>查看当前保存内容</summary><dl>{(changed.length ? changed : ['name'] as const).map(name => <div key={name}><dt>{({ name: '名称', owner: '负责人', background: '背景', expectedOutcome: '预期', priority: '优先级', scope: '范围', expectedDelivery: '预期交付', dueDate: '日期' } as Record<string, string>)[name]}</dt><dd>{readCurrent(name)}</dd></div>)}</dl></details>
            <button type="button" className="btn secondary" onClick={() => { setRevision(current.revision); setFailure(null); }}>采用当前修订作为保存基准</button></>}
        </div>}
        <fieldset disabled={busy || unknown || priorRound}>
          {mode === 'close' ? <label className="field"><span>结束结果</span><select name="outcome" value={values.outcome} onChange={event => change('outcome', event.target.value)}><option value="completed">完成 · 已达到本轮结束条件</option><option value="terminated">终止 · 明确停止继续推进</option></select></label> : null}
          {mode === 'close' || mode === 'reopen' ? field('reason', mode === 'close' ? '结束判断与依据' : '重开原因', true, true) : <>
            {field('name', kind === 'case' ? 'Case 名称' : '项目名称', false, true)}
            {mode === 'correct' ? field('reason', '纠错原因', true, true) : <details open={mode === 'edit'}><summary>{kind === 'case' ? '补充背景、预期和责任（可选）' : '补充范围、交付与责任（可选）'}</summary><div className="form-extra">
              {kind === 'case' ? <>{field('background', '业务背景', true)}{field('expectedOutcome', '预期结果', true)}</> : <>{field('scope', '共同交付的范围', true)}{field('expectedDelivery', '预期交付', true)}{field('dueDate', '期望交付日期')}</>}
              {field('owner', '负责人')}{kind === 'case' && <label className="field"><span>业务优先级</span><select name="priority" value={values.priority} onChange={event => change('priority', event.target.value)}><option value="high">高</option><option value="normal">普通</option><option value="low">低</option></select></label>}
            </div></details>}
          </>}
        </fieldset>
        {mode==='close'&&<div className="callout">仍有 {request.detail?.taskSummary.unfinished??'暂不可得'} 项未完成任务、{request.detail?.milestoneSummary?.unfinished??'暂不可得'} 个未完成Case节点。可以说明理由后结束；不会取消外部执行，也不把节点完成计为交付或验收。</div>}
        {mode === 'reopen' && <p className="form-hint">不会重开原任务、项目、目标或知识引用，也不会改写原结束判断。</p>}
        {mode !== 'close' && mode !== 'reopen' && <p className="form-hint">项目、目标和模型不构成创建门槛；操作者与业务负责人分别记录。</p>}
        {mode !== 'close' && mode !== 'reopen' && duplicateName && <p className="form-hint" role="status">{kind === 'case' ? '已有同名事项，请核对是否重复；不同事项仍可使用相同名称。' : '已有同名项目，请核对是否重复；不同交付仍可同名。'}</p>}
      </div>
      <footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>取消</button><button className="btn primary" type="submit" disabled={busy || (priorRound && !unknown)}>{busy ? '正在核对保存…' : unknown ? '核对原结果并重试' : mode === 'create' ? kind === 'case' ? '创建 Case' : '创建项目' : mode === 'close' ? '确认结束' : mode === 'reopen' ? '确认重开新一轮' : '保存修改'}</button></footer>
    </form>
  </Dialog>;
}
