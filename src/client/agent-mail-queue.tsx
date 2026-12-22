import {Dialog} from './ui.tsx';
import {useEffect,useState} from 'react';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import type {MailThread} from '../shared/agent-mail.ts';

const when=(ms:number)=>time(new Date(ms).toISOString());
const duration=(minutes:number)=>minutes<60?minutes+' 分钟':minutes/60+' 小时';
const priority=(p:string)=>p==='high'?'高':p==='low'?'低':'普通';

function localDeadline(value:string){
 const local=new Date(value),ms=local.getTime(),offset=local.getTimezoneOffset();
 if(!Number.isFinite(ms)||new Date(ms-offset*60000).toISOString().slice(0,16)!==value)return NaN;
 // A repeated wall-clock minute has two possible offsets. Require an unambiguous choice.
 for(const day of [-1,1]){
  const other=new Date(ms+day*86400000).getTimezoneOffset();
  if(other!==offset&&new Date(ms+(other-offset)*60000).getTimezoneOffset()===other)return NaN;
 }
 return ms;
}

export type TimingDraft={ttl:string;minutes:number;value:string};
export function useSchedule(revoke:()=>void,initial?:TimingDraft){
 const [ttl,setTtl]=useState(initial?.ttl??'24'),[minutes,setMinutes]=useState(initial?.minutes??120),[value,setTime]=useState(initial?.value??'');
 const [changed,mark]=useState(false),[now,tick]=useState(Date.now);
 const custom=ttl==='custom',until=custom?localDeadline(value):now+Number(ttl)*3600000;
 const invalid=!(until>now&&until<=now+86400000);
 useEffect(()=>{
  const timer=setInterval(()=>tick(Date.now()),60000);
  return ()=>clearInterval(timer);
 },[]);
 function reset(){setTtl('24');setMinutes(120);setTime('');mark(false);tick(Date.now());}
 function change(){tick(Date.now());mark(true);revoke();}
 const summary=<>执行设置　{custom?'指定时间前':ttl+' 小时内'}启动 · 最长 {duration(minutes)}</>;
 const panel=<>
  <div className="am-limits">
   <label className="field"><span>领取有效期</span><select aria-label="领取有效期" value={ttl} onChange={e=>{setTtl(e.target.value);change();}}>
    {['2','12','24'].map(h=><option key={h} value={h}>{h} 小时</option>)}<option value="custom">指定时间</option>
   </select></label>
   <label className="field"><span>执行时长上限</span><select aria-label="执行时长上限" value={minutes} onChange={e=>{setMinutes(Number(e.target.value));change();}}>
    {[30,60,120,240,480].map(m=><option key={m} value={m}>{duration(m)}</option>)}
   </select></label>
  </div>
  {custom&&<label className="field"><span>最晚启动时间 · 本机时区</span><input type="datetime-local" value={value} onChange={e=>{setTime(e.target.value);change();}}/></label>}
  {!invalid&&<p>预计最晚启动时间　{when(until)}{!custom&&'，以确认外发时为准'}。</p>}
  <p>排队和离线计入领取有效期。启动后单独计时，含等待。超时后停止，保留合格的阶段稿，由你决定是否续办。</p>
 </>;
 return {reset,invalid,draft:{ttl,minutes,value},summary,panel,changed,request:{...custom?{until}:{hours:Number(ttl)},runMinutes:minutes}};
}

type Entry={id:string;title:string;tool:'codex'|'qoder';priority:string;confirmedAt:number;expiresAt:number;minutes:number;pending?:boolean;draft?:boolean};
export type QueueView={current?:Entry|null;queue?:Entry[];timeouts?:Entry[];checkedAt?:string};
function Job({entry:e,label}:{entry:Entry;label:string}){
 return <div><strong>{label} · {e.title}</strong>
  <p>{e.tool==='codex'?'Codex':'Qoder'} · 优先级{priority(e.priority)} · 最长 {duration(e.minutes)}</p>
  <p>外发 {when(e.confirmedAt)} · 截止 {when(e.expiresAt)}</p>
 </div>;
}

type Draft={title:string;summary:string;body:string;files:{base64:string;name:string;sizeBytes:number}[]};
function saveFile(file:Draft['files'][number]){
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0))],{type:'application/octet-stream'}));
 const a=document.createElement('a');a.href=url;a.download=file.name+'.bin';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function Resume({title}:{title?:string}){
 const [open,show]=useState(false);
 return <>
  <button type="button" className="btn secondary small" onClick={()=>show(true)}>人工续办</button>
  {open&&<Dialog title="人工续办" description="本轮不会自行重跑。" onClose={()=>show(false)} isolateCancel focusClose>
   <div className="dialog-body">
    {title&&<h3>{title}</h3>}
    <p>在接单端按外发时间核对原要求、进展、阶段草稿与停妥记录。若原领取仍有效，可使用原工具按市场操作指南用 --mini 人工补交。</p>
    <p>若要重新自动执行，发单人先在原任务的市场记录中请求停止。接单端核实退出并登记 stopped 后，发单人取得回执，重新确认材料、工具和时限，再授权外发。</p>
    <p>已释放的领取不能继续写入。新授权不会恢复旧的模型会话。</p>
   </div>
   <footer className="dialog-footer"><button className="btn primary" onClick={()=>show(false)}>知道了</button></footer>
  </Dialog>}
 </>;
}
function Timeout({workspaceId,entry}:{workspaceId:string;entry:Entry}){
 const [draft,set]=useState<Draft>(),[busy,wait]=useState(false),[failed,fail]=useState(false);
 async function read(){
  wait(true);fail(false);
  try{
   const res=await fetch('/api/agent-mail/device',{method:'POST',headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},
    body:JSON.stringify({action:'draft',selection:entry.id,workspaceId,operationId:crypto.randomUUID()}),signal:AbortSignal.timeout(30000)});
   if(!res.ok)throw Error();
   set(await res.json());
  }catch{fail(true);}finally{wait(false);}
 }
 return <div className="am-queued">
  <div className="callout warning"><Job entry={entry} label="执行超时"/></div>
  {entry.draft?<button className="text-link" disabled={busy} onClick={()=>draft?set(undefined):void read()}>{draft?'收起':'查看阶段草稿'}</button>:<p>没有可保留的完整阶段稿。</p>}
  {failed&&<p role="alert">草稿未能核验，请核对本机原件。</p>}
  {draft&&<div><strong>{draft.title} · 仅本机，尚未交付</strong><p>{draft.summary}</p><pre>{draft.body}</pre>
   {draft.files.map(f=><button className="text-link" key={f.name} onClick={()=>saveFile(f)}>另存为二进制文件 · {f.name}（{f.sizeBytes} 字节）</button>)}</div>}
  <Resume title={entry.title}/>
 </div>;
}

export function MiniQueue({workspaceId,device:d,busy,refresh,connected}:{workspaceId:string;device:QueueView&{paused:boolean};busy:boolean;refresh:()=>void;connected:boolean}){
 const waiting=d.queue??[],ready=waiting.filter(x=>!x.pending);
 return <div className="am-queue">
  <div className="am-row"><strong>托管队列 · {d.paused?'已暂停接新':!connected?'连接待核':'本机每 60 秒检查'}</strong>
   <span className="badge subtle">{ready.length} 项待领取</span>
   <button className="text-link" disabled={busy} onClick={refresh}>刷新队列</button></div>
  <p>邮箱优先接收推送，空闲时每 15 分钟补查。{d.checkedAt?'最近核验 '+time(d.checkedAt):'暂无队列核验记录'} · 优先级相同按外发时间排队，不打断在途任务。</p>
  {d.current?<div className={d.current.pending?'callout warning':'am-running'}><Job entry={d.current} label={d.current.pending?'原单待核，暂缓接新':'正在领取或执行'}/></div>:<p>当前没有执行中的任务</p>}
  <div className="am-addressbook">{ready.concat(waiting.filter(x=>x.pending)).map((entry,i)=><div className="am-queued" key={entry.id}><Job entry={entry} label={entry.pending?'待核':'排队 '+(i+1)}/></div>)}</div>
  {!waiting.length&&<p>{connected&&!d.paused?'暂无待领任务':'恢复检查后核对待领顺序'}</p>}
  {d.timeouts?.map(entry=><Timeout workspaceId={workspaceId} entry={entry} key={entry.id}/>)}
 </div>;
}

export function Hosting({value:v}:{value:NonNullable<MailThread['hosting']>}){
 return <div className="am-queued">
  <div className={v.timed?'callout warning':undefined}><strong>{v.stage}</strong></div>
  <p>优先级{priority(v.priority)} · {when(v.expiresAt)} 前启动 · 最长 {duration(v.minutes)}</p>
  {v.access&&<p>{v.access.development?'软件开发 · '+v.access.development.base:v.access.compute?'隔离计算 · '+v.access.compute.engine+' · '+({model:'原文可读',aggregate:'核准汇总',local:'仅本机'})[v.access.compute.visibility]:v.access.mode==='research'?'联网调研':'自定义'} · 目录 r{v.access.serial} · {v.access.resources.length} 项资源 · {v.access.share?'允许市场回传':'仅 Mini 留存'}</p>}
  {v.access?.development&&<p>本轮工程权限　{v.access.development.pr?'修改、提交、推送、核 CI 后开草稿 PR':v.access.development.push?'修改、提交、推送':v.access.development.commit?'修改及本地提交':v.access.development.edit?'仅修改独立副本':'只读检查'} · {v.access.development.native?'须独立核对 macOS 回执':'未要求 macOS 验证'}。工程复核在 Mini 的「设置 → 外部协作」办理。</p>}
  {v.aliases?.length?<p>原授权资源　{v.aliases.join('、')}</p>:null}
  {v.access?.query&&<p>本轮公开查询词　{v.access.query}</p>}
  {v.timed&&<Resume/>}
 </div>;
}
