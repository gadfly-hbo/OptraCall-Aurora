import {useState} from 'react';
import {type Access,type AccessView,type ResourceType,kinds,available,conflict} from '../shared/agent-mail-access.ts';
import {formatWorkspaceTime as time} from './workspace-time.ts';

export type AccessAction={action:'link'|'catalog'|'refreshAccess'}|{action:'addSource';kind:ResourceType;label:string;url:string}
 |{action:'toggleSource';selection:string}|{action:'decide';selection:string;allow:boolean}|{action:'pollAccess';job:string};
export function AccessDirectory({view:v,mini,busy,apply,workspaceId}:{workspaceId:string;view:AccessView;mini:boolean;busy:boolean;apply:(x:AccessAction)=>void}){
 const [kind,setKind]=useState<ResourceType>('mdn'),[label,rename]=useState(''),[url,type]=useState('');
 const [preview,show]=useState<{id:string;body:string}>();
 async function inspect(id:string){
  show({id,body:'正在核对原件…'});
  try{
   const response=await fetch('/api/agent-mail/device',{method:'POST',headers:{'content-type':'application/json','x-aurora-request':'1'},
    body:JSON.stringify({action:'report',workspaceId,operationId:crypto.randomUUID(),selection:id})});
   const value=await response.json();
   if(!response.ok||typeof value.body!=='string')throw Error();
   show(p=>p?.id===id?{id,body:value.body}:p);
  }catch{show(p=>p?.id===id?{id,body:'原件已变化或不可读，请核对本机目录。'}:p);}
 }
 const c=v.catalog;
 return <details className="am-access"><summary>可用资源与权限 · {c.resources.filter(x=>x.enabled).length} 项可用</summary>
  <p>只向配对端提供加密目录，别名请勿包含隐私。更换账号、启停工具或更新目录后须重新发布并授权。{mini?'先请 MacBook 请求目录，再在本机发布。':'先请求，再由接单端发布，最后收取。'}</p>
  <p>目录 r{c.serial} · {c.at?time(new Date(c.at).toISOString())+' · 有效 24 小时':'尚未同步'}</p>
  {c.resources.map(r=><div className="am-row" key={r.id}><span>{r.label} · {kinds[r.kind]} · {r.enabled?'可用':'已停用'}</span>
   {mini&&<button className="text-link" disabled={busy} onClick={()=>apply({action:'toggleSource',selection:r.id})}>{r.enabled?'停用':'启用'}</button>}</div>)}
  {mini?<><div className="am-limits">
   <label className="field">本机资源<select value={kind} onChange={e=>setKind(e.target.value as ResourceType)}>
    {Object.entries(kinds).map(([k,name])=><option key={k} value={k}>{name}</option>)}</select></label>
   <label className="field">资源别名<input maxLength={40} value={label} onChange={e=>rename(e.target.value)}/></label></div>
   {kind==='web'&&<label className="field">公开 HTTPS 网址<input type="url" value={url} onChange={e=>type(e.target.value)}/></label>}
   {['folder','file','output'].includes(kind)&&<p>登记时在 Mini 选择专用位置。输入仅支持每份最多 100 KB 的文本，目录至多 20 份。只登记允许所选模型读取的内容。禁止密钥、个人目录或业务原件。</p>}
   <div className="am-row"><button className="btn secondary small" disabled={busy||!label.trim()||kind==='web'&&!url.trim()}
    onClick={()=>apply({action:'addSource',kind,label:label.trim(),url:url.trim()})}>登记资源</button>
    <button className="btn secondary small" disabled={busy||!c.resources.length} onClick={()=>apply({action:'catalog'})}>发布加密目录</button></div>
  </>:<div className="am-row">
   <button className="btn secondary small" disabled={busy} onClick={()=>apply({action:'link'})}>请求目录</button>
   <button className="btn secondary small" disabled={busy||!v.requested} onClick={()=>apply({action:'refreshAccess'})}>收取目录</button>
  </div>}
  <p role="status">{v.message}</p>
  {mini&&!!v.reports?.length&&<details><summary>本机报告 · 最近 {v.reports.length} 份</summary>
   {v.reports.map(r=><section key={r.id}><p>{time(r.at)} · {r.stage?'阶段稿':'报告'} · {r.size} 字节</p>
    <p>{r.name} · SHA-256 {r.sha}</p>
    <button className="text-link" disabled={busy} onClick={()=>preview?.id===r.id?show(undefined):void inspect(r.id)}>{preview?.id===r.id?'收起原文':'在本机核对原文'}</button>
    {preview?.id===r.id&&<pre>{preview.body}</pre>}
   </section>)}
  </details>}
  {!!v.history.length&&<details><summary>近期权限记录</summary>{v.history.map((e,i)=><p key={i}>{e}</p>)}</details>}
 </details>;
}
export function usePermissions(v:AccessView|undefined,tool:string|undefined,revoke:()=>void,initial?:Access){
 const [value,save]=useState<Access|undefined>(initial);
 function change(next?:Access,sharing=false){save(next&&!sharing?{...next,share:false}:next);revoke();}
 const revokeShare=()=>save(old=>old?.share?{...old,share:false}:old);
 if(!v||!tool)return {revokeShare,summary:null,reset:()=>save(undefined),issue:value?'权限目录暂不可用。':'',value,panel:null};
 const c=v.catalog;
 const rows=value?available(c,value):[],search=rows.some(x=>x.kind==='mdn'||x.kind==='wiki');
 const issue=value?conflict(c,value,tool):'';
 const panel=<div className="am-access">
  <label className="field">任务模式<select aria-label="任务模式" value={value?.mode??'basic'} onChange={e=>{
   const mode=e.target.value;
   change(mode==='basic'?undefined:{mode:mode==='research'?'research':'custom',confirmed:true,share:false,query:'',serial:c.serial,resources:[]});
  }}><option value="basic">基础处理</option><option value="research">联网调研</option><option disabled>数据分析 · v0.6 开放</option><option disabled>软件开发 · v0.7 开放</option><option value="custom">自定义</option></select></label>
  {value&&<>
   <strong>本次资源 · 目录 r{c.serial}</strong>
   {!c.resources.length&&<p>请先前往设置 → 外部协作 → 可用资源与权限，收取 Mini 目录。</p>}
   {c.resources.map(r=><label key={r.id} className="checkbox-row"><input type="checkbox"
    disabled={!r.enabled||value.mode==='research'&&['file','folder'].includes(r.kind)||r.kind==='output'&&rows.some(x=>x.kind==='output'&&x.id!==r.id)}
    checked={value.resources.includes(r.id)} onChange={e=>{
     const resources=e.target.checked?[...value.resources,r.id]:value.resources.filter(x=>x!==r.id);
     change({...value,resources,query:c.resources.some(x=>resources.includes(x.id)&&['mdn','wiki'].includes(x.kind))?value.query:''});
    }}/>{r.label} · {kinds[r.kind]}{r.enabled?'':'（已停用）'}</label>)}
   {search&&<label className="field">公开查询词<input aria-label="公开查询词" maxLength={100} value={value.query} onChange={e=>change({...value,query:e.target.value})}/></label>}
   <label className="checkbox-row"><input type="checkbox" checked={value.share} onChange={e=>change({...value,share:e.target.checked},true)}/>允许回传核准成果至私有市场</label>
   {issue&&<p role="alert">{issue}</p>}
   <small>只发提醒不授予工具权限。</small>
  </>}
 </div>;
 const summary=value&&<div className="am-access-summary">
  <p>允许操作　{rows.map(r=>r.label+'（'+kinds[r.kind]+'）').join('、')||'尚未选择'}</p>
  <p>模型可见　{tool==='codex'?'Codex':'Qoder'} 可读说明书、随单材料和授权正文。{search?'检索仅发送「'+value.query+'」。':''}</p>
  <p>私有市场　成员可读说明书、选材与状态。{value.share?'允许回传报告，可能包含选中来源的内容。':'报告只留在 Mini。'}</p>
  <p>写入与限制　仅在独立目录或所选位置新建，不覆盖原件，不执行主机命令。</p>
 </div>;
 return {reset:()=>save(undefined),revokeShare,issue,value,panel,summary};
}
