import {Writing} from './six-writing.tsx';
import {MaterialPicker,MaterialReferences} from './material-sources.tsx';
import type {MaterialSelection} from '../shared/material-contracts.ts';
import {materialSelections} from './material-api.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {createDeliveryClient} from './delivery-api.ts';
import type {DeliverySummary} from '../shared/delivery-contracts.ts';
import {createCasePlanningClient} from './case-planning-api.ts';
import {createTaskClient} from './task-api.ts';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { CaseRoot } from '../shared/root-contracts.ts';
import type {CasePlanningRecord,CasePlanningAction,CasePlanningHistory,CasePlanningReceipt,CasePlanningView,CasePlanningInput} from '../shared/case-planning-contracts.ts';
import { ManagementClientError } from './management-api.ts';
import { recordTime } from './case-records.tsx';
import { Dialog, Panel, errorText, savePreference } from './ui.tsx';

const planning=createCasePlanningClient();
const api={casePlanRecords:planning.view,projectHistory:planning.history,writeCasePlanningRecord:(_w:string,c:string,p:Payload)=>planning.write(c,p as unknown as Omit<CasePlanningInput,'caseId'>),resolveCasePlanningRecord:(_w:string,c:string,p:Payload)=>planning.resolve(c,p as unknown as Omit<CasePlanningInput,'caseId'>)};
const template = '共同范围：以已确认的Case预期交付为准，有变化先核对再交接。\n资料口径：引用准确版本，区分已知事实、假设与未知。\n交付方式：保留来源、适用限制和未完成事项。\n任务安排：每项工作以各自说明书和验收标准为准。';
const states = { pending:'待核对',done:'已人工确认完成',cancelled:'已取消' };
type Fields = { name:string;dueDate:string;note:string;content:string;reason:string;basis:string };
type Payload = Record<string,unknown> & {operationId:string};
type Draft = {materials?:MaterialSelection[];version:1;workspaceId:string;caseId:string;action:CasePlanningAction;recordId:string|null;recordVersion:number;revision:number;round:number;fields:Fields;baseFields?:Fields;readError?:true;editorId?:string;sourceKey:string;pending:Payload|null};
type Request = {proposal?:import('./assistant-destinations.ts').Preparation;action:CasePlanningAction;record?:CasePlanningRecord;useTemplate?:boolean;immediate?:boolean;recovery?:Draft};
const actions:CasePlanningAction[]=['create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node','save_agreement'];
const newWork=(action:CasePlanningAction)=>['create_node','edit_node','restore_node','save_agreement'].includes(action);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function parseDraft(v:unknown,w:string):Draft|null{
  if(!object(v)||v.version!==1||v.workspaceId!==w||!uuid(v.caseId)||!actions.includes(v.action as CasePlanningAction)
    ||!(v.recordId===null||uuid(v.recordId))||![v.recordVersion,v.revision,v.round].every(n=>Number.isSafeInteger(n)&&Number(n)>=0)
    ||!object(v.fields)||!['name','dueDate','note','content','reason','basis'].every(k=>typeof (v.fields as Record<string,unknown>)[k]==='string')
    ||v.baseFields!==undefined&&(!object(v.baseFields)||!['name','dueDate','note','content','reason','basis'].every(k=>typeof (v.baseFields as Record<string,unknown>)[k]==='string'))
    ||v.editorId!==undefined&&!uuid(v.editorId)
    ||typeof v.sourceKey!=='string'||!v.sourceKey.startsWith(`aurora.case-plan-draft.${w}.${v.caseId}.`))return null;
  if(v.materials!==undefined&&!materialSelections(v.materials,w))return null;
  if(object(v.pending)&&v.pending.materials!==undefined&&(!materialSelections(v.pending.materials,w)||canonicalJson(v.pending.materials)!==canonicalJson(v.materials??[])))return null;
  if(v.pending!==null&&(!object(v.pending)||!uuid(v.pending.operationId)||v.pending.workspaceId!==w||v.pending.action!==v.action
    ||v.pending.expectedRevision!==v.revision||v.pending.expectedRound!==v.round
    ||(v.action!=='create_node'&&v.action!=='save_agreement'&&(v.pending.recordId!==v.recordId||v.pending.expectedVersion!==v.recordVersion))))return null;
  return v as Draft;
}
function pendingDrafts(w:string){
  const drafts:Draft[]=[];let unavailable=false;
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(`aurora.case-plan-pending.${w}.`))continue;
    try{const d=parseDraft(JSON.parse(localStorage.getItem(key)??'null'),w);if(!d?.pending||key!==`aurora.case-plan-pending.${w}.${d.caseId}.${d.pending.operationId}`){unavailable=true;continue;}drafts.push(d);}catch{unavailable=true;}
  }}catch{unavailable=true;}return{drafts,unavailable};
}
const signalPending=()=>window.dispatchEvent(new Event('aurora-case-plan-pending'));
export function CasePlanningPendingRecovery({workspaceId,navigate}:{workspaceId:string;navigate(path:string):void}){
  const[,refresh]=useState(0);useEffect(()=>{const change=()=>refresh(n=>n+1);window.addEventListener('storage',change);window.addEventListener('aurora-case-plan-pending',change);return()=>{window.removeEventListener('storage',change);window.removeEventListener('aurora-case-plan-pending',change);};},[]);
  const saved=pendingDrafts(workspaceId);return <>{saved.unavailable&&<p role="alert" className="callout warning">部分Case待核信息暂不可读，请保留设备存储；未自动重放。</p>}{!!saved.drafts.length&&<section className="callout warning" aria-label="待核Case记录"><p>有 {saved.drafts.length} 项节点或约定保存结果待核对。</p><ul>{saved.drafts.map(d=><li key={d.pending!.operationId}><button className="text-link" onClick={()=>navigate(`/cases/${d.caseId}?casePlanRecovery=${d.pending!.operationId}&open=${crypto.randomUUID()}`)}>核对Case记录 · {d.fields.name||'共同约定'}</button></li>)}</ul></section>}</>;
}
export function useCasePlanningUI(item:CaseRoot|null,changed:()=>void,recoveryKey:string){
  const[view,setView]=useState<CasePlanningView|null>(null),[error,setError]=useState<ManagementClientError|null>(null),[reload,setReload]=useState(0);
  const[request,setRequest]=useState<Request|null>(null),[reader,setReader]=useState<{id:string;version?:number}|null>(null);
  const[notice,setNotice]=useState(''),lastRecovery=useRef('');
  const[committed,setCommitted]=useState<CaseRoot|null>(null);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{if(!item)return;let active=true;const abort=new AbortController();void api.casePlanRecords(item.workspaceId,item.id,abort.signal).then(v=>{if(active){setView(v);setError(null);}}).catch(e=>{if(active&&e.code!=='ABORTED')setError(e);});return()=>{active=false;abort.abort();};},[item?.id,item?.revision,reload]);
  useEffect(()=>{if(!item||!recoveryKey||lastRecovery.current===recoveryKey)return;const op=new URLSearchParams(recoveryKey).get('casePlanRecovery');if(!op)return;const d=pendingDrafts(item.workspaceId).drafts.find(d=>d.caseId===item.id&&d.pending?.operationId===op);if(d){lastRecovery.current=recoveryKey;setRequest({action:d.action,recovery:d});}},[item?.id,recoveryKey]);
  useEffect(()=>{if(!item)return;const query=new URLSearchParams(recoveryKey),id=query.get('casePlanRecord'),version=Number(query.get('version'));if(id&&uuid(id)&&Number.isSafeInteger(version)&&version>0){setRequest(null);setReader({id,version});}},[item?.id,recoveryKey]);
  const current = [item, view?.item, committed].reduce<CaseRoot | null>((latest, root) =>
    root && root.id === item?.id && root.workspaceId === item.workspaceId && (!latest || root.revision > latest.revision) ? root : latest, null);
  const stale = !!current && !!view && view.item.revision < current.revision;
  const quickSaving = false;
  const writable = !!view && !error && !stale && !quickSaving;
  function acceptReceipt(receipt: CasePlanningReceipt) {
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
    close(); setReload(n => n + 1); changed(); setNotice('Case记录已实际保存。');
  }
  const canNew=writable&&!!current&&current.status!=='closed';
  const open=(req:Request)=>{setReader(null);setRequest(req);};
  function close(){setRequest(null);setReader(null);}
  const dialogs=current&&<>{request&&<CasePlanningForm key={`${request.action}.${request.record?.id??request.recovery?.pending?.operationId??'new'}`} item={current} request={request} canNew={canNew} onClose={close} onContextChanged={()=>{setReload(n=>n+1);changed();}} onSaved={acceptReceipt}/>}{reader&&<CasePlanningReader workspaceId={current.workspaceId} caseId={current.id} recordId={reader.id} version={reader.version} onClose={close}/>}</>;
  return {view,error,current,canNew,writable,stale,saving:quickSaving,open,read:(id:string,version?:number)=>setReader(version===undefined?{id}:{id,version}),retry:()=>setReload(n=>n+1),dialogs,notice};
}
type Controller=ReturnType<typeof useCasePlanningUI>;
export function CasePlanningSections({control:c,navigate,section}:{section?:string;control:Controller;navigate(path:string):void}){
 const v=c.view,a=v?.agreement;return <>{c.notice&&<p role="status" className="notice-toast">{c.notice}</p>}{c.stale&&<p role="status" className="callout warning">已保存的准确记录继续显示，正在核对完整Case基准；更新前暂停新写入。<button onClick={c.retry}>重试记录</button></p>}{!v||c.error?<div className="callout warning" role={c.error?'alert':'status'}><p>{c.error?'Case约定与节点暂不可读，原记录和其他区保留。':'正在读取Case约定与节点…'}</p><button className="btn secondary small" onClick={c.retry}>重试Case记录</button></div>:<div className="case-planning-grid" data-section={section}><div className="stack"><Panel title={<>共同约定 {a&&<small>v{a.version}</small>}</>} action={c.canNew&&<button className="btn secondary small" disabled={!c.writable} onClick={()=>c.open({action:'save_agreement',...(a?{record:a}:{})})}>{a?'修订约定':'补充约定'}</button>}><div className="card-body"><p className="body-copy">{a?a.content||'此准确版已明确清空，旧版本保留。':'尚未保存共同约定，可以先推进任务。'}</p></div><p className="case-plan-boundary">已有Task的准确约定参考保持原版本；新版不代表重新交接或对方已采用。</p></Panel><section className="stack"><h2>约定历史</h2>{a?<div className="card case-plan-history"><button onClick={()=>c.read(a.id)}>全部准确版本</button><button onClick={()=>c.read(a.id,a.version)}>v{a.version} · {recordTime(a.recordedAt)}</button></div>:<p className="small muted">暂无当前Case约定保存版。</p>}</section>{v.agreementSources.length>0&&<Panel title="原Project约定来源"><div className="card-body"><p className="small muted">多个不同来源保留各自准确版本，未替你选择当前Case约定。</p>{v.agreementSources.map(r=><article key={r.id} className="case-plan-source"><strong>{v.legacyProjects.find(p=>p.id===r.sourceProjectId)?.name??'原来源'} · v{r.version}</strong><p className="body-copy small">{r.content||'此来源已明确清空'}</p><button className="text-link small" onClick={()=>c.read(r.id,r.version)}>阅读准确来源版</button></article>)}</div></Panel>}{v.legacyProjects.length>0&&<details className="card case-plan-sources"><summary>原Project历史来源 · {v.legacyProjects.length}</summary>{v.legacyProjects.map(p=><article key={p.id}><button className="text-link" onClick={()=>navigate(`/projects/${p.id}`)}>{p.name} · {p.code}</button><p className="small muted">原负责人 {p.owner?.name??'待指定'} · {p.status==='closed'?'原Project已结束':'原Project当时未结束'} · 历史只读</p><p className="body-copy small">{p.scope} {p.expectedDelivery}</p></article>)}</details>}</div><aside className="stack"><div className="section-heading"><h2>关键节点</h2>{c.canNew&&<button className="btn secondary small" disabled={!c.writable} onClick={()=>c.open({action:'create_node'})}>添加节点</button>}</div><div className="card case-plan-nodes">{v.milestones.length?v.milestones.map(r=><article key={r.id} data-record-id={r.id}><button className="record-copy" onClick={()=>c.read(r.id,r.version)}>{r.name}</button><p className="small muted">{r.dueDate??'未指定日期'} · {states[r.state!]}</p>{r.sourceProjectId&&<p className="small muted">原来源 {v.legacyProjects.find(p=>p.id===r.sourceProjectId)?.name??r.sourceProjectId} · {r.origin?'原Project记录':'后续Case记录'}</p>}<p className="body-copy small">{r.content||'节点由人工核对，不按任务比例自动完成。'}</p><div className="record-actions">{r.state!=='cancelled'&&<button className="text-link small" disabled={!c.writable} onClick={()=>c.open({action:r.state==='done'?'uncomplete_node':'complete_node',record:r,immediate:false})}>{r.state==='done'?'恢复待核对':'记录节点完成'}</button>}<details><summary>更多节点操作</summary><button className="text-link small" disabled={!c.writable} onClick={()=>c.open({action:r.state==='pending'&&c.canNew?'edit_node':'correct_node',record:r})}>{r.state==='pending'&&c.canNew?'编辑计划':'留痕更正'}</button>{r.state==='cancelled'?c.canNew&&<button className="text-link small" disabled={!c.writable} onClick={()=>c.open({action:'restore_node',record:r})}>恢复节点计划</button>:<button className="text-link small" disabled={!c.writable} onClick={()=>c.open({action:'cancel_node',record:r})}>取消节点</button>}<button className="text-link small" onClick={()=>c.read(r.id)}>节点版本与依据</button></details></div></article>):<div className="card-body small muted">尚未设置节点；不影响任务推进。</div>}</div></aside></div>}</>;
}
function CasePlanningForm({item,request:req,canNew,onClose,onSaved,onContextChanged}:{item:CaseRoot;request:Request;canNew:boolean;onClose():void;onSaved(receipt:CasePlanningReceipt):void;onContextChanged():void}){
  const editorId=useRef(crypto.randomUUID());
  const[initial]=useState<Draft>(()=>{
    if(req.recovery)return req.recovery;
    const r=req.record,sourceKey=`aurora.case-plan-draft.${item.workspaceId}.${item.id}.${req.action}.${r?.id??'new'}.v${r?.version??0}.round${item.round}${req.proposal?'.pi.'+req.proposal.id:''}`;
    const fallback:Draft={version:1,workspaceId:item.workspaceId,caseId:item.id,action:req.action,recordId:r?.id??null,recordVersion:r?.version??0,revision:item.revision,round:item.round,sourceKey,pending:null,...(r?.materials?.length?{materials:r.materials.map(m=>({reference:m.reference,range:m.range}))}:{}),
      fields:{name:req.proposal?.title??r?.name??'',dueDate:r?.dueDate??'',note:req.proposal?.text??r?.content??'',content:req.proposal?.text??(req.useTemplate?template:r?.content??''),reason:'',basis:''}};
    try{const pending=pendingDrafts(item.workspaceId).drafts.find(d=>d.caseId===item.id&&d.action===req.action&&d.recordId===fallback.recordId);if(pending)return pending;
      const raw=localStorage.getItem(sourceKey);if(raw!==null){const draft=parseDraft(JSON.parse(raw),item.workspaceId);if(draft&&draft.caseId===item.id&&draft.action===req.action&&draft.recordId===fallback.recordId&&draft.round===item.round&&draft.recordVersion===fallback.recordVersion)return draft;return {...fallback,readError:true};}
    }catch{return {...fallback,readError:true};}return fallback;
  });
  const [basisDeliveries,setBasisDeliveries]=useState<{taskName:string;delivery:DeliverySummary}[]>([]),[deliveryBasisFailed,setDeliveryBasisFailed]=useState(false);useEffect(()=>{const a=new AbortController();void createDeliveryClient().caseFacts(item.workspaceId,item.id,a.signal).then(x=>{if(a.signal.aborted)return;setBasisDeliveries(x.items.filter(r=>r.relation==='primary'&&r.state==='ready').flatMap(r=>(r.deliveries??[]).map(delivery=>({taskName:r.task.name,delivery}))));setDeliveryBasisFailed(x.items.some(r=>r.relation==='primary'&&r.state==='unavailable'));}).catch(()=>{if(!a.signal.aborted)setDeliveryBasisFailed(true);});return()=>a.abort();},[item.workspaceId,item.id]);
  const [basisTasks,setBasisTasks]=useState<import('../shared/root-contracts.ts').TaskRoot[]>([]);useEffect(()=>{const abort=new AbortController();void createTaskClient().directory(abort.signal).then(d=>setBasisTasks(d.tasks.map(t=>t.item).filter(t=>t.caseId===item.id))).catch(()=>{});return()=>abort.abort();},[item.id]);
  const[materials,setMaterials]=useState<MaterialSelection[]>(initial.materials??[]);
  const[baseFields,setBaseFields]=useState(initial.baseFields??initial.fields);const[fields,setFields]=useState(initial.fields),[revision,setRevision]=useState(initial.revision),[version,setVersion]=useState(initial.recordVersion),[sourceKey,setSourceKey]=useState(initial.sourceKey);
  const[pending,setPending]=useState(initial.pending),[unknown,setUnknown]=useState(!!initial.pending),[busy,setBusy]=useState(false),[failure,setFailure]=useState<ManagementClientError|null>(null),[draftFailed,setDraftFailed]=useState(false);
  const[comparison,setComparison]=useState<CasePlanningView|null>(null);
  const action=initial.action,agreement=action==='save_agreement',contentAction=['create_node','edit_node','correct_node'].includes(action),priorRound=initial.round!==item.round,blocked=newWork(action)&&!canNew;
  const operationOwner=useRef<string|undefined>(initial.pending?initial.editorId:undefined);
  const snapshot=(p:Payload|null,ownerId:string|undefined=editorId.current):Draft=>({...initial,fields,materials,baseFields,editorId:ownerId,revision,recordVersion:version,sourceKey,pending:p});
  function ownOrdinary(p:Payload|null):boolean{try{const raw=localStorage.getItem(sourceKey);if(raw!==null){const saved=parseDraft(JSON.parse(raw),item.workspaceId);if(!saved)return false;if(saved.editorId!==editorId.current)return true;}return savePreference(sourceKey,snapshot(p));}catch{return false;}}
  function retainRejected(p:Payload):boolean{try{const raw=localStorage.getItem(sourceKey),saved=raw?parseDraft(JSON.parse(raw),item.workspaceId):null;if(raw&&!saved)return false;if(saved&&(saved.editorId!==operationOwner.current||saved.pending?.operationId!==p.operationId))return true;return savePreference(sourceKey,snapshot(null));}catch{return false;}}
  function clearOwnOrdinary(){try{const raw=localStorage.getItem(sourceKey),saved=raw?parseDraft(JSON.parse(raw),item.workspaceId):null;if(operationOwner.current&&saved?.editorId===operationOwner.current)localStorage.removeItem(sourceKey);}catch{/* Unreadable or another editor's original stays untouched. */}}
  function persist(p:Payload){if(initial.readError){setDraftFailed(true);return false;}const ordinary=ownOrdinary(p),stable=savePreference(`aurora.case-plan-pending.${item.workspaceId}.${item.id}.${p.operationId}`,snapshot(p,operationOwner.current));setDraftFailed(!ordinary||!stable);signalPending();return ordinary&&stable;}
  function clearPending(p:Payload){try{localStorage.removeItem(`aurora.case-plan-pending.${item.workspaceId}.${item.id}.${p.operationId}`);}catch{/* Preserve pending on storage failure. */}signalPending();}
  useEffect(()=>{if(pending)return;if(initial.readError){setDraftFailed(true);return;}setDraftFailed(!savePreference(sourceKey,snapshot(null)));},[fields,materials,baseFields,revision,version,sourceKey]);
  const inFlight=useRef(false);
  async function submit(e?:FormEvent<HTMLFormElement>){e?.preventDefault();if(inFlight.current||busy||!unknown&&(priorRound||blocked))return;
    const p=pending??{workspaceId:item.workspaceId,operationId:crypto.randomUUID(),expectedRevision:revision,expectedRound:initial.round,action};
    if(!unknown){if(agreement||contentAction)p.materials=materials;if(agreement)Object.assign(p,{expectedVersion:version,content:fields.content});else{if(action!=='create_node')Object.assign(p,{recordId:initial.recordId,expectedVersion:version});if(contentAction)Object.assign(p,{name:fields.name,dueDate:fields.dueDate||null,note:fields.note});}if(!agreement&&fields.basis){if(fields.basis.startsWith('delivery:')){const [,taskId,deliveryId,n]=fields.basis.split(':');p.deliveryBasis={taskId,deliveryId,version:Number(n)};}else{const [taskId,revision]=fields.basis.split('@');p.taskBasis=fields.basis==='clear'?null:{taskId,revision:Number(revision)};}}if(fields.reason.trim())p.reason=fields.reason;operationOwner.current=editorId.current;if(!persist(p))return;setPending(p);}
    inFlight.current=true;setBusy(true);setFailure(null);
    try{const receipt=unknown?await api.resolveCasePlanningRecord(item.workspaceId,item.id,p):await api.writeCasePlanningRecord(item.workspaceId,item.id,p);clearPending(p);clearOwnOrdinary();onSaved(receipt);}
    catch(e){const error=e instanceof ManagementClientError?e:new ManagementClientError('OUTCOME_UNKNOWN'),unresolved=error.code==='OUTCOME_UNKNOWN'||unknown&&!error.knownUnapplied;setFailure(error);setUnknown(unresolved);if(unresolved){setPending(p);}else{clearPending(p);setPending(null);setDraftFailed(!retainRejected(p));}}
    finally{inFlight.current=false;setBusy(false);}
  }
  async function compare(){setBusy(true);try{setComparison(await api.casePlanRecords(item.workspaceId,item.id));onContextChanged();}catch(e){setFailure(e as ManagementClientError);}finally{setBusy(false);}}
  const requiredReason=['correct_node','cancel_node','restore_node'].includes(action),target=comparison&&(agreement?comparison.agreement:comparison.milestones.find(r=>r.id===initial.recordId));
  const title=agreement?'修订共同约定':action==='create_node'?'添加关键节点':action==='edit_node'?'编辑关键节点':action==='correct_node'?'更正既有节点':action==='complete_node'?'记录节点完成':action==='uncomplete_node'?'恢复待核对':action==='cancel_node'?'取消这个节点':'恢复节点计划';
  const label=agreement?'保存约定新版本':action==='create_node'?'保存节点':action==='edit_node'?'保存节点新版本':action==='correct_node'?'保存节点更正':'保存节点事实';
  function field(k:keyof Fields,name:string,rows=0,required=false){return <label className="field"><span>{name}{!required&&<small>可选</small>}</span>{rows?<textarea name={k} rows={rows} maxLength={k==='reason'?5000:20000} required={required} value={fields[k]} onChange={e=>setFields(v=>({...v,[k]:e.target.value}))}/>:<input name={k} type={k==='dueDate'?'date':'text'} maxLength={200} required={required} value={fields[k]} onChange={e=>setFields(v=>({...v,[k]:e.target.value}))}/>}</label>;}
  return <Dialog extra={(agreement||contentAction)&&<Writing disabled={busy||unknown||priorRound||blocked} fields={agreement?
  [['共同约定',fields.content,s=>setFields(v=>({...v,content:s}))]]:[['节点说明',fields.note,s=>setFields(v=>({...v,note:s}))]]}/>} title={title} wide={agreement} busy={busy} onClose={onClose} description={agreement?'修订为Case本地准确版本，不自动发送、发布或改变旧任务引用。':'节点由你判断；原文和变更记录继续保留，任务状态不自动改变。'}><form onSubmit={e=>{void submit(e);}}><div className={`dialog-body case-plan-form ${agreement?'case-plan-agreement-form':''}`}>
    {priorRound&&<p className="callout warning">原稿属于第 {initial.round} 轮。{unknown?'只核对原操作。':'原输入保留，请从当前轮重新打开。'}</p>}{blocked&&!unknown&&<p className="callout warning">新计划需Case可核未结束；原草稿继续保留。</p>}
    {failure&&<div className="callout warning" role="alert"><p>{errorText[unknown?'OUTCOME_UNKNOWN':failure.code]??'未能保存，原稿保留。'}</p>{!unknown&&['REVISION_CONFLICT','PARENT_CLOSED','INVALID_STATE'].includes(failure.code)&&<button type="button" className="btn secondary small" onClick={()=>{void compare();}}>读取当前基准与差异</button>}</div>}
    {comparison&&<div className="record-conflict"><h3>当前已保存的基准</h3><p>第 {comparison.item.round} 轮 · 修订 {comparison.item.revision}；你的输入在下方保留。</p>{target?<><p className="body-copy">{target.name}</p><p className="body-copy">{target.content||'正文为空'}</p><p>v{target.version} · {target.state?states[target.state]:'约定'} · {target.dueDate??'未指定日期'}</p></>:<p>未找到原记录或尚无约定。</p>}{comparison.item.round===initial.round&&(!newWork(action)||canNew)&&(!initial.recordId||target)&&<button type="button" className="btn secondary small" onClick={()=>{const fresh={...baseFields,name:target?.name??baseFields.name,dueDate:target?.dueDate??'',note:target?.content??'',content:target?.content??''};setFields(local=>Object.fromEntries(Object.keys(local).map(k=>[k,local[k as keyof Fields]===baseFields[k as keyof Fields]?fresh[k as keyof Fields]:local[k as keyof Fields]])) as Fields);setBaseFields(fresh);setRevision(comparison.item.revision);setVersion(target?.version??0);setSourceKey(sourceKey.replace(/\.v\d+\./u,`.v${target?.version??0}.`));setComparison(null);setFailure(null);}}>已核对，继续使用我的稿件</button>}</div>}
    {draftFailed&&<p role="alert" className="callout warning">设备存储未能保全草稿或原操作；请复制输入并恢复存储。未发出新的保存。</p>}
    <fieldset disabled={busy||unknown}>{contentAction&&<>{field('name','节点名称',0,true)}{field('dueDate','节点日期')}{field('note','节点说明',3)}</>}{agreement&&<>{field('content','共同约定',7)}<p className="form-hint">空文本表示明确清空，旧版本保留；模板仅是草稿。</p><button type="button" className="btn secondary small" onClick={()=>setFields(v=>({...v,content:template}))}>从建议模板准备草稿</button></>}{!agreement&&!contentAction&&<p>{initial.fields.name}</p>}{field('reason',requiredReason?'原因':agreement?'本次修改说明':'修改说明',3,requiredReason)}{!agreement&&<details><summary>关联核对依据 · 可选</summary><label className="field"><span>已保存任务／交付基准</span><select name="taskBasis" aria-label="已保存任务／交付基准" value={fields.basis} onChange={e=>setFields(v=>({...v,basis:e.target.value}))}><option value="">保留原依据；未选择时不自动引用</option><option value="clear">明确移除原依据</option>{basisDeliveries.map(({taskName,delivery:d})=><option key={d.id+':'+d.version} value={`delivery:${d.taskId}:${d.id}:${d.version}`}>{taskName} · {d.title} · 交付v{d.version}{d.supersededBy?'（历史已替换）':''}</option>)}{basisTasks.map(t=><option key={t.id} value={`${t.id}@${t.revision}`}>{t.name} · 管理基准r{t.revision}</option>)}</select></label><p className="form-hint">{deliveryBasisFailed?'交付依据部分暂不可读，原选择保留；未计为零。':'保留记录时的准确任务或交付基准。'}可选准确交付版；关联与节点完成均不表示交付通过或Task完成。</p></details>}{(agreement||contentAction)&&<fieldset className="record-ref-empty"><legend>准确材料依据 · 可选</legend><MaterialPicker workspaceId={item.workspaceId} selected={materials} known={req.record?.materials??[]} disabled={busy||unknown||draftFailed} onChange={setMaterials}/></fieldset>}</fieldset>
  </div><footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>{unknown?'稍后核对':'取消'}</button><button type="submit" className="btn primary" disabled={busy||!unknown&&(priorRound||blocked)}>{busy?'正在保存…':unknown?'核对原操作':label}</button></footer></form></Dialog>;
}
function CasePlanningReader({workspaceId,caseId,recordId,version,onClose}:{workspaceId:string;caseId:string;recordId:string;version:number|undefined;onClose():void}){
  const[history,setHistory]=useState<CasePlanningHistory|null>(null),[error,setError]=useState<ManagementClientError|null>(null),[selected,setSelected]=useState<number|undefined>(version),[reload,setReload]=useState(0);
  useEffect(()=>{const abort=new AbortController();let active=true;void api.projectHistory(workspaceId,caseId,recordId,abort.signal).then(v=>{if(active){setHistory(v);setError(null);}}).catch(e=>{if(active&&e.code!=='ABORTED')setError(e);});return()=>{active=false;abort.abort();};},[workspaceId,caseId,recordId,reload]);
  const r=selected===undefined?null:history?.versions.find(r=>r.version===selected);
  return <Dialog drawer title={selected?`${history?.versions[0]?.kind==='milestone'?'节点':'Case约定'} · 准确 v${selected}`:history?.versions[0]?.kind==='milestone'?'节点 · 全部版本':history?'Case约定 · 版本历史':'Case记录版本历史'} onClose={onClose}><div className="dialog-body project-version-reader">
    {error&&<div className="callout warning"><p>准确记录暂不可读，没有换用其他版本。</p><button className="btn secondary small" onClick={()=>setReload(n=>n+1)}>重试准确读取</button></div>}
    {!history&&!error&&<p>正在读取准确版本…</p>}
    {history&&selected===undefined&&<nav className="project-version-rows" aria-label="Case记录版本">{history.versions.map(v=><button className="project-version-row" aria-label={`查看 v${v.version}`} key={v.version} onClick={()=>setSelected(v.version)}><span><strong><span>v{v.version}</span> · {v.kind==='milestone'?v.name:v.content?'保存约定':'明确清空'}</strong><small>{recordTime(v.recordedAt)} · {v.actor.name} · {v.reason??'未附修改说明'}</small></span><span aria-hidden="true">›</span></button>)}</nav>}
    {history&&selected!==undefined&&<><button className="text-link small" onClick={()=>setSelected(undefined)}>返回版本记录</button>{r?<><p className="badge subtle">{r.kind==='milestone'?states[r.state!]:'共同约定'} · v{r.version} · {r.origin?`原Project第${r.origin.round}轮 · 来源 ${r.origin.projectId}`:`Case第${r.caseRound}轮`}</p><h3>{r.name||'约定正文'}</h3>{r.dueDate&&<p>节点日期 {r.dueDate}</p>}<p className="body-copy">{r.content||'此版本正文为空，未回退其他版本。'}</p><p className="record-meta">{r.actor.name} · {recordTime(r.recordedAt)}</p><p>{r.reason??'未附修改说明'}</p>{r.refs.map(b=><section className="callout" key={b.taskId}>{b.kind==='delivery'?<><h4>记录时的准确交付依据 · v{b.version}</h4><p>{b.snapshot.title}</p><a className="text-link" href={`/tasks/${b.taskId}?tab=delivery&delivery=${b.deliveryId}&version=${b.version}`}>阅读原准确交付与验收</a><p className="small muted">这是人工节点所引用的原版，不自动跟随替换版或表示通过。</p></>:<><h4>记录时的任务依据 · {b.snapshot.code} · r{b.revision}</h4><p>{b.snapshot.name}</p><p className="small">负责人 {b.snapshot.owner?.name??'待指定'} · {b.snapshot.status} · {b.snapshot.dueDate??'未指定日期'}</p><p className="body-copy small">{b.snapshot.summary}</p><p className="small muted">这是当时保存的准确基准，当前任务变化不会改写；任务状态不代表交付验收。</p></>}</section>)}<MaterialReferences materials={r.materials??[]}/><small className="muted">准确身份 {r.id} · 不代表协作者接受或云端发布。</small>{r.kind==='agreement'&&<CaseAgreementUsageView record={r}/>}</>:<p className="callout warning">所选准确版本缺失；原定位保留，没有切换最新版。</p>}</>}
  </div></Dialog>;

}

function CaseAgreementUsageView({record:r}:{record:CasePlanningRecord}){
 const [value,setValue]=useState<import('../shared/brief-contracts.ts').BriefCaseAgreementUsage|null>(null),[failed,setFailed]=useState(false);useEffect(()=>{const abort=new AbortController();setValue(null);setFailed(false);void planning.usage(r.workspaceId,r.caseId,r.id,r.version,abort.signal).then(setValue).catch(e=>{if(e.code!=='ABORTED')setFailed(true);});return()=>abort.abort();},[r.id,r.version]);return <details><summary>引用此Case准确版的任务</summary>{failed?<p>使用清单暂不可得，未显示为0。</p>:value?value.tasks.length?<ul>{value.tasks.map(x=><li key={x.task.id}><a href={`/tasks/${x.task.id}`}>{x.task.name}</a> · 说明书{ x.versions.map(n=>`v${n}`).join('、')}</li>)}</ul>:<p className="small muted">尚无保存版以Case约定身份引用此准确版。</p>:<p role="status">正在核对实际引用…</p>}{r.sourceProjectId&&<p className="small muted">原Project准确引用保留在其历史来源，不改成Case引用。</p>}</details>;
}
