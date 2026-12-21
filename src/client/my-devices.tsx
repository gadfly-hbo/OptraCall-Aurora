import {createMaterialsClient} from './material-api.ts';
import type {MaterialReference} from '../shared/material-contracts.ts';
import {handoffBody} from '../shared/handoff-body.ts';
import {useEffect,useRef,useState} from 'react';
import {agentNames,type Agent,type DeviceView,type DeviceFile} from '../shared/devices.ts';
import type {BriefVersion} from '../shared/brief-contracts.ts';
import type {CollaborationView} from '../shared/collaboration-contracts.ts';
import {Dialog,Icon} from './ui.tsx';
import {Card} from './settings-card.tsx';
import './my-devices.css';

export function useDevices(){
 const [data,set]=useState<DeviceView>(),[error,fail]=useState(''),[busy,lock]=useState(false);
 const seq=useRef(0);
 async function run(action='view',fields:object={}){
  const n=++seq.current;
  if(action!=='view'){lock(true);fail('');}
  try{
   const r=await fetch('/api/my-devices',{method:'POST',headers:{'content-type':'application/json','x-aurora-request':'1'},
    body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(30000)});
   const x=await r.json();
   if(!r.ok){fail(x.message||'请核对服务状态。');return false;}
   if(n===seq.current)set(x);
   return true;
  }catch{fail('未取得本机回执，请先核对原记录。');return false;}
  finally{if(action!=='view')lock(false);}
 }
 const poll=!!(data?.peers.length||data?.pending||data?.jobs.some(x=>x.canStop));
 useEffect(()=>{
  if(busy)return;
  void run();
  if(!poll)return;
  const timer=setInterval(()=>{if(!document.hidden)void run();},3000);
  return ()=>clearInterval(timer);
 },[poll,busy]);
 return {data,error,busy,run};
}
type Controller=ReturnType<typeof useDevices>;
const date=(ms:number)=>new Date(ms).toLocaleString('zh-CN');
export function DeviceProgress({d,task}:{d:Controller;task?:string}){
 const [follow,prepare]=useState<DeviceView['jobs'][number]>();
 const rows=d.data?.jobs.filter(j=>task?j.task===task:!j.task)??[];
 return <>{follow?.follow&&<SendDevice d={d} v={{item:{id:follow.task,name:follow.title,revision:0},revision:0}}
  brief={{body:follow.follow.body,version:follow.version}} follow={{...follow.follow,job:follow.key}}
  onClose={()=>prepare(undefined)} external={()=>{}} done={()=>prepare(undefined)}/>}
 {rows.map((j,index)=><div key={j.key} className="dv-progress">
  <strong>{task?'第 '+(rows.length-index)+' 轮 · ':j.title+' · '}{j.step===5?'已验收':j.status}</strong>
  <ol className="dv-flow">{['传送','送达','执行','取回','验收'].map((label,i)=><li key={label} className={i<j.step?'passed':i===j.step?'here':''}>{label}</li>)}</ol>
  <div className="dv-scope"><div>执行对象　{j.name}</div><div>本轮材料　说明书 v{j.version}　{j.files.join('、')}</div>
   <div>执行时限　{j.hours} 小时内启动 · 最长 {j.minutes<60?'30 分钟':j.minutes/60+' 小时'}</div><div>成果去向　仅回到原任务</div></div>
  {task&&j.received&&j.canStop&&<div>已送达，现在可以合上 MacBook。接单端需保持运行。</div>}
  {j.detail&&<div>{j.detail}</div>}<small>上次确认 {date(j.updated)}</small>
  {j.follow&&<div>补充要求 · {j.follow.note}<br/><button className="btn secondary" type="button" disabled={d.busy} onClick={()=>prepare(j)}>准备新一轮</button></div>}
  {j.canStop&&<button type="button" disabled={d.busy} className="text-link" onClick={()=>{if(confirm('停止本轮任务？若对端离线，仍可能继续执行。已经发出的模型请求无法撤回。'))void d.run('stop',{job:j.key});}}>{j.received?'停止执行':'取消发送'}</button>}
 </div>)}</>;
}
export function DeviceSettings(){
 const d=useDevices(),p=d.data?.pending;
 const [agents,pick]=useState<Agent[]>([]),[invite,paste]=useState(''),[name,rename]=useState(''),[copied,note]=useState(false);
 const [adding,add]=useState(false),[manage,edit]=useState(''),[tail,allowFallback]=useState(false);
 const [matched,agree]=useState('');
 const opened=useRef<Agent[]>([]);
 const net=d.data?.network,a=d.data?.peers.find(x=>x.key===manage);
 const reset=()=>{pick([]);rename('');paste('');allowFallback(false);note(false);agree('');edit('');add(false);};
 const choose=(disabled:boolean)=><div className="dv-actions">{(['codex','qoder'] as const).map(t=><label key={t}>
  <input type="checkbox" disabled={disabled} checked={agents.includes(t)} onChange={e=>pick(e.target.checked?[...agents,t]:agents.filter(x=>x!==t))}/>{agentNames[t]}</label>)}</div>;
 function network(value:string){
  if(!value||confirm('只在当前可信局域网使用。允许此网络上的设备发现与加密直传？发现时仅临时发布随机名称和协议版本。')){
   void d.run('network',{name:value});
  }
 }
 function start(mode:'invite'|'join',extra:object){
  note(false);pick([]);agree('');
  void d.run(mode,{name,tail,...extra}).then(ok=>{if(ok){paste('');add(false);}});
 }
 const status=(d.error||d.data?.issue)?<p role="alert">{d.error||d.data?.issue}</p>:null;
 const close=()=>{if(p)void d.run('cancel').then(ok=>{if(ok)reset();});else reset();};
 return <Card title="我的设备" status="当前 · 这台 Mac" intro="把任务交给自己的 Mac。说明书和材料直接传递，成果只回到原任务。">
  <div className="dv">
   {!d.data&&!d.error&&<p role="status">正在读取本机设备…</p>}
   {d.data?.peers.map(x=><div className="dv-file" key={x.key}><div>
    <strong>{x.name}</strong> · {x.receiver?'允许向我发单':'可以接我的任务'}
    <p>{x.agents.map(t=>agentNames[t]).join('、')||'工具不可用'} · {x.disabled?'暂停发送':x.paused?'暂停接新':x.online?(x.receiver?'接单入口已开启':'在线'):'离线'}</p>
    <small>上次确认 {date(x.last)}</small>{x.issue&&<p>{x.issue}</p>}</div>
    <button className="btn secondary" type="button" onClick={()=>{edit(x.key);opened.current=x.authorized??x.agents;pick(opened.current);rename(x.name.replace(' · '+x.short,''));}}>管理</button></div>)}
   {d.data&&!d.data.peers.length&&<div className="dv-card">还没有配对设备。请先在接单 Mac 上添加发单设备，再到另一端核对。</div>}
   {d.data&&<button type="button" className="btn primary" disabled={d.busy||!!p} onClick={()=>{reset();add(true);}}>添加设备</button>}
   {d.data?.networkAllowed&&!p&&<button className="text-link" type="button" onClick={()=>network('')}>关闭本机局域网直传</button>}
   {!adding&&!p&&!a&&status}
   <DeviceProgress d={d}/>
   {a&&<Dialog wide title="管理接单设备" description={a.name} busy={d.busy} onClose={reset}>
    <div className="dialog-body dv">
     <label>设备名称<input value={name} maxLength={40} onChange={e=>rename(e.target.value)}/></label>
     <details><summary>连接诊断</summary>设备关系 {a.short} · 上次确认 {date(a.last)} · {a.path||'尚未传递任务'}{a.issue&&<p>{a.issue}</p>}<p>地址变化时，两端用「添加设备」重新核对短语，更新原关系的连接方式。</p></details>
     {a.receiver&&<><strong>允许处理随单材料与隔离计算</strong>{choose(false)}
      <p>请先核对工具登录与可用额度。取消勾选将收回该工具的新权限，并请求停止相关执行。停止须核实，不会撤回已发出的模型请求。</p>
      {a.issue&&<button type="button" className="btn secondary" disabled={d.busy} onClick={()=>{
       if(confirm('确认按当前工具账号和额度重新启用原先允许的工具？尚未保存的改动不会生效。'))void d.run('enable',{peer:a.key,confirmed:true});
      }}>重新核对原工具</button>}</>}
     <div className="dv-actions">
      <button className="btn secondary" type="button" disabled={d.busy} onClick={()=>void d.run('pause',{peer:a.key})}>{a.receiver?(a.paused?'恢复接单':'暂停接新'):(a.disabled?'恢复发送':'暂停发送')}</button>
      <button className="btn secondary dv-danger" type="button" disabled={d.busy} onClick={()=>{if(confirm('请先处理在途委托、未取回成果和待核项。仅在本机解除，对端状态须另行核对。继续吗？'))void d.run('remove',{peer:a.key}).then(ok=>{if(ok)reset();});}}>解除配对</button>
      <button className="text-link dv-danger" type="button" disabled={d.busy} onClick={()=>{if(confirm('立即撤销本机信任并保留现场？撤销后无法继续取回旧成果，离线对端仍可能执行，请在对端核实。'))void d.run('revoke',{peer:a.key,confirmed:true}).then(ok=>{if(ok)reset();});}}>紧急撤销</button>
     </div>{status}
    </div>
    <footer className="dialog-footer"><button type="button" className="btn secondary" onClick={reset}>取消</button>
     <button className="btn primary" type="button" disabled={d.busy||!name.trim()||a.receiver&&!agents.length} onClick={async()=>{
      const original=opened.current;
      const changed=original.length!==agents.length||agents.some(t=>!original.includes(t));
      if(a.receiver&&changed&&!await d.run('tools',{peer:a.key,agents,original}))return;
      if(await d.run('rename',{peer:a.key,name}))reset();
     }}>保存设置</button></footer>
   </Dialog>}
   {(adding||p)&&<Dialog wide title={p?.phrase?'核对两台设备':'添加设备'} description={p?'两端分别确认后才建立信任。':'只添加你控制的 Mac。反向发单需要另外配对。'} busy={d.busy} onClose={close}>
    <div className="dialog-body dv">
    {!p&&<>
     <label>给对方设备起个名字<input value={name} maxLength={40} placeholder="例如 书房 Mac mini" onChange={e=>rename(e.target.value)}/></label>
     <label>连接方式<select value={net||''} onChange={e=>network(e.target.value)} disabled={d.busy}>
      <option value="">仅使用 Tailscale 私网</option>
      {d.data?.networks?.map((n,i)=><option key={n} value={n}>当前可信局域网{d.data!.networks.length>1?' '+(i+1):''}</option>)}
     </select></label>
     {net&&<label><input type="checkbox" checked={tail} onChange={e=>allowFallback(e.target.checked)}/> 两端都允许时，局域网不可用可切到 Tailscale 私网</label>}
     <div className="dv-card"><strong>允许这台设备接单</strong><p>工具须已登录，隔离计算环境可用。</p>
      <button className="btn secondary" type="button" disabled={!name.trim()||d.busy} onClick={()=>start('invite',{lan:!!net})}>{net?'允许发现 5 分钟':'创建一次性邀请'}</button></div>
     <strong>从这台设备发单</strong>
     {net&&<><button className="btn secondary" type="button" disabled={d.busy} onClick={()=>void d.run('scan')}>查找附近设备</button>
      {d.data?.candidates?.map(x=><button type="button" className="btn secondary" key={x} disabled={d.busy||!name.trim()} onClick={()=>start('join',{label:x})}>同一局域网 · {x.slice(-6)} · 去核对</button>)}</>}
     <label>使用一次性邀请<textarea value={invite} onChange={e=>paste(e.target.value)} placeholder="粘贴接单端生成的邀请"/></label>
     <button className="btn secondary" type="button" disabled={d.busy||!invite.trim()||!name.trim()} onClick={()=>start('join',{invite:invite.trim()})}>核对邀请</button>
    </>}
    {p?.invite&&<>
     {p.label&&<div className="dv-card">在另一台 Mac 查找附近设备，选择尾号 <strong>{p.label.slice(-6)}</strong>。取消即停止发现。</div>}
     <p>仅交给本人的发单 Mac，有效至 {date(p.expires)}。</p>
     <textarea aria-label="一次性邀请" readOnly value={p.invite} onFocus={e=>e.target.select()}/>
     <button className="btn secondary" type="button" onClick={()=>void navigator.clipboard.writeText(p.invite!).then(()=>note(true),()=>note(false))}>{copied?'已复制':'复制邀请'}</button>
    </>}
    {p?.phrase&&<>
     <div className="dv-phrase">{p.phrase}</div>
     <label><input type="checkbox" disabled={p.confirmed} checked={matched===p.phrase} onChange={e=>agree(e.target.checked?p.phrase:'')}/> 两端短语一致</label>
     {p.renew&&<p>已识别这台设备。确认后仅更新连接方式，保留原名称、工具权限和暂停设置。</p>}
     {p.receiver&&!p.renew&&<><strong>允许对方使用</strong>{choose(p.confirmed)}
      <p>已核对工具账号、可用额度与费用设置。仅处理随单材料和隔离计算，结果只回原设备。</p></>}
     {p.confirmed&&<p>已确认，等待另一端。</p>}
    </>}
    {status}</div>
    <footer className="dialog-footer"><button className="btn secondary" type="button" disabled={d.busy} onClick={close}>取消</button>
     {p?.phrase&&<button className="btn primary" type="button" disabled={d.busy||p.confirmed||matched!==p.phrase||p.receiver&&!p.renew&&!agents.length} onClick={()=>void d.run('confirm',{phrase:p.phrase,agents})}>确认配对</button>}</footer>
   </Dialog>}
  </div>
 </Card>;
}
export function ModeSwitch({direct,change}:{direct:boolean;change:(on:boolean)=>void}){
 return <div className="dv-modes">{['我的设备','外部协作'].map((name,i)=><button type="button" aria-pressed={direct===(i===0)} key={name} onClick={()=>change(i===0)}>{name}</button>)}</div>;
}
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

export function SendDevice({d,v,brief,onClose,external,done,follow}:{d:Controller;v:{item:Pick<CollaborationView['item'],'id'|'name'|'revision'>;revision:number};brief:Pick<BriefVersion,'version'|'body'|'materials'>;follow?:{target:string;note:string;gap:string;job:string;names:string[]};onClose:()=>void;external:()=>void;done:()=>void}){
 const targets=(d.data?.peers??[]).filter(a=>!a.receiver).flatMap(a=>a.agents.map(tool=>({peer:a,tool,value:a.key+tool})));
 const [choice,select]=useState(follow?.target??(targets.length===1?targets[0]!.value:'')),[files,attach]=useState<DeviceFile[]>([]);
 const preview=handoffBody(brief.body);
 const [omit,confirmOmission]=useState(false);
 const needsReview=!follow&&!!preview.removed.length&&(!omit||!preview.body);
 const [hours,start]=useState(24),[runMinutes,duration]=useState(120),[materials,pick]=useState<string[]>([]);
 const [error,fail]=useState(''),[loading,wait]=useState(false);
 const selected=targets.find(a=>a.value===choice),peer=selected?.peer;
 async function add(list:File[]){
  wait(true);fail('');
  try{
   const next=[...files];
   for(const f of list){
    if(next.length>=20||next.reduce((n,x)=>n+x.sizeBytes,0)+f.size>400000)throw Error(f.name+' 超过本次材料上限。');
    if(next.some(x=>x.name.normalize().toLowerCase()===f.name.normalize().toLowerCase()))throw Error(f.name+' 文件名重复。');
    next.push(await read(f));
   }
   confirmOmission(false);attach(next);
  }catch(e){fail((e as Error).message);}finally{wait(false);}
 }
 return <Dialog title="外发任务" description={v.item.name} wide className="collaboration-dialog" busy={d.busy} onClose={onClose}>
  <form onSubmit={e=>{
   e.preventDefault();
   if(needsReview||!selected||loading||d.busy||peer?.disabled||peer?.paused)return;
   const order={...(omit?{omitBackground:true}:{}),task:v.item.id,revision:v.item.revision,collaboration:v.revision,version:brief.version,files,materials,
    tool:selected.tool,schedule:{hours,runMinutes},confirmed:true};
   void d.run(follow?'follow':'send',{peer:selected.peer.key,job:follow?.job,gap:follow?.gap,order}).then(ok=>{if(ok)done();});
  }}>
   <div className="dialog-body dv">
   {follow?<p>补充要求 · {follow.note}。原交付保留，请重新选择本轮材料。</p>:<ModeSwitch direct change={x=>{if(!x&&!d.busy)external();}}/>}
   <label>交给谁<select value={choice} disabled={loading||!!follow} onChange={e=>{confirmOmission(false);select(e.target.value);attach([]);pick([]);fail('');}}>
    <option value="">选择设备与 Agent</option>{targets.map(t=><option value={t.value} key={t.value}>{t.peer.name} · {agentNames[t.tool]}{t.peer.disabled?' · 暂停发送':t.peer.paused?' · 暂停接新':t.peer.online?'':' · 离线'}</option>)}
   </select></label>
   {!targets.length&&<p>请先在设置 → 我的设备，添加一台接单 Mac。</p>}
   <div className="dv-card"><small>已保存</small><strong>任务说明书 · v{brief.version}</strong><div className="dv-brief">{follow?brief.body:preview.body}</div></div>
   {!follow&&!!preview.removed.length&&<details><summary>对照已排除的内部背景 · 仅本人</summary><pre className="body-copy">{preview.removed.join('\n')}</pre></details>}
   {!follow&&!!preview.removed.length&&<label><input type="checkbox" checked={omit} onChange={e=>confirmOmission(e.target.checked)}/>仅本轮移除 {preview.removed.length} 行内部背景，已核实不改变要求</label>}
   <small>本人备注不提供。变更要求请返回说明书保存新版。</small>
   <div className="dv-actions"><strong>随单材料</strong><label className="text-link">添加文件<input type="file" aria-label="添加文件" multiple accept=".txt,.md,.csv" disabled={loading||!selected} onChange={e=>{void add(Array.from(e.target.files??[]));e.target.value='';}}/></label></div>
   <small>UTF-8 文本、Markdown 或 CSV。每件 1–100,000 字节，最多 20 件、合计 400,000 字节。</small>
   {follow?.names.map(name=><label key={name}><input type="checkbox" checked={materials.includes(name)} onChange={e=>pick(e.target.checked?[...materials,name]:materials.filter(k=>k!==name))}/>{name} · 原轮材料</label>)}
   {brief.materials?.map(m=><label key={m.key}><input type="checkbox" disabled={!selected||m.range.kind==='metadata'} checked={materials.includes(m.key)} onChange={e=>{confirmOmission(false);pick(e.target.checked?[...materials,m.key]:materials.filter(k=>k!==m.key));}}/>{m.title} · {m.versionLabel} · {m.range.kind==='metadata'?'仅元数据，无法发送':m.range.kind==='summary'?'摘要':m.range.kind==='excerpt'?'选段':'全文'}</label>)}
   {brief.materials?.filter(m=>materials.includes(m.key)).map(m=><DeviceMaterial key={m.key} value={m}/>)}
   {files.map(f=><div key={f.name} className="dv-file"><div>{f.name}<br/><small>{f.sizeBytes.toLocaleString()} 字节</small><details><summary>查看文件内容</summary><pre className="body-copy">{new TextDecoder().decode(Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0)))}</pre></details></div><button type="button" className="text-link" onClick={()=>{confirmOmission(false);attach(files.filter(x=>x!==f));}}>移除</button></div>)}
   <div className="callout"><strong>{selected?agentNames[selected.tool]:'所选 Agent'} 使用的模型可读本次说明和材料。</strong><p>仅在独立空间处理，CSV 可用隔离计算。结果只发回此任务，不发布到市场或邮箱。</p></div>
   {peer&&!peer.online&&<p>双方再次同时在线才会送达。收到确认前请勿合盖。</p>}
   <details><summary>更多执行设置</summary><div className="dv-actions"><label>启动有效期<select value={hours} onChange={e=>start(+e.target.value)}>{[2,12,24].map(h=><option key={h} value={h}>{h} 小时</option>)}</select></label>
    <label>最长执行<select value={runMinutes} onChange={e=>duration(+e.target.value)}>{[30,60,120,240,480].map(m=><option value={m} key={m}>{m<60?'30 分钟':m/60+' 小时'}</option>)}</select></label></div></details>
   {(error||d.error)&&<p role="alert">{error||d.error}</p>}
   </div>
   <footer className="dialog-footer"><button type="button" className="btn secondary" disabled={d.busy} onClick={onClose}>取消</button>
    <button className="btn primary" disabled={needsReview||!selected||peer?.disabled||peer?.paused||d.busy||loading}><Icon name="send"/>{peer&&!peer.online?'上线后发送并执行':'发送并执行'}</button></footer>
  </form>
 </Dialog>;
}
