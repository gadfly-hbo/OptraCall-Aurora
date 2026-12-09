import {BriefAgreementUsageView} from './brief-usage.tsx';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { ProjectRoot } from '../shared/root-contracts.ts';
import type { CaseRecordsView } from '../shared/case-record-contracts.ts';
import type { ProjectRecord, ProjectRecordAction, ProjectRecordHistory, ProjectRecordReceipt, ProjectRecordsView } from '../shared/project-record-contracts.ts';
import { createManagementClient, ManagementClientError } from './management-api.ts';
import { RecordReader, recordTime } from './case-records.tsx';
import { Dialog, Empty, Icon, Panel, errorText, savePreference } from './ui.tsx';

const api = createManagementClient();
const template = '共同范围：以已确认的项目预期交付为准，有变化先核对再交接。\n资料口径：引用准确版本，区分已知事实、假设与未知。\n交付方式：保留来源、适用限制和未完成事项。\n任务安排：每项工作以各自说明书和验收标准为准。';
const states = { pending:'待完成',done:'已完成',cancelled:'已取消' };
type Fields = { name:string;dueDate:string;note:string;content:string;reason:string };
type Payload = Record<string,unknown> & {operationId:string};
type Draft = {version:1;workspaceId:string;projectId:string;action:ProjectRecordAction;recordId:string|null;recordVersion:number;revision:number;round:number;fields:Fields;sourceKey:string;pending:Payload|null};
type Request = {action:ProjectRecordAction;record?:ProjectRecord;useTemplate?:boolean;immediate?:boolean;recovery?:Draft};
const actions:ProjectRecordAction[]=['create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node','save_agreement'];
const newWork=(action:ProjectRecordAction)=>['create_node','edit_node','restore_node','save_agreement'].includes(action);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function parseDraft(v:unknown,w:string):Draft|null{
  if(!object(v)||v.version!==1||v.workspaceId!==w||!uuid(v.projectId)||!actions.includes(v.action as ProjectRecordAction)
    ||!(v.recordId===null||uuid(v.recordId))||![v.recordVersion,v.revision,v.round].every(n=>Number.isSafeInteger(n)&&Number(n)>=0)
    ||!object(v.fields)||!['name','dueDate','note','content','reason'].every(k=>typeof (v.fields as Record<string,unknown>)[k]==='string')
    ||typeof v.sourceKey!=='string'||!v.sourceKey.startsWith(`aurora.project-draft.${w}.${v.projectId}.`))return null;
  if(v.pending!==null&&(!object(v.pending)||!uuid(v.pending.operationId)||v.pending.workspaceId!==w||v.pending.action!==v.action
    ||v.pending.expectedRevision!==v.revision||v.pending.expectedRound!==v.round
    ||(v.action!=='create_node'&&v.action!=='save_agreement'&&(v.pending.recordId!==v.recordId||v.pending.expectedVersion!==v.recordVersion))))return null;
  return v as Draft;
}
function pendingDrafts(w:string){
  const drafts:Draft[]=[];let unavailable=false;
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(`aurora.project-pending.${w}.`))continue;
    try{const d=parseDraft(JSON.parse(localStorage.getItem(key)??'null'),w);if(!d?.pending||key!==`aurora.project-pending.${w}.${d.projectId}.${d.pending.operationId}`){unavailable=true;continue;}drafts.push(d);}catch{unavailable=true;}
  }}catch{unavailable=true;}return{drafts,unavailable};
}
const signalPending=()=>window.dispatchEvent(new Event('aurora-project-pending'));
export function ProjectPendingRecovery({workspaceId,navigate}:{workspaceId:string;navigate(path:string):void}){
  const[,refresh]=useState(0);useEffect(()=>{const change=()=>refresh(n=>n+1);window.addEventListener('storage',change);window.addEventListener('aurora-project-pending',change);return()=>{window.removeEventListener('storage',change);window.removeEventListener('aurora-project-pending',change);};},[]);
  const saved=pendingDrafts(workspaceId);return <>{saved.unavailable&&<p role="alert" className="callout warning">部分项目待核信息暂不可读，请保留设备存储；未自动重放。</p>}{!!saved.drafts.length&&<section className="callout warning" aria-label="待核项目记录"><p>有 {saved.drafts.length} 项节点或约定保存结果待核对。</p><ul>{saved.drafts.map(d=><li key={d.pending!.operationId}><button className="text-link" onClick={()=>navigate(`/projects/${d.projectId}?projectRecovery=${d.pending!.operationId}&open=${crypto.randomUUID()}`)}>核对项目记录 · {d.fields.name||'共用约定'}</button></li>)}</ul></section>}</>;
}
export function useProjectRecordUI(item:ProjectRoot|null,changed:()=>void,recoveryKey:string){
  const[view,setView]=useState<ProjectRecordsView|null>(null),[error,setError]=useState<ManagementClientError|null>(null),[reload,setReload]=useState(0);
  const[parent,setParent]=useState<CaseRecordsView|null>(null),[parentError,setParentError]=useState<ManagementClientError|null>(null),[parentReload,setParentReload]=useState(0),[parentLoading,setParentLoading]=useState(true);
  const[request,setRequest]=useState<Request|null>(null),[reader,setReader]=useState<{id:string;version?:number}|null>(null),[feedback,setFeedback]=useState<{id:string;version:number}|null>(null);
  const[notice,setNotice]=useState(''),lastRecovery=useRef('');
  const[committed,setCommitted]=useState<ProjectRoot|null>(null);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{if(!item)return;let active=true;const abort=new AbortController();void api.projectRecords(item.workspaceId,item.id,abort.signal).then(v=>{if(active){setView(v);setError(null);}}).catch(e=>{if(active&&e.code!=='ABORTED')setError(e);});return()=>{active=false;abort.abort();};},[item?.id,item?.revision,reload]);
  useEffect(()=>{if(!item)return;let active=true;const abort=new AbortController();setParentLoading(true);void api.records(item.workspaceId,item.caseId,abort.signal).then(v=>{if(active){setParent(v);setParentError(null);}}).catch(e=>{if(active&&e.code!=='ABORTED')setParentError(e);}).finally(()=>{if(active)setParentLoading(false);});return()=>{active=false;abort.abort();};},[item?.id,parentReload,item?.revision]);
  useEffect(()=>{if(!item||!recoveryKey||lastRecovery.current===recoveryKey)return;const op=new URLSearchParams(recoveryKey).get('projectRecovery');if(!op)return;const d=pendingDrafts(item.workspaceId).drafts.find(d=>d.projectId===item.id&&d.pending?.operationId===op);if(d){lastRecovery.current=recoveryKey;setRequest({action:d.action,recovery:d});}},[item?.id,recoveryKey]);
  useEffect(()=>{if(!item)return;const query=new URLSearchParams(recoveryKey),id=query.get('projectRecord'),version=Number(query.get('version'));if(id&&uuid(id)&&Number.isSafeInteger(version)&&version>0){setRequest(null);setReader({id,version});}},[item?.id,recoveryKey]);
  const current = [item, view?.item, committed].reduce<ProjectRoot | null>((latest, root) =>
    root && root.id === item?.id && root.workspaceId === item.workspaceId && (!latest || root.revision > latest.revision) ? root : latest, null);
  const stale = !!current && !!view && view.item.revision < current.revision;
  const quickSaving = !!request && ['complete_node','uncomplete_node'].includes(request.action) && request.immediate !== false;
  const writable = !!view && !error && !stale && !quickSaving;
  function acceptReceipt(receipt: ProjectRecordReceipt) {
    setCommitted(old => old && old.revision > receipt.item.revision ? old : receipt.item);
    // The exact command result is already durable. Show that version immediately;
    // keep the full-view revision until its own read completes, and gate stale writes.
    setView(old => {
      if (!old) return old;
      const r = receipt.record;
      if (r.kind === 'agreement') return old.agreement && old.agreement.version > r.version ? old : { ...old, agreement: r };
      const previous = old.milestones.find(n => n.id === r.id);
      if (previous && previous.version > r.version) return old;
      return { ...old, milestones: previous ? old.milestones.map(n => n.id === r.id ? r : n) : [...old.milestones, r] };
    });
    close(); setReload(n => n + 1); changed(); setNotice('项目记录已实际保存。');
  }
  const canNew=writable&&!!current&&current.status!=='closed'&&!!parent&&!parentError&&!parentLoading&&parent.item.status!=='closed';
  const open=(req:Request)=>{setReader(null);setRequest(req);};
  function close(){setRequest(null);setReader(null);setFeedback(null);}
  const dialogs=current&&<>{request&&<ProjectRecordForm key={`${request.action}.${request.record?.id??request.recovery?.pending?.operationId??'new'}`} item={current} request={request} canNew={canNew} onClose={close} onContextChanged={()=>{setReload(n=>n+1);setParentReload(n=>n+1);changed();}} onSaved={acceptReceipt}/>}{reader&&<ProjectRecordReader workspaceId={current.workspaceId} projectId={current.id} recordId={reader.id} version={reader.version} onClose={close}/>} {feedback&&<RecordReader drawer workspaceId={current.workspaceId} caseId={current.caseId} recordId={feedback.id} version={feedback.version} onClose={close} onRead={(id,version)=>{if(version)setFeedback({id,version});}}/>}</>;
  const parentPanel=current&&<Panel title="所属 Case" className="project-parent-card" action={parent&&!parentError?<span className="badge subtle">{parent.item.status==='closed'?'已结束':parent.item.status==='observing'?'待观察':'推进中'}</span>:undefined}><div className="card-body">{parentError||!parent?<><p className="badge subtle">{parentError?.code==='NOT_FOUND'?'原所属 Case 不存在':parentLoading?'正在核对所属 Case':'所属 Case 暂不可读'}</p><p className="small muted">原归属 {current.caseId}。项目自身可读资料继续保留；新计划、范围与约定需先核对 Case 状态。</p></>:<><h3 className="parent-title"><a className="text-link" href={`/cases/${current.caseId}`}><span>{parent.item.name}</span><Icon name="chevron" size={12}/></a></h3><span className="code">{parent.item.code}</span><h3 className="small">当前业务结果摘要</h3>{parent.summary?<><p className="body-copy">{parent.summary.record.content}</p><button className="text-link small" onClick={()=>setFeedback({id:parent.summary!.record.id,version:parent.summary!.record.version})}>依据反馈 · 准确 v{parent.summary.record.version}</button><p className="small muted">{parent.summary.record.code}</p><p className="small muted">来源说明：{parent.summary.record.detail}</p><p className="small muted">摘要更新 {recordTime(parent.summary.selection.selectedAt)}</p>{(parent.summary.currentState==='inactive'||parent.summary.latestVersion!==parent.summary.record.version)&&<p className="callout warning">{parent.summary.currentState==='inactive'&&'来源反馈已不再采用。'}{parent.summary.latestVersion!==parent.summary.record.version&&`来源已有 v${parent.summary.latestVersion}。`}摘要仍保留准确 v{parent.summary.record.version}，请核对。</p>}</>:<p className="small muted">尚未采用一条反馈作为当前摘要。</p>}<p className="small muted">项目任务完成数不替代 Case 业务结果。</p></>}<button className="btn quiet small" disabled={parentLoading} onClick={()=>setParentReload(n=>n+1)}>重试 Case</button></div></Panel>;
  return {view,error,current,canNew,writable,stale,saving:quickSaving,open,read:(id:string,version?:number)=>setReader(version===undefined?{id}:{id,version}),retry:()=>setReload(n=>n+1),dialogs,parentPanel,notice,parentStatus:parent&&!parentError&&!parentLoading?parent.item.status:undefined,parentUnavailable:!!item&&(!parent||!!parentError||parentLoading)};
}
type Controller=ReturnType<typeof useProjectRecordUI>;
function Disclosure({id,title,subtitle,count,children}:{id:string;title:string;subtitle:string;count:string;children:ReactNode}){
  return <details id={id} className="card section-details project-section-details"><summary><span className="project-disclosure-icon"><Icon name={id==='project-milestones'?'flag':id==='project-agreement'?'book':'file'} size={18}/></span><span className="project-disclosure-copy"><strong>{title} <small className="project-record-count">{count}</small></strong><small>{subtitle}</small></span><span className="muted">⌄</span></summary><div className="project-record-body">{children}</div></details>;
}
function ProjectRecordForm({item,request:req,canNew,onClose,onSaved,onContextChanged}:{item:ProjectRoot;request:Request;canNew:boolean;onClose():void;onSaved(receipt:ProjectRecordReceipt):void;onContextChanged():void}){
  const[initial]=useState<Draft>(()=>{
    if(req.recovery)return req.recovery;
    const r=req.record,sourceKey=`aurora.project-draft.${item.workspaceId}.${item.id}.${req.action}.${r?.id??'new'}.v${r?.version??0}.round${item.round}`;
    const fallback:Draft={version:1,workspaceId:item.workspaceId,projectId:item.id,action:req.action,recordId:r?.id??null,recordVersion:r?.version??0,revision:item.revision,round:item.round,sourceKey,pending:null,
      fields:{name:r?.name??'',dueDate:r?.dueDate??'',note:r?.content??'',content:req.useTemplate?template:r?.content??'',reason:''}};
    try{const pending=pendingDrafts(item.workspaceId).drafts.find(d=>d.projectId===item.id&&d.action===req.action&&d.recordId===fallback.recordId);if(pending)return pending;
      const draft=parseDraft(JSON.parse(localStorage.getItem(sourceKey)??'null'),item.workspaceId);if(draft&&draft.projectId===item.id&&draft.action===req.action&&draft.recordId===fallback.recordId&&draft.round===item.round&&draft.recordVersion===fallback.recordVersion)return draft;
    }catch{/* Live input remains visible; write gate below reports storage failure. */}return fallback;
  });
  const[busy,setBusy]=useState(false),[failure,setFailure]=useState<ManagementClientError|null>(null),inFlight=useRef(false);
  async function resolve(){const p=initial.pending;if(!p||inFlight.current)return;inFlight.current=true;setBusy(true);setFailure(null);
    try{const receipt=await api.resolveProjectRecord(item.workspaceId,item.id,p);try{localStorage.removeItem(`aurora.project-pending.${item.workspaceId}.${item.id}.${p.operationId}`);/* Retired ordinary input remains historical; only its stable pending is resolved. */}catch{/* Original result remains durable; leave unreadable local state untouched. */}signalPending();onSaved(receipt);}
    catch(e){setFailure(e instanceof ManagementClientError?e:new ManagementClientError('OUTCOME_UNKNOWN'));}finally{inFlight.current=false;setBusy(false);}
  }
  return <Dialog title="原Project记录 · 历史核对" busy={busy} onClose={onClose}><div className="dialog-body"><p>Project模块已退役，原请求与输入保留。这里只读取原操作结果，不继续编辑或发送新请求。</p><dl className="task-exact-meta">{(['name','dueDate','note','content','reason'] as const).filter(k=>initial.fields[k]).map(k=><div key={k}><dt>{{name:'原节点名称',dueDate:'原节点日期',note:'原节点说明',content:'原约定正文',reason:'原修改说明'}[k]}</dt><dd className="body-copy">{initial.fields[k]}</dd></div>)}</dl>{failure&&<p role="alert">{errorText[failure.code]??failure.code}</p>}{initial.pending&&<button className="btn secondary" disabled={busy} onClick={()=>{void resolve();}}>核对原操作结果</button>}</div></Dialog>;
}

function ProjectRecordReader({workspaceId,projectId,recordId,version,onClose}:{workspaceId:string;projectId:string;recordId:string;version:number|undefined;onClose():void}){
  const[history,setHistory]=useState<ProjectRecordHistory|null>(null),[error,setError]=useState<ManagementClientError|null>(null),[selected,setSelected]=useState<number|undefined>(version),[reload,setReload]=useState(0);
  useEffect(()=>{const abort=new AbortController();let active=true;void api.projectHistory(workspaceId,projectId,recordId,abort.signal).then(v=>{if(active){setHistory(v);setError(null);}}).catch(e=>{if(active&&e.code!=='ABORTED')setError(e);});return()=>{active=false;abort.abort();};},[workspaceId,projectId,recordId,reload]);
  const r=selected===undefined?null:history?.versions.find(r=>r.version===selected);
  return <Dialog drawer title={selected?`${history?.versions[0]?.kind==='milestone'?'节点':'项目约定'} · 准确 v${selected}`:history?.versions[0]?.kind==='milestone'?'节点 · 全部版本':history?'项目约定 · 版本历史':'项目记录版本历史'} onClose={onClose}><div className="dialog-body project-version-reader">
    {error&&<div className="callout warning"><p>准确记录暂不可读，没有换用其他版本。</p><button className="btn secondary small" onClick={()=>setReload(n=>n+1)}>重试准确读取</button></div>}
    {!history&&!error&&<p>正在读取准确版本…</p>}
    {history&&selected===undefined&&<nav className="project-version-rows" aria-label="项目记录版本">{history.versions.map(v=><button className="project-version-row" aria-label={`查看 v${v.version}`} key={v.version} onClick={()=>setSelected(v.version)}><span><strong><span>v{v.version}</span> · {v.kind==='milestone'?v.name:v.content?'保存约定':'明确清空'}</strong><small>{recordTime(v.recordedAt)} · {v.actor.name} · {v.reason??'未附修改说明'}</small></span><span aria-hidden="true">›</span></button>)}</nav>}
    {history&&selected!==undefined&&<><button className="text-link small" onClick={()=>setSelected(undefined)}>返回版本记录</button>{r?<><p className="badge subtle">{r.kind==='milestone'?states[r.state!]:'共用约定'} · v{r.version} · 第 {r.round} 轮</p><h3>{r.name||'约定正文'}</h3>{r.dueDate&&<p>节点日期 {r.dueDate}</p>}<p className="body-copy">{r.content||'此版本正文为空，未回退其他版本。'}</p><p className="record-meta">{r.actor.name} · {recordTime(r.recordedAt)}</p><p>{r.reason??'未附修改说明'}</p><small className="muted">准确身份 {r.id} · 不代表协作者接受或云端发布。</small>{r.kind==='agreement'&&<BriefAgreementUsageView record={r}/>}</>:<p className="callout warning">所选准确版本缺失；原定位保留，没有切换最新版。</p>}</>}
  </div></Dialog>;

}
