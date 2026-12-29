import {uiText,uiLabel} from './language.ts';
import {useContext} from 'react';
import {createPortal} from 'react-dom';
import {Sheet} from './six-layer.tsx';
import {Writing,WritingContext} from './six-writing.tsx';
import {useEffect,useState} from 'react';
import type {AcceptanceRecord,GapRecord} from '../shared/acceptance-contracts.ts';
import type {GapStatus,GapTarget} from '../shared/dispatch.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import {formatWorkspaceTime as time} from './workspace-time.ts';

const api=createManagementClient();
const path=(id:string)=>'/api/dispatch/mail/'+id;
function targetValid(x:unknown,round:string):x is GapTarget{
 return v.record(x)&&x.round===round&&v.str(x.to)&&v.str(x.from)&&v.str(x.subject)&&
  (x.reply===undefined||v.record(x.reply)&&v.str(x.reply.key)&&v.str(x.reply.digest)&&v.instant(x.reply.at)&&v.integer(x.reply.revision));
}
function valid(x:unknown):x is GapStatus{
 return v.record(x)&&v.id(x.operationId)&&v.str(x.to)&&v.instant(x.at)&&['accepted','rejected','unknown'].includes(String(x.state));
}
export function useGapTarget(id:string,round?:string|null){
 const [value,set]=useState<GapTarget|null>();
 useEffect(()=>{
  set(undefined);if(!round)return;
  const c=new AbortController();
  void api.request(path(id)+'/target/'+round,(x):x is {value:GapTarget|null}=>v.record(x)&&(x.value===null||
   targetValid(x.value,round)),undefined,c.signal)
   .then(x=>{if(!c.signal.aborted)set(x.value);}).catch(()=>{if(!c.signal.aborted)set(null);});
  return ()=>c.abort();
 },[id,round]);
 return value?.round===round?value:null;
}
export async function communicate(g:GapRecord,target:GapTarget,previous:string|null,message=g.note){
 const operationId=crypto.randomUUID();
 return api.request(path(g.taskId)+'/gap/'+g.id,(x):x is GapStatus=>valid(x)&&x.operationId===operationId&&x.to===target.to,{
  workspaceId:g.workspaceId,operationId,deliveryId:g.deliveryId,version:g.version,note:g.note,target,previous,...(message!==g.note?{message}:{}),
 });
}
const labels={accepted:'补充邮件已提交 · 待补交',unknown:'提交结果待核，请先核对原邮箱，勿重发',rejected:'补充邮件未提交，可人工转达'};
export function GapMail({gap,active,disabled,onResult,slot}:{slot?:HTMLElement|null;gap:GapRecord;active:boolean;disabled:boolean;onResult():void}){
 const [state,set]=useState<GapStatus|null>(),[busy,wait]=useState(false),[failed,warn]=useState(false),[tick,refresh]=useState(0);
 const compact=!!useContext(WritingContext),[mode,open]=useState<''|'edit'|'preview'>('');
 const [message,edit]=useState(gap.note),[notice,say]=useState('');
 const target=useGapTarget(gap.taskId,active&&state?.state!=='accepted'&&state?.state!=='unknown'?gap.basis.handoffId:null);
 useEffect(()=>{
  const c=new AbortController();
  void api.request(path(gap.taskId)+'/gap/'+gap.id,(x):x is {value:GapStatus|null}=>v.record(x)&&(x.value===null||valid(x.value)),undefined,c.signal)
   .then(x=>{if(!c.signal.aborted){set(x.value);warn(false);}}).catch(()=>{if(!c.signal.aborted)warn(true);});
  return ()=>c.abort();
 },[gap.taskId,gap.id,tick]);
 async function send(){
  if(!target||busy||disabled||!active||state===undefined||state&&state.state!=='rejected')return;
  wait(true);
  try{set(await communicate(gap,target,state?.operationId??null,message));open('');onResult();}
  catch{warn(true);}finally{wait(false);}
 }
 if(failed)return <p role="alert">{uiText("请先核对原结果，勿重复传达。")}<button className="text-link" onClick={()=>refresh(n=>n+1)}>{uiText("核对传达结果")}</button></p>;
 if(state===undefined)return null;
 if(compact&&active&&(!state||state.state==='rejected')){
  const action=<button className="sx-main" disabled={disabled} onClick={()=>{open('edit');say('')}}>{uiText("转达要求")}</button>;
  return <>{slot?createPortal(action,slot):action}
   {state&&<small>{uiLabel(labels[state.state])}</small>}
   {mode&&<Sheet title={mode==='edit'?uiText('转达要求'):uiText('邮件预览')} style="panel" close={()=>{if(!busy)open('')}}
    extra={mode==='edit'&&<Writing disabled={disabled} fields={[[ '补充通知',message,edit ]]}/>}>
    <div className="sx-form">
     {mode==='edit'?<>
      <details><summary>{uiText("原补充意见 · V")}{gap.version}</summary><p className="td-text">{gap.note}</p></details>
      <label>{uiText("回复内容")}<textarea aria-label={uiText("回复内容")} rows={6} value={message} onChange={e=>{edit(e.target.value);say('')}}/></label>
      <small>{target?uiText('原邮箱 · ')+target.from:uiText('请人工转达，之后登记实际情况。')}{uiText(" 修改本次通知不改变验收记录。")}</small>
      <div className="sx-end"><button disabled={!message.trim()} onClick={async()=>{
       try{await navigator.clipboard.writeText(message);say('已复制，实际转达后请登记。')}catch{say('复制失败，请选择上方文字手动复制。')}
      }}>{uiText("复制全文")}</button>
      {target&&<button className="sx-main" disabled={disabled||!message.trim()||message.length>4000||gap.note.length>4000} onClick={()=>open('preview')}>{uiText("预览邮件")}</button>}</div>
      {target&&(message.length>4000||gap.note.length>4000)&&<small>{uiText("原意见或通知超过邮件上限，请人工转达。")}</small>}
      {notice&&<p role="status">{uiLabel(notice)}</p>}
     </>:target&&<><small>{target.from} → {target.to}</small><strong>{target.subject}</strong>
      <p className="td-text">{message}</p><div className="sx-end"><button disabled={busy} onClick={()=>open('edit')}>{uiText("返回修改")}</button>
      <button className="sx-main" disabled={busy||disabled} onClick={()=>void send()}>{uiText("确认并回复")}</button></div></>}
    </div>
   </Sheet>}
  </>
 }
 return <>
  {state?<p role="status">{active?uiLabel(labels[state.state]):state.state==='accepted'?uiText('补充邮件已提交'):uiLabel(labels[state.state])} · {time(state.at)} · {state.to}</p>:
   active&&<strong>{uiText("待传达 · 复制不会发送")}</strong>}
  {active&&target&&(!state||state.state==='rejected')&&gap.note.length<=4000&&
   <details><summary>{uiText("邮件传达")}</summary>
    <p>{target.from} → {target.to}<br/>{target.subject}</p>{target.reply&&<small>{uiText("回复 ")}{time(target.reply.at)}{uiText(" 的来信")}</small>}<p className="body-copy">{gap.note}</p>
    <button className="btn primary small" disabled={busy||disabled} onClick={()=>void send()}>{uiText("确认并回复")}</button>
   </details>}
 </>;
}

type Notice={earlier:boolean;target:GapTarget|null;header:string;status:GapStatus|null};
export function DecisionNotice({review:r,disabled}:{review:AcceptanceRecord;disabled:boolean}){
 const [plan,set]=useState<Notice|null>(),[message,edit]=useState(''),[later,defer]=useState(false);
 const [busy,wait]=useState(false),[error,fail]=useState(false),[tick,reload]=useState(0);
 const url=path(r.taskId)+'/notice/'+r.id,round=r.basis.handoffId!;
 useEffect(()=>{
  const c=new AbortController();
  void api.request(url,(x):x is {value:Notice|null}=>v.record(x)&&(x.value===null||v.record(x.value)&&typeof x.value.earlier==='boolean'&&v.str(x.value.header)&&
   (x.value.target===null||targetValid(x.value.target,round))&&(x.value.status===null||valid(x.value.status))),undefined,c.signal)
   .then(x=>{if(!c.signal.aborted){set(x.value);fail(false);}}).catch(()=>{if(!c.signal.aborted)fail(true);});
  return ()=>c.abort();
 },[url,round,tick]);
 const target=plan?.target,status=plan?.status;
 async function notify(){
  if(!plan||busy||disabled||!target||status&&status.state!=='rejected')return;
  wait(true);
  const operationId=crypto.randomUUID();
  try{
   const result=await api.request(url,(x):x is GapStatus=>valid(x)&&x.operationId===operationId&&x.to===target.to,
    {workspaceId:r.workspaceId,operationId,target,previous:status?.operationId??null,note:plan.header,message});
   set({...plan,status:result});
  }catch{fail(true);}finally{wait(false);}
 }
 if(plan?.earlier&&!error)return <p role="status">{status?.state==='unknown'?uiText('更正已保存，原通知发送待核，请勿重发。'):uiText('原通知已提交，更正未发出，请核对原线程。')}
  <button className="text-link" onClick={()=>reload(n=>n+1)}>{uiText('核对传达结果')}</button></p>;
 if(error||status?.state==='unknown')return <p role="alert">{uiText('决定已保存，发送待核。请核对原邮箱，勿重发。')}
  <button className="text-link" onClick={()=>reload(n=>n+1)}>{uiText('核对传达结果')}</button></p>;
 if(!plan)return null;
 if(status?.state==='accepted')return <p role="status">{uiText('反馈已提交至原邮箱，尚未确认对方实收。')} {status.to} · {time(status.at)}</p>;
 return <section className="callout">
  <strong>{!target?uiText('决定已保存，通知渠道待核。'):status?uiText('决定已保存，反馈未提交。'):uiText('决定已保存，反馈尚未发出。')}</strong>
  {later&&target?<button className="text-link" onClick={()=>defer(false)}>{uiText('核对验收反馈')}</button>:<>
   <p>{plan.header}</p>
   {target?<><small>{target.from} → {target.to}<br/>{target.subject}</small>
    <label className="field">{r.decision==='supplement'?uiText('公开补交要求'):uiText('对方可见的意见（选填）')}
     <textarea rows={2} maxLength={2000} disabled={busy} value={message} onChange={e=>edit(e.target.value)}/></label>
    <small>{uiText('只发送上方结论和公开内容，不附内部验收说明。')}</small>
    <div className="acceptance-actions"><button className="text-link" disabled={busy} onClick={()=>defer(true)}>{uiText('稍后通知')}</button>
     <button className="btn primary small" disabled={disabled||busy||r.decision==='supplement'&&!message.trim()} onClick={()=>void notify()}>{uiText('确认通知对方')}</button></div>
   </>:<p>{uiText('请核对原邮箱和本轮交接，无法直接通知。')}</p>}
  </>}
 </section>;
}

export function RequestMail({request:r,disabled,refresh}:{
 request:import('../shared/collaboration-contracts.ts').CollaborationRequest;disabled:boolean;refresh():void;
}){
 const [target,set]=useState<GapTarget|null>(null),[busy,wait]=useState(false),[failed,warn]=useState(false);
 const url=path(r.taskId)+'/request/'+r.id,receipt=r.email;
 useEffect(()=>{
  set(null);warn(false);
  if(r.state!=='prepared'||receipt&&receipt.state!=='rejected')return;
  const c=new AbortController();
  void api.request(url,(x):x is {value:GapTarget|null}=>v.record(x)&&(x.value===null||
   targetValid(x.value,r.handoffId)),undefined,c.signal)
   .then(x=>{if(!c.signal.aborted)set(x.value);}).catch(()=>{if(!c.signal.aborted)set(null);});
  return ()=>c.abort();
 },[r,url,receipt]);
 async function send(){
  if(!target||busy||disabled||failed)return;
  const operationId=crypto.randomUUID();
  wait(true);
  try{
   await api.request(url,(x):x is GapStatus=>valid(x)&&x.operationId===operationId&&x.to===target.to,{
    workspaceId:r.workspaceId,operationId,note:r.message,target,previous:receipt?.operationId??null,
   });
   set(null);
  }catch{warn(true);}finally{wait(false);refresh();}
 }
 if(failed&&(!receipt||receipt.state==='rejected'))return <p role="alert">{uiText("结果待核，请先核对原邮箱，勿重发。")}<button className="text-link" onClick={refresh}>{uiText("核对传达结果")}</button></p>;
 return <>
  {receipt&&<p role="status">{receipt.state==='accepted'?uiText('邮件已提交'):receipt.state==='unknown'?uiText('提交结果待核，请核对原邮箱，勿重发'):uiText('邮件未提交')} · {time(receipt.at)} · {receipt.to}</p>}
  {target&&r.state==='prepared'&&(!receipt||receipt.state==='rejected')&&<details><summary>{uiText("回复原邮件")}</summary>
   <p>{target.from} → {target.to}<br/>{target.subject}</p>{target.reply&&<small>{uiText("回复 ")}{time(target.reply.at)}{uiText(" 的来信")}</small>}
   <p className="body-copy">{r.message}</p>
   <button className="btn primary small" disabled={busy||disabled||failed} onClick={()=>void send()}>{uiText("确认并回复")}</button>
  </details>}
 </>;
}
