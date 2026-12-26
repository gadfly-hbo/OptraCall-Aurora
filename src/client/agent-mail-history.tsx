import {uiText,uiLabel} from './language.ts';
import {useState} from 'react';
import {type MailThread,type MailEntry} from '../shared/agent-mail.ts';
import type {CollaborationView} from '../shared/collaboration-contracts.ts';
import {Dialog} from './ui.tsx';
import {MailEnvelope,type AgentMail} from './agent-mail.tsx';
import {formatWorkspaceTime as time} from './workspace-time.ts';

const label={direct:'邮件直发',invite:'仅邀请',notice:'市场提醒'};
const states={pending:'提交结果待核',unknown:'结果待核',failed:'明确未提交',sent:'已提交',check:'待核对',excluded:'已排除',applied:'已登记',partial:'内容不完整'};
type Detail={thread:MailThread;entry:MailEntry};
function MailDetail({detail:{thread,entry},onClose,collaboration:v}:{collaboration:CollaborationView;detail:Detail;onClose():void}){
 const h=v.handoffs.find(x=>x.id===thread.handoffId);
 return <Dialog title={uiText("查看邮件与附件")} description={uiText("历史邮件 · 仅查看本地记录")} wide className="agent-mail-dialog" onClose={onClose}>
  <div className="dialog-body">
   {entry.reply?<div className="mf-reply">
    <strong>{entry.from} · {time(entry.at)}</strong>
    <div className="callout body-copy">{entry.reply.text||uiText('请核对原文与附件。')}</div>
    <div>{thread.code}{uiText(" · 说明书 v")}{h?.briefVersion}{uiText(" · 收件人 ")}{thread.entries[0]?.from}</div>
    {entry.reply.attachments.map((a,i)=><p key={i}>{a.name} · {a.size}{uiText(" 字节 · ")}{entry.files[i]?uiText('已保存原件'):uiText('待核对收取')}</p>)}
    <details><summary>{uiText("查看原文、引用与来源")}</summary>
     <MailEnvelope message={entry}/>
     <p>{uiText("原信编号　")}{entry.rfc||entry.sourceId}</p>
     <p>{uiText("引用链　")}{entry.reply.references.join(' → ')||uiText('邮箱未提供完整引用，请独立核实。')}</p>
     {entry.disposition&&<p>{uiText("登记于 ")}{time(entry.disposition)}</p>}
    </details>
   </div>:<MailEnvelope message={entry} {...(entry.from===thread.entries[0]?.from?{to:thread.contact.email}:{})}/>}
   {entry.reason&&<p className="callout warning">{entry.reason}</p>}
   {thread.entries[0]&&entry!==thread.entries[0]&&<details><summary>{uiText("对照本轮原信")}</summary><MailEnvelope message={thread.entries[0]} to={thread.contact.email}/></details>}
  </div>
  <footer className="dialog-footer"><button className="btn secondary" onClick={onClose}>{uiText("返回")}</button></footer>
 </Dialog>;
}
function Progress({thread,collaboration:v}:{thread:MailThread;collaboration:CollaborationView}){
 const h=v.handoffs.find(x=>x.id===thread.handoffId);
 const ended=h&&['declined','stopped','withdrawn','expired','superseded'].includes(h.state.external);
 if(ended)return null;
 const current=h&&v.currentHandoffId===h.id;
 const index=current&&['review','changes','done'].includes(v.item.status)?4:h?.state.external==='running'?3:h?.state.accepted?2:h?.state.send==='sent'?1:0;
 return <ol aria-label={uiText("邮件交接进度")}>{['外发','承接','执行','交付','验收'].map((s,i)=><li key={s} aria-current={i===index?'step':undefined}><span>{i<index?'✓':i+1}</span>{s}</li>)}</ol>;
}
export function MailHistory({mail,collaboration:v}:{mail:AgentMail;collaboration:CollaborationView}){
 const [detail,show]=useState<Detail>(),{view,error,run,busy}=mail;

 if(!view?.threads.length&&!error)return null;
 return <div className="am-threads">
  <div className="am-row"><h3>{uiText("历史邮件")}</h3><button className="text-link small" disabled={busy} onClick={()=>void run()}>{uiText("刷新本地往来")}</button></div>
  {!detail&&error&&<p role="alert" className="callout warning">{uiLabel(error)}</p>}
  {view?.notice&&<p role="status" className="small muted">{uiLabel(view.notice)}</p>}
  {view?.threads.map(thread=>{
   const first=thread.entries[0],pending=thread.entries.filter(e=>['check','unknown','partial'].includes(e.status)).length;
   const h=v.handoffs.find(x=>x.id===thread.handoffId),direct=thread.mode==='direct';
   function open(entry:MailEntry){show({thread,entry});}
   return <section className="am-history" key={thread.key}>
    <div className="am-row">
     <div><span className="badge subtle">{uiLabel(label[thread.mode])}</span> <strong>{thread.contact.name} · {thread.contact.email}</strong></div>
     {first&&<button className="text-link" onClick={()=>open(first)}>{uiText("查看邮件与附件")}</button>}
    </div>
    {direct&&<Progress thread={thread} collaboration={v}/>}
    <div className="am-row"><strong>{thread.status}</strong><span>{thread.code}{h&&uiText(' · 说明书 v')+h.briefVersion}{uiText(" · 待核 ")}{pending}</span></div>
    {thread.lastSync&&<small>{uiText("最后一次核对 ")}{time(thread.lastSync)}</small>}
    <details open><summary>{uiText("往来记录 · ")}{thread.entries.length}{uiText("　最新在前")}</summary>
     {thread.entries.slice().reverse().map(entry=>{
      return <article key={entry.key}>
       <div className="am-row"><strong>{entry.kind} · {first===entry&&entry.status==='excluded'?uiText('已取消'):uiLabel(states[entry.status])}</strong><span className="muted">{time(entry.at)}</span></div>
       <p>{entry.from} · {entry.subject}{!!entry.files.length&&uiText(' · 附件 ')+entry.files.length+uiText(' 件')}</p>
       {entry.reason&&<p className="muted">{entry.reason}</p>}
       {entry.status==='sent'&&<p className="muted">{uiText("已提交到发件服务，尚未证明送达。")}</p>}
       <div className="collaboration-actions">
        <button className="text-link" onClick={()=>open(entry)}>{uiText("查看原邮件与附件")}</button>
        {entry.deliveryId&&entry.version&&<a className="text-link" href={'/tasks/'+v.item.id+'?tab=delivery&delivery='+entry.deliveryId+'&version='+entry.version}>{uiText("阅读交付 v")}{entry.version}{uiText(" 与验收")}</a>}
       </div>
      </article>;
     })}
    </details>
   </section>;
  })}
  {detail&&<MailDetail detail={detail} collaboration={v} onClose={()=>{mail.clearError();show(undefined);}}/>}
 </div>;
}
