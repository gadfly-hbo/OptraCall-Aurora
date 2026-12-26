import {inEnglish,uiText} from './language.ts';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {MaterialDeclarations} from './knowledge-declarations.tsx';
import {PrepareKnowledge} from './material-work.tsx';
import {MaterialUsage} from './material-usage.tsx';
import {useEffect,useId,useRef,useState} from 'react';import {createPortal} from 'react-dom';import type {MaterialSelection,MaterialReference,MaterialSnapshot,MaterialPreview,MaterialCandidate,MaterialRef,MaterialRange,MaterialDirectory,MaterialVersions} from '../shared/material-contracts.ts';import {canonicalJson} from '../shared/canonical-json.ts';import {createMaterialsClient} from './material-api.ts';import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
import {Dialog} from './ui.tsx';import {MarkdownDocument} from './markdown.tsx';import './materials.css';
const api=createMaterialsClient();
export const materialKinds:[MaterialRef['kind'],string][]=[['knowledge','知识资产'],['goal_definition','目标定义'],['goal_observation','实绩观察'],['goal_judgement','目标已有判断'],['case_strategy','Case 策略'],['case_record','Case 决定与反馈'],['case_planning','Case 节点与约定'],['task_brief','Task 说明书'],['delivery','已接收交付材料']];
function rangeDescription(m:Pick<MaterialSnapshot,'range'|'sourceRepresentation'>&Partial<Pick<MaterialSnapshot,'bodySha256'>>){const kind=m.range.kind;if(kind==='summary')return '用户摘要 · 非原完整正文';if(kind==='excerpt')return '明确节选';if(kind==='metadata')return '仅元数据定位';const source=m.sourceRepresentation;return source?.kind==='text'&&source.coverage!=='full'?(source.coverage==='summary'?'来源摘要（已取得范围）':'来源节选（已取得范围）'):source?.kind==='original_bytes'?(m.bodySha256===null?'仅有原件，无可读正文':m.bodySha256?'从原件读取的正文':'原件范围 · 读取时核对正文'):'完整来源内容';}
export function materialRangeLabel(m:Parameters<typeof rangeDescription>[0]){
 return uiText(rangeDescription(m));
}
export function materialKindLabel(kind:MaterialRef['kind']){
 return uiText(materialKinds.find(x=>x[0]===kind)?.[1]??'原资料');
}
// Only translate labels composed by the material directory. Names and excerpts stay verbatim.
export function materialTitle({reference:r,title,versionLabel}:Pick<MaterialCandidate,'reference'|'title'|'versionLabel'>){
 if(!inEnglish())return title;
 if(r.kind==='task_brief')return title.replace(/ · 原说明书正文$/,' · Original task brief');
 if(r.kind==='case_record')return title.replace(/^Case(决定|反馈) /,(_,kind)=>'Case '+uiText(kind).toLowerCase()+' ');
 if(r.kind==='case_planning'&&versionLabel.startsWith('共同约定 v'))return uiText(title);
 if(r.kind==='goal_judgement')return title.replace(/ · 原已有判断$/,' · Original assessment');
 return title;
}
export function materialVersion(text:string){
 if(!inEnglish())return text;
 // A received delivery includes the sender's original title, which can contain any delimiter.
 if(text.startsWith('已接收材料 · '))return text.replace(/^已接收材料/,'Received materials');
 return text.split(' · ').map(part=>part.replace(/^[一-龥A-Za-z]+(?= |$)/,key=>uiText(key))).join(' · ');
}
function materialWarning(text:string){
 if(!inEnglish())return text;
 const match=/^所选准确节点版的原状态：([^；]+)；原动作：([^。]+)。(?:原说明：([\s\S]*))?$/.exec(text);
 if(!match)return uiText(text);
 const [,state,action,reason]=match;
 return 'Original milestone status: '+uiText(state!)+'. Action: '+uiText(action!)+'.'+(reason?' Original note: '+reason:'');
}
const label=(r:MaterialRef)=>`${materialKindLabel(r.kind)} · ${'version'in r?'v'+r.version:uiText('准确原记录')}`;
function Failure({code,retry}:{code:string;retry():void}){return <div className="callout warning" role="alert"><p>{code==='FORBIDDEN'?uiText('没有读取此准确来源的权限，原定位和稿件仍保留。'):code==='NOT_FOUND'||code==='CONTENT_MISSING'?uiText('所选准确版或原件缺失，原定位仍保留，没有改读其他版本。'):code==='REVISION_CONFLICT'||code==='CONTENT_CHANGED'?uiText('原准确材料的接收绑定已有变化，请核对原定位后明确重选。'):code==='INVALID_RESPONSE'?uiText('返回的准确材料未通过内容核对，原选择和稿件仍保留。'):uiText('准确来源暂时读取失败，原定位和稿件仍保留。')}</p><button type="button" className="btn secondary small" onClick={retry}>{uiText("重试准确读取")}</button></div>;}
export function MaterialText({body,prefix}:{body:string;prefix:string}){const [full,setFull]=useState(false);let end=200000;if(/[\uD800-\uDBFF]/u.test(body[end-1]??''))end--;const truncated=!full&&body.length>end;return <>{truncated&&<p className="callout">{uiText("来源正文较长，当前预览前 ")}{end.toLocaleString()}{uiText(" 个字符；准确来源与所选范围保持。")}<button type="button" className="text-link" onClick={()=>setFull(true)}>{uiText("继续查看完整来源内容")}</button></p>}{body?<MarkdownDocument text={truncated?body.slice(0,end):body} prefix={prefix}/>:<p className="small muted">{uiText("此准确来源的正文为空，未取其他版本代替。")}</p>}</>;}
import {ReadButton} from './cloud-read.tsx';
import {useProvision,cloudSummary} from './provision-api.ts';
function ProvisionStatus({reference:r}:{reference:Extract<MaterialRef,{kind:'knowledge'}>}){
 const c=useProvision(r.workspaceId);
 const matches=c.view?.catalogue?.publications.filter(x=>x.assetId===r.id&&x.version===r.version&&x.fingerprint===r.fingerprint&&x.active.length);
 return <><dt>{uiText("本地 / 云端")}</dt><dd><div className="cr-material">{uiText("本地可读 · ")}{uiText(cloudSummary(c,r.id,r.version))}
  {!c.error&&!c.view?.stale&&!!matches?.length&&<span>{uiText(" · 已核主体 ")}{new Set(matches.flatMap(x=>x.active)).size}{uiText(" 个")}</span>}
  <p className="small muted">{uiText("仅提供所选范围，绑定不授予执行者读取权限。")}</p>
  {!c.error&&!c.view?.stale&&!!matches?.length&&<ReadButton c={c} rows={matches}/>}
  <a className="text-link small" href={'/knowledge?asset='+r.id+'&version='+r.version} target="_blank" rel="noopener noreferrer">{uiText("到知识资产准确版（新窗口）")}</a></div></dd></>;
}
function Snapshot({preview,prefix}:{preview:MaterialPreview;prefix:string}){const m=preview.snapshot;return <><h3>{materialTitle(m)}</h3><p><span className="badge subtle">{materialVersion(m.versionLabel)}{m.reference.kind==='knowledge'?' · '+knowledgeCode(m.reference.id):''}{m.reference.kind==='knowledge'&&preview.currentState==='retired'&&<strong>{uiText(" · 已停用")}</strong>}</span> <span className="badge subtle">{materialRangeLabel(m)}</span></p><dl className="task-exact-meta"><dt>{uiText("记录人")}</dt><dd>{m.actor.name}</dd><dt>{uiText("本地记录")}</dt><dd>{formatTime(m.recordedAt)}</dd><dt>{uiText("事实日期")}</dt><dd>{m.factAt??uiText('原来源未记录')}</dd>{m.reference.kind==='knowledge'&&<ProvisionStatus reference={m.reference}/>}</dl>{m.externalConfirmation.by&&<p className="small muted">{m.reference.kind==='goal_judgement'?uiText('原评估人'):uiText('原声明确认人')} {m.externalConfirmation.by} · {m.externalConfirmation.at??uiText('确认日期未记录')}</p>}{preview.warnings.map((text,i)=><p className="callout warning" key={i}>{materialWarning(text)}</p>)}{m.body===null?<p className="callout">{m.range.kind==='metadata'?uiText('本次只保留元数据定位，没有提供来源正文。'):uiText('此准确来源没有可读正文，原件范围保留，没有补造全文。')}</p>:<MaterialText body={m.body} prefix={prefix}/>}<MaterialDeclarations material={m}/><details><summary>{uiText("准确来源身份与范围")}</summary><dl className="material-identities"><dt>{uiText("来源")}</dt><dd><code>{canonicalJson(m.reference)}</code></dd><dt>{uiText("来源指纹")}</dt><dd><code>{m.sourceFingerprint}</code></dd><dt>{uiText("正文指纹")}</dt><dd><code>{m.bodySha256??uiText('本次无正文')}</code></dd>{m.content&&<><dt>{uiText("原件")}</dt><dd>{m.content.name} · {m.content.sizeBytes} bytes · SHA256 {m.content.sha256}</dd></>}</dl></details></>;}
export function MaterialReader({selection,known,onClose}:{selection:MaterialSelection;known?:MaterialReference;onClose():void}){const id=useId(),[data,setData]=useState<MaterialPreview|null>(null),[failure,setFailure]=useState<string|null>(null),[retry,setRetry]=useState(0),[nested,setNested]=useState<MaterialRef|null>(null);useEffect(()=>{const abort=new AbortController();setData(null);setFailure(null);void api.read(selection.reference.workspaceId,selection,abort.signal).then(x=>{if(!abort.signal.aborted)setData(x);}).catch(e=>{if(!abort.signal.aborted)setFailure(e.code??'NETWORK_ERROR');});return()=>abort.abort();},[canonicalJson(selection),retry]);return <Dialog drawer title={uiText("参考资料 · 准确版本")} onClose={onClose}><div className="dialog-body material-reader"><p className="eyebrow">{uiText("固定准确来源 · 只读")}</p>{data?<Snapshot preview={data} prefix={'material-read-'+id}/>:<><h3>{known?materialTitle(known):label(selection.reference)}</h3><p className="small muted">{known?materialVersion(known.versionLabel):uiText('原准确定位保留')}</p>{failure?<Failure code={failure} retry={()=>setRetry(n=>n+1)}/>:<p role="status">{uiText("正在读取所选准确来源…")}</p>}</>}<PrepareKnowledge selection={selection} {...(data?{preview:data}:{})}/><MaterialUsage reference={selection.reference} onRead={setNested}/>{nested&&createPortal(<MaterialReader selection={{reference:nested,range:{kind:'full'}}} onClose={()=>setNested(null)}/>,document.body)}<p className="small muted">{uiText("资料绑定不自动发布、授予外部访问或改变业务归属。")}</p><button type="button" className="btn secondary small" onClick={onClose}>{uiText("关闭并继续原工作")}</button></div></Dialog>;}
function ScopeDialog({reference:initialReference,onClose,onAdd,disabled}:{reference:MaterialRef;onClose():void;onAdd(s:MaterialSelection):void;disabled:boolean}){const [reference,setReference]=useState(initialReference),[versions,setVersions]=useState<MaterialVersions|null>(null),[versionsFailed,setVersionsFailed]=useState(false),[versionsTick,setVersionsTick]=useState(0),[versionsLoading,setVersionsLoading]=useState(false);useEffect(()=>{if(['goal_observation','goal_judgement','delivery'].includes(initialReference.kind))return;const abort=new AbortController();setVersions(null);setVersionsFailed(false);void api.versions(initialReference.workspaceId,initialReference,undefined,abort.signal).then(x=>{if(!abort.signal.aborted)setVersions(x);}).catch(()=>{if(!abort.signal.aborted)setVersionsFailed(true);});return()=>abort.abort();},[canonicalJson(initialReference),versionsTick]);async function moreVersions(){if(!versions?.next||versionsLoading)return;setVersionsLoading(true);try{const next=await api.versions(initialReference.workspaceId,initialReference,versions.next);setVersions({...next,items:[...versions.items,...next.items]});setVersionsFailed(false);}catch{setVersionsFailed(true);}finally{setVersionsLoading(false);}}const id=useId(),[data,setData]=useState<MaterialPreview|null>(null),[failure,setFailure]=useState<string|null>(null),[retry,setRetry]=useState(0),[kind,setKind]=useState<MaterialRange['kind']>('full'),[excerpt,setExcerpt]=useState(''),[summary,setSummary]=useState('');useEffect(()=>{const abort=new AbortController();setData(null);setFailure(null);void api.read(reference.workspaceId,{reference,range:{kind:'full'}},abort.signal).then(x=>{if(!abort.signal.aborted)setData(x);}).catch(e=>{if(!abort.signal.aborted)setFailure(e.code??'NETWORK_ERROR');});return()=>abort.abort();},[canonicalJson(reference),retry]);const body=data?.snapshot.body??null,start=body!==null&&excerpt?body.indexOf(excerpt):-1,range:MaterialRange=kind==='excerpt'?{kind,start:start<0?0:[...body!.slice(0,start)].length,end:start<0?0:[...body!.slice(0,start+excerpt.length)].length}:kind==='summary'?{kind,text:summary}:{kind},valid=!!data&&!disabled&&(kind==='metadata'||kind==='summary'&&!!summary.trim()||body!==null&&(kind==='full'||kind==='excerpt'&&start>=0&&!!excerpt));return <Dialog drawer className="material-scope-dialog" title={uiText("选择准确材料范围")} onClose={onClose}><div className="dialog-body material-reader"><p>{uiText("选入原编辑稿，保存后才属于新的准确版本；不外发。")}</p>{versions&&<label className="field"><span>{uiText("准确来源版本")}</span><select aria-label={uiText("准确来源版本")} disabled={disabled} value={canonicalJson(reference)} onChange={e=>setReference(JSON.parse(e.target.value) as MaterialRef)}>{!versions.items.some(x=>canonicalJson(x.reference)===canonicalJson(reference))&&<option value={canonicalJson(reference)}>{uiText("原选定准确版 · ")}{label(reference)}</option>}{versions.items.map(x=><option key={canonicalJson(x.reference)} value={canonicalJson(x.reference)}>{materialTitle(x)} · {materialVersion(x.versionLabel)}{x.reference.kind==='knowledge'?' · '+knowledgeCode(x.reference.id):''}</option>)}</select></label>}{versionsFailed&&<p className="callout warning">{uiText("版本清单暂不可读，原所选定位保持。")}<button type="button" className="text-link" onClick={()=>setVersionsTick(n=>n+1)}>{uiText("重试来源版本")}</button></p>}{versions?.next&&<button type="button" className="text-link small" disabled={versionsLoading} onClick={()=>void moreVersions()}>{uiText("读取更早来源版本")}</button>}{data?<><label className="field"><span>{uiText("选取范围")}</span><select aria-label={uiText("选取范围")} value={kind} onChange={e=>setKind(e.target.value as MaterialRange['kind'])}><option value="full">{uiText("完整来源内容 · 保持实际取得范围")}</option><option value="excerpt">{uiText("明确节选")}</option><option value="summary">{uiText("我提供的摘要 · 非原完整正文")}</option><option value="metadata">{uiText("仅元数据定位")}</option></select></label>{kind==='excerpt'&&<label className="field"><span>{uiText("节选原文")}</span><textarea aria-label={uiText("节选原文")} value={excerpt} maxLength={200000} onChange={e=>setExcerpt(e.target.value)} placeholder={uiText("粘贴下方原文中的准确片段")}/><small>{excerpt&&start<0?uiText('这段内容未在准确原文中找到，请核对。'):start>=0?`${uiText("按原文首次匹配，准确范围 ")}${'start'in range?range.start:0}–${'end'in range?range.end:0}。`:uiText('不会改写或补全原文。')}</small></label>}{kind==='summary'&&<label className="field"><span>{uiText("用户提供的摘要")}</span><textarea aria-label={uiText("用户提供的摘要")} value={summary} maxLength={200000} onChange={e=>setSummary(e.target.value)}/><small>{uiText("摘要与原来源分别记录，不冒充来源全文。")}</small></label>}<p className="small muted">{uiText("下方是准确原来源，供核对；加入编辑稿的范围以上方选择为准。")}</p><Snapshot preview={data} prefix={'material-scope-'+id}/></>:failure?<Failure code={failure} retry={()=>setRetry(n=>n+1)}/>:<p role="status">{uiText("正在核对准确来源…")}</p>}</div><footer className="dialog-footer material-scope-actions"><button type="button" className="btn secondary" onClick={onClose}>{uiText("取消并返回原稿")}</button><button type="button" className="btn primary" disabled={!valid} onClick={()=>{if(valid)onAdd({reference,range});}}>{uiText("加入编辑稿")}</button></footer></Dialog>;}
// Current management state is not part of a saved reference. Read only version metadata.
function KnowledgeStatus({reference}:{reference:Extract<MaterialRef,{kind:'knowledge'}>}){
 const {workspaceId,id,version,fingerprint}=reference;
 const row=useRef<HTMLSpanElement>(null),[state,setState]=useState<string|null>(null);
 useEffect(()=>{
  // Large saved lists and collapsed panels must not fetch every knowledge history at mount.
  const ref={kind:'knowledge' as const,workspaceId,id,version,fingerprint};
  let active:AbortController|undefined;
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    active?.abort();
    if(!entry.isIntersecting)continue;
    active=new AbortController();
    const {signal}=active;
    setState(null);
    api.versions(workspaceId,ref,version===Number.MAX_SAFE_INTEGER?undefined:version+1,signal).then(page=>{
     if(!signal.aborted)setState(page.items.find(i=>i.reference.kind==='knowledge'&&i.reference.version===version&&i.reference.fingerprint===fingerprint)?.currentState??'unknown');
    }).catch(()=>{if(!signal.aborted)setState('unknown');});
   }
  });
  observer.observe(row.current!.parentElement!);
  return ()=>{observer.disconnect();active?.abort();};
 },[workspaceId,id,version,fingerprint]);
 return <span ref={row}>{state==='retired'?<strong>{uiText(" · 已停用")}</strong>:state==='unknown'?uiText(' · 当前状态未核实'):null}</span>;
}
// Each directory continues to enforce its own read scope and pagination.
function MaterialMatches({w,search,row}:{w:string;search:{query:string;filter:string};row(c:MaterialCandidate):React.ReactNode}){
 const {query,filter}=search;
 return <>{materialKinds.filter(([kind])=>!filter||filter===kind).map(([kind,title])=>
  <MatchingSource key={JSON.stringify([w,query,kind,filter])} {...{kind,title,w,query,row}} single={!!filter}/>)}</>
}
function MatchingSource({w,kind,title,query,row,single}:{w:string;kind:MaterialRef['kind'];title:string;query:string;row(c:MaterialCandidate):React.ReactNode;single:boolean}){
 const [page,setPage]=useState<MaterialDirectory>(),[failed,fail]=useState(false),[retry,reload]=useState(0),[offset,move]=useState(0);
 const limit=single?10:3;
 useEffect(()=>{
  const abort=new AbortController();fail(false);
  const timer=setTimeout(()=>void api.directory(w,{kind,q:query,offset,limit},abort.signal)
   .then(result=>{if(!abort.signal.aborted)setPage(result)},()=>{if(!abort.signal.aborted)fail(true)}),query?220:0);
  return()=>{clearTimeout(timer);abort.abort()};
 },[w,kind,query,offset,limit,retry]);
 if(failed)return <button type="button" onClick={()=>reload(retry+1)}>{uiText(title)}{uiText("暂不可读，重试")}</button>;
 if(!page||!single&&!offset&&!page.items.length)return null;
 return <section><h4>{uiText(title)} · {page.matched}</h4>{page.items.map(row)}
  {offset>0&&<button type="button" onClick={()=>move(Math.max(0,offset-limit))}>{uiText("上一页")}</button>}
  {page.nextOffset!==null&&<button type="button" onClick={()=>move(page.nextOffset!)}>{uiText("下一页")}</button>}
 </section>
}
export function MaterialNotice({selection,epoch}:{selection:MaterialSelection;epoch:number}){
 const node=useRef<HTMLSpanElement>(null),[note,set]=useState('');
 useEffect(()=>{
  const abort=new AbortController();set('');
  const observer=new IntersectionObserver(entries=>{
   if(!entries.some(x=>x.isIntersecting))return;
   observer.disconnect();
   void api.read(selection.reference.workspaceId,selection,abort.signal).then(x=>{
    if(abort.signal.aborted)return;
    const version='version' in selection.reference?selection.reference.version:null;
    set(x.state==='body_missing'?'原件缺失':x.currentState==='retired'?'已停用':
     x.currentState&&['corrected_or_withdrawn','withdrawn','replaced','inactive','cancelled'].includes(x.currentState)?'原来源已变更':
     version&&x.currentVersion&&version<x.currentVersion?'有新版，仍引用原版':'');
   },err=>{if(!abort.signal.aborted)set(err.code==='FORBIDDEN'?'无权读取':err.code==='NOT_FOUND'||err.code==='CONTENT_MISSING'?'原件缺失':
     err.code==='CONTENT_CHANGED'||err.code==='REVISION_CONFLICT'?'来源已变更':'暂不可读')});
  });
  observer.observe(node.current!.parentElement!);
  return()=>{observer.disconnect();abort.abort()};
 },[canonicalJson(selection),epoch]);
 return <span className="td-alert" ref={node}>{note}</span>
}
export function MaterialPicker({search,workspaceId:w,selected,known=[],disabled=false,kinds,onChange}:{search?:{query:string;filter:string};kinds?:MaterialRef['kind'][];workspaceId:string;selected:MaterialSelection[];known?:MaterialReference[];disabled?:boolean;onChange(s:MaterialSelection[]):void}){const [kind,setKind]=useState<MaterialRef['kind']>(kinds?.[0]??'knowledge'),[query,setQuery]=useState(''),[offset,setOffset]=useState(0),[page,setPage]=useState<MaterialDirectory|null>(null),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0),[scope,setScope]=useState<MaterialRef|null>(null),[reader,setReader]=useState<MaterialSelection|null>(null);useEffect(()=>{if(search)return;const abort=new AbortController();setPage(null);setFailed(false);void api.directory(w,{kind,q:query,offset,limit:10},abort.signal).then(x=>{if(!abort.signal.aborted)setPage(x);}).catch(()=>{if(!abort.signal.aborted)setFailed(true);});return()=>abort.abort();},[w,kind,query,offset,retry,!!search]);function add(s:MaterialSelection){if(disabled)return;const key=canonicalJson(s);onChange([...selected.filter(x=>canonicalJson(x)!==key),s]);setScope(null);}
 function row(c:MaterialCandidate){return <article className="material-candidate" key={canonicalJson(c.reference)}><strong>{search&&c.sourceContext?.taskName||materialTitle(c)}</strong><p className="small muted">{search&&c.sourceContext?.taskName?materialTitle(c)+' · ':null}{materialVersion(c.versionLabel)}{c.reference.kind==='knowledge'&&c.currentState==='retired'&&<strong>{uiText(" · 已停用")}</strong>}{c.sourceContext?.caseName?' · '+c.sourceContext.caseName:''}</p><div className="material-actions"><button type="button" className="text-link small" onClick={()=>setReader({reference:c.reference,range:{kind:'full'}})}>{uiText("查看准确版")}</button><button type="button" className="btn secondary small" disabled={disabled||selected.length>=64} onClick={()=>setScope(c.reference)}>{uiText("选入编辑稿")}</button></div></article>}
 return <section className="material-picker" aria-label={uiText("准确材料选取")}>{search?<MaterialMatches w={w} search={search} row={row}/>:<><h4>{uiText("准确材料")}</h4><p className="small muted">{uiText("按需选入目标、知识或实际工作材料，业务归属保持。")}</p><label className="field"><span>{uiText("材料类型")}</span><select aria-label={uiText("材料类型")} value={kind} disabled={disabled} onChange={e=>{setKind(e.target.value as MaterialRef['kind']);setOffset(0);}}>{materialKinds.filter(([id])=>!kinds||kinds.includes(id)).map(([id,name])=><option key={id} value={id}>{uiText(name)}</option>)}</select></label><input type="search" aria-label={uiText("搜索准确材料")} placeholder={uiText("查找资料名称或来源…")} value={query} onChange={e=>{setQuery(e.target.value);setOffset(0);}} maxLength={200}/>{failed?<p className="callout warning">{uiText("目录暂不可读，已选准确来源与原稿保留。")}<button type="button" className="text-link" onClick={()=>setRetry(n=>n+1)}>{uiText("重试准确材料目录")}</button></p>:!page?<p role="status" className="small muted">{uiText("正在读取材料目录…")}</p>:<>{page.items.map((c:MaterialCandidate)=>row(c))}{!page.items.length&&<p className="small muted">{uiText("当前筛选下没有材料，仍可先写正文。")}</p>}<div className="material-actions">{offset>0&&<button type="button" className="text-link small" onClick={()=>setOffset(Math.max(0,offset-10))}>{uiText("上一页材料")}</button>}{page.nextOffset!==null&&<button type="button" className="text-link small" onClick={()=>setOffset(page.nextOffset!)}>{uiText("下一页材料")}</button>}</div></>}</>}{(!search||selected.length>0)&&<h4>{uiText("已选准确材料 · ")}{selected.length}</h4>}{selected.map((s,i)=>{const m=known.find(m=>canonicalJson(m.reference)===canonicalJson(s.reference)&&canonicalJson(m.range)===canonicalJson(s.range));return <article className="material-selected" key={canonicalJson(s)}><strong>{m?materialTitle(m):label(s.reference)}</strong><p className="small muted">{m?materialVersion(m.versionLabel):label(s.reference)}{s.reference.kind==='knowledge'?' · '+knowledgeCode(s.reference.id):''}{s.reference.kind==='knowledge'&&<KnowledgeStatus reference={s.reference}/>} · {materialRangeLabel({range:s.range,...(m?.sourceRepresentation?{sourceRepresentation:m.sourceRepresentation,bodySha256:m.bodySha256}:{})})}</p><div className="material-actions"><button type="button" className="text-link small" onClick={()=>setReader(s)}>{uiText("查看准确版")}</button><button type="button" className="text-link small" disabled={disabled} onClick={()=>onChange(selected.filter((_,n)=>n!==i))}>{uiText("移除本项")}</button></div></article>;})}{scope&&createPortal(<ScopeDialog reference={scope} onClose={()=>setScope(null)} disabled={disabled} onAdd={add}/>,document.body)}{reader&&createPortal(<MaterialReader selection={reader} onClose={()=>setReader(null)}/>,document.body)}</section>;}
export function MaterialReferences({materials}:{materials:MaterialReference[]}){const [reader,setReader]=useState<MaterialReference|null>(null);return <>{materials.map(m=><article className="material-reference" key={m.key}><strong>{materialTitle(m)}</strong><p className="small muted">{materialVersion(m.versionLabel)}{m.reference.kind==='knowledge'?' · '+knowledgeCode(m.reference.id):''}{m.reference.kind==='knowledge'&&<KnowledgeStatus reference={m.reference}/>} · {materialRangeLabel(m)}</p><p className="small muted">{uiText("原准确定位已保存，读取时核对当前可读性。")}</p><button type="button" className="text-link small" onClick={()=>setReader(m)}>{uiText("查看准确版")}</button></article>)}{reader&&<MaterialReader selection={{reference:reader.reference,range:reader.range}} known={reader} onClose={()=>setReader(null)}/>}</>;}

export function MaterialUsagePanel({reference,expanded=false}:{reference:MaterialRef;expanded?:boolean}){const [read,setRead]=useState<MaterialRef|null>(null);return <><MaterialUsage key={canonicalJson(reference)} reference={reference} expanded={expanded} onRead={setRead}/>{read&&createPortal(<MaterialReader selection={{reference:read,range:{kind:'full'}}} onClose={()=>setRead(null)}/>,document.body)}</>;}
