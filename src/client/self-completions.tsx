import {uiText,uiLabel} from './language.ts';
import {Spark} from './six-layer.tsx';
import {SuggestText} from './quick-note.tsx';
import {OutcomeEntry} from './knowledge-work.tsx';
import {useEffect,useRef,useState} from 'react';
import type {TaskRoot} from '../shared/root-contracts.ts';
import type {SelfCompletionView,SelfCompletionRecord,SelfCompletionInput,CaseSelfCompletions} from '../shared/self-completion-contracts.ts';
type Navigate=(path:string,options?:{replace?:boolean;focus?:boolean})=>void;
import {createSelfCompletionClient} from './self-completion-api.ts';
import {ManagementClientError} from './management-api.ts';
import {Dialog,Panel,errorText,formatTime} from './ui.tsx';
import {holdSelf,settleSelf,readSelfEntries,selfDraft,selfDraftKey,notifySelf,otherTaskWrites} from './self-completion-storage.ts';
import type {SelfDraft,SelfEntry} from './self-completion-storage.ts';
const api=createSelfCompletionClient();
const rejected=(e:unknown)=>e instanceof ManagementClientError&&(e.knownUnapplied||['INVALID_INPUT','NOT_FOUND','FORBIDDEN','PARENT_CLOSED','REVISION_CONFLICT','INVALID_STATE','OPERATION_CONFLICT'].includes(e.code));
const explain=(e:unknown)=>e instanceof ManagementClientError?errorText[e.code]??'暂不能安全保存，请保留原稿后核对。':'当前读取或设备存储暂不可用，原稿与原请求保留。';
const events=['aurora:delivery-pending','storage','aurora:self-pending','aurora-brief-pending','aurora-collaboration-pending','aurora-task-pending','aurora:case-s-pending'];
function useDeviceChanges(){const [tick,setTick]=useState(0);useEffect(()=>{const changed=()=>setTick(n=>n+1);for(const e of events)window.addEventListener(e,changed);return()=>{for(const e of events)window.removeEventListener(e,changed);};},[]);return tick;}
export function useSelf(task:TaskRoot){const [view,setView]=useState<SelfCompletionView|null>(null),[failed,setFailed]=useState(false),[tick,setTick]=useState(0);const current=useRef<SelfCompletionView|null>(null);
 useEffect(()=>{const abort=new AbortController();setFailed(false);void api.view(task.workspaceId,task.id,abort.signal).then(next=>{if(abort.signal.aborted)return;if(next.item.revision<task.revision)throw new Error('Stale completion read');if(!current.current||next.item.revision>=current.current.item.revision){current.current=next;setView(next);}}).catch(()=>{if(!abort.signal.aborted)setFailed(true);});return()=>abort.abort();},[task.workspaceId,task.id,task.revision,tick]);
 return {view,failed,ready:!!view&&!failed&&view.item.revision>=task.revision,reload:()=>setTick(n=>n+1)};
}
export function SelfPendingRecovery({workspaceId:w,changed,navigate}:{workspaceId:string;changed():void;navigate:Navigate}){
 useDeviceChanges();const [error,setError]=useState(''),[busy,setBusy]=useState(false);let entries:SelfEntry[]=[],unapplied:SelfEntry[]=[],invalid=false;
 try{entries=readSelfEntries(w);unapplied=readSelfEntries(w,true);}catch{invalid=true;}
 async function recover(entry:SelfEntry){setBusy(true);try{await api.resolve(entry.input);settleSelf(entry);setError('');changed();}catch(e){if(e instanceof ManagementClientError&&e.knownUnapplied){try{settleSelf(entry,true);setError('已核实原请求未保存；原稿另行保留，请打开任务核对当前基准。');}catch{setError('原稿保全失败，原请求仍待核对。');}}else setError(explain(e));}finally{setBusy(false);}}
 return entries.length||unapplied.length||invalid||error?<section className="callout warning" aria-label={uiText("自办完成待核操作")}>{invalid&&<p role="alert">{uiText("自办原请求暂不可读，原记录保留，暂停新的自办写入。")}</p>}{error&&<p role="alert">{uiLabel(error)}</p>}{entries.map(e=><p key={e.input.operationId}>{e.title} <button className="btn secondary small" disabled={busy||invalid} onClick={()=>void recover(e)}>{uiText("核对自办原结果 ")}{e.input.operationId.slice(0,8)}</button></p>)}{unapplied.map(e=><details key={e.input.operationId}><summary>{uiText("已明确未保存 · ")}{e.title}</summary><pre className="body-copy">{e.input.action==='complete'?e.input.note:e.input.reason}</pre><button className="text-link" onClick={()=>navigate(`/tasks/${e.input.taskId}`)}>{uiText("打开原任务")}</button></details>)}</section>:null;
}
export function SelfForm({view,action,close,saved,refresh,blocked=false,inline=false,actor}:{actor?:string;inline?:boolean;view:SelfCompletionView;action:'complete'|'correct';close():void;saved(item:TaskRoot):void;refresh():void;blocked?:boolean}){
 const w=view.item.workspaceId,id=view.item.id,[target]=useState(()=>action==='correct'?view.current?.id:undefined),key=selfDraftKey(w,id,action,target),[copyKey]=useState(()=>key+'.copy.'+crypto.randomUUID());
 const [initial]=useState(()=>{try{const raw=localStorage.getItem(key);if(raw!==null){const d:unknown=JSON.parse(raw);if(!selfDraft(d,w,key,action))throw Error();return {draft:d,invalid:false};}return {draft:{text:'',baseRevision:view.item.revision,pending:null} as SelfDraft,invalid:false};}catch{return {draft:{text:'',baseRevision:view.item.revision,pending:null} as SelfDraft,invalid:true};}});
 const [draft,setDraft]=useState<SelfDraft>(initial.draft),[error,setError]=useState(''),[storageError,setStorageError]=useState(false),[busy,setBusy]=useState(false),mounted=useRef(true);useDeviceChanges();
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 let others=false,copies:{key:string;draft:SelfDraft}[]=[];
 try{others=otherTaskWrites(w,id,draft.pending?.input.operationId);for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(key+'.copy.')||k===copyKey)continue;const d:unknown=JSON.parse(localStorage.getItem(k)??'null');if(selfDraft(d,w,key,action))copies.push({key:k,draft:d});else throw Error();}}catch{others=true;}
 const conflict=draft.baseRevision!==view.item.revision,wrongTarget=action==='correct'&&target!==view.current?.id,eligible=action==='complete'?view.canComplete:view.canCorrect;
 function persist(next:SelfDraft){setDraft(next);try{localStorage.setItem(copyKey,JSON.stringify(next));localStorage.setItem(key,JSON.stringify(next));setStorageError(false);notifySelf();return true;}catch{setStorageError(true);setError('设备暂不能保全原稿，新的写入尚未发送。请恢复存储后重试。');return false;}}
 async function submit(){if(busy||initial.invalid)return;let entry=draft.pending;
  if(!entry){if(blocked||!eligible||conflict||wrongTarget||others||storageError||!draft.text.trim())return;const input:SelfCompletionInput=action==='complete'?{workspaceId:w,taskId:id,operationId:crypto.randomUUID(),expectedRevision:draft.baseRevision,action,note:draft.text}:{workspaceId:w,taskId:id,operationId:crypto.randomUUID(),expectedRevision:draft.baseRevision,action,completionId:target!,reason:draft.text};entry={input,draftKey:key,title:(action==='complete'?'自办完成':'更正自办完成')+' · '+view.item.name};
   try{holdSelf(entry);if(!persist({...draft,pending:entry}))return;}catch{setStorageError(true);setError('不能保全原请求，尚未发送新的写入。');return;}
  }
  setBusy(true);setError('');const recovering=!!draft.pending;
  try{const receipt=recovering?await api.resolve(entry.input):await api.write(entry.input);if(!mounted.current)return;saved(receipt.item);settleSelf(entry);localStorage.removeItem(copyKey);close();}
  catch(e){if(!mounted.current)return;setError(explain(e));if(rejected(e)){try{settleSelf(entry,true);persist({...draft,pending:null});refresh();}catch{setStorageError(true);setError('原稿保全失败，原请求仍待核对。');}}}
  finally{if(mounted.current)setBusy(false);}
 }
 const safeClose=()=>{if(!storageError)close();else setError('原稿尚未安全保全，请恢复存储或先复制屏幕中的文字。');};
 const area=useRef<HTMLTextAreaElement>(null);
 const content=<form onSubmit={e=>{e.preventDefault();void submit();}}><div className="dialog-body stack">
  {inline&&action==='complete'&&<div className="td-fact-assist">
   {draft.text.trim()&&!busy&&!draft.pending&&!initial.invalid&&!conflict&&!blocked&&eligible?<SuggestText field={area} w={w} a={actor!} value={draft.text} label="整理完成说明" direction="仅整理以下本人已提供的完成事实，不从要求推断结果。没有事实时请追问，不添加事实。" apply={text=>persist({...draft,text})}/>:<Spark name={uiText("整理完成说明")} click={()=>{area.current?.focus();setError('请先写下实际发生的结果。')}} disabled={!!draft.pending||busy||initial.invalid}/>}
  </div>}
  {error&&<p className="callout warning" role="alert">{uiLabel(error)}{storageError&&<button type="button" className="text-link" onClick={()=>persist(draft)}>{uiText("重试保全原稿")}</button>}</p>}
  {initial.invalid&&<p role="alert">{uiText("原设备草稿暂不可读，原始记录保留，未覆盖或发送。")}</p>}
  {(!eligible||blocked||wrongTarget)&&<p className="callout warning">{uiText("当前资格或原完成记录已变化，暂停新的自办写入。原操作仍可核对，原稿保持。")}</p>}
  {others&&<p className="callout warning">{uiText("本任务还有待核原请求或设备记录暂不可读，请先核对已有结果。")}</p>}
  {conflict&&<div className="callout warning"><p>{uiText("当前 Task 已是修订 ")}{view.item.revision}{uiText("，原稿基准 ")}{draft.baseRevision}{uiText(" 保留。请先核对任务和原完成事实。")}</p><button type="button" disabled={busy||!!draft.pending||!eligible||blocked||wrongTarget} onClick={()=>persist({...draft,baseRevision:view.item.revision})}>{uiText("已核对当前任务，保留本稿继续")}</button></div>}
  {action==='correct'&&view.current&&<blockquote className="body-copy">{uiText("原完成说明：")}{view.current.note}<p className="small muted">{view.current.actor.name} · {formatTime(view.current.recordedAt)}</p></blockquote>}
  <label className="field"><span>{action==='complete'?inline?uiText('做成了什么？'):uiText('完成说明 / 事实'):uiText('更正原因')}</span><textarea ref={area} placeholder={inline?uiText('写下实际结果'):''} aria-label={action==='complete'?uiText('完成说明 / 事实'):uiText('更正原因')} rows={5} required maxLength={action==='complete'?20000:5000} value={draft.text} disabled={busy||!!draft.pending||initial.invalid} onChange={e=>persist({...draft,text:e.target.value})}/></label>
  {!inline&&<p className="small muted">{action==='complete'?uiText('只记录本地自办完成，不生成外部交付、验收、Case 结束或目标达成事实。'):uiText('原完成事实保留，追加更正并恢复原准备状态；不会重启外部操作或重新打开 Case。')}</p>}
  {!!copies.length&&<details><summary>{uiText("保留的其他草稿 · ")}{copies.length}</summary>{copies.map(c=><div key={c.key}><pre className="body-copy">{c.draft.text}</pre><button type="button" disabled={busy||!!draft.pending||!!c.draft.pending} onClick={()=>persist(c.draft)}>{uiText("继续编辑这份原稿")}</button></div>)}</details>}
 </div><footer className="dialog-footer">{!inline&&<button type="button" className="btn secondary" disabled={busy||storageError} onClick={safeClose}>{uiText("关闭并保留草稿")}</button>}<button type={draft.pending?'button':'submit'} className="btn primary" onClick={draft.pending?()=>void submit():undefined} disabled={busy||initial.invalid||(!draft.pending&&(storageError||blocked||!eligible||wrongTarget||conflict||others||!draft.text.trim()))}>{draft.pending?uiText('核对原完成结果'):action==='complete'?inline?uiText('记录完成'):uiText('记录完成事实'):uiText('保存留痕更正')}</button></footer></form>;
 return inline?content:<Dialog title={action==='complete'?uiText('完成自办行动'):uiText('更正自办完成')} description={view.item.name} onClose={safeClose} busy={busy}>{content}</Dialog>;
}
function RecordBody({record:r}:{record:SelfCompletionRecord}){return <article className="self-fact"><strong>{r.action==='complete'?uiText('本地自办完成事实'):uiText('原完成事实的更正')}</strong><pre className="body-copy">{r.note??r.reason}</pre><p className="small muted">{r.actor.name} · {formatTime(r.recordedAt)}<br/>{r.caseId?uiText('发生时已关联 Case'):uiText('发生时独立任务（无 Case）')}{r.projectId?uiText(' · 保留原 Project 历史来源'):''}</p><p className="small muted">{uiText("这是本地自办事实，外部交付、验收和目标实绩分别保留。")}</p><details><summary>{uiText("记录来源")}</summary><p className="small muted">{uiText("原记录 ")}{r.id}{uiText(" · Task 修订 ")}{r.taskRevision}</p></details></article>;}
export function SelfTaskPanel({task,navigate,saved,blocked=false,recordId}:{task:TaskRoot;navigate:Navigate;saved(item:TaskRoot):void;blocked?:boolean;recordId?:string}){
 const state=useSelf(task),[action,setAction]=useState<'complete'|'correct'|null>(null);useDeviceChanges();let pending=false;try{pending=otherTaskWrites(task.workspaceId,task.id);}catch{pending=true;}
 const view=state.view,record=recordId?view?.history.find(r=>r.id===recordId):null;
 function accepted(item:TaskRoot){if(item.revision>=task.revision)saved(item);state.reload();}
 const closeReader=()=>navigate(`/tasks/${task.id}`,{replace:true,focus:false});
 return <><Panel title={uiText("本地自办完成")}><div className="card-body stack">
  {state.failed&&<p className="callout warning">{uiText("自办资格与事实暂不可读，已有记录保留。")}<button className="text-link" onClick={state.reload}>{uiText("重试自办记录")}</button></p>}{!view&&!state.failed&&<p role="status">{uiText("正在核对自办资格…")}</p>}
  {view&&<>{view.current?<><RecordBody record={view.current}/><OutcomeEntry w={task.workspaceId} name={task.name} note={view.current.note??''} origin={{kind:'self',taskId:task.id,record:view.current.id,version:view.current.taskRevision}}/></>:<p className="small muted">{uiText("没有当前有效的自办完成事实；外部交付与验收分别管理。")}</p>}
   {view.canComplete&&<button className="btn secondary small" disabled={!state.ready||blocked||pending} onClick={()=>setAction('complete')}>{uiText("完成自办行动")}</button>}
   {view.canCorrect&&<button className="text-link" disabled={!state.ready||blocked||pending} onClick={()=>setAction('correct')}>{uiText("更正自办完成并恢复准备")}</button>}
   {view.qualification!=='known_local'&&<p className="small muted">{uiLabel({external_trace:'已有交接或外部痕迹，继续沿原交付与验收处理。',history_unknown:'原历史资格暂不可核，不开放自办快完成。',parent_unavailable:'原 Case 暂不可核，暂停新的自办写入。',parent_closed:'Case 已结束；原自办工作可记录完成，更正恢复需先重新推进 Case。'}[view.qualification])}</p>}
   {!!view.history.length&&<details><summary>{uiText("自办完成与更正历史 · ")}{view.history.length}</summary>{view.history.map(r=><p key={r.id}><button className="text-link" onClick={()=>navigate(`/tasks/${task.id}?completion=${r.id}`,{focus:false})}>{r.action==='complete'?uiText('阅读原完成事实'):uiText('阅读原更正记录')} · {formatTime(r.recordedAt)}</button></p>)}</details>}
  </>}
 </div></Panel>
 {action&&view&&<SelfForm view={view} action={action} close={()=>setAction(null)} saved={accepted} refresh={state.reload} blocked={!state.ready||blocked}/>}
 {recordId&&<Dialog title={uiText("自办完成 · 准确原记录")} onClose={closeReader}><div className="dialog-body">{record?<RecordBody record={record}/>:<p role="alert">{state.failed?uiText('原记录暂不可读。'):view?uiText('没有找到此准确原记录，未替换为当前事实。'):uiText('正在读取原记录…')}</p>}</div><footer className="dialog-footer"><button className="btn secondary" onClick={closeReader}>{uiText("关闭")}</button></footer></Dialog>}
 </>;
}
export function SelfCaseAction({task,changed,eligible}:{task:TaskRoot;eligible:boolean;changed():void}){const [open,setOpen]=useState(false);return <>{eligible&&['draft','ready'].includes(task.status)&&<button className="text-link small" title={uiText("先核对原任务的自办资格")} onClick={()=>setOpen(true)}>{uiText("完成")}</button>}{open&&<SelfCaseForm task={task} close={()=>setOpen(false)} changed={changed}/>}</>;}
function SelfCaseForm({task,close,changed}:{task:TaskRoot;close():void;changed():void}){const state=useSelf(task);return state.view?<SelfForm view={state.view} action="complete" close={close} saved={()=>changed()} refresh={state.reload} blocked={!state.ready}/>:<Dialog title={uiText("完成自办行动")} onClose={close}><div className="dialog-body"><p role="status">{state.failed?uiText('自办资格暂不可核，未执行完成。'):uiText('正在核对原任务、交接与请求…')}</p>{state.failed&&<button onClick={state.reload}>{uiText("重试资格读取")}</button>}</div></Dialog>;}
export function CaseSelfFacts({workspaceId:w,caseId,navigate,refresh}:{workspaceId:string;caseId:string;navigate:Navigate;refresh:number}){
 const [data,setData]=useState<CaseSelfCompletions|null>(null),[failed,setFailed]=useState(false),[tick,setTick]=useState(0);
 useEffect(()=>{const abort=new AbortController();void api.caseFacts(w,caseId,abort.signal).then(x=>{if(!abort.signal.aborted){setData(x);setFailed(false);}}).catch(()=>{if(!abort.signal.aborted)setFailed(true);});return()=>abort.abort();},[w,caseId,refresh,tick]);
 return <Panel title={uiText("本地自办完成事实")}><div className="card-body stack">{failed&&<p className="callout warning">{uiText("原自办事实暂不可读，不用 Task done 或零条替代。")}<button className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试本地事实")}</button></p>}{!data&&!failed&&<p role="status">{uiText("正在读取原 Task 事实…")}</p>}{data?.items.length===0&&<p className="small muted">{uiText("暂无自办完成记录；外部交付另行接收和验收。")}</p>}{data?.items.map(i=><article key={i.record.id}><button className="text-link" onClick={()=>navigate(`/tasks/${i.task.id}?completion=${i.record.id}`)}>{i.task.name}{uiText(" · 原完成事实")}</button>{i.correction&&<p className="callout">{uiText("已追加更正，原事实保留；未据此生成外部验收。")}</p>}<RecordBody record={i.record}/>{i.correction&&<button className="text-link small" onClick={()=>navigate(`/tasks/${i.task.id}?completion=${i.correction!.id}`)}>{uiText("阅读准确更正记录")}</button>}</article>)}</div></Panel>;
}
