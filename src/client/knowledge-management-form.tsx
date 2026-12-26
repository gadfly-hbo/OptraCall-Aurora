import {uiText,uiLabel} from './language.ts';
import {Writing} from './six-writing.tsx';
import {hasOriginalDraft,restoredDraftNotice} from './knowledge-storage.ts';
import {useEffect,useRef,useState} from 'react';
import {Dialog} from './ui.tsx';import {KnowledgeDialogPortal} from './knowledge-sources.tsx';import {ManagementClientError} from './management-api.ts';import {createKnowledgeManagementClient} from './knowledge-management-api.ts';
import {knowledgeWindow,knowledgeManagementDraftPrefix,copyKnowledgeManagementDraft,discardKnowledgeManagementDraft,readKnowledgeManagementDraft,saveKnowledgeManagementDraft,readKnowledgeManagementDrafts,knowledgeManagementRequest,holdKnowledgeManagement,settleKnowledgeManagement,readAllKnowledgeRequests} from './knowledge-storage.ts';
import type {KnowledgeManagementDraft,KnowledgeManagementPending} from './knowledge-storage.ts';
import {parseKnowledgeManagement} from '../shared/knowledge-management-contracts.ts';import type {KnowledgeManagementAction,KnowledgeManagementReceipt,KnowledgeManagementView} from '../shared/knowledge-management-contracts.ts';
import {createKnowledgeClient} from './knowledge-api.ts';
import {MaterialUsagePanel} from './material-sources.tsx';
import type {KnowledgeVersion} from '../shared/knowledge-contracts.ts';
const api=createKnowledgeManagementClient();
function Upstream({state,disabled,prepare}:{state:KnowledgeManagementDraft;disabled:boolean;prepare:(text:string)=>void}){
 const [source,show]=useState<KnowledgeVersion>(),[failed,fail]=useState(false);
 useEffect(()=>{
  const ac=new AbortController();
  void createKnowledgeClient().version(state.workspaceId,state.id,state.baseVersion,ac.signal)
   .then(d=>{if(!ac.signal.aborted)show(d.version);}).catch(()=>{if(!ac.signal.aborted)fail(true);});
  return ()=>ac.abort();
 },[state.workspaceId,state.id,state.baseVersion]);
 const active=/^【上游(撤回|停用)通知】/u.test(state.text);
 return <section>
  <div className="pk-actions">{['停用','撤回'].map(kind=><button key={kind} type="button" className="text-link" disabled={disabled||!source||!!state.text}
   onClick={()=>prepare('【上游'+kind+'通知】来源与依据 · ')}>{uiText("登记上游")}{kind}{uiText("通知")}</button>)}</div>
  {failed&&<p role="alert">{uiText("来源暂不可核实。原说明保留。")}</p>}
  {active&&source&&<><p>{uiText("人工登记 · 请写明具体来源、通知时间和依据。保存后可从准确引用与影响核对。不会自动停用或撤销云端授权。")}</p>
   <p>{source.snapshot.source}</p>
   {source.snapshot.sources?.map((s,i)=><p key={i}>{s.title} · {s.origin.kind==='package'?s.origin.package.package_id+' / '+s.origin.package.package_version:s.origin.kind}</p>)}
   <MaterialUsagePanel reference={{kind:'knowledge',workspaceId:state.workspaceId,id:state.id,version:state.baseVersion,fingerprint:source.fingerprint}}/>
  </>}
 </section>;
}
export const knowledgeManagementLabels:Record<KnowledgeManagementAction,string>={restrict:'禁止外发',unrestrict:'解除禁止外发',note:'记录知识管理说明',archive:'归档收起',unarchive:'取消归档',retire:'停用知识',restore:'恢复使用'};
const descriptions:Record<KnowledgeManagementAction,string>={restrict:'对这条知识的所有版本生效，包括以后确认的版本。保留本地阅读与历史，已发副本不会收回，已有云授权须另行撤回。',unrestrict:'允许所有版本重新参加外发核对，不会自动发送、发布或恢复授权。',note:'只追加管理说明，不修改确认正文或制造新内容版。',archive:'仅从默认目录收起；准确版本、原件与已有引用保持。',unarchive:'重新显示在默认目录；不会恢复云授权或改变停用状态。',retire:'记录不再适用的说明；不删除原文，也不表示云端已撤回。',restore:'恢复本地使用；不恢复任何已撤回的云权限。'};
const known=(e:unknown)=>e instanceof ManagementClientError&&['INVALID_INPUT','FORBIDDEN','NOT_FOUND','INVALID_STATE','REVISION_CONFLICT','OPERATION_CONFLICT'].includes(e.code);
export function KnowledgeManagementForm({initial,draftKey,onClose,onSaved,verified}:{initial:KnowledgeManagementDraft;draftKey:string;onClose():void;onSaved(receipt:KnowledgeManagementReceipt):void;verified:boolean}){
 const [state,setState]=useState(initial),ref=useRef(state),alive=useRef(true),abort=useRef(new AbortController()),[latest,setLatest]=useState<KnowledgeManagementView|null>(null),[readFailed,setReadFailed]=useState(false),[tick,setTick]=useState(0),[storageFailed,setStorageFailed]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);const pending=state.pendingOperation!==null;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;abort.current.abort();};},[]);
 useEffect(()=>{const c=new AbortController();setLatest(null);setReadFailed(false);void api.view(state.workspaceId,state.id,c.signal).then(x=>{if(!c.signal.aborted)setLatest(x);}).catch(()=>{if(!c.signal.aborted)setReadFailed(true);});return()=>c.abort();},[state.workspaceId,state.id,tick]);
 useEffect(()=>{if(!storageFailed)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[storageFailed]);
 function persist(next:KnowledgeManagementDraft){ref.current=next;setState(next);try{saveKnowledgeManagementDraft(draftKey,next);setStorageFailed(false);return true;}catch{setStorageFailed(true);setMessage('管理稿未能安全保存在本设备，尚未派发新的管理操作；当前说明保持，请恢复存储后重试。');return false;}}
 function close(){if(busy)return;if(storageFailed){setMessage('管理说明还未安全保存，当前稿保持；请重试保存后再关闭。');return;}onClose();}
 async function submit(resolve=false){if(busy||!verified||storageFailed&&!resolve||!resolve&&!latest)return;let entry:KnowledgeManagementPending|undefined,attempted:string|undefined,dispatched=false;
  try{
   if(resolve){entry=knowledgeManagementRequest(state.workspaceId,state.pendingOperation!)??undefined;if(!entry)throw Error('Original request unavailable');}
   else{if(readAllKnowledgeRequests(state.workspaceId).some(x=>x.input.id===state.id)){setMessage('这份知识已有原结果待核对，管理稿保持；请先核对相应原操作。');return;}const i=parseKnowledgeManagement({workspaceId:state.workspaceId,id:state.id,operationId:crypto.randomUUID(),expectedRevision:state.expectedRevision,expectedVersion:state.expectedVersion,baseVersion:state.baseVersion,action:state.action,text:state.text});attempted=i.operationId;if(!persist({...state,text:i.text}))return;entry=holdKnowledgeManagement(draftKey,ref.current,i);const held=JSON.parse(entry.draftRaw) as KnowledgeManagementDraft;ref.current=held;setState(held);}
   setBusy(true);setMessage('');dispatched=true;const receipt=resolve?await api.resolve(entry.input,abort.current.signal):await api.write(entry.input,abort.current.signal);if(!alive.current)return;
   try{settleKnowledgeManagement(entry,receipt);}catch{setStorageFailed(true);setMessage('原管理操作已提交，但本地恢复标记未能整理，原请求仍保留；不会重建新操作。');return;}onSaved(receipt);
  }catch(e){if(!alive.current)return;
   if(!entry&&attempted)try{entry=knowledgeManagementRequest(state.workspaceId,attempted)??undefined;if(entry){const held=JSON.parse(entry.draftRaw) as KnowledgeManagementDraft;ref.current=held;setState(held);}}catch{/* Original raw record remains untouched. */}
   if(entry&&(!resolve&&known(e)||resolve&&e instanceof ManagementClientError&&(e.knownUnapplied||e.code==='RESTORED_DRAFT'&&hasOriginalDraft(entry)))){try{settleKnowledgeManagement(entry,null);const kept=readKnowledgeManagementDraft(draftKey,state.workspaceId);if(kept){ref.current=kept;setState(kept);}}catch{setStorageFailed(true);}setMessage(e instanceof ManagementClientError&&e.code==='RESTORED_DRAFT'?restoredDraftNotice:e instanceof ManagementClientError&&e.code==='REVISION_CONFLICT'?'知识内容或管理状态已有变化，完整说明和原基准保留；请核对当前状态，再明确使用新基准。':'原管理请求未生效，完整说明及原基准保留；请核对输入和当前资格。');setTick(x=>x+1);}
   else if(entry){if(!dispatched)setStorageFailed(true);setMessage(dispatched?'管理结果待核对，原操作号、说明及准确基准已保全；请核对原结果，不会重复创建说明或状态事件。':'原请求已保全，但本地标记未能更新，尚未派发；恢复存储后可核对同一原操作。');}
   else{if(!(e instanceof ManagementClientError))setStorageFailed(true);setMessage('输入或本地恢复信息尚不可用，未派发管理操作；说明保持，请检查或恢复存储后重试。');}
  }finally{if(alive.current)setBusy(false);}}
 const changed=latest&&(latest.item.revision!==state.expectedRevision||latest.item.currentVersion!==state.expectedVersion);
 return <KnowledgeDialogPortal><Dialog extra={<Writing disabled={busy||pending} fields={[[ '管理说明',state.text,text=>persist({...ref.current,text})]]}/>} title={uiLabel(knowledgeManagementLabels[state.action])} description={uiLabel(descriptions[state.action])} className="knowledge-management-form" isolateCancel onClose={close} busy={busy}><form onSubmit={e=>{e.preventDefault();void submit();}}><div className="dialog-body">
  <strong>{state.name}</strong><p className="muted small">{uiText("所看准确 v")}{state.baseVersion}{uiText("；本稿提交基准 v")}{state.expectedVersion}{uiText("。操作管理整份知识，保留所有原内容版。")}</p>
  {message&&<p role="alert" className="callout warning">{uiLabel(message)}</p>}
  {storageFailed&&<button type="button" className="btn secondary small" onClick={()=>persist(ref.current)}>{uiText("重试保存管理稿")}</button>}
  {readFailed?<p role="alert" className="callout warning">{uiText("当前管理状态暂不可核对，原稿保持。")}<button type="button" className="text-link" onClick={()=>setTick(x=>x+1)}>{uiText("重试当前管理状态")}</button></p>:!latest?<p role="status">{uiText("正在核对当前知识与管理状态…")}</p>:<p className="muted small">{uiText("当前")}{latest.state.archived?uiText('已归档'):uiText('未归档')} · {latest.state.retired?uiText('已停用'):uiText('未停用')}{latest.state.outboundBlocked?uiText(' · 禁止外发'):''}{uiText(" · 确认版 v")}{latest.item.currentVersion}</p>}
  {changed&&!pending&&<section className="callout warning" aria-label={uiText("管理操作基准变化")}><p>{uiText("当前已有新的内容或管理记录。说明不会自动覆盖或换基准。")}</p><button type="button" className="btn secondary small" disabled={busy} onClick={()=>{if(persist({...ref.current,expectedRevision:latest!.item.revision,expectedVersion:latest!.item.currentVersion}))setMessage('已明确使用新基准，原说明和所看准确版保持；仍须点击保存。');}}>{uiText("已核对当前状态，保留说明使用新基准")}</button></section>}
  {state.action==='note'&&<Upstream state={state} disabled={busy||pending} prepare={text=>persist({...ref.current,text})}/>}
  <label className="field"><span>{uiText("管理说明")}{!['note','retire'].includes(state.action)&&<small>{uiText("可选")}</small>}</span><textarea name="knowledgeManagementText" rows={state.action==='note'?5:3} required={['note','retire'].includes(state.action)} maxLength={20000} value={state.text} disabled={busy||pending} onChange={e=>persist({...ref.current,text:e.target.value})}/></label>
 </div><footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy} onClick={close}>{uiText("取消")}</button>{pending?<button type="button" className="btn primary" disabled={busy||!verified} onClick={()=>void submit(true)}>{uiText("核对知识管理原结果")}</button>:<button type="submit" className="btn primary" disabled={busy||!verified||storageFailed||!latest||readFailed||/^【上游(撤回|停用)通知】来源与依据 ·\s*$/u.test(state.text)}>{state.action==='note'?uiText('保存说明'):uiLabel(knowledgeManagementLabels[state.action])}</button>}</footer></form></Dialog></KnowledgeDialogPortal>;
}
export function KnowledgeManagementDrafts({workspaceId,onOpen}:{workspaceId:string;onOpen(key:string,state:KnowledgeManagementDraft):void}){
 const [rows,setRows]=useState<{key:string;state:KnowledgeManagementDraft;raw:string;own:boolean}[]>([]),[failed,setFailed]=useState(false),[tick,setTick]=useState(0),[notice,setNotice]=useState(''),[limit,setLimit]=useState(10);
 useEffect(()=>{const update=()=>setTick(x=>x+1);window.addEventListener('storage',update);window.addEventListener('aurora:knowledge-storage',update);return()=>{window.removeEventListener('storage',update);window.removeEventListener('aurora:knowledge-storage',update);};},[]);
 useEffect(()=>{try{const prefix=knowledgeManagementDraftPrefix(workspaceId)+knowledgeWindow()+'.';setRows(readKnowledgeManagementDrafts(workspaceId).map(row=>({...row,own:row.key.startsWith(prefix)})));setFailed(false);}catch{setRows([]);setFailed(true);}},[workspaceId,tick]);
 return <>{failed&&<p className="callout warning" role="alert">{uiText("本地管理稿暂不可读，原文未覆盖。")}<button className="text-link" onClick={()=>setTick(x=>x+1)}>{uiText("重试管理稿")}</button></p>}{notice&&<p className="callout warning" role="alert">{uiLabel(notice)}</p>}{!!rows.length&&<details className="knowledge-drafts"><summary>{uiText("保留 ")}{rows.length}{uiText(" 份知识管理稿")}</summary>{rows.slice(0,limit).map(row=><article key={row.key}><div><strong>{row.state.name}</strong><small>{row.own?uiText('本窗口稿'):uiText('其他窗口保留稿')} · {uiLabel(knowledgeManagementLabels[row.state.action])}{uiText(" · 所看 v")}{row.state.baseVersion}{row.state.pendingOperation?uiText(' · 结果待核对'):''}</small><small>{Array.from(row.state.text).slice(0,80).join('')||uiText('尚未填写说明')}</small></div><button className="btn secondary small" onClick={()=>{try{const copy=!row.own&&!row.state.pendingOperation?copyKnowledgeManagementDraft(row.key,workspaceId,knowledgeWindow(),row.raw):{key:row.key,state:readKnowledgeManagementDraft(row.key,workspaceId)};if(!copy.state)throw Error('Draft unavailable');onOpen(copy.key,copy.state);}catch{setNotice('管理稿已有变化、原结果待核对或副本未能保存，原稿保持，未派发管理操作。');setTick(x=>x+1);}}}>{!row.own&&!row.state.pendingOperation?uiText('复制并继续管理稿'):uiText('继续管理稿')}</button><button className="text-link" disabled={!row.own||!!row.state.pendingOperation} title={!row.own?uiText('保留其他窗口原稿，可复制后继续'):undefined} onClick={()=>{try{discardKnowledgeManagementDraft(row.key,workspaceId,knowledgeWindow(),row.raw);setNotice('');setTick(x=>x+1);}catch{setNotice('原稿已有变化或结果尚待核对，未丢弃原文。');setTick(x=>x+1);}}}>{uiText("丢弃管理稿")}</button></article>)}{rows.length>limit&&<button className="text-link" onClick={()=>setLimit(x=>x+10)}>{uiText("显示更多管理稿")}</button>}</details>}</>;
}
