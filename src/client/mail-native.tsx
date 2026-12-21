import {useEffect,useRef,useState} from 'react';
import {agentNames,type Agent,type DeviceFile} from '../shared/devices.ts';
import {outputs,type NativeView} from '../shared/mail-native.ts';
import {requiredMailItems} from '../shared/agent-mail.ts';
import {Card} from './settings-card.tsx';
import './my-devices.css';

export function useNative(w?:string,task?:string){
 const [data,set]=useState<NativeView>(),[error,fail]=useState(''),[busy,lock]=useState(false);
 const seq=useRef(0);
 async function run(action='view',params:object={}){
  if(!w||busy)return false;
  const n=++seq.current;
  if(action!=='view'){lock(true);fail('');}
  try{
   const r=await fetch('/api/agent-mail/native',{method:'POST',headers:{'content-type':'application/json','x-aurora-request':'1'},
    body:JSON.stringify({workspaceId:w,operationId:crypto.randomUUID(),binding:data?.binding,task,action,...params})});
   const x=await r.json();
   if(n!==seq.current)return false;
   if(!r.ok){fail(x.error.message);return false;}
   set(x);return true;
  }catch{fail('未取得回执，请先核对原记录。');return false;}
  finally{if(action!=='view')lock(false);}
 }
 useEffect(()=>{set(undefined);fail('');return()=>{seq.current++;};},[w,task]);
 useEffect(()=>{
  if(!w||busy)return;
  void run();
  if(!data?.role)return;
  const timer=setInterval(()=>{if(!document.hidden)void run();},5000);
  return ()=>clearInterval(timer);
 },[w,task,busy,data?.role]);
 return {data,error,busy,run};
}
type Controller=ReturnType<typeof useNative>;
const tools:Agent[]=['codex','qoder'];
export function NativeSettings({w}:{w:string}){
 const d=useNative(w),a=d.data;
 const [name,rename]=useState(''),[code,paste]=useState(''),[role,choose]=useState('sender');
 const [copied,note]=useState(false);
 return <Card title="邮件自主接单" intro="仅信任双方核对过的专用邮箱与签名。普通邮件不会启动工具。">
 <div className="dv">
 {!a?.self?<p>请先在上方检查腾讯专用邮箱。</p>:!a.peer?<>
  <p>{a.self} · 请通过可信途径交换公开名片。双方分别核对地址和名片，接单端另行启用工具。</p>
  {a.code?<><label>本机公开名片<textarea readOnly value={a.code}/></label><button className="btn secondary" onClick={()=>void navigator.clipboard.writeText(a.code).then(()=>note(true),()=>note(false))}>{copied?'已复制':'复制名片'}</button></>:
   <button className="btn secondary" onClick={()=>void d.run('card')}>生成本机名片</button>}
  <label>本机角色<select value={role} onChange={e=>choose(e.target.value)}><option value="sender">发单并验收</option><option value="receiver">自动接单</option></select></label>
  <label>对方名称<input placeholder="例如 Mac mini" value={name} onChange={e=>rename(e.target.value)} maxLength={40}/></label>
  <label>对方公开名片<textarea value={code} onChange={e=>paste(e.target.value)}/></label>
  <button className="btn primary" disabled={d.busy||!a.code||!name.trim()||!code.trim()} onClick={()=>{
   if(confirm('已通过可信途径核对对方的邮箱与完整公开名片？\n'+code))void d.run('bind',{name,role,code,confirmed:true});
  }}>核对并绑定</button></>:<>
  <div className="dv-card">{a.role==='receiver'?'只接收来自':'只发给'} {a.name} · {a.peer}<p>本机 {a.self}</p></div>
  {a.role==='receiver'&&<small>启用或暂停会向发单邮箱通知接单状态。暂停不停止运行中的任务。</small>}
  {a.role==='receiver'&&tools.map(tool=>{
   const on=a.enabled.includes(tool);
   return <div className="dv-file" key={tool}><strong>{agentNames[tool]} · {on?'接单中':'未启用或需重新核对'}</strong>
    <button disabled={d.busy} className="btn secondary" onClick={()=>{
     if(confirm(on?'暂停接新并取消尚未启动的任务？正在执行的任务需另行停止。':'确认本机账号和可用额度、已关闭超额付费？将自动处理新单，模型可见说明书与选材，仅向 '+a.peer+' 回传进展、正文和指定文件。'))
      void d.run('enable',{tool,enabled:!on,confirmed:true});
    }}>{on?'暂停':'启用'} {agentNames[tool]}</button></div>;
  })}
  <button className="text-link dv-danger" disabled={d.busy} onClick={()=>{if(confirm('解除信任并更换本机名片？历史记录保留，对端需另行解除。'))void d.run('revoke',{confirmed:true});}}>撤销绑定</button>
 </>}
 <NativeProgress d={d}/>
 </div></Card>;
}
export function NativeProgress({d,task}:{d:Controller;task?:string}){
 const [answers,set]=useState<Record<string,string>>({});
 return <>
 {d.data?.jobs.map((j,i,all)=><div className="dv-progress" key={j.key}>
  <strong>{task?'第 '+(all.length-i)+' 轮 · ':''}{j.title} · v{j.version} · {agentNames[j.tool]} · {j.status}</strong>
  <div>邮件自主接单 · {j.files.join('、')||'仅说明书'} → {j.output||'正文'}</div>
  {j.requirement&&<p>补充要求 · {j.requirement}</p>}
  {j.clarification&&<details><summary>本轮已确认的澄清</summary><pre className="body-copy">{j.clarification}</pre></details>}
  {j.events.length>0&&<details open={i===0}><summary>往来记录</summary>{j.events.map((s,n)=><div key={n}>{s}</div>)}</details>}
  {task&&j.delivery&&<a className="text-link" href={'/tasks/'+task+'?tab=delivery&delivery='+j.delivery.id+'&version='+j.delivery.version}>查看原件与验收 · v{j.delivery.version}</a>}
  {j.retry&&<button className="text-link" disabled={d.busy} onClick={()=>{if(confirm('已确认此回信或停止请求未提交。按原收件人、原内容重新提交？'))void d.run('retry',{job:j.key,confirmed:true});}}>重试未提交的邮件</button>}
  {j.canStop&&<button className="text-link" disabled={d.busy} onClick={()=>{if(confirm(j.question||j.stage?'结束本轮，不再继续办理？':'请求停止？邮件可能延迟，收到停妥确认前仍可能执行，已发材料无法追回。'))void d.run('stop',{job:j.key});}}>请求停止</button>}
  {task&&(j.question||j.gap||j.stage)&&<div className="dv">
   {j.question?<label>只答复原要求 · {j.question}<textarea value={answers[j.key]??''} onChange={e=>set({...answers,[j.key]:e.target.value})}/></label>:j.stage?<p>仅收到阶段稿，尚无最终交付。</p>:<p>补充要求 · {j.note}</p>}
   <small>向原接单端再次发送原说明书和上述全部材料，24 小时内启动，最长 2 小时。变更要求请另存新版。</small>
   <button className="btn secondary" disabled={d.busy||!!j.question&&!answers[j.key]?.trim()} onClick={()=>void d.run(j.question?'answer':j.stage?'continue':'follow',{job:j.key,answer:answers[j.key],gap:j.gap,
    order:{task,confirmed:true,output:j.output,tool:j.tool,materials:j.files,files:[],schedule:{hours:24,runMinutes:120}}}).then(ok=>{if(ok)set({...answers,[j.key]:''});})}>
    {j.question?'答复并继续':j.stage?'重新授权并续办':'确认并发送补充要求'}</button></div>}
 </div>)}
 {d.data?.peer&&(!task||!!d.data.jobs.length)&&<button className="text-link" disabled={d.busy} onClick={()=>void d.run('sync')}>核对邮件原件</button>}
 {(d.error||d.data?.notice)&&<p role="alert">{d.error||d.data?.notice}</p>}
 </>;
}
import {createMaterialsClient} from './material-api.ts';
import type {MaterialReference} from '../shared/material-contracts.ts';
import {handoffBody} from '../shared/handoff-body.ts';
import type {BriefVersion} from '../shared/brief-contracts.ts';
import type {CollaborationView} from '../shared/collaboration-contracts.ts';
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

export function SendNative({d,v,brief,onClose,external,done}:{d:Controller;v:{item:Pick<CollaborationView['item'],'id'|'name'|'revision'>;revision:number};brief:Pick<BriefVersion,'version'|'body'|'materials'>;onClose:()=>void;external:()=>void;done:()=>void}){
 const a=d.data;
 const [tool,select]=useState<Agent>(),[output,request]=useState('');
 const [files,attach]=useState<DeviceFile[]>([]);
 const selected=tool&&a?.role==='sender'&&!a.paused.includes(tool);
 const preview=handoffBody(brief.body);
 const [omit,confirmOmission]=useState(false);
 const needsReview=!!preview.removed.length&&(!omit||!preview.body);
 const [hours,start]=useState(24),[runMinutes,duration]=useState(120),[materials,pick]=useState<string[]>([]);
 const [error,fail]=useState(''),[loading,wait]=useState(false);
 const missing=requiredMailItems(preview.body).filter(x=>!x.name||!(x.file?files.some(f=>f.name.normalize()===x.name):brief.materials?.some(m=>m.title.normalize()===x.name&&materials.includes(m.key))));
 const blocked=needsReview||!selected||!!missing.length||loading||d.busy;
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
 return <Dialog title="邮件自主接单" description={v.item.name} wide className="collaboration-dialog" busy={d.busy} onClose={onClose}>
  <form onSubmit={e=>{
   e.preventDefault();
   if(blocked)return;
   const order={tool,output,omitBackground:omit,task:v.item.id,revision:v.item.revision,collaboration:v.revision,version:brief.version,files,materials,schedule:{hours,runMinutes},confirmed:true};
   void d.run('send',{order}).then(ok=>{if(ok)done();});
  }}>
   <div className="dialog-body dv">
   <div className="dv-file"><strong>交给谁</strong><button type="button" className="text-link" onClick={external}>更换交接方式</button></div>
   {a?.role==='sender'?<><div className="dv-modes">{tools.map(t=><button key={t} type="button" aria-pressed={tool===t} disabled={a.paused.includes(t)} onClick={()=>select(t)}>{a.name} · {agentNames[t]}{a.paused.includes(t)?' · 已暂停':''}</button>)}</div>
    <small className="am-address">{a.self} → {a.peer} · 工具状态以接单端回信为准。两端无需同时在线。</small></>:<p>请先在设置 → 外部协作 → 邮件自主接单中核对收发双方。</p>}
   <div className="dv-card"><small>已保存</small><strong>任务说明书 · v{brief.version}</strong><div className="dv-brief">{preview.body}</div></div>
   {!!preview.removed.length&&<details><summary>对照已排除的内部背景 · 仅本人</summary><pre className="body-copy">{preview.removed.join('\n')}</pre></details>}
   {!!preview.removed.length&&<label><input type="checkbox" checked={omit} onChange={e=>confirmOmission(e.target.checked)}/>仅本轮移除 {preview.removed.length} 行内部背景，已核实不改变要求</label>}
   <small>本人备注不提供。变更要求请返回说明书保存新版。</small>

   <div className="dv-actions"><strong>随单材料</strong><label className="text-link">添加文件<input type="file" aria-label="添加文件" multiple accept=".txt,.md,.csv" disabled={loading||!selected} onChange={e=>{void add(Array.from(e.target.files??[]));e.target.value='';}}/></label></div>
   <small>UTF-8 文本、Markdown 或 CSV。每件 1–100,000 字节，最多 20 件、合计 400,000 字节。</small>
   {brief.materials?.map(m=><label key={m.key}><input type="checkbox" disabled={!selected||m.range.kind==='metadata'} checked={materials.includes(m.key)} onChange={e=>{confirmOmission(false);pick(e.target.checked?[...materials,m.key]:materials.filter(k=>k!==m.key));}}/>{m.title} · {m.versionLabel} · {m.range.kind==='metadata'?'仅元数据，无法发送':m.range.kind==='summary'?'摘要':m.range.kind==='excerpt'?'选段':'全文'}</label>)}
   {brief.materials?.filter(m=>materials.includes(m.key)).map(m=><DeviceMaterial key={m.key} value={m}/>)}
   {files.map(f=><div key={f.name} className="dv-file"><div>{f.name}<br/><small>{f.sizeBytes.toLocaleString()} 字节</small><details><summary>查看文件内容</summary><pre className="body-copy">{new TextDecoder().decode(Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0)))}</pre></details></div><button type="button" className="text-link" onClick={()=>{confirmOmission(false);attach(files.filter(x=>x!==f));}}>移除</button></div>)}
   {missing.length>0&&<p role="alert">还需添加或勾选 · {missing.map(x=>x.name||'未命名必需材料').join('、')}</p>}
   <label>允许回传<select value={output} onChange={e=>request(e.target.value)}>{outputs.map(x=><option key={x} value={x}>{x?'正文和 '+x:'仅正文'}</option>)}</select></label>
   <p className="callout">腾讯邮箱和所选模型可见说明书与随单材料。仅向发单邮箱回传进展和选定成果，回到本任务后由你验收。</p>
   <details><summary>更多执行设置</summary><div className="dv-actions"><label>启动有效期<select value={hours} onChange={e=>start(+e.target.value)}>{[2,12,24].map(h=><option key={h} value={h}>{h} 小时</option>)}</select></label>
    <label>最长执行<select value={runMinutes} onChange={e=>duration(+e.target.value)}>{[30,60,120,240,480].map(m=><option value={m} key={m}>{m<60?'30 分钟':m/60+' 小时'}</option>)}</select></label></div></details>
   {(error||d.error)&&<p role="alert">{error||d.error}</p>}
   </div>
   <footer className="dialog-footer"><button type="button" className="btn secondary" disabled={d.busy} onClick={onClose}>取消</button>
    <button className="btn primary" disabled={blocked}><Icon name="send"/>发送并执行</button></footer>
  </form>
 </Dialog>;
}
