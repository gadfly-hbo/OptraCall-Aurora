import {PermissionRequest} from './agent-mail-device.tsx';
import {useState} from 'react';
import {sameMailRecipient,type MailThread,type MailEntry} from '../shared/agent-mail.ts';
import type {CollaborationView} from '../shared/collaboration-contracts.ts';
import {Dialog} from './ui.tsx';
import {gapIntro,MailEnvelope,type AgentMail} from './agent-mail.tsx';
import {formatWorkspaceTime as time} from './workspace-time.ts';

import {Hosting} from './agent-mail-queue.tsx';
const label={direct:'邮件直发',invite:'仅邀请',notice:'市场提醒'};
const states={pending:'待发送',unknown:'结果待核',failed:'明确未提交',sent:'已提交',check:'待核对',excluded:'已排除',applied:'已登记',partial:'内容不完整'};
type Detail={thread:MailThread;entry:MailEntry;action:'read'|'inspect'|'reply'|'stop'|'retry'|'cancel'};
function MailDetail({detail,mail,onClose,disabled}:{detail:Detail;mail:AgentMail;onClose():void;disabled:boolean}){
 const {thread,entry,action}=detail;
 const inspect=action==='inspect',reply=action==='reply',stop=action==='stop',retry=action==='retry',cancel=action==='cancel';
 const supplement=!!entry.deliveryId&&reply;
 const key='aurora.agent-mail.'+thread.key+'.'+entry.key+'.'+action;
 const [message,edit]=useState(()=>{try{return sessionStorage.getItem(key)??'';}catch{return '';}}),[trusted,verify]=useState(false);
 const blocked=disabled||mail.busy||(!retry&&!message.trim());
 const confirm=entry.actions.includes('confirm');
 async function apply(cmd:'confirm'|'exclude'|'retry'|'reply'|'stop'|'cancel'){
  if(blocked||cmd==='confirm'&&!trusted)return;
  const result=await mail.run({action:cmd,thread:thread.key,entry:entry.key,...(retry?{}:{message})});
  if(result){
   try{sessionStorage.removeItem(key);}catch{/* Nothing saved. */}
   onClose();
  }
 }
 const title={read:'查看邮件与附件',inspect:'核对回信',reply:supplement?'发送已记录的补充要求':'回复原邮件',stop:'请求停止',retry:'核对原邮件',cancel:'取消本次发送'}[action];
 const description=cancel?'原邮件明确未提交。取消后不再补发，保留原记录和取消原因。':inspect?'发件地址或主题相同，不能单独证明身份。':reply||stop?'仅发送下方正文给原收件人，不带历史附件。':'邮件提交与对方收件、承接分别核对。';
 return <Dialog title={title} description={description} wide className="agent-mail-dialog" busy={mail.busy} onClose={onClose}>
  <div className="dialog-body">
   <MailEnvelope message={entry} {...(cancel||retry||entry.from===mail.view?.from?{to:thread.contact.email}:{})}/>
   {entry.reason&&<p className="callout warning">{entry.reason}</p>}
   {inspect&&thread.entries[0]&&entry!==thread.entries[0]&&<details><summary>对照本轮原信</summary><MailEnvelope message={thread.entries[0]} to={thread.contact.email}/></details>}
   {(inspect||reply||stop||cancel)&&<>
    {inspect&&confirm&&<label className="checkbox-row"><input type="checkbox" checked={trusted} disabled={mail.busy} onChange={e=>verify(e.target.checked)}/>我已在其他可信渠道确认对方身份与本次回复</label>}
    {(reply||stop)&&<p className="small muted">本次收件人　{thread.contact.name} · {thread.contact.email} · {thread.code}<br/>邮件主题　Re: {thread.entries[0]?.subject}</p>}
    {stop&&<p>请停止本次委托并回复确认，说明原件处置情况。</p>}
    {supplement&&<p>{gapIntro}</p>}
    <label className="field"><span>{cancel?'取消原因':inspect?'核对依据或排除原因':stop?'停止原因':supplement?'请填入本份验收中已记录的补充要求原文':'回复正文'}</span>
     <textarea rows={4} maxLength={inspect||cancel?1000:4000} disabled={mail.busy} value={message} onChange={e=>{edit(e.target.value);try{sessionStorage.setItem(key,e.target.value);}catch{/* Keep the in-memory draft. */}}}/>
    </label>
    {stop&&<p className="callout warning">请求停止不会追回已发邮件。收到停止确认前，不能改派。</p>}
   </>}
   {mail.error&&<p role="alert" className="callout warning">{mail.error}</p>}
  </div>
  <footer className="dialog-footer"><button className="btn secondary" disabled={mail.busy} onClick={onClose}>{inspect?'稍后':'返回'}</button>
   {inspect&&entry.actions.includes('exclude')&&<button className="btn secondary" disabled={blocked} onClick={()=>void apply('exclude')}>排除此信</button>}
   {inspect&&confirm&&<button className="btn primary" disabled={blocked||!trusted} onClick={()=>void apply('confirm')}>按人工核对登记</button>}
   {cancel&&<button className="btn primary" disabled={blocked} onClick={()=>void apply('cancel')}>确认取消发送</button>}
   {(reply||stop||retry)&&<button className="btn primary" disabled={blocked} onClick={()=>void apply(action)}>{retry?'确认补发':stop?'发送停止请求':'发送回复'}</button>}
  </footer>
 </Dialog>;
}
function Progress({thread,collaboration:v}:{thread:MailThread;collaboration:CollaborationView}){
 const h=v.handoffs.find(x=>x.id===thread.handoffId);
 const ended=h&&['declined','stopped','withdrawn','expired','superseded'].includes(h.state.external);
 if(ended)return null;
 const current=h&&v.currentHandoffId===h.id;
 const index=current&&['review','changes','done'].includes(v.item.status)?4:h?.state.external==='running'?3:h?.state.accepted?2:h?.state.send==='sent'?1:0;
 return <ol aria-label="邮件交接进度">{['外发','承接','执行','交付','验收'].map((s,i)=><li key={s} aria-current={i===index?'step':undefined}><span>{i<index?'✓':i+1}</span>{s}</li>)}</ol>;
}
export function MailHistory({mail,collaboration:v,disabled}:{mail:AgentMail;collaboration:CollaborationView;disabled:boolean}){
 const [detail,show]=useState<Detail>(),{view,error,run,busy}=mail;
 const blocked=disabled||busy;
 if(!view?.threads.length&&!error)return null;
 return <div className="am-threads">
  <div className="am-row"><h3>邮件往来</h3><button className="text-link small" disabled={busy} onClick={()=>void run()}>刷新本地往来</button></div>
  {!detail&&error&&<p role="alert" className="callout warning">{error}</p>}
  {view?.notice&&<p role="status" className="small muted">{view.notice}</p>}
  {view?.threads.map(thread=>{
   const first=thread.entries[0],pending=thread.entries.filter(e=>['check','unknown','partial'].includes(e.status)).length;
   const h=v.handoffs.find(x=>x.id===thread.handoffId),direct=thread.mode==='direct';
   const reachable=view.contacts.some(x=>x.enabled&&sameMailRecipient(x,thread.contact));
   const current=direct&&reachable&&h&&h.id===v.currentHandoffId&&!['done','terminated'].includes(v.item.status);
   function open(entry:MailEntry,action:Detail['action']){mail.clearError();show({thread,entry,action});}
   return <section className="am-history" key={thread.key}>
    <div className="am-row">
     <div><span className="badge subtle">{label[thread.mode]}</span> <strong>{thread.contact.name} · {thread.contact.email}</strong></div>
     {first&&<button className="text-link" onClick={()=>open(first,'read')}>查看邮件与附件</button>}
    </div>
    {direct&&<Progress thread={thread} collaboration={v}/>}
    <div className="am-row"><strong>{thread.status}</strong><span>{thread.code}{h&&' · 说明书 v'+h.briefVersion} · 待核 {pending}</span></div>
    {thread.hosting&&<Hosting value={thread.hosting}/>}
    {thread.hosting?.authorization&&<PermissionRequest project={!!thread.hosting.access?.development} share={!!thread.hosting.access?.share} release={!!thread.hosting.access?.compute&&!thread.hosting.access.share} workspaceId={v.item.workspaceId} job={v.item.id} notice={thread.hosting.authorization} disabled={disabled}/>}
    {direct&&first&&!['failed','unknown','excluded','pending'].includes(first.status)&&<>
    {reachable?<div className="am-row">
     <span>{thread.lastSync?'最近成功同步 '+time(thread.lastSync):'暂无成功同步记录'}</span>
     <div className="collaboration-actions">
      <button className="text-link" disabled={blocked} onClick={()=>void run({action:'toggle',thread:thread.key,enabled:!thread.sync})}>{thread.sync?'关闭回信同步':'开启回信同步'}</button>
      <button className="btn secondary small" disabled={blocked} onClick={()=>void run({action:'sync',thread:thread.key})}>收取回信</button>
     </div>
    </div>:<p className="callout warning">原对象已停用或邮箱已变更。历史记录保留，请在外部协作中核对。</p>}
    <div className="am-row">
     <a className="text-link" href={'/tasks/'+v.item.id+'?tab=delivery'}>前往交付与验收</a>
     {current&&h.state.send==='sent'&&!thread.entries.some(e=>e.kind==='请求停止')&&<button className="text-link" disabled={blocked} onClick={()=>open(first,'stop')}>请求停止</button>}
    </div></>}
    <details open><summary>往来记录 · {thread.entries.length}　最新在前</summary>
     {thread.entries.slice().reverse().map(entry=>{
      const can=entry.actions,inspect=can.includes('confirm')||can.includes('exclude');
      const reply=current&&entry.status==='applied'&&(entry.deliveryId?
       !!entry.version&&v.adoptedHandoffId===h.id&&can.includes('gap'):can.includes('reply'));
      const cancel=first===entry&&(direct||thread.mode==='invite')&&entry.status==='failed'&&can.includes('cancel');
      return <article key={entry.key}>
       <div className="am-row"><strong>{entry.kind} · {first===entry&&entry.status==='excluded'?'已取消':states[entry.status]}</strong><span className="muted">{time(entry.at)}</span></div>
       <p>{entry.from} · {entry.subject}{!!entry.files.length&&' · 附件 '+entry.files.length+' 件'}</p>
       {entry.reason&&<p className="muted">{entry.reason}</p>}
       {entry.status==='sent'&&<p className="muted">已提交到发件服务，尚未证明送达。</p>}
       <div className="collaboration-actions">
        <button className="text-link" onClick={()=>open(entry,inspect?'inspect':'read')}>{inspect?'核对回信':'查看原邮件与附件'}</button>
        {entry.deliveryId&&entry.version&&<a className="text-link" href={'/tasks/'+v.item.id+'?tab=delivery&delivery='+entry.deliveryId+'&version='+entry.version}>阅读交付 v{entry.version} 与验收</a>}
        {can.includes('resolve')&&<button className="btn secondary small" disabled={blocked} onClick={()=>void run({action:'resolve',thread:thread.key,entry:entry.key})}>核对已发送记录</button>}
        {entry.status==='failed'&&can.includes('retry')&&<button className="btn secondary small" disabled={blocked} onClick={()=>open(entry,'retry')}>补发原邮件</button>}
        {cancel&&<button className="btn secondary small" disabled={blocked} onClick={()=>open(entry,'cancel')}>取消本次发送</button>}
        {reply&&<button className="btn secondary small" disabled={blocked} onClick={()=>open(entry,'reply')}>{entry.deliveryId?'发送已记录的补充要求':'回复原邮件'}</button>}
        {can.includes('recover')&&<button className="btn secondary small" disabled={blocked} onClick={()=>void run({action:'recover',thread:thread.key,entry:entry.key})}>补收原件</button>}
       </div>
      </article>;
     })}
    </details>
   </section>;
  })}
  {detail&&<MailDetail detail={detail} mail={mail} disabled={disabled} onClose={()=>{mail.clearError();show(undefined);}}/>}
 </div>;
}
