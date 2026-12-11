import {KnowledgePackageDeclaration} from './knowledge-package-declaration.tsx';
import {createKnowledgeManagementClient} from './knowledge-management-api.ts';
import type {KnowledgeManagementState} from '../shared/knowledge-management-contracts.ts';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Dialog,formatTime} from './ui.tsx';
import {MarkdownDocument} from './markdown.tsx';
import {ManagementClientError} from './management-api.ts';
import {createKnowledgeSourcesClient,knowledgeSourceKey} from './knowledge-source-api.ts';
import type {KnowledgeSourceRef,KnowledgeSourcePreview,KnowledgeSourceDirectory,KnowledgeSourceQuery} from '../shared/knowledge-source-contracts.ts';
const api=createKnowledgeSourcesClient();
export type KnowledgeSourceSelection=Pick<KnowledgeSourcePreview,'snapshot'|'body'>;
const sourceFailure=(e:unknown)=>e instanceof ManagementClientError&&e.code==='FORBIDDEN'?'当前没有原准确来源的读取权限。':e instanceof ManagementClientError&&['NOT_FOUND','CONTENT_MISSING'].includes(e.code)?'原准确来源或所选字节当前缺失。':e instanceof ManagementClientError&&e.code==='REVISION_CONFLICT'?'原选材料的准确绑定已变化，未替换为新回执或其他内容。':'原准确来源暂不可读或校验未通过。';

/** Native nested dialogs live outside the editor form. Events must also stop
 * at this portal so Escape/Tab cannot close or submit its parent editor. */
export function KnowledgeDialogPortal({children}:{children:React.ReactNode}){
 return createPortal(<div onKeyDown={e=>e.stopPropagation()} onSubmit={e=>e.stopPropagation()}>{children}</div>,document.body);
}
export function KnowledgeSourcePreviewDialog({workspaceId,reference,onClose,returnLabel='返回原知识稿'}:{workspaceId:string;reference:KnowledgeSourceRef;onClose():void;returnLabel?:string}){
 const [managementState,setManagementState]=useState<KnowledgeManagementState|null>(null),[managementFailed,setManagementFailed]=useState(false);
 useEffect(()=>{const c=new AbortController();setManagementState(null);setManagementFailed(false);if(reference.kind==='knowledge')void createKnowledgeManagementClient().view(workspaceId,reference.id,c.signal).then(x=>{if(!c.signal.aborted)setManagementState(x.state);}).catch(()=>{if(!c.signal.aborted)setManagementFailed(true);});return()=>c.abort();},[workspaceId,knowledgeSourceKey(reference)]);
 const [data,setData]=useState<KnowledgeSourcePreview|null>(null),[error,setError]=useState(''),[tick,setTick]=useState(0),key=knowledgeSourceKey(reference);
 useEffect(()=>{const controller=new AbortController();setData(null);setError('');void api.read(workspaceId,reference,controller.signal).then(x=>{if(!controller.signal.aborted)setData(x);}).catch(e=>{if(!controller.signal.aborted)setError(sourceFailure(e));});return()=>controller.abort();},[workspaceId,key,tick]);
 return <KnowledgeDialogPortal><Dialog title="知识依据 · 原准确来源" drawer isolateCancel className="knowledge-reader knowledge-source-preview" onClose={onClose}><div className="dialog-body knowledge-reader-body">
  {!data&&!error&&<p role="status">正在核对原准确来源及实际保存范围…</p>}
  {error&&<section className="callout warning" role="alert"><p>{error}原准确 v{reference.version} 定位保留，没有改读最新或同名来源。</p><button type="button" className="btn secondary small" onClick={()=>setTick(x=>x+1)}>重试原准确来源</button></section>}
  {data&&<><span className="eyebrow">原领域准确来源 · 只读</span><h2 className="knowledge-reader-title">{data.snapshot.title}</h2><div className="knowledge-badges"><span className="badge">v{reference.version}</span><span className="badge">{data.snapshot.representation.kind==='confirmed_body'?'知识确认正文':data.snapshot.representation.kind==='original_bytes'?'原件字节':data.snapshot.representation.coverage==='full'?'已保全全文':data.snapshot.representation.coverage==='excerpt'?'已保全节选':'仅摘要'}</span></div>
   {managementFailed&&<p className="callout warning">来源当前管理状态暂不可核对；原准确正文的读取与版本身份独立核验。</p>}{managementState?.retired&&<p className="callout warning">此知识当前已停用：{managementState.retirementNote}。这不是权限撤回；采用前请核对当前适用性，原选版本保持。</p>}{managementState?.archived&&<p className="muted small">来源当前已归档，原准确版保持。</p>}
   {data.body!==null?<section className="knowledge-confirmed-body"><MarkdownDocument text={data.body} prefix="knowledge-source"/></section>:<p className="knowledge-local-note">原件字节已核对；此格式未得到可靠正文，没有冒称解析全文。</p>}
   <dl className="knowledge-metadata"><div><dt>本地接收</dt><dd>{data.snapshot.origin.actor.name} · {formatTime(data.snapshot.origin.recordedAt)}</dd></div>{data.snapshot.origin.kind==='delivery'?<><div><dt>外部提供者</dt><dd>{data.snapshot.origin.externalSource.author??'未记录'}</dd></div><div><dt>外部发生时间</dt><dd>{data.snapshot.origin.externalSource.occurredAt??'未记录'}</dd></div></>:data.snapshot.origin.kind==='package'?<><div><dt>规范包来源</dt><dd>{data.snapshot.origin.package.producer_id} · 外部声明，未核真</dd></div><div><dt>原准确声明</dt><dd>{data.snapshot.origin.declaration.namespace} / {data.snapshot.origin.declaration.item_id} · v{data.snapshot.origin.declaration.item_version}</dd></div></>:<><div><dt>来源声明</dt><dd>{data.snapshot.origin.sourceDeclaration||'未记录'}</dd></div><div><dt>外部确认</dt><dd>{data.snapshot.origin.externalConfirmation.by??'确认人未记录'} · {data.snapshot.origin.externalConfirmation.at??'确认时间未记录'}</dd></div></>}</dl>{data.snapshot.origin.kind==='package'&&<KnowledgePackageDeclaration origin={data.snapshot.origin}/>}
   <p className="muted small">原来源只读，新知识不接管原业务事实，也不授予原件、云端或模型提供权。</p>
  </>}
  <button type="button" className="btn secondary small" onClick={onClose}>{returnLabel}</button>
 </div></Dialog></KnowledgeDialogPortal>;
}
export function KnowledgeSourcesField({workspaceId,references,names,disabled,onOpen,onApply,onRemove}:{workspaceId:string;references:KnowledgeSourceRef[];names:{reference:KnowledgeSourceRef;name:string}[];disabled:boolean;onOpen():boolean;onApply(items:KnowledgeSourceSelection[]):boolean;onRemove(reference:KnowledgeSourceRef):void}){
 const [picker,setPicker]=useState(false),[preview,setPreview]=useState<KnowledgeSourceRef|null>(null);
 return <><div className="knowledge-source-choice"><div><strong>已有准确知识或已接收成果</strong><p>选择来源只准备本稿，不接管或改写原件。</p></div><button className="btn secondary small" type="button" disabled={disabled} onClick={()=>{if(onOpen())setPicker(true);}}>选择已有来源</button></div>
  {references.length?<div className="knowledge-source-rows">{references.map(ref=><article key={knowledgeSourceKey(ref)}><strong>{names.find(row=>knowledgeSourceKey(row.reference)===knowledgeSourceKey(ref))?.name??(ref.kind==='knowledge'?'原选知识确认版':ref.kind==='package'?'原选规范包准确声明':'原选已接收材料')} · v{ref.version}</strong><p>保留原选身份；预览和正式接收时分别核对当前资格与实际范围。</p><div><button type="button" className="btn secondary small" onClick={()=>setPreview(ref)}>查看来源</button><button type="button" className="text-link" disabled={disabled} onClick={()=>onRemove(ref)}>移除引用</button></div></article>)}</div>:<p className="knowledge-source-note">尚未选择准确来源，可直接记录已确认内容及来源说明。</p>}
  {picker&&<KnowledgeSourcePicker workspaceId={workspaceId} initial={references} onClose={()=>setPicker(false)} onApply={items=>{if(onApply(items)){setPicker(false);return true;}return false;}}/>}
  {preview&&<KnowledgeSourcePreviewDialog workspaceId={workspaceId} reference={preview} onClose={()=>setPreview(null)}/>}
 </>;
}
export function KnowledgeSourcePicker({workspaceId,initial,onClose,onApply,onlyDelivery=false,single=false}:{workspaceId:string;initial:KnowledgeSourceRef[];onClose():void;onApply(items:KnowledgeSourceSelection[]):boolean;onlyDelivery?:boolean;single?:boolean}){
 const [query,setQuery]=useState<KnowledgeSourceQuery>({kind:onlyDelivery?'delivery':initial[0]?.kind==='delivery'?'delivery':'knowledge',q:'',offset:0,limit:20}),[search,setSearch]=useState(''),[selected,setSelected]=useState(initial),[data,setData]=useState<KnowledgeSourceDirectory|null>(null),[failed,setFailed]=useState(false),[tick,setTick]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const applyAbort=useRef<AbortController|null>(null);useEffect(()=>()=>applyAbort.current?.abort(),[]);
 useEffect(()=>{const controller=new AbortController();setData(null);setFailed(false);void api.directory(workspaceId,query,controller.signal).then(x=>{if(!controller.signal.aborted)setData(x);}).catch(()=>{if(!controller.signal.aborted)setFailed(true);});return()=>controller.abort();},[workspaceId,query.kind,query.q,query.offset,query.limit,tick]);
 function close(){applyAbort.current?.abort();onClose();}
 async function useSelected(){if(busy)return;const controller=new AbortController();applyAbort.current=controller;setBusy(true);setMessage('');try{
   const items:KnowledgeSourceSelection[]=[];
   for(let i=0;i<selected.length;i+=4){const results=await Promise.allSettled(selected.slice(i,i+4).map(ref=>api.read(workspaceId,ref,controller.signal)));controller.signal.throwIfAborted();for(const result of results){if(result.status==='rejected')throw result.reason;items.push({snapshot:result.value.snapshot,body:selected.length===1?result.value.body:null});}}
   if(!controller.signal.aborted&&!onApply(items))setMessage('本地稿未能安全保存，所选来源与输入仍保留；未派发知识确认。');
  }catch(e){if(!controller.signal.aborted)setMessage(sourceFailure(e)+' 所选身份和原稿均保留；请取消不可读的选择或重试，没有借用其他材料。');}finally{if(!controller.signal.aborted)setBusy(false);}}
 return <KnowledgeDialogPortal><Dialog title="选择准确知识来源" description="只准备原稿，来源仍由原领域保留。未选材料不会自动进入知识。" isolateCancel className="knowledge-form knowledge-source-picker" onClose={close}>
  <div className="knowledge-form-body"><form className="knowledge-source-search" onSubmit={e=>{e.preventDefault();e.stopPropagation();setQuery({...query,q:search.trim(),offset:0});}}><label>来源类型<select aria-label="准确来源类型" disabled={busy||onlyDelivery} value={query.kind} onChange={e=>setQuery({...query,kind:e.target.value as KnowledgeSourceQuery['kind'],q:search.trim(),offset:0})}>{!onlyDelivery&&<option value="knowledge">知识确认版本</option>}<option value="delivery">已接收材料</option></select></label><label>查找来源<input aria-label="查找准确来源" maxLength={200} disabled={busy} value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="btn secondary small" disabled={busy} type="submit">查找</button></form>
   {message&&<p className="callout warning" role="alert">{message}</p>}
   {failed?<section className="callout warning" role="alert"><p>准确来源目录读取暂时失败，数量不可核；原有选择与原稿仍保留。</p><button type="button" className="btn secondary small" onClick={()=>setTick(x=>x+1)}>重试来源目录</button></section>:!data?<p role="status">正在读取可选准确来源…</p>:<><p className="knowledge-source-count">当前可选 {data.totalReadable} 项 · 此次匹配 {data.matched} 项 · 已选 {selected.length} 项</p>
    {!data.items.length?<p className="knowledge-local-note">{data.totalReadable?'本次没有匹配的准确来源，可调整查找条件。':'当前没有可选的准确来源。可以直接记录已确认正文；交付材料需先实际接收。'}</p>:<div className="knowledge-source-options">{data.items.map(item=>{const key=knowledgeSourceKey(item.reference),checked=selected.some(ref=>knowledgeSourceKey(ref)===key);return <label key={key}><input type="checkbox" aria-label={item.label} disabled={busy||!checked&&selected.length>=(single?1:64)} checked={checked} onChange={e=>setSelected(rows=>e.target.checked?[...rows,item.reference]:rows.filter(ref=>knowledgeSourceKey(ref)!==key))}/><span>{item.label}</span></label>;})}</div>}
    <nav className="knowledge-pagination" aria-label="准确来源分页"><button type="button" className="btn secondary small" disabled={busy||!query.offset} onClick={()=>setQuery({...query,offset:Math.max(0,query.offset-query.limit)})}>上一页来源</button><span>第 {Math.floor(query.offset/query.limit)+1} 页</span><button type="button" className="btn secondary small" disabled={busy||data.nextOffset===null} onClick={()=>setQuery({...query,offset:data.nextOffset!})}>下一页来源</button></nav></>}
   {selected.some(ref=>!data?.items.some(item=>knowledgeSourceKey(item.reference)===knowledgeSourceKey(ref)))&&<details className="knowledge-form-section"><summary>保留的其他页或原选来源</summary>{selected.filter(ref=>!data?.items.some(item=>knowledgeSourceKey(item.reference)===knowledgeSourceKey(ref))).map(ref=><div className="knowledge-source-retained" key={knowledgeSourceKey(ref)}><span>{ref.kind==='knowledge'?'知识确认版':'已接收材料'} · v{ref.version}（保原身份，使用时重核）</span><button type="button" className="text-link" disabled={busy} onClick={()=>setSelected(rows=>rows.filter(x=>knowledgeSourceKey(x)!==knowledgeSourceKey(ref)))}>取消此项选择</button></div>)}</details>}
   <p className="knowledge-source-note">这里只选择已保存材料的准确范围；字节及当前资格在使用时核对。单份空稿可预填可靠正文，已有正文不会覆盖。所选交付文件作为本稿原件保留；取消引用不自动删除已选原件。</p>
  </div><footer className="dialog-footer"><button type="button" className="btn secondary" onClick={close}>取消</button><button type="button" className="btn primary" disabled={busy} onClick={()=>void useSelected()}>{busy?'正在核对所选来源…':'使用所选来源并返回'}</button></footer>
 </Dialog></KnowledgeDialogPortal>;
}
