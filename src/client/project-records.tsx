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
export function ProjectRecordSections({control:c}:{control:Controller}){
  const v=c.view;const fail=<div className="card-body callout warning"><p>{c.error?'此区内容与数量暂不可得；其他可读内容继续保留。':'正在读取项目记录…'}</p><button className="btn secondary small" onClick={c.retry}>重试项目记录</button></div>;
  return <>{c.saving&&<p role="status" className="small muted">正在记录节点进展…</p>}{c.stale&&<p className="callout warning" role="status">正在核对完整项目记录，已保存的准确记录继续显示；更新前暂停新的写入。<button className="btn quiet small" onClick={c.retry}>重试项目记录</button></p>}{c.notice&&<p role="status" className="notice-toast">{c.notice}</p>}<Disclosure id="project-milestones" title="关键节点" subtitle="人工确认进展，保留更正与取消记录" count={v&&!c.error?`${v.milestones.length} 个`:'数量暂不可得'}>{!v||c.error?fail:<><div className="project-record-toolbar"><p>由你判断节点进展，任务完成比例仅供参考。</p>{c.canNew&&<button className="btn secondary small" disabled={!c.writable} onClick={()=>c.open({action:'create_node'})}>添加节点</button>}</div>{v.milestones.length?v.milestones.map(r=><article className="project-node" key={r.id} data-record-id={r.id}><div className="record-head"><span className={`badge ${r.state==='done'?'node-done':r.state==='pending'?'node-pending':'record-gray'}`}>{states[r.state!]}</span><span>v{r.version}</span><span>{r.dueDate?.replaceAll('-','/')??'未指定日期'}</span></div><button className="record-copy decision-copy" onClick={()=>c.read(r.id,r.version)}>{r.name}</button>{r.content&&<p className="body-copy small">{r.content}</p>}<p className="record-meta">{r.actor.name} · {recordTime(r.recordedAt)}</p><div className="record-actions">{r.state!=='cancelled'&&<button className="btn secondary small" disabled={!c.writable} onClick={()=>c.open({action:r.state==='done'?'uncomplete_node':'complete_node',record:r})}>{r.state==='done'?'恢复未完成':'标记完成'}</button>}{r.state!=='cancelled'&&<button className="btn quiet small" disabled={!c.writable} onClick={()=>c.open({action:r.state==='done'?'uncomplete_node':'complete_node',record:r,immediate:false})}>{r.state==='done'?'恢复并补充说明':'完成并补充说明'}</button>}<button className="btn quiet small" disabled={!c.writable} onClick={()=>c.open({action:r.state==='pending'&&c.canNew?'edit_node':'correct_node',record:r})}>{r.state==='pending'&&c.canNew?'编辑计划':'留痕更正'}</button>{r.state==='cancelled'?c.canNew&&<button className="btn quiet small" disabled={!c.writable} onClick={()=>c.open({action:'restore_node',record:r})}>恢复节点</button>:<button className="btn quiet small" disabled={!c.writable} onClick={()=>c.open({action:'cancel_node',record:r})}>取消节点</button>}<button className="btn quiet small" onClick={()=>c.read(r.id)}>版本记录</button></div></article>):<Empty title="尚未设置节点">节点可选，不影响任务推进。</Empty>}</>}</Disclosure>
    <Disclosure id="project-deliveries" title="已接收成果" subtitle="查看任务原始交付，验收仍在对应任务内" count="暂不可得"><div className="card-body small muted">交付接收尚未开放；此处只会聚合原任务已实际接收的准确交付。</div></Disclosure>
    <Disclosure id="project-agreement" title="共用约定" subtitle={v?.agreement?'本地保存，旧任务保留原引用':'可选 · 建议模板不会自动生效'} count={v&&!c.error?v.agreement?`v${v.agreement.version}`:'未设置':'版本暂不可得'}>{!v||c.error?fail:<><div className="project-record-toolbar"><p>项目本地参考，保存不代表协作者接受或云端发布。</p><div>{v.agreement&&<button className="btn quiet small" onClick={()=>c.read(v.agreement!.id)}>版本记录</button>}{c.canNew&&<button className="btn secondary small" disabled={!c.writable} onClick={()=>c.open({action:'save_agreement',...(v.agreement?{record:v.agreement}:{})})}>{v.agreement?'修订约定':'设置约定'}</button>}</div></div>{v.agreement?<article className="project-node"><button className="text-link small" onClick={()=>c.read(v.agreement!.id,v.agreement!.version)}>约定 v{v.agreement.version}</button><span className="badge subtle">本地已保存</span><p className="body-copy">{v.agreement.content||'此版本已明确清空约定，不回退旧版或模板。'}</p><p className="record-meta">{v.agreement.actor.name} · {recordTime(v.agreement.recordedAt)}</p>{v.agreement.reason&&<p className="small muted">修订说明：{v.agreement.reason}</p>}<BriefAgreementUsageView record={v.agreement}/></article>:<Empty title="尚未设置项目约定">约定可选。{c.canNew&&<button className="btn secondary small" disabled={!c.writable} onClick={()=>c.open({action:'save_agreement',useTemplate:true})}>从建议模板起草</button>}</Empty>}</>}</Disclosure></>;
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
  const[fields,setFields]=useState(initial.fields),[revision,setRevision]=useState(initial.revision),[version,setVersion]=useState(initial.recordVersion),[sourceKey,setSourceKey]=useState(initial.sourceKey);
  const[pending,setPending]=useState(initial.pending),[unknown,setUnknown]=useState(!!initial.pending),[busy,setBusy]=useState(false),[failure,setFailure]=useState<ManagementClientError|null>(null),[draftFailed,setDraftFailed]=useState(false);
  const[comparison,setComparison]=useState<ProjectRecordsView|null>(null);
  const action=initial.action,agreement=action==='save_agreement',contentAction=['create_node','edit_node','correct_node'].includes(action),priorRound=initial.round!==item.round,blocked=newWork(action)&&!canNew;
  const snapshot=(p:Payload|null):Draft=>({...initial,fields,revision,recordVersion:version,sourceKey,pending:p});
  function persist(p=pending){const ordinary=savePreference(sourceKey,snapshot(p)),stable=p?savePreference(`aurora.project-pending.${item.workspaceId}.${item.id}.${p.operationId}`,snapshot(p)):true;setDraftFailed(!ordinary||!stable);if(p)signalPending();return ordinary&&stable;}
  function clearPending(p:Payload){try{localStorage.removeItem(`aurora.project-pending.${item.workspaceId}.${item.id}.${p.operationId}`);}catch{/* Preserve pending on storage failure. */}signalPending();}
  useEffect(()=>{persist();},[fields,revision,version,sourceKey]);
  async function submit(e?:FormEvent<HTMLFormElement>){e?.preventDefault();if(busy||!unknown&&(priorRound||blocked))return;
    const p=pending??{workspaceId:item.workspaceId,operationId:crypto.randomUUID(),expectedRevision:revision,expectedRound:initial.round,action};
    if(!unknown){if(agreement)Object.assign(p,{expectedVersion:version,content:fields.content});else{if(action!=='create_node')Object.assign(p,{recordId:initial.recordId,expectedVersion:version});if(contentAction)Object.assign(p,{name:fields.name,dueDate:fields.dueDate||null,note:fields.note});}if(fields.reason.trim())p.reason=fields.reason;if(!persist(p))return;setPending(p);}
    setBusy(true);setFailure(null);
    try{const receipt=unknown?await api.resolveProjectRecord(item.workspaceId,item.id,p):await api.writeProjectRecord(item.workspaceId,item.id,p);clearPending(p);try{localStorage.removeItem(sourceKey);}catch{/* Business receipt remains authority. */}onSaved(receipt);}
    catch(e){const error=e instanceof ManagementClientError?e:new ManagementClientError('OUTCOME_UNKNOWN'),unresolved=error.code==='OUTCOME_UNKNOWN'||unknown&&!error.knownUnapplied;setFailure(error);setUnknown(unresolved);if(unresolved){setPending(p);persist(p);}else{clearPending(p);setPending(null);savePreference(sourceKey,snapshot(null));}}
    finally{setBusy(false);}
  }
  async function compare(){setBusy(true);try{setComparison(await api.projectRecords(item.workspaceId,item.id));onContextChanged();}catch(e){setFailure(e as ManagementClientError);}finally{setBusy(false);}}
  const started = useRef(false);
  const immediate = ['complete_node','uncomplete_node'].includes(action) && req.immediate !== false && !req.recovery && !initial.pending && !initial.fields.reason.trim();
  useEffect(() => {
    if (!immediate || started.current) return;
    started.current = true; void submit();
  }, []);
  if (immediate && !failure && !unknown && !draftFailed && !priorRound) return null;
  const requiredReason=['correct_node','cancel_node','restore_node'].includes(action),target=comparison&&(agreement?comparison.agreement:comparison.milestones.find(r=>r.id===initial.recordId));
  const title=agreement?'编辑项目共用约定':action==='create_node'?'添加关键节点':action==='edit_node'?'编辑关键节点':action==='correct_node'?'更正既有节点':action==='complete_node'?'确认节点完成':action==='uncomplete_node'?'恢复未完成':action==='cancel_node'?'取消这个节点':'恢复节点计划';
  const label=agreement?'保存约定新版本':action==='create_node'?'保存节点':action==='edit_node'?'保存节点新版本':action==='correct_node'?'保存节点更正':'确认记录';
  function field(k:keyof Fields,name:string,rows=0,required=false){return <label className="field"><span>{name}{!required&&<small>可选</small>}</span>{rows?<textarea name={k} rows={rows} maxLength={k==='reason'?5000:20000} required={required} value={fields[k]} onChange={e=>setFields(v=>({...v,[k]:e.target.value}))}/>:<input name={k} type={k==='dueDate'?'date':'text'} maxLength={200} required={required} value={fields[k]} onChange={e=>setFields(v=>({...v,[k]:e.target.value}))}/>}</label>;}
  return <Dialog title={title} wide={agreement||contentAction} busy={busy} onClose={onClose} description={agreement?'修订为项目本地准确版本，不自动发送、发布或改变旧任务引用。':'节点由你判断；原文和变更记录继续保留，任务状态不自动改变。'}><form onSubmit={e=>{void submit(e);}}><div className="dialog-body">
    {priorRound&&<p className="callout warning">原稿属于第 {initial.round} 轮。{unknown?'只核对原操作。':'原输入保留，请从当前轮重新打开。'}</p>}{blocked&&!unknown&&<p className="callout warning">新工作需 Project 和 Case 可核未结束；原草稿继续保留。</p>}
    {failure&&<div className="callout warning" role="alert"><p>{errorText[unknown?'OUTCOME_UNKNOWN':failure.code]??'未能保存，原稿保留。'}</p>{!unknown&&['REVISION_CONFLICT','PARENT_CLOSED','INVALID_STATE'].includes(failure.code)&&<button type="button" className="btn secondary small" onClick={()=>{void compare();}}>读取当前基准与差异</button>}</div>}
    {comparison&&<div className="record-conflict"><h3>当前已保存的基准</h3><p>第 {comparison.item.round} 轮 · 修订 {comparison.item.revision}；你的输入在下方保留。</p>{target?<><p className="body-copy">{target.name}</p><p className="body-copy">{target.content||'正文为空'}</p><p>v{target.version} · {target.state?states[target.state]:'约定'} · {target.dueDate??'未指定日期'}</p></>:<p>未找到原记录或尚无约定。</p>}{comparison.item.round===initial.round&&(!newWork(action)||canNew)&&(!initial.recordId||target)&&<button type="button" className="btn secondary small" onClick={()=>{setRevision(comparison.item.revision);setVersion(target?.version??0);setSourceKey(sourceKey.replace(/\.v\d+\./u,`.v${target?.version??0}.`));setComparison(null);setFailure(null);}}>已核对，继续使用我的稿件</button>}</div>}
    {draftFailed&&<p role="alert" className="callout warning">设备存储未能保全草稿或原操作；请复制输入并恢复存储。未发出新的保存。</p>}
    <fieldset disabled={busy||unknown}>{contentAction&&<>{field('name','节点名称',0,true)}{field('dueDate','节点日期')}{field('note','节点说明',3)}</>}{agreement&&<>{field('content','共用约定',7)}<p className="form-hint">空文本表示明确清空，旧版本保留；模板仅是草稿。</p><button type="button" className="btn secondary small" onClick={()=>setFields(v=>({...v,content:template}))}>从建议模板准备草稿</button></>}{!agreement&&!contentAction&&<p>{initial.fields.name}</p>}{field('reason',requiredReason?'原因':agreement?'本次修改说明':'修改说明',3,requiredReason)}<p className="form-hint">暂无可选的正式任务或准确交付依据；可以先记录文本。</p></fieldset>
  </div><footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>{unknown?'稍后核对':'取消'}</button><button type="submit" className="btn primary" disabled={busy||!unknown&&(priorRound||blocked)}>{busy?'正在保存…':unknown?'核对原操作':label}</button></footer></form></Dialog>;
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
