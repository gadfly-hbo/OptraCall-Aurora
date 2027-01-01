import {inEnglish,uiText,uiLabel} from './language.ts';
import {useDocumentLanguage,LanguageButton} from './language-button.tsx';
import './workspace-generation.ts';
import {WorkHistory} from './work-history.tsx';
import {ObjectLimit} from './assistant-policy.tsx';
import {createAcceptanceClient} from './acceptance-api.ts';
import {AssistantDestinations,useDestination,prepareAt,requireDraft} from './assistant-destinations.ts';
import {DailyMailbox} from './daily.tsx';
import {Portfolio} from './preparation.tsx';
import {CasePlan,requestPlan} from './case-plan.tsx';
import {Assistant,AssistantEntry,OpenAssistant,type Start} from './assistant.tsx';
import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
import {caseWorkOrder} from './workspace-case-work.ts';
import {WorkspaceCaseWork} from './workspace-case-overview.tsx';
import {useHub} from './workspace-hub-state.ts';import {scopedWorkspaceAttention,defaultAttentionQuery} from './workspace-attention.ts';
import {WorkspacePins} from './workspace-pins.tsx';
import {WorkspaceHelp,WorkspaceIntro,GuideDialog} from './workspace-help.tsx';import {contextGuide} from '../shared/product-guides.ts';
import {WorkspaceHubContext,useWorkspaceHub} from './workspace-hub-state.ts';
import {ReminderBell,WorkspaceReminders,AttentionSummary} from './workspace-reminders.tsx';
import {personalizeMailbox} from './workspace-attention.ts';import type {AttentionQuery} from './workspace-attention.ts';
import {WorkspaceSearchDialog} from './workspace-search.tsx';
import {WorkspaceRenameDialog,WorkspaceRenameRecovery} from './workspace-rename.tsx';
import type {WorkspaceRenamePending} from './workspace-rename-storage.ts';
import {ProductNavigation} from './navigation-context.ts';
import {materialTaskOriginKey} from './material-preparation.ts';
import {CaseMaterials} from './case-materials.tsx';
import {KnowledgePage} from './knowledge.tsx';
import {KnowledgePendingRecovery} from './knowledge-recovery.tsx';
import {AcceptancePendingRecovery} from './acceptance.tsx';
import {DeliveryPendingRecovery,CaseDeliveryFacts} from './deliveries.tsx';
import {DecisionMapPage} from './decision-map.tsx';
import {SelfPendingRecovery,CaseSelfFacts} from './self-completions.tsx';
import {CaseGSA,CaseSPendingRecovery,CaseStrategyReader} from './case-strategies.tsx';
import {GcorePendingRecovery} from './gcore-recovery.tsx';
import {GoalsPage,CaseGoalPanel} from './goals.tsx';
import {CasePlanningSections,CasePlanningPendingRecovery,useCasePlanningUI} from './case-planning.tsx';
import './case-planning.css';
import {CollaborationPendingRecovery} from './collaboration-recovery.tsx';
import {BriefPendingRecovery} from './brief-recovery.tsx';
import {BriefVersionReader} from './brief.tsx';
import { ProjectPendingRecovery, useProjectRecordUI } from './project-records.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import {MailView,MailFolders,useMailbox,mailPath,mailQuery} from './mail.tsx';
import {devicePreferences,saveDevicePreferences,validProductLocation} from './device-preferences.ts';
import { createRoot } from 'react-dom/client';
import type { CaseRoot, ProjectRoot, RootEvent, TaskRoot } from '../shared/root-contracts.ts';
import type { TaskDirectory } from '../shared/task-contracts.ts';
import {TaskRoute,TaskPanel} from './tasks.tsx';
import {TaskForm,TaskPendingRecovery,readTaskPending,hasCandidateDraft} from './task-forms.tsx';
import type {TaskFormRequest} from './task-forms.tsx';
import type { ManagementDirectory, ManagementDetail } from '../shared/management-contracts.ts';
import { createManagementClient, ManagementClientError } from './management-api.ts';
import { ManagementForm, readPendingSaves } from './forms.tsx';
import type { FormRequest, PendingSave } from './forms.tsx';
import { ActiveDecisions, CaseRecordSections, RecordPendingRecovery, RecordReadState, RecordSummary, useCaseRecordSnapshot, useCaseRecordUI } from './case-records.tsx';
import { Dialog, Empty, Icon, Panel, Person, Status, errorText, readPreference, savePreference } from './ui.tsx';
import './app.css';
import './tasks.css';
import './mail.css';
import {SettingsPage} from './local-settings.tsx';
import './local-settings.css';

const api = createManagementClient();
type RootItem = CaseRoot | ProjectRoot;
type Navigate = (path: string, options?:{replace?:boolean;focus?:boolean}) => void;
type View = { query: string; filter: string; scope: string; sort: string; view: 'list' | 'cards' };
const defaultView: View = { query: '', filter: 'unfinished', scope: 'all', sort: 'recent', view: 'cards' };
const viewValid = (value: unknown): value is View => !!value && typeof value === 'object'
  && ['query', 'filter', 'scope', 'sort', 'view'].every(key => typeof (value as Record<string, unknown>)[key] === 'string')
  && ['list', 'cards'].includes((value as View).view) && ['all', 'unfinished', 'active', 'observing', 'closed'].includes((value as View).filter)
  && ['all', 'mine', 'pinned'].includes((value as View).scope) && ['recent', 'name', 'priority', 'due','work'].includes((value as View).sort);
const tabLabels = { overview:'GSA与任务',tasks:'任务',decisions:'决策与反馈',planning:'约定与节点',outcomes:'成果汇总',history:'历史' };
const priorityLabels: Record<string, string> = { high: '高', normal: '普通', low: '低' };
const dateLabel = (value: string | null) => value ? value.replaceAll('-', '/') : '未设置日期';
const routeFor = (item: RootItem) => `/${item.kind === 'case' ? 'cases' : 'projects'}/${item.id}`;
const taskQuery = (item:RootItem,status='all') => '/tasks?'+new URLSearchParams({caseId:item.kind==='case'?item.id:item.caseId,...(item.kind==='project'?{projectId:item.id}:{}),status}).toString();

function useRoute() {
  const [path, setPath] = useState(() => { return location.pathname + location.search;});
  useEffect(() => { const changed = () => setPath(location.pathname + location.search); window.addEventListener('popstate', changed); return () => window.removeEventListener('popstate', changed); }, []);
  const navigate: Navigate = (target,options={}) => { if (target !== path) history[options.replace?'replaceState':'pushState'](null, '', target); setPath(target); if(options.focus!==false){window.scrollTo(0,0);requestAnimationFrame(()=>{const main=document.getElementById('main-content');main?.scrollTo(0,0);if(!document.querySelector('dialog[open]')&&!main?.contains(document.activeElement))main?.focus({preventScroll:true});});} };
  return [path, navigate] as const;
}
function ErrorNotice({ error, retry }: { error: ManagementClientError; retry(): void }) {
  return <div role="alert" className="callout warning error-notice"><p>{uiLabel(errorText[error.code]) ?? uiText('暂时无法读取内容。已有内容已保留，请重试。')}</p><button className="btn secondary small" onClick={retry}>{uiText("重试读取")}</button></div>;
}
function WorkCounts({ counts,onOpen,caseId }: { counts: { total: number; done: number; review: number } | undefined;onOpen(status:string):void;caseId?:string|undefined }) {
  const h=useHub(),projection=scopedWorkspaceAttention(h?.data??null,h?.personal??null,{...defaultAttentionQuery,...(caseId?{caseId}:{})}),known=!!h?.data&&!h.loading&&!h.readError&&h.personalReady&&projection.complete;
  if (!counts) return <span className="muted">{uiText("数量暂不可得")}</span>;
  return <div className="count-links"><span><button onClick={()=>onOpen("all")}>{counts.total}{uiText(" 项任务")}</button> <i>·</i> <button onClick={()=>onOpen("done")}>{counts.done}{uiText(" 项已完成")}</button></span>{counts.review > 0 && <button className="amber" onClick={()=>onOpen("review")}>{counts.review}{uiText(" 项待验收任务")}</button>}<button className="faint" onClick={()=>h?.open({...defaultAttentionQuery,...(caseId?{caseId}:{})})}>{known?`${projection.items.length}${uiText(" 条本人可见待处理")}`:uiText('待处理尚待核全')}</button></div>;
}
function RootCard({ item, data, navigate }: { item: RootItem; data: ManagementDirectory; navigate: Navigate }) {
  const parent = item.kind === 'project' ? data.cases.find(c => c.id === item.caseId) : null;
  const recent = <time dateTime={item.updatedAt} title={item.updatedAt}>{uiText("最近变化 ")}{formatTime(item.updatedAt)}</time>;
  return <article className="card root-card">
    <div className="root-card-top"><span className="root-symbol"><Icon name={item.kind === 'case' ? 'case' : 'folder'} size={23}/></span><div className="root-card-labels">{item.kind === 'case' && <span className={`priority priority-${item.priority}`}><i/>{uiLabel(priorityLabels[item.priority])}</span>}<Status item={item}/></div></div>
    <span className="code">{item.code}</span><h2><button onClick={() => navigate(routeFor(item))}>{item.name}</button></h2>
    <p className="root-description">{item.kind === 'case' ? item.background || item.expectedOutcome || uiText('背景与预期可以逐步补充。') : item.scope || item.expectedDelivery || uiText('交付范围待补充。')}</p>
    {item.kind === 'project' && <button className="project-parent" onClick={() => parent && navigate(`/cases/${item.caseId}`)}><Icon name="case"/><span>{parent?.name ?? uiText('所属 Case 暂不可读')}</span><Icon name="chevron"/></button>}
    <WorkCounts caseId={item.kind==='case'?item.id:undefined} counts={data.taskCounts[item.id]} onOpen={status=>navigate(taskQuery(item,status))}/>
    {item.kind === 'case' ? <footer><Person name={item.owner?.name}/>{recent}</footer> : <footer className="project-card-footer"><dl><div><dt>{uiText("负责人")}</dt><dd>{item.owner?.name || uiText('待指定')}</dd></div><div><dt>{uiText("期望日期")}</dt><dd>{dateLabel(item.dueDate)}</dd></div><div><dt>{uiText("最近变化")}</dt><dd><time dateTime={item.updatedAt} title={item.updatedAt}>{formatTime(item.updatedAt)}</time></dd></div></dl></footer>}
  </article>;
}

function Directory({ data, type, navigate, create, createTask, pinned, path, compact }: { compact:boolean;data: ManagementDirectory; type: 'cases' | 'projects'; navigate: Navigate; create(): void;createTask():void; pinned: string[];path:string }) {
  const key = `aurora.view.${data.workspace.id}.${type}`;
  const [storedView, setView] = useState(() => readPreference(key, defaultView, viewValid));
  const {work, explicitView} = useMemo(() => {
    const params = new URLSearchParams(path.split('?')[1]);
    const proposed = {
      filter: params.get('status') ?? defaultView.filter,
      scope: params.get('scope') ?? defaultView.scope,
      query: (params.get('q') ?? '').slice(0, 200),
      sort: params.get('sort') ?? defaultView.sort,
      view: params.get('view') ?? defaultView.view,
    };
    const explicit = ['status', 'scope', 'q', 'sort', 'view'].some(k => params.has(k));
    return {work: params.get('mode') === 'work', explicitView: explicit && viewValid(proposed) ? proposed : null};
  }, [path]);
  const layout=compact?readPreference('aurora.display.'+data.workspace.id+'.'+data.actor.id,{cases:'列表'},(v):v is {cases:string}=>!!v&&['列表','卡片'].includes((v as {cases:string}).cases)):null;
  const view = explicitView ?? (layout?{...storedView,view:layout.cases==='卡片'?'cards' as const:'list' as const}:storedView);
  useEffect(() => {
    if (explicitView) { setView(explicitView); savePreference(key, explicitView); }
  }, [explicitView, key]);
  function update(patch: Partial<View>) { const next = { ...view, ...patch }; setView(next); savePreference(key, next);navigate('/cases?'+new URLSearchParams({mode:'catalogue',status:next.filter,scope:next.scope,q:next.query,sort:next.sort,view:next.view}),{replace:true,focus:false}); }
  const hub=useHub(),workOrder=new Map(caseWorkOrder(data.cases,hub?.data?.attention??[],hub?.personal??null,'unfinished',Date.now(),hub?.data?.caseLinks??[]).map((c,i)=>[c.id,i]));
  const all: RootItem[] = type === 'cases' ? data.cases : data.projects;
  const query = view.query.trim().toLocaleLowerCase();
  const items = all.filter(item => (view.filter === 'all' || view.filter === 'unfinished' ? view.filter === 'all' || item.status !== 'closed' : item.status === view.filter)
    && (view.scope === 'all' || view.scope === 'pinned' ? view.scope === 'all' || pinned.includes(item.id) : item.owner?.kind === 'local' && item.owner.id === data.actor.id)
    && (!query || [item.name, item.code, item.owner?.name, item.kind === 'case' ? item.background + item.expectedOutcome : item.scope + item.expectedDelivery + (data.cases.find(c => c.id === item.caseId)?.name ?? '')].join(' ').toLocaleLowerCase().includes(query)))
    .sort((a, b) => view.sort==='work'?(workOrder.get(a.id)??Infinity)-(workOrder.get(b.id)??Infinity)||b.updatedAt.localeCompare(a.updatedAt):view.sort === 'name' ? a.name.localeCompare(b.name, 'zh-CN') : view.sort === 'priority'
      ? (['high', 'normal', 'low'].indexOf(a.kind === 'case' ? a.priority : 'normal') - ['high', 'normal', 'low'].indexOf(b.kind === 'case' ? b.priority : 'normal')) || a.name.localeCompare(b.name)
      : view.sort === 'due' ? ((a.kind === 'project' ? a.dueDate : null) ?? '9999').localeCompare((b.kind === 'project' ? b.dueDate : null) ?? '9999') || a.name.localeCompare(b.name)
        : b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
  function parent(item: ProjectRoot) { return data.cases.find(c => c.id === item.caseId); }
  return <>
    <header className="page-heading"><div><p className="eyebrow">{uiText("业务事项")}</p><h1>{uiText("围绕目标，持续推进")}</h1><p>{uiText("先建立 Case，目标和策略可逐步补充。")}</p></div>{type === 'cases' ? <button className="btn primary" onClick={create}><Icon name="plus"/>{uiText("新建 Case")}</button> : <button className="btn secondary" onClick={() => navigate('/cases')}>{uiText("进入 Case 新建项目")}<Icon name="arrow"/></button>}</header>
    <nav className="tabs index-tabs" aria-label={uiText("业务事项目录")}><button className={!work?"active":""} aria-current={!work?"page":undefined} onClick={()=>navigate('/cases')}>Case <span>{data.cases.length}</span></button><button className={work?"active":""} aria-current={work?"page":undefined} onClick={()=>navigate('/cases?mode=work')}>{uiText("持续推进")}</button></nav>{work?<WorkspaceCaseWork navigate={navigate} createCase={create} createTask={createTask}/>:<>
    <div className="directory-toolbar"><label className="search-field"><Icon name="search"/><input type="search" aria-label={type === 'cases' ? uiText('搜索 Case') : uiText('搜索项目')} placeholder={uiText("名称、编号、摘要或负责人…")} value={view.query} onChange={event => update({ query: event.target.value })}/></label><div className="view-switch" aria-label={uiText("排列方式")}><button className={`icon-btn ${view.view === 'list' ? 'active' : ''}`} aria-label={uiText("列表视图")} aria-pressed={view.view === 'list'} onClick={() => update({ view: 'list' })}><Icon name="list"/></button><button className={`icon-btn ${view.view === 'cards' ? 'active' : ''}`} aria-label={uiText("卡片视图")} aria-pressed={view.view === 'cards'} onClick={() => update({ view: 'cards' })}><Icon name="grid"/></button></div><label className="sort-label">{uiText("排序")}<select aria-label={uiText("排序")} value={view.sort} onChange={event => update({ sort: event.target.value })}><option value="recent">{uiText("最近业务变化")}</option><option value="name">{uiText("名称")}</option>{type === 'cases' ? <><option value="priority">{uiText("业务优先级")}</option><option value="work">{uiText("本人事项优先，再最近变化")}</option></> : <option value="due">{uiText("期望日期")}</option>}</select></label></div>
    <div className="directory-filters"><div className="scope-switch">{[['all', '全部'], ['mine', '我负责'], ...(type === 'cases' ? [['pinned', '我关注']] : [])].map(([value, label]) => <button key={value} className={view.scope === value ? 'active' : ''} onClick={() => update({ scope: value! })}>{uiLabel(label)}</button>)}</div><div className="state-filters">{[['all', '全部状态'], ['unfinished', '全部未结束'], ...(type === 'cases' ? [['active', '推进中'], ['observing', '待观察']] : []), ['closed', '已结束']].map(([value, label]) => <button key={value} className={view.filter === value ? 'active' : ''} onClick={() => update({ filter: value! })}>{uiLabel(label)}</button>)}</div></div>
    {type==='cases'&&<Portfolio w={data.workspace.id} actor={data.actor.id} items={items.filter((x):x is CaseRoot=>x.kind==='case')} filter={[view.query,view.filter,view.scope].join(' · ')}/>}
    <div className="directory-scope"><span>{uiText("当前空间共 ")}{all.length} {type === 'cases' ? uiText('个 Case') : uiText('个项目')}{uiText(" · 本次筛选 ")}{items.length}{uiText(" 个结果")}</span><span>{uiText("筛选与关注不改变业务归属或访问资格")}</span></div>
    {!items.length ? <section className="card"><Empty title={all.length ? uiText('当前筛选没有结果') : type === 'cases' ? uiText('从值得持续推进的一件事开始') : uiText('尚未使用项目')} action={all.length ? <button className="btn secondary" onClick={() => update(defaultView)}>{uiText("清除筛选")}</button> : type === 'cases' ? <button className="btn primary" onClick={create}>{uiText("新建 Case")}</button> : <button className="btn secondary" onClick={() => navigate('/cases')}>{uiText("查看 Case")}</button>}>{all.length ? uiText('可以调整关键词、状态或范围。') : type === 'cases' ? uiText('先记录名称，背景和预期可以逐步补充。任务可独立创建，也可直接关联 Case。') : uiText('无需项目也可以持续推进 Case；需要协调一组交付时再创建。')}</Empty></section>
      : view.view === 'cards' ? <div className="card-grid">{items.map(item => <RootCard key={item.id} item={item} data={data} navigate={navigate}/>)}</div>
        : <section className="card directory-table"><table><thead><tr><th>{type === 'cases' ? uiText('业务事项') : uiText('项目/所属 Case')}</th><th>{uiText("状态")}</th><th className="desktop-column">{uiText("负责人")}</th><th className="desktop-column">{type === 'cases' ? uiText('优先级') : uiText('期望日期')}</th><th>{uiText("工作与待处理")}</th><th className="time-column">{uiText("最近变化")}</th><th><span className="sr-only">{uiText("打开")}</span></th></tr></thead><tbody>{items.map(item => <tr key={item.id}><td><div className="root-cell"><span className="cell-symbol"><Icon name={item.kind === 'case' ? 'case' : 'folder'} size={18}/></span><div><button className="root-title" onClick={() => navigate(routeFor(item))}>{item.name}</button><span className="code">{item.code}</span>{item.kind === 'project' && <button className="text-link small directory-parent" onClick={() => navigate(`/cases/${item.caseId}`)}>{parent(item)?.name ?? uiText('所属 Case 暂不可读')}<Icon name="chevron" size={11}/></button>}<span className="mobile-meta">{item.owner?.name || uiText('待指定')} {item.kind === 'case' ? `· ${uiLabel(priorityLabels[item.priority])}` : `${uiText("· 期望 ")}${dateLabel(item.dueDate)}`}</span></div></div></td><td><Status item={item}/></td><td className="desktop-column"><Person name={item.owner?.name}/></td><td className="desktop-column">{item.kind === 'case' ? <span className={`priority priority-${item.priority}`}><i/>{uiLabel(priorityLabels[item.priority])}</span> : <span>{dateLabel(item.dueDate)}</span>}</td><td><WorkCounts caseId={item.kind==='case'?item.id:undefined} counts={data.taskCounts[item.id]} onOpen={status=>navigate(taskQuery(item,status))}/></td><td className="time-column"><time dateTime={item.updatedAt} title={item.updatedAt}>{formatTime(item.updatedAt)}</time></td><td><button className="icon-btn" aria-label={`${uiText("打开")}${item.name}`} onClick={() => navigate(routeFor(item))}><Icon name="chevron"/></button></td></tr>)}</tbody></table></section>}
  </>}
  </>;
}

function HistoryView({ detail, navigate, readRecord, eventId }: { detail: ManagementDetail; navigate: Navigate; readRecord?(id: string, version?: number): void;eventId?:string|undefined }) {
  const [brief,setBrief]=useState<{taskId:string;version:number}|null>(null);
  const actionNames: Record<RootEvent['action'], string> = { delivery_reviewed:'记录交付验收',review_corrected:'更正验收',gap_communicated:'记录缺口传达',review_task_created:'创建审阅任务',delivery_received:'接收交付',delivery_repaired:'补收原材料',collaboration_changed:'记录交接与协作', brief_saved:'保存任务说明书', task_organized:'调整任务组织',task_terminated:'终止本地任务',self_completed:'记录自办完成',self_corrected:'更正自办完成',task_restored:'恢复任务准备',milestone_created: '新增节点', milestone_changed: '更新节点', agreement_saved: '保存约定', created: '创建', renamed: '更正名称', updated: '修改属性', status_changed: '调整推进状态', closed: '结束本轮', reopened: '重开新一轮',
    decision_created: '记录决定', decision_corrected: '更正决定', decision_replaced: '以新决定替代', decision_withdrawn: '撤回决定',
    feedback_created: '记录观察', feedback_corrected: '更正观察', feedback_inactivated: '反馈不再采用', summary_selected: '更替当前摘要' };
  const fields: Record<string, string> = {acceptance:'验收与补充事实',selfCompletion:'本地自办完成事实',strategy:'Case策略',taskReference:'任务只读参考', name: '名称', background: '业务背景', expectedOutcome: '预期结果', scope: '范围', expectedDelivery: '预期交付', owner: '负责人', priority: '优先级', dueDate: '期望日期', status: '状态', round: '轮次', record: '记录版本', summary: '摘要依据', brief:'说明书保存版' };
  function recordLink(event: RootEvent) {
    const value = event.changes.record?.after;
    if (!readRecord || !value || typeof value !== 'object') return null;
    const ref = value as Record<string, unknown>;
    if (ref.workspaceId !== detail.item.workspaceId || ref.caseId !== event.caseId || ref.recordId !== event.recordId || typeof ref.recordId !== 'string'
      || !Number.isSafeInteger(ref.version) || Number(ref.version) < 1) return null;
    return <button className="text-link small" onClick={() => readRecord(ref.recordId as string, Number(ref.version))}>{uiText("查看准确记录 v")}{String(ref.version)}<Icon name="chevron" size={12}/></button>;
  }
  function selfLink(event:RootEvent){const ref=event.changes.selfCompletion?.after;if(!event.taskId||!ref||typeof ref!=='object'||typeof (ref as {recordId?:unknown}).recordId!=='string')return null;return <button className="text-link small" onClick={()=>navigate(`/tasks/${event.taskId}?completion=${(ref as {recordId:string}).recordId}`)}>{uiText("阅读准确自办记录")}</button>;}
  function strategyLink(event:RootEvent){const ref=event.changes.strategy?.after;if(!ref||typeof ref!=='object')return null;const r=ref as Record<string,unknown>;if(r.caseId!==detail.item.id||typeof r.strategyId!=='string'||!Number.isSafeInteger(r.version)||Number(r.version)<1)return null;return <button className="text-link small" onClick={()=>navigate(`/cases/${r.caseId}?strategyId=${r.strategyId}&strategyVersion=${r.version}`,{focus:false})}>{uiText("阅读准确策略 v")}{String(r.version)}</button>;}
  function planningLink(event:RootEvent){const r=event.changes.casePlan?.after;if(!r||typeof r!=='object')return null;const ref=r as Record<string,unknown>;if(ref.workspaceId!==detail.item.workspaceId||ref.caseId!==event.caseId||ref.recordId!==event.recordId||typeof ref.recordId!=='string'||!Number.isSafeInteger(ref.version)||Number(ref.version)<1)return null;return <button className="text-link small" onClick={()=>navigate(`/cases/${event.caseId}?casePlanRecord=${ref.recordId}&version=${ref.version}&open=${crypto.randomUUID()}`)}>{uiText("查看Case准确记录 v")}{String(ref.version)}</button>;}
  function projectLink(event: RootEvent) {
    const ref = event.changes.projectRecord?.after;
    if (!ref || typeof ref !== 'object') return null;
    const r = ref as Record<string, unknown>;
    if (r.workspaceId !== detail.item.workspaceId || r.projectId !== event.projectId || r.recordId !== event.recordId
      || typeof r.recordId !== 'string' || !Number.isSafeInteger(r.version) || Number(r.version) < 1) return null;
    return <button className="text-link small" onClick={() => navigate(`/projects/${event.projectId}?projectRecord=${r.recordId}&version=${r.version}&open=${crypto.randomUUID()}`)}>{uiText("查看项目准确记录 v")}{String(r.version)}</button>;
  }
  function show(value: unknown, field?:string): string { if (value === null || value === undefined || value === '') return '未填写'; if (typeof value === 'object') return Number.isSafeInteger((value as {version?:unknown}).version)?`v${(value as {version:number}).version}`:String((value as { name?: unknown }).name ?? '已记录'); if(field==='status'){const label:Record<string,string>={draft:'待完善',ready:'待外发',queued:'待承接',running:'外部执行中',review:'待验收',changes:'需补充',done:'已完成',terminated:'已终止'};if(label[String(value)])return label[String(value)]!;}return ({ active: '推进中', observing: '待观察', closed: '已结束', high: '高', normal: '普通', low: '低' } as Record<string, string>)[String(value)] ?? String(value); }
  const eventIndex=eventId?detail.events.findIndex(e=>e.id===eventId):-1;
  const [limit, setLimit] = useState(30);
  useEffect(()=>{if(eventIndex>=0)setLimit(n=>Math.max(n,eventIndex+1));},[eventId,eventIndex]);
  useEffect(()=>{if(eventId&&eventIndex>=0){const e=document.getElementById('wh-history-'+eventId);if(e){e.scrollIntoView({block:'center'});e.focus({preventScroll:true});}}},[eventId,eventIndex,limit]);
  return <div className="stack">{brief&&<BriefVersionReader workspaceId={detail.item.workspaceId} id={brief.taskId} number={brief.version} onClose={()=>setBrief(null)}/>}<Panel title={uiText("业务过程与变更依据")}>{eventId&&eventIndex<0&&<p className="callout warning">{uiText("原定位事件未在当前可读过程找到，原地址保留，未换成最近记录。")}</p>}<div className="history-list">{detail.events.slice(0, limit).map(event => <article id={'wh-history-'+event.id} tabIndex={event.id===eventId?-1:undefined} data-requested={event.id===eventId?'true':undefined} className="history-entry" key={event.id}><i className="history-dot"/><header><strong>{uiLabel(actionNames[event.action])}{event.kind === 'case' ? ' Case' : event.kind === 'project' ? uiText('项目') : uiText('任务')}</strong><time title={event.occurredAt}>{formatTime(event.occurredAt)}</time></header><p className="small muted">{event.actor.name}{uiText(" · 修订 ")}{event.revision} · {event.kind === 'project' ? uiText('项目记录') : uiText('本地记录')}</p>{event.reason && <p className="history-reason">{event.reason}</p>}<details open={event.id===eventId?true:undefined}><summary>{uiText("查看记录详情")}</summary><dl>{Object.entries(event.changes).map(([field, change]) => <div key={field}><dt>{uiLabel(fields[field]) ?? field}</dt><dd><span className="old-value">{show(change.before,field)}</span><Icon name="arrow" size={12}/><span>{show(change.after,field)}</span></dd></div>)}</dl></details>{selfLink(event)}{recordLink(event)}{projectLink(event)}{planningLink(event)}{strategyLink(event)}{event.action==='collaboration_changed'&&event.taskId&&typeof (event.changes.collaboration?.after as {handoffId?:unknown})?.handoffId==='string'&&<button className="text-link small" onClick={()=>navigate(`/tasks/${event.taskId}?handoff=${String((event.changes.collaboration!.after as {handoffId:string}).handoffId)}`)}>{uiText("查看原准确交接")}</button>}{event.taskId&&typeof (event.changes.acceptance?.after as {deliveryId?:unknown})?.deliveryId==='string'&&Number.isSafeInteger((event.changes.acceptance?.after as {version?:unknown})?.version)&&<button className="text-link small" onClick={()=>navigate(`/tasks/${event.taskId}?tab=delivery&delivery=${String((event.changes.acceptance!.after as {deliveryId:string}).deliveryId)}&version=${Number((event.changes.acceptance!.after as {version:number}).version)}`)}>{uiText("阅读准确验收与原交付")}</button>}{event.taskId&&typeof (event.changes.delivery?.after as {deliveryId?:unknown})?.deliveryId==='string'&&Number.isSafeInteger((event.changes.delivery?.after as {version?:unknown})?.version)&&<button className="text-link small" onClick={()=>navigate(`/tasks/${event.taskId}?tab=delivery&delivery=${String((event.changes.delivery!.after as {deliveryId:string}).deliveryId)}&version=${Number((event.changes.delivery!.after as {version:number}).version)}`)}>{uiText("阅读准确交付原件")}</button>}{event.action==='brief_saved'&&event.taskId&&typeof (event.changes.brief?.after as {version?:unknown})?.version==='number'&&<button className="text-link small" onClick={()=>setBrief({taskId:event.taskId!,version:Number((event.changes.brief!.after as {version:number}).version)})}>{uiText("查看准确说明书保存版")}</button>}{event.kind === 'project' && event.projectId && detail.item.kind === 'case' && <button className="text-link small" onClick={() => navigate(`/projects/${event.projectId}`)}>{uiText("进入原项目")}<Icon name="arrow" size={12}/></button>}</article>)}</div>{detail.events.length > limit && <button className="btn secondary load-more" onClick={() => setLimit(limit + 30)}>{uiText("继续加载记录")}</button>}</Panel>
    {!!detail.closures.length && <Panel title={uiText("逐轮结束与重开依据")}><div className="card-body stack">{detail.closures.map(closure => <article className="cycle" key={closure.id}><h3>{uiText("第 ")}{closure.round}{uiText(" 轮 · ")}{closure.outcome === 'completed' ? uiText('完成') : uiText('终止')}</h3><p>{closure.reason}</p><small>{closure.actor.name} · {formatTime(closure.occurredAt)}</small><p className="muted small">{uiText("结束时有 ")}{closure.snapshot.unfinishedTasks}{uiText(" 项未完成任务、")}{closure.snapshot.unfinishedProjects}{uiText(" 个未完成项目。")}{closure.snapshot.milestones && `${uiText("未完节点 ")}${closure.snapshot.milestones.length}${uiText(" 个。")}`}</p>{closure.snapshot.milestones?.map(n => <p className="small muted" key={n.id}>{n.name}{uiText(" · 当时 v")}{n.version} · {n.id}</p>)}{closure.reopen && <div className="reopen-note"><strong>{uiText("重开至第 ")}{closure.reopen.newRound}{uiText(" 轮")}</strong><p>{closure.reopen.reason}</p><small>{closure.reopen.actor.name} · {formatTime(closure.reopen.occurredAt)}</small></div>}</article>)}</div></Panel>}
  </div>;
}

function DetailPage({ compact,detail, navigate, form, status, busy, recordsChanged, actorName, recoveryKey,taskForm,refresh }: { compact:boolean;detail: ManagementDetail; navigate: Navigate; form(request: FormRequest): void; status(value: 'active' | 'observing', revision: number): void; busy: boolean; recordsChanged(): void; actorName: string; recoveryKey: string;taskForm(request:TaskFormRequest):void;refresh:number }) {
  const planHub=useHub();
  const projectRecords = useProjectRecordUI(detail.item.kind === 'project' ? detail.item : null, recordsChanged, recoveryKey);
  const snapshot = useCaseRecordSnapshot(detail.item.kind === 'case' ? detail.item : null);
  const planning = useCasePlanningUI(snapshot.current, recordsChanged, recoveryKey);
  const item = planning.current ?? projectRecords.current ?? detail.item;
  const records = useCaseRecordUI(snapshot, planning.current, actorName, recordsChanged, recoveryKey,record=>taskForm({mode:'create',caseId:record.caseId,name:`落实决定：${record.content}`.slice(0,200).replace(/[\uD800-\uDBFF]$/u,''),reference:{kind:'decision',workspaceId:record.workspaceId,caseId:record.caseId,recordId:record.id,version:record.version}}));
  const key = `aurora.tab.${item.workspaceId}.${item.id}`;
  const [tab, setTab] = useState(() => (new URLSearchParams(recoveryKey).has('casePlanRecord')||new URLSearchParams(recoveryKey).has('casePlanRecovery')?'planning':new URLSearchParams(recoveryKey).get('tab')==='planning'?'planning':readPreference(key, 'overview', (value): value is string => typeof value === 'string' && Object.hasOwn(tabLabels, value))));
  useEffect(()=>{const p=new URLSearchParams(recoveryKey),t=p.get('tab');if(t&&Object.hasOwn(tabLabels,t)&&t!=='tasks')setTab(t);else if(tab==='tasks')setTab('overview');},[recoveryKey]);
  const strategyQuery=new URLSearchParams(recoveryKey),strategyId=strategyQuery.get('strategyId'),strategyVersion=Number(strategyQuery.get('strategyVersion'));
  const strategyRequested=strategyQuery.has('strategyId')||strategyQuery.has('strategyVersion');
  const strategyAddressValid=!!strategyId&&/^[0-9a-f-]{36}$/u.test(strategyId)&&Number.isSafeInteger(strategyVersion)&&strategyVersion>0;
  function changeStrategyAddress(n:number|null){const q=new URLSearchParams(recoveryKey);if(n===null){q.delete('strategyId');q.delete('strategyVersion');}else q.set('strategyVersion',String(n));navigate(`/cases/${item.id}${q.size?'?'+q.toString():''}`,{focus:false,...(n===null?{replace:true}:{})});if(n===null)requestAnimationFrame(()=>{if(document.activeElement===document.body)document.getElementById('main-content')?.focus({preventScroll:true});});}
  const closed = item.status === 'closed';
  const closure = closed ? detail.closures.find(entry =>
    entry.workspaceId === item.workspaceId && entry.kind === item.kind && entry.rootId === item.id &&
    entry.round === item.round && entry.revision <= item.revision && entry.reopen === null) : undefined;
  const parentClosed = (projectRecords.parentStatus ?? detail.parent?.status) === 'closed';
  const editable = !closed && !parentClosed && (item.kind === 'case' || projectRecords.canNew);
  // A node receipt/full record read can lead the outer detail projection. The
  // closure warning must use a count from the current root, never a known old one.
  const nodeView = projectRecords.view;
  const formDetail: ManagementDetail = item.kind === 'project' ? { ...detail, item,
    milestoneSummary: nodeView && !projectRecords.error && nodeView.item.revision === item.revision
      ? { total: nodeView.milestones.length, unfinished: nodeView.milestones.filter(n => n.state === 'pending').length }
      : detail.item.revision === item.revision ? detail.milestoneSummary ?? null : null,
  } : {...detail,item,milestoneSummary:planning.view&&!planning.error&&planning.view.item.revision===item.revision?{total:planning.view.milestones.length,unfinished:planning.view.milestones.filter(n=>n.state==='pending').length}:null};
  useDestination((t,s)=>{
    if(item.kind!=='case'||t.kind!=='case'||item.id!==t.object||t.part||item.revision!==t.version||!editable)return false;
    if((s.kind==='decision'||s.kind==='feedback')&&records.view&&!records.error){
      requireDraft(s,`aurora.record-draft.${item.workspaceId}.${item.id}.${s.kind}.create.new.v0.selected0.round${item.round}`);
      records.open({action:'create',kind:s.kind,proposal:s});return true;
    }
    if((s.kind==='agreement'||s.kind==='milestone')&&planning.writable){
      const record=s.kind==='agreement'?planning.view?.agreement:undefined;
      const action=s.kind==='agreement'?'save_agreement':'create_node';
      requireDraft(s,`aurora.case-plan-draft.${item.workspaceId}.${item.id}.${action}.${record?.id??'new'}.v${record?.version??0}.round${item.round}`);
      planning.open({action,...(record?{record}:{}),proposal:s});return true;
    }
    if(s.kind==='case'){
      requireDraft(s,`aurora.draft.${item.workspaceId}.case.edit.${item.id}.round.${item.round}:0`);
      form({kind:'case',mode:'edit',item,detail:formDetail,proposal:s});return true;}
    return false;
  });
  function pickTab(value: string) { if(value==='tasks'){navigate(taskQuery(item));return;}setTab(value); savePreference(key, value); }
  const edit = () => form({ kind: item.kind, mode: editable ? 'edit' : 'correct', item, detail: formDetail });
  const lifecycle = (mode: 'close' | 'reopen') => {
    const openWork=compact&&mode==='close'&&planHub?.complete&&planHub.data?.workspaceId===item.workspaceId&&planning.view?[
      ...planHub.data.tasks.filter(t=>t.caseId===item.id&&t.status!=='done'&&t.status!=='terminated').map(t=>(t.status==='review'?'待验收':'任务')+' · '+t.name),
      ...planning.view.milestones.filter(n=>n.state==='pending').map(n=>'节点 · '+n.name)
    ]:null;
    const total=formDetail.milestoneSummary&&formDetail.taskSummary.unfinished+formDetail.milestoneSummary.unfinished;
    form({kind:item.kind,mode,item,detail:formDetail,...(openWork&&openWork.length===total?{openWork}:{})});
  };
  const closeButton = <button disabled={projectRecords.stale || projectRecords.saving || planning.stale || planning.saving} className="end-action" onClick={() => lifecycle('close')}>{uiText("结束")}{item.kind === 'case' ? ' Case' : uiText('项目')}</button>;
  const work = <div className="work-stats"><button onClick={()=>item.kind==='case'?pickTab('tasks'):navigate(taskQuery(item))}><strong>{detail.taskSummary.total}</strong><span>{uiText("项任务")}</span></button><button onClick={()=>navigate(taskQuery(item,'review'))}><strong>{detail.taskSummary.review}</strong><span>{uiText("项待验收任务")}</span></button>{item.kind==='case'?<button onClick={()=>pickTab('planning')}><strong>{planning.view&&!planning.error?planning.view.milestones.length:'—'}</strong><span>{uiText("关键节点")}</span></button>:<button onClick={()=>navigate(taskQuery(item,'done'))}><strong>{detail.taskSummary.done}</strong><span>{uiText("项任务已完成")}</span></button>}{item.kind==='case'?<button onClick={()=>navigate(taskQuery(item,'done'))}><strong>{detail.taskSummary.done}</strong><span>{uiText("项任务已完成")}</span></button>:<div><strong>—</strong><span>{uiText("已接收成果暂不可得")}</span></div>}</div>;
  const summary = <Panel title={item.kind === 'case' ? uiText('背景与预期结果') : uiText('范围与预期交付')} action={<button className="btn quiet small" disabled={projectRecords.stale || projectRecords.saving || planning.stale || planning.saving} onClick={edit}><Icon name="edit" size={13}/>{editable ? uiText('编辑') : uiText('名称纠错')}</button>}><div className="card-body purpose">{!(item.kind==='case'&&tab==='overview'&&item.background)&&<div><h3>{item.kind === 'case' ? uiText('为什么持续推进') : uiText('共同交付的范围')}</h3><p>{item.kind === 'case' ? item.background || uiText('背景可以在推进中逐步补充。') : item.scope || uiText('范围可以在推进中逐步补充。')}</p></div>}<div><h3>{item.kind === 'case' ? uiText('希望得到什么结果') : uiText('预期交付')}</h3><p>{item.kind === 'case' ? item.expectedOutcome || uiText('预期结果待补充。') : item.expectedDelivery || uiText('预期交付尚未补充。')}</p></div></div></Panel>;
  const pending=item.kind==='case'?<AttentionSummary caseId={item.id} title={uiText("本 Case 待处理")}/>:null;
  const taskPanel = <TaskPanel workspaceId={item.workspaceId} caseId={item.kind==='case'?item.id:item.caseId} {...(item.kind==='project'?{projectId:item.id}:{})} navigate={navigate} form={taskForm} refresh={refresh} canCreate={editable}/>;
  if(item.kind==='project')return <HistoricalProject detail={{...detail,item}} control={projectRecords} navigate={navigate}/>;
  if(compact)return <CaseDesk item={item} edit={edit} status={status} lifecycle={lifecycle} busy={busy} reason={closure?.reason} records={records} planning={planning}
   history={<HistoryView detail={detail} navigate={navigate} readRecord={records.read}/>}
   results={<><CaseSelfFacts workspaceId={item.workspaceId} caseId={item.id} navigate={navigate} refresh={refresh}/><CaseDeliveryFacts compact workspaceId={item.workspaceId} caseId={item.id} navigate={navigate} refresh={refresh}/></>}/>;
  return <>
    {strategyRequested&&!strategyAddressValid&&<p className="callout warning" role="alert">{uiText("原准确策略定位无效，未用当前版替换。")}</p>}{strategyAddressValid&&<CaseStrategyReader w={item.workspaceId} caseId={item.id} id={strategyId!} number={strategyVersion} close={()=>changeStrategyAddress(null)} readVersion={n=>changeStrategyAddress(n)}/>}
    <div className="breadcrumbs"><button onClick={() => navigate(item.kind === 'case' ? '/cases' : '/cases?type=projects')}>{item.kind === 'case' ? 'Decision Case' : uiText('全部项目')}</button><Icon name="chevron" size={12}/>{detail.parent && <><button onClick={() => navigate(`/cases/${detail.parent!.id}`)}>{detail.parent.name}</button><Icon name="chevron" size={12}/></>}<span>{item.code}</span></div>
    <header className="detail-heading"><div><div className="detail-labels"><Status item={item}/><span className={`priority priority-${item.priority}`}><i/>{uiLabel(priorityLabels[item.priority])}</span><span className="code">{item.code}</span><span className="round-label">{uiText("第 ")}{item.round}{uiText(" 轮推进")}</span></div><h1>{item.name}</h1><div className="detail-meta"><Person name={item.owner?.name}/><time title={item.updatedAt}>{uiText("最近变化 ")}{formatTime(item.updatedAt)}</time><button className="text-link small" disabled={planning.stale||planning.saving} onClick={edit}>{editable?uiText('编辑事项'):uiText('名称纠错')}</button></div></div><div className="heading-actions"><ObjectLimit target={'case:'+item.id}/><AssistantEntry target={{kind:'case',object:item.id,version:item.revision}}>{uiText("梳理本案约定")}</AssistantEntry><button className="btn primary" disabled={!editable} onClick={()=>taskForm({mode:'create',caseId:item.id})}><Icon name="plus"/>{uiText("新建任务")}</button></div></header>
    {closed && <div className="closed-banner"><Icon name="case" size={19}/><div><strong>{uiText("已结束 · ")}{closure?.outcome === 'terminated' ? uiText('终止') : closure?.outcome === 'completed' ? uiText('完成') : uiText('结束类型待核对')}</strong><p>{closure?.reason ?? uiText('结束依据暂不可得。')}{uiText(" 既有工作和历史继续保留。")}</p></div><button className="btn secondary small" disabled={!closure || !!parentClosed || projectRecords.parentUnavailable || projectRecords.stale || projectRecords.saving} title={parentClosed ? uiText('先重新推进所属 Case') : projectRecords.parentUnavailable ? uiText('先核对所属 Case 状态') : undefined} onClick={() => lifecycle('reopen')}>{item.kind === 'case' ? uiText('重新推进 Case') : uiText('恢复项目')}</button></div>}

    <>
      <RecordReadState control={records}/>
      {!closed && <div className="status-tools"><span>{uiText("推进状态")}</span>{(['active', 'observing'] as const).map(value => <button key={value} disabled={busy || item.status === value} className={item.status === value ? 'active' : ''} onClick={() => status(value, item.revision)}>{value === 'active' ? uiText('推进中') : uiText('待观察')}</button>)}<small>{uiText("调整状态不强制填写反馈")}</small></div>}
      {tab==='overview'&&item.background&&<p className="wp-intro">{item.background}</p>}
      {tab==='overview'&&planHub?.data&&planHub.data.workspaceId===item.workspaceId&&<CasePlan form={taskForm} key={item.id+planHub.data.actor.id} item={item} actor={planHub.data.actor.id} existing={planHub.data.tasks.filter(t=>t.caseId===item.id)} ready={!planHub.loading&&!planHub.readError} changed={recordsChanged} navigate={navigate}/>}
      <div className="case-main-goal"><CaseGoalPanel item={item} navigate={navigate} changed={recordsChanged}/><CaseMaterials item={item} onChanged={recordsChanged} query={recoveryKey}/></div>
      <nav className="tabs detail-tabs" aria-label={uiText("Case 页签")}>{Object.entries(tabLabels).filter(([value])=>value!=='tasks').map(([value, label]) => <button key={value} className={tab === value ? 'active' : ''} aria-current={tab === value ? 'page' : undefined} onClick={() => pickTab(value)}>{uiLabel(label)}{value === 'tasks' ? ` ${detail.taskSummary.total}` : ''}</button>)}{!closed && closeButton}</nav>
      {tab === 'overview' && <div className="case-gsa-layout"><CaseGSA item={item} navigate={navigate} form={taskForm} changed={recordsChanged} refresh={refresh} query={recoveryKey}/><aside className="stack">{summary}{pending}<Panel title={uiText("本 Case 工作")} action={<button className="text-link small" onClick={()=>navigate(taskQuery(item))}>{uiText("查看任务中心")}</button>}>{!!detail.taskSummary.total&&work}<p className="work-boundary">{uiText("任务完成是工作事实，目标结果继续按真实观察核对。")}</p></Panel><RecordSummary control={records}/><ActiveDecisions control={records} all={()=>pickTab('decisions')}/></aside></div>}
      {tab === 'tasks' && taskPanel}
      {tab==='planning'&&<CasePlanningSections control={planning} navigate={navigate}/>}
      {tab==='outcomes'&&<><CaseDeliveryFacts workspaceId={item.workspaceId} caseId={item.id} navigate={navigate} refresh={refresh}/><CaseSelfFacts workspaceId={item.workspaceId} caseId={item.id} navigate={navigate} refresh={refresh}/></>}
      {tab === 'decisions' && <CaseRecordSections control={records}/>}
      {tab === 'history' && <HistoryView detail={detail} navigate={navigate} readRecord={records.read} eventId={new URLSearchParams(recoveryKey).get('event')??undefined}/>}
    </>
    {records.dialogs}{planning.dialogs}
  </>;
}


function HistoricalProject({detail,control:c,navigate}:{detail:ManagementDetail;control:ReturnType<typeof useProjectRecordUI>;navigate:Navigate}){
 const p=detail.item;if(p.kind!=='project')return null;return <><div className="breadcrumbs"><button onClick={()=>navigate(`/cases/${p.caseId}?tab=planning`)}>{uiText("原Case")}</button><span>{p.code}</span></div><header className="detail-heading"><div><p className="badge subtle">{uiText("Project模块已退役 · 历史只读")}</p><h1>{p.name}</h1><p className="small muted">{uiText("保留原身份、范围、责任和结束事实；后续节点与共同约定在Case中继续。")}</p></div></header><div className="detail-grid"><div className="stack"><Panel title={uiText("原Project范围与责任")}><div className="card-body"><dl className="task-properties"><dt>{uiText("原负责人")}</dt><dd>{p.owner?.name??uiText('待指定')}</dd><dt>{uiText("原轮次")}</dt><dd>{uiText("第 ")}{p.round}{uiText(" 轮")}</dd><dt>{uiText("原最近变化")}</dt><dd>{p.updatedAt}</dd><dt>{uiText("原状态")}</dt><dd>{p.status==='closed'?uiText('原Project已结束'):uiText('原Project当时未结束')}</dd><dt>{uiText("原期望日期")}</dt><dd>{dateLabel(p.dueDate)}</dd></dl><h3>{uiText("原范围")}</h3><p className="body-copy">{p.scope||uiText('原记录为空')}</p><h3>{uiText("原预期交付")}</h3><p className="body-copy">{p.expectedDelivery||uiText('原记录为空')}</p></div></Panel>{c.error||!c.view?<div className="callout warning"><p>{uiText("原Project节点与约定暂不可读，原定位保留。")}</p><button className="btn secondary small" onClick={c.retry}>{uiText("重试原记录")}</button></div>:<><Panel title={uiText("原Project约定")}><div className="card-body">{c.view.agreement?<><p className="body-copy">{c.view.agreement.content||uiText('此原版已明确清空')}</p><button className="text-link small" onClick={()=>c.read(c.view!.agreement!.id,c.view!.agreement!.version)}>{uiText("读取原约定准确版")}</button><button className="text-link small" onClick={()=>c.read(c.view!.agreement!.id)}>{uiText("原约定版本历史")}</button></>:<p>{uiText("原Project未保存约定。")}</p>}</div></Panel><Panel title={uiText("原Project节点")}><div className="card-body">{c.view.milestones.map(n=><article key={n.id} className="case-plan-source"><button className="text-link" onClick={()=>c.read(n.id,n.version)}>{n.name} · v{n.version}</button><p className="small muted">{n.dueDate??uiText('原日期为空')} · {n.state}</p><p className="body-copy">{n.content}</p></article>)}</div></Panel></>}<HistoryView detail={detail} navigate={navigate}/></div><aside className="stack"><Panel title={uiText("在Case中继续")}><div className="card-body"><button className="btn secondary" onClick={()=>navigate(`/cases/${p.caseId}?tab=planning`)}>{uiText("打开Case约定与节点")}</button><p className="small muted">{uiText("原Project的关闭、恢复和任务责任不改写成Case事实。")}</p></div></Panel></aside></div>{c.dialogs}</>;
}

import {WritingContext} from './six-writing.tsx';
import {CaseDesk,CaseDirectory} from './six-cases.tsx';
import {SixWorkspace} from './six-workspace.tsx';
function App() {
  useDocumentLanguage();
  const enteredRoot=useRef(location.pathname==='/'||location.hash==='#gsa'&&/^\/(cases|tasks)\/[a-f0-9-]{36}$/u.test(location.pathname)||(/^#buddy-plan\/[a-f0-9-]{36}$/.test(location.hash)&&/^\/cases\/[a-f0-9-]{36}$/.test(location.pathname))||(/^#(?:buddy-send\/[a-f0-9-]{36}|linked-task(?:\/[a-f0-9-]{36}\/\d+(?:\/[a-f0-9-]{36})?)?)$/u.test(location.hash)&&/^\/tasks\/[a-f0-9-]{36}$/u.test(location.pathname))||/^\/cases\?by=(goal|free)$/u.test(location.pathname+location.search)||history.state?.taskHome===true);
  const [path, navigate] = useRoute();
  const [directory, setDirectory] = useState<ManagementDirectory | null>(null);
  const [directoryError, setDirectoryError] = useState<ManagementClientError | null>(null);
  const [detail, setDetail] = useState<{ path: string; value: ManagementDetail } | null>(null);
  const [detailError, setDetailError] = useState<ManagementClientError | null>(null);
  const [refresh, setRefresh] = useState(0);
  const mailbox=useMailbox(refresh);
  const hub=useWorkspaceHub(directory?.workspace.id??null,directory?.actor.id??null,refresh,path);
  const [reminders,setReminders]=useState<Partial<AttentionQuery>|null>(null);
  const scopedMailbox=directory&&mailbox.data&&(directory.workspace.id!==mailbox.data.workspace.id||directory.actor.id!==mailbox.data.actor.id)?{...mailbox,data:null,failed:true}:mailbox;
  const safeMailbox={...scopedMailbox,data:scopedMailbox.data?personalizeMailbox(scopedMailbox.data,hub.personalReady?hub.personal:null):null};
  const [collapsed,setCollapsed]=useState(()=>devicePreferences().collapsed);

  const mailRoute=path.startsWith('/mail');
  const [form, setForm] = useState<(FormRequest&{stay?:boolean}) | null>(null);
  const [destinations]=useState<import('./assistant-destinations.ts').Destinations>(()=>({forms:new Set()}));
  const [assistant,launch]=useState<Start|null>(null);
  const [panelId,replacePanel]=useState(0);
  const [taskForm,setTaskForm]=useState<(TaskFormRequest&{stay?:boolean})|null>(null);
  const [taskReceipts,setTaskReceipts]=useState<Record<string,TaskRoot>>({});
  const [taskMetadata,setTaskMetadata]=useState<TaskDirectory|null>(null);
  const [themeDialog, setThemeDialog] = useState(false);
  const [searchOpen,setSearchOpen]=useState(false),[initialSearch,seedSearch]=useState('');
  const [oldWork,showOld]=useState(false);
  useEffect(()=>{
    if(path.split('?')[0]==='/assistant'){
      navigate('/mail',{replace:true});showOld(true);
    }
  },[path]);
  const [pageGuide,setPageGuide]=useState<string|null>(null);
  const [workspaceDialog,setWorkspaceDialog]=useState<{recover?:WorkspaceRenamePending}|null>(null);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [quickPending, setQuickPending] = useState<{ path: string; payload: { operationId: string } & Record<string, unknown> } | null>(null);
  const [theme, setTheme] = useState(()=>devicePreferences().theme);
  const [themeDraft, setThemeDraft] = useState(theme);
  const pinned=hub.personal?.pins??[];
  useEffect(()=>{if(!directory)return;const w=directory.workspace.id;const changed=(e:Event)=>{if(e instanceof StorageEvent?e.key==='aurora.local-change:'+w:e instanceof CustomEvent&&e.detail?.workspaceId===w)setRefresh(n=>n+1);};window.addEventListener('aurora:local-change',changed);window.addEventListener('storage',changed);return()=>{window.removeEventListener('aurora:local-change',changed);window.removeEventListener('storage',changed);};},[directory?.workspace.id]);
  const acknowledged = notice === '已保存到本地。' || notice === '推进状态已保存。' || notice === '任务已保存到本地。';
  useEffect(() => {
    if (!acknowledged) return;
    const timer = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(timer);
  }, [notice, acknowledged]);
  useEffect(() => {
    const media = matchMedia('(max-width: 960px)');
    const resize = () => { if (!media.matches) setMenu(false); };
    media.addEventListener('change', resize); return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const previous = document.activeElement;
    const main = document.querySelector<HTMLElement>('.workspace-main');
    const sidebar = document.querySelector<HTMLElement>('.sidebar');
    if (main) main.inert = true;
    sidebar?.querySelector<HTMLElement>('.sidebar-close')?.focus({ preventScroll: true });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setMenu(false); }
      if (event.key === 'Tab') {
        const controls = [...(sidebar?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href]') ?? [])];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => { if (main) main.inert = false; document.removeEventListener('keydown', keydown); if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, [menu]);
  const route = /^\/(cases|projects)\/([0-9a-f-]{36})$/u.exec(path.split('?')[0]!);
  const type:'cases'='cases';
  useEffect(() => {
    const signal = new AbortController();
    void api.directory(signal.signal).then(value => { setDirectory(value); setDirectoryError(null); }).catch(error => { if (error.code !== 'ABORTED') setDirectoryError(error); });
    return () => signal.abort();
  }, [refresh]);
  useEffect(() => {
    setDetailError(null);
    if (!route) return;
    const signal = new AbortController();
    void api.detail(route[1] === 'cases' ? 'case' : 'project', route[2]!, signal.signal)
      .then(value => { setDetail({ path: path.split('?')[0]!, value }); setDetailError(null); })
      .catch(error => { if (error.code !== 'ABORTED') setDetailError(error); });
    return () => signal.abort();
  }, [path, refresh]);
  useEffect(() => {
    const match = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? match.matches ? 'dark' : 'light' : theme; };
    apply(); match.addEventListener('change', apply); return () => match.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    if (!directory) return;
    const pending = readPreference(`aurora.pending.status.${directory.workspace.id}`, null, (value): value is { path: string; payload: { operationId: string } & Record<string, unknown> } | null => value === null || (!!value && typeof value === 'object' && /^\/api\/cases\/[0-9a-f-]{36}\/status$/u.test(String((value as { path?: unknown }).path)) && !!(value as { payload?: unknown }).payload));
    setQuickPending(pending); if (pending) setNotice(errorText.OUTCOME_UNKNOWN!);
  }, [directory?.workspace.id]);
  useEffect(()=>{const keys=(event:KeyboardEvent)=>{if(enteredRoot.current)return;if(document.querySelector('dialog[open]'))return;if((event.metaKey||event.ctrlKey)&&!event.altKey&&event.key.toLowerCase()==='k'&&directory){event.preventDefault();setSearchOpen(true);}else if((event.metaKey||event.ctrlKey)&&!event.altKey&&event.key.toLowerCase()==='n'&&directory){event.preventDefault();setTaskForm({mode:'create'});}else if(event.key==='/'&&mailRoute&&!(event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement||event.target instanceof HTMLElement&&event.target.isContentEditable)){event.preventDefault();document.querySelector<HTMLInputElement>('[data-mail-search]')?.focus();}};document.addEventListener('keydown',keys);return()=>document.removeEventListener('keydown',keys);},[directory?.workspace.id,mailRoute]);
  const current = detail && detail.path === path.split('?')[0] ? detail.value : null;
  const pendingSaves = directory ? readPendingSaves(directory.workspace.id) : { pending: [], unavailable: false };
  const pendingLabel = (saved: PendingSave) => inEnglish()
    ? 'Check original '+(saved.kind==='case'?'Case':'project')+' '+({create:'creation',edit:'edit',correct:'name correction',close:'closure',reopen:'reopening'})[saved.mode]+' result'
    : `核对${({ create: '新建', edit: '编辑', correct: '名称纠错', close: '结束', reopen: saved.kind === 'case' ? '重新推进' : '恢复' })[saved.mode]}${saved.kind === 'case' ? ' Case 原结果' : '项目原结果'}`;
  const pendingName = (saved: PendingSave) => saved.mode === 'create' && saved.kind === 'case' ? saved.draftName
    : (saved.kind === 'case' || saved.mode === 'create' ? directory?.cases : directory?.projects)?.find(item => item.id === saved.subjectId)?.name;
  async function recoverSaved(saved: PendingSave) {
    if (!directory || busy) return;
    setBusy(true);
    try {
      if (saved.mode === 'create' && saved.kind === 'case') setForm({ kind: 'case', mode: 'create',pendingOperationId:saved.operationId,...(saved.goalOrigin?{goalOrigin:saved.goalOrigin}:{}) });
      else {
        const target = await api.detail(saved.mode === 'create' ? 'case' : saved.kind, saved.subjectId);
        if (saved.mode === 'create' && target.item.kind === 'case') setForm({ kind: 'project', mode: 'create', parent: target.item, detail: target,pendingOperationId:saved.operationId });
        else setForm({ kind: saved.kind, mode: saved.mode, item: target.item, detail: target,pendingOperationId:saved.operationId });
      }
    } catch (error) { setNotice(errorText[error instanceof ManagementClientError ? error.code : 'NETWORK_ERROR'] ?? '待核对象暂不可读，原操作仍已保留。'); }
    finally { setBusy(false); }
  }
  const nav: Navigate = (target,options) => { setMenu(false); setNotice(''); navigate(target,options); };
  async function setStatus(change?: {value: 'active' | 'observing'; revision: number}) {
    if (!directory || busy) return;
    const operation = change
      ? current && !quickPending && { path: `/api/cases/${current.item.id}/status`, payload: { workspaceId: directory.workspace.id, operationId: crypto.randomUUID(), expectedRevision: change.revision, status: change.value } }
      : quickPending;
    if (!operation) return;
    if (!savePreference(`aurora.pending.status.${directory.workspace.id}`, operation)) { setNotice('当前设备无法保全待保存请求，状态没有改变。请恢复浏览器存储后再保存。'); return; }
    setBusy(true);
    try {
      if (change) await api.write(operation.path, operation.payload); else await api.resolve(operation.path, operation.payload);
      try { localStorage.removeItem(`aurora.pending.status.${directory.workspace.id}`); } catch { /* Keep the exact receipt; a preference cleanup failure does not undo a committed status. */ }
      setQuickPending(null); setNotice('推进状态已保存。'); setRefresh(n => n + 1);
    } catch (error) {
      const problem = error as ManagementClientError;
      setNotice(errorText[problem.code] ?? '状态未保存，请刷新并核对。');
      if (problem.code === 'OUTCOME_UNKNOWN') setQuickPending(operation);
      else { try { localStorage.removeItem(`aurora.pending.status.${directory.workspace.id}`); } catch { /* Keep original request identity. */ } setQuickPending(null); if (problem.code === 'REVISION_CONFLICT' || problem.code === 'PARENT_CLOSED') setRefresh(n => n + 1); }
    } finally { setBusy(false); }
  }
  function togglePin() { if (!directory || !current || !hub.personalReady) return; void hub.edit({kind:'pin',id:current.item.id,pinned:!pinned.includes(current.item.id)}); }
  const settingsRoute=path==='/settings';
  const helpRoute=path.split('?')[0]==='/help';
  const knowledgeRoute=path.split('?')[0]==='/knowledge';
  const starRoute=path.split('?')[0]==='/starmap';
  const goalRoute=path.split('?')[0]==='/goals';
  const taskRoute=/^\/tasks(?:[/?]|$)/u.test(path);
  useEffect(()=>{if(enteredRoot.current){history.replaceState({...history.state,taskHome:true},'',location.href);return;}if(!directory)return;const key=`aurora.location.${directory.workspace.id}`;if(!savePreference(key,path))setNotice('浏览位置偏好未保存，当前任务和草稿不变。');},[path,directory?.workspace.id]);
  useEffect(()=>{if(mailbox.data)setTaskMetadata({contract:'aurora.tasks/1',workspace:mailbox.data.workspace,actor:mailbox.data.actor,tasks:mailbox.data.threads.map(t=>t.task)});},[mailbox.data]);
  const taskFallback:ManagementDirectory|null=taskMetadata?{contract:'aurora.management/1',workspace:taskMetadata.workspace,actor:taskMetadata.actor,
    cases:[...new Map(taskMetadata.tasks.flatMap(t=>t.parent.state==='ready'?[[t.parent.item.id,t.parent.item] as const]:[])).values()],
    projects:[...new Map(taskMetadata.tasks.flatMap(t=>t.project?.state==='ready'?[[t.project.item.id,t.project.item] as const]:[])).values()],taskCounts:{}}:null;
  const taskFormDirectory=directory??taskFallback;
  function openSettings(){
    if(settingsRoute){setMenu(false);return;}
    nav('/settings');
    history.replaceState({from:path},'','/settings');
  }
  const goBack = () => nav(settingsRoute ? (typeof history.state?.from==='string'&&validProductLocation(history.state.from)?history.state.from:'/mail') : taskRoute?'/tasks':current?.item.kind === 'project' && current.parent ? `/cases/${current.parent.id}` : '/cases');
  const selectedTask=taskMetadata?.tasks.find(x=>path.split('?')[0]==='/tasks/'+x.item.id)?.item;
  const [reading,selectReading]=useState('');
  const activeObject=path.split('?')[0]==='/'?safeMailbox.data?.threads.find(t=>t.task.item.id===reading)?.task.item:
   current?.item.kind==='case'?current.item:selectedTask;
  const assistantQuery=new URLSearchParams(path.split('?')[1]);
  const topicId=knowledgeRoute?assistantQuery.get('asset'):goalRoute?assistantQuery.get('goal'):null;
  const topicVersion=Number(assistantQuery.get('version'));
  const exactTopic:import('../shared/assistant.ts').Topic|null=topicId&&Number.isSafeInteger(topicVersion)&&topicVersion>0?
   {kind:knowledgeRoute?'knowledge':'goal',object:topicId,version:topicVersion}:null;
  const alerts=<>        {notice && <div className={acknowledged ? 'notice-toast' : `callout ${quickPending ? 'warning' : ''}`} role="status">{uiLabel(notice)}</div>}
        {hub.personalError&&<p className="callout warning" role="status">{uiLabel(hub.personalError)}<button className="text-link" onClick={hub.retry}>{uiText("重试个人偏好")}</button></p>}
        {directoryError && <ErrorNotice error={directoryError} retry={() => setRefresh(n => n + 1)}/>}
        {quickPending && <section className="callout warning" role="status"><p>{uiText("推进状态的保存结果尚待核对。页面导航不会取消原请求。")}</p><button className="btn secondary small" disabled={busy} onClick={() => { void setStatus(); }}>{uiText("核对原推进状态结果")}</button></section>}
        {pendingSaves.unavailable && <p className="callout warning" role="alert">{uiText("当前设备的待核保存信息暂不可读。请恢复浏览器存储后重试，未自动重放操作。")}</p>}
        {!!pendingSaves.pending.length && <section className="callout warning" aria-label={uiText("待核保存结果")}><p>{uiText("有 ")}{pendingSaves.pending.length}{uiText(" 项保存结果尚待核对。请核对原结果，无需重新执行结束、重开或创建。")}</p><ul className="pending-saves">{pendingSaves.pending.map(saved => <li key={saved.operationId}><button className="text-link" disabled={busy} onClick={() => { void recoverSaved(saved); }}>{pendingLabel(saved)}{pendingName(saved) ? ` · ${saved.mode === 'create' && saved.kind === 'project' ? uiText('所属 Case：') : ''}${pendingName(saved)}` : ''}</button></li>)}</ul></section>}
        {directory && <><WorkspaceRenameRecovery w={directory.workspace.id} actor={directory.actor} onRecover={entry=>setWorkspaceDialog({recover:entry})}/><KnowledgePendingRecovery workspaceId={directory.workspace.id} verified={!directoryError} navigate={nav} changed={()=>setRefresh(n=>n+1)}/><AcceptancePendingRecovery workspaceId={directory.workspace.id} navigate={nav} changed={()=>setRefresh(n=>n+1)}/><DeliveryPendingRecovery workspaceId={directory.workspace.id} navigate={nav} changed={()=>setRefresh(n=>n+1)}/><SelfPendingRecovery workspaceId={directory.workspace.id} navigate={nav} changed={()=>setRefresh(n=>n+1)}/><CaseSPendingRecovery workspaceId={directory.workspace.id} changed={()=>setRefresh(n=>n+1)}/><GcorePendingRecovery actor={directory.actor.id} workspaceId={directory.workspace.id} changed={()=>setRefresh(n=>n+1)}/><RecordPendingRecovery workspaceId={directory.workspace.id} navigate={nav}/><CasePlanningPendingRecovery workspaceId={directory.workspace.id} navigate={nav}/><ProjectPendingRecovery workspaceId={directory.workspace.id} navigate={nav}/></>}
        {taskFormDirectory&&<TaskPendingRecovery quickActor={enteredRoot.current?taskFormDirectory.actor.id:undefined} workspaceId={taskFormDirectory.workspace.id} onRecover={id=>{const saved=readTaskPending(taskFormDirectory.workspace.id).items.find(p=>p.payload.operationId===id);if(saved)setTaskForm({mode:saved.mode,pendingId:id});}}/>}
        {taskFormDirectory&&<BriefPendingRecovery workspaceId={taskFormDirectory.workspace.id} actorId={taskFormDirectory.actor.id} onRecover={(id,op)=>nav(`/tasks/${id}?briefRecovery=${op}`)}/>}
        {taskFormDirectory&&<CollaborationPendingRecovery workspaceId={taskFormDirectory.workspace.id} actorId={taskFormDirectory.actor.id} onRecover={(id,op)=>nav(`/tasks/${id}?handoffRecovery=${op}`)}/>}
</>;
  const page=<>        {settingsRoute&&directory&&<SettingsPage key={directory.workspace.id+directory.actor.id} workspace={directory.workspace} actor={directory.actor} theme={theme} appearance={()=>{setThemeDraft(theme);setThemeDialog(true);}}/>}
        {helpRoute&&directory&&<WorkspaceHelp key={path} navigate={nav} createTask={()=>setTaskForm({mode:'create'})} createCase={()=>setForm({kind:'case',mode:'create'})}/>}
        {knowledgeRoute&&directory&&<KnowledgePage key={directory.workspace.id} workspaceId={directory.workspace.id} path={path} navigate={nav} refresh={refresh} verified={!directoryError}/>}
        {starRoute&&directory&&<DecisionMapPage key={directory.workspace.id} workspaceId={directory.workspace.id} refresh={refresh} navigate={nav} appearance={()=>{setThemeDraft(theme);setThemeDialog(true);}}/>}
        {goalRoute&&directory&&<GoalsPage workspaceId={directory.workspace.id} navigate={nav} path={path} revision={refresh} form={setTaskForm} caseForm={setForm}/>}
        {mailRoute&&<MailView path={path} box={safeMailbox} management={directory} navigate={nav} form={setTaskForm} createCase={()=>setForm({kind:'case',mode:'create'})} onChanged={()=>setRefresh(n=>n+1)}/>}
        {taskRoute&&<TaskRoute path={path} refresh={refresh} receipts={taskReceipts} management={taskFormDirectory} navigate={nav} form={setTaskForm} onMetadata={setTaskMetadata} onChanged={mailbox.retry}/>}
        {!helpRoute && !knowledgeRoute && !starRoute && !goalRoute && !taskRoute && !mailRoute && !directory && !directoryError && <p role="status" className="loading">{uiText("正在读取本地工作空间…")}</p>}
        {directory && !settingsRoute && !helpRoute && !knowledgeRoute && !starRoute && !goalRoute && !taskRoute && !mailRoute && !route && (enteredRoot.current&&type==='cases'?<CaseDirectory pinned={pinned} path={path}/>:<Directory compact={enteredRoot.current} key={type} data={directory} type={type} path={path} navigate={nav} pinned={pinned} createTask={()=>setTaskForm({mode:'create'})} create={() => setForm({ kind: 'case', mode: 'create' })}/>)}
        {directory && route && <>{detailError && <ErrorNotice error={detailError} retry={() => setRefresh(n => n + 1)}/>}{current ? <DetailPage compact={enteredRoot.current&&!path.includes('?')} key={current.item.id} detail={current} navigate={nav} form={setForm} status={(value, revision) => { void setStatus({value, revision}); }} busy={busy || !!quickPending} actorName={directory.actor.name} taskForm={setTaskForm} refresh={refresh} recoveryKey={path.split('?')[1] ?? ''} recordsChanged={() => setRefresh(n => n + 1)}/> : !detailError && <p role="status" className="loading">{uiText("正在读取详情…")}</p>}</>}
</>;
  return <WritingContext.Provider value={enteredRoot.current&&directory?{w:directory.workspace.id,a:directory.actor.id}:null}><AssistantDestinations.Provider value={destinations}><OpenAssistant.Provider value={options=>{replacePanel(n=>n+1);launch(options);}}><WorkspaceHubContext.Provider value={{...hub,open:query=>{setReminders(query??{});hub.retry();}}}><ProductNavigation.Provider value={target=>nav(target,{focus:false})}><DailyMailbox.Provider value={safeMailbox.failed?null:safeMailbox.data}><a className="skip-link" href="#main-content">{uiText("跳到主要内容")}</a>{enteredRoot.current ? directory ?
 <SixWorkspace refresh={refresh} caseForm={setForm} topic={reading} setTopic={selectReading} caseAction={current?.item.kind==='case'&&<button disabled={!hub.personalReady||hub.personalBusy} onClick={togglePin} aria-pressed={pinned.includes(current.item.id)}>{pinned.includes(current.item.id)?uiText('已关注'):uiText('关注此 Case')}</button>} key={directory.workspace.id+directory.actor.id} directory={directory} path={path} navigate={nav} theme={theme} setTheme={setTheme}
 box={safeMailbox} form={setTaskForm} history={()=>showOld(true)} search={q=>{seedSearch(q??'');setSearchOpen(true)}}
 alerts={alerts} changed={()=>setRefresh(n=>n+1)}>{page}</SixWorkspace>
 :<main>{alerts}</main> :<div className={`app-shell mail-app ${collapsed?'sidebar-collapsed':''}${starRoute?' sg-is-open':''}`}>
    {menu && <button className="sidebar-scrim" aria-label={uiText("关闭导航背景")} onClick={() => setMenu(false)}/>}
    <aside className={`sidebar ${menu ? 'is-open' : ''}`} aria-label={uiText("主要导航")}><div className="brand"><span className="brand-mark"><span/><i/></span><div><strong>OptraCall <em>Aurora</em></strong><span>{uiText("持续做出更好的决策")}</span></div><button className="icon-btn sidebar-close" aria-label={uiText("关闭导航")} onClick={() => setMenu(false)}><Icon name="close"/></button></div>
      <button type="button" className="workspace-switcher" aria-label={uiText("本地工作空间资料")} disabled={!directory} onClick={()=>setWorkspaceDialog({})}><span className="workspace-avatar">{directory?.workspace.name.slice(0,1)??'A'}</span><span><strong>{directory?.workspace.name??uiText('本地工作空间')}</strong><small>{uiText("本地工作空间")}</small></span></button>
      <button className="btn primary mail-compose" aria-label={uiText("撰写任务")} onClick={()=>setTaskForm({mode:'create'})} disabled={!taskFormDirectory}><Icon name="edit"/><span>{uiText("撰写任务")}</span><kbd>⌘N</kbd></button>
      <p className="nav-heading">{uiText("任务信箱")}</p><MailFolders path={path} data={safeMailbox.data} failed={safeMailbox.failed} navigate={nav}/>
      <div className="sidebar-rule"/><p className="nav-heading">{uiText("业务中枢")}</p><nav className="primary-nav">{[['sparkle','决策星图'],['target','目标管理'],['book','知识资产']].map(([icon,label])=><button className={`nav-item ${(icon==='target'&&goalRoute||icon==='sparkle'&&starRoute||icon==='book'&&knowledgeRoute)?'active':''}`} key={icon} aria-label={uiLabel(label)} onClick={()=>nav(icon==='sparkle'?'/starmap':icon==='book'?'/knowledge':'/goals')} title={uiLabel(label)}><Icon name={icon!}/><span>{uiLabel(label)}</span></button>)}</nav>
      {directory&&<WorkspacePins cases={directory.cases} navigate={nav}/>}
      <div className="sidebar-spacer"/><div className="sidebar-note"><strong><i className={directoryError?'offline':''}/>{directoryError?uiText('本地连接待恢复'):uiText('本地存储')}</strong><span>{uiText("真实任务与准确记录")}</span></div><footer className="sidebar-footer"><button className={settingsRoute?'nav-item active':'nav-item'} aria-current={settingsRoute?'page':undefined} aria-label={uiText("设置")} title={uiText("设置")} onClick={openSettings}><Icon name="settings"/><span>{uiText("设置")}</span></button><button className="icon-btn" aria-label={uiText("帮助中心")} onClick={()=>nav('/help')}><Icon name="help"/></button></footer></aside>
    <div className="workspace-main"><header className="topbar"><div className="topbar-left"><button className="icon-btn mobile-menu" aria-label={uiText("打开导航")} aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" size={20}/></button><button className="icon-btn desktop-collapse" aria-label={collapsed?uiText('展开左侧栏'):uiText('收起左侧栏')} aria-expanded={!collapsed} onClick={()=>{const next=!collapsed;setCollapsed(next);if(!saveDevicePreferences({collapsed:next}))setNotice('侧栏偏好未保存，本次仍可使用。');}}><Icon name="menu"/></button><span>{settingsRoute?uiText('设置'):helpRoute?uiText('帮助中心'):knowledgeRoute?uiText('知识资产'):starRoute?uiText('决策星图'):goalRoute?uiText('目标管理'):mailRoute?uiText('任务信箱'):taskRoute?uiText('任务'):current?.item.kind === 'project' ? uiText('原Project历史') : 'Case'}</span></div><div className="topbar-right"><select className="work-view-select" aria-label={uiText("工作视图")} value={settingsRoute?'settings':helpRoute?'help':knowledgeRoute?'knowledge':starRoute?'starmap':goalRoute?'goals':mailRoute?'mail':taskRoute?'tasks':'cases'} onChange={e=>nav(e.target.value==='help'?'/help':e.target.value==='knowledge'?'/knowledge':e.target.value==='starmap'?'/starmap':e.target.value==='goals'?'/goals':e.target.value==='mail'?'/mail':e.target.value==='tasks'?'/tasks':'/cases')}>{settingsRoute&&<option value="settings">{uiText("设置")}</option>}<option value="mail">{uiText("信箱视图")}</option><option value="tasks">{uiText("任务中心")}</option><option value="cases">{uiText("Case 总览")}</option><option value="goals">{uiText("目标管理")}</option><option value="starmap">{uiText("决策星图")}</option><option value="knowledge">{uiText("知识资产")}</option><option value="help">{uiText("帮助中心")}</option></select><button className="global-search" aria-label={uiText("搜索工作空间")} disabled={!directory} onClick={()=>setSearchOpen(true)}><Icon name="search"/><span>{uiText("搜索工作空间")}</span><kbd>⌘ K</kbd></button><LanguageButton/><button className="icon-btn" aria-label={uiText("外观")} onClick={() => { setThemeDraft(theme); setThemeDialog(true); }}><Icon name={theme === 'dark' ? 'sun' : 'moon'}/></button><ReminderBell onOpen={()=>{setReminders({});hub.retry();}}/><span className="user-avatar" title={directory?.actor.name}>{directory?.actor.name.slice(-1) ?? uiText('我')}</span></div></header>
      <main className={`content ${settingsRoute?'ol-content':''} ${mailRoute?'mail-content':''}`} id="main-content" tabIndex={-1}><div className={`context-bar ${mailRoute?'mail-context':''}`}><button className="text-link small" onClick={goBack}><Icon name="back" size={13}/>{uiText("返回上个位置")}</button><div className="context-actions">{!starRoute&&current?.item.kind === 'case' && <button className="btn secondary small" disabled={!hub.personalReady||hub.personalBusy} onClick={togglePin} aria-pressed={pinned.includes(current.item.id)}>{pinned.includes(current.item.id) ? uiText('已关注') : uiText('关注此 Case')}</button>}<button className="text-link small" onClick={()=>setPageGuide(contextGuide(path))}><Icon name="help" size={13}/>{uiText("页面帮助")}</button></div></div>
        {!settingsRoute&&<WorkspaceIntro navigate={nav}/>}
        {alerts}{page}
      </main>
    </div>
  </div>
}
    {form && directory && <ManagementForm key={`${form.kind}:${form.mode}:${form.item?.id??form.parent?.id??'new'}:${form.goalOrigin?.goalId??''}:${form.goalOrigin?.version??''}:${form.pendingOperationId??''}`} request={form} directory={directory} onClose={() => setForm(null)} onSaved={(item, message,plan) => { if(plan&&item.kind==='case')requestPlan(item,directory.actor.id);setForm(null); setRefresh(n => n + 1); if(!form.stay)nav(routeFor(item)); setNotice(message ?? '已保存到本地。'); }}/>
    }
    {taskForm&&taskFormDirectory&&<TaskForm key={`${taskForm.mode}:${taskForm.task?.item.id??taskForm.caseId??'new'}:${taskForm.pendingId??taskForm.reference?.recordId??''}:${taskForm.reviewOf?.deliveryId??''}:${taskForm.reviewOf?.version??''}:${taskForm.origin?materialTaskOriginKey(taskForm.origin):''}`} request={taskForm} onAssociate={task=>setTaskForm({mode:'associate',task})} directory={taskFormDirectory} onClose={()=>setTaskForm(null)} refreshDirectory={()=>setRefresh(n=>n+1)} onSaved={item=>{setTaskReceipts(old=>old[item.id]&&old[item.id]!.revision>=item.revision?old:{...old,[item.id]:item});setTaskForm(null);setRefresh(n=>n+1);if(!taskForm.stay)nav(mailRoute?mailPath({...mailQuery(path),folder:'drafts',selected:item.id}):`/tasks/${item.id}`);setNotice('任务已保存到本地。');}}/>}
    {pageGuide&&<GuideDialog id={pageGuide} onClose={()=>setPageGuide(null)} onGuide={setPageGuide} navigate={nav}/>}
    {reminders&&<WorkspaceReminders key={JSON.stringify(reminders)} initial={reminders} onClose={()=>setReminders(null)} navigate={nav}/>}
    {oldWork&&directory&&<WorkHistory compact={enteredRoot.current} key={directory.workspace.id+directory.actor.id} w={directory.workspace.id} a={directory.actor.id} close={()=>showOld(false)} navigate={path=>{setSearchOpen(false);nav(path);}}/>}
    {searchOpen&&directory&&<WorkspaceSearchDialog initial={initialSearch} history={()=>showOld(true)} workspaceId={directory.workspace.id} name={directory.workspace.name} onClose={()=>setSearchOpen(false)} navigate={nav}/>}
    {workspaceDialog&&directory&&<WorkspaceRenameDialog key={workspaceDialog.recover?.input.operationId??'new'} w={directory.workspace.id} actor={directory.actor} {...(workspaceDialog.recover?{recover:workspaceDialog.recover}:{})} onClose={()=>setWorkspaceDialog(null)} onSaved={()=>{setWorkspaceDialog(null);setRefresh(n=>n+1);setNotice('空间名称已保存，本地记录保持。');}}/>}
    {themeDialog && <Dialog title={uiText("外观")} description={uiText("保存在当前设备，不改变业务记录。")} onClose={() => setThemeDialog(false)}><form onSubmit={event => { event.preventDefault(); const saved = saveDevicePreferences({theme:themeDraft}); setTheme(themeDraft); setThemeDialog(false); if (!saved) setNotice('外观已应用，但设备偏好暂未保存。'); }}><div className="dialog-body"><label className="field"><span>{uiText("主题偏好")}</span><select name="theme" value={themeDraft} onChange={event => setThemeDraft(event.target.value as typeof themeDraft)}><option value="light">{uiText("浅色")}</option><option value="dark">{uiText("深色")}</option><option value="system">{uiText("跟随系统")}</option></select></label></div><footer className="dialog-footer"><button className="btn secondary" type="button" onClick={() => setThemeDialog(false)}>{uiText("取消")}</button><button className="btn primary" type="submit">{uiText("应用外观")}</button></footer></form></Dialog>}
    {directory&&assistant&&<Assistant start={assistant} key={directory.workspace.id+directory.actor.id+panelId} pins={pinned.flatMap(id=>{
      const item=directory.cases.find(x=>x.id===id);
      return item?[{id,name:item.name}]:[];
     })} w={directory.workspace.id} workspace={directory.workspace.name} actor={directory.actor.id}
     page={exactTopic??(activeObject?{kind:activeObject.kind,object:activeObject.id,version:activeObject.revision}:{kind:'workspace',object:directory.workspace.id,version:1})}
     close={()=>launch(null)} navigate={nav} changed={()=>setRefresh(n=>n+1)}
     prepare={async(t,s,text)=>{
      if(s.kind!=='task'&&s.kind!=='reviewTask'){
       return prepareAt(destinations,t,{...s,text},nav);
      }
      const request:TaskFormRequest={mode:'create',candidateId:s.id,name:s.title,initialBody:text,...(t.kind==='case'?{caseId:t.object}:{}),...(t.part==='strategy'&&t.record?{strategyId:t.record}:{})};
      if(s.kind==='reviewTask'){
       if(t.kind!=='task'||t.part!=='delivery'||!t.record)throw Error('INVALID_STATE');
       if(s.state!=='prepared'){
        const original=await createAcceptanceClient().prepare(directory.workspace.id,{taskId:t.object,deliveryId:t.record,version:t.version});
        request.reviewOf={...original.source,expectedRevision:original.sourceRevision};
       }
      }
      if(s.state==='prepared'&&!hasCandidateDraft(directory.workspace.id,request))throw Error('DRAFT_GONE');
      setTaskForm(request);
     }}/>}
  </DailyMailbox.Provider></ProductNavigation.Provider></WorkspaceHubContext.Provider></OpenAssistant.Provider></AssistantDestinations.Provider></WritingContext.Provider>;
}

const initialTheme = devicePreferences().theme;
document.documentElement.dataset.theme = initialTheme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' : initialTheme;
const container = document.getElementById('app');
if (container) createRoot(container).render(<App/>);
