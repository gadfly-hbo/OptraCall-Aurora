import {useState} from 'react';
import {levels,type Development,type Project,type ProjectReceipt,type Registration,type Level} from '../shared/agent-mail-development.ts';
import type {AccessAction} from './agent-mail-access.tsx';

type Props={busy:boolean;apply:(x:AccessAction)=>void};
const limits={read:'只读',patch:'独立补丁',commit:'本地提交',push:'任务分支',pr:'审核后开 PR'};
export function ProjectRegistration({busy,apply,label}:{label:string}&Props){
 const [input,set]=useState({repo:'',issue:'',ref:'main',scope:'',write:'',max:'read' as Level});
 const paths=(s:string)=>s.split(/[,，\n]/).map(x=>x.trim()).filter(Boolean);
 const project:Registration={repo:input.repo.trim(),issue:Number(input.issue),ref:input.ref.trim(),scope:paths(input.scope),
  write:input.max==='read'?[]:paths(input.write),max:input.max};
 return <>
  <p>只登记本人单成员私有 GitHub 仓。固定 main 或完整提交，按工单分别登记。只支持 Python 标准库、同一目录的 unittest 和既有文件。</p>
  <div className="am-limits">
   <label className="field">工程仓库<input placeholder="owner/repo" value={input.repo} onChange={e=>set({...input,repo:e.target.value})}/></label>
   <label className="field">工程 Issue 编号<input inputMode="numeric" value={input.issue} onChange={e=>set({...input,issue:e.target.value})}/></label>
   <label className="field">基准提交<input value={input.ref} onChange={e=>set({...input,ref:e.target.value})}/></label>
   <label className="field">最高工程权限<select value={input.max} onChange={e=>set({...input,write:'',max:e.target.value as Level})}>
    {levels.map(k=><option key={k} value={k}>{limits[k]}</option>)}</select></label>
  </div>
  <label className="field">允许读取的文件，每行一个<textarea placeholder={'src/orders/filter.py\ntests/orders/test_filter.py'} value={input.scope} onChange={e=>set({...input,scope:e.target.value})}/></label>
  {input.max!=='read'&&<label className="field">其中允许修改的文件，每行一个<textarea value={input.write} onChange={e=>set({...input,write:e.target.value})}/></label>}
  <p>另读取 AGENTS.md 与 SPEC.md。只在 aurora/ 下新建独占分支。推送可能触发 CI，仅允许已核验的免费额度和工作流。请先确认规则和文件无密钥。</p>
  <button className="btn secondary small" disabled={busy||!label||!project.repo||!project.issue||!project.scope.length}
   onClick={()=>apply({action:'addSource',kind:'project',label:label.trim(),url:'',project})}>核对并登记工程仓</button>
 </>;
}
export function ProjectSummary({p}:{p:Project}){
 return <div><p>{p.repo} #{p.issue} · 仓库 {p.repository} · 责任人 @{p.repo.split('/')[0]} · 账号 {p.owner}</p>
  <p>基准 {p.base}</p><p>可读　AGENTS.md、SPEC.md、{p.scope.join('、')}</p>
  <p>可改上限　{p.write.join('、')||'无'} · {limits[p.max]} · aurora/ 独占分支</p></div>;
}
export function DevelopmentFields({p,d,change}:{p:Project;d:Development;change:(v:Development)=>void}){
 const max=levels.indexOf(p.max);
 const box=(k:keyof Omit<Development,'base'>,name:string,enabled:boolean)=>{
  return <label className="checkbox-row"><input type="checkbox" disabled={!enabled} checked={d[k]} onChange={e=>{
   const next={...d,[k]:e.target.checked};
   if(!next.model)next.edit=false;
   if(!next.edit){next.native=false;next.commit=false;}
   if(!next.commit)next.push=false;
   if(!next.push)next.pr=false;
   change(next);
  }}/>{name}</label>;
 };
 return <>
  <ProjectSummary p={p}/>
  <p>隔离 Linux · Python 3.14 · 2 核 / 4 GiB / 5 GiB。仅运行离线编译和单元测试，不切换主仓。</p>
  {box('model','允许所选模型读取工程范围、规则与检查输出',true)}
  {box('edit','修改独立副本',d.model&&max>=1)}
  {box('native','要求独立 macOS 验证回执',d.edit)}
  {box('commit','提交本地任务分支',d.edit&&max>=2)}
  {box('push','推送指定任务分支',d.commit&&max>=3)}
  {box('pr','通过项目门禁后创建 PR',d.push&&max>=4&&p.ci)}
  <small>修改后在 Mini 按候选复核。推送会向工程仓公开修改，可能消耗 CI 额度。不合并、不部署。</small>
 </>;
}

export function ProjectReview({r,busy,apply,workspaceId,directJob}:{directJob?:string;r:ProjectReceipt;workspaceId:string}&Props){
 const [reviewer,author]=useState(''),[evidence,set]=useState(''),[native,setNative]=useState(''),[ui,setUI]=useState(''),[confirmed,confirm]=useState(false);
 const [detail,show]=useState('');
 async function read(){
  try{
   const response=await fetch(directJob?'/api/my-devices':'/api/agent-mail/device',{method:'POST',headers:{'content-type':'application/json','x-aurora-request':'1'},
    body:JSON.stringify({action:'projectDetail',job:directJob,workspaceId,operationId:crypto.randomUUID(),selection:r.id,proof:r.proof})});
   if(!response.ok)throw Error();
   const x=await response.json();show(x.body);
  }catch{show('无法读取原候选。请核对本机记录。');}
 }
 const first=r.phase==='prepared';
 return <details>
  <summary>工程候选 · {r.project.repo} #{r.project.issue} · {r.tool}</summary>
  <ProjectSummary p={r.project}/>
  <p>{r.message}</p><p>候选 {r.proof} · 分支 {r.branch}</p>
  <p>Linux 编译与测试 · {r.checks.join(' → ')}</p>
  <p>{r.plan.native?'须核独立 macOS 依据':'未要求 macOS 验证'} · {r.plan.pr?'推送、核 CI、开草稿 PR':r.plan.push?'提交并推送':r.plan.commit?'仅提交':r.plan.edit?'本机补丁':'只读'} · {r.share?'允许回传摘要与工程链接':'仅留本机'}</p>
  {r.commit&&<p>提交 {r.commit}</p>}
  {r.ci&&<p>CI {r.ci}</p>}{r.pr&&<p>PR {r.pr}</p>}
  <button className="text-link" onClick={()=>detail?show(''):void read()}>{detail?'收起记录':'核对原始差异、文件清单与检查'}</button>
  {detail&&<pre>{detail}</pre>}
  {first&&<>
   <p>由可信维护者核对上方候选及独立依据。禁止任务作者自审，缺项须先补齐。这里只记录核实结果。</p>
   <label className="field">非作者复核人<input value={reviewer} onChange={e=>{confirm(false);author(e.target.value);}}/></label>
   <label className="field">通过的复核记录引用<input value={evidence} onChange={e=>{confirm(false);set(e.target.value);}}/></label>
   <label className="field">截图确认依据或不适用<input placeholder="confirmed:依据 或 not-applicable" value={ui} onChange={e=>{confirm(false);setUI(e.target.value);}}/></label>
   {r.plan.native&&<label className="field">独立 macOS 通过回执<input value={native} onChange={e=>{confirm(false);setNative(e.target.value);}}/></label>}
   <label className="checkbox-row"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>已对照候选逐项核实依据、权限与剩余额度，按本单授权办理</label>
  </>}
  {r.phase!=='done'&&<button className="btn secondary small" disabled={busy||first&&(!confirmed||!reviewer||!evidence||!ui||r.plan.native&&!native)}
   onClick={()=>apply({action:'advanceProject',selection:r.id,proof:r.proof,phase:r.phase,approval:{proof:r.proof,confirmed,reviewer,evidence,ui,native}})}>
   {first?'记录复核并继续':r.phase.endsWith('?')?'核实原请求':'核对门禁并继续'}</button>}
 </details>;
}
