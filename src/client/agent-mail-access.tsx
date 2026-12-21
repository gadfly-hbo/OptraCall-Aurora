import {emptyPlan,type Approval,type Registration} from '../shared/agent-mail-development.ts';
import {DevelopmentFields,ProjectRegistration,ProjectReview} from './agent-mail-development.tsx';
import {useState} from 'react';
import {type Access,type Compute,type AccessView,type ResourceType,kinds,available,conflict} from '../shared/agent-mail-access.ts';
import {formatWorkspaceTime as time} from './workspace-time.ts';

export type AccessAction={action:'advanceProject';selection:string;phase:string;proof:string;approval:Approval}|{action:'inspectFile'|'sendFile';selection:string;final?:boolean}|{action:'requestFile';selection:string;confirmed:true}
 |{action:'pollFile'|'pollProject';job:string;notice:string}|{action:'decideFile';job:string;notice:string;selection:string;allow:boolean}|{action:'link'|'catalog'|'refreshAccess'}|{action:'addSource';kind:ResourceType;label:string;url:string;project?:Registration}
 |{action:'toggleSource';selection:string}|{action:'decide';selection:string;allow:boolean}|{action:'pollAccess';job:string};
export function AccessDirectory({view:v,mini,busy,apply,workspaceId}:{workspaceId:string;view:AccessView;mini:boolean;busy:boolean;apply:(x:AccessAction)=>void}){
 const [reviewed,review]=useState('');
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
  {mini?<><ResourceRegistration busy={busy} apply={apply}/>
    <button className="btn secondary small" disabled={busy||!c.resources.length} onClick={()=>apply({action:'catalog'})}>发布加密目录</button>
  </>:<div className="am-row">
   <button className="btn secondary small" disabled={busy} onClick={()=>apply({action:'link'})}>请求目录</button>
   <button className="btn secondary small" disabled={busy||!v.requested} onClick={()=>apply({action:'refreshAccess'})}>收取目录</button>
  </div>}
  <p role="status">{v.message}</p>
  {mini&&v.projects?.map(r=><ProjectReview key={r.proof} r={r} busy={busy} apply={apply} workspaceId={workspaceId}/>)}
  {mini&&!!v.reports?.length&&<details><summary>本机报告 · 最近 {v.reports.length} 份</summary>
   {v.reports.map(r=><section key={r.id}><p>{time(r.at)} · {r.stage?'阶段稿':'报告'} · {r.size} 字节</p>
    {r.source&&<p>来源 · {r.source}</p>}<p>{r.name} · SHA-256 {r.sha}</p>
    <button className="text-link" disabled={busy} onClick={()=>preview?.id===r.id?show(undefined):void inspect(r.id)}>{preview?.id===r.id?'收起原文':'在本机核对原文'}</button>
    {preview?.id===r.id&&<pre>{preview.body}</pre>}
     {r.releasable&&<div className="am-row">{[false,true].map(final=><button key={String(final)} className="text-link" disabled={busy} onClick={()=>{review('');apply({action:'inspectFile',selection:r.id,final});}}>核对{final?'最终':'阶段'}成果去向</button>)}</div>}
    {v.releases?.filter(a=>a.report===r.id).map(({offer:q,state})=><div key={q.request} className="callout">
     <strong>仅此{q.final?'最终':'阶段'}文件 · 版本 {q.sequence} · {q.type} · {q.size} 字节</strong>
     <p>私有市场成员可读 · {q.audience} · 有效至 {time(new Date(q.until).toISOString())}</p>
     {state==='preview'?<><label className="checkbox-row"><input type="checkbox" checked={reviewed===q.request} onChange={e=>review(e.target.checked?q.request:'')}/>我已核实文件内容、权属、摘要和接收人。不得发送原件、底稿、日志或未批准内容</label>
      <button className="btn secondary small" disabled={busy||reviewed!==q.request} onClick={()=>apply({action:'requestFile',selection:q.request,confirmed:true})}>申请单件放行</button></>:state==='sent'?'已提交，请对方接收':state==='declined'?'已拒绝，留在本机':
      <button className="btn secondary small" disabled={busy} onClick={()=>apply({action:'sendFile',selection:q.request})}>{state==='sending'?'核实原回执':'核对决定，获准后发送'}</button>}
    </div>)}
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
 const compute=value?.compute,dev=value?.development,project=rows.find(r=>r.project)?.project;
 const defaults:Compute={engine:'python',visibility:'local',local:false};
 const setting=(patch:Partial<Compute>)=>{if(value&&compute)change({...value,compute:{...compute,local:false,...patch}});};
 const panel=<div className="am-access">
  <label className="field">任务模式<select aria-label="任务模式" value={value?.mode??'basic'} onChange={e=>{
   const mode=e.target.value;
   change(mode==='basic'?undefined:{mode:mode==='research'?'research':mode==='analysis'?'analysis':mode==='development'?'development':'custom',...(mode==='development'?{development:emptyPlan}:{}),...(mode==='analysis'?{compute:defaults}:{}),confirmed:true,share:false,query:'',serial:c.serial,resources:[]});
  }}><option value="basic">基础处理</option><option value="research">联网调研</option><option value="analysis">数据分析</option><option value="development">软件开发</option><option value="custom">自定义</option></select></label>
  {value&&<>
   {value.mode==='custom'&&!compute&&<label className="checkbox-row"><input type="checkbox" checked={!!dev} onChange={e=>{
    const {development:_,...rest}=value;change({...rest,resources:[],query:'',...(e.target.checked?{development:emptyPlan}:{})});
   }}/>访问工程仓副本</label>}
   {value.mode==='custom'&&!dev&&<label className="checkbox-row"><input type="checkbox" checked={!!compute} onChange={e=>{
    const {compute:_,...rest}=value;change({...rest,resources:[],query:'',...(e.target.checked?{compute:defaults}:{})});
   }}/>使用隔离终端</label>}
   {compute&&<>
    <div className="am-limits">
     <label className="field">隔离解释器<select aria-label="隔离解释器" value={compute.engine} onChange={e=>setting({engine:e.target.value as Compute['engine']})}>
      <option value="python">Python 3.14</option><option value="node">Node 26</option><option value="shell">Shell</option></select></label>
     <label className="field">模型读取范围<select aria-label="模型读取范围" value={compute.visibility} onChange={e=>setting({visibility:e.target.value as Compute['visibility']})}>
      <option value="local">不含明细或结果</option><option value="aggregate">仅核准门店汇总</option><option value="model">选中原文和计算输出</option></select></label>
    </div>
    <small>独立 Linux · 2 核 / 4 GiB / 临时盘 5 GiB。解释器可启动子进程。无外网、主机命令或新增依赖。</small>
    {compute.visibility==='aggregate'&&<p>门店 A–D 每组至少 10 人。仅提供访客数、首购人数及首购率（百分数保留两位）和合计。同一配对下任一人数与历史相差 1–9 人时暂停披露。</p>}
   </>}
   <strong>本次资源 · 目录 r{c.serial}</strong>
   {!c.resources.length&&<p>请先前往设置 → 外部协作 → 可用资源与权限，收取 Mini 目录。</p>}
   {c.resources.filter(r=>dev?['guest','project'].includes(r.kind):compute?['dataset','privateData','file','folder','guest','output'].includes(r.kind):!['dataset','privateData','guest','project'].includes(r.kind)).map(r=><label key={r.id} className="checkbox-row"><input type="checkbox"
    disabled={!r.enabled||!!dev&&rows.some(x=>x.kind===r.kind&&x.id!==r.id)||value.mode==='research'&&['file','folder'].includes(r.kind)||r.kind==='output'&&rows.some(x=>x.kind==='output'&&x.id!==r.id)}
    checked={value.resources.includes(r.id)} onChange={e=>{
     const resources=e.target.checked?[...value.resources,r.id]:value.resources.filter(x=>x!==r.id);
     const base=c.resources.find(x=>resources.includes(x.id)&&x.project)?.project?.base??'';
     change({...value,...(dev?{development:{...emptyPlan,base}}:{}),...(compute?{compute:{...compute,local:false}}:{}),resources,query:c.resources.some(x=>resources.includes(x.id)&&['mdn','wiki'].includes(x.kind))?value.query:''});
    }}/>{r.label} · {kinds[r.kind]}{r.enabled?'':'（已停用）'}</label>)}
   {dev&&project&&<DevelopmentFields p={project} d={dev} change={development=>change({...value,development})}/>}
   {search&&<label className="field">公开查询词<input aria-label="公开查询词" maxLength={100} value={value.query} onChange={e=>change({...value,query:e.target.value})}/></label>}
   {compute&&<label className="checkbox-row"><input type="checkbox" checked={compute.local} onChange={e=>setting({local:e.target.checked})}/>允许本轮在隔离环境计算，只读所选 CSV</label>}
   {compute&&compute.visibility!=='aggregate'&&<small>成果留在 Mini，脚本产物须逐件核对并另行放行。</small>}
   <label className="checkbox-row"><input type="checkbox" disabled={!!compute&&compute.visibility!=='aggregate'} checked={value.share} onChange={e=>change({...value,share:e.target.checked},true)}/>允许回传核准成果至私有市场{dev?'（仅工程摘要、提交与获准链接，配对邮箱另收加密进展）':compute?'（仅固定汇总 CSV）':''}</label>
   {issue&&<p role="alert">{issue}</p>}
   <small>只发提醒不授予工具权限。</small>
  </>}
 </div>;
 const summary=value&&<div className="am-access-summary">
  <p>允许操作　{rows.map(r=>r.label+'（'+kinds[r.kind]+'）').join('、')||'尚未选择'}</p>
  <p>模型可见　{tool==='codex'?'Codex':'Qoder'} 可读说明书、随单材料{dev?(dev.model?'、上述工程范围和检查输出':'，尚未授权工程读取'):compute?(compute.visibility==='model'?'、选定 CSV 原文与脚本输出':compute.visibility==='aggregate'?'与核准汇总，不含原始行':'，不含本机数据或输出'):'和授权正文'}。{search?'检索仅发送「'+value.query+'」。':''}</p>
  {dev&&project&&<p>工程仓　{project.repo} #{project.issue} · {project.base} · {dev.pr?'提交、推送、审核后开 PR':dev.push?'提交并推送':dev.commit?'本地提交':dev.edit?'独立补丁':'只读'}。不合并、不部署。</p>}
  {compute&&<p>隔离计算　{compute.engine} · 无外网 · {compute.visibility==='model'?'脚本文件须另审。':'脚本文件仅留 Mini。'}{compute.visibility==='aggregate'?'回传时附固定汇总表。':''}</p>}
  <p>私有市场　成员可读说明书、选材与状态。{value.share?'允许回传核准的成果。':'报告只留在 Mini。'}</p>
  <p>写入与限制　仅在独立目录或所选位置新建，不覆盖原件，不执行主机命令。</p>
 </div>;
 return {reset:()=>save(undefined),revokeShare,issue,value,panel,summary};
}

export function ResourceRegistration({busy,apply}:{busy:boolean;apply:(x:AccessAction)=>void}){
 const [kind,setKind]=useState<ResourceType>('mdn'),[label,rename]=useState(''),[url,type]=useState('');
 return <><div className="am-limits">
   <label className="field">本机资源<select value={kind} onChange={e=>setKind(e.target.value as ResourceType)}>
    {Object.entries(kinds).map(([k,name])=><option key={k} value={k}>{name}</option>)}</select></label>
   <label className="field">资源别名<input maxLength={40} value={label} onChange={e=>rename(e.target.value)}/></label></div>
   {kind==='project'&&<ProjectRegistration label={label} busy={busy} apply={apply}/>}
   {kind==='guest'&&<p>按单启动独立 Linux，2 核、4 GiB 内存、5 GiB 临时盘。无外网或个人挂载。未安装或校验失败时无法登记。</p>}
   {['dataset','privateData'].includes(kind)&&<p>选择一份不超过 100 KB 的 UTF-8 CSV。明细只在 Mini 计算。{kind==='dataset'?'可按单释放门店 A–D 汇总，每组至少 10 名访客。字段固定为 store,purchased，每行一人，首购值 0 或 1。':'模型和市场均看不到计算结果。'}</p>}
   {kind==='web'&&<label className="field">公开 HTTPS 网址<input type="url" value={url} onChange={e=>type(e.target.value)}/></label>}
   {['folder','file','output'].includes(kind)&&<p>登记时在 Mini 选择专用位置。输入仅支持每份最多 100 KB 的文本，目录至多 20 份。只登记允许所选模型读取的内容。禁止密钥、个人目录或业务原件。</p>}
   <div className="am-row">{kind!=='project'&&<button className="btn secondary small" disabled={busy||!label.trim()||kind==='web'&&!url.trim()}
    onClick={()=>apply({action:'addSource',kind,label:label.trim(),url:url.trim()})}>登记资源</button>}
</div>
 </>;
}
