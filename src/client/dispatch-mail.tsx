import {uiText,uiLabel} from './language.ts';
import {useEffect,useState} from 'react';
import type {EmailPreview,EmailSelection,EmailStatus} from '../shared/dispatch.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import {Dialog,Icon} from './ui.tsx';

const api=createManagementClient();
const path=(id:string)=>'/api/dispatch/mail/'+id;
const messages:Record<string,string>={
 RATE_LIMIT:'该邮箱发送受限，请到原投递记录核对可重试时间。',RECIPIENT:'请检查收件邮箱，不能发送至本人、停用或保留地址。',REAUTHORIZE:'请在设置中核对原发件邮箱和授权。',
 CHECK_SELECTION:'请检查单个收件地址、必需文件和含编码的邮件大小。',PREVIEW_EXPIRED:'预览已失效，请重新核对。',
 OUTBOUND_BLOCKED:'请检查内部背景和分享范围。',MATERIAL_UNAVAILABLE:'请检查必需文件和原件是否可用。',
 MAIL_IN_FLIGHT:'原投递仍待核，请先回到原任务查证。',REVISION_CONFLICT:'原任务或授权已变化，请重新核对。',
 HANDOFF_CONFLICT:'交接发生变化，请重新核对。',NETWORK:'邮箱连接失败，请核对网络和原操作。',
 VAULT_UNAVAILABLE:'系统安全存储暂不可用，请核对原连接。',IDENTITY_MISMATCH:'发件身份不符，请核对原邮箱。',
};
function isPreview(x:unknown):x is EmailPreview{
 return v.record(x)&&(x.dueDate===undefined||v.str(x.dueDate))&&v.id(x.token)&&v.id(x.operationId)&&v.str(x.subject)&&v.str(x.to)&&v.str(x.from)&&v.str(x.text)&&v.str(x.document)&&
  Array.isArray(x.warnings)&&x.warnings.every(v.str)&&Array.isArray(x.files)&&x.files.every(f=>v.record(f)&&v.str(f.name)&&v.integer(f.size));
}
function isStatus(x:unknown):x is EmailStatus{
 return v.record(x)&&(x.account===undefined||v.id(x.account))&&v.id(x.operationId)&&v.str(x.from)&&v.str(x.to)&&v.str(x.subject)&&v.instant(x.at)&&
  (x.nonSubmissionEvidence===undefined||x.manual===true&&x.state==='rejected'&&v.str(x.nonSubmissionEvidence))&&typeof x.registered==='boolean'&&['accepted','unknown','pending','rejected'].includes(String(x.state));
}
async function post<T>(url:string,input:object,test:(x:unknown)=>x is T,signal?:AbortSignal){
 const value=await api.request(url,(x):x is T|{problem:string}=>test(x)||v.record(x)&&v.str(x.problem),input,signal);
 if(test(value))return value;
 throw Error(messages[value.problem]??'请先回原任务核对投递结果。');
}
export async function previewMail(selection:EmailSelection,signal:AbortSignal){
 const result=await post(path(selection.packet.id)+'/preview',selection,isPreview,signal);
 if(result.operationId!==selection.packet.operationId)throw Error('预览已过期。');
 return result;
}
export function submitMail(workspaceId:string,id:string,p:EmailPreview){
 return post(path(id)+'/confirm',{workspaceId,operationId:p.operationId,token:p.token},isStatus);
}
export function discardMail(workspaceId:string,id:string,p:EmailPreview){
 void api.request(path(id)+'/cancel',(x):x is {cancelled:true}=>v.record(x)&&x.cancelled===true,
  {workspaceId,operationId:p.operationId,token:p.token}).catch(()=>{});
}
export function MailReview({value,busy,close,submit,opener}:{value:EmailPreview;opener:HTMLElement|null;busy:boolean;close():void;submit():void}){
 const [full,open]=useState(false);
 const due=value.dueDate;
 return <Dialog opener={opener} title={uiText("邮件预览")} className="dispatch-sheet" isolateCancel busy={busy} onClose={close}>
  <div className="dialog-body packet-body">
   <div>{[['发件人',value.from],['收件人',value.to],['主题',value.subject]].map(([name,body])=><div key={name} className="packet-line"><span>{name}</span><span>{body}</span></div>)}</div>
   {due&&<div className="packet-line"><span>{uiText('期望日期')}</span><span>{due}</span></div>}
   <pre className="packet-text">{value.text}</pre>
   <div>{value.files.map(f=><div className="packet-file" key={f.name}><Icon name="file"/><span>{f.name}</span><small>{f.size}{uiText(" 字节")}</small></div>)}
    <button className="text-link" disabled={busy} onClick={()=>open(true)}>{uiText("查看说明书全文")}</button></div>
   {value.warnings.map(w=><p className="callout warning" key={w}>{w}</p>)}
  </div>
  <footer className="dialog-footer"><button className="text-link" disabled={busy} onClick={close}>{uiText("返回修改")}</button>
   <button className="btn primary" disabled={busy} onClick={submit}><Icon name="send"/>{busy?uiText('正在提交…'):uiText('确认发送')}</button></footer>
  {full&&<Dialog title={uiText("任务说明书")} className="dispatch-sheet" isolateCancel onClose={()=>open(false)}><div className="dialog-body"><pre className="packet-text">{value.document}</pre></div></Dialog>}
 </Dialog>;
}
export function useMailStatus(id:string|undefined,revision:number|undefined){
 const [saved,save]=useState<{id:string;items:EmailStatus[]}>(),[error,fail]=useState(false),[epoch,tick]=useState(0);
 useEffect(()=>{
  if(!id)return;
  const abort=new AbortController();
  void api.request(path(id),(x):x is {items:EmailStatus[]}=>v.record(x)&&Array.isArray(x.items)&&x.items.every(isStatus),undefined,abort.signal)
   .then(x=>{if(!abort.signal.aborted){save({id,items:x.items});fail(false);}},()=>{if(!abort.signal.aborted)fail(true);});
  return ()=>abort.abort();
 },[id,revision,epoch]);
 const items=saved&&saved.id===id?saved.items:[];
 const latest=items[0],delivered=items.find(item=>item.registered&&item.state==='accepted');
 const held=!!latest&&latest.state!=='rejected'&&!latest.registered;
 return {latest,delivered,held,error,ready:!!saved&&saved.id===id&&!error,refresh:()=>tick(n=>n+1)};
}
export function MailStatus({state,id,workspaceId,refresh,current,returned}:{state:ReturnType<typeof useMailStatus>;id:string;workspaceId:string;refresh():void;current:boolean;returned:boolean}){
 const [notice,note]=useState(''),[busy,work]=useState(false),[proof,verify]=useState(false),[dialog,open]=useState(false);
 const [negative,deny]=useState(false),[evidence,explain]=useState('');
 const s=state.latest;
 function reset(){open(false);verify(false);deny(false);explain('');note('');}
 useEffect(reset,[s?.operationId]);
 if(state.error)return <p className="callout warning">{uiText("投递记录暂不可读。")}<button className="text-link" onClick={state.refresh}>{uiText("重新读取")}</button></p>;
 if(!s)return null;
 const accepted=s.state==='accepted';
 const label=returned?'已退信 · 本轮已撤回':accepted?s.registered?'已发送'+(current?' · 待承接':''):'服务商已受理 · 待登记':s.state==='rejected'?'未提交成功，请核对邮箱和材料':s.state==='pending'?'正在提交':'发送结果待核';
 return <div className="packet-note" role="status">{current&&accepted&&s.registered?<span>{uiText("对方没看到邮件？可提醒对方检查垃圾邮件。")}</span>:<><strong>{label}</strong> · <bdi>{s.from}</bdi> → <bdi>{s.to}</bdi> · {new Date(s.at).toLocaleString()}</>}
  {s.reference&&<details><summary className="text-link">{uiText("查看回执")}</summary>{s.reference}</details>}
  {s.retrySeconds!==undefined&&<p>{uiText("请在 ")}{new Date(Date.parse(s.at)+s.retrySeconds*1000).toLocaleString()}{uiText(" 后再核对。")}</p>}
  {accepted&&s.registered&&current&&<button className="text-link" onClick={()=>void navigator.clipboard.writeText('请查收协作 '+s.operationId.slice(0,8).toUpperCase()+' 的邮件，未找到时也请检查垃圾邮件。').then(()=>note('已复制提醒'),()=>note('复制失败，请手动提醒对方核对垃圾邮件。'))}>{uiText("复制提醒")}</button>}
  {s.manual&&accepted&&<span>{uiText(" · 人工核实收到")}</span>}
  {s.nonSubmissionEvidence&&<details><summary className="text-link">{uiText("查看未提交依据")}</summary><p>{s.nonSubmissionEvidence}</p></details>}
  {s.state==='unknown'&&<button className="text-link" onClick={()=>open(true)}>{uiText("核对原记录")}</button>}
  {dialog&&s.state==='unknown'&&<Dialog title={uiText("核对原记录")} className="dispatch-sheet" isolateCancel busy={busy} onClose={reset}>
   <div className="dialog-body packet-body">
    <div>{uiText("收件人 · ")}{s.to}</div><div>{uiText("主题 · ")}{s.subject}</div><div>{uiText("邮箱回执 · 未确认受理")}</div>
    <p className="callout warning">{uiText("请核实原邮件或联系对方。已发送文件夹为空也不能证明没有发出。")}</p>
    {negative&&<label className="field">{uiText("未提交依据")}<input maxLength={500} value={evidence} disabled={busy} placeholder={uiText("原操作的服务商拒绝回执或工单结论")} onChange={e=>{explain(e.target.value);verify(false);}}/></label>}
    <label><input type="checkbox" checked={proof} disabled={busy} onChange={e=>verify(e.target.checked)}/> {negative?uiText('我已核实服务商未受理本次提交'):uiText('我已核实对方收到本次邮件')}</label>
    <button className="text-link" disabled={busy} onClick={()=>{verify(false);note('');deny(!negative);explain('');}}>{negative?uiText('核实对方已收到'):uiText('有未提交凭据')}</button>
    {notice&&<p role="alert">{uiLabel(notice)}</p>}
   </div>
   <footer className="dialog-footer"><button className="text-link" disabled={busy} onClick={reset}>{uiText("保留待核")}</button>
    <button className="btn primary" disabled={!proof||busy||negative&&!evidence.trim()} onClick={async()=>{
     work(true);note('');
     try{
      await post(path(id)+(negative?'/not-submitted':'/received'),{workspaceId,operationId:s.operationId,verified:proof,...(negative?{evidence}:{})},isStatus);
      reset();refresh();state.refresh();
     }
     catch{note('未能登记，请核对原结果。');}finally{work(false);}
    }}>{negative?uiText('登记未提交'):uiText('登记已发送')}</button></footer>
  </Dialog>}
  {state.held&&s.state!=='unknown'&&<button className="text-link" disabled={busy} onClick={async()=>{
   work(true);note('');
   try{if(accepted)await post(path(id)+'/recover',{workspaceId,operationId:s.operationId},isStatus);refresh();state.refresh();}
   catch{note('请稍后重新核对原记录。');}finally{work(false);}
  }}>{accepted?uiText('补记原回执'):uiText('核对本地结果')}</button>}
  {notice&&<p>{uiLabel(notice)}</p>}
 </div>;
}
