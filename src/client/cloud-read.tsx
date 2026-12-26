import {uiText,uiLabel} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import {isPage,type ReadPage,type ReadQuery,type ReadRow} from '../shared/cloud-read.ts';
import {createManagementClient} from './management-api.ts';
import {Dialog} from './ui.tsx';
import {scopeLabel,type ProvisionController} from './provision-api.ts';
import {KnowledgeDialogPortal} from './knowledge-sources.tsx';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import type {Publication} from '../shared/cloud-knowledge.ts';

const api=createManagementClient();
const messages={
 ok:'已核对云端快照',empty:'当前范围没有匹配结果',denied:'此主体或交接没有读取权限',withdrawn:'对应授权已撤回',expired:'对应授权已到期',
 missing:'未找到该准确版本',changed:'云端范围已变，请重新查询',partial:'仅返回已建索引的部分结果',not_indexed:'语义索引未就绪，可另选关键词查询',
 timeout:'读取超时，请缩小查询范围',cancelled:'已取消本次查询'
};
type Exact=Pick<ReadRow,'assetId'|'version'|'publicationId'>&Pick<ReadQuery,'taskId'|'handoffId'>;
type Ask={query:ReadQuery;subject:string|null};
export function useSnapshot(c:ProvisionController,selection=''){
 const [response,show]=useState<{key:string;page:ReadPage}>(),[busy,wait]=useState(false),[error,fail]=useState('');
 const request=useRef<AbortController|undefined>(undefined);
 const v=c.view,route=v?.route,verified=v?.verified;
 const key=JSON.stringify([v?.workspaceId,route,v?.catalogue?.checkedAt,selection]);
 const page=response?.key===key?response.page:undefined;
 function clear(){
  request.current?.abort();show(undefined);fail('');wait(false);
 }
 useEffect(()=>{clear();return ()=>request.current?.abort();},[route,verified,v?.catalogue?.checkedAt,c.readError]);
 async function ask({query,subject}:Ask){
  clear();
  if(!v||!route||!verified||c.readError||!v.catalogue){fail('请先校验知识云连接，并刷新云端记录。');return;}
  const abort=new AbortController();request.current=abort;wait(true);
  try{
   const result=await api.request('/api/workspace/preview',isPage,{workspaceId:v.workspaceId,actorId:v.actorId,route,query,subject},abort.signal);
   if(!abort.signal.aborted)show({key,page:result});
  }catch{if(!abort.signal.aborted){fail('云端暂不可读，请刷新记录或重新校验连接。');void c.load();}}
  finally{if(!abort.signal.aborted)wait(false);}
 }
 return {page:verified&&!c.readError?page:undefined,busy,error,ask,clear,cancel:()=>{clear();fail(messages.cancelled);}};
}
const ref=(r:ReadRow)=>({assetId:r.assetId,version:r.version,publicationId:r.publicationId});
export function CloudReader({c,initial,close}:{c:ProvisionController;initial?:Exact|undefined;close():void}){
 const {page,busy,error,ask,clear,cancel}=useSnapshot(c);
 const [subject,select]=useState(''),[text,write]=useState(''),[semantic,mode]=useState(false),[task,choose]=useState('');
 const [last,set]=useState<ReadQuery>();
 const cat=c.view?.catalogue;
 const tasks=new Map((cat?.publications??[]).flatMap(p=>p.access.resource==='task'&&p.active.length&&(!subject||p.active.includes(subject))?
  [[p.access.handoffId,{taskId:p.access.taskId,handoffId:p.access.handoffId}] as const]:[]));
 function run(query:ReadQuery){
  const current={...query,...tasks.get(task),...(initial?.handoffId?{taskId:initial.taskId!,handoffId:initial.handoffId}:{})};
  set(current);void ask({query:current,subject:subject||null});
 }
 useEffect(()=>{if(initial)run({action:'read',...initial});},[]);
 const read=last?.action==='read',relations=last?.action==='relations';
 return <KnowledgeDialogPortal><Dialog title={uiText("云端读取 · 获准知识")} drawer isolateCancel className="knowledge-reader" onClose={close}>
  <div className="dialog-body knowledge-reader-body pk-list cr-body">
   <div><span className="eyebrow">{uiText("只读知识 · 管理者预览")}</span><h3>{uiText("核对云端提供范围")}</h3>
    <p className="callout">{uiText("仅查已发布快照。外部应用仍需独立凭据，查询不代表已采用。")}</p></div>
   {!c.view?.verified||!cat||c.readError?<p className="callout warning">{uiText("请在设置中校验知识云连接并刷新云端记录。本地资料可照常使用。")}</p>:
   initial?<form onSubmit={e=>{e.preventDefault();run({action:'read',...initial});}}>
    <label className="field">{uiText("核对主体")}<select value={subject} onChange={e=>{select(e.target.value);clear();}}><option value="">{uiText("管理范围")}</option>
     {cat.subjects.map(s=><option key={s.id} value={s.id}>{s.name} · {s.id}</option>)}</select></label>
    {initial.handoffId&&<p>{uiText("任务专属 · 交接 ")}{initial.handoffId}</p>}
    <button disabled={busy} className="btn secondary">{uiText("核对同版读取资格")}</button>
   </form>:<form onSubmit={e=>{e.preventDefault();run({action:'search',query:text,body:true,semantic,history:true});}} onChange={()=>clear()}>
    <div className="cr-pair"><label className="field">{uiText("核对主体")}<select value={subject} onChange={e=>{select(e.target.value);choose('');}}>
     <option value="">{uiText("管理范围 · 通用发布")}</option>{cat.subjects.map(s=><option key={s.id} value={s.id}>{s.name} · {s.id}</option>)}</select></label>
     <label className="field">{uiText("查找方式")}<select value={semantic?'semantic':'keyword'} onChange={e=>mode(e.target.value==='semantic')}><option value="keyword">{uiText("关键词")}</option><option value="semantic">{uiText("语义查找")}</option></select></label></div>
    <label className="field">{uiText("需要了解什么背景")}<input value={text} maxLength={256} placeholder={uiText("输入业务背景，或留空查看目录")} onChange={e=>write(e.target.value)}/></label>
    {!!tasks.size&&<label className="field">{uiText("任务专属范围（按需）")}<select value={task} onChange={e=>choose(e.target.value)}><option value="">{uiText("仅通用知识")}</option>
     {[...tasks.values()].map(t=><option key={t.handoffId} value={t.handoffId}>{t.taskId} · {t.handoffId}</option>)}</select></label>}
    <button className="btn primary" disabled={busy||semantic&&!text.trim()}>{uiText("查询获准知识")}</button>
   </form>}
   {busy&&<p role="status">{uiText("正在核对有效范围… ")}<button className="text-link" onClick={cancel}>{uiText("取消查询")}</button></p>}
   {error&&<p role="alert" className="callout warning">{uiLabel(error)}</p>}
   {page&&last&&<>
    <div role="status"><strong>{uiLabel(messages[page.state])}</strong> · {page.total}{uiText(" 项 · ")}{time(page.at)}
     <p className="muted small">{uiText("索引就绪 ")}{page.indexed} / {page.available} · {last.semantic?uiText('按已发布概念和适用条件匹配'):uiText('仅读取获准范围')}{uiText("。不同口径请结合各自来源核对。")}</p></div>
    {page.rows.map(r=><article className="pk-row" key={r.publicationId}>
     <strong>{r.name} · v{r.version}</strong><p>{uiLabel(scopeLabel[r.scope])} · {time(r.at)}{uiText(" 发布")}</p>
     {r.summary&&<p>{r.summary}</p>}
     {r.matched&&<p>{uiText("命中 · ")}{r.matched}</p>}
     {r.text&&<><p className="cr-text">{r.text}</p><small>{uiText("正文范围 ")}{r.start+1}–{r.end} / {r.length}（UTF-16）</small></>}
     {relations&&<p>{uiText("关联概念与条件 · ")}{r.terms.join('、')||uiText('暂无可核关系')}</p>}
     <p className="muted small">{uiText("来源 · ")}{r.source||uiText('未提供')}<br/>{uiText("适用条件 · ")}{r.conditions||uiText('未记录')}</p>
     <details><summary>{uiText("此次提供身份")}</summary>{uiText("知识 ")}{r.assetId}<br/>{uiText("发布 ")}{r.publicationId}<br/>{uiText("内容摘要 ")}{r.watermark}</details>
     <div className="pk-actions">
      {!read&&<button className="btn secondary small" onClick={()=>run({action:'read',...ref(r)})}>{uiText("读取这份准确版")}</button>}
      {!initial&&<button className="text-link" onClick={()=>run({action:'resolve',assetId:r.assetId})}>{uiText("解析当前获准版")}</button>}
      {!relations&&<button className="text-link" onClick={()=>run({action:'relations',...ref(r)})}>{uiText("查询关系与来源")}</button>}
     </div>
    </article>)}
    {page.next&&<button className="btn secondary" onClick={()=>run({...last,cursor:page.next!})}>{read?uiText('继续读取'):uiText('下一页')}</button>}
   </>}
  </div>
 </Dialog></KnowledgeDialogPortal>;
}
export function ReadButton({c,rows}:{c:ProvisionController;rows?:Publication[]}){
 const [show,open]=useState<Exact|true>();
 return <>{rows?rows.map(p=><button key={p.id} className="text-link small"
  onClick={()=>open({publicationId:p.id,assetId:p.assetId,version:p.version,...(p.access.resource==='task'?{taskId:p.access.taskId,handoffId:p.access.handoffId}:{})})}>{uiText("查看云端同版 · ")}{uiLabel(scopeLabel[p.scope])} · {time(p.at)}{p.access.resource==='task'?uiText(' · 任务专属'):''}</button>):
  <button className="btn secondary" onClick={()=>open(true)}>{uiText("云端读取")}</button>}
  {show&&<CloudReader c={c} initial={show===true?undefined:show} close={()=>open(undefined)}/>}</>;
}
