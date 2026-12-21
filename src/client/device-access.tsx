import {useState} from 'react';
import type {Controller} from './my-devices.tsx';
import {ResourceRegistration} from './agent-mail-access.tsx';
import {DevelopmentFields,ProjectReview} from './agent-mail-development.tsx';
import {available,conflict,kinds,type Access,type Compute,type Resource} from '../shared/agent-mail-access.ts';
import {emptyPlan} from '../shared/agent-mail-development.ts';
import type {Agent,DevicePeer,DeviceView} from '../shared/devices.ts';
import {Icon} from './ui.tsx';

async function read(action:string,fields:object){
 const r=await fetch('/api/my-devices',{method:'POST',headers:{'content-type':'application/json','x-aurora-request':'1'},body:JSON.stringify({action,...fields})});
 if(!r.ok)throw Error();return r.json();
}
export function Sharing({d,a}:{d:Controller;a:DevicePeer}){
 const [message,show]=useState('');
 const catalog=a.catalog;
 async function review(x:Resource){
  try{
   const {changes,snapshot}=await read('inspectChanges',{selection:x.id});
   if(confirm(x.label+' · '+changes.join('、')+'。核对内容与用途后，为当前设备登记新副本？原任务不会取得新授权。')){
    await d.run('renewSource',{peer:a.key,selection:x.id,revision:x.revision,snapshot,confirmed:true});
   }
  }catch{show('无法读取新副本，请核对类型、容量和文件权限。');}
 }
 return <div className="da-panel">
  <div className="da-header"><strong>共享给 {a.name}</strong><small>{a.synced?'已同步':'等待对端同步'} · {catalog?.resources.length??0} 项</small></div>
  <small>勾选后立即生效，只同步名称、用途和可用状态。每次发单单独授权。取消共享会停止相关任务。</small>
  {d.data?.sources?.map(x=><div key={x.id} className="da-row"><label>
    <input type="checkbox" checked={!!catalog?.resources.some(r=>r.id===x.id)} disabled={d.busy||!!x.changed}
     onChange={e=>void d.run('share',{peer:a.key,selection:x.id,serial:catalog?.serial,revision:x.revision,allow:e.target.checked})}/>
    <span>{x.label}<small>{kinds[x.kind]}{x.count?' · '+x.count+' 件':''} · {x.own?'本机登记':'外部协作登记'}</small></span>
    </label>{x.changed?<button className="text-link" disabled={d.busy} onClick={()=>void review(x)}>核对变化</button>:
     !!x.count&&<button className="text-link" disabled={d.busy} onClick={()=>void d.run('inspectSource',{peer:a.key,selection:x.id,revision:x.revision})}>检查副本</button>}
    {x.own&&<button className="text-link" disabled={d.busy} type="button" onClick={()=>{
     if(confirm('移除「'+x.label+'」的设备登记？将停止所有配对设备使用它的任务。原文件和独立的外部协作登记保留。'))
      void d.run('removeSource',{peer:a.key,selection:x.id,revision:x.revision,confirmed:true});
    }}>移除登记</button>}</div>)}
  {!d.data?.sources?.length&&<p>尚未登记资源。基础处理可直接使用。</p>}
  <details><summary>登记新资源</summary><ResourceRegistration busy={d.busy} apply={({action,...fields})=>void d.run(action,{peer:a.key,...fields})}/></details>
  {message&&<p role="alert">{message}</p>}
 </div>;
}

const modes=['基础处理','联网调研','文件处理','数据分析','工程开发','自定义'];
const description=['仅用随单材料','查公开资料','读取指定副本','隔离运行脚本','核对或修改代码','自己选择权限'];
const icons=['file','globe','folder','target','case','list'];
const groups=[[],['mdn','wiki','web','output'],['file','folder','output'],['guest','dataset','privateData','file','folder','output'],['guest','project']];
const visible=['local','aggregate','model'] as const;
const visibility=['模型不看明细和结果','只看核准的门店汇总','读取选中原文和计算输出'];
export function useGrant(d:Controller,a:DevicePeer|undefined,tool:Agent|undefined,basis:string){
 const [m,setMode]=useState(0),[sub,setSub]=useState(1);
 const [draft,update]=useState<{access:Access;basis:string}>();
 const c=a?.catalog,n=m===5?sub:m;
 const access=draft?.access,rows=c&&access?available(c,access):[];
 const compute=access?.compute,project=rows.find(x=>x.project)?.project;
 const search=rows.some(x=>x.kind==='mdn'||x.kind==='wiki');
 const choices=c?.resources.filter(x=>groups[n]?.includes(x.kind)&&(!compute||x.kind==='output'||x.kind==='guest'||
  (compute.visibility==='model'?['file','folder'].includes(x.kind):x.kind==='dataset'||compute.visibility==='local'&&x.kind==='privateData')))||[];
 function set(value:Access){update({access:value,basis});}
 function choose(mode:number,group=1){
  setMode(mode);setSub(group);update(undefined);
  if(!c||!mode)return;
  const k=mode===5?group:mode;
  const resources:string[]=[];
  for(const kind of k===3?['guest','output']:k===4?['guest']:[]){
   const eligible=c.resources.filter(x=>x.kind===kind);if(eligible.length===1)resources.push(eligible[0]!.id);
  }
  const sources=c.resources.filter(x=>['mdn','wiki','web'].includes(x.kind));
  if(k===1&&sources.length===1)resources.push(sources[0]!.id);
  set({mode:k===1?'research':k===3?'analysis':k===4?'development':'custom',serial:c.serial,resources,query:'',confirmed:true,share:false,
   ...(k===3?{compute:{local:false,engine:'python',visibility:'local'}}:{}),...(k===4?{development:{...emptyPlan}}:{})});
 }
 function modify(patch:Partial<Access>){
  if(!access)return;
  set({...access,share:false,...(compute?{compute:{...compute,local:false}}:{}),...patch});
 }
 function toggle(x:Resource,on:boolean){
  if(!access||!a)return;
  const unique=['guest','project','output'].includes(x.kind)||!!compute;
  const ids=rows.filter(y=>y.id!==x.id&&(!unique||(['guest','output'].includes(x.kind)?y.kind!==x.kind:['guest','output'].includes(y.kind)))).map(y=>y.id);
  if(on)ids.push(x.id);
  const dev=access.development;
  modify({resources:ids,query:rows.some(y=>ids.includes(y.id)&&['mdn','wiki'].includes(y.kind))?access.query:'',
   ...(dev?{development:{...emptyPlan,base:x.project?.base??project?.base??''}}:{})});
  if(on&&x.kind==='project')void d.run('project',{peer:a.key,selection:x.id});
 }
 const invalid=m>0&&(!c||!access||access.serial!==c.serial||draft?.basis!==basis);
 if(invalid&&draft)update(undefined);
 const reason=!m?'':!a?.online?'接单端离线，连接后重新核对。':!c?'请更新接单端并等待同步。':invalid?'本单范围或资源已变化，请重新选择。':
  !choices.length?'请在接单端的「我的设备」管理中共享所需资源。':
  search&&!access?.query.trim()?'请填写公开查询词。':n===2&&!rows.some(x=>['file','folder'].includes(x.kind))?'请选择只读输入。':
  n===4&&!project?'请选择工程仓并核对基准。':access?conflict(c,access,tool??''):'请核对资源。';
 const summary=compute?visibility[visible.indexOf(compute.visibility)]:n===4?'指定代码、规则、规格与检查输出':n===2?'选中文件名与原文':n===1?'公开查询与读取的内容':'随单材料及隔离计算输出';
 const destination=!m?'报告与适用的结果表':!access?.share?'内容留在 Mini，原任务仅见状态':compute?'固定说明与核准汇总 CSV':n===4?'工程摘要与获准链接':'报告可能包含原文';
 const panel=<>
  <div><div className="da-header"><strong>本次允许做什么</strong><small>{!a?'请先选择设备':!a.online?'离线':c?'已同步 · '+c.resources.length+' 项可选':'接单端仅支持基础处理或正在同步'}</small></div>
   <div className="da-modes">{modes.map((name,i)=><button key={name} type="button" aria-pressed={m===i} disabled={!a||i>0&&!c}
    onClick={()=>choose(i)}><Icon name={icons[i]!} size={18}/><span>{name}<small>{description[i]}</small></span></button>)}</div></div>
  {m>0&&c&&invalid&&<button type="button" className="btn secondary" onClick={()=>choose(m,sub)}>重新核对当前范围</button>}
  {!!m&&!invalid&&access&&<div className="da-panel">
   {m===5&&<label>兼容权限<select value={sub} onChange={e=>choose(5,+e.target.value)}>{modes.slice(1,5).map((x,i)=><option key={x} value={i+1}>{x}</option>)}</select></label>}
   {compute&&<div className="dv-actions da-compute"><label>隔离终端<select value={compute.engine} onChange={e=>modify({compute:{...compute,local:false,engine:e.target.value as Compute['engine']}})}>
    <option value="python">Python</option><option value="node">Node</option><option value="shell">Shell</option></select></label>
    <label>模型读取范围<select value={compute.visibility} onChange={e=>modify({resources:rows.filter(x=>['guest','output'].includes(x.kind)).map(x=>x.id),compute:{...compute,local:false,visibility:e.target.value as Compute['visibility']}})}>
     {visible.map((x,i)=><option key={x} value={x}>{visibility[i]}</option>)}</select></label></div>}
   {choices.map(x=><label key={x.id} className="da-resource"><input type="checkbox" checked={access.resources.includes(x.id)} onChange={e=>toggle(x,e.target.checked)}/>
    {x.label} <small>{kinds[x.kind]}{x.count?' · '+x.count+' 件 · '+x.revision.slice(0,6):''}</small></label>)}
   {search&&<label>公开查询词<input maxLength={100} value={access.query} onChange={e=>modify({query:e.target.value})}/><small>仅提交给勾选的搜索服务。请勿填写内部信息。</small></label>}
   {n===1&&<small>只读公开内容，不携带本机原文、登录信息或附件。</small>}
   {n===2&&<small>输入仅限本次复核过的副本。输出只新建，不覆盖。</small>}
   {compute&&<><small>仅支持 CSV，合计最多 400000 字节。离线 Linux，不访问个人目录。{compute.visibility==='model'?'最多 32 次命令。':'一次脚本。'}{compute.visibility==='aggregate'?'仅限 A–D，每组至少 10 人，执行跨次差分检查，仍须核对披露权。':''}脚本文件回传须逐件批准。</small>
    <label><input type="checkbox" checked={compute.local} onChange={e=>modify({compute:{...compute,local:e.target.checked}})}/>批准本次隔离计算</label></>}
   {project&&access.development&&<DevelopmentFields p={project} d={{...access.development,base:project.base}} change={development=>modify({development})}/>}
   {(!compute||compute.visibility==='aggregate')&&<label><input type="checkbox" checked={access.share} onChange={e=>set({...access,share:e.target.checked})}/>{compute?'允许回传核准汇总':n===4?'允许回传工程摘要和链接':'允许回传报告，可能包含原文'}</label>}
  </div>}
 </>;
 const tally=<div className="da-tally"><strong>本单可用</strong><span>{!m?'随单材料，CSV 可用隔离 Python 核算':invalid?'请重新核对':rows.map(x=>x.label).join('、')||'请选择资源'}</span>
  <strong>模型可见</strong><span>说明书、随单材料{m?'，'+summary:'，如有计算还包括隔离计算输出'}</span><strong>回原任务</strong><span>{destination} · 由你验收</span></div>;
 return {panel,tally,reason,access:m&&!invalid&&access?access:undefined,reset:()=>choose(0),enhanced:!!m};
}


export function DeviceActivity({d,j}:{d:Controller;j:DeviceView['jobs'][number]}){
 const [preview,show]=useState(''),[reviewed,review]=useState(''),[final,finish]=useState(false);
 const v=j.activity;if(!v)return null;
 const p=v.pending,o=v.offer,job=j.key;
 const decide=(request:string,kind:string,allow:boolean)=>void d.run('decide',{job,request,kind,allow});
 const ended=(time:number)=>Date.now()>=time;
 const actions=(id:string,kind:string,until:number,allow:boolean|undefined)=><div className="dv-actions">
  <small>{ended(until)?'已到期':'有效至 '+new Date(until).toLocaleString('zh-CN')}</small>
  {allow!==undefined?<strong>{allow?'本次已允许':'已拒绝'}</strong>:j.task&&!ended(until)&&<>
   <button disabled={d.busy} type="button" className="btn secondary" onClick={()=>decide(id,kind,false)}>拒绝</button>
   <button disabled={d.busy} type="button" className="btn primary" onClick={()=>decide(id,kind,true)}>{kind==='extra'?'允许本次':'批准本件'}</button></>}
 </div>;
 return <div className="da-panel">
  <div>本轮授权　{v.labels.join('、')} · {v.choice.share?'核准内容可回传':'内容留在接单端'}</div>
  {v.choice.query&&<small>公开查询词　{v.choice.query}</small>}
  {v.choice.compute&&<small>{v.choice.compute.engine} · {visibility[visible.indexOf(v.choice.compute.visibility)]}</small>}
  {p&&j.canStop&&<div className="callout"><strong>申请追加 · {p.label}</strong>
   <p>{p.reason}</p><p>模型将读取新增资源。原回传范围不变，拒绝后可能缺少资料。</p>
   {actions(p.request,'extra',p.until,p.allow)}</div>}
  {v.projects?.map(r=><ProjectReview key={r.id} directJob={job} workspaceId="" r={r} busy={d.busy||!j.canStop&&!r.phase.endsWith('?')} apply={({action,...x})=>void d.run(action,{job,...x})}/>)}
  {v.reports?.map(r=><div key={r.id}>
   <small>{r.name} · {r.size} 字节 · {r.stage?'阶段':'留存'} · {r.sha}</small>
   <button type="button" className="text-link" onClick={async()=>{
    review('');try{show((await read('report',{job,selection:r.id})).body);review(r.id);finish(false);}catch{show('文件不可用或摘要已变更。');}
   }}>核对本机文件</button>
   {reviewed===r.id&&v.choice.compute&&!v.choice.share&&j.canStop&&(!o||o.allow===false||ended(o.until))&&<>
    {!r.stage&&<label><input type="checkbox" checked={final} onChange={e=>finish(e.target.checked)}/>作为最终件，发出后封存</label>}
    <button type="button" className="btn secondary" disabled={d.busy} onClick={()=>{
     if(confirm('已核对原件、权属和摘要，申请只发给原设备及原任务？'))void d.run('offer',{job,selection:r.id,confirmed:true,final});
    }}>申请单件放行</button></>}
  </div>)}
  {preview&&<pre>{preview}</pre>}
  {o&&<div className="callout"><strong>{o.final?'最终件':'阶段件'} · 只发给原设备及原任务</strong>
   <p>{o.file.name} · {o.file.size} 字节 · {o.file.sha}</p>
   {actions(o.request,'file',o.until,o.allow)}
   {!j.task&&o.allow&&!ended(o.until)&&j.canStop&&<button type="button" className="btn primary" disabled={d.busy} onClick={()=>void d.run('release',{job,selection:o.file.id,request:o.request,confirmed:true})}>核对决定并发送</button>}</div>}
  {!!v.history.length&&<details><summary>查看使用与权限记录</summary>{v.history.map((x,i)=><small key={i}>{x}</small>)}</details>}
 </div>;
}
