import {uiText,uiLabel} from './language.ts';
import {KnowledgeSearchReader} from './knowledge-reader.tsx';
import {WritingContext} from './six-writing.tsx';
import {useContext} from 'react';
import {CloudReader,useSnapshot} from './cloud-read.tsx';
import {useProvision,scopeLabel} from './provision-api.ts';
import type {ReadRow} from '../shared/cloud-read.ts';
import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
import {useEffect,useRef,useState} from 'react';import {createPortal} from 'react-dom';import type {WorkspaceSearchItem,WorkspaceSearchQuery,WorkspaceSearchResult,WorkspaceSearchVariant} from '../shared/workspace-hub-contracts.ts';import type {MaterialRef} from '../shared/material-contracts.ts';
import {createWorkspaceHubClient} from './workspace-hub-api.ts';import {Dialog,Icon} from './ui.tsx';import {MaterialReader} from './material-sources.tsx';import './workspace-hub.css';
const api=createWorkspaceHubClient(),types:[WorkspaceSearchQuery['type'],string][]=[['all','全部'],['case','Case'],['task','任务'],['case_strategy','Case 策略'],['goal','目标'],['knowledge','知识']];
const sourceName=(r:WorkspaceSearchVariant)=>r.reference?.kind==='knowledge'?uiText('知识 v')+r.version:r.reference?.kind==='goal_definition'?uiText('目标准确定义 v')+r.version:r.reference?.kind==='case_strategy'?uiText('策略 v')+r.version:r.reference?.kind==='task_brief'?uiText('说明书 v')+r.version:uiText('当前管理记录');
function highlight(text:string,query:string){
 const term=query.trim().toLowerCase();
 if(!term)return text;
 const index=text.toLowerCase().indexOf(term);
 return index<0?text:<>{text.slice(0,index)}<mark>{text.slice(index,index+term.length)}</mark>{text.slice(index+term.length)}</>;
}
export function WorkspaceSearchDialog({initial='',workspaceId:w,name,onClose,navigate,history}:{initial?:string;history():void;workspaceId:string;name:string;onClose():void;navigate(path:string):void}){
 const compact=!!useContext(WritingContext);
 const [visible,setVisible]=useState<{key:string;items:WorkspaceSearchItem[]}>({key:'',items:[]});
 const [q,setQ]=useState<WorkspaceSearchQuery>({q:initial,type:'all',body:false,history:false,offset:0,limit:10}),[data,setData]=useState<WorkspaceSearchResult|null>(null),[failed,setFailed]=useState(false),[loading,setLoading]=useState(false),[tick,setTick]=useState(0),[reader,setReader]=useState<MaterialRef|null>(null);const latest=useRef('');
 const [scope,choose]=useState('当前空间本地'),[opened,open]=useState<ReadRow>();
 const baseKey=JSON.stringify([q.q,q.type,q.body,q.history]);
 const c=useProvision(w),cloud=useSnapshot(c,JSON.stringify([w,scope,baseKey])),local=scope!=='云端已发布';
 const remote=scope!=='当前空间本地'&&(q.type==='all'||q.type==='knowledge');
 const signature=JSON.stringify(q);latest.current=signature;
 useEffect(()=>{const abort=new AbortController();setLoading(true);setFailed(false);void api.search(w,q,abort.signal).then(value=>{if(abort.signal.aborted||latest.current!==signature)return;setData(value);setVisible(old=>({key:baseKey,items:q.offset>0&&old.key===baseKey?[...old.items,...value.items.filter(i=>!old.items.some(p=>p.kind===i.kind&&p.id===i.id))]:value.items}));setLoading(false);}).catch(()=>{if(abort.signal.aborted||latest.current!==signature)return;setFailed(true);setLoading(false);});return()=>abort.abort();},[w,signature,tick]);
 const search={action:'search' as const,query:q.q,body:q.body,history:q.history};
 useEffect(()=>{
  cloud.clear();
  if(!remote||!c.view?.verified||!c.view.catalogue)return;
  const timer=setTimeout(()=>void cloud.ask({query:search,subject:null}),250);
  return ()=>clearTimeout(timer);
 },[baseKey,scope,c.view?.verified,c.view?.route,c.view?.catalogue?.checkedAt]);
 const groups=new Map<string,ReadRow[]>();
 if(remote)for(const r of cloud.page?.rows??[])groups.set(r.assetId,[...groups.get(r.assetId)??[],r]);
 const badges=(id:string)=>groups.get(id)?.map(r=><button type="button" className="wh-search-version" key={r.publicationId}
  title={r.name+' · '+r.publicationId} onClick={()=>open(r)}>{uiText("云端 v")}{r.version} · {uiLabel(scopeLabel[r.scope])}</button>);
 const same=data&&JSON.stringify(data.query)===signature;const change=(patch:Partial<WorkspaceSearchQuery>)=>setQ(old=>({...old,...patch,offset:0}));
 return <Dialog className="wh-search-dialog" title={uiText("搜索工作空间")} description={`${name}${uiText(" · 本地优先")}`} onClose={onClose}><div className="wh-search-top"><label className="wh-search-input"><Icon name="search"/><input type="search" aria-label={uiText("搜索全部本地对象")} value={q.q} maxLength={200} placeholder={uiText("搜索 Case、任务、目标或知识…")} onChange={e=>change({q:e.target.value})}/><kbd>⌘ / Ctrl K</kbd></label><div className="wh-search-options"><div className="wh-search-scope">{['当前空间本地','本地＋云发布','云端已发布'].map(s=><button key={s} type="button" className={scope===s?'active':''} aria-pressed={scope===s} onClick={()=>{choose(s);change({type:'all'});}}>{s}</button>)}</div><div className="wh-search-checks"><label><input type="checkbox" checked={q.body} onChange={e=>change({body:e.target.checked})}/>{uiText("包括正文")}</label><label><input type="checkbox" checked={q.history} onChange={e=>change({history:e.target.checked})}/>{uiText("包括历史版本")}</label></div></div></div>
  <nav className="wh-search-types" aria-label={uiText("搜索结果类型")}>{types.filter(([kind])=>local||kind==='all'||kind==='knowledge').map(([kind,label])=><button key={kind} aria-label={uiLabel(label)} type="button" className={q.type===kind?'active':''} aria-pressed={q.type===kind} onClick={()=>change({type:kind})}>{uiLabel(label)}{same&&!remote?' '+data.counts[kind]:''}</button>)}{local&&<button type="button" onClick={history}>{uiText("旧助手记录")}</button>}</nav><p className="wh-search-note">{uiText("默认搜索名称、编号、摘要及知识分类与标签；正文与历史按需开启。")}{remote?uiText('云端仅查当前管理范围的通用发布，打开时重新核权。'):uiText('仅检索当前本地正式记录。')}</p>
  <section className="wh-search-scroll" aria-label={uiText("搜索结果")}>{local&&<><header className="wh-search-count">{same?`${data.matchedObjects}${uiText(" 个对象 · ")}${data.matchedVariants}${uiText(" 条匹配内容")}`:uiText('正在核对当前查询')}<span>{uiText("相关性排序 · 本地")}</span></header>{failed&&<div role="alert" className="callout warning">{uiText("本地搜索暂不可读，关键词、筛选和原工作保持。")}{data&&!same&&uiText('下列为上次已读结果，尚不代表本次查询。')}<button className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试当前搜索")}</button></div>}{loading&&<p role="status" className="wh-search-note">{uiText("正在搜索本地资料…")}</p>}
   {data&&(!loading||same||failed)&&<div className="wh-search-results">{(visible.key===baseKey?visible.items:data.items).map(item=><article className="wh-search-result" key={item.kind+item.id}><div className="wh-search-result-row"><span className="wh-search-symbol"><Icon name={item.kind==='knowledge'?'book':item.kind==='goal'?'target':item.kind==='case'?'case':'list'}/></span><div><p className="small muted">{types.find(([id])=>id===item.kind)?.[1]}　<span className="code" title={item.id}>{highlight(item.code,data.query.q)}</span></p><h3><button type="button" onClick={()=>{const source=item.variants[0]!;if(source.reference)setReader(source.reference);else{onClose();navigate(source.path);}}}>{highlight(item.title,data.query.q)}</button></h3>{item.variants[0]?.summary&&<p className="wh-search-snippet">{highlight(item.variants[0].summary,data.query.q)}</p>}{item.variants[0]?.snippet&&<p className="wh-search-snippet">…{highlight(item.variants[0].snippet.text,data.query.q)}…</p>}<div className="wh-search-versions">{item.variants.map((version,i)=><button key={i} type="button" className="wh-search-version" title={version.current?uiText('当前准确来源'):uiText('原历史准确来源')} onClick={()=>{if(version.reference)setReader(version.reference);else{onClose();navigate(version.path);}}}>{sourceName(version)}{item.kind==='knowledge'&&version.code!==item.code?' · '+version.code.split(' · ').at(-1):''}</button>)}{item.kind==='knowledge'&&same&&badges(item.id)}</div>{item.matchedVariants>item.variants.length&&<p className="small muted">{uiText("本对象已显示 ")}{item.variants.length}/{item.matchedVariants}{uiText(" 条匹配内容；其余准确历史可从原对象继续查阅。")}</p>}</div><Icon name="chevron"/></div></article>)}</div>}
   {same&&!remote&&!loading&&!failed&&!data.items.length&&<div className="empty"><h3>{uiText("当前范围没有匹配结果")}</h3><p>{uiText("可调整关键词或明确开启正文、历史范围；未改用其他空间。")}</p></div>}
   {same&&<div className="wh-search-pagination">{data.nextOffset!==null&&<button className="btn secondary small" onClick={()=>setQ(old=>({...old,offset:data.nextOffset!}))}>{uiText("更多结果")}</button>}</div>}
  </>}
  {remote&&<div className="wh-search-results">
   <p className="wh-search-note" role="status">{uiLabel(cloud.error)||(!c.view?.verified||!c.view.catalogue?uiText('云端范围未核实，请在知识云设置校验连接并刷新记录。'):
    cloud.page?cloud.page.state==='ok'||cloud.page.state==='empty'?uiText('匹配云端发布 ')+cloud.page.total+uiText(' 项 · ')+formatTime(cloud.page.at):uiText('范围已变或查询未完成，请重查。'):uiText('正在查询云端…'))}</p>
   {[...groups].map(([id,rows])=>local&&same&&visible.items.some(item=>item.kind==='knowledge'&&item.id===id)?null:
    <article className="wh-search-result" key={id}><div className="wh-search-result-row">
     <span className="wh-search-symbol"><Icon name="book"/></span>
     <div><p className="small muted">{uiText("云端知识　")}<span className="code" title={id}>{id.slice(0,8)}</span></p>
      <h3><button type="button" onClick={()=>open(rows[0]!)}>{highlight(rows[0]!.name,q.q)}</button></h3>
      <p className="wh-search-snippet">{highlight(rows[0]!.text||rows[0]!.summary,q.q)}</p>
      <div className="wh-search-versions">{badges(id)}</div>
     </div><Icon name="chevron"/>
    </div></article>)}
   {cloud.page?.next&&<button className="btn secondary small" onClick={()=>void cloud.ask({query:{...search,cursor:cloud.page!.next!},subject:null})}>{uiText("下一页云端发布")}</button>}
   {(cloud.error||cloud.page)&&<button className="text-link small" onClick={()=>void cloud.ask({query:search,subject:null})}>{uiText("重新查云端")}</button>}
  </div>}
  </section>{opened&&<CloudReader c={c} initial={{publicationId:opened.publicationId,assetId:opened.assetId,version:opened.version}} close={()=>open(undefined)}/>}<footer className="wh-search-footer"><span>{uiText("只读查找；打开准确版时继续核当前可读范围。")}</span><span>{uiText("Tab 选择　Esc 关闭")}</span></footer>{reader&&createPortal(compact&&reader.kind==='knowledge'?<KnowledgeSearchReader selection={reader} close={()=>setReader(null)}/>:<MaterialReader selection={{reference:reader,range:{kind:'full'}}} onClose={()=>setReader(null)}/>,document.body)}
 </Dialog>;
}
