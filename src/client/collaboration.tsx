import {DispatchTabs,type DispatchTab} from './dispatch-tabs.tsx';
import {useNative,NativeProgress,SendNative} from './mail-native.tsx';
import {handoffBody} from '../shared/handoff-body.ts';
import {requiredMailItems,sameMailRecipient,type MailContact,type MailDraft,type MailPreview} from '../shared/agent-mail.ts';
import {ContactDialog,MailReview,useAgentMail,type AgentMail} from './agent-mail.tsx';
import {useMarketNotice} from './agent-mail-device.tsx';
import {MailHistory} from './agent-mail-history.tsx';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {useMarket,MarketProgress,type MarketController} from './task-market.tsx';
import {AssistantEntry} from './assistant.tsx';
import {MaterialDeclarations} from './knowledge-declarations.tsx';
import {readSettings} from './local-settings-api.ts';
import {MaterialText,materialRangeLabel} from './material-sources.tsx';
import {useEffect,useRef,useState} from 'react';
import type {CollaborationView,PrepareHandoffInput,ManualFactInput,ManualFactKind,CollaborationRequestInput,CollaborationRequestUpdate,CollaborationRequest,Handoff,HandoffSummary,HandoffView} from '../shared/collaboration-contracts.ts';
import {handoffReferenceKey} from '../shared/collaboration-contracts.ts';
import type {StoredContent} from '../shared/content-contracts.ts';
import type {BriefController} from './brief-state.ts';
import type {CollaborationController} from './collaboration-state.ts';
import {useCollaborationDraft} from './collaboration-state.ts';
import {managementValidation} from './management-api.ts';
import {createCollaborationClient,factKinds} from './collaboration-api.ts';
import {createContentClient} from './content-api.ts';
import {BriefDocument,BriefVersionReader} from './brief.tsx';
import {referenceLabel} from './brief-sources.tsx';
import {MarkdownDocument} from './markdown.tsx';
import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
import {Dialog,Panel,Empty,Icon,errorText} from './ui.tsx';
import './collaboration.css';
const api=createCollaborationClient(),files=createContentClient();
export const factLabels:Record<ManualFactKind,string>={copied:'复制准确材料',exported:'生成交接导出',sent:'已手工发送准确要求',resend:'补发同一准确要求',received:'对方已收到',accepted:'对方已承接',started:'对方已开始',adopted:'对方明确采用新版要求',declined:'对方已拒绝',expired:'已确认过期',stopped:'对方已停止',withdrawn:'对方确认撤回',progress:'进展说明',blocked:'登记阻塞',unblocked:'解除阻塞',paused:'对方已暂停',resumed:'对方已恢复',local_terminated:'本地管理终止'};
const externalLabels:Record<HandoffSummary['state']['external'],string>={prepared:'材料已准备，未登记发送',sent:'已发送，待承接反馈',received:'已收到，待承接反馈',accepted:'已承接，待开始反馈',running:'已确认外部执行中',declined:'已拒绝',expired:'已确认过期',stopped:'已确认外部停止',withdrawn:'已确认撤回',superseded:'原要求已由新版替代'};
const localLabels:Record<string,string>={draft:'待完善',ready:'待外发',queued:'待承接',running:'外部执行中',review:'待验收',changes:'需补充',done:'已完成',terminated:'已终止'};
const terminal=(h:HandoffSummary)=>['declined','expired','stopped','withdrawn','superseded'].includes(h.state.external);
function requestWaitingLabel(r:CollaborationRequest){
 const who=r.waitingFor==='local'?'本地':'对方';
 return r.state==='sent'?`等待${who}处理`:r.state==='prepared'?`尚未发送 · 预期${who}处理`:`原等待方：${who}`;
}
export function activeExecutor(v:CollaborationView|null){
 if(!v?.adoptedHandoffId)return null;
 return v.facts.findLast(f=>f.handoffId===v.adoptedHandoffId&&f.applied&&['accepted','adopted'].includes(f.kind))?.github?.login??
  v.handoffs.find(h=>h.id===v.adoptedHandoffId)?.recipient??null;
}
export function externalSummary(v:CollaborationView|null,never:boolean){const h=v?.handoffs.find(h=>h.id===v.currentHandoffId)??v?.handoffs.findLast(h=>!!h.state.lastRecordedAt);return h?externalLabels[h.state.external]:never?'尚无已记录的外部交接':'外部交接待核对';}
function baseline(c:CollaborationController){const v=c.view!;return {workspaceId:v.item.workspaceId,id:v.item.id,operationId:crypto.randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};}
function Message({code}:{code:string|null}){return code?<p className="callout warning" role="alert">{errorText[code]??'本次操作未完成，准确记录和当前输入保留，请核对原结果。'}</p>:null;}
export function CollaborationPanel({c,b,canNew,recoveryId,onReadBrief,onEditBrief,target}:{target?:{request:string|null;fact:string|null}|undefined;c:CollaborationController;b:BriefController;canNew:boolean;recoveryId?:string;onReadBrief(n:number):void;onEditBrief():void}){
 const v=c.view,[preparing,setPreparing]=useState<{kind:PrepareHandoffInput['kind'];predecessor:HandoffSummary|null}|null>(null),[reader,setReader]=useState<string|null>(null),[fact,setFact]=useState<{h:HandoffSummary;kind:ManualFactKind}|null>(null),[request,setRequest]=useState<{h:HandoffSummary;kind:CollaborationRequestInput['kind']}|null>(null),[update,setUpdate]=useState<CollaborationRequest|null>(null),[manualSelection,setSelection]=useState<string|null>(null);
 const [auto,autonomous]=useState(false);
 const native=useNative(v?.item.workspaceId,v?.item.id,auto);
 const job=native.data?.jobs[0];
 const reloadCollaboration=()=>{if(v)void createCollaborationClient().view(v.item.workspaceId,v.item.id).then(c.acceptMarket,c.refresh);};
 useEffect(()=>{if(native.data?.jobs.length)reloadCollaboration();},[native.data?.jobs[0]?.updated]);
 const mail=useAgentMail(v?.item.workspaceId,c),market=useMarket(c,()=>{void mail.run();});
 const [checkingReceipt,checking]=useState(false),[unread,warn]=useState(false);
 const held=native.receipt.pending?native.receipt:market.receipt.pending?market.receipt:mail.receipt.pending?mail.receipt:null;
 async function verify(){
  if(!v||!held||checkingReceipt)return;
  checking(true);warn(false);
  try{
   const read=held===native.receipt?await native.run():held===market.receipt?await market.readLocal():await mail.run();
   if(!read)throw Error();
   const latest=await createCollaborationClient().view(v.item.workspaceId,v.item.id);
   c.acceptMarket(latest);
   if(held===native.receipt)native.clearError();
   held.release();
  }catch{warn(true);}finally{checking(false);}
 }
 const verifyFirst=!!held||mail.view?.threads.some(t=>t.mode==='direct'&&['pending','unknown'].includes(t.entries[0]?.status??''));
 useEffect(()=>{if(verifyFirst){setPreparing(null);autonomous(false);}},[verifyFirst]);
 const mailed=(id:string|undefined)=>mail.view?.threads.find(t=>t.mode==='direct'&&t.handoffId===id);
 const requested=target?.request??target?.fact;
 const source=target?.request!=null&&target.fact!=null?undefined:target?.request!=null
  ?v?.requests.find(r=>r.id===target.request):v?.facts.find(f=>f.id===target?.fact);
 const selection=manualSelection??source?.handoffId??'current';
 const original=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  if(original.current&&manualSelection===null){
   original.current.scrollIntoView({block:'center'});
   original.current.focus({preventScroll:true});
  }
 },[source?.id,manualSelection]);
 const current=v?.handoffs.find(h=>h.id===v.currentHandoffId),adopted=v?.handoffs.find(h=>h.id===v.adoptedHandoffId),latest=v?.handoffs.at(-1),chosen=v?.handoffs.find(h=>h.id===selection)??current??latest;
 const known=current??v?.handoffs.findLast(h=>!!h.state.lastRecordedAt);
 const channel=v?.facts.some(f=>f.handoffId===known?.id&&f.source==='device')?(known?.note.startsWith('邮件自主接单 ·')?'邮件自主接单':known?.note.startsWith('本机 Agent ·')?'本机 Agent':'我的设备'):v?.facts.some(f=>f.handoffId===known?.id&&f.source==='github')?'GitHub 回执':mailed(known?.id)?'邮件交接':'人工登记';
 const published=v?.handoffs.find(h=>h.id===market.value?.current?.offer)??current??v?.handoffs.findLast(h=>h.state.send==='sent')??latest;
 const rows=!v?[]:selection==='all'?v.handoffs.slice().reverse():selection==='current'?[...new Map([current,...v.handoffs.filter(h=>h.id!==current?.id&&h.state.external==='prepared'||h.kind==='update'&&!terminal(h)&&h.id!==adopted?.id)].filter((h):h is HandoffSummary=>!!h).map(h=>[h.id,h])).values()]:chosen?[chosen]:[];
 return <>{requested!=null&&v&&!c.failed&&!source&&<p role="alert" className="callout warning">未找到原协作记录，已保留原地址。</p>}{c.failed&&<div className="callout warning" role="alert">交接记录暂不可读，已有快照保留，不代表没有交接。<button className="text-link" onClick={c.refresh}>重试交接读取</button></div>}{c.storageFailure&&<Message code="LOCAL_DATA_INVALID"/>}<Message code={c.failure}/>
 {c.pending.length>0&&<section className="callout warning" aria-label="本任务交接待核结果"><p>原请求已保全；核对结果前暂停新写，不自动改用当前版本。</p>{c.pending.map(p=><div key={p.input.operationId} className={recoveryId===p.input.operationId?'recovery-highlight':''}><p>{p.kind==='file'?`文件：${p.input.name}`:'准确交接原操作'} · <code>{p.input.operationId}</code></p><button className="btn secondary small" disabled={c.busy} onClick={()=>{void c.recover(p);}}>核对{p.kind==='file'?'文件保全':'交接'}原结果</button>{p.kind==='file'&&<label className="field"><span>必要时重选相同原文件继续</span><input type="file" disabled={c.busy} onChange={e=>{const f=e.target.files?.[0];if(f)void c.upload(f,p);}}/></label>}</div>)}</section>}
 <section className="card collaboration-panel"><header className="card-header"><div><h2>外发与进展</h2><p>管理准确要求与协作事实，执行在外部完成</p></div>{v&&!verifyFirst&&!current&&!job?.canStop&&!market.value?.intent&&<button className="btn primary small" disabled={!c.canWrite||!canNew||!b.view?.current||!!current} onClick={()=>{autonomous(false);setPreparing({kind:latest?'reassign':'initial',predecessor:latest??null});}}>外发任务</button>}</header>
 {v&&<NativeProgress d={native} task={v.item.id}/>}
 {!v?<p className="card-body" role="status">正在读取准确交接…</p>:<><div className="collaboration-status"><div><span>本地管理</span><strong className="badge subtle">{v.item.status==='queued'&&current?.state.accepted?'已承接待开始':localLabels[v.item.status]}</strong></div><div><span>外部最后已知</span><strong>{known?externalLabels[known.state.external]:latest?externalLabels[latest.state.external]:v.priorHistoryUnknown?'原外部交接待核对':'尚无已记录的外部交接'}</strong><small>{known?.state.lastRecordedAt?`${channel} · ${formatTime(known.state.lastRecordedAt)}`:'没有可信渠道实时回执'}{current?.state.paused?' · 外部暂停':''}{current?.state.blocked?' · 有阻塞':''}</small></div></div>
 <div className="collaboration-refresh"><div><strong>进展按需接收到本地</strong><p>手工事实按实际依据登记。外部进展以上次核对为准。</p><small>本地记录时间 {known?.state.lastRecordedAt?formatTime(known.state.lastRecordedAt):'尚无准确记录'}</small></div><button className="btn secondary small" onClick={c.refresh}><Icon name="refresh" size={12}/>核对本地记录</button></div>
 {held?<div className="callout warning" role="status">未取得提交回执。核对前暂停新外发，不会重新提交。
  <button className="text-link" disabled={checkingReceipt} onClick={()=>void verify()}>{native.receipt.pending?'核对 Agent 派单记录':market.receipt.pending?'核对市场派单记录':'核对邮件投递记录'}</button>
  {unread&&<p>暂时读不到完整记录，请稍后重试核对。</p>}
 </div>:verifyFirst&&<p className="callout warning" role="status">投递结果待核，请先刷新本地往来并核对原记录。核对前暂停新外发。</p>}
 <MailHistory mail={mail} collaboration={v} disabled={!c.canWrite}/>
 {mail.view&&!mail.error&&market.value?.current?.active&&!mail.view.threads.some(t=>t.mode==='notice'&&t.handoffId===market.value?.current?.active)&&
  <p className="small muted">本版市场提醒 · 本机未选或无可核记录</p>}
 <MarketProgress market={market}/>
 <div className="collaboration-versions">{[{label:'当前保存版',number:b.view?.current?.version,detail:'本地修订，不自动交接',h:null},{label:'本次发布 / 交接版',number:published?.briefVersion,detail:'完整正文与资料固定',h:published?.id??null},{label:'对方确认采用版',number:adopted?.briefVersion,detail:'收到明确确认后才成立',h:adopted?.id??null}].map(x=><div key={x.label}><span>{x.label}</span>{x.number?<button className="text-link" onClick={()=>x.h?setReader(x.h):onReadBrief(x.number!)}>说明书 v{x.number}</button>:<strong className="small muted">{x.label==='当前保存版'&&b.readFailure?'暂不可核':'尚无准确版本'}</strong>}<small>{x.detail}</small></div>)}</div>
 {b.view?.current&&adopted&&b.view.current.version!==adopted.briefVersion&&<p className="collaboration-version-warning">当前保存内容已有修订；对方仍按原准确要求工作，新要求须明确交接并收到采用确认。</p>}
 {current&&<div className="collaboration-actions"><button className="btn secondary small" disabled={!!verifyFirst||!c.canWrite||!canNew||!b.view?.current||!!market.value?.intent||!!market.value?.current?.offer||!!market.value?.current?.stopping} onClick={()=>setPreparing({kind:'update',predecessor:current})}>核对并交接新版要求</button><button className="text-link small" onClick={()=>setReader(current.id)}>查看交接</button></div>}
 <div className="collaboration-history-select"><label htmlFor={`handoff-history-${v.item.id}`}>查看交接</label><select id={`handoff-history-${v.item.id}`} value={selection} onChange={e=>setSelection(e.target.value)}><option value="current">当前有效委托与待确认新版</option><option value="all">全部交接记录 · {v.handoffs.length}</option>{v.handoffs.map(h=><option key={h.id} value={h.id}>交接 {h.sequence} · v{h.briefVersion} · {h.recipient}</option>)}</select></div>
 <div className="collaboration-handoffs">{rows.length?rows.map(h=><article className="handoff-card" key={h.id}><header><strong>{h.id===v.currentHandoffId?'当前有效委托':h.kind==='update'&&!terminal(h)&&h.id!==v.currentHandoffId&&h.id!==v.adoptedHandoffId?'新版交接 · 尚未成为有效要求':'准确交接记录'} · {h.sequence}</strong><AssistantEntry className="text-link small" target={{kind:'task',object:v.item.id,part:'handoff',record:h.id,version:h.sequence}}>讨论这次交接</AssistantEntry><span className="badge subtle">{market.linked(h.id)?h.state.send==='sent'?'市场已发布':'无发布回执':h.state.send==='sent'?'已登记发送':'未登记发送'}</span></header><p>说明书 v{h.briefVersion} · {market.linked(h.id)?'GitHub 任务市场':h.note.startsWith('邮件自主接单 ·')&&v.facts.some(f=>f.handoffId===h.id&&f.source==='device')?'邮件自主接单':v.facts.some(f=>f.handoffId===h.id&&f.source==='device')||h.note.startsWith('我的设备 ·')?'我的设备':mailed(h.id)?'邮件直发':'手工交接'}</p><dl><dt>接收对象</dt><dd>{h.recipient}</dd><dt>已知进展</dt><dd>{externalLabels[h.state.external]}{h.state.blocked?' · 阻塞':''}{h.state.paused?' · 暂停':''}</dd><dt>对外范围</dt><dd>{h.visibility==='restricted'?'受限共享 · 本次选材':'公开摘要 · 本次选材'}</dd><dt>本地操作者</dt><dd>{h.actor.name} · {formatTime(h.preparedAt)}</dd></dl><div className="collaboration-actions"><button className="btn secondary small" onClick={()=>setReader(h.id)}><Icon name="file" size={13}/>查看准确工作要求与资料</button><button className="text-link small" disabled={!c.canWrite||market.linked(h.id)||v.facts.some(f=>f.source==='device'&&f.handoffId===h.id)||!!job?.canStop} onClick={()=>setFact({h,kind:'sent'})}>登记手工交接与进展</button></div>{h.kind==='update'&&h.id!==v.currentHandoffId&&h.id!==v.adoptedHandoffId&&!terminal(h)&&<p className="small muted">旧要求继续有效；发送新版不自动切换对方采用要求。</p>}</article>):<Empty title={v.handoffs.length?'当前没有有效委托':'尚未准备外发'} action={v.handoffs.length?<button className="btn secondary small" onClick={()=>setSelection('all')}>查看原交接记录</button>:undefined}>先核对当前保存的正文、接收对象和本次选材；准备材料不会产生外发事实。</Empty>}</div></>}
 </section>
 {v&&chosen&&!job?.canStop&&<Panel title="协作沟通与管理" action={<button className="btn secondary small" disabled={!c.canWrite||market.linked(chosen.id)} onClick={()=>setRequest({h:chosen,kind:'clarification'})}>记录澄清 / 阻塞</button>}><div className="collaboration-communication"><p className="small muted">消息、阻塞与控制请求均关联准确交接 {chosen.sequence}；每项澄清独立保留。</p>{v.requests.filter(r=>r.handoffId===chosen.id).map(r=><article key={r.id} tabIndex={-1} data-dispatch-source={r.id} ref={source===r?original:undefined}><header><strong>{r.kind==='stop'?'停止请求':r.kind==='withdraw'?'撤回请求':'澄清 / 协作消息'} #{r.sequence}</strong><span className="badge subtle">{{prepared:'草稿未发送',sent:'已登记手工发送',answered:'已记录答复',cancelled:'已取消未发请求'}[r.state]}</span></header><p>{r.message}</p><p className="small muted">{r.actor.name} · {formatTime(r.createdAt)} · {requestWaitingLabel(r)}</p>{r.updates.map(e=><section className="collaboration-request-update" key={e.id}><p>{e.action==='answer'?'实际答复':e.action==='sent'?'登记已手工发送':'取消未发请求'}{e.response?'：'+e.response:''}</p><p className="small muted">{e.actor.name} · 人工登记 {formatTime(e.recordedAt)} · 外部发生 {e.occurredAt?formatTime(e.occurredAt):'未知'}</p></section>)}{['prepared','sent'].includes(r.state)&&<button className="text-link small" disabled={!c.canWrite} onClick={()=>setUpdate(r)}>处理此请求</button>}</article>)}
 {v.facts.filter(f=>f.handoffId===chosen.id).filter((f,i,all)=>i>=all.length-8||source===f).map(f=><article key={f.id} tabIndex={-1} data-dispatch-source={f.id} ref={source===f?original:undefined}><header><strong>{f.source==='github'&&f.kind==='sent'?'市场已发布':factLabels[f.kind]}</strong><span className="small muted">{f.source==='device'?(chosen.note.startsWith('邮件自主接单 ·')?'邮件签名回执':'设备回执'):f.source==='github'?'GitHub 已核对':f.applied?'人工登记':'历史留痕 · 未推进当前'}</span></header><p>{f.evidence||'仅记录本地准备动作'}</p><p className="small muted">{f.actor.name} · 本地登记 {formatTime(f.recordedAt)} · 外部发生 {f.occurredAt?formatTime(f.occurredAt):'未知'}</p>{f.rightsDisposition&&<p className="small muted">旧资格处置：{f.rightsDisposition}</p>}</article>)}
 <div className="collaboration-actions"><button className="btn secondary small" disabled={!c.canWrite||market.linked(chosen.id)||chosen.state.send!=='sent'||terminal(chosen)} onClick={()=>setFact({h:chosen,kind:'resend'})}>补发原要求</button><button className="btn secondary small" disabled={!c.canWrite||market.linked(chosen.id)||terminal(chosen)||chosen.state.send!=='sent'} onClick={()=>setRequest({h:chosen,kind:chosen.state.accepted?'stop':'withdraw'})}>{chosen.state.accepted?'请求外部停止':'请求撤回'}</button><button className="btn secondary small" disabled={!c.canWrite||!canNew} onClick={()=>setPreparing({kind:'reassign',predecessor:chosen})}>准备改派草稿</button><button className="text-link small" disabled={!c.canWrite||['done','terminated'].includes(v.item.status)} onClick={()=>setFact({h:chosen,kind:'local_terminated'})}>本地管理终止</button></div><p className="small muted">撤回或停止请求需要外部确认。本地终止、关闭应用和离线均不代表外部工作已经停止。</p></div></Panel>}
 {preparing&&v&&!verifyFirst&&<PrepareDialog key={v.item.id} auto={auto} native={native} autonomous={autonomous} mail={mail} market={market} c={c} b={b} kind={preparing.kind} predecessor={preparing.predecessor} onClose={()=>{autonomous(false);setPreparing(null);}} onDispatched={reloadCollaboration} onEditBrief={onEditBrief} onPrepared={h=>{setPreparing(null);setReader(h.id);}}/>}
 {reader&&v&&<HandoffReader c={c} id={reader} onClose={()=>setReader(null)}/>}{fact&&v&&<FactDialog c={c} h={fact.h} kind={fact.kind} onClose={()=>setFact(null)}/>}{request&&v&&<RequestDialog c={c} h={request.h} kind={request.kind} onClose={()=>setRequest(null)}/>}{update&&v&&<RequestUpdateDialog c={c} request={update} onClose={()=>setUpdate(null)}/>}
 </>;
}
function DraftStatus({c,bad,conflict,rebase}:{c:CollaborationController;bad:boolean;conflict:boolean;rebase():void}){return <>{bad&&<Message code="LOCAL_STORAGE"/>}<Message code={c.failure}/>{conflict&&<div className="callout warning"><p>基准已有变化，原稿与选择保留；请先核对当前记录和本次要求。</p><button type="button" className="text-link" disabled={!c.canWrite} onClick={rebase}>已核对，以当前记录继续此稿</button></div>}</>;}
function PrepareDialog({auto,native,autonomous,onDispatched,market,mail,c,b,kind,predecessor,onClose,onPrepared,onEditBrief}:{auto:boolean;native:ReturnType<typeof useNative>;autonomous:(active:boolean)=>void;onDispatched():void;mail:AgentMail;market:MarketController;c:CollaborationController;b:BriefController;kind:PrepareHandoffInput['kind'];predecessor:HandoffSummary|null;onClose():void;onPrepared(h:Handoff):void;onEditBrief():void}){
 const v=c.view!,saved=b.view?.current,initial:PrepareHandoffInput={...baseline(c),expectedBriefVersion:saved?.version??0,kind,predecessorId:predecessor?.id??null,recipient:kind==='update'?predecessor?.recipient??'':'',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:false,note:''};
 const updatingMarket=kind==='update'&&!!predecessor&&market.linked(predecessor.id);
 const priorMail=kind==='update'&&predecessor?mail.view?.threads.find(t=>t.mode==='direct'&&t.handoffId===predecessor.id)?.contact:undefined;
 const {draft,change,clear,bad,restored}=useCollaborationDraft(v.actor.id,`prepare-${kind}-${predecessor?.id??'first'}`,{...initial,executionDraft:'',mailKey:priorMail?.key??'',mailRevision:priorMail?.rev??0,inviteLine:'',localChannel:(priorMail?'direct':updatingMarket?(predecessor?.recipient==='开放领取'?'open':'directed'):kind==='update'?'manual':'direct') as 'manual'|'copy'|'directed'|'open'|'direct'|'invite'}),[preview,setPreview]=useState<Awaited<ReturnType<typeof api.preview>>|null>(null),[checking,setChecking]=useState(false),[error,setError]=useState<string|null>(null),[file,setFile]=useState<File|null>(null),[materials,setMaterials]=useState<Record<string,StoredContent>>({}),[previous,setPrevious]=useState<Handoff|null>(null),[previousFailed,setPreviousFailed]=useState(false),[readFailure,setReadFailure]=useState(false),[readEpoch,setReadEpoch]=useState(0),[useSaved,setUseSaved]=useState(!b.dirty);
 const fileControl=useRef<HTMLInputElement>(null),mailTrigger=useRef<HTMLButtonElement>(null);
 const {localChannel,mailKey,mailRevision,inviteLine,executionDraft,...form}=draft;
 const [omit,omitOnce]=useState(false);
 const d:PrepareHandoffInput=omit?{...form,omitBackground:true}:form;
 const [adding,setAdding]=useState(false),[review,setReview]=useState<{draft:MailDraft;preview:MailPreview}>(),[sync,setSync]=useState(false);
 const [addressError,invalidAddress]=useState('');
 const [hint,setHint]=useState<{channel:string;recipient:string}>();
 const byMail=localChannel==='direct'||localChannel==='invite',inviting=localChannel==='invite';
 const contacts=mail.view?.contacts.filter(x=>x.enabled)??[];
 const original=priorMail?.rev===0?priorMail:priorMail&&contacts.find(x=>sameMailRecipient(x,priorMail));
 const once=localChannel==='direct'&&(!mailKey||priorMail?.rev===0);
 const temporary:MailContact|undefined=once&&d.recipient&&!addressError?
  {key:'',rev:0,email:d.recipient,name:'本次收件人',github:'',type:'person',preferred:false,enabled:true}:undefined;
 const contact=once?temporary:contacts.find(x=>x.key===mailKey&&x.rev===mailRevision&&(kind!=='update'||x===original));
 const invalidLine=inviting&&(Array.from(inviteLine).length>80||/[\r\n]/u.test(inviteLine));
 const remote=localChannel==='open'||localChannel==='directed';
 const canNotify=localChannel==='directed'&&!(kind==='update'&&market.value?.current?.worker);
 const notice=useMarketNotice(canNotify?v.item.workspaceId:undefined,mail,d.recipient,kind==='update',v.item.priority,executionDraft,value=>change({executionDraft:value}));
 const blocked=canNotify&&notice.invalid||market.busy||mail.busy||byMail&&(!contact||!mail.view?.from||invalidLine||!inviting&&(!!file||readFailure))||remote&&(!market.value||!market.route||kind==='reassign'&&!!v.currentHandoffId||!!market.value?.intent||d.visibility!=='restricted');
 const [more,showMore]=useState(false),[directory,showContacts]=useState(false);
 const [confirming,confirm]=useState('');
 const body=useRef<HTMLDivElement>(null);
 const active:DispatchTab=more||!byMail?'more':'email';
 const locked=!!(c.busy||c.uploading||market.busy||mail.busy||native.busy);
 const conflict=d.expectedRevision!==v.item.revision||d.expectedCollaborationRevision!==v.revision||d.expectedBriefVersion!==(saved?.version??0);
 const agentBlocked=!saved||!!v.currentHandoffId||bad||conflict||!c.canWrite||!!market.value?.intent||!!native.data?.jobs[0]?.canStop||b.dirty;
 function switchTab(next:DispatchTab){
  if(locked||kind==='update')return;
  if(next==='email'){
   if(!byMail||inviting)pick('direct');
  }else{
   chosen.current.channel=true;
   patch({referenceKeys:[],contentIds:[],recipient:d.recipient});
  }
  showMore(next==='more');autonomous(next==='agent');
 }
 function group(marketGroup:boolean){
  const value=marketGroup?(hint?.channel==='open'?'open':'directed'):(hint?.channel==='copy'?'copy':'manual');
  pick(value);
  showMore(false);
 }
 useEffect(()=>{body.current?.scrollTo(0,0);},[more,localChannel,auto]);

 function pick(value:typeof localChannel){
  chosen.current.channel=true;
  if(value==='open'||localChannel==='open')chosen.current.recipient=true;
  if(value==='direct'||value==='invite'){
   const next=(contact?.key?contact:undefined)??(mailKey?undefined:contacts.find(x=>x.preferred));
   selectContact(next,value);
   return;
  }
  mail.clearError();setFile(null);setSync(false);invalidAddress('');
  change({localChannel:value,mailKey:'',mailRevision:0,inviteLine:''});
  let recipient='';
  if(value==='open')recipient='开放领取';
  else if(!remote&&!byMail&&value!=='directed')recipient=d.recipient;
  else if(byMail&&value==='directed'&&contact?.github)recipient=contact.github;
  else if(byMail&&!restored&&hint?.channel===value)recipient=hint.recipient;
  patch({recipient,visibility:'restricted',publicSummary:'',contentIds:[],referenceKeys:[]});
 }
 function selectContact(next:MailContact|undefined,channel:'direct'|'invite'='direct'){
  if(next&&channel===localChannel&&next.key===mailKey&&next.rev===mailRevision&&next.email===d.recipient&&contact)return;
  chosen.current={channel:true,recipient:true};
  mail.clearError();setFile(null);setSync(false);invalidAddress('');
  change({mailKey:next?.key??'',mailRevision:next?.rev??0,localChannel:channel,inviteLine:''});
  patch({recipient:next?.email??'',visibility:'restricted',publicSummary:'',contentIds:[],referenceKeys:[]});
 }
 function typeAddress(raw:string){
  chosen.current={channel:true,recipient:true};
  const email=raw.trim().replace(/@.*$/u,x=>x.toLowerCase());
  mail.clearError();
  invalidAddress(!raw?'':/[\p{C}\u2028\u2029]/u.test(raw)||!/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/u.test(email)?'请只填写一个完整邮箱地址。':
   mail.view?.contacts.some(x=>x.email.toLowerCase()===email.toLowerCase())?'此地址已登记，请选择或恢复原联系人。':
   mail.view?.from?.toLowerCase()===email.toLowerCase()?'不能发给自己。':'');
  patch({recipient:email,referenceKeys:[],contentIds:[]});
 }
 async function reviewMail(){
  if(!byMail||!contact||blocked)return;
  const draft:MailDraft={mode:localChannel,contact:contact.key,rev:contact.rev,line:inviting?inviteLine:'',sync:!inviting&&sync,...(inviting?{}:{input:d})};
  const g=generation.current;
  const result=await mail.run({action:'preview',draft});
  if(alive.current&&g===generation.current&&result&&'token' in result)setReview({draft,preview:result});
 }
 const chosen=useRef({recipient:false,channel:false}),[preferenceError,setPreferenceError]=useState(false);
 useEffect(()=>{
  if(kind!=='initial'||predecessor||restored||bad||v.handoffs.length||c.pending.length)return;
  const ctl=new AbortController();
  void readSettings(v.item.workspaceId,v.actor.id,ctl.signal).then(p=>{
   if(ctl.signal.aborted||!p.revision)return;
   setHint(p);
  }).catch(()=>{if(!ctl.signal.aborted)setPreferenceError(true);});
  return ()=>ctl.abort();
 },[]);
 useEffect(()=>{if(!predecessor)return;const a=new AbortController();void api.handoff(v.item.workspaceId,v.item.id,predecessor.id,a.signal).then(x=>{if(!a.signal.aborted)setPrevious(x.handoff);}).catch(()=>{if(!a.signal.aborted)setPreviousFailed(true);});return()=>a.abort();},[predecessor?.id]);
 useEffect(()=>{
  if(restored||bad||chosen.current.channel||chosen.current.recipient||generation.current!==0)return;
  if(priorMail)selectContact(priorMail);
  else if(kind==='initial'&&!predecessor&&!v.handoffs.length&&!c.pending.length){
   const preferred=contacts.find(x=>x.preferred);
   if(preferred)selectContact(preferred);
  }
 },[mail.view,priorMail]);
 const alive=useRef(true),generation=useRef(0),abort=useRef<AbortController|null>(null);useEffect(()=>()=>{alive.current=false;abort.current?.abort();c.cancelUpload();},[]);
 useEffect(()=>{if(conflict){generation.current++;setReview(undefined);setSync(false);setPreview(null);}},[conflict,byMail]);
 function patch(p:Partial<PrepareHandoffInput>){
  if(byMail&&('contentIds' in p||'referenceKeys' in p))mail.clearPreviewError();
  if('recipient' in p||'expectedBriefVersion' in p){
   setFile(null);setSync(false);
   if(fileControl.current)fileControl.current.value='';
  }
  setReview(undefined);confirm('');
  notice.reset('recipient' in p?'':undefined);
  generation.current++;abort.current?.abort();
  if('recipient' in p||'expectedBriefVersion' in p||'contentIds' in p||'referenceKeys' in p||'visibility' in p)omitOnce(false);
  change({...p,requirementsConfirmed:false});setPreview(null);setChecking(false);setError(null);}
 useEffect(()=>{const a=new AbortController();setReadFailure(false);void Promise.allSettled(d.contentIds.map(id=>files.get(v.item.workspaceId,id,a.signal))).then(xs=>{if(a.signal.aborted)return;setReadFailure(xs.some(x=>x.status==='rejected'));setMaterials(old=>Object.assign({},old,...xs.flatMap(x=>x.status==='fulfilled'?[{[x.value.content.id]:x.value.content}]:[])));});return()=>a.abort();},[d.contentIds.join(),readEpoch]);
 async function check(){abort.current?.abort();const a=new AbortController();abort.current=a;const g=generation.current;setChecking(true);try{const p=await api.preview(d,a.signal);if(alive.current&&!a.signal.aborted&&g===generation.current){setPreview(p);setError(null);}}catch(e){if(alive.current&&!a.signal.aborted)setError(e instanceof Error&&'code'in e?String(e.code):'NETWORK_ERROR');}finally{if(alive.current&&!a.signal.aborted)setChecking(false);}}
 async function upload(){if(!file)return;const g=generation.current;const result=await c.upload(file);if(!alive.current||g!==generation.current)return;if(result){if(fileControl.current)fileControl.current.value='';setMaterials(old=>({...old,[result.id]:result}));if(!byMail)patch({contentIds:[...new Set([...d.contentIds,result.id])]});setFile(null);}}
 useEffect(()=>{if(auto||more||inviting||byMail&&!contact||conflict||bad||!d.recipient.trim()||!c.canWrite)return;const timer=setTimeout(()=>{void check();},250);return()=>{clearTimeout(timer);abort.current?.abort();};},[auto,more,localChannel,contact?.rev,d.recipient,d.visibility,d.publicSummary,d.referenceKeys.join(),d.contentIds.join(),d.note,d.expectedRevision,d.expectedCollaborationRevision,d.expectedBriefVersion,d.omitBackground,conflict,c.canWrite]);
 const candidates=[...new Map([...Object.values(materials),...c.uploads].map(x=>[x.id,x])).values()];
 const outgoing=handoffBody(saved?.body??'');
 const cannotSubmit=auto||more||blocked||!c.canWrite||bad||conflict||!!predecessor&&!previous||!inviting&&(!preview||checking||!useSaved||preview.warnings.length>0&&!d.requirementsConfirmed);
 const details=preview&&!byMail&&<section className="callout"><strong>接收方可见内容 · {d.recipient}</strong>
 <p>{v.item.name} · 说明书 v{preview.snapshot.brief.version}</p>
 <pre className="body-copy">{preview.snapshot.brief.body}</pre>
 {preview.snapshot.references.map(r=><p key={r.key}>{r.reference.kind==='input'?r.reference.title:r.reference.metadata.label+' v'+r.reference.version}</p>)}
 {preview.snapshot.materials?.map(m=><details key={m.sourceFingerprint}><summary>{m.title} · {m.versionLabel}</summary><pre className="body-copy">{m.body??'仅元数据'}</pre></details>)}
 {preview.snapshot.contents.map(f=><p key={f.id}>{f.name} · {f.sizeBytes} 字节 <a className="text-link" href={'/api/contents/'+f.id+'/bytes'} download>下载本次原件核对</a></p>)}</section>;
 const fingerprint=byMail||!preview?'':JSON.stringify([localChannel,d,remote?market.route:null,canNotify?notice.request:null]);
 const reviewing=!!confirming&&confirming===fingerprint&&!cannotSubmit;
 useEffect(()=>{if(confirming&&!reviewing)confirm('');},[confirming,reviewing]);
 if(auto&&saved)return <SendNative key={saved.version} d={native} v={v} brief={saved} blockedByTask={agentBlocked}
  onClose={onClose} external={switchTab} done={()=>{clear();onClose();onDispatched();}}/>;
 const disabled=kind==='update'||locked;
 const tabs=kind!=='update'&&<DispatchTabs active={active} choose={switchTab} disabled={disabled} agentDisabled={agentBlocked}/>;
 const prompt=more?'通过市场找人领取，或准备好材料自行转交。':byMail?inviting?'仅邀请 · 不带任务材料':'对方直接回复邮件，自行决定是否承接。':remote?'预览后才发布到私有仓。':'材料由你转交，准备完成不会自动发送。';
 const summary=saved&&<section className="handoff-brief-check"><div className="am-row"><strong>{v.item.name}</strong><small>说明书 v{saved.version} · 已保存</small></div><div className="mf-body">{outgoing.body}</div></section>;
 function prepare(){
  if(cannotSubmit||!reviewing)return;
  if(remote){
   void market.run('publish',{input:d,operationId:d.operationId,mode:localChannel,...(canNotify&&notice.request?{mail:notice.request}:{})}).then(ok=>{if(ok&&alive.current){clear();onClose();}});
   return;
  }
  void c.command(d).then(r=>{if(alive.current&&r?.handoff){clear();onPrepared(r.handoff);}});
 }
 return <><Dialog className="collaboration-dialog agent-mail-dialog dispatch-dialog" wide title={kind==='initial'?'外发任务':kind==='update'?'交接新版要求':'核对并准备改派'} description={prompt} onClose={onClose} busy={c.busy||market.busy||mail.busy}>
 {tabs}
 {more?<><div className="dialog-body dispatch-more">
  <div className="dispatch-groups">
   <button type="button" aria-label="GitHub 任务市场" onClick={()=>group(true)}><Icon name="globe" size={21}/><span>GitHub 任务市场<small>指定账号或开放领取</small></span></button>
   <button type="button" aria-label="手工交接" onClick={()=>group(false)}><Icon name="file" size={21}/><span>手工交接<small>自行转交、复制或导出</small></span></button>
  </div>{summary}
 </div><footer className="dialog-footer"><small>选择后再核对材料</small><button className="btn secondary" onClick={onClose}>取消</button></footer></>:
 <form data-channel={localChannel} onSubmit={e=>{e.preventDefault();if(cannotSubmit)return;
  if(byMail)void reviewMail();else confirm(fingerprint);
 }}><div ref={body} className="dialog-body collaboration-confirm"><DraftStatus c={c} bad={bad} conflict={conflict} rebase={()=>{setSync(false);patch({...baseline(c),expectedBriefVersion:saved?.version??0,contentIds:[],referenceKeys:[]});}}/><Message code={error}/>{predecessor&&<p className="callout">原交接 {predecessor.sequence} · {predecessor.recipient} · v{predecessor.briefVersion}。{kind==='update'?'原要求继续有效，直到明确收到新版采用确认。':'准备草稿不会终止旧委托。旧方确认停止后，本轮执行权结束，原仓成员仍可读取历史资料。'}</p>}
  {preferenceError&&<p role="status">暂时读不到协作偏好，可手工填写接收对象与交接方式。</p>}
  {remote&&market.error&&<p className="callout warning" role="alert">{market.error}</p>}
 <fieldset disabled={c.busy||market.busy||mail.busy}>
 {byMail?<div className="am-compose">
  <div className="am-row">
   <strong>收件人</strong>
   <div className="collaboration-actions">
    {kind!=='update'&&<>
     <button type="button" className="text-link" onClick={()=>showContacts(true)}>联系人</button>
     <button type="button" className="text-link" onClick={()=>{mail.clearError();setAdding(true);}}>添加对象</button>
     {inviting&&<button type="button" className="text-link" onClick={()=>pick('direct')}>返回直发</button>}
    </>}
   </div>
  </div>
  {!once&&<div className="am-row">{contact?<><span>{contact.name}</span><strong>{contact.email}</strong></>:<small>请选择联系人</small>}</div>}
  {once&&<label className="field">
   <input aria-label="收件人邮箱" inputMode="email" placeholder="一个完整邮箱地址" required autoComplete="off" autoCapitalize="none"
    readOnly={kind==='update'} value={d.recipient} onChange={e=>typeAddress(e.target.value)}
    onPaste={e=>{if(/[\p{C}\u2028\u2029]/u.test(e.clipboardData.getData('text'))){e.preventDefault();typeAddress('');invalidAddress('请勿粘贴换行或隐藏字符。');}}}/>
   {d.recipient.length>32&&<small>{d.recipient}</small>}
   {addressError&&<small role="alert">{addressError}</small>}
  </label>}
  {mailKey&&!contact&&<p role="alert" className="callout warning">
   {original?<>原对象资料有更新，请确认仍是 {original.name} · {original.email}。 <button type="button" className="text-link" onClick={()=>selectContact(original)}>重新核对原对象</button></>:
    kind==='update'?'无法核对原对象与原邮箱，请在外部协作中核对。新版要求不能换人。':'对象已变更、停用或暂不可读，请核对后重新选择。'}
  </p>}

  {!mail.view?.from&&<div className="callout warning">请先在「设置 → 外部协作」连接发件邮箱，或在「更多方式」选择手工交接。 <button className="text-link" type="button" onClick={()=>void mail.run({action:'check'})}>检查连接</button></div>}
  {inviting&&<><label className="field"><span>邀请短句 · 可选</span>
   <textarea rows={2} aria-label="邀请短句" disabled={!contact} value={contact?inviteLine:''} onChange={e=>{mail.clearError();change({inviteLine:e.target.value});}}/>
   <small>短句将原文发给对方，勿写敏感内容。单行纯文本，不含链接或命令。{contact?Array.from(inviteLine).length:0} / 80</small>
  </label><p className="callout">只发邀请，不带任务标题、说明书或附件。请在邮箱查看回复，再决定是否正式交接。</p>
  {invalidLine&&<p role="alert" className="callout warning">请用一行写完，最多 80 字。</p>}</>}
 </div>:<>
 <div className="am-row"><strong>{remote?'GitHub 任务市场':'手工交接'}</strong>
 {kind!=='update'&&<button type="button" className="text-link" onClick={()=>switchTab('more')}>更换方式</button>}</div>
 <div className="form-grid"><div className="field"><span>{remote?'领取范围':'交接方式'}</span>
 <div className="op-tabs dispatch-mode" role="group" aria-label={remote?'领取范围':'手工交接方式'}>
 {(remote?(['directed','open'] as const):(['manual','copy'] as const)).map(k=>
  <button type="button" key={k} aria-pressed={localChannel===k} disabled={disabled||remote&&!market.route}
   onClick={()=>{if(k!==localChannel)pick(k);}}>{{directed:'定向安排',open:'开放领取',manual:'准备交接',copy:'复制／导出'}[k]}</button>)}
 </div></div>{localChannel!=='open'&&<label className="field"><span>{remote?'接收对象 · GitHub 登录名':'接收对象'}</span><input name="handoffRecipient" required maxLength={200} value={d.recipient} disabled={kind==='update'} onChange={e=>{chosen.current.recipient=true;patch({recipient:e.target.value,contentIds:[],referenceKeys:[]});}}/></label>}</div></>}
 {!inviting&&<>
 {canNotify&&notice.address(login=>{chosen.current.recipient=true;patch({recipient:login,referenceKeys:[],contentIds:[]});})}
 {remote&&<div className="callout"><strong>{market.route?market.route.login+' · '+market.route.repo:'请先在设置中核对原市场连接'}</strong>
 {!market.route&&<> · <a href="/settings#mail-collaborators" target="_blank" rel="noreferrer">打开市场设置</a></>}
 <p>私有仓成员可读本次说明书和选中材料。{updatingMarket?'沿原发布范围与承接身份。':localChannel==='open'?'允许一名成员领取。':'仅指定账号可以领取，定向不会隐藏仓内材料。'}</p>
 <p>文件合计上限 700 KB，含正文及编码的完整包须小于 980 KB。只在点击发布后发送。</p></div>}
 {localChannel==='copy'&&<p className="small muted">准备后在准确材料中复制或导出 Markdown，再自行交给接收对象。</p>}
 {!byMail&&<label className="field"><span>对外范围</span><select name="handoffVisibility" disabled={remote} value={d.visibility} onChange={e=>patch({visibility:e.target.value as PrepareHandoffInput['visibility'],publicSummary:''})}><option value="restricted">受限共享 · 本次选材</option><option value="public">公开摘要 · 明确选材</option></select></label>}{d.visibility==='public'&&<label className="field"><span>可公开摘要</span><textarea name="handoffPublicSummary" required rows={3} maxLength={20000} value={d.publicSummary} onChange={e=>patch({publicSummary:e.target.value})}/></label>}
 <section className="handoff-brief-check">{b.dirty&&<label className="checkbox-row"><input type="checkbox" name="useSavedBrief" checked={useSaved} onChange={e=>setUseSaved(e.target.checked)}/>有未保存修改；本次明确按当前保存版交接，编辑稿继续保留。</label>}<div className="am-row"><h3>准确工作要求 · 说明书 v{d.expectedBriefVersion}</h3><button className="text-link small" type="button" onClick={()=>{onClose();onEditBrief();}}>返回说明书核对 / 保存</button></div>{!byMail&&<p className="small muted">{v.item.name} · {v.item.code} · {v.item.projectId?'项目内任务':v.item.caseId?'Case 直属':'独立任务'}。只取明确保存版，不自动使用编辑稿。</p>}{saved&&saved.version===d.expectedBriefVersion?<>
 {!byMail&&<p className="small muted">本人备注不随单提供。涉及交付、期限或验收要求的变更请保存新版。</p>}
 {!!outgoing.removed.length&&<label className="checkbox-row"><input type="checkbox" checked={!!d.omitBackground} onChange={e=>{omitOnce(e.target.checked);patch({});}}/>仅本次移除 {outgoing.removed.length} 行内部背景，已核实不改变要求</label>}
 {byMail?<div className="mf-body">{omit?outgoing.body:saved.body}</div>:<details open={!canNotify}><summary>阅读完整正文</summary><BriefDocument version={saved} prefix="handoff-confirm"/></details>}</>:<Message code="REVISION_CONFLICT"/>}</section>
 <Message code={previousFailed?'HANDOFF_CONFLICT':null}/>{previous&&<details className="handoff-comparison"><summary>与原交接 {previous.sequence} 的准确要求差异</summary><h4>原准确正文</h4><pre>{previous.snapshot.brief.body}</pre><h4>本次保存正文</h4><pre>{saved?.body??'暂不可读'}</pre><p>原选材 {previous.snapshot.references.length} 项 / 文件 {previous.snapshot.contents.length} 个；本次选择 {d.referenceKeys.length} 项 / 文件 {d.contentIds.length} 个。下方可逐项核对，不自动换版。</p></details>}<h3>{byMail?'随信发送的材料':'本次选材'}</h3>{byMail&&saved?<div className="am-row mf-brief"><strong>任务说明书-v{saved.version}.md</strong><span>必带附件 · {new TextEncoder().encode(omit?outgoing.body:saved.body).length} 字节</span></div>:<p className="small muted">选材可留空。只提供明确勾选的准确资料。普通链接保留说明，不获取正文或授予云访问。</p>}{saved?.materials?.map(m=><label className="checkbox-row handoff-choice" key={m.key}><input type="checkbox" name="handoffMaterial" disabled={byMail&&!m.bodySha256} value={m.key} checked={d.referenceKeys.includes(m.key)} onChange={e=>patch({referenceKeys:e.target.checked?[...d.referenceKeys,m.key]:d.referenceKeys.filter(k=>k!==m.key)})}/><span>{m.title}{byMail&&requiredMailItems(saved.body).some(x=>!x.file&&x.name===m.title.normalize('NFC'))&&' · 必需'} · {m.versionLabel}{m.reference.kind==='knowledge'&&<> · <span className="handoff-knowledge-code" title={m.reference.id}>{knowledgeCode(m.reference.id)}</span> · {b.view?.knowledgeCategories?.[m.key]??'分类待核'}</>} · {materialRangeLabel(m)}{byMail&&!m.bodySha256&&' · 无准确正文，不可随信发送'}</span></label>)}{saved?.references.map(r=><label className="checkbox-row handoff-choice" key={handoffReferenceKey(r)}><input type="checkbox" name="handoffReference" disabled={byMail} value={handoffReferenceKey(r)} checked={d.referenceKeys.includes(handoffReferenceKey(r))} onChange={e=>patch({referenceKeys:e.target.checked?[...d.referenceKeys,handoffReferenceKey(r)]:d.referenceKeys.filter(k=>k!==handoffReferenceKey(r))})}/><span>{referenceLabel(r)} {r.kind==='input'?'输入说明':`v${r.version}`}{byMail&&' · 仅引用，不作为邮件附件'}</span></label>)}
 {!byMail&&<h3>准确文件</h3>}{candidates.map(f=><label className="checkbox-row handoff-choice" key={f.id}><input type="checkbox" name="handoffContent" checked={d.contentIds.includes(f.id)} onChange={e=>patch({contentIds:e.target.checked?[...new Set([...d.contentIds,f.id])]:d.contentIds.filter(id=>id!==f.id)})}/><span>{f.name}{byMail&&saved&&requiredMailItems(saved.body).some(x=>x.name===f.name.normalize('NFC'))&&' · 必需'} · {f.sizeBytes} bytes · 原始字节</span></label>)}{readFailure&&<p className="callout warning">所选文件元数据暂不可读，原选择保留。<button className="text-link" type="button" onClick={()=>setReadEpoch(x=>x+1)}>重试文件读取</button></p>}{d.contentIds.filter(id=>!candidates.some(f=>f.id===id)).map(id=><p key={id} className="small muted">原选择待核 · {id}<button type="button" className="text-link" onClick={()=>patch({contentIds:d.contentIds.filter(x=>x!==id)})}>明确移除此选择</button></p>)}
 <div className={byMail?'mf-files':undefined}><label className="field"><span>{byMail?'添加其他原件 · 保全后请另行勾选要发送的文件':'添加本次需要的文件 · 原件上限 25 MiB'}</span><input ref={fileControl} type="file" name="handoffFile" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><button type="button" className="btn secondary small" disabled={!file||!c.canWrite} onClick={()=>{void upload();}}>保全所选原文件</button></div>{(!byMail||file)&&<p className="small muted">文件保全与交接分别保存。取消交接不会删除已经保全的原件。</p>}
  {localChannel==='direct'&&<label className="checkbox-row"><input type="checkbox" checked={sync} onChange={e=>{setSync(e.target.checked);setReview(undefined);}}/>自动同步本次任务的回信。默认只发邮件，需要时可在原任务收取回信。</label>}
{!byMail&&<label className="field"><span>交接说明 · 可选{remote?' · 仅保存到本地':''}</span><textarea name="handoffNote" rows={2} maxLength={5000} value={d.note} onChange={e=>patch({note:e.target.value})}/></label>}
 {canNotify&&notice.panel}
 {details}
 {preview?.warnings.map((x,i)=><p className="callout warning" key={i}>{x}</p>)}{preview&&preview.warnings.length>0&&<label className="checkbox-row"><input type="checkbox" name="requirementsConfirmed" required checked={d.requirementsConfirmed} onChange={e=>change({requirementsConfirmed:e.target.checked})}/>负责人已核对准确要求和上述来源提示，可理解交付与验收；仍明确准备本次交接。</label>}
 {preview&&<p className="small muted" role="status">准确正文、{preview.snapshot.references.length+(preview.snapshot.materials?.length??0)} 项资料与 {preview.snapshot.contents.length} 个文件已核对。{remote?'按当前保存版发布，授权仅限本次。':byMail?'提交后无法保证撤回。':'生成材料后再如实登记发送。'}</p>}</>}
 {b.dirty&&kind!=='update'&&<small>交给 Agent 前请先保存说明书。</small>}
 </fieldset>
 {byMail&&mail.error&&!review&&!adding&&<p role="alert" className="callout warning">{mail.error}</p>}</div><footer className="dialog-footer">
 {byMail&&mail.view?.from&&<small className="muted">发件人　{mail.view.from}</small>}
 {byMail&&file?<small role="status">请先保全文件，或清除文件选择。</small>:error==='OUTBOUND_BLOCKED'?<small role="status">所选资料禁止外发，请取消受限选项。</small>:!inviting&&!useSaved?<small role="status">请确认使用保存版，或先保存编辑稿。</small>:
  preview&&preview.warnings.length>0&&!d.requirementsConfirmed&&<small role="status">选材可留空。请先确认已核对要求与来源提示，勾选「负责人已核对」。更改选材后需重新核对。</small>}
 {c.uploading&&<button type="button" className="btn secondary" onClick={c.cancelUpload}>取消文件读取 / 后续采纳</button>}<button className="btn secondary" type="button" disabled={c.busy||mail.busy} onClick={onClose}>取消并保留草稿</button>{error&&<button className="btn secondary" type="button" disabled={!c.canWrite||checking||conflict} onClick={()=>{void check();}}>重试材料核对</button>}<button ref={mailTrigger} className="btn primary" disabled={cannotSubmit}>{market.busy?'正在核对市场回执…':checking?'正在核对准确材料…':byMail?inviting?'预览邀请':'预览邮件':remote?'预览发布':'预览材料'}</button></footer></form>}
 </Dialog>
 {directory&&<Dialog title="选择联系人" className="agent-mail-dialog" onClose={()=>showContacts(false)}>
  <div className="dialog-body"><p className="small muted">选择收件人，或单独发送不带任务内容的邀请。</p>
   {!contacts.length&&<p>暂无可用联系人。请先添加对象。</p>}
   {contacts.map(x=><div key={x.key} className="am-row dispatch-contact">
    <button className="text-link" onClick={()=>{selectContact(x);showContacts(false);}}>{x.name} · {x.email}</button>
    <button className="btn secondary small" onClick={()=>{selectContact(x,'invite');showContacts(false);}}>仅邀请</button>
   </div>)}
  </div><footer className="dialog-footer">
   <button className="text-link" onClick={()=>{selectContact(undefined);showContacts(false);}}>直接填写邮箱</button>
   <button className="btn secondary" onClick={()=>showContacts(false)}>返回</button>
  </footer></Dialog>}
 {reviewing&&preview&&<Dialog title={remote?'发布前核对':'核对手工交接'} wide className="agent-mail-dialog" busy={c.busy||market.busy} onClose={()=>confirm('')}>
  <div className="dialog-body"><strong>{remote?market.route?.repo+' · ':''}{d.recipient}</strong>
   <p>{remote?'仓内成员均可读。'+(localChannel==='open'?'允许一人领取。':'仅指定账号可领取。'):d.visibility==='public'?'公开摘要 · '+d.publicSummary:'受限共享 · 本次选材'}</p>
   {canNotify&&notice.request&&<p className="callout">发布后提醒 {notice.addressLabel}。{notice.request.execute?'已授权本次自动领取执行。':'未授权自动执行。'}{notice.request.receive&&'自动接收本轮交付。'}</p>}
   {details}
  </div><footer className="dialog-footer">
   <small>{remote?'将发布到任务市场':'不会自动发送'}</small>
   <button className="btn secondary" disabled={locked} onClick={()=>confirm('')}>返回修改</button>
   <button className="btn primary" disabled={locked||cannotSubmit} onClick={prepare}>{remote?'发送 / 发布到市场':'准备手工交接材料'}</button>
  </footer></Dialog>}
 {adding&&<ContactDialog mail={mail} select={x=>selectContact(x)} onClose={()=>{mail.clearError();setAdding(false);}}/>}
 {review&&<MailReview mail={mail} review={review} blocked={conflict||!c.canWrite||!contact||contact.email!==review.preview.to||review.preview.from!==mail.view?.from} onBack={()=>{setReview(undefined);requestAnimationFrame(()=>mailTrigger.current?.focus({preventScroll:true}));}} onSent={()=>{if(alive.current){if(inviting)change({inviteLine:''});else clear();onClose();}}}/>}
 </>;
}
function externalInstant(value:string|null){
 return value?.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})Z$/u,'$1.000Z')??null;
}
function TimeHint({invalidTime}:{invalidTime:boolean}){
 return <small role="status">{invalidTime?'请核对实际日期和 UTC 时间，例如 2026-12-07T08:00:00Z 或 2026-12-07T08:00:00.000Z。':'请用 UTC 时间，精确到秒或毫秒。未知留空，不按登记时间补造。'}</small>;
}
function FactDialog({c,h,kind,onClose}:{c:CollaborationController;h:HandoffSummary;kind:ManualFactKind;onClose():void}){
 const v=c.view!,{draft:d,change,clear,bad}=useCollaborationDraft(v.actor.id,`fact-${h.id}-${kind}`,{...baseline(c),handoffId:h.id,kind,evidence:'',occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''} as ManualFactInput),conflict=d.expectedRevision!==v.item.revision||d.expectedCollaborationRevision!==v.revision;
 const ending=d.kind==='local_terminated',direct=kind==='local_terminated';
 // Older clients allowed changing the kind even in the local termination draft.
 const differentDraft=direct&&!ending;
 const blocked=!c.canWrite||bad||conflict||differentDraft||(ending&&!d.evidence.trim());
 // Canonicalize only explicit UTC seconds. Never supply a missing timezone or date.
 const occurredAt=ending?null:externalInstant(d.occurredAt);
 const invalidTime=occurredAt!==null&&!managementValidation.instant(occurredAt);
 return <Dialog className="collaboration-dialog" title={direct||ending?'终止本地管理':'登记手工交接与对方反馈'} description={direct||ending?'填写终止理由。交接记录和外部事实会保留。':'记录人是当前操作者，来源明确为人工登记；不冒充市场身份或可信回执。'} busy={c.busy} onClose={onClose}>
 <form onSubmit={e=>{e.preventDefault();if(!blocked)void c.command(ending?{...d,occurredAt:null,materialsProvided:false,rightsDisposition:''}:{...d,occurredAt}).then(r=>{if(r){clear();onClose();}});}}>
 <div className="dialog-body">
 <DraftStatus c={c} bad={bad} conflict={conflict} rebase={()=>change(baseline(c))}/>
 <p className="small muted">交接 {h.sequence} · {h.recipient} · 说明书 v{h.briefVersion}</p>
 <fieldset disabled={c.busy}>
 {differentDraft&&<p className="callout warning" role="alert">此处保留了其他类型的旧稿。请先核对原稿，选择「本地管理终止」并检查理由后再提交。</p>}
 <label className="field"><span>本次登记事实</span><select name="manualFactKind" disabled={direct&&ending} value={d.kind} onChange={e=>change({kind:e.target.value as ManualFactKind})}>{factKinds.filter(k=>!['copied','exported'].includes(k)).map(k=><option key={k} value={k}>{factLabels[k]}</option>)}</select></label>
 <label className="field"><span>{ending?'终止理由 · 必填':'本次事实的依据 / 来源说明'}</span><textarea name="manualFactEvidence" required rows={4} maxLength={5000} value={d.evidence} onChange={e=>change({evidence:e.target.value})}/></label>
 {!ending&&<label className="field"><span>已知外部发生时间 · ISO，可留空</span><input name="manualFactOccurredAt" aria-invalid={invalidTime} placeholder="2026-12-07T08:00:00.000Z" value={d.occurredAt??''} onChange={e=>change({occurredAt:e.target.value||null})}/><TimeHint invalidTime={invalidTime}/></label>}
 {['sent','resend'].includes(d.kind)&&<label className="checkbox-row"><input type="checkbox" name="materialsProvided" required checked={d.materialsProvided} onChange={e=>change({materialsProvided:e.target.checked})}/>已实际向对方提供此交接的完整准确正文与所选资料 / 文件。</label>}
 {['stopped','withdrawn'].includes(d.kind)&&<label className="field"><span>旧委托及访问资格处置</span><textarea name="rightsDisposition" required rows={3} maxLength={5000} value={d.rightsDisposition} onChange={e=>change({rightsDisposition:e.target.value})}/></label>}
 {v.priorHistoryUnknown&&<label className="field"><span>原外部委托核对依据</span><textarea name="priorStateBasis" rows={3} maxLength={5000} value={d.priorStateBasis} onChange={e=>change({priorStateBasis:e.target.value})}/><small>历史未知不能被空白表单或本地准备动作消除。</small></label>}
 {ending&&<p className="callout warning">仅结束本地管理，不代表外部已停止；外部原事实继续保留。</p>}
 </fieldset></div>
 <footer className="dialog-footer"><button className="btn secondary" type="button" disabled={c.busy} onClick={onClose}>取消并保稿</button><button className="btn primary" disabled={blocked}>{direct||ending?'记录本地管理终止':'记录这一事实'}</button></footer>
 </form></Dialog>;
}
function RequestDialog({c,h,kind,onClose}:{c:CollaborationController;h:HandoffSummary;kind:CollaborationRequestInput['kind'];onClose():void}){
 const v=c.view!,{draft:d,change,clear,bad}=useCollaborationDraft(v.actor.id,`request-${h.id}-${kind}`,{...baseline(c),handoffId:h.id,kind,message:'',waitingFor:'external',sent:false} as CollaborationRequestInput),conflict=d.expectedRevision!==v.item.revision||d.expectedCollaborationRevision!==v.revision;
 return <Dialog className="collaboration-dialog" title={kind==='clarification'?'澄清与协作沟通':kind==='stop'?'请求外部停止':'请求撤回'} description="每项请求关联准确交接，手工发出不等于对方确认。" busy={c.busy} onClose={onClose}><form onSubmit={e=>{e.preventDefault();void c.command(d).then(r=>{if(r){clear();onClose();}});}}><div className="dialog-body"><DraftStatus c={c} bad={bad} conflict={conflict} rebase={()=>change(baseline(c))}/><p className="small muted">交接 {h.sequence} · {h.recipient} · 说明书 v{h.briefVersion}</p><fieldset disabled={c.busy}><label className="field"><span>{kind==='clarification'?'澄清 / 阻塞 / 进展说明':'请求原因与依据'}</span><textarea name="collaborationMessage" required rows={5} maxLength={5000} value={d.message} onChange={e=>change({message:e.target.value})}/></label><label className="field"><span>等待哪一方处理</span><select name="waitingFor" value={d.waitingFor} onChange={e=>change({waitingFor:e.target.value as 'local'|'external'})}><option value="external">等待对方</option><option value="local">等待本地</option></select></label><label className="checkbox-row"><input type="checkbox" name="requestAlreadySent" checked={d.sent} onChange={e=>change({sent:e.target.checked})}/>已实际手工发出此请求；未勾选只保留未发请求。</label><p className="small muted">阻塞标记与对方暂停通过人工事实另记；不直接修改外部环境。</p></fieldset></div><footer className="dialog-footer"><button className="btn secondary" type="button" disabled={c.busy} onClick={onClose}>取消并保稿</button><button className="btn primary" disabled={!c.canWrite||bad||conflict}>{d.sent?'登记已手工发出请求':'保留未发请求'}</button></footer></form></Dialog>;
}
function RequestUpdateDialog({c,request:r,onClose}:{c:CollaborationController;request:CollaborationRequest;onClose():void}){
 const v=c.view!,{draft:d,change,clear,bad}=useCollaborationDraft(v.actor.id,`request-update-${r.id}`,{...baseline(c),requestId:r.id,action:r.state==='sent'?'answer':'sent',response:'',occurredAt:null} as CollaborationRequestUpdate),conflict=d.expectedRevision!==v.item.revision||d.expectedCollaborationRevision!==v.revision;
 const occurredAt=externalInstant(d.occurredAt),invalidTime=occurredAt!==null&&!managementValidation.instant(occurredAt);
 return <Dialog className="collaboration-dialog" title={`处理准确请求 #${r.sequence}`} onClose={onClose} busy={c.busy}><form onSubmit={e=>{e.preventDefault();if(invalidTime)return;void c.command({...d,occurredAt}).then(x=>{if(x){clear();onClose();}});}}><div className="dialog-body"><DraftStatus c={c} bad={bad} conflict={conflict} rebase={()=>change(baseline(c))}/><p className="callout">{r.message}</p><fieldset disabled={c.busy}><label className="field"><span>本次动作</span><select name="requestAction" value={d.action} onChange={e=>change({action:e.target.value as CollaborationRequestUpdate['action']})}>{r.state==='prepared'?<><option value="sent">登记已手工发出</option><option value="cancel">取消未发请求</option></>:<option value="answer">记录此请求的实际答复</option>}</select></label><label className="field"><span>实际依据 / 答复</span><textarea name="requestResponse" required={d.action==='answer'} rows={4} maxLength={5000} value={d.response} onChange={e=>change({response:e.target.value})}/></label><label className="field"><span>已知答复发生时间 · ISO，可留空</span><input name="requestOccurredAt" aria-invalid={invalidTime} placeholder="2026-12-07T08:00:00Z" value={d.occurredAt??''} onChange={e=>change({occurredAt:e.target.value||null})}/><TimeHint invalidTime={invalidTime}/></label><p className="small muted">原请求与答复独立保留；停止答复不自动伪造外部停止事实，核实后另行登记。</p></fieldset></div><footer className="dialog-footer"><button className="btn secondary" type="button" disabled={c.busy} onClick={onClose}>取消并保稿</button><button className="btn primary" disabled={!c.canWrite||bad||conflict||invalidTime}>记录此动作</button></footer></form></Dialog>;
}
export function HandoffReader({c,id,onClose}:{c:CollaborationController;id:string;onClose():void}){
 return <ExactHandoff key={id} c={c} id={id} onClose={onClose}/>;
}
function ExactHandoff({c,id,onClose}:{c:CollaborationController;id:string;onClose():void}){
 const v=c.view!,[data,setData]=useState<HandoffView|null>(null),[failed,setFailed]=useState<string|null>(null),[epoch,setEpoch]=useState(0),[materials,setMaterials]=useState<{contentId:string;state:string}[]|null>(null),[copyError,setCopyError]=useState<string|null>(null),[reading,setReading]=useState(false),alive=useRef(true),[brief,setBrief]=useState(false),[manual,setManual]=useState(false);
 useEffect(()=>()=>{alive.current=false;},[]);
 useEffect(()=>{const abort=new AbortController();setFailed(null);void api.handoff(v.item.workspaceId,v.item.id,id,abort.signal).then(h=>{if(abort.signal.aborted)return;setData(h);void api.materials(v.item.workspaceId,v.item.id,id,h.handoff.snapshot.contents.map(f=>f.id),abort.signal).then(x=>{if(!abort.signal.aborted)setMaterials(x.items);}).catch(()=>{if(!abort.signal.aborted)setMaterials(null);});}).catch(e=>{if(!abort.signal.aborted)setFailed(e.code??'NETWORK_ERROR');});return()=>abort.abort();},[id,epoch]);
 async function produce(kind:'copied'|'exported'){
  if(!data||reading||!c.canWrite)return;setReading(true);try{const response=await fetch(`/api/tasks/${v.item.id}/collaboration/handoffs/${id}/export`,{signal:AbortSignal.timeout(15_000)});if(response.status===409&&(await response.json()).error?.code==='OUTBOUND_BLOCKED'){if(alive.current)setCopyError('本次交接含已禁止外发的知识或原件，不能复制或导出。原交接仍可在本地查阅。');return;}if(!response.ok||!response.headers.get('content-type')?.startsWith('text/markdown'))throw Error();const text=await response.text();if(!alive.current)return;
   if(kind==='copied')await navigator.clipboard.writeText(text);else{const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`${data.handoff.snapshot.task.code}-handoff-${data.handoff.sequence}.md`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}if(!alive.current)return;
   const input:ManualFactInput={...baseline(c),handoffId:id,kind,evidence:kind==='copied'?'已复制本次准确交接 Markdown 文本':'已在本机生成准确交接 Markdown 导出；不证明发送或外部收到',occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''};await c.command(input);if(alive.current)setCopyError(null);
  }catch{if(alive.current)setCopyError('准确材料暂未完成复制或导出，请重试；未登记发送。');}finally{if(alive.current)setReading(false);}
 }
 const h=data?.handoff;
 return <Dialog drawer title="准确工作要求与资料" onClose={onClose} busy={c.busy}><div className="dialog-body">{failed?<p role="alert" className="callout warning">{failed==='FORBIDDEN'?'当前身份无权读取原准确交接。':failed==='NOT_FOUND'?'未找到原准确交接。':'原准确交接暂不可读。'}未使用当前保存版代替。<button className="text-link" onClick={()=>setEpoch(x=>x+1)}>重试原交接</button></p>:!h?<p role="status">正在读取原准确交接…</p>:<><p className="eyebrow">交接 {h.sequence} · 说明书 v{h.snapshot.brief.version} · 手工交接</p><h3>{h.snapshot.task.name}</h3><p className="small muted">{h.recipient} · {h.visibility==='restricted'?'受限共享':'公开摘要'} · {h.actor.name} · {formatTime(h.preparedAt)}</p><p className="small muted">{h.id} · 原材料不随当前保存版变化</p>{h.publicSummary&&<section className="callout"><h4>明确可公开摘要</h4><p>{h.publicSummary}</p></section>}<div className="collaboration-actions"><button className="btn secondary small" disabled={!c.canWrite||reading} onClick={()=>{void produce('copied');}}>复制准确材料</button><button className="btn secondary small" disabled={!c.canWrite||reading} onClick={()=>{void produce('exported');}}>导出 Markdown 材料</button><button className="text-link small" disabled={!c.canWrite} onClick={()=>setManual(true)}>登记手工交接与进展</button><button className="text-link small" onClick={()=>setBrief(true)}>查看原说明书保存版</button></div>{copyError&&<p className="callout warning" role="alert">{copyError}</p>}<BriefDocument version={h.snapshot.brief} prefix={`handoff-${id}`}/><h3>本次明确选材</h3>{h.snapshot.materials?.map((m,i)=><section className="handoff-exact-source material-provided-text" key={i}><h4>{m.title} · {m.versionLabel}{m.reference.kind==='knowledge'?' · '+knowledgeCode(m.reference.id):''}</h4><p className="small muted">{materialRangeLabel(m)} · {m.actor.name} · {formatTime(m.recordedAt)}</p>{m.body===null?<p>本次只提供元数据定位，没有提供正文。</p>:<MaterialText body={m.body} prefix={`handoff-material-${h.id}-${i}`}/>}<MaterialDeclarations material={m}/></section>)}{h.snapshot.references.length?h.snapshot.references.map(r=><section className="handoff-exact-source" key={r.key}><h4>{referenceLabel(r.reference)} {r.reference.kind==='input'?'':`v${r.reference.version}`}</h4>{r.record?<><MarkdownDocument text={r.record.content} prefix={`source-${r.key}`}/>{'detail'in r.record&&r.record.detail&&<p>{r.record.detail}</p>}</>:r.reference.kind==='input'?<><p className="prewrap">{r.reference.note}</p>{r.reference.url&&<p className="small muted">普通链接 · 未获取正文：{r.reference.url}</p>}</>:null}</section>):!h.snapshot.materials?.length?<p className="small muted">本次没有选择参考资料。</p>:null}<h3>准确文件</h3>{h.snapshot.contents.map(f=><section className="handoff-exact-source" key={f.id}><strong>{f.name}</strong><p className="small muted">{f.sizeBytes} bytes · {f.representation.kind==='original_bytes'?'原始字节':f.representation.coverage} · SHA-256 {f.sha256}</p>{materials?.find(m=>m.contentId===f.id)?.state==='ready'?<a className="btn secondary small" href={`/api/contents/${f.id}/bytes`} download>下载准确原件</a>:<p className="callout warning">当前文件{materials?'暂不可读':'可读性待核'}，元数据与原定位保留。<button className="text-link" onClick={()=>setEpoch(x=>x+1)}>重核原件</button></p>}</section>)}{!h.snapshot.contents.length&&<p className="small muted">本次未选择文件；普通链接不代表已提供文件。</p>}{h.note&&<p className="callout">{h.note}</p>}<p className="small muted">原文、选材、复制与导出均不证明发送、承接或开始；请按实际依据另行登记。</p></>}{manual&&h&&data&&<FactDialog c={c} h={Object.assign({},h,{briefVersion:h.snapshot.brief.version,state:data.state})} kind="sent" onClose={()=>setManual(false)}/>} {brief&&h&&<BriefVersionReader workspaceId={h.workspaceId} id={h.taskId} number={h.snapshot.brief.version} onClose={()=>setBrief(false)}/>}</div></Dialog>;
}
