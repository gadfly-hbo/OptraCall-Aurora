import {ImportedAssignment} from './entrusted.tsx';
import {inEnglish,uiText,uiLabel} from './language.ts';
import {Writing} from './six-writing.tsx';
import {historicalFeedback} from '../shared/dispatch.ts';
import {RequestMail} from './dispatch-gap.tsx';
import {ReplyButton} from './dispatch-replies.tsx';
import {MailStatus,useMailStatus} from './dispatch-mail.tsx';
import {DispatchDialog,RegisterDialog,usePackets} from './dispatch-dialog.tsx';
import {useDispatchReceipt} from './dispatch-receipt.ts';
import {useAgentMail} from './agent-mail.tsx';
import {MailHistory} from './agent-mail-history.tsx';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {useMarket,MarketProgress} from './task-market.tsx';
import {AssistantEntry} from './assistant.tsx';
import {MaterialDeclarations} from './knowledge-declarations.tsx';
import {MaterialText,materialRangeLabel,materialTitle,materialVersion} from './material-sources.tsx';
import {useEffect,useRef,useState} from 'react';
import type {CollaborationView,PrepareHandoffInput,ManualFactInput,ManualFactKind,CollaborationRequestInput,CollaborationRequestUpdate,CollaborationRequest,HandoffSummary,HandoffView} from '../shared/collaboration-contracts.ts';
import type {BriefController} from './brief-state.ts';
import type {CollaborationController} from './collaboration-state.ts';
import {useCollaborationDraft} from './collaboration-state.ts';
import {managementValidation} from './management-api.ts';
import {createCollaborationClient,factKinds} from './collaboration-api.ts';
import {BriefDocument,BriefVersionReader} from './brief.tsx';
import {referenceLabel} from './brief-sources.tsx';
import {MarkdownDocument} from './markdown.tsx';
import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
import {Dialog,Panel,Empty,Icon,errorText} from './ui.tsx';
import './collaboration.css';
const api=createCollaborationClient();
export const factLabels:Record<ManualFactKind,string>={copied:'复制准确材料',exported:'生成交接导出',sent:'已手工发送准确要求',resend:'补发同一准确要求',received:'对方已收到',accepted:'对方已承接',started:'对方已开始',adopted:'对方明确采用新版要求',declined:'对方已拒绝',expired:'已确认过期',stopped:'对方已停止',withdrawn:'对方确认撤回',progress:'进展说明',question:'问题',awaiting_reply:'待答复',blocked:'登记阻塞',unblocked:'解除阻塞',paused:'对方已暂停',resumed:'对方已恢复',local_terminated:'本地管理终止'};
const externalLabels:Record<HandoffSummary['state']['external'],string>={prepared:'材料已准备，未登记发送',sent:'已发送，待承接反馈',received:'已收到，待承接反馈',accepted:'已承接，待开始反馈',running:'已确认外部执行中',declined:'已拒绝',expired:'已确认过期',stopped:'已确认外部停止',withdrawn:'已确认撤回',superseded:'原要求已由新版替代'};
const localLabels:Record<string,string>={draft:'待完善',ready:'待外发',queued:'待承接',running:'外部执行中',review:'待验收',changes:'需补充',done:'已完成',terminated:'已终止'};
const terminal=(h:HandoffSummary)=>['declined','expired','stopped','withdrawn','superseded'].includes(h.state.external);
function requestWaitingLabel(r:CollaborationRequest){
 if(inEnglish()){
  const party=r.waitingFor==='local'?'you':'the recipient';
  return r.state==='sent'?'Waiting for '+party:r.state==='prepared'&&r.email?.state==='unknown'?'Check the original mailbox first':r.state==='prepared'?'Not sent · For '+party:'Originally waiting for '+party;
 }
 const who=r.waitingFor==='local'?'本地':'对方';
 return r.state==='sent'?`等待${who}处理`:r.state==='prepared'&&r.email?.state==='unknown'?'先核对原邮箱':r.state==='prepared'?`尚未发送 · 预期${who}处理`:`原等待方：${who}`;
}
export function activeExecutor(v:CollaborationView|null){
 if(!v?.adoptedHandoffId)return null;
 return v.facts.findLast(f=>f.handoffId===v.adoptedHandoffId&&f.applied&&['accepted','adopted'].includes(f.kind))?.github?.login??
  v.handoffs.find(h=>h.id===v.adoptedHandoffId)?.recipient??null;
}
export function externalSummary(v:CollaborationView|null,never:boolean){const h=v?.handoffs.find(h=>h.id===v.currentHandoffId)??v?.handoffs.findLast(h=>!!h.state.lastRecordedAt);return uiText(h?externalLabels[h.state.external]:never?'尚无已记录的外部交接':'外部交接待核对');}
function baseline(c:CollaborationController){const v=c.view!;return {workspaceId:v.item.workspaceId,id:v.item.id,operationId:crypto.randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};}
function Message({code}:{code:string|null}){return code?<p className="callout warning" role="alert">{uiLabel(errorText[code])??uiText('本次操作未完成，准确记录和当前输入保留，请核对原结果。')}</p>:null;}
export function lastSent(v:CollaborationView){
 return v.handoffs.findLast(h=>h.state.send==='sent');
}
export function DispatchVersions({c,b,onReadBrief,onReadHandoff}:{c:CollaborationController;b:BriefController;onReadBrief(n:number):void;onReadHandoff(id:string):void}){
 const v=c.view,sent=v&&lastSent(v),adopted=v?.handoffs.find(h=>h.id===v.adoptedHandoffId);
 const saved=b.view?.current?.version;
 function version(h:HandoffSummary|null|undefined){
  if(c.failed||!v)return '暂不可核';
  return h?<button className="text-link" onClick={()=>onReadHandoff(h.id)}>v{h.briefVersion}</button>:'—';
 }
 return <Panel title={uiText("要求版本")}><dl className="collaboration-versions">
  <dt>{uiText("当前保存")}</dt><dd>{b.readFailure?uiText('暂不可核'):saved?<button className="text-link" onClick={()=>onReadBrief(saved)}>v{saved}</button>:'—'}</dd>
  <dt>{uiText("实际交接")}</dt><dd>{version(sent)}</dd>
  <dt>{uiText("对方采用")}</dt><dd>{version(adopted)}</dd>
 </dl></Panel>;
}
export function CollaborationPanel({c,b,canNew,recoveryId,onReadBrief,onEditBrief,target,compact}:{compact?:boolean;target?:{request:string|null;fact:string|null}|undefined;c:CollaborationController;b:BriefController;canNew:boolean;recoveryId?:string;onReadBrief(n:number):void;onEditBrief():void}){
 const v=c.view,[preparing,setPreparing]=useState<{kind:PrepareHandoffInput['kind'];predecessor:HandoffSummary|null}|null>(null),[reader,setReader]=useState<string|null>(null),[fact,setFact]=useState<{h:HandoffSummary;kind:ManualFactKind}|null>(null),[request,setRequest]=useState<{h:HandoffSummary;kind:CollaborationRequestInput['kind']}|null>(null),[update,setUpdate]=useState<CollaborationRequest|null>(null),[manualSelection,setSelection]=useState<string|null>(null);
 const history=usePackets(c),[register,showRegister]=useState(false);
 const nativeReceipt=useDispatchReceipt(v?.item.workspaceId,v?.item.id,'native');
 const mail=useAgentMail(v?.item.workspaceId,c),market=useMarket(c);
 const [checkingReceipt,checking]=useState(false),[unread,warn]=useState(false);
 const held=market.receipt.pending?market.receipt:mail.receipt.pending?mail.receipt:null;
 async function verify(){
  if(!v||!held||checkingReceipt)return;
  checking(true);warn(false);
  try{
   const read=held===market.receipt?await market.readLocal():await mail.run();
   if(!read)throw Error();
   const latest=await createCollaborationClient().view(v.item.workspaceId,v.item.id);
   c.acceptMarket(latest);
   held.release();
  }catch{warn(true);}finally{checking(false);}
 }
 const executionHeld=mail.view?.executionHeld||nativeReceipt.pending;
 const outgoing=useMailStatus(v?.item.id,v?.revision);
 const verifyFirst=outgoing.held||!!held||executionHeld||mail.view?.threads.some(t=>t.mode==='direct'&&['pending','unknown'].includes(t.entries[0]?.status??''));
 useEffect(()=>{if(verifyFirst){setPreparing(null);}},[verifyFirst]);
 const mailed=(id:string|undefined)=>v?.facts.some(f=>f.handoffId===id&&f.source==='email')||mail.view?.threads.find(t=>t.mode==='direct'&&t.handoffId===id);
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
 const returned=v?.facts.findLast(f=>f.undelivered&&f.applied);
 const unresolved=!current&&v?.handoffs.some(h=>!terminal(h)&&h.state.send==='sent');
 const correction=!!latest&&latest.id===returned?.handoffId&&!current;
 const known=current??v?.handoffs.findLast(h=>!!h.state.lastRecordedAt);
 const channel=v?.facts.some(f=>f.handoffId===known?.id&&f.source==='device')?(known?.note.startsWith('邮件自主接单 ·')?'邮件自主接单':known?.note.startsWith('本机 Agent ·')?'本机 Agent':'我的设备'):v?.facts.some(f=>f.handoffId===known?.id&&f.source==='github')?'GitHub 回执':mailed(known?.id)?'邮件交接':'人工登记';
 const sent=v&&lastSent(v),saved=b.view?.current;
 const status=outgoing.latest;
 const received=history.source?.code&&history.source.version;
 const initial=!latest&&!v?.priorHistoryUnknown&&(!status||status.state==='rejected')&&!verifyFirst;
 const waiting=!!current&&current.id===status?.operationId&&current.state.external==='sent';
 const local=v?.item.status==='queued'&&current?.state.accepted?'已承接待开始':v&&localLabels[v.item.status];
 const oldRound=current&&v?.facts.some(f=>f.handoffId===current.id&&f.applied&&['github','device'].includes(f.source));
 const manual=current&&!market.linked(current.id)&&!oldRound;
 const showMail=!!status&&(status.operationId===current?.id||outgoing.held||!current||status.state==='rejected'||status.operationId===sent?.id);
 const rows=!v?[]:selection==='all'?v.handoffs.slice().reverse():selection==='current'?[...new Map([current,...v.handoffs.filter(h=>h.id!==current?.id&&h.state.external==='prepared'||h.kind==='update'&&!terminal(h)&&h.id!==adopted?.id)].filter((h):h is HandoffSummary=>!!h).map(h=>[h.id,h])).values()]:chosen?[chosen]:[];
 return <>{requested!=null&&v&&!c.failed&&!source&&<p role="alert" className="callout warning">{uiText("未找到原协作记录，已保留原地址。")}</p>}{c.failed&&<div className="callout warning" role="alert">{uiText("交接记录暂不可读，已有快照保留，不代表没有交接。")}<button className="text-link" onClick={c.refresh}>{uiText("重试交接读取")}</button></div>}{c.storageFailure&&<Message code="LOCAL_DATA_INVALID"/>}<Message code={c.failure}/>
 {c.pending.length>0&&<section className="callout warning" aria-label={uiText("本任务交接待核结果")}><p>{uiText("原请求已保全；核对结果前暂停新写，不自动改用当前版本。")}</p>{c.pending.map(p=><div key={p.input.operationId} className={recoveryId===p.input.operationId?'recovery-highlight':''}><p>{p.kind==='file'?`${uiText("文件：")}${p.input.name}`:uiText('准确交接原操作')} · <code>{p.input.operationId}</code></p><button className="btn secondary small" disabled={c.busy} onClick={()=>{void c.recover(p);}}>{uiText("核对")}{p.kind==='file'?uiText('文件保全'):uiText('交接')}{uiText("原结果")}</button>{p.kind==='file'&&<label className="field"><span>{uiText("必要时重选相同原文件继续")}</span><input type="file" disabled={c.busy} onChange={e=>{const f=e.target.files?.[0];if(f)void c.upload(f,p);}}/></label>}</div>)}</section>}
 <section className="card collaboration-panel">
 {unresolved&&<p className="callout warning">{uiText("仍有未结束的交接。请核对交接进展，确认结束后再另选承接人。")}</p>}
 {!v?<p className="card-body" role="status">{uiText("正在读取准确交接…")}</p>:<>
 <header className="collaboration-status">
  <div className="dispatch-summary">
   {initial&&received?<h2>{uiText("受托任务")}</h2>:initial?<><h2>{uiText("外发任务")}</h2><p>{b.readFailure?uiText('说明书暂不可读'):saved?uiText('说明书 v')+saved.version+uiText(' 已保存'):uiText('请先保存任务说明书')}</p></>:
    <><h2>{verifyFirst?uiText('发送结果待核'):correction?uiText('已退信'):waiting?uiText('已发送 · 待承接'):local}</h2>
     <p>{known&&<><bdi>{known.recipient}</bdi> · {channel} · </>}{waiting&&status?<><bdi>{status.from}</bdi>{uiText(" 发出")}</>:known?uiLabel(externalLabels[known.state.external]):latest?uiLabel(externalLabels[latest.state.external]):verifyFirst?uiText('请先核对原记录，勿重复投递。'):uiText('原外部交接待核对')}{current?.state.paused?uiText(' · 外部暂停'):''}{current?.state.blocked?uiText(' · 有阻塞'):''}</p></>}
  </div>
  <div className="collaboration-actions">
   {!received&&!verifyFirst&&!current&&!market.value?.intent&&!unresolved&&<button className="btn primary small" disabled={!c.canWrite||!canNew||!saved} onClick={()=>setPreparing({kind:latest?'reassign':'initial',predecessor:latest??null})}>{correction?uiText('更正地址'):latest&&terminal(latest)?uiText('另选承接人'):uiText('外发任务')}</button>}
   {outgoing.delivered&&<ReplyButton key={outgoing.delivered.operationId} sender={outgoing.delivered} workspaceId={v.item.workspaceId} task={v.item.id} changed={c.refresh}/>}
   {current&&manual&&<button className={mailed(current.id)?'text-link small':'btn primary small'} disabled={!c.canWrite||!!executionHeld} onClick={()=>setFact({h:current,kind:'sent'})}>{mailed(current.id)?uiText('人工登记'):uiText('登记反馈')}</button>}
   {current&&oldRound&&<button className="btn primary small" disabled={!!verifyFirst||!c.canWrite||!!market.value?.intent||!!market.error||!!market.value?.current?.offer}
    onClick={()=>setFact({h:current,kind:'progress'})}>{uiText("登记反馈")}</button>}
   {!initial&&<details className="dispatch-more"><summary className="text-link">{uiText("更多")}</summary>
    <div><button className="text-link" onClick={c.refresh}><Icon name="refresh" size={12}/>{uiText("核对本地记录")}</button>

     {known?.state.lastRecordedAt&&<small>{uiText("本地记录时间 ")}{formatTime(known.state.lastRecordedAt)}</small>}
    </div>
   </details>}
  </div>
 </header>
 {oldRound&&<p className="collaboration-version-warning">{uiText("旧渠道已停用。请联系原承接方核实进展和访问权限，人工登记不会停止外部执行。")}</p>}
 {initial&&saved&&!received&&<div className="dispatch-brief"><strong>{uiText("说明书 v")}{saved.version}</strong><p>{saved.body.slice(0,160)}</p><button className="text-link" onClick={()=>onReadBrief(saved.version)}>{uiText("查看完整要求")}</button></div>}
 {(showMail||outgoing.error)&&<MailStatus state={outgoing} id={v.item.id} workspaceId={v.item.workspaceId} refresh={c.refresh}
  current={waiting} returned={!!returned&&returned.handoffId===status?.operationId}/>}
 {current&&current.id===outgoing.latest?.operationId&&current.state.external==='sent'&&outgoing.latest.registered&&!outgoing.latest.manual&&
  !verifyFirst&&!outgoing.error&&!v.facts.some(f=>f.handoffId===current.id&&f.applied&&!['sent','copied','exported'].includes(f.kind))&&
  <ReturnCheck key={current.id} c={c} handoff={current}/>}
 {outgoing.held?null:held?<div className="callout warning" role="status">{uiText("未取得提交回执。核对前暂停新外发，不会重新提交。")}<button className="text-link" disabled={checkingReceipt} onClick={()=>void verify()}>{market.receipt.pending?uiText('核对市场派单记录'):uiText('核对邮件投递记录')}</button>
  {unread&&<p>{uiText("暂时读不到完整记录，请稍后重试核对。")}</p>}
 </div>:executionHeld?<p className="callout warning" role="status">{uiText("原执行状态待核。请在原设备或联系原承接方确认停妥，核对前不能改派。")}</p>:verifyFirst&&<p className="callout warning" role="status">{uiText("投递结果待核，请先刷新本地往来并核对原记录。核对前暂停新外发。")}</p>}
 {history.source&&<div className="packet-note">{uiText("导入来源 · ")}{[history.source.source,history.source.code,history.source.version?'v'+history.source.version:''].filter(Boolean).join(' · ')}
  {history.source.files.map(f=><div key={f.id}><a className="text-link" href={'/api/contents/'+f.id+'/bytes'} download={f.name}>{f.name}</a></div>)}
  {v&&history.source.code&&history.source.version&&<ImportedAssignment key={v.item.id} task={v.item.id} workspaceId={v.item.workspaceId} blocked={c.failed||!canNew}/>}</div>}
 {history.error?<p className="callout warning" role="alert">{uiText("准备记录暂不可读。")}<button className="text-link" onClick={history.refresh}>{uiText("重新读取")}</button></p>:
 history.items[0]&&<p className="packet-note">{uiText("已准备 v")}{history.items[0].version}{uiText("，未登记转交。 ")}<button className="text-link" disabled={!c.canWrite||!!verifyFirst} onClick={()=>showRegister(true)}>{uiText("登记交接")}</button></p>}
 <MailHistory mail={mail} collaboration={v}/>
 <MarketProgress market={market}/>
 {!oldRound&&saved&&sent&&current&&saved.version!==sent.briefVersion&&<p className="collaboration-version-warning">{uiText("已保存 v")}{saved.version}{uiText("，原交接仍为 v")}{sent.briefVersion}。 <button className="text-link" aria-label={uiText("核对并交接新版要求")} disabled={!!verifyFirst||!c.canWrite||!canNew||!!market.value?.intent||!!market.value?.current?.offer||!!market.value?.current?.stopping} onClick={()=>setPreparing({kind:'update',predecessor:current})}>{uiText("交接新版")}</button>
 </p>}
 {current&&adopted&&sent&&sent.id!==adopted.id&&sent.kind==='update'&&!terminal(sent)&&<p className="collaboration-version-warning">{uiText("已交接 v")}{sent.briefVersion}{uiText("，对方仍采用 v")}{adopted.briefVersion}{uiText("。请核实后登记。")}</p>}
 {v.handoffs.length>1&&<div className="collaboration-history-select"><label htmlFor={`handoff-history-${v.item.id}`}>{uiText("查看交接")}</label><select id={`handoff-history-${v.item.id}`} value={selection} onChange={e=>setSelection(e.target.value)}><option value="current">{uiText("当前有效委托与待确认新版")}</option><option value="all">{uiText("全部交接记录 · ")}{v.handoffs.length}</option>{v.handoffs.map(h=><option key={h.id} value={h.id}>{uiText("交接 ")}{h.sequence} · v{h.briefVersion} · {h.recipient}</option>)}</select></div>}
 {v.handoffs.length>0&&<div className="collaboration-handoffs">{rows.length?rows.map(h=>
  <article className="handoff-card" key={h.id}>
   <header>
    <strong>{h.id===v.currentHandoffId?uiText('当前有效委托'):h.kind==='update'&&!terminal(h)&&h.id!==adopted?.id?uiText('新版交接 · 待采用'):uiText('交接记录')} · v{h.briefVersion}</strong>
    <button className="text-link small" onClick={()=>setReader(h.id)}>{uiText("查看交接版")}</button>
    {h.id!==current?.id&&<button className="text-link small" disabled={!c.canWrite||market.linked(h.id)||v.facts.some(f=>f.source==='device'&&f.handoffId===h.id)||!!executionHeld}
     onClick={()=>setFact({h,kind:h.kind==='update'&&h.state.send==='sent'&&!terminal(h)?'adopted':'sent'})}>{uiText("登记手工交接与进展")}</button>}
   </header>
   <details><summary>{uiLabel(externalLabels[h.state.external])}</summary>
    <dl>
     <dt>{uiText("交接方式")}</dt><dd>{market.linked(h.id)?uiText('GitHub 任务市场'):v.facts.some(f=>f.handoffId===h.id&&f.source==='device')?(h.note.startsWith('邮件自主接单 ·')?uiText('邮件自主接单'):h.note.startsWith('本机 Agent ·')?uiText('本机 Agent'):uiText('我的设备')):mailed(h.id)?uiText('邮件外发'):uiText('人工交接')}</dd>
     <dt>{uiText("接收对象")}</dt><dd>{h.recipient}</dd>
     <dt>{uiText("已知进展")}</dt><dd>{uiLabel(externalLabels[h.state.external])}{h.state.blocked?uiText(' · 阻塞'):''}{h.state.paused?uiText(' · 暂停'):''}</dd>
     <dt>{uiText("对外范围")}</dt><dd>{h.visibility==='restricted'?uiText('受限共享 · 本次选材'):uiText('公开摘要 · 本次选材')}</dd>
     <dt>{uiText("本地操作者")}</dt><dd>{h.actor.name} · {formatTime(h.preparedAt)}</dd>
    </dl>
    <AssistantEntry symbol={compact?uiText('讨论这次交接'):undefined} className="text-link small" target={{kind:'task',object:v.item.id,part:'handoff',record:h.id,version:h.sequence}}>{compact?'✧':uiText('讨论这次交接')}</AssistantEntry>
   </details>
  </article>):<Empty title={v.handoffs.length?uiText('当前没有有效委托'):uiText('尚未准备外发')} action={v.handoffs.length?<button className="btn secondary small" onClick={()=>setSelection('all')}>{uiText("查看原交接记录")}</button>:undefined}>{uiText("先核对当前保存的正文、接收对象和本次选材；准备材料不会产生外发事实。")}</Empty>}</div>}</>}
 </section>
 {v&&chosen&&<Panel title={uiText("协作记录")} action={<button className="btn secondary small" disabled={!c.canWrite||market.linked(chosen.id)} onClick={()=>setRequest({h:chosen,kind:'clarification'})}>{uiText("记录澄清 / 阻塞")}</button>}><div className="collaboration-communication"><p className="small muted">{uiText("交接 ")}{chosen.sequence}{uiText(" · 说明书 v")}{chosen.briefVersion} · <bdi>{chosen.recipient}</bdi></p>{v.requests.filter(r=>r.handoffId===chosen.id).map(r=><article key={r.id} tabIndex={-1} data-dispatch-source={r.id} ref={source===r?original:undefined}><header><strong>{r.kind==='stop'?uiText('停止请求'):r.kind==='withdraw'?uiText('撤回请求'):uiText('澄清 / 协作消息')} #{r.sequence}</strong><span className="badge subtle">{{prepared:r.email?.state==='unknown'?'提交待核':'草稿未发送',sent:r.email?.state==='accepted'?'已提交原邮箱':'已登记手工发送',answered:'已记录答复',cancelled:'已取消未发请求'}[r.state]}</span></header><p>{r.message}</p><p className="small muted">{r.actor.name} · {formatTime(r.createdAt)} · {requestWaitingLabel(r)}</p>{(r.email||mailed(chosen.id)&&r.state==='prepared')&&<RequestMail request={r} disabled={!c.canWrite} refresh={c.refresh}/>}{r.updates.map(e=><section className="collaboration-request-update" key={e.id}><p>{e.action==='answer'?uiText('实际答复'):e.action==='sent'?uiText('登记已手工发送'):uiText('取消未发请求')}{e.response?'：'+e.response:''}</p><p className="small muted">{e.actor.name}{uiText(" · 人工登记 ")}{formatTime(e.recordedAt)}{uiText(" · 外部发生 ")}{e.occurredAt?formatTime(e.occurredAt):uiText('未知')}</p></section>)}{['prepared','sent'].includes(r.state)&&<button className="text-link small" disabled={!c.canWrite} onClick={()=>setUpdate(r)}>{uiText("处理此请求")}</button>}</article>)}
 {v.facts.filter(f=>f.handoffId===chosen.id).filter((f,i,all)=>i>=all.length-8||source===f).map(f=><article key={f.id} tabIndex={-1} data-dispatch-source={f.id} ref={source===f?original:undefined}><header><strong>{f.source==='github'&&f.kind==='sent'?uiText('市场已发布'):f.source==='email'&&f.kind==='sent'?uiText('邮件已发送'):f.undelivered?uiText('已核实未送达并撤回'):uiLabel(factLabels[f.kind])}</strong><span className="small muted">{f.source==='device'?(chosen.note.startsWith('邮件自主接单 ·')?uiText('邮件签名回执'):uiText('设备回执')):f.source==='github'?uiText('GitHub 已核对'):f.source==='email'?(f.kind==='sent'?uiText('邮件外发'):uiText('邮件回信')):f.source==='local-preparation'?uiText('本地准备'):f.applied?uiText('人工登记'):uiText('历史留痕 · 未推进当前')}</span></header>{f.source==='email'&&f.kind==='sent'?<details><summary className="text-link">{uiText("查看发送依据")}</summary><p>{f.evidence}</p></details>:<p>{f.evidence||uiText('仅记录本地准备动作')}</p>}<p className="small muted">{f.actor.name}{uiText(" · 本地登记 ")}{formatTime(f.recordedAt)}{uiText(" · 外部发生 ")}{f.occurredAt?formatTime(f.occurredAt):uiText('未知')}</p>{f.priorStateBasis&&<p className="small muted">{uiText("原委托核对依据 · ")}{f.priorStateBasis}</p>}{f.rightsDisposition&&<p className="small muted">{uiText("旧资格处置：")}{f.rightsDisposition}</p>}</article>)}
 <div className="collaboration-actions"><button className="btn secondary small" disabled={!c.canWrite||market.linked(chosen.id)||chosen.state.send!=='sent'||terminal(chosen)} onClick={()=>setFact({h:chosen,kind:'resend'})}>{uiText("补发原要求")}</button><button className="btn secondary small" disabled={!c.canWrite||market.linked(chosen.id)||terminal(chosen)||chosen.state.send!=='sent'} onClick={()=>setRequest({h:chosen,kind:chosen.state.accepted?'stop':'withdraw'})}>{chosen.state.accepted?uiText('请求外部停止'):uiText('请求撤回')}</button><button className="text-link small" disabled={!c.canWrite||['done','terminated'].includes(v.item.status)} onClick={()=>setFact({h:chosen,kind:'local_terminated'})}>{uiText("本地管理终止")}</button></div><p className="small muted">{uiText("撤回或停止请求需要外部确认。本地终止、关闭应用和离线均不代表外部工作已经停止。")}</p></div></Panel>}
 {preparing&&v&&b.view?.current&&!verifyFirst&&<DispatchDialog onSubmit={outgoing.refresh} key={v.item.id+':'+b.view.current.version+':'+v.revision}
  c={c} b={b} history={history} kind={preparing.kind} predecessor={preparing.predecessor}
  onClose={()=>setPreparing(null)} onEditBrief={onEditBrief}/>}
 {register&&v&&<RegisterDialog c={c} history={history} onClose={()=>showRegister(false)}/>}
 {reader&&v&&<HandoffReader c={c} id={reader} onClose={()=>setReader(null)}/>}{fact&&v&&<FactDialog c={c} h={fact.h} kind={fact.kind} onClose={()=>setFact(null)}/>}{request&&v&&<RequestDialog c={c} h={request.h} kind={request.kind} onClose={()=>setRequest(null)}/>}{update&&v&&<RequestUpdateDialog c={c} request={update} onClose={()=>setUpdate(null)}/>}
 </>;
}
function ReturnCheck({c,handoff}:{c:CollaborationController;handoff:HandoffSummary}){
 const [visible,open]=useState(false),[reason,edit]=useState(''),[verified,check]=useState(false);
 const close=()=>{open(false);check(false);edit('');};
 const blocked=!c.canWrite||c.busy||!verified||!reason.trim();
 async function withdraw(){
  if(blocked)return;
  const result=await c.command({...baseline(c),handoffId:handoff.id,kind:'withdrawn',undelivered:true,
   evidence:reason.trim(),rightsDisposition:'已核实未送达、无人承接或取得访问权限，撤回本轮委托。',
   occurredAt:null,materialsProvided:false,priorStateBasis:''});
  if(result)close();
 }
 return <>
  <button className="text-link dispatch-return" disabled={!c.canWrite} onClick={()=>open(true)}>{uiText("核对退信")}</button>
  {visible&&<Dialog title={uiText("核对退信")} className="dispatch-sheet" isolateCancel busy={c.busy} onClose={close}>
   <div className="dialog-body packet-body">
    <div>{uiText("收件人 · ")}{handoff.recipient}{uiText(" · 说明书 v")}{handoff.briefVersion}</div>
    <p>{uiText("请核对原邮箱中的永久退信。延迟、自动答复和暂时没有回信都不能证明未送达。")}</p>
    <label className="field">{uiText("退信依据")}<textarea value={reason} maxLength={5000} rows={3} disabled={c.busy} onChange={e=>{edit(e.target.value);check(false);}}/></label>
    <label><input type="checkbox" checked={verified} disabled={c.busy} onChange={e=>check(e.target.checked)}/>{uiText(" 已核实未送达，无人承接或取得访问权限")}</label>
    <p className="small muted">{uiText("保留原受理回执。撤回本轮后可更正地址，重新预览，不会自动重发。")}</p>
    <Message code={c.failure}/>
   </div>
   <footer className="dialog-footer"><button className="btn secondary" disabled={c.busy} onClick={close}>{uiText("取消")}</button>
    <button className="btn primary" disabled={blocked} onClick={()=>void withdraw()}>{uiText("确认撤回本轮")}</button></footer>
  </Dialog>}
 </>;
}
function DraftStatus({c,bad,conflict,rebase}:{c:CollaborationController;bad:boolean;conflict:boolean;rebase():void}){return <>{bad&&<Message code="LOCAL_STORAGE"/>}<Message code={c.failure}/>{conflict&&<div className="callout warning"><p>{uiText("基准已有变化，原稿与选择保留；请先核对当前记录和本次要求。")}</p><button type="button" className="text-link" disabled={!c.canWrite} onClick={rebase}>{uiText("已核对，以当前记录继续此稿")}</button></div>}</>;}
function externalInstant(value:string|null){
 return value?.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})Z$/u,'$1.000Z')??null;
}
function TimeHint({invalidTime}:{invalidTime:boolean}){
 return <small role="status">{invalidTime?uiText('请核对实际日期和 UTC 时间，例如 2026-12-07T08:00:00Z 或 2026-12-07T08:00:00.000Z。'):uiText('请用 UTC 时间，精确到秒或毫秒。未知留空，不按登记时间补造。')}</small>;
}
export function FactDialog({c,h,kind,onClose}:{c:CollaborationController;h:HandoffSummary;kind:ManualFactKind;onClose():void}){
 const v=c.view!,{draft:d,change,clear,bad}=useCollaborationDraft(v.actor.id,`fact-${h.id}-${kind}`,{...baseline(c),handoffId:h.id,kind:kind==='sent'&&h.state.send==='sent'?(h.state.accepted?'progress':'received'):kind,evidence:'',occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''} as ManualFactInput),conflict=d.expectedRevision!==v.item.revision||d.expectedCollaborationRevision!==v.revision;
 const ending=d.kind==='local_terminated',direct=kind==='local_terminated';
 const legacy=!direct&&v.facts.some(f=>f.handoffId===h.id&&f.applied&&['github','device'].includes(f.source));
 const device=v.facts.some(f=>f.handoffId===h.id&&f.source==='device');
 const allowed=(k:ManualFactKind)=>legacy?historicalFeedback(h.state,k)&&!(device&&['accepted','started'].includes(k)):!['copied','exported'].includes(k);
 // Older clients allowed changing the kind even in the local termination draft.
 const differentDraft=direct&&!ending;
 const blocked=!c.canWrite||bad||conflict||differentDraft||legacy&&(!d.priorStateBasis.trim()||!allowed(d.kind))||(ending&&!d.evidence.trim());
 // Canonicalize only explicit UTC seconds. Never supply a missing timezone or date.
 const occurredAt=ending?null:externalInstant(d.occurredAt);
 const invalidTime=occurredAt!==null&&!managementValidation.instant(occurredAt);
 return <Dialog className="collaboration-dialog" title={direct||ending?uiText('终止本地管理'):uiText('登记手工交接与对方反馈')} description={direct||ending?uiText('填写终止理由。交接记录和外部事实会保留。'):uiText('记录人是当前操作者，来源明确为人工登记；不冒充市场身份或可信回执。')} busy={c.busy} onClose={onClose}>
 <form onSubmit={e=>{e.preventDefault();if(!blocked)void c.command(ending?{...d,occurredAt:null,materialsProvided:false,rightsDisposition:''}:{...d,occurredAt}).then(r=>{if(r){clear();onClose();}});}}>
 <div className="dialog-body">
 <DraftStatus c={c} bad={bad} conflict={conflict} rebase={()=>change(baseline(c))}/>
 <p className="small muted">{uiText("交接 ")}{h.sequence} · {h.recipient}{uiText(" · 说明书 v")}{h.briefVersion}</p>
 <fieldset disabled={c.busy}>
 {differentDraft&&<p className="callout warning" role="alert">{uiText("此处保留了其他类型的旧稿。请先核对原稿，选择「本地管理终止」并检查理由后再提交。")}</p>}
 <label className="field"><span>{uiText("本次登记事实")}</span><select name="manualFactKind" disabled={direct&&ending} value={d.kind} onChange={e=>change({kind:e.target.value as ManualFactKind})}>{factKinds.filter(allowed).map(k=><option key={k} value={k}>{uiLabel(factLabels[k])}</option>)}</select></label>
 <label className="field"><span>{ending?uiText('终止理由 · 必填'):uiText('本次事实的依据 / 来源说明')}</span><textarea name="manualFactEvidence" required rows={4} maxLength={5000} value={d.evidence} onChange={e=>change({evidence:e.target.value})}/></label>
 {!ending&&<label className="field"><span>{uiText("已知外部发生时间 · ISO，可留空")}</span><input name="manualFactOccurredAt" aria-invalid={invalidTime} placeholder="2026-12-07T08:00:00.000Z" value={d.occurredAt??''} onChange={e=>change({occurredAt:e.target.value||null})}/><TimeHint invalidTime={invalidTime}/></label>}
 {['sent','resend'].includes(d.kind)&&<label className="checkbox-row"><input type="checkbox" name="materialsProvided" required checked={d.materialsProvided} onChange={e=>change({materialsProvided:e.target.checked})}/>{uiText("已实际向对方提供此交接的完整准确正文与所选资料 / 文件。")}</label>}
 {['stopped','withdrawn'].includes(d.kind)&&<label className="field"><span>{uiText("旧委托及访问资格处置")}</span><textarea name="rightsDisposition" required rows={3} maxLength={5000} value={d.rightsDisposition} onChange={e=>change({rightsDisposition:e.target.value})}/></label>}
 {(legacy||v.priorHistoryUnknown)&&<label className="field"><span>{uiText("原外部委托核对依据")}</span><textarea required={legacy} name="priorStateBasis" rows={3} maxLength={5000} value={d.priorStateBasis} onChange={e=>change({priorStateBasis:e.target.value})}/><small>{uiText("请写明核对对象、渠道与结果，未确认停妥时不要登记停止。")}</small></label>}
 {ending&&<p className="callout warning">{uiText("仅结束本地管理，不代表外部已停止；外部原事实继续保留。")}</p>}
 </fieldset></div>
 <footer className="dialog-footer"><button className="btn secondary" type="button" disabled={c.busy} onClick={onClose}>{uiText("取消并保稿")}</button><button className="btn primary" disabled={blocked}>{direct||ending?uiText('记录本地管理终止'):uiText('记录这一事实')}</button></footer>
 </form></Dialog>;
}
export function RequestDialog({c,h,kind,onClose}:{c:CollaborationController;h:HandoffSummary;kind:CollaborationRequestInput['kind'];onClose():void}){
 const v=c.view!,{draft:d,change,clear,bad}=useCollaborationDraft(v.actor.id,`request-${h.id}-${kind}`,{...baseline(c),handoffId:h.id,kind,message:'',waitingFor:'external',sent:false} as CollaborationRequestInput),conflict=d.expectedRevision!==v.item.revision||d.expectedCollaborationRevision!==v.revision;
 return <Dialog className="collaboration-dialog" extra={<Writing disabled={c.busy||conflict} fields={[[kind==='stop'?'停止通知':'回复内容',d.message,message=>change({message})]]}/>} title={kind==='clarification'?uiText('澄清与协作沟通'):kind==='stop'?uiText('请求外部停止'):uiText('请求撤回')} description={uiText("每项请求关联准确交接，手工发出不等于对方确认。")} busy={c.busy} onClose={onClose}><form onSubmit={e=>{e.preventDefault();void c.command(d).then(r=>{if(r){clear();onClose();}});}}><div className="dialog-body"><DraftStatus c={c} bad={bad} conflict={conflict} rebase={()=>change(baseline(c))}/><p className="small muted">{uiText("交接 ")}{h.sequence} · {h.recipient}{uiText(" · 说明书 v")}{h.briefVersion}</p><fieldset disabled={c.busy}><label className="field"><span>{kind==='clarification'?uiText('澄清 / 阻塞 / 进展说明'):uiText('请求原因与依据')}</span><textarea name="collaborationMessage" required rows={5} maxLength={5000} value={d.message} onChange={e=>change({message:e.target.value})}/></label><label className="field"><span>{uiText("等待哪一方处理")}</span><select name="waitingFor" value={d.waitingFor} onChange={e=>change({waitingFor:e.target.value as 'local'|'external'})}><option value="external">{uiText("等待对方")}</option><option value="local">{uiText("等待本地")}</option></select></label><label className="checkbox-row"><input type="checkbox" name="requestAlreadySent" checked={d.sent} onChange={e=>change({sent:e.target.checked})}/>{uiText("已实际手工发出此请求；未勾选只保留未发请求。")}</label><p className="small muted">{uiText("阻塞标记与对方暂停通过人工事实另记；不直接修改外部环境。")}</p></fieldset></div><footer className="dialog-footer"><button className="btn secondary" type="button" disabled={c.busy} onClick={onClose}>{uiText("取消并保稿")}</button><button className="btn primary" disabled={!c.canWrite||bad||conflict}>{d.sent?uiText('登记已手工发出请求'):uiText('保留未发请求')}</button></footer></form></Dialog>;
}
function RequestUpdateDialog({c,request:r,onClose}:{c:CollaborationController;request:CollaborationRequest;onClose():void}){
 const v=c.view!,{draft:d,change,clear,bad}=useCollaborationDraft(v.actor.id,`request-update-${r.id}`,{...baseline(c),requestId:r.id,action:r.state==='sent'?'answer':'sent',response:'',occurredAt:null} as CollaborationRequestUpdate),conflict=d.expectedRevision!==v.item.revision||d.expectedCollaborationRevision!==v.revision;
 const occurredAt=externalInstant(d.occurredAt),invalidTime=occurredAt!==null&&!managementValidation.instant(occurredAt);
 return <Dialog className="collaboration-dialog" title={`${uiText("处理准确请求 #")}${r.sequence}`} onClose={onClose} busy={c.busy}><form onSubmit={e=>{e.preventDefault();if(invalidTime)return;void c.command({...d,occurredAt}).then(x=>{if(x){clear();onClose();}});}}><div className="dialog-body"><DraftStatus c={c} bad={bad} conflict={conflict} rebase={()=>change(baseline(c))}/><p className="callout">{r.message}</p><fieldset disabled={c.busy}><label className="field"><span>{uiText("本次动作")}</span><select name="requestAction" value={d.action} onChange={e=>change({action:e.target.value as CollaborationRequestUpdate['action']})}>{r.state==='prepared'?<><option value="sent">{r.email?.state==='unknown'?uiText('已独立核实实际传达'):uiText('登记已手工发出')}</option>{r.email?.state!=='unknown'&&<option value="cancel">{uiText("取消未发请求")}</option>}</>:<option value="answer">{uiText("记录此请求的实际答复")}</option>}</select></label><label className="field"><span>{uiText("实际依据 / 答复")}</span><textarea name="requestResponse" required={d.action==='answer'||r.email?.state==='unknown'} rows={4} maxLength={5000} value={d.response} onChange={e=>change({response:e.target.value})}/></label><label className="field"><span>{uiText("已知答复发生时间 · ISO，可留空")}</span><input name="requestOccurredAt" aria-invalid={invalidTime} placeholder="2026-12-07T08:00:00Z" value={d.occurredAt??''} onChange={e=>change({occurredAt:e.target.value||null})}/><TimeHint invalidTime={invalidTime}/></label><p className="small muted">{uiText("原请求与答复独立保留；停止答复不自动伪造外部停止事实，核实后另行登记。")}</p></fieldset></div><footer className="dialog-footer"><button className="btn secondary" type="button" disabled={c.busy} onClick={onClose}>{uiText("取消并保稿")}</button><button className="btn primary" disabled={!c.canWrite||bad||conflict||invalidTime}>{uiText("记录此动作")}</button></footer></form></Dialog>;
}
export function HandoffReader({c,id,onClose}:{c:CollaborationController;id:string;onClose():void}){
 return <ExactHandoff key={id} c={c} id={id} onClose={onClose}/>;
}
function ExactHandoff({c,id,onClose}:{c:CollaborationController;id:string;onClose():void}){
 const v=c.view!,[data,setData]=useState<HandoffView|null>(null),[failed,setFailed]=useState<string|null>(null),[epoch,setEpoch]=useState(0),[materials,setMaterials]=useState<{contentId:string;state:string}[]|null>(null),[copyError,setCopyError]=useState<string|null>(null),[reading,setReading]=useState(false),alive=useRef(true),[brief,setBrief]=useState(false),[manual,setManual]=useState(false);
 useEffect(()=>()=>{alive.current=false;},[]);
 useEffect(()=>{const abort=new AbortController();setFailed(null);void api.handoff(v.item.workspaceId,v.item.id,id,abort.signal).then(h=>{if(abort.signal.aborted)return;setData(h);void api.materials(v.item.workspaceId,v.item.id,id,h.handoff.snapshot.contents.map(f=>f.id),abort.signal).then(x=>{if(!abort.signal.aborted)setMaterials(x.items);}).catch(()=>{if(!abort.signal.aborted)setMaterials(null);});}).catch(e=>{if(!abort.signal.aborted)setFailed(e.code??'NETWORK_ERROR');});return()=>abort.abort();},[id,epoch]);
 async function produce(kind:'copied'|'exported'){
  if(!data||reading||!c.canWrite)return;setReading(true);try{const response=await fetch(`/api/tasks/${v.item.id}/collaboration/handoffs/${id}/export`,{signal:AbortSignal.timeout(15_000)});if(response.status===409){
    const code=(await response.json()).error?.code;
    if(alive.current)setCopyError(code==='OUTBOUND_BLOCKED'?'本次交接含已禁止外发的知识或原件，不能复制或导出。原交接仍可在本地查阅。':'原委托仍在处理或结果待核，暂不能复制或导出。请先核对原记录。');
    return;
   }
   if(!response.ok||!response.headers.get('content-type')?.startsWith('text/markdown'))throw Error();const text=await response.text();if(!alive.current)return;
   if(kind==='copied')await navigator.clipboard.writeText(text);else{const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`${data.handoff.snapshot.task.code}-handoff-${data.handoff.sequence}.md`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}if(!alive.current)return;
   const input:ManualFactInput={...baseline(c),handoffId:id,kind,evidence:kind==='copied'?'已复制本次准确交接 Markdown 文本':'已在本机生成准确交接 Markdown 导出；不证明发送或外部收到',occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''};await c.command(input);if(alive.current)setCopyError(null);
  }catch{if(alive.current)setCopyError('准确材料暂未完成复制或导出，请重试；未登记发送。');}finally{if(alive.current)setReading(false);}
 }
 const h=data?.handoff;
 return <Dialog drawer title={uiText("准确工作要求与资料")} onClose={onClose} busy={c.busy}><div className="dialog-body">{failed?<p role="alert" className="callout warning">{failed==='FORBIDDEN'?uiText('当前身份无权读取原准确交接。'):failed==='NOT_FOUND'?uiText('未找到原准确交接。'):uiText('原准确交接暂不可读。')}{uiText("未使用当前保存版代替。")}<button className="text-link" onClick={()=>setEpoch(x=>x+1)}>{uiText("重试原交接")}</button></p>:!h?<p role="status">{uiText("正在读取原准确交接…")}</p>:<><p className="eyebrow">{uiText("交接 ")}{h.sequence}{uiText(" · 说明书 v")}{h.snapshot.brief.version}{uiText(" · 手工交接")}</p><h3>{h.snapshot.task.name}</h3><p className="small muted">{h.recipient} · {h.visibility==='restricted'?uiText('受限共享'):uiText('公开摘要')} · {h.actor.name} · {formatTime(h.preparedAt)}</p><p className="small muted">{h.id}{uiText(" · 原材料不随当前保存版变化")}</p>{h.publicSummary&&<section className="callout"><h4>{uiText("明确可公开摘要")}</h4><p>{h.publicSummary}</p></section>}<div className="collaboration-actions"><button className="btn secondary small" disabled={!c.canWrite||reading} onClick={()=>{void produce('copied');}}>{uiText("复制准确材料")}</button><button className="btn secondary small" disabled={!c.canWrite||reading} onClick={()=>{void produce('exported');}}>{uiText("导出 Markdown 材料")}</button><button className="text-link small" disabled={!c.canWrite} onClick={()=>setManual(true)}>{uiText("登记手工交接与进展")}</button><button className="text-link small" onClick={()=>setBrief(true)}>{uiText("查看原说明书保存版")}</button></div>{copyError&&<p className="callout warning" role="alert">{uiLabel(copyError)}</p>}<BriefDocument version={h.snapshot.brief} prefix={`handoff-${id}`}/><h3>{uiText("本次明确选材")}</h3>{h.snapshot.materials?.map((m,i)=><section className="handoff-exact-source material-provided-text" key={i}><h4>{materialTitle(m)} · {materialVersion(m.versionLabel)}{m.reference.kind==='knowledge'?' · '+knowledgeCode(m.reference.id):''}</h4><p className="small muted">{materialRangeLabel(m)} · {m.actor.name} · {formatTime(m.recordedAt)}</p>{m.body===null?<p>{uiText("本次只提供元数据定位，没有提供正文。")}</p>:<MaterialText body={m.body} prefix={`handoff-material-${h.id}-${i}`}/>}<MaterialDeclarations material={m}/></section>)}{h.snapshot.references.length?h.snapshot.references.map(r=><section className="handoff-exact-source" key={r.key}><h4>{referenceLabel(r.reference)} {r.reference.kind==='input'?'':`v${r.reference.version}`}</h4>{r.record?<><MarkdownDocument text={r.record.content} prefix={`source-${r.key}`}/>{'detail'in r.record&&r.record.detail&&<p>{r.record.detail}</p>}</>:r.reference.kind==='input'?<><p className="prewrap">{r.reference.note}</p>{r.reference.url&&<p className="small muted">{uiText("普通链接 · 未获取正文：")}{r.reference.url}</p>}</>:null}</section>):!h.snapshot.materials?.length?<p className="small muted">{uiText("本次没有选择参考资料。")}</p>:null}<h3>{uiText("准确文件")}</h3>{h.snapshot.contents.map(f=><section className="handoff-exact-source" key={f.id}><strong>{f.name}</strong><p className="small muted">{f.sizeBytes} bytes · {f.representation.kind==='original_bytes'?uiText('原始字节'):f.representation.coverage} · SHA-256 {f.sha256}</p>{materials?.find(m=>m.contentId===f.id)?.state==='ready'?<a className="btn secondary small" href={`/api/contents/${f.id}/bytes`} download>{uiText("下载准确原件")}</a>:<p className="callout warning">{uiText("当前文件")}{materials?uiText('暂不可读'):uiText('可读性待核')}{uiText("，元数据与原定位保留。")}<button className="text-link" onClick={()=>setEpoch(x=>x+1)}>{uiText("重核原件")}</button></p>}</section>)}{!h.snapshot.contents.length&&<p className="small muted">{uiText("本次未选择文件；普通链接不代表已提供文件。")}</p>}{h.note&&<p className="callout">{h.note}</p>}<p className="small muted">{uiText("原文、选材、复制与导出均不证明发送、承接或开始；请按实际依据另行登记。")}</p></>}{manual&&h&&data&&<FactDialog c={c} h={Object.assign({},h,{briefVersion:h.snapshot.brief.version,state:data.state})} kind="sent" onClose={()=>setManual(false)}/>} {brief&&h&&<BriefVersionReader workspaceId={h.workspaceId} id={h.taskId} number={h.snapshot.brief.version} onClose={()=>setBrief(false)}/>}</div></Dialog>;
}
