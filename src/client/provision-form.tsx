import {uiText,uiLabel} from './language.ts';
import {useContext} from 'react';
import {WritingContext} from './six-writing.tsx';
import {useEffect,useState,type ReactNode} from 'react';
import {Dialog} from './ui.tsx';
import {KnowledgeDialogPortal} from './knowledge-sources.tsx';
import {createKnowledgeClient} from './knowledge-api.ts';
import {createTaskClient} from './task-api.ts';
import {createCollaborationClient} from './collaboration-api.ts';
import {scopeLabel,type ProvisionController} from './provision-api.ts';
import type {KnowledgeVersion} from '../shared/knowledge-contracts.ts';
import {createMaterialsClient} from './material-api.ts';
import type {MaterialUsage} from '../shared/material-contracts.ts';
import {affected,affects,type Access,type ReleasedItem,type Subject,type Withdrawal,type Publication,type Selection} from '../shared/cloud-knowledge.ts';
import {formatWorkspaceTime as time} from './workspace-time.ts';

const api=createKnowledgeClient();
interface Props{c:ProvisionController;asset:string;close():void;done():void}
function Subjects({items,value,change}:{items:Subject[];value:string[];change:(ids:string[])=>void}){
 return <div className="pk-people">{items.map(s=><label key={s.id}>
  <input type="checkbox" checked={value.includes(s.id)} onChange={e=>change(e.target.checked?[...value,s.id]:value.filter(id=>id!==s.id))}/>
  <span><strong>{s.name}</strong><small>{s.kind==='application'?uiText('调用应用'):uiText('协作者')} · {s.id}</small></span>
 </label>)}</div>;
}
function Form({c,asset,title,description,selection,close,done,children}:Props&{title:string;description:string;selection:Selection|null;children:ReactNode}){
 const [operation]=useState(()=>crypto.randomUUID()),[route]=useState(c.view?.route);
 const send=!!c.view?.verified&&!c.view.stale;
 const [locked,lock]=useState(false);
 return <KnowledgeDialogPortal><Dialog wide isolateCancel className="knowledge-form pk-form" title={uiLabel(title)} description={uiLabel(description)} busy={locked} onClose={close}>
  <form onSubmit={e=>{e.preventDefault();if(locked||c.readError||!selection||!route||route!==c.view?.route)return;
   lock(true);void c.submit(asset,selection,operation,send).then(ok=>{if(ok)done();}).finally(()=>lock(false));}}>
   <div className="dialog-body knowledge-form-body">
    {c.error&&<p role="alert" className="callout warning">{uiLabel(c.error)}</p>}
    {route!==c.view?.route?<p role="alert">{uiText("连接已切换，请关闭后核对原目标。")}</p>:!send&&<p className="callout warning">{uiText("仅在本机保留待发送意图。重新核实连接后可核对并继续。")}</p>}
    {!locked?children:<p role="status">{uiText("正在保存原操作并核对结果…")}</p>}
   </div>
   <footer className="dialog-footer"><button type="button" className="btn secondary" disabled={locked} onClick={close}>{uiText("取消")}</button>
    <button className="btn primary" disabled={locked||!!c.readError||!selection||!route||route!==c.view?.route}>{send?(selection?.action==='withdraw'||title.startsWith('撤回')?uiText('撤回并核对回执'):uiText('发布并核对回执')):uiText('保存待发送意图')}</button></footer>
  </form>
 </Dialog></KnowledgeDialogPortal>;
}
export function Publish(props:Props&{version:number}){
 const {c,asset,version}=props,v=c.view!,w=v.workspaceId,catalogue=v.catalogue!;
 const [options,setOptions]=useState([version]),[n,choose]=useState(version),[detail,show]=useState<KnowledgeVersion>();
 const [readError,fail]=useState(false),[tick,retry]=useState(0);
 const [scope,range]=useState<ReleasedItem['scope']>('full'),[excerpt,edit]=useState(''),[subjects,allow]=useState<string[]>([]);
 const [resource,limit]=useState<Access['resource']>('asset'),[expires,setExpiry]=useState(''),[note,describe]=useState('');
 const [tasks,setTasks]=useState<{name:string;id:string}[]>([]),[taskId,task]=useState(''),[handoff,bind]=useState<{id:string;label:string}>();
 const [problem,warn]=useState('');
 useEffect(()=>{
  const ac=new AbortController();
  async function history(){
   let before:number|undefined;
   do{
    const h=await api.history(w,asset,before,ac.signal);
    if(ac.signal.aborted)return;
    setOptions(old=>[...new Set([...old,...h.versions.map(x=>x.version)])].sort((a,b)=>b-a));before=h.next??undefined;
   }while(before);
  }
  void history().catch(()=>{if(!ac.signal.aborted)fail(true);});
  return ()=>ac.abort();
 },[w,asset,tick]);
 useEffect(()=>{
  const ac=new AbortController();show(undefined);fail(false);
  void api.version(w,asset,n,ac.signal).then(d=>{if(!ac.signal.aborted)show(d.version);}).catch(()=>{if(!ac.signal.aborted)fail(true);});
  return ()=>ac.abort();
 },[w,asset,n,tick]);
 useEffect(()=>{
  if(resource!=='task')return;
  const ac=new AbortController();bind(undefined);warn('');
  async function read(){
   if(!taskId){
    const d=await createTaskClient().directory(ac.signal);
    if(!ac.signal.aborted&&d.workspace.id===w)setTasks(d.tasks.filter(t=>!['done','terminated'].includes(t.item.status)).map(t=>({name:t.item.name,id:t.item.id})));
    return;
   }
   const d=await createCollaborationClient().view(w,taskId,ac.signal);
   const h=d.handoffs.find(x=>x.id===d.adoptedHandoffId&&['accepted','running'].includes(x.state.external));
   if(!ac.signal.aborted){if(h)bind({id:h.id,label:h.recipient+' · 交接 '+h.sequence+' · 说明书 v'+h.briefVersion});else warn('该任务暂无可用的已承接交接。');}
  }
  void read().catch(()=>{if(!ac.signal.aborted)warn('交接记录暂不可读。');});return ()=>ac.abort();
 },[resource,taskId,w]);
 const k=detail?.version===n?detail.snapshot:undefined;
 const body=scope==='metadata'?'':scope==='excerpt'?excerpt:k?.body??'';
 const partial=scope==='excerpt'&&(!excerpt.trim()||!k?.body.includes(excerpt));
 const compact=!!useContext(WritingContext);
 const validDate=(!compact&&!expires&&resource!=='task')||Date.parse(expires)>Date.now();
 const base={subjects,expiresAt:expires&&validDate?new Date(expires).toISOString():null,note};
 const access:Access|null=resource==='task'?handoff?{...base,resource,taskId,handoffId:handoff.id}:null:{...base,resource};
 const unverified=k&&(k.originals.length||k.source.trim()||k.sources?.length||k.materials?.length);
 const selection=body.length<=200000&&access&&validDate&&subjects.length&&k&&detail&&!readError&&!partial?
  {action:'publish' as const,scope,version:n,fingerprint:detail.fingerprint,excerpt:scope==='excerpt'?excerpt:'',access}:null;
 return <Form {...props} title={uiText("提供选定知识版本")} description={uiText("选择实际提供的正文范围与具体主体。本地确认和云端激活分别记录。")} selection={selection}>
  <div className="knowledge-field-grid"><label className="field"><span>{uiText("准确确认版")}</span><select value={n} onChange={e=>{choose(+e.target.value);edit('');}}>
   {options.map(o=><option value={o} key={o}>{uiText("本地 v")}{o}{o===version?uiText(' · 本次选定'):''}</option>)}</select></label>
   <label className="field"><span>{uiText("提供内容")}</span><select value={scope} onChange={e=>range(e.target.value as typeof scope)}>
    <option value="full">{uiText("完整确认正文")}</option><option value="excerpt">{uiText("获准节选")}</option><option value="metadata">{uiText("仅元数据")}</option>
   </select></label></div>
  {!!unverified&&<p className="callout warning">{uiText("本版含来源或关联材料。需本机已有接收方核准的准确版、内容范围和主体授权。未核实将阻止提供。原来源仅在本机核对。")}</p>}
  {body.length>200000&&<p role="alert">{uiText("本次正文超过云端单次上限，请改选节选或元数据。")}</p>}
  {readError&&<p role="alert">{uiText("版本未完整读回。")}<button className="text-link" type="button" onClick={()=>retry(x=>x+1)}>{uiText("重新读取")}</button></p>}
  {scope==='excerpt'&&<label className="field"><span>{uiText("获准节选")}</span><textarea aria-label={uiText("获准节选")} value={excerpt} onChange={e=>edit(e.target.value)}/>{partial&&<small>{uiText("请从原版复制连续原文。")}<details><summary>{uiText("查看原正文")}</summary><pre>{k?.body}</pre></details></small>}</label>}
  <strong>{uiText("获准读取的具体主体")}</strong><p className="muted">{uiText("仅授权选定的主体，自由文字不会授予权限。")}</p>
  <Subjects items={catalogue.subjects} value={subjects} change={allow}/>
  {!catalogue.subjects.length&&<p>{uiText("当前账号和空间没有已核实的读取主体。")}</p>}
  <div className="knowledge-field-grid"><label className="field"><span>{uiText("授权资源范围")}</span><select value={resource} onChange={e=>{limit(e.target.value as typeof resource);bind(undefined);task('');}}>
   <option value="asset">{uiText("此知识 · 通用上下文")}</option><option value="workspace">{uiText("工作空间 · 仅本次内容")}</option><option value="task">{uiText("指定任务和交接")}</option>
  </select></label>
  <label className="field"><span>{uiText("授权到期时间")}</span><input type="datetime-local" value={expires} onChange={e=>setExpiry(e.target.value)}/><small>{!validDate?uiText('请选择未来时间，任务专属授权需明确到期'):base.expiresAt?time(base.expiresAt):uiText('可选，按本机时区')}</small></label></div>
  {resource==='task'&&<label className="field"><span>{uiText("任务与准确交接")}</span><select value={taskId} onChange={e=>{bind(undefined);task(e.target.value);}}>
   <option value="">{uiText("请选择任务")}</option>{tasks.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select><small>{uiLabel(problem)||handoff?.label}</small></label>}
  <label className="field"><span>{uiText("范围说明")}</span><input maxLength={512} placeholder={uiText("说明用途或额外限制，不代替主体授权")} value={note} onChange={e=>describe(e.target.value)}/></label>
  <details open className="knowledge-form-section"><summary>{uiText("本次准确提供预览")}</summary>
   {k&&<section className="pk-preview"><strong>{k.name} · v{n} · {uiLabel(scopeLabel[scope])}</strong>
    <p>{catalogue.identity.account} / {catalogue.identity.space}{uiText(" · 提供给 ")}{catalogue.subjects.filter(s=>subjects.includes(s.id)).map(s=>s.name).join('、')||uiText('尚未选择主体')}</p>
    {k.summary&&<p>{uiText("摘要 · ")}{k.summary}</p>}{k.conditions&&<p>{uiText("适用条件 · ")}{k.conditions}</p>}
    {scope==='full'&&<p>{uiText("概念、别名、实体 · ")}{[k.semantics.concepts,k.semantics.aliases,k.semantics.entities].filter(Boolean).join('、')||uiText('无')}</p>}
    <pre>{body||uiText('不含正文')}</pre>{!!unverified&&<details><summary>{uiText("本地来源 · 不随本次提供")}</summary><p>{k.source}</p>{k.sources?.map((s,i)=><p key={i}>{s.title}</p>)}{k.materials?.map(m=><p key={m.key}>{m.title}</p>)}{k.originals.map(o=><p key={o.id}>{o.name}</p>)}</details>}<small>{uiText("包含准确版身份及指纹。不附带原件、完整来源或依赖全文。")}</small></section>}
  </details>
 </Form>;
}

export function resourceLabel(a:Access){
 return a.resource==='task'?'任务 '+a.taskId+' · 交接 '+a.handoffId:a.resource==='workspace'?'工作空间':'此知识';
}
function Usage({w,row}:{w:string;row:Publication}){
 const [result,set]=useState<MaterialUsage|null>();
 useEffect(()=>{
  const ac=new AbortController();
  void createMaterialsClient().usage(w,{kind:'knowledge',id:row.assetId,workspaceId:w,version:row.version,fingerprint:row.fingerprint},ac.signal)
   .then(x=>{if(!ac.signal.aborted)set(x);}).catch(()=>{if(!ac.signal.aborted)set(null);});
  return ()=>ac.abort();
 },[row,w]);
 return <section><strong>v{row.version}{uiText(" · 已保存的本地引用")}</strong>
  {!result?<p>{result===null?uiText('引用暂不可读，影响范围未知。'):uiText('正在核对…')}</p>:<>
   {!result.items.length&&<p>{uiText("已核范围内未找到引用。")}</p>}
   {result.items.map(i=><p key={i.kind+i.id}>{uiLabel({task:'任务',case:'Case',knowledge:'知识',goal:'目标'}[i.kind])} · {i.title} · {i.uses.map(u=>
    (u.slot==='task_handoff'?'交接':u.slot==='task_brief'?'说明书':'材料')+(u.version?' v'+u.version:'')+(u.current?'':'（历史）')).join('、')}</p>)}
   <small>{result.excluded.join('、')}</small></>}
 </section>;
}
export function Withdraw(props:Props&{row:Publication}){
 const {c,row,asset}=props;
 const [catalogue]=useState(c.view!.catalogue!);
 const [kind,choose]=useState<Withdrawal['kind']>('publication'),[subjects,select]=useState<string[]>([]);
 const target:Withdrawal=kind==='version'?{kind,version:row.version}:kind==='asset'?{kind}:
  kind==='publication'?{kind,publicationId:row.id}:{kind,publicationId:row.id,subjects};
 const rows=catalogue.publications.filter(p=>p.assetId===asset&&p.active.length&&affects(target,p));
 const expected=affected(rows,asset,target);
 const versions=[...new Map(rows.map(p=>[p.version,p])).values()];
 const label=(id:string)=>catalogue.subjects.find(s=>s.id===id)?.name+'（'+id+'）';
 return <Form {...props} title={uiText("撤回云端提供")} description={uiText("服务确认撤回后，所选范围将停止后续读取。离线保存或发送中，云端仍可能可读。")}
  selection={kind==='grant'&&!subjects.length?null:{action:'withdraw',target,expected}}>
  <label className="field"><span>{uiText("撤回粒度")}</span><select value={kind} onChange={e=>choose(e.target.value as typeof kind)}>
   <option value="publication">{uiText("仅本次发布 · v")}{row.version}</option><option value="grant">{uiText("本次发布的指定主体授权")}</option>
   <option value="version">v{row.version}{uiText(" 全部提供范围")}</option><option value="asset">{uiText("撤回此知识全部云端版本")}</option>
  </select></label>
  {kind==='grant'&&<Subjects items={catalogue.subjects.filter(s=>row.active.includes(s.id))} value={subjects} change={select}/>}
  <div className="pk-preview"><strong>{row.name} · {catalogue.identity.account} / {catalogue.identity.space}</strong>
   {rows.map(p=><section key={p.id}><p>v{p.version} · {uiLabel(scopeLabel[p.scope])} · {time(p.at)} · {resourceLabel(p.access)}</p>
    <p>{(kind==='grant'?subjects:p.active).map(label).join('、')||uiText('尚未选择主体')}</p><small>{uiText("发布 ")}{p.id}</small></section>)}
  </div>
  {versions.map(p=><Usage key={p.id} w={catalogue.workspaceId} row={p}/>)}
  <p className="callout warning">{uiText("未登记的引用和外部使用情况未知。已返回、复制或下载的内容无法收回。本地原件、原确认版、交接和验收记录均保留。")}</p>
 </Form>;
}
