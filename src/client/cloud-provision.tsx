import {uiText,uiLabel} from './language.ts';
import {useContext} from 'react';
import {WritingContext} from './six-writing.tsx';
import {useState} from 'react';
import {Dialog} from './ui.tsx';
import {KnowledgeDialogPortal} from './knowledge-sources.tsx';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import {scopeLabel,phaseLabel,useProvision,pending,cloudSummary,type ProvisionController} from './provision-api.ts';
import {Publish,Withdraw,resourceLabel} from './provision-form.tsx';
import type {Publication,ProvisionOperation,Access} from '../shared/cloud-knowledge.ts';

function Feedback({c}:{c:ProvisionController}){
 return <>{c.error&&<p className="callout warning" role="alert">{uiLabel(c.error)} <button className="text-link" onClick={()=>{c.clearFeedback();void c.load();}}>{uiText("重新读取")}</button></p>}
  <span role="status">{c.busy?uiText('正在核对…'):uiLabel(c.notice)}</span></>;
}
function Refresh({c}:{c:ProvisionController}){
 return <button className="btn secondary small" disabled={!c.view?.verified||c.busy} onClick={()=>void c.sync()}>{uiText("刷新云端记录")}</button>;
}
function Summary({c}:{c:ProvisionController}){
 const v=c.view,d=v?.catalogue;
 if(!v)return <p>{uiText("提供记录待读取")}</p>;
 const outstanding=v.operations.filter(pending);
 return <p>{d?d.identity.account+' / '+d.identity.space+uiText(' · 上次同步 ')+time(d.checkedAt):v.route?v.verified?uiText('尚未同步，请刷新云端记录。'):uiText('连接未核实或已失权，请到设置重新校验。'):uiText('请在设置中配置知识云连接。')}
  {d&&(c.error||v.stale?uiText(' · 上次快照，当前权限待核对'):' · '+d.publications.filter(p=>p.active.length).length+uiText(' 次提供有效'))}
  {uiText(' · 待处理 ')+outstanding.length+uiText(' 项，涉及 ')+new Set(outstanding.map(o=>o.assetId)).size+uiText(' 份知识')}
  {v.operations.some(o=>o.phase==='failed')&&uiText(' · 已拒绝 ')+v.operations.filter(o=>o.phase==='failed').length+uiText(' 项')}</p>;
}
function Terms({access:a}:{access:Access}){
 return <><p>{resourceLabel(a)} · {a.expiresAt?uiText('到期 ')+time(a.expiresAt):uiText('未设到期')}</p>{a.note&&<p>{uiText("范围说明 · ")}{a.note}</p>}</>;
}
function Instance({p,c,withdraw}:{p:Publication;c:ProvisionController;withdraw():void}){
 const v=c.view!,d=v.catalogue!,stale=v.stale||!!c.error;
 const op=v.operations.find(o=>o.operationId===p.id);
 const canIndex=op?.phase==='confirmed'&&v.route===op.route&&p.active.length>0&&!stale;
 const state=!p.active.length?p.withdrawn.length===p.access.subjects.length?'已撤回':'已到期':p.withdrawn.length?'部分授权有效':'已激活';
 return <article className="pk-row">
  <strong>{p.name} · v{p.version} · {uiLabel(scopeLabel[p.scope])}</strong> <span className="badge">{stale?uiText('上次记录 · '):''}{state}</span>
  <p>{time(p.at)}{uiText(" · 索引")}{p.index==='pending'?uiText('待构建'):p.index==='ready'?uiText('就绪'):uiText('已停用')}</p>
  <p>{stale?uiText('上次同步 · '):''}{p.access.subjects.map(s=>(d.subjects.find(a=>a.id===s)?.name??s)+'（'+s+'）'+(p.active.includes(s)?'获准':p.withdrawn.includes(s)?'已撤权':'已到期')).join('、')}</p>
  <Terms access={p.access}/>
  <p>{uiText("外部实际访问 · 未收到读取凭证。获准与预览不计为外部读取。")}</p>
  <details><summary>{uiText("准确发布记录")}</summary>{uiText("发布 ")}{p.id}<br/>{uiText("操作者标识 ")}{p.actorId}<br/>{uiText("本地版指纹 ")}{p.fingerprint}<br/>{uiText("提供内容指纹 ")}{p.digest}</details>
  <div className="pk-actions">{!!p.active.length&&<button className="btn secondary small" disabled={c.busy||!c.view?.verified} onClick={withdraw}>{uiText("撤回")}</button>}
  {canIndex&&<button className="text-link" disabled={c.busy} onClick={()=>void c.run([{action:'index',operationId:p.id}],'已核对派生索引')}>{p.index==='ready'?uiText('重建'):uiText('构建')}{uiText("语义索引")}</button>}</div>
 </article>;
}
const canContinue=(o:ProvisionOperation)=>['queued','blocked','retry','unknown'].includes(o.phase);
function Operation({op,c}:{op:ProvisionOperation;c:ProvisionController}){
 const {operationId,phase,selection:s,receipt:r}=op;
 const v=c.view!,same=v.route===op.route,running=v.inFlight.includes(operationId);
 const retry=()=>void c.run([{action:'continue',operationId}]);
 return <article className="pk-row" id={'provision-'+operationId}>
  <strong>{op.name} · {s.action==='publish'?uiText('发布 v')+s.version+' · '+scopeLabel[s.scope]:uiText('撤回 · ')+(s.target.kind==='version'?'v'+s.target.version:uiLabel(({asset:'全部版本',publication:'单次发布',grant:'指定主体'})[s.target.kind]))}</strong>
  {' '}<span className="badge">{running?uiText('处理中'):phaseLabel[phase]}</span>
  <p>{op.destination}</p>
  {s.action==='publish'&&<a className="text-link" href={'/knowledge?asset='+op.assetId+'&version='+s.version} target="_blank" rel="noopener noreferrer">{uiText("查看本地准确版（新窗口）")}</a>}
  {s.action==='publish'?<><p>{uiText("授权主体 · ")}{s.access.subjects.join('、')}</p><Terms access={s.access}/>{s.excerpt&&<details><summary>{uiText("原节选")}</summary><pre>{s.excerpt}</pre></details>}</>:
   s.expected.map(e=><p key={e.id}>{uiText("发布 ")}{e.id} · {e.subjects.join('、')}</p>)}
  <p>{time(r?.at??op.updatedAt)} · {r?uiText('云端回执'):op.reason||phaseLabel[phase]}</p>
  {!same&&pending(op)&&<p>{uiText("请回到原连接核对。")}</p>}
  {phase==='failed'&&<p>{uiText("请重新核实资格和范围，再明确新操作。")}</p>}
  <details><summary>{uiText("原操作与回执")}</summary>{uiText("操作 ")}{operationId}<br/>{uiText("操作者 ")}{op.actorId}<br/>{uiText("创建 ")}{time(op.queuedAt)}<br/>{uiText("摘要 ")}{op.digest}
   {op.dependency&&<p>{uiText("前序 ")}{op.dependency}</p>}{r&&<p>{uiText("回执序号 ")}{r.sequence}{uiText(" · 涉及发布 ")}{r.affected.join('、')}</p>}</details>
  <div className="pk-actions">
   {same&&canContinue(op)&&<button className="btn secondary small" disabled={running||c.busy||!v.verified} onClick={retry}>{phase==='unknown'?uiText('查询原操作'):phase==='retry'?uiText('核对并重试原请求'):uiText('核对并继续')}</button>}
   {['queued','blocked'].includes(phase)&&<button className="text-link" disabled={running||c.busy} onClick={()=>void c.run([{action:'cancel',route:op.route,operationId}])}>{uiText("取消未发意图")}</button>}
  </div>
 </article>;
}
function History({c,asset,close,focus}:{c:ProvisionController;asset?:string|undefined;close():void;focus?:string|undefined}){
 const compact=!!useContext(WritingContext);
 const [withdraw,set]=useState<Publication>(),[filter,choose]=useState(''),[name,search]=useState(''),[count,more]=useState(10);
 const v=c.view!,rows=v.catalogue?.publications??[];
 const matches=(p:{assetId:string;name:string})=>(!asset||asset===p.assetId)&&p.name.includes(name.trim());
 const ops=v.operations.filter(o=>matches(o)&&(!focus||o.operationId===focus)&&(!filter||(filter==='pending'?pending(o):filter===o.phase)));
 const instances=rows.filter(p=>matches(p)&&(!focus||p.id===focus||ops.some(o=>o.route===v.route&&o.assetId===p.assetId&&(o.receipt?.affected.includes(p.id)||o.selection.action==='withdraw'&&o.selection.expected.some(e=>e.id===p.id)))));
 const batch=ops.filter(o=>v.route===o.route&&!v.inFlight.includes(o.operationId)&&canContinue(o)).reverse();
 const [report,show]=useState('');
 async function runBatch(){
  const result=await c.run(batch.map(o=>({action:'continue',operationId:o.operationId})));
  const states=batch.map(o=>result?.operations.find(p=>p.operationId===o.operationId)?.phase);
  show(Object.entries(phaseLabel).map(([key,label])=>label+' '+states.filter(x=>x===key).length).join(' · ')+' · 未读 '+states.filter(x=>!x).length);
 }
 return <KnowledgeDialogPortal><Dialog drawer={!compact} isolateCancel className={compact?'knowledge-reader sk-history':'knowledge-reader'} title={compact?uiText('授权记录'):uiText('云端提供 · 操作与回执')} onClose={close}>
  <div className="dialog-body knowledge-reader-body pk-list">
   {!compact?<><h3>{uiText("提供与同步记录")}</h3><Summary c={c}/></>:!v.verified&&<p role="status">{uiText("本机未连接，保留上次记录。撤回须重新核实原连接。")}</p>}<Refresh c={c}/><Feedback c={c}/>
   <details open={!compact}><summary>{uiText("筛选与范围")}</summary><p>{uiText("仅管理明确申请的知识范围。服务确认发布及授权后，外部读取、实际接收和采用仍需分别核对。")}</p>
   {!focus&&<div className="knowledge-field-grid">
    <label className="field"><span>{uiText("知识名称")}</span><input value={name} onChange={e=>{search(e.target.value);more(10);}}/></label>
    <label className="field"><span>{uiText("操作阶段")}</span><select value={filter} onChange={e=>{choose(e.target.value);more(10);}}>
     <option value="">{uiText("所有操作")}</option><option value="pending">{uiText("待处理")}</option>
     {Object.entries(phaseLabel).map(([key,label])=><option key={key} value={key}>{uiLabel(label)}</option>)}</select></label>
   </div>}
   </details>
   {compact&&ops.filter(pending).map(op=><Operation key={op.operationId} op={op} c={c}/>)}
   <h3>{uiText("云端发布与授权")}</h3>
   {focus&&!ops.length&&<p role="alert">{uiText("原操作暂不可读，请核对当前工作空间和身份。")}</p>}
   {!v.catalogue?<p>{uiText("尚未核对云端记录。")}</p>:!instances.length?<p>{uiText("上次同步未找到相应发布。")}</p>:instances.slice(0,count).map(p=>
    <Instance p={p} c={c} key={p.id} withdraw={()=>{c.clearFeedback();set(p);}}/>)}
   <details open={!compact||!!focus}><summary>{uiText("本地操作 · ")}{ops.length}{uiText(" 项")}</summary>
   {batch.length>1&&<button type="button" disabled={!v.verified||c.busy} className="btn secondary small" onClick={()=>void runBatch()}>{uiText("批量核对并继续（")}{batch.length}）</button>}
   {report&&<p role="status">{report}</p>}
   {ops.filter(op=>!compact||!pending(op)).slice(0,count).map(op=><Operation key={op.operationId} op={op} c={c}/>)}
   </details>
   {Math.max(ops.length,instances.length)>count&&<button className="text-link" onClick={()=>more(n=>n+10)}>{uiText("更早记录")}</button>}
  </div>
 </Dialog>{withdraw&&v.catalogue&&<Withdraw c={c} asset={withdraw.assetId} row={withdraw} close={()=>{c.clearFeedback();set(undefined);}} done={()=>set(undefined)}/>}</KnowledgeDialogPortal>;
}
export function ProvisionBar({c,asset,focus}:{c:ProvisionController;asset?:string|undefined;focus?:string|undefined}){
 const [open,toggle]=useState(!!focus);
 return <div className="pk-bar">
  <Summary c={c}/><div className="pk-actions">
   <button className="text-link" disabled={!c.view} onClick={()=>toggle(true)}>{uiText("查看提供与同步记录")}</button>
   <Refresh c={c}/><Feedback c={c}/>
  </div>
  {open&&c.view&&<History c={c} asset={asset} focus={focus} close={()=>toggle(false)}/>}
 </div>;
}
export function FailedOperation({c,id,enabled}:{c:ProvisionController;id:string;enabled:boolean}){
 const op=c.view?.operations.find(o=>o.phase==='failed'&&o.assetId===id);
 if(!op)return null;
 return <><small>{op.selection.action==='publish'?uiText('发布 v')+op.selection.version:uiText('撤回')} · {op.reason}</small>
  {op.selection.action==='publish'&&op.route===c.view?.route?
   <PublishButton id={id} c={c} enabled={enabled} version={op.selection.version} label={uiText("重新准备发布")}/>:
   <small>{uiText("请在原连接的提供记录中重新核对当前范围。")}</small>}</>;
}
export function ProvisionVersions({c,id}:{c:ProvisionController;id:string}){
 const v=c.view;
 if(!v?.catalogue||c.error||v.stale)return null;
 const rows=v.catalogue.publications.filter(p=>p.assetId===id&&p.active.length);
 const versions=new Set(rows.map(p=>p.version));
 if(!versions.size)return null;
 const labels=[...new Set(rows.map(p=>'v'+p.version+' · '+scopeLabel[p.scope]))];
 if(versions.size===1)return <small>{labels.join('、')}</small>;
 return <details><summary>{versions.size}{uiText(" 个有效版本")}</summary>{labels.map(s=><small key={s}>{s}</small>)}</details>;
}
export function PublishButton({c,id,version,enabled,label='发布'}:{c:ProvisionController;id:string;version:number;enabled:boolean;label?:string}){
 const [open,set]=useState(false);
 return <><button className="btn secondary small" disabled={!enabled||!c.view?.catalogue||c.busy}
  title={c.view?.catalogue?uiText('核对准确版本及授权范围'):uiText('请先核实知识云连接并刷新云端记录')} onClick={()=>{c.clearFeedback();set(true);}}>{uiLabel(label)}</button>
  {open&&c.view?.catalogue&&<Publish c={c} asset={id} version={version} close={()=>{c.clearFeedback();set(false);}} done={()=>set(false)}/>}</>;
}
export function ReaderProvision({w,id,n,enabled=false}:{w:string;id:string;n?:number;enabled?:boolean}){
 const c=useProvision(w);
 return <section className="knowledge-local-note"><strong>{uiText(cloudSummary(c,id,n))}</strong>
  {n&&<PublishButton c={c} id={id} version={n} enabled={enabled} label={uiText("发布这一版")}/>}
  <ProvisionBar c={c} asset={id}/>
 </section>;
}
