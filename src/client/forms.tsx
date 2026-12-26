import {uiText,uiLabel} from './language.ts';
import {AssistantEntry} from './assistant.tsx';
import {Writing,WritingContext} from './six-writing.tsx';
import {CaseCloseAttention} from './workspace-reminders.tsx';import {ProductNavigation} from './navigation-context.ts';
import {parseCaseGoalChoice} from './case-goal-drafts.ts';
import type {CaseGoalOrigin} from './case-goal-drafts.ts';
export {readPendingSaves} from './case-goal-drafts.ts';
export type {PendingSave} from './case-goal-drafts.ts';
import {goalDefinition} from './goal-management-api.ts';
import type {GoalDefinition} from '../shared/goal-contracts.ts';
import {managementValidation as v} from './management-api.ts';
import { useContext, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { CaseRoot, ProjectRoot } from '../shared/root-contracts.ts';
import type { ManagementDetail, ManagementDirectory } from '../shared/management-contracts.ts';
import { createManagementClient, ManagementClientError } from './management-api.ts';
import { Dialog, errorText, savePreference } from './ui.tsx';

export type FormRequest = { openWork?:string[]; proposal?:import('./assistant-destinations.ts').Preparation; kind: 'case' | 'project'; mode: 'create' | 'edit' | 'correct' | 'close' | 'reopen'; item?: CaseRoot | ProjectRoot; parent?: CaseRoot; detail?: ManagementDetail;goalOrigin?:CaseGoalOrigin;pendingOperationId?:string };
type Fields = { name: string; background: string; expectedOutcome: string; scope: string; expectedDelivery: string; owner: string; dueDate: string; priority: string; reason: string; outcome: string;mainGoal?:string };
type Pending = { path: string; payload: Record<string, unknown> & { operationId: string } };
const api = createManagementClient();
const empty: Fields = { name: '', background: '', expectedOutcome: '', scope: '', expectedDelivery: '', owner: '', dueDate: '', priority: 'normal', reason: '', outcome: 'completed' };
function defaults(request: FormRequest, directory: ManagementDirectory): Fields {
  const item = request.item;
  return { ...empty, name: item?.name ?? '', owner: (item ? item.owner : request.parent?.owner ?? directory.actor)?.name ?? '',
    ...(request.goalOrigin?{mainGoal:`${request.goalOrigin.goalId}:${request.goalOrigin.version}`}:{mainGoal:''}),
    ...(item?.kind === 'case' ? { background: item.background, expectedOutcome: item.expectedOutcome, priority: item.priority } : {}),
    ...(item?.kind === 'project' ? { scope: item.scope, expectedDelivery: item.expectedDelivery, dueDate: item.dueDate ?? '' } : {}),
  };
}
function fieldRecord(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && Object.keys(empty).every(key => typeof (value as Record<string, unknown>)[key] === 'string')&&((value as Record<string,unknown>).mainGoal===undefined||typeof (value as Record<string,unknown>).mainGoal==='string');
}

export function ManagementForm({ request, directory, onClose, onSaved }: {
  request: FormRequest; directory: ManagementDirectory; onClose(): void; onSaved(item: CaseRoot | ProjectRoot, notice?: string,plan?:boolean): void;
}) {
  const compact=!!useContext(WritingContext);const { mode, kind, item } = request;const navigate=useContext(ProductNavigation);
  const baseKey = `aurora.draft.${directory.workspace.id}.${kind}.${mode}.${item?.id ?? request.parent?.id ?? 'new'}${request.goalOrigin?`.goal.${request.goalOrigin.goalId}.v${request.goalOrigin.version}`:''}`;
  const context = `${item?.round ?? request.parent?.round ?? 0}:${kind === 'project' ? (request.parent ?? request.detail?.parent)?.round ?? 0 : 0}`;
  const draftKey = `${baseKey}.round.${context}${request.proposal?'.pi.'+request.proposal.id:''}`;
  // A stable pending slot survives round changes; ordinary drafts stay in their exact round.
  const pendingKey = `${baseKey}.pending`;
  const [copyKey]=useState(()=>draftKey+'.copy.'+crypto.randomUUID());
  const [initial] = useState(() => {
    const fallback = { initial: defaults(request, directory), values: {...defaults(request, directory),...(request.proposal?{background:request.proposal.text}:{})}, revision: item?.revision ?? 0, pending: null as Pending | null, context,sourceKey:draftKey,rawSource:null as string|null,unreadable:false};
    try {
      for (const storageKey of [...(request.pendingOperationId?[pendingKey+'.'+request.pendingOperationId]:[]),pendingKey,draftKey,baseKey]) {
        const rawSource=localStorage.getItem(storageKey);const draft:unknown=JSON.parse(rawSource??'null');
        if (!draft || typeof draft !== 'object') continue;
        const value = draft as Record<string, unknown>;
        if (!fieldRecord(value.values) || !fieldRecord(value.initial) || !Number.isSafeInteger(value.revision)){if(kind==='case')throw Error('Original Case draft unreadable');continue;}
        parseCaseGoalChoice(value.values.mainGoal??'');
        const pending = value.pending as Pending | null;
        if (pending && (!/^\/api\/(cases|projects)(?:\/[0-9a-f-]{36}\/(update|close|reopen))?$/u.test(pending.path)
          || !pending.payload || pending.payload.workspaceId !== directory.workspace.id || !v.id(pending.payload.operationId))){if(kind==='case')throw Error('Original Case operation unreadable');continue;}
        if(request.pendingOperationId&&pending?.payload.operationId!==request.pendingOperationId)continue;
        if (!pending && (storageKey !== draftKey || value.context !== context)) continue;
        return {unreadable:false,rawSource,initial: value.initial, values: { ...value.values, outcome: pending ? value.values.outcome : 'completed' }, revision: Number(value.revision), pending,
          context: typeof value.context === 'string' ? value.context : 'unbound', sourceKey: typeof value.draftKey === 'string' && value.draftKey.startsWith(baseKey) ? value.draftKey : storageKey };
      }
      if(request.pendingOperationId)throw Error('Original operation draft missing');return fallback;
    } catch { return {...fallback,unreadable:true}; }
  });
  const priorRound = initial.context !== context;
  const [values, setValues] = useState<Fields>(initial.values);
  const [revision, setRevision] = useState(initial.revision);
  const [pending, setPending] = useState<Pending | null>(initial.pending);
  const [unknown, setUnknown] = useState(!!initial.pending);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ManagementClientError | null>(initial.pending ? new ManagementClientError('OUTCOME_UNKNOWN') : null);
  const [draftFailed, setDraftFailed] = useState(initial.unreadable);
  const [otherDrafts]=useState(()=>{try{const all=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(draftKey+'.copy.'))continue;const draft=JSON.parse(localStorage.getItem(k)??'null');if(fieldRecord(draft?.values)&&Number.isSafeInteger(draft.revision)&&!draft.pending)all.push({key:k,values:draft.values,revision:draft.revision});}return all;}catch{return [];}});
  const [goalOptions,setGoalOptions]=useState<GoalDefinition[]>([]),[goalsRead,setGoalsRead]=useState(false),[goalsError,setGoalsError]=useState(false),[goalRetry,setGoalRetry]=useState(0);
  useEffect(()=>{if(kind!=='case'||mode!=='create')return;const c=new AbortController();setGoalsRead(false);setGoalsError(false);void api.request('/api/goals',(x):x is GoalDefinition[]=>Array.isArray(x)&&x.every(g=>goalDefinition(g)&&g.workspaceId===directory.workspace.id),undefined,c.signal).then(async all=>{const selected=parseCaseGoalChoice(values.mainGoal??'');if(selected&&!all.some(g=>g.id===selected.goalId&&g.version===selected.version)){const original=await api.request(`/api/goals/${selected.goalId}/versions/${selected.version}`,(x):x is GoalDefinition=>goalDefinition(x)&&x.workspaceId===directory.workspace.id&&x.id===selected.goalId&&x.version===selected.version,undefined,c.signal);all=[original,...all];}if(!c.signal.aborted){setGoalOptions(all);setGoalsRead(true);}}).catch(()=>{if(!c.signal.aborted)setGoalsError(true);});return()=>c.abort();},[kind,mode,directory.workspace.id,goalRetry,values.mainGoal]);
  const title = mode === 'create' ? `新建${kind === 'case' ? ' Case' : '项目'}` : mode === 'edit' ? kind === 'case' ? '编辑事项' : '编辑项目'
    : mode === 'correct' ? '更正名称' : mode === 'close' ? `结束${kind === 'case' ? ' Case' : '项目'}` : kind === 'case' ? '重新推进 Case' : '恢复项目';
  function persist(nextPending = pending) {
    const value = { initial: initial.initial, values, revision, pending: nextPending, context: initial.context, draftKey: initial.sourceKey };
    if(initial.unreadable){setDraftFailed(true);return false;}
    const ordinary = savePreference(copyKey,value)&&savePreference(initial.sourceKey, value);
    const saved = nextPending ? savePreference(pendingKey+'.'+nextPending.payload.operationId,value)&&savePreference(pendingKey, value) && ordinary : ordinary;
    setDraftFailed(!saved); return saved;
  }
  function clearPending(operation: Pending) {
    try {
      const saved = JSON.parse(localStorage.getItem(pendingKey) ?? 'null') as { pending?: Pending } | null;
      if (saved?.pending?.payload.operationId === operation.payload.operationId) localStorage.removeItem(pendingKey);
      localStorage.removeItem(pendingKey+'.'+operation.payload.operationId);
    } catch { /* A retained exact operation remains safe to check again. */ }
  }
  useEffect(()=>{if(kind!=='case')return;
    if(compact&&!request.proposal&&values===initial.values&&revision===initial.revision)return;
    if(compact&&!initial.rawSource&&!pending&&!initial.unreadable&&!request.proposal&&revision===initial.revision&&
      (Object.keys(values) as (keyof Fields)[]).every(k=>(values[k]??'').trim()===(initial.initial[k]??'').trim())){
      try{
        const own=localStorage.getItem(copyKey);
        if(own&&!JSON.parse(own).pending){
          if(localStorage.getItem(initial.sourceKey)===own)localStorage.removeItem(initial.sourceKey);
          localStorage.removeItem(copyKey);
        }
      }catch{setDraftFailed(true)}
      return;
    }
    persist();},[values,revision]);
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
      ...(mode==='create'&&kind==='case'&&values.mainGoal?{mainGoal:parseCaseGoalChoice(values.mainGoal)}:{}),
      ...(mode === 'create' && kind === 'project' ? { caseId: request.parent!.id } : {}), ...(mode === 'create' ? {} : { expectedRevision: revision }),
    } };
  }
  async function submit(event?:FormEvent) {
    event?.preventDefault(); if(busy||initial.unreadable||(kind==='case'&&priorRound&&!unknown)||!unknown&&kind==='case'&&mode==='create'&&values.mainGoal&&(!goalsRead||!goalOptions.some(g=>`${g.id}:${g.version}`===values.mainGoal)))return;
    const operation = unknown && pending ? pending : payload();
    if(kind==='project'&&!pending)return;
    if(kind==='case'&&!persist(operation))return;
    setPending(operation); setBusy(true); setFailure(null);
    try {
      const result=kind==='project'||unknown?await api.resolve(operation.path,operation.payload):await api.write(operation.path,operation.payload);
      if (result.item.workspaceId !== directory.workspace.id || result.item.kind !== kind || (item && result.item.id !== item.id)) throw new ManagementClientError('OUTCOME_UNKNOWN');
      clearPending(operation);
      try{const raw=localStorage.getItem(initial.sourceKey);if(kind==='case'){if(raw&&JSON.parse(raw).pending?.payload.operationId===operation.payload.operationId)localStorage.removeItem(initial.sourceKey);localStorage.removeItem(copyKey);}else if(initial.sourceKey===baseKey&&raw===initial.rawSource)localStorage.removeItem(initial.sourceKey);}catch{/* Retired ordinary drafts and any newer original remain untouched. */}
      onSaved(result.item, priorRound ? '已核对此前轮次的原结果，未重提当前轮次。' : undefined,!unknown&&(event?.nativeEvent as SubmitEvent|undefined)?.submitter?.getAttribute('data-action')==='plan');
    } catch (error) {
      const problem = error instanceof ManagementClientError ? error : new ManagementClientError('OUTCOME_UNKNOWN');
      const keepUnknown=kind==='project'||problem.code==='OUTCOME_UNKNOWN'||unknown&&!problem.knownUnapplied;setFailure(problem);setUnknown(keepUnknown);
      if(kind==='case'&&!keepUnknown) { clearPending(operation); setPending(null); persist(null); }
    } finally { setBusy(false); }
  }
  const current = failure?.current;
  const readCurrent = (field: keyof Fields) => {
    const value = (current as unknown as Record<string, unknown> | undefined)?.[field];
    if (field === 'owner') return current?.owner?.name ?? '待指定';
    return value === null || value === undefined || value === '' ? '未填写' : String(value);
  };
  const field = (name: keyof Fields, label: string, area = false, required = false) => <label className="field" key={name}><span>{uiLabel(label)}</span>{area
    ? <textarea aria-label={uiLabel(label)} name={name} value={values[name]} onChange={event => change(name, event.target.value)} required={required} maxLength={name === 'reason' ? 5000 : 20000}/>
    : <input name={name} value={values[name]} onChange={event => change(name, event.target.value)} type={name === 'dueDate' ? 'date' : 'text'} required={required} maxLength={200} placeholder={name === 'name' && mode === 'create' ? uiText('先用一句话说明值得推进的事') : name === 'owner' ? uiText('可留空，稍后指定') : undefined}/>}</label>;
  if(kind==='project')return <Dialog title={uiText("原Project操作 · 历史核对")} onClose={onClose}><div className="dialog-body"><p>{uiText("Project模块已退役。原输入保留；仅核对原请求结果，不创建或改写Project。")}</p><dl className="task-exact-meta">{(['name','scope','expectedDelivery','owner','dueDate','reason'] as const).map(k=><div key={k}><dt>{uiLabel({name:'原输入名称',scope:'原输入范围',expectedDelivery:'原输入预期交付',owner:'原输入负责人',dueDate:'原输入日期',reason:'原输入说明'}[k])}</dt><dd className="body-copy">{values[k]||uiText('原输入为空')}</dd></div>)}</dl>{failure&&<p role="alert">{uiLabel(errorText[failure.code])??failure.code}</p>}{pending&&<button className="btn secondary" disabled={busy} onClick={()=>{void submit();}}>{uiText("核对原操作结果")}</button>}</div></Dialog>;
  return <Dialog title={compact&&mode==='edit'?uiText('编辑 Case'):uiText(title)} extra={compact&&mode==='close'&&item?.kind==='case'?
   <AssistantEntry modal symbol={uiText("盘点未完工作")} className="sx-icon sx-spark" target={{kind:'case',object:item.id,version:item.revision}}
    input="请按本案可核资料盘点未完任务、待验收项和节点，指出信息缺口。不要代拟理由或选择结束方式。">✧</AssistantEntry>:<Writing disabled={kind!=='case'||busy||unknown||!['edit','create','correct'].includes(mode)} fields={[
   ['背景',values.background,s=>change('background',s)],['预期',values.expectedOutcome,s=>change('expectedOutcome',s)]
  ]}/>} description={compact&&mode==='create'?uiText('只填名称即可创建。'):mode === 'create' ? kind === 'case' ? uiText('只填名称即可创建。拆解前先保存事项，再准备待选任务。') : uiText('为需要共同协调的一组工作明确交付边界。仅项目名称必填。')
    : mode === 'close' ? `${uiText("记录第 ")}${item!.round}${uiText(" 轮的业务结束判断。任务完成数不代替业务结果。")}`
      : mode === 'reopen' ? `${uiText("保留原结束依据，重开后进入第 ")}${item!.round + 1}${uiText(" 轮。")}` : undefined}
    busy={busy} wide={mode === 'close' || mode === 'reopen'} onClose={onClose}>
    <form onSubmit={event => { void submit(event); }}>
      <div className="dialog-body">{mode==='edit'&&<p className="callout">{uiText("本地属性修订不会追改说明书、交接材料或任务日期。背景、范围或预期变化后，请核对本事项的在途任务，再决定是否修订并明确交接新版要求。")}</p>}
        {request.goalOrigin&&<p className="form-hint">{uiText("从所看目标准确 v")}{request.goalOrigin.version}{uiText(" 准备原 Case 稿；尚未创建，可不关联主目标。新定义不会自动换版，策略与任务在 Case 原入口另行明确。")}</p>}{otherDrafts.length>0&&<details><summary>{uiText("保留的其他 Case 稿 · ")}{otherDrafts.length}</summary>{otherDrafts.map(d=><p key={d.key}>{d.values.name||uiText('未命名草稿')} <button type="button" disabled={busy||unknown||initial.unreadable} onClick={()=>{setValues(d.values);setRevision(d.revision);}}>{uiText("继续这份 Case 稿")}</button></p>)}</details>}
        {request.parent && <p className="form-hint">{uiText("所属 Case：")}{request.parent.name}</p>}
        {priorRound && <p className="callout warning" role="status">{uiText("这里保留的是此前推进轮次的待核操作。先核对原结果；不会用这些输入提交当前轮次。")}{!unknown && uiText('原操作未提交。旧输入仍保留，请关闭后重新打开当前表单。')}</p>}
        {draftFailed && <p role="alert" className="callout warning">{initial.unreadable?uiText('原草稿或待核请求无法安全读取，原存储未覆盖。请恢复存储后重新打开。'):uiText('当前设备无法保全待保存输入。输入仍在页面，请恢复浏览器存储后再保存。')}</p>}
        {failure && <div role="alert" className="callout warning"><p>{failure.code === 'REVISION_CONFLICT' ? `${uiText("对象已更新至修订 ")}${current?.revision ?? uiText('未知')}${uiText("。你的输入仍在此处。")}` : errorText[failure.code] ?? uiText('保存未完成。当前输入已保留，请核对后重试。')}</p>
          {current && !priorRound && <><details open><summary>{uiText("查看当前保存内容")}</summary><dl>{(changed.length ? changed : ['name'] as const).map(name => <div key={name}><dt>{({ name: '名称', owner: '负责人', background: '背景', expectedOutcome: '预期', priority: '优先级', scope: '范围', expectedDelivery: '预期交付', dueDate: '日期' } as Record<string, string>)[name]}</dt><dd>{readCurrent(name)}</dd></div>)}</dl></details>
            <button type="button" className="btn secondary" onClick={() => { setRevision(current.revision); setFailure(null); }}>{uiText("采用当前修订作为保存基准")}</button></>}
        </div>}
        <fieldset disabled={busy || unknown || priorRound || initial.unreadable}>
          {mode === 'close' ? <label className="field"><span>{uiText("结束结果")}</span><select name="outcome" value={values.outcome} onChange={event => change('outcome', event.target.value)}><option value="completed">{uiText("完成 · 已达到本轮结束条件")}</option><option value="terminated">{uiText("终止 · 明确停止继续推进")}</option></select></label> : null}
          {mode === 'close' || mode === 'reopen' ? field('reason', mode === 'close' ? '结束判断与依据' : '重开原因', true, true) : <>
            {field('name', kind === 'case' ? 'Case 名称' : '项目名称', false, true)}
            {mode==='create'&&field('background','这件事需要解决什么？（可选）',true)}
            {mode === 'correct' ? field('reason', '纠错原因', true, true) : <details open={mode==='edit'||!!values.mainGoal||!!goalOptions.length}><summary>{mode==='create'?uiText('目标、负责人及更多信息'):kind === 'case' ? uiText('补充背景、预期和责任（可选）') : uiText('补充范围、交付与责任（可选）')}</summary><div className="form-extra">
            {kind==='case'&&mode==='create'&&<><label className="field"><span>{uiText("G · 主目标（可选）")}</span><select aria-label={uiText("G · 主目标（可选）")} value={values.mainGoal??''} onChange={e=>change('mainGoal',e.target.value)}><option value="">{uiText("稍后补充")}</option>{values.mainGoal&&!goalOptions.some(g=>`${g.id}:${g.version}`===values.mainGoal)&&<option value={values.mainGoal}>{uiText("原准确目标 · ")}{values.mainGoal}{uiText(" · 待读")}</option>}{goalOptions.map(g=><option key={`${g.id}:${g.version}`} value={`${g.id}:${g.version}`}>{g.name} · v{g.version} · {g.code}</option>)}</select></label><p className="form-hint">{uiText("保存才创建 Case 和所选准确主目标关系；不自动关联新版本。其他背景与策略可继续补充。")}</p>{goalsError&&<p role="alert">{uiText("目标选择暂不可读，原选择保留。可重读或明确选择稍后补充。")}<button type="button" onClick={()=>setGoalRetry(n=>n+1)}>{uiText("重读目标准确版")}</button></p>}</>}
              {kind === 'case' ? <>{mode!=='create'&&field('background', '业务背景', true)}{field('expectedOutcome', '预期结果', true)}</> : <>{field('scope', '共同交付的范围', true)}{field('expectedDelivery', '预期交付', true)}{field('dueDate', '期望交付日期')}</>}
              {field('owner', '负责人')}{kind === 'case' && <label className="field"><span>{uiText("业务优先级")}</span><select name="priority" value={values.priority} onChange={event => change('priority', event.target.value)}><option value="high">{uiText("高")}</option><option value="normal">{uiText("普通")}</option><option value="low">{uiText("低")}</option></select></label>}
            </div></details>}
          </>}
        </fieldset>
        {mode==='close'&&<div className="callout">{uiText("仍有 ")}{request.detail?.taskSummary.unfinished??uiText('暂不可得')}{uiText(" 项未完成任务、")}{request.detail?.milestoneSummary?.unfinished??uiText('暂不可得')}{uiText(" 个未完成Case节点。可以说明理由后结束；不会取消外部执行，也不把节点完成计为交付或验收。")}{compact&&((request.openWork?.length??0)>0?<details><summary>{uiText("查看未完工作")}</summary>
            <ul>{request.openWork!.map((line,i)=><li key={i}>{line}</li>)}</ul></details>:!request.openWork&&<p>{uiText("未完明细待核对")}</p>)}</div>}
        {mode==='close'&&item?.kind==='case'&&<CaseCloseAttention caseId={item.id} disabled={busy||!!pending} onSource={path=>{if(!persist())return;onClose();navigate?.(path);}}/>}
        {mode === 'reopen' && <p className="form-hint">{uiText("不会重开原任务、项目、目标或知识引用，也不会改写原结束判断。")}</p>}
        {mode !== 'close' && mode !== 'reopen' && <p className="form-hint">{uiText("项目、目标和模型不构成创建门槛；操作者与业务负责人分别记录。")}</p>}
        {mode !== 'close' && mode !== 'reopen' && duplicateName && <p className="form-hint" role="status">{kind === 'case' ? uiText('已有同名事项，请核对是否重复；不同事项仍可使用相同名称。') : uiText('已有同名项目，请核对是否重复；不同交付仍可同名。')}</p>}
      </div>
      <footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>{uiText("取消")}</button><button className={!compact&&mode==='create'&&!unknown?'btn secondary':'btn primary'} type="submit" disabled={busy||initial.unreadable||(priorRound&&!unknown)||!unknown&&mode==='create'&&!!values.mainGoal&&(!goalsRead||!goalOptions.some(g=>`${g.id}:${g.version}`===values.mainGoal))}>{busy ? uiText('正在核对保存…') : unknown ? uiText('核对原结果并重试') : mode === 'create' ? kind === 'case' ? uiText('创建 Case') : uiText('创建项目') : mode === 'close' ? uiText('确认结束') : mode === 'reopen' ? uiText('确认重开新一轮') : uiText('保存修改')}</button>{!compact&&kind==='case'&&mode==='create'&&!unknown&&<button type="submit" className="btn primary" data-action="plan" disabled={busy||initial.unreadable||priorRound||!!values.mainGoal&&!goalsRead}>{uiText("✦ 创建并拆解")}</button>}</footer>
    </form>
  </Dialog>;
}
