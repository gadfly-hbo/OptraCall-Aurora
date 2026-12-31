import {uiText,uiLabel} from './language.ts';
import {taskStatusLabels} from './task-status.tsx';
import {Spark,Sheet} from './six-layer.tsx';
import {useContext} from 'react';
import {Writing,WritingContext} from './six-writing.tsx';
import {usePreparation,PersonalDraft} from './preparation.tsx';
import {AssistantEntry} from './assistant.tsx';
import {readTaskDraft,writeTaskDraft} from './task-draft-storage.ts';
import {materialTaskOriginKey} from './material-preparation.ts';
import {knowledgeWindow} from './knowledge-storage.ts';
import type {MaterialRef} from '../shared/material-contracts.ts';
import {sameMaterialSelections} from './brief-editor-model.ts';
import type {MaterialSelection} from '../shared/material-contracts.ts';
import {materialSelection} from './material-api.ts';
import {createAcceptanceClient} from './acceptance-api.ts';
import type {CreateTaskInput} from '../shared/root-contracts.ts';
import {otherTaskWrites} from './self-completion-storage.ts';
import {createCaseStrategyClient} from './case-strategy-api.ts';
import type {CaseStrategyView} from '../shared/case-strategy-contracts.ts';
import {createCasePlanningClient} from './case-planning-api.ts';
import {BriefPicker} from './brief-sources.tsx';
import {briefSelection} from './brief-api.ts';
import type {BriefSelection} from '../shared/brief-contracts.ts';
import {useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import type {TaskRoot,CaseRoot} from '../shared/root-contracts.ts';
import type {TaskDetail,TaskReference} from '../shared/task-contracts.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {createTaskClient,taskRoot} from './task-api.ts';
import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';
import {ManagementForm} from './forms.tsx';
import {Dialog,errorText,savePreference} from './ui.tsx';

const api=createTaskClient(),management=createManagementClient();
export type TaskFormMode='create'|'edit'|'associate'|'organize'|'terminate'|'restore';
type DeskAction={kind:'rename'|'edit'|'follow';source:TaskRoot;version:number};
export interface TaskFormRequest {desk?:DeskAction;candidateId?:string;origin?:MaterialRef;initialReferences?:BriefSelection[];materials?:MaterialSelection[];initialBody?:string;reviewOf?:CreateTaskInput['reviewOf'];mode:TaskFormMode;task?:TaskDetail;caseId?:string;strategyId?:string;projectId?:string;name?:string;reference?:TaskReference;followupOf?:string;pendingId?:string;organizationTasks?:TaskDetail[]}
type Fields={strategyId?:string;name:string;owner:string;caseId:string;projectId:string;summary:string;purpose:string;priority:string;dueDate:string;reason:string};
type Payload={workspaceId:string;operationId:string}&Record<string,unknown>;
interface Draft {actorId?:string;assisted?:boolean;personalId?:string;materials?:MaterialSelection[];reviewOf?:CreateTaskInput['reviewOf'];values:Fields;initial:Fields;revision:number;ownerEdited:boolean;agreement:TaskReference|null;useAgreement:boolean;referenceEdited:boolean;decision:TaskReference|null;useDecision:boolean;followupOf:string|null;editorId?:string;initialBody?:string;briefReferences?:BriefSelection[]|null}
interface Pending {path:string;payload:Payload;mode:TaskFormMode;root:TaskRoot|null;draft:Draft;ordinaryKey:string}
function reviewSource(x:unknown){return v.record(x)&&v.id(x.taskId)&&v.id(x.deliveryId)&&v.integer(x.version)&&x.version>0&&v.integer(x.expectedRevision)&&x.expectedRevision>0;}
const modes:TaskFormMode[]=['create','edit','associate','organize','terminate','restore'];
const blank:Fields={name:'',owner:'',caseId:'',projectId:'',summary:'',purpose:'',priority:'normal',dueDate:'',reason:''};
function fields(value:unknown):value is Fields{return v.record(value)&&Object.keys(blank).every(k=>typeof value[k]==='string')&&(value.strategyId===undefined||v.str(value.strategyId));}
function ref(value:unknown,w:string):value is TaskReference{return v.record(value)&&value.workspaceId===w&&v.id(value.caseId)&&v.id(value.recordId)&&v.integer(value.version)&&value.version>0&&(value.kind==='decision'||value.kind==='case_agreement'||value.kind==='agreement'&&v.id(value.projectId));}
function draft(value:unknown,w:string):value is Draft{return v.record(value)&&(value.personalId===undefined||v.id(value.personalId))&&(value.materials===undefined||Array.isArray(value.materials)&&value.materials.length<=64&&value.materials.every(m=>materialSelection(m,w)))&&(value.reviewOf===undefined||reviewSource(value.reviewOf))&&fields(value.values)&&fields(value.initial)&&v.integer(value.revision)&&typeof value.ownerEdited==='boolean'&&typeof value.useAgreement==='boolean'&&typeof value.referenceEdited==='boolean'&&typeof value.useDecision==='boolean'&&(value.agreement===null||ref(value.agreement,w)&&(value.agreement.kind==='agreement'||value.agreement.kind==='case_agreement'))&&(value.decision===null||ref(value.decision,w)&&value.decision.kind==='decision')&&(value.followupOf===null||v.id(value.followupOf))&&(value.initialBody===undefined||v.str(value.initialBody))&&(value.briefReferences===undefined||value.briefReferences===null||Array.isArray(value.briefReferences)&&value.briefReferences.every(r=>ref(r,w)||v.record(r)&&r.kind==='input'&&r.workspaceId===w&&v.id(r.id)&&v.str(r.title)&&v.str(r.note)&&v.str(r.url)));}
const pendingPrefix=(w:string)=>`aurora.task.pending.${w}.`;
// Keep the existing recovery format so that rolling back the shell never loses a receipt.
export function quickReceipt(payload:Payload,actorId:string,note:Pick<Fields,'name'|'owner'|'priority'|'purpose'|'dueDate'|'caseId'>&{body:string}){
 const {body,...fields}=note;
 const p:Pending={mode:'create',path:'/api/tasks',payload,root:null,ordinaryKey:'aurora.task.draft.'+payload.workspaceId+'.quick.'+actorId,
 draft:{actorId,personalId:payload.operationId,values:{...blank,...fields},initial:blank,revision:1,ownerEdited:!!note.owner,initialBody:body,
 agreement:null,useAgreement:false,referenceEdited:false,decision:null,useDecision:false,followupOf:null}};
 const key=pendingPrefix(payload.workspaceId)+payload.operationId;
 return {
  protect:()=>savePreference(key,p),
  clear(){try{if(localStorage.getItem(key)===JSON.stringify(p))localStorage.removeItem(key)}catch{/* Recovery remains available. */}}
 };
}
export function readTaskPending(w:string):{items:Pending[];unavailable:boolean}{
 const items:Pending[]=[];let unavailable=false;
 try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(pendingPrefix(w)))continue;try{const p:unknown=JSON.parse(localStorage.getItem(key)??'null');
  if(!v.record(p)||!v.record(p.payload)||p.payload.workspaceId!==w||!v.id(p.payload.operationId)||key!==pendingPrefix(w)+p.payload.operationId||!modes.includes(p.mode as TaskFormMode)||!v.str(p.path)||!v.str(p.ordinaryKey)||!p.ordinaryKey.startsWith(`aurora.task.draft.${w}.`)||!draft(p.draft,w))throw Error();
  const match=/^\/api\/tasks(?:\/([0-9a-f-]{36})\/(update|organize|associate|terminate|restore))?$/u.exec(p.path);if(!match)throw Error();
  if(p.mode==='create'){if(match[1]||p.root!==null||!(p.payload.caseId===null||v.id(p.payload.caseId))||p.draft.values.caseId!==(p.payload.caseId??''))throw Error();}
  else if(!match[1]||!taskRoot(p.root)||p.root.workspaceId!==w||p.root.id!==match[1]||p.mode!=='associate'&&p.draft.values.caseId!==(p.root.caseId??'')||match[2]!==({edit:'update',associate:'associate',organize:'organize',terminate:'terminate',restore:'restore'} as Record<string,string>)[String(p.mode)])throw Error();
  if(p.mode==='associate'&&(!v.id(p.payload.caseId)||p.payload.caseId!==p.draft.values.caseId||!v.integer(p.payload.expectedCaseRevision)||p.payload.expectedCaseRevision<1||!taskRoot(p.root)||p.root.caseId!==null))throw Error();
  if(p.mode==='create'){const b=p.payload.initialBrief;if(b!==undefined){if(!v.record(b)||b.materials!==undefined&&(!Array.isArray(b.materials)||b.materials.length>64||!b.materials.every(m=>materialSelection(m,w))))throw Error();if(!sameMaterialSelections(p.draft.materials,b.materials as MaterialSelection[]|undefined))throw Error();}else if(p.draft.materials?.length)throw Error();}
  if(p.mode==='create'||p.mode==='associate'){const selected=p.payload.strategyId??'';if(selected!==(p.draft.values.strategyId??'')||selected!==''&&(!v.id(selected)||!v.integer(p.payload.expectedStrategyRevision)||p.payload.expectedStrategyRevision<1||!v.integer(p.payload.expectedCaseRevision)||p.payload.expectedCaseRevision<1))throw Error();}
  items.push(p as unknown as Pending);
 }catch{unavailable=true;}}}catch{unavailable=true;}
 return {items,unavailable};
}
export function TaskPendingRecovery({workspaceId,onRecover,quickActor}:{quickActor?:string|undefined;workspaceId:string;onRecover(id:string):void}){
 const pending=readTaskPending(workspaceId);
 if(quickActor)pending.items=pending.items.filter(p=>p.ordinaryKey!=='aurora.task.draft.'+workspaceId+'.quick.'+quickActor);
 return <>{pending.unavailable&&<p role="alert" className="callout warning">{uiText("当前设备的任务待核请求暂不可读。请恢复浏览器存储后重试，未自动重放。")}</p>}{!!pending.items.length&&<section className="callout warning" aria-label={uiText("任务待核保存结果")}><p>{uiText("有 ")}{pending.items.length}{uiText(" 项任务保存结果待核对，原操作在导航后继续保留。")}</p><ul>{pending.items.map(p=><li key={p.payload.operationId}><button className="text-link" onClick={()=>onRecover(p.payload.operationId)}>{uiText("核对任务原结果 · ")}{p.draft.values.name||p.root?.name||uiText('未命名任务')}</button></li>)}</ul></section>}</>;
}
export function TaskReferenceReader({reference,onClose}:{reference:TaskReference;onClose():void}){
 const [value,setValue]=useState<{content:string;at:string;actor:string;source:string;code:string}|null>(null),[failure,setFailure]=useState<string|null>(null),[retry,setRetry]=useState(0);
 useEffect(()=>{const abort=new AbortController();setValue(null);setFailure(null);const read=reference.kind==='decision'?management.recordHistory(reference.workspaceId,reference.caseId,reference.recordId,abort.signal):reference.kind==='case_agreement'?createCasePlanningClient().history(reference.workspaceId,reference.caseId,reference.recordId,abort.signal):management.projectHistory(reference.workspaceId,reference.projectId,reference.recordId,abort.signal);
  void read.then(history=>{const record=history.versions.find(r=>r.id===reference.recordId&&r.version===reference.version&&r.kind===(reference.kind==='case_agreement'?'agreement':reference.kind));if(!record){setFailure('准确版本不存在，未使用最新版替代。');return;}setValue({content:record.content,at:'recordedAt' in record?record.recordedAt:'',actor:record.actor.name,source:history.item.name,code:'code' in record?record.code:record.kind==='agreement'?'共用约定':'项目节点'});}).catch(e=>{if(e.code!=='ABORTED')setFailure(errorText[e.code]??'准确资料暂不可读，原定位已保留。');});return()=>abort.abort();
 },[reference.workspaceId,reference.recordId,reference.version,retry]);
 return <Dialog drawer title={uiText("参考资料 · 准确版本")} onClose={onClose}><div className="dialog-body"><p className="small muted">{reference.kind==='decision'?uiText('Case 决定'):reference.kind==='case_agreement'?uiText('Case共同约定'):uiText('原Project约定')} · v{reference.version}{uiText(" · 完整正文")}</p>{value?<><dl className="task-exact-meta"><dt>{uiText("来源")}</dt><dd>{value.source} · {value.code}</dd><dt>{uiText("记录人")}</dt><dd>{value.actor}</dd><dt>{uiText("准确时间")}</dt><dd>{value.at}</dd></dl><div className="task-exact-copy">{value.content||uiText('这一准确版本已明确清空正文。')}</div></>:failure?<div role="alert" className="callout warning"><p>{uiLabel(failure)}</p><button className="btn secondary small" onClick={()=>setRetry(n=>n+1)}>{uiText("重试准确读取")}</button></div>:<p role="status">{uiText("正在读取准确版本…")}</p>}<p className="small muted">{uiText("准确参考不会自动采用新版、对外发送或授予权限。")}</p><button className="btn secondary small" onClick={onClose}>{uiText("关闭并继续原工作")}</button></div></Dialog>;
}

function candidateKey(w:string,r:TaskFormRequest){
 return 'aurora.task.draft.'+w+'.create.new.'+(r.caseId??'none')+'.none.'+r.candidateId+(r.strategyId?'.strategy.'+r.strategyId:'');
}
export function hasCandidateDraft(w:string,r:TaskFormRequest){
 return !!r.candidateId&&readTaskDraft(candidateKey(w,r),(v):v is Draft=>draft(v,w)).state!=='absent';
}
export function TaskForm({request,directory,onClose,onSaved,refreshDirectory,onAssociate,back}:{back?():void;request:TaskFormRequest;directory:ManagementDirectory;onClose():void;onSaved(item:TaskRoot):void;refreshDirectory():void;onAssociate?(task:TaskDetail):void}){
 const compact=!!useContext(WritingContext);
 const w=directory.workspace.id,mode=request.mode,desk=request.desk;
 const editorId=useRef(crypto.randomUUID());
 const [pending,setPending]=useState<Pending|null>(()=>request.pendingId?readTaskPending(w).items.find(p=>p.payload.operationId===request.pendingId&&(!p.draft.actorId||p.draft.actorId===directory.actor.id))??null:null);
 const [root,setRoot]=useState(()=>request.task?.item??pending?.root??null);
 const [missingRecovery]=useState(()=>!!request.pendingId&&!pending);
 const [ordinarySlot]=useState(()=>{try{if(request.origin&&request.origin.workspaceId!==w)throw Error('Foreign draft source');return {key:request.candidateId?candidateKey(w,request):pending?.ordinaryKey??`aurora.task.draft.${w}.${mode}.${desk?'desk.'+desk.kind+'.'+directory.actor.id+'.':''}${root?.id??`new.${request.caseId??'none'}.${request.projectId??'none'}.${request.reference?.recordId??request.followupOf??'plain'}${request.strategyId?`.strategy.${request.strategyId}`:''}${request.reviewOf?`.review.${request.reviewOf.taskId}.${request.reviewOf.deliveryId}.${request.reviewOf.version}`:''}${request.origin?`.source.${materialTaskOriginKey(request.origin)}.window.${knowledgeWindow()}`:''}`}`,unavailable:false};}catch{return {key:`aurora.task.draft.${w}.unavailable.${editorId.current}`,unavailable:true};}});
 const ordinaryKey=ordinarySlot.key;
 const [ordinaryRead]=useState(()=>readTaskDraft(ordinaryKey,(value):value is Draft=>draft(value,w)));
 const foreign=ordinaryRead.state==='ready'&&!!ordinaryRead.value.actorId&&ordinaryRead.value.actorId!==directory.actor.id;
 const ordinaryRaw=useRef(ordinaryRead.raw),ordinaryUnreadable=ordinarySlot.unavailable||ordinaryRead.state==='unreadable'||foreign;
 const [extraCase,setExtraCase]=useState<CaseRoot|null>(null),[createCase,setCreateCase]=useState(false),[reader,setReader]=useState<TaskReference|null>(null);
 const cases=extraCase&&!directory.cases.some(c=>c.id===extraCase.id)?[...directory.cases,extraCase]:directory.cases;
 const [initial]=useState(()=>{
  const caseId=root?.caseId??request.caseId??'',projectId=root?.projectId??request.projectId??'';const c=directory.cases.find(c=>c.id===caseId);
  const values:Fields={...blank,...(request.strategyId?{strategyId:request.strategyId}:{}),name:root?.name??request.name??'',caseId,projectId,owner:(root?root.owner:c?.owner??directory.actor)?.name??'',summary:root?.summary??'',purpose:root?.purpose??'',priority:root?.priority??'normal',dueDate:root?.dueDate??''};
  const fallback:Draft={...(request.materials?.length?{materials:request.materials}:{}),...(request.reviewOf?{reviewOf:request.reviewOf}:{}),...(request.initialBody?{initialBody:request.initialBody}:{}),...(request.initialReferences!==undefined?{briefReferences:request.initialReferences}:{}),values,initial:values,revision:root?.revision??0,ownerEdited:false,agreement:null,useAgreement:true,referenceEdited:false,decision:request.reference??null,useDecision:!!request.reference,followupOf:request.followupOf??null};
  return pending?.draft??(ordinaryRead.state==='ready'&&!foreign?ordinaryRead.value:fallback);
 });
 // Stable across reopens. The editor id, in contrast, identifies only this window.
 const [assisted,markAssisted]=useState(!!initial.assisted),[choice,choose]=useState(false);
 const [personalId]=useState(()=>initial.personalId??crypto.randomUUID());
 const [values,setValues]=useState<Fields>(initial.values),[basis,setBasis]=useState(initial.initial),[revision,setRevision]=useState(initial.revision),[ownerEdited,setOwnerEdited]=useState(initial.ownerEdited),[agreement,setAgreement]=useState<TaskReference|null>(initial.agreement),[useAgreement,setUseAgreement]=useState(initial.useAgreement),[referenceEdited,setReferenceEdited]=useState(initial.referenceEdited),[decision]=useState<TaskReference|null>(initial.decision),[useDecision]=useState(initial.useDecision);
 const [reviewOf,setReviewOf]=useState(initial.reviewOf),[reviewCheck,setReviewCheck]=useState<{revision:number}|null>(null),[reviewFailed,setReviewFailed]=useState(false);
 useEffect(()=>{if(!reviewOf)return;const a=new AbortController();setReviewFailed(false);void createAcceptanceClient().prepare(w,reviewOf,a.signal).then(x=>{if(!a.signal.aborted)setReviewCheck({revision:x.sourceRevision});}).catch(()=>{if(!a.signal.aborted)setReviewFailed(true);});return()=>a.abort();},[w,reviewOf?.taskId,reviewOf?.deliveryId,reviewOf?.version]);
 const [initialBody,setInitialBody]=useState(initial.initialBody??''),[briefReferences,setBriefReferences]=useState<BriefSelection[]|null>(initial.briefReferences??null);
 const [materials,setMaterials]=useState<MaterialSelection[]>(initial.materials??[]);
 const selectedRefs:BriefSelection[]=briefReferences??[...(useDecision&&decision?[decision]:[]),...(useAgreement&&agreement?[agreement]:[])];
 const [decisionWarning,setDecisionWarning]=useState<string|null>(null);
 const [,setFreshAgreement]=useState<TaskReference|null>(null),[sourceError,setSourceError]=useState(false),[saving,setSaving]=useState(false),[failure,setFailure]=useState<string|null>(pending?'OUTCOME_UNKNOWN':null),[storageFailed,setStorageFailed]=useState(false),[conflict,setConflict]=useState<TaskRoot|null>(null);
 const [names,setNames]=useState<{caseId:string|null;name:string}[]>([]);
 const started=useRef(false),ownerTouched=useRef(initial.ownerEdited),agreementSelected=useRef(initial.agreement),referenceTouched=useRef(initial.referenceEdited);
 const currentCase=cases.find(c=>c.id===values.caseId),currentProject=directory.projects.find(p=>p.id===values.projectId);
 const [strategyView,setStrategyView]=useState<CaseStrategyView|null>(null),[strategyError,setStrategyError]=useState(false),[strategyLoading,setStrategyLoading]=useState(false);
 useEffect(()=>{setStrategyView(null);setStrategyError(false);setStrategyLoading(!!values.caseId&&['create','associate'].includes(mode));if(!['create','associate'].includes(mode)||!values.caseId)return;const a=new AbortController();void createCaseStrategyClient().view(w,values.caseId,a.signal).then(x=>{if(!a.signal.aborted){setStrategyView(x);setStrategyLoading(false);}}).catch(()=>{if(!a.signal.aborted){setStrategyError(true);setStrategyLoading(false);}});return()=>a.abort();},[mode,w,values.caseId,currentCase?.revision]);
 const scopedStrategies=strategyView?.item.id===values.caseId&&strategyView.item.workspaceId===w?strategyView.strategies:[];
 const selectedStrategy=scopedStrategies.find(s=>s.id===values.strategyId),strategyInvalid=!!values.strategyId&&(!values.caseId||!selectedStrategy||selectedStrategy.state!=='active');
 const strategyField=<label className="field"><span>{uiText("策略 · 可选")}</span><select name="strategyId" aria-label={uiText("任务策略")} disabled={saving||!!pending||!values.caseId&&!values.strategyId} value={values.strategyId??''} onChange={e=>change('strategyId',e.target.value)}><option value="">{uiText("未指定策略")}</option>{values.strategyId&&!scopedStrategies.some(s=>s.id===values.strategyId)&&<option value={values.strategyId}>{uiText("原所选策略暂不可核 · ")}{values.strategyId}</option>}{scopedStrategies.map(s=><option key={s.id} value={s.id}>{s.code} · {s.name}{s.state==='inactive'?uiText(' · 已停用'):''}</option>)}</select>{strategyLoading&&<span role="status">{uiText("正在核对可选策略…")}</span>}{strategyInvalid&&!strategyLoading&&<span role="alert">{uiText("所选策略与当前 Case 不匹配或暂不可核，请明确重选或清空；原稿保留。")}</span>}{strategyError&&<span>{uiText("策略暂不可读；未指定策略的任务仍可保存。")}</span>}</label>;
 const correction=mode==='edit'&&(!root||['done','terminated'].includes(root.status)||!!values.caseId&&(!currentCase||currentCase.status==='closed')||!!request.task&&!['ready','none'].includes(request.task.parent.state));
 const snapshot=():Draft=>({...(desk?{actorId:directory.actor.id}:{}),...(mode==='create'?{actorId:directory.actor.id,personalId,assisted}:{}),...(materials.length?{materials}:{}),...(reviewOf?{reviewOf}:{}),values,initial:basis,revision,ownerEdited,agreement,useAgreement,referenceEdited,decision,useDecision,followupOf:initial.followupOf,editorId:editorId.current,initialBody,briefReferences});
 function preserveOrdinary(){if(ordinaryUnreadable)return false;const value=snapshot();if(!writeTaskDraft(ordinaryKey,ordinaryRaw.current,value,(value):value is Draft=>draft(value,w)))return false;ordinaryRaw.current=JSON.stringify(value);return true;}
 useEffect(()=>{if(!pending&&!ordinaryUnreadable)setStorageFailed(!preserveOrdinary());},[values,basis,revision,ownerEdited,agreement,useAgreement,referenceEdited,decision,useDecision,initialBody,briefReferences,reviewOf,materials]);
 useEffect(()=>{if(mode!=='create')return;const abort=new AbortController();void api.directory(abort.signal).then(d=>setNames(d.tasks.map(t=>({caseId:t.item.caseId,name:t.item.name})))).catch(()=>{/* Optional duplicate warning never blocks lightweight creation. */});return()=>abort.abort();},[w,mode]);
 useEffect(()=>{
  if(mode!=='create'||pending||ownerTouched.current)return;const owner=(currentCase?.owner??directory.actor).name;setValues(s=>s.owner===owner?s:{...s,owner});
 },[values.caseId,values.projectId,currentCase?.owner?.name,currentProject?.owner?.name,directory.actor.name]);
 useEffect(()=>{
  if(mode!=='create'||pending)return;setSourceError(false);setFreshAgreement(null);if(!values.caseId)return;const abort=new AbortController();
  void createCasePlanningClient().view(w,values.caseId,abort.signal).then(view=>{const saved=view.agreement;if(!saved?.content.trim())return;const selected:TaskReference={kind:'case_agreement',workspaceId:w,caseId:view.item.id,recordId:saved.id,version:saved.version};setFreshAgreement(selected);if(!agreementSelected.current&&!referenceTouched.current){agreementSelected.current=selected;setAgreement(selected);setUseAgreement(true);}}).catch(e=>{if(e.code!=='ABORTED')setSourceError(true);});return()=>abort.abort();
 },[w,values.caseId]);
 useEffect(()=>{
  if(mode!=='create'||!decision)return;const abort=new AbortController();setDecisionWarning(null);
  void management.recordHistory(w,decision.caseId,decision.recordId,abort.signal).then(history=>{
   const latest=history.versions.reduce((a,b)=>a.version>b.version?a:b);
   setDecisionWarning(latest.state!=='active'?'来源决定已撤回或替代，原准确选择保留，请核对当时依据。':latest.version>decision.version?'来源决定有新版，原准确选择保留，不自动采用新版。':null);
  }).catch(e=>{if(e.code!=='ABORTED')setDecisionWarning('来源决定暂不可读，原准确定位和草稿保留。');});return()=>abort.abort();
 },[w,decision?.caseId,decision?.recordId,decision?.version]);
 function change(key:keyof Fields,value:string){if(key==='owner'){ownerTouched.current=true;setOwnerEdited(true);}setValues(s=>({...s,[key]:value,...(key==='caseId'?{projectId:'',...(mode==='associate'?{strategyId:''}:{})}:{})}));}
 function clearOperation(p:Pending){try{const key=pendingPrefix(w)+p.payload.operationId,stored=JSON.parse(localStorage.getItem(key)??'null');if(stored?.payload?.operationId===p.payload.operationId)localStorage.removeItem(key);}catch{/* Preserve the exact original if removal cannot be checked. */}}
 function payload(privateCopy=false):Pending{
  const base:Payload={workspaceId:w,operationId:mode==='create'?personalId:crypto.randomUUID()};let path='/api/tasks';
  if(mode==='create'){Object.assign(base,{...(reviewOf?{reviewOf}:{}),name:values.name,caseId:values.caseId||null,projectId:null,summary:values.summary,purpose:values.purpose,priority:values.priority,dueDate:values.dueDate||null,references:selectedRefs.filter((r):r is TaskReference=>r.kind!=='input').filter((r,i,all)=>all.findIndex(x=>x.kind===r.kind)===i),initialBrief:{...(privateCopy?{draftOnly:true}:{}),body:initialBody,references:selectedRefs.map(briefSelection),providedBy:'',...(materials.length?{materials}:{})},...(initial.followupOf?{followupOf:initial.followupOf}:{})});if(ownerEdited)base.owner=values.owner.trim()?{kind:'person',name:values.owner.trim()}:null;}
  else{path+=`/${root!.id}/${mode==='edit'?'update':mode}`;base.expectedRevision=revision;
   if(mode==='associate'){base.caseId=values.caseId;base.expectedCaseRevision=strategyView?.item.revision??currentCase?.revision;}else if(mode==='organize')base.projectId=values.projectId||null;
   else if(mode==='terminate'||mode==='restore')base.reason=values.reason;
   else{for(const key of ['name','owner','summary','purpose','priority','dueDate'] as const)if(values[key]!==basis[key])base[key]=key==='owner'?values.owner.trim()?{kind:'person',name:values.owner.trim()}:null:key==='dueDate'?values.dueDate||null:values[key];if(values.reason.trim())base.reason=values.reason;}
  }
  if(['create','associate'].includes(mode)&&values.strategyId&&selectedStrategy&&strategyView){base.strategyId=selectedStrategy.id;base.expectedCaseRevision=strategyView.item.revision;base.expectedStrategyRevision=selectedStrategy.revision;}
  return {path,payload:base,mode,root,draft:snapshot(),ordinaryKey};
 }
 const reviewNotReady=!!reviewOf&&(reviewFailed||reviewCheck?.revision!==reviewOf.expectedRevision);
 async function submit(event?:FormEvent,privateCopy?:boolean){event?.preventDefault();
  if(!pending&&mode==='create'&&initialBody.trim()&&privateCopy===undefined){
   if(assisted){choose(true);return;}
   privateCopy=(event?.nativeEvent as SubmitEvent|undefined)?.submitter?.getAttribute('data-action')==='private';
  }
  choose(false);if(started.current)return;if(!pending&&ordinaryUnreadable){setFailure('LOCAL_DATA_INVALID');return;}if(!pending&&reviewOf){if(reviewNotReady){setFailure('REVISION_CONFLICT');return;}try{if(otherTaskWrites(w,reviewOf.taskId)){setFailure('OUTCOME_UNKNOWN');return;}}catch{setFailure('LOCAL_DATA_INVALID');return;}}if(!pending&&root&&['associate','terminate','restore'].includes(mode)){try{if(otherTaskWrites(w,root.id)){setFailure('OUTCOME_UNKNOWN');return;}}catch{setFailure('LOCAL_DATA_INVALID');return;}}if(!pending&&['create','associate'].includes(mode)&&strategyInvalid){setFailure('INVALID_REFERENCE');return;}const operation=pending??payload(privateCopy);
  if(!pending&&(!preserveOrdinary()||!savePreference(pendingPrefix(w)+operation.payload.operationId,operation))){setStorageFailed(true);return;}
  started.current=true;setSaving(true);setFailure(null);
  try{
   const result=pending?operation.mode==='create'?{item:await api.lookupCreation(operation.payload)}:await api.resolve(operation.path,operation.payload):await api.write(operation.path,operation.payload);
   if(!result.item){
    clearOperation(operation);setPending(null);setFailure('NOT_FOUND');return;
   }
   clearOperation(operation);try{const saved=JSON.parse(localStorage.getItem(operation.ordinaryKey)??'null');if(operation.draft.editorId&&saved?.editorId===operation.draft.editorId)localStorage.removeItem(operation.ordinaryKey);}catch{}setPending(null);onSaved(result.item);}
  catch(e){const error=e instanceof ManagementClientError?e:new ManagementClientError('OUTCOME_UNKNOWN');setFailure(error.code);if(pending&&error.code==='PROJECT_RETIRED'||error.code==='OUTCOME_UNKNOWN'||pending&&!error.knownUnapplied){
    setPending(operation);
    // The pending receipt has its own protected copy. A new composer must
    // never inherit an in-flight operation or present it as an editable draft.
    if(!pending&&mode==='create')try{
     if(localStorage.getItem(ordinaryKey)===ordinaryRaw.current){localStorage.removeItem(ordinaryKey);ordinaryRaw.current=null;}
    }catch{/* The pending copy remains available for lookup. */}
   }else{clearOperation(operation);setPending(null);if(root&&error.code==='REVISION_CONFLICT'){try{setConflict((await api.detail(w,root.id)).item);}catch{/* Keep local text without inventing a current baseline. */}}refreshDirectory();}}
  finally{started.current=false;setSaving(false);}
 }
 function rebase(){if(!conflict)return;const next:Fields={...values,name:conflict.name,owner:conflict.owner?.name??'',summary:conflict.summary,purpose:conflict.purpose,priority:conflict.priority,dueDate:conflict.dueDate??'',projectId:conflict.projectId??''};const merged={...next};for(const key of ['name','owner','summary','purpose','priority','dueDate'] as const)if(values[key]!==basis[key])merged[key]=values[key];setRoot(conflict);setBasis(next);setValues(merged);setRevision(conflict.revision);setConflict(null);setFailure(null);}
 if(missingRecovery||mode!=='create'&&!root)return <Dialog title={uiText("任务原请求暂不可读")} onClose={onClose}><div className="dialog-body"><p className="callout warning">{uiText("原操作和对象定位未核实，未创建替代请求。请恢复浏览器存储或返回原任务重试。")}</p></div></Dialog>;
 if(mode==='organize')return <Dialog title={uiText("原Project整理请求 · 历史核对")} onClose={onClose}><div className="dialog-body"><p>{uiText("Project模块已退役，不再调整任务归属。原待核请求保留，仅查询原操作结果。")}</p>{failure&&<p role="alert">{uiLabel(errorText[failure])??uiLabel(failure)}</p>}{pending&&<button className="btn secondary" disabled={saving} onClick={()=>{void submit();}}>{uiText("核对原保存结果")}</button>}</div></Dialog>;
 if(reader)return <TaskReferenceReader reference={reader} onClose={()=>setReader(null)}/>;
 if(choice)return <Dialog title={uiText("创建任务")} onClose={()=>choose(false)}>
  <div className="dialog-body"><strong>{values.name}</strong><p>{currentCase?uiText('归入 ')+currentCase.name+' · '+currentCase.code:values.caseId?uiText('原 Case 暂不可读'):uiText('独立任务')}</p><p>{uiText("只建任务会保留空白 V1 和本人编辑稿，确认全文则保存为正式初版。")}</p><p className="wp-answer">{initialBody}</p></div>
  <footer className="dialog-footer"><button className="btn secondary" onClick={()=>void submit(undefined,true)}>{uiText("只建任务")}</button>
  <button className="btn primary" onClick={()=>void submit(undefined,false)}>{uiText("确认全文并建 V1")}</button></footer></Dialog>;
 if(createCase)return <ManagementForm request={{kind:'case',mode:'create'}} directory={directory} onClose={()=>setCreateCase(false)} onSaved={item=>{if(item.kind==='case'){setExtraCase(item);setValues(s=>({...s,caseId:item.id,projectId:''}));refreshDirectory();}setCreateCase(false);}}/>;
 const title=mode==='create'?reviewOf?'准备专业审阅任务':initial.followupOf?'准备关联后续任务':'新建任务':mode==='associate'?'关联 Case':mode==='terminate'?'终止本地任务':mode==='restore'?'恢复任务准备':correction?'留痕更正任务信息':'编辑任务信息';
 const duplicate=mode==='create'&&values.name.trim()&&names.some(t=>t.caseId===values.caseId&&t.name.normalize('NFKC').trim().toLowerCase()===values.name.normalize('NFKC').trim().toLowerCase())?<p className="field-hint">{uiText("同一 Case 已有同名任务，可以核对后继续保存；Task ID 和编号各自独立。")}</p>:null;
 const invalidReference=selectedRefs.some(r=>r.kind!=='input'&&(r.caseId!==values.caseId||mode==='create'&&r.kind==='agreement'));
 const newWork=(mode==='create'||mode==='associate'||mode==='restore')&&(!!values.caseId&&(!currentCase||mode!=='associate'&&currentCase.status==='closed')||mode==='associate'&&!values.caseId);
 const field=(key:keyof Fields,label:string,kind='text')=><label className="field"><span>{uiLabel(label)}</span>{kind==='textarea'?<textarea name={key} value={values[key]} rows={key==='reason'?4:3} onChange={e=>change(key,e.target.value)} required={key==='reason'&&(mode==='terminate'||mode==='restore'||correction)}/>:<input name={key} type={kind} value={values[key]} onChange={e=>change(key,e.target.value)} maxLength={key==='name'?200:undefined} required={key==='name'}/>}</label>;
 if(desk){
  const follow=desk.kind==='follow',rename=desk.kind==='rename';
  const ref=materials.find(m=>m.reference.kind==='task_brief')?.reference;
  const invalid=storageFailed||ordinaryUnreadable||!!conflict||newWork||!values.name.trim()||correction&&!values.reason.trim();
  const body=<form className={'td-stack td-'+desk.kind} onSubmit={event=>{
   event.preventDefault();
   if(!pending&&invalid)return;
   if(rename&&values.name===basis.name){onClose();return}
   void submit(event);
  }}>
   {failure&&<p role="alert">{uiLabel(errorText[failure])??uiText('保存失败，输入已保留。')}</p>}
   {(ordinaryUnreadable||storageFailed)&&<p role="alert">{uiText("无法安全保全输入，原稿保留。请核对其他窗口与设备存储。")}</p>}
   {conflict&&<section>{uiText("任务已变化，当前名称为「")}{conflict.name}」。
    <button type="button" onClick={rebase}>{uiText("核对后继续")}</button></section>}
   {newWork&&<p role="alert">{uiText("主 Case 资格暂不可核或已结束。")}</p>}
   <fieldset disabled={saving||!!pending} className="td-stack">
    {follow&&<small>{uiText("原任务 · ")}{desk.source.name}</small>}
    <input autoFocus data-focus aria-label={follow?uiText('后续任务名称'):uiText('任务名称')} placeholder={follow?uiText('下一步要做什么？'):uiText('任务名称')} value={values.name} required maxLength={200}
      onKeyDown={ev=>{if(ev.nativeEvent.isComposing&&ev.key==='Enter')ev.preventDefault()}} onChange={ev=>change('name',ev.target.value)}/>
    {follow&&<label><input type="checkbox" disabled={!desk.version&&!ref} checked={!!ref} onChange={ev=>setMaterials(ev.target.checked?[{reference:{kind:'task_brief',workspaceId:w,taskId:desk.source.id,version:desk.version},range:{kind:'full'}}]:[])}/>{uiText(" 引用原要求 V")}{ref?.kind==='task_brief'?ref.version:desk.version}</label>}
    {!rename&&!follow&&<>
     {field('summary','工作摘要','textarea')}{field('owner','负责人')}{field('dueDate','期望日期','date')}
     <label>{uiText("优先级")}<select value={values.priority} onChange={ev=>change('priority',ev.target.value)}><option value="normal">{uiText("普通")}</option><option value="high">{uiText("高")}</option><option value="low">{uiText("低")}</option></select></label>
     {field('purpose','用途')}{correction&&field('reason','更正原因','textarea')}
    </>}
    {!rename&&!!desk.version&&<FieldSuggestion w={w} actor={directory.actor.id} desk={desk} value={follow?values.name:values.summary} apply={value=>change(follow?'name':'summary',value)}/>}
   </fieldset>
   <button type="submit" className="sx-main" disabled={saving||!pending&&invalid}>{pending?uiText('核对原保存结果'):follow?uiText('创建任务'):uiText('保存')}</button>
   {rename&&<button type="button" onClick={onClose}>{uiText("取消")}</button>}
  </form>;
  return rename?body:<Sheet title={follow?uiText('建后续'):uiText('编辑任务信息')} close={()=>{if(!saving)onClose()}}>{body}</Sheet>
 }
 const associationHint=root?.caseId?'主 Case 已固定，不能改挂。':!request.task?.canAssociate?
  '任务身份或外发结果尚待核对。':
  conflict||revision!==root?.revision?'任务已有变化，请核对后重新打开。':
  storageFailed||ordinaryUnreadable?'草稿未核对，请先恢复本机存储。':
  ownerEdited||referenceEdited||JSON.stringify(values)!==JSON.stringify(basis)?'请先保存任务信息，再关联 Case。':'';
 function associate(){
  if(associationHint||!request.task||!onAssociate)return;
  // Only discard this window's untouched edit placeholder, never another editor's draft.
  try{
   if(localStorage.getItem(ordinaryKey)!==ordinaryRaw.current)throw Error();
   localStorage.removeItem(ordinaryKey);
  }catch{setStorageFailed(true);return;}
  onAssociate(request.task);
 }
 const content=(  <form onSubmit={e=>{void submit(e);}}><div className={`dialog-body task-form ${mode==='associate'?'task-association-form':''}`}>
   {!compact&&mode==='create'&&!pending&&!ordinaryUnreadable&&!storageFailed&&<div><AssistantEntry modal className="text-link" target={{kind:'workspace',object:w,version:1,part:'personal',record:personalId}}>{uiText("讨论这份个人稿")}</AssistantEntry> <small className="muted">{uiText("仅带入本次提问，不自动读取表单或建档。")}</small></div>}
   {request.origin&&ordinaryRead.state==='ready'&&!pending&&<p className="callout">{uiText("已恢复此准确来源的本机原草稿；本次准备内容没有覆盖已有输入。")}</p>}
   {ordinaryUnreadable&&!pending&&<p role="alert" className="callout warning">{uiText("原草稿暂不可读，原始记录保持，未用空表单覆盖。当前输入可复制保留，恢复浏览器存储后再继续。")}</p>}
   {storageFailed&&<p role="alert" className="callout warning">{uiText("当前设备无法保全草稿或待核请求，或原稿已由其他窗口更新。原记录保持，当前输入可复制保留，尚未发送新的保存。请核对后重新打开。")}</p>}
   {failure&&<div role="alert" className="callout warning">{uiLabel(errorText[failure])??(failure==='REVISION_CONFLICT'?uiText('任务已有变化，当前输入保留，请核对双方内容。'):uiText('保存未完成，当前输入保留。'))}</div>}
   {pending&&<div className="callout warning"><p>{uiText("原请求已保全。请核对该原操作，不必重新填写或提交。")}</p><button type="button" className="btn secondary" disabled={saving} onClick={()=>{void submit();}}>{uiText("核对原保存结果")}</button></div>}
   {conflict&&<section className="callout warning"><h3>{mode==='associate'?uiText('任务或主 Case 已有变化'):uiText('任务已有变化')}</h3>{mode==='associate'&&currentCase&&<p>{uiText("当前主 Case：")}{currentCase.name} · {currentCase.status==='closed'?uiText('已结束'):uiText('未结束')}。{currentCase.background} {currentCase.expectedOutcome}{uiText(" 请核对后再选择当前基准。")}</p>}<div className="task-conflict-copy">{[{title:'当前已保存',name:conflict.name,owner:conflict.owner?.name??'待指定',dueDate:conflict.dueDate??'未指定日期',priority:conflict.priority,purpose:conflict.purpose,summary:conflict.summary},{title:'我的输入',...values}].map(side=><section key={side.title}><h4>{side.title}</h4><dl>{(['name','owner','dueDate','priority','purpose','summary'] as const).map(key=><div key={key}><dt>{uiLabel({name:'名称',owner:'负责人',dueDate:'期望日期',priority:'优先级',purpose:'用途',summary:'摘要'}[key])}</dt><dd>{side[key]||uiText('未填写')}</dd></div>)}</dl></section>)}</div><button type="button" className="btn secondary small" onClick={rebase}>{uiText("以当前基准继续编辑")}</button></section>}
   <fieldset disabled={saving||!!pending} className="task-form-fields">
    {mode==='edit'&&root&&<p className="field-hint">{associationHint||uiText('当前为独立任务，关联后主 Case 将固定。')} {!root.caseId&&onAssociate&&<button type="button" className="btn secondary small" disabled={!!associationHint} onClick={associate}>{uiText("前往关联 Case")}</button>}</p>}
    {mode==='create'&&<>{field('name','任务名称')}{duplicate}<div className="form-grid"><label className="field"><span>{uiText("主 Case · 可选")}</span><select name="caseId" value={values.caseId} onChange={e=>change('caseId',e.target.value)}><option value="">{uiText("独立任务 · 暂不关联 Case")}</option>{values.caseId&&!currentCase&&<option value={values.caseId}>{uiText("原 Case 暂不可读 · ")}{values.caseId}</option>}{cases.map(c=><option key={c.id} value={c.id}>{c.name}{c.status==='closed'?uiText(' · 已结束'):''}</option>)}</select></label>{strategyField}</div><p className="field-hint">{uiText("未指定策略也可推进；独立任务不要求 Case 先存在。关联后主 Case 固定。")}</p><button type="button" className="text-link" onClick={()=>setCreateCase(true)}>{uiText("没有合适的 Case？轻建一个 Case")}</button>{initial.followupOf&&<p className="callout">{uiText("关联后续草稿。原任务及完成记录继续保留，不复制交接、交付、验收或日期。")}</p>}</>}
    {mode==='create'&&<>{decisionWarning&&<p className="callout warning">{decisionWarning}</p>}{agreement&&agreement.kind==='agreement'&&agreement.projectId!==values.projectId&&<p className="callout warning">{uiText("项目归属已变化，原项目约定的准确选择仍保留。请核对或明确移除，不会自动替换。")}</p>}{sourceError&&<p className="callout warning">{uiText("Case共同约定暂不可读，不自动补入或替换。原准确选择和草稿保留。")}</p>}</>}
    {mode==='create'&&<>{reviewOf&&<div className="callout"><strong>{uiText("准确来源：原交付 v")}{reviewOf.version}</strong><p>{uiText("打开草稿不创建任务或执行审阅；正式保存才建立关联。原件权限及人工验收分别管理。")}</p><a className="text-link" href={`/tasks/${reviewOf.taskId}?tab=delivery&delivery=${reviewOf.deliveryId}&version=${reviewOf.version}`}>{uiText("阅读原准确交付")}</a>{!reviewCheck&&!reviewFailed&&<p role="status">{uiText("正在核对原交付版本…")}</p>}{reviewFailed&&<p role="alert">{uiText("审阅来源暂不可核，原稿保留；关闭后可从原交付重新打开。")}</p>}{reviewCheck&&reviewCheck.revision!==reviewOf.expectedRevision&&<><p>{uiText("原 Task 已变化，请核对后继续。")}</p><button type="button" className="text-link" disabled={saving||!!pending} onClick={()=>setReviewOf({...reviewOf,expectedRevision:reviewCheck.revision})}>{uiText("已核对审阅来源，保留本稿继续")}</button></>}</div>}{field('owner','负责人 · 可选')}<label className="field"><span>{uiText("工作要求 · 可稍后补充")}</span><textarea name="initialBriefBody" rows={3} value={initialBody} maxLength={200000} onChange={e=>setInitialBody(e.target.value)}/><small>{assisted?uiText('创建时可选择只保留在本人稿。'):uiText('点击「创建任务」确认当前全文为 V1。仅保留个人稿请选择「只建任务」。')}</small></label>
     {!pending&&!ordinaryUnreadable&&!storageFailed&&<PersonalDraft compact={compact} w={w} actor={directory.actor.id} id={personalId} body={initialBody} name={values.name}
      adopt={text=>{markAssisted(true);setInitialBody(text);}} discard={()=>{
       try{if(localStorage.getItem(ordinaryKey)!==ordinaryRaw.current)throw Error();localStorage.removeItem(ordinaryKey);onClose();}
       catch{setStorageFailed(true);}
      }}/>}</>}
    {(mode==='create'||mode==='edit')&&<>{mode==='edit'&&field('name','任务名称')}<details open={mode==='edit'||undefined}><summary>{uiText("补充责任、日期与工作要求 ")}<small>{uiText("可稍后完善")}</small></summary><div className="form-grid">{mode==='edit'&&field('owner','负责人')}{field('dueDate','期望日期','date')}<label className="field"><span>{uiText("管理优先级")}</span><select name="priority" value={values.priority} onChange={e=>change('priority',e.target.value)}><option value="high">{uiText("高")}</option><option value="normal">{uiText("普通")}</option><option value="low">{uiText("低")}</option></select></label>{field('purpose','用途标签')}</div><p className="field-hint">{uiText("负责人可明确留空为待指定；日期不继承项目。优先级只用于本地管理排序。")}</p>{field('summary','工作摘要','textarea')}
     {mode==='create'&&<><BriefPicker workspaceId={w} caseId={values.caseId} projectId={null} references={selectedRefs} materials={materials} onMaterialsChange={setMaterials} disabled={saving||!!pending} onChange={refs=>{setBriefReferences(refs);referenceTouched.current=true;setReferenceEdited(true);}}/></>}

    </details></>}
    {mode==='associate'&&<><p className="sx-muted">{root?.name} · {root&&uiLabel(taskStatusLabels[root.status])}</p><label className="field"><span>{uiText("主 Case")}</span><select name="caseId" required value={values.caseId} onChange={e=>change('caseId',e.target.value)}><option value="">{uiText("选择要关联的 Case")}</option>{cases.map(c=><option key={c.id} value={c.id}>{c.name}{c.status==='closed'?uiText(' · 已结束'):''}</option>)}</select></label>{currentCase&&<p className="field-hint">{uiText("迁入 Case / ")}{currentCase.name} / {root?.name}</p>}{currentCase?.status!=='closed'&&strategyField}<p className="field-hint">{currentCase?.status!=='closed'&&uiText("保留 Task 身份、负责人、说明书与历史，不自动带入共同约定或生成交接；可选所选 Case 内策略。")}</p></>}
    {(mode==='edit'||mode==='terminate'||mode==='restore')&&field('reason',mode==='terminate'?'终止理由 · 必填':mode==='restore'?'恢复理由 · 必填':correction?'更正理由 · 必填':'修改说明 · 可选','textarea')}
   </fieldset>
   {newWork&&!!values.caseId&&<p className="callout warning">{uiText("请明确选择可读且未结束的来源。可以先保留草稿；新工作需先恢复所属 Case。")}</p>}
   {invalidReference&&<p className="callout warning">{uiText("请核对准确依据并明确移除外Case或原Project历史引用。原Project准确定位仍可读取；新任务可另选Case共同约定，不自动替换。")}</p>}
  {mode==='associate'&&<p className="sx-muted">{uiText('关联后主 Case 固定，整个任务文件夹随之迁入。已有外部路径可能失效。任务、Case 状态、责任和历史不变。')}</p>}
  </div><footer className="dialog-footer"><button type="button" className="btn secondary" disabled={saving} onClick={onClose}>{uiText("取消")}</button>{mode==='create'&&!assisted&&!!initialBody.trim()&&!pending&&<button className="btn secondary" type="submit" data-action="private" disabled={saving||reviewNotReady||newWork||invalidReference||!!conflict||strategyInvalid}>{uiText("只建任务")}</button>}<button className="btn primary" type="submit" disabled={saving||reviewNotReady||!!pending||newWork||invalidReference||!!conflict||['create','associate'].includes(mode)&&strategyInvalid}>{saving?uiText('正在保存…'):mode==='create'?uiText('创建任务'):mode==='edit'?correction?uiText('保存留痕更正'):uiText('保存任务信息'):mode==='associate'?uiText('确认关联'):mode==='terminate'?uiText('确认终止任务'):uiText('恢复到待完善')}</button></footer></form>
 );
 if(mode==='associate')return <Sheet title={uiText(title)} back={saving?undefined:back} close={()=>{if(!saving)onClose()}}>
  {content}
 </Sheet>;
 return <Dialog title={uiText(title)} extra={compact&&mode==='create'&&!pending&&!ordinaryUnreadable&&!storageFailed&&
  <Writing disabled={saving} fields={[[ '工作要求',initialBody,text=>{markAssisted(true);setInitialBody(text)} ]]}/>} wide={mode==='create'||mode==='edit'} onClose={onClose} busy={saving} description={mode==='create'?uiText('尚未建任务。可只写工作要求，名称在创建时填写。未提交稿不会外发。'):mode==='edit'?uiText('只调整本地管理属性，不改状态、执行者或外部约定。历史项目仅保留来源。'):mode==='terminate'?uiText('保留 Task 与全部历史，此动作不表示任何外部执行已经停止。'):uiText('恢复到待完善阶段，重新核对要求；不会自动外发或生成外部承接。')}>
 {content}</Dialog>;
}

// Use the authorized task sources without putting a private draft into the question.
function FieldSuggestion({desk,w,actor,value,apply}:{desk:DeskAction;w:string;actor:string;value:string;apply(text:string):void}){
 const ai=usePreparation(w,actor),follow=desk.kind==='follow';
 const [choice,set]=useState<{text:string;epoch:number;basis:string}>();
 const [undo,keep]=useState<{before:string;text:string}>();
 const basis=JSON.stringify([desk.source.id,desk.source.revision,desk.version,value]),current=useRef(basis);
 current.current=basis;
 const label=follow?'讨论下一步':'从已保存要求提炼摘要';
 return <div className="td-suggest"><Spark name={uiLabel(label)} disabled={ai.loading} click={()=>void ai.start({
  topic:{kind:'task',object:desk.source.id,part:'brief',version:desk.version},
  question:follow?'根据获准的已完成任务和要求，建议一个后续任务名称，只回复名称。':'仅依据当前任务已保存的这版要求，提炼一段工作摘要，只回复摘要。没有依据时说明缺什么。',
  current:()=>current.current===basis,complete:r=>set({text:r.answer,epoch:r.epoch,basis})
 })}/>{ai.control}
 {choice&&choice.basis===basis&&ai.policy?.valid&&ai.policy.epoch===choice.epoch&&<section>
 <p className="td-text">{choice.text}</p><button type="button" className="text-link" disabled={follow&&choice.text.length>200}
 onClick={()=>{apply(choice.text);keep({before:value,text:choice.text});set(undefined)}}>{uiText("采用到草稿")}</button></section>}
 {undo&&value===undo.text&&<button type="button" className="text-link" onClick={()=>{apply(undo.before);keep(undefined)}}>{uiText("撤销采用")}</button>}</div>
}
