import {Reuse} from './linked-method.tsx';
import {uiText,uiLabel} from './language.ts';
import {MethodUsage} from './personal-link.tsx';
import {CaseTools} from './six-cases.tsx';
import {useContext} from 'react';
import {KnowledgeActions,UseKnowledge} from './six-knowledge.tsx';
import {Option,Sheet,Spark} from './six-layer.tsx';
import {Reading,useImpact} from './knowledge-questions.tsx';
import {ObjectLimit} from './assistant-policy.tsx';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {AssistantEntry} from './assistant.tsx';
import {KnowledgeDeclarations} from './knowledge-declarations.tsx';
import {SemanticStatus} from './semantic-search.tsx';
import {MaterialReferences} from './material-sources.tsx';
import {KnowledgePackageDeclaration} from './knowledge-package-declaration.tsx';
import {createKnowledgeManagementClient} from './knowledge-management-api.ts';
import {KnowledgeComparePicker,KnowledgeComparisonReader,KnowledgeKnownReferencesReader,KnowledgeSnapshotActions} from './knowledge-tools.tsx';
import {KnowledgeDialogPortal} from './knowledge-sources.tsx';
import {knowledgeManagementLabels} from './knowledge-management-form.tsx';
import type {KnowledgeManagementAction,KnowledgeManagementView,KnowledgeManagementHistory} from '../shared/knowledge-management-contracts.ts';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
import {Dialog} from './ui.tsx';
import {MarkdownDocument} from './markdown.tsx';
import {createKnowledgeClient} from './knowledge-api.ts';
import {KnowledgeSourcePreviewDialog} from './knowledge-sources.tsx';
import type {KnowledgeSourceRef} from '../shared/knowledge-source-contracts.ts';
import {ManagementClientError} from './management-api.ts';
import type {KnowledgeDetail,KnowledgeHistory} from '../shared/knowledge-contracts.ts';
import type {StoredContent} from '../shared/content-contracts.ts';
import {KNOWLEDGE_EDITOR_CHARACTERS} from '../shared/knowledge-contracts.ts';
const api=createKnowledgeClient(),management=createKnowledgeManagementClient();
const failure=(e:unknown)=>e instanceof ManagementClientError&&e.code==='FORBIDDEN'?'当前没有此准确版本的读取权限。':e instanceof ManagementClientError&&e.code==='NOT_FOUND'?'此准确版本不存在或当前不可读；没有切换为其他版本。':'准确版本读取暂时失败或内容校验未通过；可以重试，不会改读最新版本。';
import {ReaderProvision} from './cloud-provision.tsx';
export function KnowledgeReader({workspaceId,id,version,onClose,onVersion,onPrepare,onManage,onReference,refresh=0,verified,managementEvent}:{workspaceId:string;id:string;version:number;managementEvent?:string|undefined;onClose():void;onVersion(n:number):void;onPrepare(detail:KnowledgeDetail):void;onManage(detail:KnowledgeDetail,action:KnowledgeManagementAction):void;onReference(id:string,n:number):void;refresh?:number;verified:boolean}){
 const [data,setData]=useState<KnowledgeDetail|null>(null),[error,setError]=useState(''),[tick,setTick]=useState(0),[history,setHistory]=useState(!!managementEvent),[notice,setNotice]=useState(''),[source,setSource]=useState<KnowledgeSourceRef|null>(null);
 const [managementView,setManagementView]=useState<KnowledgeManagementView|null>(null),[managementFailed,setManagementFailed]=useState(false),[managementTick,setManagementTick]=useState(0),[comparePicker,setComparePicker]=useState<number|undefined|null>(null),[comparison,setComparison]=useState<{left:number;right:number}|null>(null),[references,setReferences]=useState(false);
 useEffect(()=>{const c=new AbortController();setManagementView(null);setManagementFailed(false);void management.view(workspaceId,id,c.signal).then(x=>{if(!c.signal.aborted)setManagementView(x);}).catch(()=>{if(!c.signal.aborted)setManagementFailed(true);});return()=>c.abort();},[workspaceId,id,refresh,managementTick]);
 const downloadAbort=useRef(new AbortController());useEffect(()=>()=>downloadAbort.current.abort(),[]);
 useEffect(()=>{const controller=new AbortController();setData(null);setError('');void api.version(workspaceId,id,version,controller.signal).then(x=>{if(!controller.signal.aborted)setData(x);}).catch(e=>{if(!controller.signal.aborted)setError(failure(e));});return()=>controller.abort();},[workspaceId,id,version,tick]);
 async function download(c:StoredContent){const signal=downloadAbort.current.signal;try{const response=await fetch(api.originalPath(id,version,c.id),{signal});if(!response.ok){const value=await response.json();throw new ManagementClientError(value?.error?.code??'NETWORK_ERROR',response.status);}const bytes=await response.arrayBuffer(),sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');signal.throwIfAborted();if(bytes.byteLength!==c.sizeBytes||sha!==c.sha256)throw Error('Original mismatch');const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'})),link=document.createElement('a');link.href=url;link.download=c.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('已读取并核对准确原件，下载已交给浏览器；不代表对外提供或他人收到。');}catch(e){if(signal.aborted)return;setNotice(e instanceof ManagementClientError&&e.code==='FORBIDDEN'?'当前无权读取这个原件，已独立接收的正文仍保留。':e instanceof ManagementClientError&&e.code==='CONTENT_MISSING'?'原件字节当前缺失，未提供替代文件；已独立接收的正文仍保留。':'这个原件暂时不可读或校验失败，未下载替代内容；确认正文仍保留。');}}
 const actions=useContext(KnowledgeActions),tools=useContext(CaseTools);
 const rights=useImpact(workspaceId,actions?[id]:[],refresh+managementTick);
 const [panel,open]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),retry=useRef<HTMLButtonElement>(null),entered=useRef(false);
 useLayoutEffect(()=>{
  const target=heading.current??retry.current;
  if(!target||entered.current)return;
  entered.current=!!heading.current;
  const active=document.activeElement;
  if(active===document.body||active?.closest('.sk-catalog')||active?.id==='main-content'){
   target.focus({preventScroll:true});
  }
 },[data,error]);
 const close=()=>open('');
 const active=verified&&!!managementView&&!managementView.state.retired;
 const exportable=active&&!managementView?.state.outboundBlocked&&rights.result?.[0]?.restricted===false;
 const overlays=<>{history&&data&&<KnowledgeHistoryReader workspaceId={workspaceId} id={id} target={managementEvent?{id:managementEvent,version}:undefined} onClose={()=>setHistory(false)} onCompare={()=>{setHistory(false);setComparePicker(undefined);}} onNote={()=>{setHistory(false);onManage({...data,item:managementView?.item??data.item},'note');}} open={n=>{setHistory(false);onVersion(n);}}/>}{source&&<KnowledgeSourcePreviewDialog workspaceId={workspaceId} reference={source} onClose={()=>setSource(null)} returnLabel={uiText("返回知识准确版本")}/>}{comparePicker!==null&&<KnowledgeComparePicker workspaceId={workspaceId} id={id} version={comparePicker} onClose={()=>setComparePicker(null)} onChoose={(left,right)=>{setComparePicker(null);setComparison({left,right});}}/>}{comparison&&<KnowledgeComparisonReader workspaceId={workspaceId} id={id} left={comparison.left} right={comparison.right} allow={exportable} onPick={()=>{setComparison(null);setComparePicker(version)}} onImpact={()=>{setComparison(null);open('引用与影响')}} onClose={()=>setComparison(null)} onHistory={()=>{setComparison(null);setHistory(true);}} onVersion={n=>{setComparison(null);onVersion(n);}}/>}{references&&data&&<KnowledgeKnownReferencesReader workspaceId={workspaceId} id={id} version={version} fingerprint={data.version.fingerprint} onClose={()=>setReferences(false)} onOpen={(other,n)=>{setReferences(false);onReference(other,n);}}/>}</>;

 if(actions)return <article className="sk-reader">
 <header><button aria-label={uiText("返回目录")} onClick={onClose}>{uiText("←　返回目录")}</button>
 {data&&<>{exportable&&<Spark name={uiText("解读本版")} click={()=>open('解读本版')}/>}
 <button disabled={!active} onClick={()=>open('用于任务')}>{uiText("用于任务")}</button>
 <button aria-label={uiText("知识更多操作")} onClick={()=>open('更多')}>···</button></>}</header>
 {!data&&(!error?<p>{uiText("正在核对准确版本…")}</p>:<p role="alert">{uiLabel(error)}<button ref={retry} onClick={()=>setTick(n=>n+1)}>{uiText("重试准确知识版本")}</button></p>)}
 {data&&<>
 <h1 ref={heading} tabIndex={-1}>{data.version.snapshot.name}</h1>
 <div className="sk-meta"><button onClick={()=>setHistory(true)}>v{version}　⌄</button>
 {data.item.currentVersion!==version&&<button onClick={()=>onVersion(data.item.currentVersion)}>{uiText("查看当前版 v")}{data.item.currentVersion}</button>}
 {data.version.snapshot.scope} {data.version.snapshot.conditions} {managementView?.state.archived&&uiText(' · 已归档')}</div>
    {managementView?.state.outboundBlocked&&<p className="callout warning">{uiText("已禁止外发 · 全部版本仅限本地使用。已发副本与已有云授权请另行处理。")}</p>}
    {managementView?.state.retired&&<p className="callout warning">{uiText("当前停用说明：")}{managementView.state.retirementNote}{uiText("。原确认正文与准确引用保持，停用不表示云端撤权。")}</p>}
    {managementFailed&&<p className="callout warning" role="alert">{uiText("当前管理状态暂不可核对，准确正文仍可读。")}<button type="button" className="text-link" onClick={()=>setManagementTick(x=>x+1)}>{uiText("重试知识管理状态")}</button></p>}
    {notice&&<p role="status" className="callout warning">{uiLabel(notice)}</p>}
    <KnowledgeText data={data}/>
 {tools&&data.version.snapshot.category==='方法知识'&&<><Reuse id={id} version={version} /><MethodUsage key={id+version} id={id} version={version} go={p=>tools.go(p)}/></>}

 {rights.result?.[0]?.restricted&&!managementView?.state.outboundBlocked&&<p>{uiText("来源受限 · 仅限本地使用")}</p>}
 <button className="sk-source" onClick={()=>open('来源与原件')}>{uiText("来源　")}{data.version.snapshot.source||uiText('查看原件与依据')}　›</button>
 {data.version.snapshot.outcomes?.map(o=><button key={o.record} className="text-link" onClick={()=>tools?.go('/tasks/'+o.taskId)}>{uiText("返回原任务")}</button>)}
 <Reading detail={data} canAnalyze={exportable} mode={panel} close={close}/>
 {panel==='用于任务'&&<UseKnowledge data={data} close={close}/>}
 {['更多','来源与原件','管理','提供给外部'].includes(panel)&&<Sheet title={uiText(panel)} style="panel" close={close} back={panel==='更多'?undefined:()=>open('更多')}>
 {panel==='更多'&&<>
 {version===data.item.currentVersion&&<button className="sx-option" disabled={!active||data.version.snapshot.body.length>KNOWLEDGE_EDITOR_CHARACTERS} onClick={()=>onPrepare({...data,item:managementView!.item})}>{uiText("修订")}</button>}
 <Option name={uiText("版本与记录")} click={()=>{close();setHistory(true)}}/>
 {data.item.currentVersion>1&&<Option name={uiText("版本差异")} click={()=>{close();setComparison(version>1?{left:version-1,right:version}:{left:1,right:2})}}/>}
 <Option name={uiText("来源与原件")} click={()=>open('来源与原件')}/>
 <Option name={uiText("引用与影响")} click={()=>open('引用与影响')}/>
 <Option name={uiText("提供给外部")} click={()=>open('提供给外部')}/>
 <Option name={uiText("管理")} click={()=>open('管理')}/>
 {exportable&&<KnowledgeSnapshotActions data={data} onNotice={message=>{setNotice(message);close()}}/>}
 </>}
 {panel==='管理'&&<div className="sk-manage"><ObjectLimit target={'knowledge:'+id}/>{(['note',managementView?.state.outboundBlocked?'unrestrict':'restrict',managementView?.state.archived?'unarchive':'archive',managementView?.state.retired?'restore':'retire'] as KnowledgeManagementAction[]).map(action=><button type="button" className="btn secondary small" key={action} disabled={!verified||!managementView} onClick={()=>{close();onManage({...data,item:managementView!.item},action)}}>{action==='note'?uiText('记录管理说明'):knowledgeManagementLabels[action]}</button>)}</div>}
 {panel==='来源与原件'&&<><button className="text-link" onClick={()=>{close();setReferences(true)}}>{uiText("关联知识与材料")}</button>    <dl className="knowledge-metadata"><div><dt>{uiText("分类 / 负责人")}</dt><dd title={id}>{knowledgeCode(id)} · {uiText(data.version.snapshot.category)} · {data.version.snapshot.owner??uiText('待指定')}</dd></div><div><dt>{uiText("来源声明")}</dt><dd>{data.version.snapshot.source||uiText('未记录')}</dd></div><div><dt>{uiText("本地接收")}</dt><dd>{data.version.actor.name} · {formatTime(data.version.recordedAt)}</dd></div><div><dt>{uiText("外部确认")}</dt><dd>{data.version.snapshot.externalConfirmation.by??uiText('确认人未记录')} · {data.version.snapshot.externalConfirmation.at??uiText('确认时间未记录')}</dd></div><div><dt>{uiText("适用范围")}</dt><dd>{data.version.snapshot.scope||uiText('范围未记录')}</dd></div><div><dt>{uiText("条件 / 期限")}</dt><dd>{data.version.snapshot.conditions||uiText('条件未记录')}{(data.version.snapshot.validFrom||data.version.snapshot.validUntil)&&` · ${data.version.snapshot.validFrom??uiText('开始未记录')}—${data.version.snapshot.validUntil??uiText('结束未记录')}`}</dd></div>{!!data.version.snapshot.tags.length&&<div><dt>{uiText("业务标签")}</dt><dd>{data.version.snapshot.tags.join('、')}</dd></div>}</dl>
    <details className="knowledge-detail-section"><summary>{uiText("准确来源与原件")}</summary><MaterialReferences materials={data.version.snapshot.materials??[]}/><p>{uiText("来源声明：")}{data.version.snapshot.source||uiText('未记录')}{uiText("。来源文字不等于平台核真或原件授权。")}</p>{data.version.snapshot.sources?.map((s,i)=><article className="knowledge-file" key={i}><strong>{s.title} · v{s.reference.version}</strong><p>{uiText("此版接收时选定的准确来源 · ")}{s.representation.kind==='confirmed_body'?uiText('知识确认正文'):s.representation.kind==='original_bytes'?uiText('原件字节'):s.representation.coverage==='full'?uiText('已保全全文'):s.representation.coverage==='excerpt'?uiText('已保全节选'):uiText('仅摘要')}</p><button type="button" className="btn secondary small" onClick={()=>setSource(s.reference)}>{uiText("查看原准确来源")}</button><p className="muted">{uiText("原来源预览另核当前资格；后来失读不抹上方独立确认正文。")}</p>{s.origin.kind==='package'&&<KnowledgePackageDeclaration origin={s.origin}/>}<details><summary>{uiText("接收时来源身份与依据")}</summary><p>{uiText("原本地接收：")}{s.origin.actor.name} · {formatTime(s.origin.recordedAt)}</p><p>{s.textSha256?uiText('所选可读文本校验：')+s.textSha256:uiText('此来源未得到可靠可读正文；没有文本全文承诺。')}</p></details></article>)}{data.version.snapshot.originals.length?data.version.snapshot.originals.map(c=><article className="knowledge-file" key={c.id}><strong>{c.name}</strong><p>{uiText("接收此版时已保全原件字节 · ")}{c.sizeBytes} bytes</p><p className="muted">{uiText("当前读取资格与字节会另行核对；原件不替代上方确认正文。")}</p><button className="btn secondary small" onClick={()=>void download(c)}>{uiText("读取并下载准确原件")}</button><details><summary>{uiText("文件身份与实际范围")}</summary><p>SHA-256：{c.sha256}</p><p>{c.representation.kind==='text'?`${uiText("文本 · ")}${c.representation.coverage==='full'?uiText('已保全全文'):c.representation.coverage==='excerpt'?uiText('已保全节选'):uiText('仅摘要')}`:uiText('原件字节，未声称已解析全文')}</p></details></article>):<p>{data.version.snapshot.sources?.length?uiText('此版未另附本地原件；所选准确来源与确认正文分别保留。'):uiText('此版未记录已保全原件；确认正文独立保留。')}</p>}</details>
    <details className="knowledge-detail-section"><summary>{uiText("概念、别名与关系依据")}</summary>{data.version.snapshot.sources?.some(s=>s.origin.kind==='package'&&s.origin.actualScope.includes('declared_semantics'))&&<KnowledgeDeclarations key={[workspaceId,id,version,refresh,managementTick].join('/')} workspaceId={workspaceId} id={id} version={version} fingerprint={data.version.fingerprint}/>}{(['concepts','aliases','entities','mappings','relations','note','rawJson'] as const).map((key,i)=><div key={key}><h4>{uiLabel(['概念','别名','业务实体','映射','关系与依据','语义说明','外部结构化声明原文'][i])}</h4><p className="body-copy">{data.version.snapshot.semantics[key]||uiText('未记录')}</p></div>)}<p className="muted">{uiText("只保留本版声明。未识别的结构保留原文。查询命中不能证明业务口径正确。")}</p></details>
</>}
 {panel==='提供给外部'&&<><button className="sx-option" onClick={()=>{close();actions.cloud()}}>{uiText("知识云连接　›")}</button>    <ReaderProvision w={workspaceId} id={id} n={version} enabled={exportable}/>
</>}
 </Sheet>}
 </>}
 {overlays}
 </article>;
 return <><Dialog title={uiText("知识 · 本地准确版本")} drawer className="knowledge-reader" onClose={onClose}>
  <div className="dialog-body knowledge-reader-body">
   {!data&&!error&&<p role="status">{uiText("正在读取准确 v")}{version}…</p>}
   {error&&<section className="callout warning" role="alert"><p>{uiLabel(error)}</p><p>{uiText("请求的准确版本：v")}{version}</p><button className="btn secondary small" onClick={()=>setTick(n=>n+1)}>{uiText("重试准确知识版本")}</button></section>}
   {data&&<><span className="eyebrow">{uiText("本地准确确认版 · 只读")}</span><h2 className="knowledge-reader-title">{data.version.snapshot.name}</h2><ObjectLimit target={'knowledge:'+id}/><AssistantEntry modal className="text-link" target={{kind:'knowledge',object:id,version}}>{uiText("讨论这版知识")}</AssistantEntry><div className="knowledge-badges"><span className="badge">v{version}</span><span className="badge knowledge-ready">{uiText("准确版本可读")}</span><span className="badge">{uiText("已确认正文")}</span>{managementView?.state.archived&&<span className="badge">{uiText("当前已归档")}</span>}{managementView?.state.retired&&<span className="badge">{uiText("当前本地已停用")}</span>}{data.item.currentVersion!==version&&<span className="badge">{uiText("历史准确版 · 当前 v")}{data.item.currentVersion}</span>}</div>
    {managementView?.state.outboundBlocked&&<p className="callout warning">{uiText("已禁止外发 · 全部版本仅限本地使用。已发副本与已有云授权请另行处理。")}</p>}
    {managementView?.state.retired&&<p className="callout warning">{uiText("当前停用说明：")}{managementView.state.retirementNote}{uiText("。原确认正文与准确引用保持，停用不表示云端撤权。")}</p>}
    {managementFailed&&<p className="callout warning" role="alert">{uiText("当前管理状态暂不可核对，准确正文仍可读。")}<button type="button" className="text-link" onClick={()=>setManagementTick(x=>x+1)}>{uiText("重试知识管理状态")}</button></p>}
    {notice&&<p role="status" className="callout warning">{uiLabel(notice)}</p>}
    <KnowledgeText data={data}/>
    <Reading detail={data}/>
    <dl className="knowledge-metadata"><div><dt>{uiText("分类 / 负责人")}</dt><dd title={id}>{knowledgeCode(id)} · {uiText(data.version.snapshot.category)} · {data.version.snapshot.owner??uiText('待指定')}</dd></div><div><dt>{uiText("来源声明")}</dt><dd>{data.version.snapshot.source||uiText('未记录')}</dd></div><div><dt>{uiText("本地接收")}</dt><dd>{data.version.actor.name} · {formatTime(data.version.recordedAt)}</dd></div><div><dt>{uiText("外部确认")}</dt><dd>{data.version.snapshot.externalConfirmation.by??uiText('确认人未记录')} · {data.version.snapshot.externalConfirmation.at??uiText('确认时间未记录')}</dd></div><div><dt>{uiText("适用范围")}</dt><dd>{data.version.snapshot.scope||uiText('范围未记录')}</dd></div><div><dt>{uiText("条件 / 期限")}</dt><dd>{data.version.snapshot.conditions||uiText('条件未记录')}{(data.version.snapshot.validFrom||data.version.snapshot.validUntil)&&` · ${data.version.snapshot.validFrom??uiText('开始未记录')}—${data.version.snapshot.validUntil??uiText('结束未记录')}`}</dd></div>{!!data.version.snapshot.tags.length&&<div><dt>{uiText("业务标签")}</dt><dd>{data.version.snapshot.tags.join('、')}</dd></div>}</dl>
    <details className="knowledge-detail-section"><summary>{uiText("准确来源与原件")}</summary><MaterialReferences materials={data.version.snapshot.materials??[]}/><p>{uiText("来源声明：")}{data.version.snapshot.source||uiText('未记录')}{uiText("。来源文字不等于平台核真或原件授权。")}</p>{data.version.snapshot.sources?.map((s,i)=><article className="knowledge-file" key={i}><strong>{s.title} · v{s.reference.version}</strong><p>{uiText("此版接收时选定的准确来源 · ")}{s.representation.kind==='confirmed_body'?uiText('知识确认正文'):s.representation.kind==='original_bytes'?uiText('原件字节'):s.representation.coverage==='full'?uiText('已保全全文'):s.representation.coverage==='excerpt'?uiText('已保全节选'):uiText('仅摘要')}</p><button type="button" className="btn secondary small" onClick={()=>setSource(s.reference)}>{uiText("查看原准确来源")}</button><p className="muted">{uiText("原来源预览另核当前资格；后来失读不抹上方独立确认正文。")}</p>{s.origin.kind==='package'&&<KnowledgePackageDeclaration origin={s.origin}/>}<details><summary>{uiText("接收时来源身份与依据")}</summary><p>{uiText("原本地接收：")}{s.origin.actor.name} · {formatTime(s.origin.recordedAt)}</p><p>{s.textSha256?uiText('所选可读文本校验：')+s.textSha256:uiText('此来源未得到可靠可读正文；没有文本全文承诺。')}</p></details></article>)}{data.version.snapshot.originals.length?data.version.snapshot.originals.map(c=><article className="knowledge-file" key={c.id}><strong>{c.name}</strong><p>{uiText("接收此版时已保全原件字节 · ")}{c.sizeBytes} bytes</p><p className="muted">{uiText("当前读取资格与字节会另行核对；原件不替代上方确认正文。")}</p><button className="btn secondary small" onClick={()=>void download(c)}>{uiText("读取并下载准确原件")}</button><details><summary>{uiText("文件身份与实际范围")}</summary><p>SHA-256：{c.sha256}</p><p>{c.representation.kind==='text'?`${uiText("文本 · ")}${c.representation.coverage==='full'?uiText('已保全全文'):c.representation.coverage==='excerpt'?uiText('已保全节选'):uiText('仅摘要')}`:uiText('原件字节，未声称已解析全文')}</p></details></article>):<p>{data.version.snapshot.sources?.length?uiText('此版未另附本地原件；所选准确来源与确认正文分别保留。'):uiText('此版未记录已保全原件；确认正文独立保留。')}</p>}</details>
    <details className="knowledge-detail-section"><summary>{uiText("概念、别名与关系依据")}</summary>{data.version.snapshot.sources?.some(s=>s.origin.kind==='package'&&s.origin.actualScope.includes('declared_semantics'))&&<KnowledgeDeclarations key={[workspaceId,id,version,refresh,managementTick].join('/')} workspaceId={workspaceId} id={id} version={version} fingerprint={data.version.fingerprint}/>}{(['concepts','aliases','entities','mappings','relations','note','rawJson'] as const).map((key,i)=><div key={key}><h4>{uiLabel(['概念','别名','业务实体','映射','关系与依据','语义说明','外部结构化声明原文'][i])}</h4><p className="body-copy">{data.version.snapshot.semantics[key]||uiText('未记录')}</p></div>)}<p className="muted">{uiText("只保留本版声明。未识别的结构保留原文。查询命中不能证明业务口径正确。")}</p></details>
    <ReaderProvision w={workspaceId} id={id} n={version} enabled={!!verified&&!!managementView&&!managementView.state.retired&&!managementView.state.outboundBlocked}/>
    <div className="knowledge-reader-actions"><button className="btn secondary small" onClick={()=>setHistory(true)}>{uiText("版本与记录")}</button><button className="btn secondary small" disabled={!verified||data.version.snapshot.body.length>KNOWLEDGE_EDITOR_CHARACTERS} title={data.version.snapshot.body.length>KNOWLEDGE_EDITOR_CHARACTERS?uiText("正文超过当前编辑器容量，准确正文仍可阅读和复制"):undefined} onClick={()=>onPrepare({...data,item:managementView?.item??data.item})}>{uiText("准备修订")}</button></div>
    <details className="knowledge-detail-section"><summary>{uiText("更多管理")}</summary><div className="knowledge-reader-actions"><button type="button" className="btn secondary small" onClick={()=>setComparePicker(version)}>{uiText("比较版本")}</button><button type="button" className="btn secondary small" onClick={()=>setReferences(true)}>{uiText("准确引用与影响")}</button>{managementView&&!managementView.state.outboundBlocked&&<KnowledgeSnapshotActions data={data} onNotice={setNotice}/>}{(['note',managementView?.state.outboundBlocked?'unrestrict':'restrict',managementView?.state.archived?'unarchive':'archive',managementView?.state.retired?'restore':'retire'] as KnowledgeManagementAction[]).map(action=><button type="button" className="btn secondary small" key={action} disabled={!verified||!managementView} onClick={()=>{close();onManage({...data,item:managementView!.item},action)}}>{action==='note'?uiText('记录管理说明'):knowledgeManagementLabels[action]}</button>)}</div><details><summary>{uiText("准确身份与内容校验")}</summary><p>{uiText("知识完整标识：")}<code>{id}</code></p><p>{uiText("本地版本指纹：")}{data.version.fingerprint}</p><p>{uiText("正文与正式字段校验：")}{data.version.snapshotHash}</p><p>{uiText("这是本地内容身份，不是外部签名、核真或提供授权。")}</p></details></details>
    <p className="muted small">{uiText("复制或下载不自动发布、授权，也不证明执行者已收到或采用。")}</p>
   </>}
  </div>
 </Dialog>{overlays}</>;
}
function KnowledgeHistoryReader({workspaceId,id,onClose,open,onCompare,onNote,target}:{workspaceId:string;id:string;onClose():void;open(n:number):void;onCompare():void;onNote():void;target?:{id:string;version:number}|undefined}){
 const [page,setPage]=useState<number|undefined>(),[data,setData]=useState<KnowledgeHistory|null>(null),[failed,setFailed]=useState(false),[tick,setTick]=useState(0),[previous,setPrevious]=useState<(number|undefined)[]>([]);
 useEffect(()=>{const controller=new AbortController();setData(null);setFailed(false);void api.history(workspaceId,id,page,controller.signal).then(x=>{if(!controller.signal.aborted)setData(x);}).catch(()=>{if(!controller.signal.aborted)setFailed(true);});return()=>controller.abort();},[workspaceId,id,page,tick]);
 return <KnowledgeDialogPortal><Dialog title={uiText("知识版本与提供历史")} drawer isolateCancel className="knowledge-reader" onClose={onClose}><div className="dialog-body knowledge-reader-body"><span className="eyebrow">{uiText("版本与本地接收记录")}</span><p>{uiText("每条保留准确身份；未知信息不会由当前值补齐。")}</p>{failed?<p role="alert" className="callout warning">{uiText("版本记录读取暂时失败，没有把失败显示为空。")}<button className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试版本记录")}</button></p>:!data?<p role="status">{uiText("正在读取版本记录…")}</p>:<><div className="knowledge-reader-actions"><button type="button" className="btn secondary small" onClick={onCompare}>{uiText("比较两版")}</button><button type="button" className="btn secondary small" onClick={onNote}>{uiText("记录管理说明")}</button></div><h3>{uiText("本地确认版本")}</h3>{data.versions.map(row=><article className="knowledge-history-card" key={row.version}><header><strong>{uiText("本地 v")}{row.version} · {row.name}</strong><button className="text-link" onClick={()=>open(row.version)}>{uiText("查看准确版本 v")}{row.version}</button></header><p>{row.reason||(row.version===1?uiText('首次明确接收'):uiText('该版修改原因未记录'))}</p><p>{row.actor.name} · {formatTime(row.recordedAt)}</p><small>{uiText("本版准确身份、来源及正文在准确阅读中核对。")}</small></article>)}<div className="knowledge-pagination"><button className="btn secondary small" disabled={!previous.length} onClick={()=>{setPage(previous.at(-1));setPrevious(x=>x.slice(0,-1));}}>{uiText("上一页版本")}</button><button className="btn secondary small" disabled={data.next===null} onClick={()=>{setPrevious(x=>[...x,page]);setPage(data.next!);}}>{uiText("更早版本")}</button></div><h3>{uiText("云端发布、授权与撤回")}</h3><ReaderProvision w={workspaceId} id={id}/><h3>{uiText("必要索引状态")}</h3><SemanticStatus workspaceId={workspaceId}/><KnowledgeManagementHistoryPanel workspaceId={workspaceId} id={id} onVersion={open} target={target}/></>}</div></Dialog></KnowledgeDialogPortal>;
}
function KnowledgeManagementHistoryPanel({workspaceId,id,onVersion,target}:{workspaceId:string;id:string;onVersion(version:number):void;target?:{id:string;version:number}|undefined}){
 const [data,setData]=useState<KnowledgeManagementHistory|null>(null),[before,setBefore]=useState<number|undefined>(),[previous,setPrevious]=useState<(number|undefined)[]>([]),[failed,setFailed]=useState(false),[tick,setTick]=useState(0);
 const targetRow=useRef<HTMLElement|null>(null),eventId=target?.id,version=target?.version;
 useEffect(()=>{
  const c=new AbortController();setData(null);setFailed(false);
  void (async()=>{
   let cursor=before;
   try{
    let page=await management.history(workspaceId,id,cursor,c.signal);
    if(eventId){
     while(!page.events.some(e=>e.id===eventId)&&page.next!==null){cursor=page.next;page=await management.history(workspaceId,id,cursor,c.signal);}
    }
    if(!c.signal.aborted)setData(page);
   }catch{if(!c.signal.aborted)setFailed(true);}
  })();return()=>c.abort();
 },[workspaceId,id,before,tick,eventId,version]);
 useEffect(()=>{if(targetRow.current){targetRow.current.scrollIntoView({block:'center'});targetRow.current.focus({preventScroll:true});}},[data,eventId,version]);
 const found=eventId?data?.events.find(e=>e.id===eventId):undefined,matching=found?.version===version;
 return <section className="knowledge-management-history"><h3>{uiText("管理说明与原始事件")}</h3>{failed?<p role="alert" className="callout warning">{eventId?uiText('原定位管理事件暂不可读，原地址保留，未替换为最近记录。'):uiText('管理记录暂不可读，没有将失败当作没有历史。')}<button type="button" className="text-link" onClick={()=>setTick(x=>x+1)}>{uiText("重试知识管理记录")}</button></p>:!data?<p role="status">{eventId?uiText('正在核对原定位管理事件…'):uiText('正在读取管理记录…')}</p>:<>
  {eventId&&!found?<p role="status" className="callout warning">{uiText("原定位管理事件未在此知识的完整记录找到，原地址保留，未改读最近记录。")}</p>:eventId&&!matching?<p role="alert" className="callout warning">{uiText("原定位管理事件与请求的准确版本不一致，未改读其他版本。")}</p>:<>
   {!data.events.length&&<p className="muted">{uiText("尚无其他管理记录。")}</p>}
   {data.events.map(e=><article className="knowledge-history-card" key={e.id} data-knowledge-management-event={e.id} tabIndex={-1} ref={eventId===e.id&&matching?targetRow:undefined}>
    <strong>{uiLabel(knowledgeManagementLabels[e.action])}</strong>{e.text&&<p className="body-copy">{e.text}</p>}<p>{e.actor.name} · {formatTime(e.recordedAt)}</p><p>{uiText("当时所看准确版 v")}{e.version}{uiText(" · 原内容版保持")}</p><button type="button" className="text-link" onClick={()=>onVersion(e.version)}>{uiText("查看管理上下文 v")}{e.version}</button><details><summary>{uiText("原记录身份")}</summary><p>{e.id} · {e.operationId}</p></details>
   </article>)}
  </>}
  {!eventId&&<nav className="knowledge-pagination"><button type="button" className="btn secondary small" disabled={!previous.length} onClick={()=>{setBefore(previous.at(-1));setPrevious(x=>x.slice(0,-1));}}>{uiText("上一页管理记录")}</button><button type="button" className="btn secondary small" disabled={data.next===null} onClick={()=>{setPrevious(x=>[...x,before]);setBefore(data.next!);}}>{uiText("更早管理记录")}</button></nav>}
 </>}</section>;
}

function KnowledgeText({data}:{data:KnowledgeDetail}){
 const {id,version}=data.version;
 return <section className="knowledge-confirmed-body" aria-label={`${uiText("知识准确 v")}${version}${uiText(" 正文")}`}><span className="muted small">{uiText("确认正文")}</span><MarkdownDocument text={data.version.snapshot.body} prefix={`knowledge-${id}-${version}`}/></section>;
}

export function KnowledgeSearchReader({selection,close}:{selection:Extract<KnowledgeSourceRef,{kind:'knowledge'}>;close():void}){
 const [data,set]=useState<KnowledgeDetail|null>(),{workspaceId,id,version,fingerprint}=selection;
 useEffect(()=>{
  const c=new AbortController();
  void api.version(workspaceId,id,version,c.signal).then(d=>{
   if(!c.signal.aborted)set(d.version.fingerprint===fingerprint?d:null)
  }).catch(()=>{if(!c.signal.aborted)set(null)});
  return ()=>c.abort()
 },[workspaceId,id,version,fingerprint]);
 const s=data?.version.snapshot;
 return <Sheet title={uiText("知识")} style="workspace" close={close}><article className="sk-reader">
  <header><button onClick={close}>{uiText("←　返回搜索")}</button></header>
  {data&&s?<><h1>{s.name}</h1><div className="sk-meta">v{version}　{s.scope} {s.conditions}</div>
   <KnowledgeText data={data}/><details><summary>{uiText("来源与依据")}</summary>{s.source}</details></>:
    data===null?<p role="alert">{uiText("无法核对命中版本，未切换到其他版本。")}</p>:<p>{uiText("正在核对…")}</p>}
 </article></Sheet>
}
