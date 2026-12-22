import {useDispatchReceipt} from './dispatch-receipt.ts';
import {useEffect,useRef,useState} from 'react';
import {agentNames,type Agent,type DeviceFile} from '../shared/devices.ts';
import {outputs,type NativeView} from '../shared/mail-native.ts';
import {requiredMailItems} from '../shared/agent-mail.ts';

import './my-devices.css';

export function useNative(w?:string,task?:string,choosing=false){
 const [data,set]=useState<NativeView>(),[error,fail]=useState(''),[busy,lock]=useState(false);
 const receipt=useDispatchReceipt(w,task,'native');
 const seq=useRef(0),writing=useRef(false);
 async function run(action='view',params:object={}){
  if(!w||busy||writing.current||action==='send'&&receipt.pending)return false;
  const n=++seq.current;
  if(action!=='view'){writing.current=true;lock(true);fail('');}
  try{
   const r=await fetch('/api/agent-mail/native',{method:'POST',headers:{'content-type':'application/json','x-aurora-request':'1'},
    body:JSON.stringify({workspaceId:w,operationId:crypto.randomUUID(),binding:data?.binding,task,action,...params})});
   const x=await r.json();
   if(n!==seq.current)return false;
   if(!r.ok){
    if(r.status>=500)throw Error();
    fail(x.error.message);return false;
   }
   if(!Array.isArray(x?.jobs)||!Array.isArray(x.peers))throw Error();
   set(x);return true;
  }catch{
   if(action==='send')receipt.hold();
   if(n===seq.current)fail('未取得回执，请先核对原记录。');
   return false;
  }
  finally{if(action!=='view'){writing.current=false;lock(false);}}
 }
 useEffect(()=>{set(undefined);fail('');return()=>{seq.current++;};},[w,task]);
 useEffect(()=>{
  if(!w||busy)return;
  void run();
  const refresh=()=>{if(!document.hidden)void run();};
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  const timer=choosing||data?.peers.length||data?.jobs.some(j=>j.canStop)?setInterval(refresh,5000):undefined;
  return ()=>{
   clearInterval(timer);
   window.removeEventListener('focus',refresh);
   document.removeEventListener('visibilitychange',refresh);
  };
 },[w,task,busy,choosing,data?.peers.length,data?.jobs.some(j=>j.canStop)]);
 return {data,error,busy,run,receipt,clearError:()=>fail('')};
}
type Controller=ReturnType<typeof useNative>;
const tools:Agent[]=['codex','qoder'];
import type {MailContact} from '../shared/agent-mail.ts';
import type {NativePeer} from '../shared/mail-native.ts';
import type {ReactNode} from 'react';

function matches(query:string,...fields:string[]){
 return fields.some(s=>s.toLowerCase().includes(query.trim().toLowerCase()));
}
type Target=Agent|'delegate';
const names={...agentNames,delegate:'交给对方'};
function choices(p:NativePeer):Target[]{
 return p.delegated?['delegate',...(p.paused.length===2?[]:tools)]:tools;
}
function reason(p:NativePeer,t:Target){
 return p.held?'已暂停派单':!p.ready?'待确认名片和工具':t==='delegate'?p.delegated?'':'待对方启用':p.paused.includes(t)?'未启用或已暂停':'';
}
function Relationship({p,d}:{p:NativePeer;d:Controller}){
 const binding=p.binding;
 const [edit,set]=useState<string>();
 return <div className="mm-trust">
  <div className="am-row">
   <div className="am-name"><strong>{p.name}</strong><p>{p.peer}</p>
    <small>{p.role==='sender'?'发单并验收':'接收此人的委托'} · {!p.ready?'待确认名片和工具，请核对版本并请接单端重发状态':p.held?'已暂停派单':p.role==='sender'?choices(p).filter(t=>!reason(p,t)).map(t=>names[t]).join('、')||'待对方启用':'已核对名片'}</small>
   </div>
   <div className="collaboration-actions">
    {p.role==='sender'&&<button className="btn secondary small" disabled={d.busy} onClick={()=>void d.run('hold',{binding,held:!p.held})}>{p.held?'恢复派单':'暂停派单'}</button>}
    <button className="text-link small" onClick={()=>set(p.name)}>改显示名</button>
   </div>
  </div>
  {edit!==undefined&&<div className="dv-actions"><label>自主接单显示名<input value={edit} maxLength={40} onChange={e=>set(e.target.value)}/></label>
   <button className="btn secondary small" disabled={d.busy||!edit.trim()} onClick={()=>void d.run('rename',{binding,name:edit}).then(ok=>{if(ok)set(undefined);})}>保存显示名</button>
   <button className="text-link" onClick={()=>set(undefined)}>取消</button></div>}
  {p.role==='receiver'&&<div className="dv-actions">{tools.map(tool=>{
   const on=p.enabled.includes(tool);
   return <button key={tool} disabled={d.busy} className="btn secondary small" onClick={()=>{
    if(confirm(p.name+' · '+p.peer+' · '+agentNames[tool]+'\n'+(on?'暂停接新并取消尚未启动的任务？正在执行的任务需另行停止。':'确认本机账号和可用额度、已关闭超额付费？将自动处理新单，模型可见说明书与选材，仅向该邮箱回传进展、正文和指定文件。')))
     void d.run('enable',{binding,tool,enabled:!on,confirmed:true});
   }}>{on?'暂停':'启用'} {agentNames[tool]}</button>;
  })}<small>启用或暂停会向对方发送状态。</small></div>}
  {p.role==='receiver'&&p.ready&&p.supportsOpen&&<div className="dv-actions"><strong>交给对方</strong>
   <small>由我指定执行工具，独立于上方点名授权。</small>
   {tools.map(tool=><button key={tool} disabled={d.busy} className="btn secondary small" onClick={()=>{
    const enabled=p.choice!==tool;
    if(confirm(p.name+' · '+p.peer+'\n'+(enabled?'由 '+names[tool]+' 接收新委托，启用期间会定期向对方更新状态。确认本机账号、额度及超额付费已关闭。模型可见说明书与选材，成果只回原发单人。':'暂停自选接单？')+' 未启动旧单会取消。'))
     void d.run('delegate',{binding,tool,enabled,confirmed:true});
   }}>{p.choice===tool?'暂停自选 · ':'指定 '}{names[tool]}</button>)}
  </div>}
  <details><summary>核对与解除{p.pending.length?' · '+p.pending.length+' 项未结清':''}</summary>
   {p.pending.length>0&&<p>请先在原任务处理在途委托、待续办或未核回执 · {p.pending.join('、')}</p>}
   <div className="dv-actions">{(p.role==='receiver'||!p.ready||!p.supportsOpen)&&<button className="text-link" disabled={d.busy} onClick={()=>void d.run('refresh',{binding})}>重新发送接单状态</button>}
    <button className="text-link dv-danger" disabled={d.busy||!!p.pending.length} onClick={()=>{
     if(confirm('解除与 '+p.name+' · '+p.peer+' 的绑定？保留普通联系人和历史。重新绑定须双方重新核对名片及授权。'))void d.run('revoke',{binding,confirmed:true});
    }}>解除自主接单</button></div>
  </details>
 </div>;
}
export function NativeSettings({w,contacts,ordinary,add}:{w:string;contacts:MailContact[];ordinary:(c:MailContact)=>ReactNode;add:ReactNode}){
 const d=useNative(w),a=d.data;
 const [query,search]=useState(''),[filter,show]=useState('all');
 const [target,start]=useState<MailContact|null>(),[name,rename]=useState(''),[code,paste]=useState(''),[role,choose]=useState('sender');
 const [copied,note]=useState(false),[card,expand]=useState(false);
 const peers=a?.peers??[];
 const contact=(p:NativePeer)=>contacts.find(c=>c.email.toLowerCase()===p.peer.toLowerCase());
 const links=peers.filter(p=>filter!=='direct'&&matches(query,p.name,p.peer,contact(p)?.name??''));
 const direct=contacts.filter(c=>filter!=='auto'&&!peers.some(p=>contact(p)===c)&&matches(query,c.name,c.email));
 function bind(c:MailContact|null){
  start(c);rename(c?.name??'');paste('');choose('sender');
 }
 let address='';
 try{const parsed=JSON.parse(code);if(typeof parsed.email==='string')address=parsed.email;}catch{}
 const duplicate=peers.find(p=>address&&p.peer.toLowerCase()===address.toLowerCase());
 const mismatch=!!target&&address.toLowerCase()!==target.email.toLowerCase();
 return <div className="dv mm-settings">
  {a?.local&&<section className="dv-card">
   <h3>本机 Agent</h3><p>仅处理你在此工作空间主动派发的任务。在线模型可见选材，成果只回原任务。</p>
   <div className="dv-actions">{tools.map(tool=>{
    const on=a.local!.enabled.includes(tool),state=a.local!.states[tool];
    return <button key={tool} className="btn secondary small" disabled={d.busy||['需登录','未发现','待核验'].includes(state)} onClick={()=>{
     if(confirm(names[tool]+' · '+(on?'暂停本机接单并取消尚未启动的任务？':'已确认本机账号、可用额度与超额付费已关闭？仅处理本机主动派发的说明书及所选材料。')))
      void d.run('local',{binding:'local',tool,enabled:!on,confirmed:true});
    }}>{names[tool]} · {on?'已启用，暂停':state}</button>;
   })}<button className="text-link" disabled={d.busy} onClick={()=>void d.run()}>重新核验</button></div>
  </section>}
  <div className="am-row"><h3>邮箱协作对象</h3><div className="collaboration-actions">
   <button className="text-link small" disabled={!a?.self||d.busy} onClick={()=>{expand(!card);if(!a?.code)void d.run('card');}}>我的公开名片</button>
   {add}<button className="btn secondary small" disabled={!a?.self} onClick={()=>bind(null)}>绑定接单</button>
  </div></div>
  <small>普通联系人仅供邮件直发或邀请。自主接单需双方通过可信途径核对名片。默认对象只预填普通邮件。</small>
  {!a?.self&&<p>请先在上方检查腾讯专用邮箱。</p>}
  {card&&a?.code&&<><label>本机公开名片<textarea readOnly value={a.code}/></label><button className="btn secondary" onClick={()=>void navigator.clipboard.writeText(a.code).then(()=>note(true),()=>note(false))}>{copied?'已复制':'复制名片'}</button></>}
  <div className="mm-filter"><input aria-label="搜索协作对象" placeholder="搜索名称或邮箱" value={query} onChange={e=>search(e.target.value)}/>
   <select aria-label="协作对象类型" value={filter} onChange={e=>show(e.target.value)}><option value="all">全部</option><option value="auto">自动接单</option><option value="direct">仅直发</option></select></div>
  <div className="am-addressbook">
   {links.map(p=>{const c=contact(p);return <div key={p.binding}><Relationship p={p} d={d}/>{c&&ordinary(c)}</div>;})}
   {direct.map(c=><div key={c.key}>{ordinary(c)}<button className="text-link small" disabled={!a?.self} onClick={()=>bind(c)}>绑定接单</button></div>)}
   {!links.length&&!direct.length&&<p>{query||filter!=='all'?'没有符合条件的对象':'尚未添加协作对象，也可在外发时添加。'}</p>}
  </div>
  {target!==undefined&&<Dialog title="绑定接单" description={'本机邮箱 · '+a?.self} onClose={()=>start(undefined)} busy={d.busy} className="agent-mail-dialog">
   <div className="dialog-body dv">
    <label>本机角色<select value={role} onChange={e=>choose(e.target.value)}><option value="sender">发单并验收</option><option value="receiver">自动接单</option></select></label>
    <label>对方名称<input placeholder="例如 Mac mini" value={name} onChange={e=>rename(e.target.value)} maxLength={40}/></label>
    <label>对方公开名片<textarea value={code} onChange={e=>paste(e.target.value)}/></label>
    <p>{address||'请粘贴完整公开名片'}{code&&mismatch?' · 与联系人邮箱不符，不能绑定':''}</p>
    {duplicate&&<button className="text-link" onClick={()=>{search(duplicate.peer);show('all');start(undefined);}}>已绑定 · 查看 {duplicate.name}</button>}
    <small>核对后将向对方发送签名确认。接单端的工具默认关闭，需逐个启用。</small>
    {d.error&&<p role="alert">{d.error}</p>}
   </div>
   <footer className="dialog-footer"><button className="btn secondary" onClick={()=>start(undefined)}>取消</button>
    <button className="btn primary" disabled={d.busy||!name.trim()||!address||mismatch||!!duplicate} onClick={()=>{
     if(confirm('已通过可信途径核对对方的邮箱与完整公开名片？\n'+code))
      void d.run('bind',{name,role,code,confirmed:true,contact:target?.key,rev:target?.rev}).then(ok=>{if(ok){start(undefined);show('all');search('');}});
    }}>核对并绑定</button></footer>
  </Dialog>}
  <h3>邮件自主接单</h3>
  <NativeProgress d={d}/>
 </div>;
}
export function NativeProgress({d,task}:{d:Controller;task?:string}){
 const [answers,set]=useState<Record<string,string>>({});
 return <>
 {d.data?.jobs.map((j,i,all)=><div className="dv-progress" key={j.key}>
  <strong>{task?'第 '+(all.length-i)+' 轮 · ':''}{j.title} · v{j.version} · {j.delegated&&task?'交给对方':names[j.tool]} · {j.status}</strong>
  <div>{j.name}{j.peer&&' · '+j.peer} · {j.files.join('、')||'仅说明书'} → {j.output||'正文'}</div>
  {j.requirement&&<p>补充要求 · {j.requirement}</p>}
  {j.clarification&&<details><summary>本轮已确认的澄清</summary><pre className="body-copy">{j.clarification}</pre></details>}
  {j.events.length>0&&<details open={i===0}><summary>往来记录</summary>{j.events.map((s,n)=><div key={n}>{s}</div>)}</details>}
  {task&&j.delivery&&<a className="text-link" href={'/tasks/'+task+'?tab=delivery&delivery='+j.delivery.id+'&version='+j.delivery.version}>查看原件与验收 · v{j.delivery.version}</a>}
  {j.retry&&<button className="text-link" disabled={d.busy} onClick={()=>{if(confirm('已确认此回信或停止请求未提交。按原收件人、原内容重新提交？'))void d.run('retry',{binding:j.binding,job:j.key,confirmed:true});}}>重试未提交的邮件</button>}
  {j.canStop&&<button className="text-link" disabled={d.busy} onClick={()=>{if(confirm(j.question||j.stage?'结束本轮，不再继续办理？':'请求停止？邮件可能延迟，收到停妥确认前仍可能执行，已发材料无法追回。'))void d.run('stop',{binding:j.binding,job:j.key});}}>请求停止</button>}
  {task&&(j.question||j.gap||j.stage)&&<div className="dv">
   {j.question?<label>只答复原要求 · {j.question}<textarea value={answers[j.key]??''} onChange={e=>set({...answers,[j.key]:e.target.value})}/></label>:j.stage?<p>仅收到阶段稿，尚无最终交付。</p>:<p>补充要求 · {j.note}</p>}
   <small>向原接单端再次发送原说明书和上述全部材料，24 小时内启动，最长 2 小时。变更要求请另存新版。</small>
   <button className="btn secondary" disabled={d.busy||!!j.question&&!answers[j.key]?.trim()} onClick={()=>void d.run(j.question?'answer':j.stage?'continue':'follow',{binding:j.binding,job:j.key,revision:j.binding==='local'?d.data?.local?.revision:d.data?.peers.find(p=>p.binding===j.binding)?.revision,answer:answers[j.key],gap:j.gap,
    order:{task,confirmed:true,output:j.output,tool:j.delegated?'delegate':j.tool,materials:j.files,files:[],schedule:{hours:24,runMinutes:120}}}).then(ok=>{if(ok)set({...answers,[j.key]:''});})}>
    {j.question?'答复并继续':j.stage?'重新授权并续办':'确认并发送补充要求'}</button></div>}
 </div>)}
 {!!d.data?.peers.length&&(!task||!!d.data.jobs.length)&&<button className="text-link" disabled={d.busy} onClick={()=>void d.run('sync')}>核对邮件原件</button>}
 {(d.error||d.data?.notice)&&<p role="alert">{d.error||d.data?.notice}</p>}
 </>;
}
import {createMaterialsClient} from './material-api.ts';
import type {MaterialReference} from '../shared/material-contracts.ts';
import {handoffBody} from '../shared/handoff-body.ts';
import type {BriefVersion} from '../shared/brief-contracts.ts';
import type {CollaborationView} from '../shared/collaboration-contracts.ts';
import {DispatchTabs,type DispatchTab} from './dispatch-tabs.tsx';
import {Dialog,Icon} from './ui.tsx';
async function read(file:File):Promise<DeviceFile>{
 if(!file.size||file.size>100000||!/\.(txt|md|csv)$/i.test(file.name))throw Error(file.name+' 不符合类型或大小要求。');
 const b=await file.arrayBuffer(),bytes=new Uint8Array(b);
 try{new TextDecoder('utf8',{fatal:true}).decode(b);}catch{throw Error(file.name+' 请转换为 UTF-8。');}
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
 let text='';for(const n of bytes)text+=String.fromCharCode(n);
 return {name:file.name,sizeBytes:file.size,base64:btoa(text),sha256};
}
function DeviceMaterial({value:m}:{value:MaterialReference}){
 const [text,set]=useState('正在核对原件…');
 useEffect(()=>{
  const ctl=new AbortController();
  void createMaterialsClient().read(m.reference.workspaceId,{reference:m.reference,range:m.range},ctl.signal).then(({snapshot:s})=>{
   if(!s.body||s.bodySha256!==m.bodySha256||s.sourceBodySha256!==m.sourceBodySha256||s.sourceFingerprint!==m.sourceFingerprint)throw Error();
   if(!ctl.signal.aborted)set(s.body);
  }).catch(()=>{if(!ctl.signal.aborted)set('无法核对当前选材，请先移除或重选。');});
  return ()=>ctl.abort();
 },[m]);
 return <details><summary>{m.title}.txt · 查看本次提供内容</summary><pre className="body-copy">{text}</pre></details>;
}

export function SendNative({d,v,brief,onClose,external,done,blockedByTask}:{blockedByTask:boolean;d:Controller;v:{item:Pick<CollaborationView['item'],'id'|'name'|'revision'>;revision:number};brief:Pick<BriefVersion,'version'|'body'|'materials'>;onClose:()=>void;external:(tab:DispatchTab)=>void;done:()=>void}){
 const a=d.data;
 const [compact,collapse]=useState(false);
 const [tool,select]=useState<Target>(),[output,request]=useState('');
 const [files,attach]=useState<DeviceFile[]>([]);
 const [query,search]=useState(''),[choice,choose]=useState<NativePeer>();
 const peers=a?.peers.filter(p=>p.role==='sender')??[];
 const rows:NativePeer[]=[];
 if(a?.local&&matches(query,'本机 Agent'))rows.push({binding:'local',role:'sender',name:'本机',peer:'',held:false,ready:true,
  paused:tools.filter(t=>!a.local!.enabled.includes(t)),enabled:a.local.enabled,pending:[],revision:a.local.revision});
 rows.push(...peers.filter(p=>matches(query,p.name,p.peer)));
 const selected=tool&&rows.find(p=>p.binding===choice?.binding&&p.revision===choice.revision&&!reason(p,tool));
 const local=selected?.binding==='local';
 const epoch=useRef(0);
 const preview=handoffBody(brief.body);
 const [omit,confirmOmission]=useState(false);
 const needsReview=!!preview.removed.length&&(!omit||!preview.body);
 const [hours,start]=useState(24),[runMinutes,duration]=useState(120),[materials,pick]=useState<string[]>([]);
 const [error,fail]=useState(''),[loading,wait]=useState(false);
 const missing=requiredMailItems(preview.body).filter(x=>!x.name||!(x.file?files.some(f=>f.name.normalize()===x.name):brief.materials?.some(m=>m.title.normalize()===x.name&&materials.includes(m.key))));
 const blocked=blockedByTask||needsReview||!selected||!!missing.length||loading||d.busy;
 function reset(){
  epoch.current++;collapse(false);choose(undefined);select(undefined);attach([]);pick([]);confirmOmission(false);
  request('');start(24);duration(120);fail('');wait(false);
 }
 useEffect(()=>{if(choice&&!selected)reset();},[choice,selected]);
 async function add(list:File[]){
  const token=epoch.current;
  wait(true);fail('');
  try{
   const next=[...files];
   for(const f of list){
    if(next.length>=20||next.reduce((n,x)=>n+x.sizeBytes,0)+f.size>400000)throw Error(f.name+' 超过本次材料上限。');
    if(next.some(x=>x.name.normalize().toLowerCase()===f.name.normalize().toLowerCase()))throw Error(f.name+' 文件名重复。');
    next.push(await read(f));
   }
   if(token===epoch.current){confirmOmission(false);attach(next);}
  }catch(e){if(token===epoch.current)fail((e as Error).message);}finally{if(token===epoch.current)wait(false);}
 }
 return <Dialog title="外发任务" description="选择一位接单对象，成果回到本任务后由你验收。" wide className="collaboration-dialog agent-mail-dialog dispatch-dialog" busy={d.busy} onClose={onClose}>
  <form onSubmit={e=>{
   e.preventDefault();
   if(blocked)return;
   const order={tool,output,omitBackground:omit,task:v.item.id,revision:v.item.revision,collaboration:v.revision,version:brief.version,files,materials,schedule:{hours,runMinutes},confirmed:true};
   void d.run('send',{order,binding:selected.binding,revision:selected.revision}).then(ok=>{if(ok)done();});
  }}>
   <DispatchTabs active="agent" choose={external} disabled={d.busy}/>
   <div className="dialog-body dv">
   {blockedByTask&&<p className="callout warning" role="alert">任务状态有变化，请返回原任务核对后再派单。</p>}
   <div className="am-row"><strong>{compact?'接单对象':'选择接单对象'}</strong>
    {compact?<button type="button" className="text-link" onClick={()=>{collapse(false);search('');}}>更换对象</button>:
     <a className="text-link" href="/settings#mail-collaborators" target="_blank" rel="noreferrer">管理接单对象</a>}</div>
   {!compact&&<input aria-label="搜索接单对象" placeholder="搜索名称或邮箱" value={query} onChange={e=>{
    if(choice&&!matches(e.target.value,choice.binding==='local'?'本机 Agent':choice.name,choice.peer))reset();
    search(e.target.value);
   }} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/>}
   <div className="mm-list">{(compact&&selected?[selected]:rows).map(p=><div key={p.binding} className="am-row" data-selected={selected===p}>
    <div className="am-name"><strong>{p.name}</strong><p>{p.peer||'当前电脑 · 不发邮件'}</p></div>
    <div className="dv-actions">{choices(p).map(t=>{
     const denied=reason(p,t);
     const why=denied&&p.binding==='local'&&t!=='delegate'?a?.local?.states?.[t]||denied:denied;
     return <button key={t} aria-label={p.name+' · '+names[t]} className="btn secondary small" type="button" aria-pressed={selected===p&&tool===t} disabled={!!why||d.busy} onClick={()=>{
      if(choice?.binding!==p.binding||choice.revision!==p.revision||t!==tool)reset();
      choose(p);select(t);collapse(true);
     }}>{names[t]}{why&&' · '+why}</button>;
    })}</div>
   </div>)}</div>
   {!rows.some(p=>choices(p).some(t=>!reason(p,t)))&&<div className="dv-actions">
    <span>{query?'没有匹配的可用对象':'暂无可用接单对象'}</span>

    {query&&<button type="button" className="text-link" onClick={()=>search('')}>清空搜索</button>}
    <button type="button" className="text-link" onClick={()=>external('email')}>改用邮件直发</button>
   </div>}
   <small>{!selected?'工具为最近核对的状态，接单端可能离线。切换对象或工具需重新选择材料。':
    local?'本机执行，不发邮件。在线模型可见说明书和随单材料，成果只回本任务。':
    (tool==='delegate'?'对方在已授权的环境内选择工具。':'')+'腾讯邮箱、接单方和模型可见说明书与随单材料。进展和选定成果只回发单邮箱。'}</small>
   <div className="dv-card"><small>说明书 v{brief.version} · 已保存</small><strong>{v.item.name}</strong><div className="dv-brief">{preview.body}</div></div>
   {!!preview.removed.length&&<details><summary>对照已排除的内部背景 · 仅本人</summary><pre className="body-copy">{preview.removed.join('\n')}</pre></details>}
   {!!preview.removed.length&&<label><input type="checkbox" disabled={!selected} checked={omit} onChange={e=>confirmOmission(e.target.checked)}/>仅本轮移除 {preview.removed.length} 行内部背景，已核实不改变要求</label>}
   <small>本人备注不提供。变更要求请返回说明书保存新版。</small>

   {selected&&<>
   <div className="dv-actions"><strong>随单材料</strong><label className="text-link">添加文件<input type="file" aria-label="添加文件" multiple accept=".txt,.md,.csv" disabled={loading||!selected} onChange={e=>{void add(Array.from(e.target.files??[]));e.target.value='';}}/></label></div>
   <small>UTF-8 文本、Markdown 或 CSV。每件 1–100,000 字节，最多 20 件、合计 400,000 字节。</small>
   {brief.materials?.map(m=><label key={m.key}><input type="checkbox" disabled={!selected||m.range.kind==='metadata'} checked={materials.includes(m.key)} onChange={e=>{confirmOmission(false);pick(e.target.checked?[...materials,m.key]:materials.filter(k=>k!==m.key));}}/>{m.title} · {m.versionLabel} · {m.range.kind==='metadata'?'仅元数据，无法发送':m.range.kind==='summary'?'摘要':m.range.kind==='excerpt'?'选段':'全文'}</label>)}
   {brief.materials?.filter(m=>materials.includes(m.key)).map(m=><DeviceMaterial key={m.key} value={m}/>)}
   {files.map(f=><div key={f.name} className="dv-file"><div>{f.name}<br/><small>{f.sizeBytes.toLocaleString()} 字节</small><details><summary>查看文件内容</summary><pre className="body-copy">{new TextDecoder().decode(Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0)))}</pre></details></div><button type="button" className="text-link" onClick={()=>{confirmOmission(false);attach(files.filter(x=>x!==f));}}>移除</button></div>)}
   {missing.length>0&&<p role="alert">还需添加或勾选 · {missing.map(x=>x.name||'未命名必需材料').join('、')}</p>}
   <label>允许回传<select disabled={!selected} value={output} onChange={e=>request(e.target.value)}>{outputs.map(x=><option key={x} value={x}>{x?'正文和 '+x:'仅正文'}</option>)}</select></label>
   <details><summary>{'执行设置 · '+hours+' 小时内启动，最长执行 '+(runMinutes<60?'30 分钟':runMinutes/60+' 小时')}</summary><div className="dv-actions"><label>启动有效期<select disabled={!selected} value={hours} onChange={e=>start(+e.target.value)}>{[2,12,24].map(h=><option key={h} value={h}>{h} 小时</option>)}</select></label>
    <label>最长执行<select disabled={!selected} value={runMinutes} onChange={e=>duration(+e.target.value)}>{[30,60,120,240,480].map(m=><option value={m} key={m}>{m<60?'30 分钟':m/60+' 小时'}</option>)}</select></label></div></details>
   </>}
   {(error||d.error)&&<p role="alert">{error||d.error}</p>}
   </div>
   <footer className="dialog-footer mm-footer"><small aria-live="polite">{selected&&tool?<><strong>{selected.name} · {names[tool]}</strong>{selected.peer&&' · '+selected.peer}<br/>说明书 + {files.length+materials.length} 件材料 · 回传正文{output&&'和 '+output}</>:'请选择接单对象和工具'}</small><button type="button" className="btn secondary" disabled={d.busy} onClick={onClose}>取消</button>
    <button className="btn primary" disabled={blocked}><Icon name="send"/>{local?'交给本机执行':'发送并执行'}</button></footer>
  </form>
 </Dialog>;
}
