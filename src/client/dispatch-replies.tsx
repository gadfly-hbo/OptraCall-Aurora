import {BusinessFolder} from './business.tsx';
import {uiText,uiLabel} from './language.ts';
import {Writing} from './six-writing.tsx';
import {substantiveBody} from './markdown.tsx';
import {MailAccounts} from './dispatch-accounts.tsx';
import {createDeliveryClient} from './delivery-api.ts';
import {createAcceptanceClient} from './acceptance-api.ts';
import {emptyProof,externalProof,ExternalFields} from './delivery-external.tsx';
import {useEffect,useRef,useState} from 'react';
import type {ReplyComparison,ReplyCheck,ReplyDecision,ReplyFeedback,ReplyHint,ReplyOriginal,SavedReply} from '../shared/dispatch.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import {Dialog,Icon} from './ui.tsx';

const api=createManagementClient();
const labels={
 checked:'已查',partial:'仅查到部分范围，请稍后重查或到邮箱核对',failed:'未查成，请稍后重试',
 authorization:'请在设置中核对原邮箱的读取授权',limited:'邮箱检查受限，请稍后再试',
};
const meanings={final:'交付',stage:'阶段成果',accepted:'承接',started:'开工',progress:'进展',question:'问题',awaiting_reply:'待答复',blocked:'阻塞',paused:'暂停',declined:'婉拒'};
type GapChoice={response:NonNullable<ReplyFeedback['response']>;label:string};
async function openGaps(w:string,taskId:string,round:string,signal:AbortSignal){
 const {deliveries}=await createDeliveryClient().list(w,taskId,signal),reviews=createAcceptanceClient();
 const candidates=deliveries.filter(d=>d.handoffId===round&&!d.supersededBy&&d.review?.decision==='supplement');
 const choices:GapChoice[]=[];
 for(const {id:deliveryId,version,title,review} of candidates){
  const view=await reviews.view(w,{taskId,deliveryId,version},signal);
  for(const g of view.gaps){
   if(g.reviewId===review?.id&&g.reviewId===view.current?.id&&!view.responses.some(r=>r.gapId===g.id))
    choices.push({response:{gapId:g.id,deliveryId,version},label:title+' v'+version+' · '+g.note});
  }
 }
 return choices;
}
type TaskRevisions={from:number;to:number};
type Changed={changed?:((revisions?:TaskRevisions)=>void)|undefined};
function Evidence({workspaceId,task,hint,message,attached}:{attached():void;workspaceId:string;task:string;hint:SavedReply|ReplyHint;message:ReplyOriginal}){
 const [comparison,set]=useState<ReplyComparison>(),[busy,wait]=useState(false),[failed,warn]=useState(false);
 async function compare(confirm?:string){
  wait(true);warn(false);
  try{
   const result=await api.request('/api/dispatch/replies/'+task+'/compare',(x):x is ReplyComparison=>
    v.record(x)&&v.str(x.kind)&&['none','exact','spacing','conflict','incomplete'].includes(x.kind)&&
    (x.kind==='exact'||x.kind==='spacing'?v.str(x.stamp)&&!!x.stamp&&v.str(x.original)&&v.integer(x.version)&&typeof x.attached==='boolean'&&Number.isInteger(x.difference):x.stamp===undefined),{
     workspaceId,key:hint.key,digest:message.digest,roundId:hint.operation,...(confirm?{confirm}:{})});
   set(result);if(result.attached)attached();
  }catch{set(undefined);warn(true);}finally{wait(false);}
 }
 const c=comparison;
 return <section className="reply-proof">
  {!c&&<button className="text-link" disabled={busy} onClick={()=>compare()}>{uiText('对照已交付版本')}</button>}
  {failed&&<p role="alert">{uiText('结果待核，请重新对照，不要重复登记。')}</p>}
  {c?.kind==='none'&&<p>{uiText('本轮尚无可附证的正式交付。')}</p>}
  {c?.version&&<strong>{uiText('交付 V')}{c.version}</strong>}
  {c?.kind==='incomplete'&&<p>{uiText('请收齐原件后再对照。')}</p>}
  {c?.kind==='conflict'&&<p role="alert">{c.issue==='files'?uiText('附件名称、数量或内容不符，请核对原件。'):c.issue==='body'?uiText('正文有实质差异，请按补交或新要求处理。'):uiText('正文或附件不符，请核对原件。不会覆盖交付。')}</p>}
  {c?.stamp&&<>
   <p>{c.kind==='exact'?uiText('正文与附件一致'):uiText('附件一致，仅空行位置或数量不同，换行数差值（交付减回信）')+' '+c.difference}</p>
   <details><summary>{uiText('查看交付原文')}</summary><div className="reply-text">{c.original}</div></details>
   {c.attached?<p role="status">{uiText('已补充邮件证据，原交付不变。')}</p>:
    <button className="btn primary small" disabled={busy} onClick={()=>compare(c.stamp)}>{uiText('确认仅补充证据')}</button>}
  </>}
 </section>;
}
function Feedback({workspaceId,task,hint,message,changed}:{workspaceId:string;task:string;hint:ReplyHint|SavedReply;message:ReplyOriginal}&Changed){
 const [action,choose]=useState<ReplyFeedback['action']|''>(''),[verified,verify]=useState(false),[body,include]=useState(false);
 const [busy,wait]=useState(false),[error,warn]=useState(false),[done,finish]=useState(message.registered);
 const delivery=action==='stage'||action==='final';
 const [gaps,options]=useState<GapChoice[]|null>(),[selected,select]=useState('');
 useEffect(()=>{
  if(!delivery||done)return;
  const controller=new AbortController(),{signal}=controller;
  options(undefined);
  openGaps(workspaceId,task,hint.operation,signal).then(list=>{if(!signal.aborted)options(list);},()=>{if(!signal.aborted)options(null);});
  return ()=>controller.abort();
 },[delivery,done,workspaceId,task,hint.operation]);
 const response=delivery?gaps?.find(g=>g.response.gapId===selected)?.response:undefined;
 const [reflection,reflect]=useState('');
 const [draft,edit]=useState(emptyProof),[confirmed,confirm]=useState(false);
 const external=delivery?externalProof(draft,confirmed):null;
 const noticeOnly=delivery&&body&&!substantiveBody(message.text);
 const ready=!delivery||!noticeOnly&&!!gaps&&(!selected||!!response)&&(!(confirmed||Object.values(draft).some(Boolean))||!!external)&&
  (message.files.length>0||body||!!external)&&message.files.every(f=>f.contentId);
 async function register(){
  if(!action||!ready||!verified)return;
  wait(true);warn(false);
  try{
   const input:ReplyFeedback={workspaceId,roundId:hint.operation,key:hint.key,digest:message.digest,action,body:delivery&&body,verified,...(response?{response}:{}),...(external?{external}:{})};
   const receipt=await api.request('/api/dispatch/replies/'+task+'/feedback',(x):x is {action:string;taskRevisions?:unknown}=>v.record(x)&&x.action===action&&
    (delivery?v.id(x.delivery)&&(!response||response.deliveryId===x.delivery):x.delivery===null),input);
   const r=receipt.taskRevisions;
   finish(action);changed?.(v.record(r)&&v.integer(r.from)&&v.integer(r.to)&&r.to>r.from?{from:r.from,to:r.to}:undefined);
  }catch{warn(true);}finally{wait(false);}
 }
 if(done)return <p role="status">{uiText("已登记")}{response||message.supplement?uiText('补交'):uiLabel(meanings[done])}{done==='final'?uiText(' · 验收另行确认'):''}</p>;
 return <div className="reply-feedback">
  <Writing disabled={busy} fields={[[ '核对疑点',reflection,reflect ]]}/>
  {reflection&&<details open><summary>{uiText("本人思考 · 不作为来信原文")}</summary><textarea value={reflection} onChange={e=>reflect(e.target.value)}/></details>}
  <label>{uiText("按回信内容登记")}<select disabled={busy} value={action} onChange={e=>{choose(e.target.value as ReplyFeedback['action']|'');verify(false);warn(false);include(false);confirm(false);select('');}}>
    <option value="">{uiText("请选择")}</option>
    {Object.entries(meanings).map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select>
  </label>
  {delivery&&gaps===null&&<p role="alert">{uiText("无法核对原交付，请重新打开原信。")}</p>}
  {delivery&&gaps?.map(({response:r,label})=><label key={r.gapId}>
   <input type="checkbox" disabled={busy} checked={selected===r.gapId} onChange={e=>{select(e.target.checked?r.gapId:'');verify(false);}}/>{uiText(" 补交给 ")}{label}
  </label>)}
  {delivery&&<ExternalFields disabled={busy} draft={draft} edit={edit} confirmed={confirmed} confirm={b=>{confirm(b);verify(false);}}/>}
  {delivery&&message.text&&<label><input type="checkbox" disabled={busy} checked={body} onChange={e=>{include(e.target.checked);verify(false);}}/>{uiText(" 正文包含实质成果，作为交付原文")}</label>}
  {delivery&&gaps&&!ready&&<p>{message.files.length?uiText('请先收齐本次附件。'):uiText('仅有通知或链接时，请先核对实际成果。')}</p>}
  {noticeOnly&&<p role="alert">{uiText("通知和链接不能作为完整正文，请取消勾选并核对原件或外部成果。")}</p>}
  {action&&<label><input type="checkbox" disabled={busy||!ready} checked={verified} onChange={e=>verify(e.target.checked)}/>
   {delivery?uiText(' 已核实承接人、采用的 v')+message.briefVersion+uiText(' 和本次')+uiLabel(meanings[action]):action==='accepted'?uiText(' 已核实承接人和采用的 v')+message.briefVersion:uiText(' 已核实本轮委托及')+uiLabel(meanings[action])+uiText('依据')}
  </label>}
  {error&&<p role="alert">{uiText("登记未确认，请核对本轮要求、来信和材料，已登记的事实会保留。")}</p>}
  {action&&<button className="btn primary small" disabled={busy||!verified||!ready} onClick={register}>{uiText("登记")}{response?uiText('补交'):uiLabel(meanings[action])}</button>}
 </div>;
}
function isOriginal(value:unknown):value is ReplyOriginal{
 return v.record(value)&&(value.identityConflict===undefined||value.identityConflict===true)&&(value.attached===undefined||value.attached===true)&&(value.briefVersion===undefined||v.integer(value.briefVersion))&&(value.registered===undefined||v.str(value.registered)&&Object.hasOwn(meanings,value.registered))&&v.str(value.digest)&&v.str(value.from)&&v.str(value.to)&&v.instant(value.at)&&v.str(value.subject)&&v.str(value.text)&&
  Array.isArray(value.files)&&value.files.every(f=>v.record(f)&&v.str(f.name)&&v.integer(f.size)&&v.integer(f.part)&&v.str(f.sha256)&&(f.contentId===undefined||v.id(f.contentId)));
}
function Original({workspaceId,task,hint,local=false,refresh,changed}:{workspaceId:string;task:string;hint:ReplyHint|SavedReply;local?:boolean;refresh?():void}&Changed){
 const [message,show]=useState<ReplyOriginal>(),[busy,wait]=useState(false),[failed,warn]=useState(false),[saved,keep]=useState(local);
 async function read(part?:number){
  wait(true);warn(false);
  const url='/api/dispatch/replies/'+task+'/';
  const base={workspaceId,key:hint.key};
  try{
   if(!message){
    show(await api.request(url+(local?'stored':'original'),isOriginal,local?base:{...base,operationId:hint.operation}));
   }else{
    const payload={...base,digest:message.digest};
    show(await api.request(url+(part?'part':'save'),isOriginal,part?{...payload,part}:{...payload,roundId:hint.operation}));
    keep(true);refresh?.();
   }
  }catch{warn(true);}finally{wait(false);}
 }
 if(!message)return <div>
  <button className="text-link" disabled={busy} onClick={()=>read()}>{busy?uiText('读取中…'):local?uiText('查看已收原信'):uiText('查看原信和附件清单')}</button>
  {!local&&<p>{uiText("仅读取这一封完整邮件，不保存或打开附件。")}</p>}
  {failed&&<p role="alert">{local?uiText('已保存原信暂不可读。'):uiText('无法核对原信，请重新检查或在原邮箱查看。')}</p>}
 </div>;
 const quote=message.text.search(/(?:^|\n)>(?:[^\n]*\n>)*[^\n]*\s*$/u);
 return <div>
  <p><bdi>{message.from}</bdi> → <bdi>{message.to}</bdi></p>
  <div className="reply-text">{message.text?(quote<0?message.text:message.text.slice(0,quote)):uiText('无可显示的纯文本，请在原邮箱核对。')}</div>
  {quote>=0&&<details><summary>{uiText("查看引用")}</summary><div className="reply-text">{message.text.slice(quote)}</div></details>}
  {!!message.files.length&&<p>{uiText("附件清单 · ")}{message.files.length}{uiText(" 件")}</p>}
  {message.files.map(f=><div key={f.part} className="reply-part">
   <details><summary><bdi>{f.name}</bdi> · {f.size}{uiText(" 字节")}</summary>{uiText("分件 ")}{f.part} · SHA-256 {f.sha256}</details>
   {saved&&(f.contentId?<a className="text-link" href={'/api/contents/'+f.contentId+'/bytes'} download>{uiText("下载原件")}</a>:
    <button className="text-link" disabled={busy} onClick={()=>read(f.part)}>{uiText("收取此件")}</button>)}
  </div>)}
  {!!message.files.length&&!('files' in hint)&&<BusinessFolder w={workspaceId} task={task} hashes={message.files.map(f=>f.sha256)}/>}
  {!saved&&<button className="btn secondary small" disabled={busy} onClick={()=>read()}>{uiText("保存原信")}{message.files.length?uiText('（含附件）'):''}</button>}
  {saved&&<><p>{uiText("原信已保存 · 可离线查看")}</p>{message.attached&&<p role="status">{uiText('已补充邮件证据，原交付不变。')}</p>}
   {message.identityConflict&&<p role="alert">{uiText('原信标识冲突，请在邮箱核对')}</p>}
   {!!message.briefVersion&&!message.identityConflict&&!message.attached&&!message.registered&&message.files.every(f=>f.contentId)&&
   <Evidence attached={()=>show({...message,attached:true})} key={message.digest} workspaceId={workspaceId} task={task} hint={hint} message={message}/>}
   {message.briefVersion&&!message.identityConflict&&!message.attached&&<Feedback workspaceId={workspaceId} task={task} hint={hint} message={message} changed={changed}/>}</>}
  {failed&&<p role="alert">{saved?uiText('此件未收取，请核对文件和格式。已收原件保留。'):uiText('无法确认原信一致或保存结果，请先核对已收原信。')}</p>}
 </div>;
}
function Saved({workspaceId,task,version,changed}:{workspaceId:string;task:string;version:number}&Changed){
 const [items,list]=useState<SavedReply[]>([]),[error,warn]=useState(false),[open,toggle]=useState(false);
 useEffect(()=>{
  const c=new AbortController();
  api.request('/api/dispatch/replies/'+task+'/saved',(x):x is {items:SavedReply[]}=>v.record(x)&&Array.isArray(x.items)&&x.items.every(a=>
   v.record(a)&&v.str(a.key)&&v.id(a.operation)&&v.str(a.subject)&&v.str(a.from)&&v.instant(a.at)&&v.str(a.digest)),undefined,c.signal)
   .then(r=>{if(!c.signal.aborted){list(r.items);warn(false);}},()=>{if(!c.signal.aborted)warn(true);});
  return ()=>c.abort();
 },[task,version]);
 if(error)return <span>{uiText("已收原信列表暂不可读")}</span>;
 if(!items.length)return null;
 return <><button className="text-link" onClick={()=>toggle(true)}>{uiText("已收原信（")}{items.length}）</button>
  {open&&<Dialog title={uiText("已收原信")} className="dispatch-sheet" onClose={()=>toggle(false)}>
   <div className="dialog-body reply-check">
    {items.map(h=><article key={h.key} className="reply-group">
     <strong><bdi>{h.subject}</bdi></strong><p><bdi>{h.from}</bdi> · {new Date(h.at).toLocaleString()}</p>
     <Original workspaceId={workspaceId} task={task} hint={h} local changed={changed}/>
    </article>)}
   </div>
   <footer className="dialog-footer"><button className="btn primary" onClick={()=>toggle(false)}>{uiText("关闭")}</button></footer>
  </Dialog>}
 </>;
}
function isHint(h:unknown):h is ReplyHint{
 return v.record(h)&&(h.blocked===undefined||typeof h.blocked==='boolean')&&
  (h.comparison===undefined||v.record(h.comparison)&&v.instant(h.comparison.sentAt)&&v.str(h.comparison.to)&&
   v.str(h.comparison.server)&&['missing','same','different','conflict'].includes(h.comparison.server)&&
   v.str(h.comparison.reference)&&['sent','ledger','other','none'].includes(h.comparison.reference))&&v.id(h.task)&&v.id(h.operation)&&v.str(h.key)&&v.str(h.subject)&&v.instant(h.at)&&v.str(h.from)&&
  v.str(h.recipient)&&v.str(h.originalSubject)&&typeof h.junk==='boolean'&&typeof h.matched==='boolean'&&v.str(h.reason)&&
  (h.review===undefined||v.record(h.review)&&v.id(h.review.roundId)&&v.integer(h.review.revision)&&v.instant(h.review.at)&&
    v.str(h.review.reason)&&(h.review.action==='exclude'||h.review.action==='link'));
}
function valid(value:unknown):value is ReplyCheck{
 return v.record(value)&&v.instant(value.at)&&Array.isArray(value.results)&&value.results.every(r=>
  v.record(r)&&v.str(r.email)&&v.str(r.scope)&&(r.retryAt===undefined||v.instant(r.retryAt))&&v.str(r.state)&&Object.hasOwn(labels,r.state)&&Array.isArray(r.items)&&r.items.every(isHint));
}
function Verify({workspaceId,hint:h,close,save}:{workspaceId:string;hint:ReplyHint;close():void;save(h:ReplyHint):void}){
 const [verified,verify]=useState(false),[reason,explain]=useState(''),[busy,wait]=useState(false),[failed,warn]=useState(false);
 const prior=h.review,ready=!busy&&(!prior||!!reason.trim());
 async function submit(action:ReplyDecision['action']){
  wait(true);warn(false);
  const input:ReplyDecision={workspaceId,roundId:h.operation,key:h.key,operationId:crypto.randomUUID(),expectedRevision:prior?.revision??0,
   action,verified:action==='link'&&verified,reason:reason.trim()};
  try{
   const result=await api.request('/api/dispatch/replies/'+h.task+'/review',isHint,input);
   if(result.operation!==h.operation||result.key!==h.key||result.review?.action!==action)throw Error();
   save(result);
  }catch{warn(true);}finally{wait(false);}
 }
 return <Dialog title={prior?uiText('更正关联'):uiText('核对疑似回信')} className="dispatch-sheet" busy={busy} onClose={close} isolateCancel>
  <div className="dialog-body reply-check">
   <p className="callout warning">{h.junk?uiText('来自垃圾邮件。'):''}{uiText("请先独立核实发件人和任务，不会自动收取材料。")}</p>
   <div className="reply-pair">
    <section><strong>{uiText('本轮派发')}</strong><p><bdi>{h.originalSubject}</bdi></p>
     {h.comparison&&<><bdi>{h.recipient}</bdi> → <bdi>{h.comparison.to}</bdi><p>{new Date(h.comparison.sentAt).toLocaleString()}</p></>}</section>
    <section><strong>{uiText('回复原信')}</strong><p><bdi>{h.subject||uiText('无主题')}</bdi></p>
     <bdi>{h.from}</bdi> → <bdi>{h.recipient}</bdi><p>{new Date(h.at).toLocaleString()}</p></section>
   </div>
   <p>{uiLabel(h.reason)}</p>
   {h.comparison&&<p>{uiLabel(({missing:'未取得已发原件',same:'已发与账本标识相同',different:'已发与账本标识不同',conflict:'已发线索冲突'})[h.comparison.server])} · {
    uiLabel(({sent:'引用已发原件',ledger:'引用派发记录',other:'引用未核实',none:'无原信引用'})[h.comparison.reference])}</p>}
   {prior&&<><p>{h.reason} · {new Date(prior.at).toLocaleString()} {prior.reason}</p>
    <label>{uiText("更正原因")}<input className="field-input" maxLength={200} value={reason} onChange={e=>explain(e.target.value)}/></label></>}
   {h.blocked&&<p role="alert">{uiText('请回邮箱核对冲突，不能直接关联。')}</p>}
   {!h.blocked&&!h.matched&&<label><input type="checkbox" checked={verified} onChange={e=>verify(e.target.checked)}/>{uiText(" 已独立核实身份和本轮委托，确认属于本任务")}</label>}
   {failed&&<p role="alert">{uiText("未能确认关联结果，请返回原任务重新检查。")}</p>}
  </div>
  <footer className="dialog-footer">
   {prior?.action!=='exclude'&&<button className="text-link" disabled={!ready} onClick={()=>submit('exclude')}>{uiText("排除")}</button>}
   <button className="text-link" disabled={busy} onClick={close}>{uiText("暂不登记")}</button>
   {!h.blocked&&!h.matched&&<button className="btn primary" disabled={!verified||!ready} onClick={()=>submit('link')}>{uiText("关联到本轮")}</button>}
  </footer>
 </Dialog>;
}
export function ReplyButton({workspaceId,task,navigate,changed,sender}:{workspaceId:string;sender?:{account?:string;from:string};task?:string;navigate?(path:string):void}&Changed){
 const [data,show]=useState<ReplyCheck>(),[previous,keep]=useState<ReplyCheck>();
 const [busy,wait]=useState(false),[error,warn]=useState(false),[open,toggle]=useState(false);
 const [selected,select]=useState<ReplyHint>(),[version,refresh]=useState(0);
 function update(result:ReplyHint){
  if(!data)return;
  const {review}=result;
  const next={...data,results:data.results.map(r=>({...r,items:r.items.map(h=>{
   if(h.key!==result.key||!review)return h;
   if(h.operation===result.operation)return result;
   return {...h,matched:false,review,reason:review.action==='link'?'已关联其他轮次':'已排除'};
  })}))};
  if(previous===data)keep(next);
  show(next);select(undefined);
 }
 const title=uiText(task?'收取回信':'检查新回复');
 const active=useRef<AbortController|null>(null);
 const [includeSent,include]=useState(false);
 useEffect(()=>()=>{active.current?.abort();},[workspaceId,task]);
 function close(){active.current?.abort();active.current=null;wait(false);toggle(false);include(false);}
 async function check(){
  if(active.current)return;
  const controller=new AbortController();
  active.current=controller;
  wait(true);warn(false);toggle(true);
  try{
   const result=await api.request('/api/dispatch/replies'+(task?'/'+task:''),valid,{workspaceId,...(includeSent?{includeSent:true}:{})},controller.signal);
   if(controller.signal.aborted)return;
   show(result);
   window.dispatchEvent(new Event('aurora-copies'));
   if(result.results.every(r=>r.state==='checked'))keep(result);
  }catch{if(!controller.signal.aborted){warn(true);show(undefined);}}finally{if(active.current===controller){active.current=null;wait(false);}}
 }
 function list(check:ReplyCheck){
  return <><p>{uiText("截至 ")}{new Date(check.at).toLocaleString()}{uiText(' · 未改变已读状态')}</p>
   {!check.results.length&&<p>{uiText("没有可检查的邮件外发记录。")}</p>}
   {check.results.map((r,i)=><section className="reply-group" key={i}>
    <strong>{r.email}</strong><p>{r.scope} · {uiLabel(labels[r.state])}</p>
    {(r.state==='partial'||r.state==='failed'||!r.items.length&&r.state==='checked')&&<p>{uiText('稍后可重新检查，无需重发。')}</p>}
    {r.state==='limited'&&r.retryAt&&<p>{uiText("建议重试时间 · ")}{new Date(r.retryAt).toLocaleString()}</p>}
    {r.state==='checked'&&!r.items.length&&<p>{uiText("本次未找到匹配回信。新邮件可能尚未被索引。")}</p>}
    {!!r.items.length&&<p>{new Set(r.items.map(h=>h.key)).size}{uiText(" 封线索 · ")}{new Set(r.items.filter(h=>!h.matched&&!h.review).map(h=>h.key)).size}{uiText(" 封待核")}</p>}
    {[false,true].map(junk=>r.items.some(h=>h.junk===junk)&&<div key={String(junk)}>
     <strong>{junk?uiText('垃圾邮件 · 请先独立核实'):uiText('常规邮件')}</strong>
     {r.items.filter(h=>h.junk===junk).map(h=><article key={h.key+h.operation}>
      <bdi>{h.subject||uiText('无主题')}</bdi><p><bdi>{h.from}</bdi> · {new Date(h.at).toLocaleString()}</p>
      <span>{uiText("协作 ")}{h.operation.slice(0,8).toUpperCase()} · {!h.matched&&!h.review&&uiText('待核 · ')}{h.reason}</span>
      {!h.matched&&!h.review&&<p>{uiText('归属待核对，附件未自动保存。')}</p>}
      {h.archived&&h.files&&<BusinessFolder w={workspaceId} task={h.task} hashes={h.files}/>}
      {task&&data===check&&<>
       {h.matched&&<Original workspaceId={workspaceId} task={task} hint={h} local={h.archived===true} changed={changed} refresh={()=>refresh(n=>n+1)}/>}
       <button className="text-link" onClick={()=>select(h)}>{h.review?uiText('更正关联'):h.matched?uiText('核对归属'):uiText('核对回信')}</button>
      </>}
      {navigate&&<button className="text-link" onClick={()=>{toggle(false);navigate('/tasks/'+h.task+'?tab=dispatch');}}>{uiText("回原任务")}</button>}
     </article>)}
    </div>)}
   </section>)}</>;
 }
 const trigger=useRef<HTMLButtonElement>(null);
 const receive=<button ref={trigger} className={task?'btn primary small':'text-link'} aria-disabled={busy} onClick={()=>{if(!busy)void check();}}><Icon name={task?'mail':'refresh'}/>{busy?uiText('检查中…'):title}</button>;
 return <>
  {task&&sender?.account?<MailAccounts workspace={workspaceId} original={{id:sender.account,email:sender.from,receive}}/>:receive}
  {task&&<Saved workspaceId={workspaceId} task={task} version={version} changed={changed}/>}
  {open&&selected&&<Verify workspaceId={workspaceId} hint={selected} close={()=>select(undefined)} save={update}/>}
  {open&&!selected&&<Dialog opener={trigger.current} title={title} className="dispatch-sheet" onClose={close}>
   <div className="dialog-body reply-check">
    {busy?<p role="status">{uiText("正在检查原发件邮箱…")}</p>:<>
     {error&&<p role="alert">{uiText("检查未完成，请稍后重试。")}</p>}
     {task&&sender?.from.toLowerCase().endsWith('@qq.com')&&<label><input type="checkbox" checked={includeSent} onChange={e=>include(e.target.checked)}/>{uiText('重新检查时同时核对本任务 QQ 已发邮件头')}</label>}
     {data&&list(data)}
     {previous&&previous!==data&&<details><summary>{uiText("上次完整检查")}</summary>{list(previous)}</details>}
    </>}
   </div>
   <footer className="dialog-footer"><button className="btn secondary" onClick={close}>{uiText("关闭")}</button>
    <button className="btn primary" disabled={busy} onClick={check}>{uiText("重新检查")}</button></footer>
  </Dialog>}
 </>;
}
