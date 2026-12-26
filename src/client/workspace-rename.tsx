import {uiText,uiLabel} from './language.ts';
import {personalKey} from './workspace-personal.ts';
import {Sheet,Option} from './six-layer.tsx';
import {WritingContext} from './six-writing.tsx';
import {useContext} from 'react';
import {useEffect,useRef,useState} from 'react';import type {LocalActor} from '../shared/root-contracts.ts';import type {WorkspacePreferences,WorkspaceRenameReceipt} from '../shared/workspace-hub-contracts.ts';
import {createWorkspaceHubClient} from './workspace-hub-api.ts';import {knowledgeWindow} from './knowledge-storage.ts';import {ManagementClientError} from './management-api.ts';import {Dialog,errorText} from './ui.tsx';import type {WorkspaceRenameDraft,WorkspaceRenamePending} from './workspace-rename-storage.ts';
import {workspaceRenameKey,readWorkspaceRenameDraft,saveWorkspaceRenameDraft,readWorkspaceRenamePending,holdWorkspaceRename,settleWorkspaceRename} from './workspace-rename-storage.ts';
const api=createWorkspaceHubClient();
export function WorkspaceRenameRecovery({w,actor,onRecover}:{w:string;actor:LocalActor;onRecover(entry:WorkspaceRenamePending):void}){const [,redraw]=useState(0);useEffect(()=>{const changed=()=>redraw(n=>n+1);window.addEventListener('storage',changed);window.addEventListener('aurora:workspace-rename',changed);return()=>{window.removeEventListener('storage',changed);window.removeEventListener('aurora:workspace-rename',changed);};},[w,actor.id]);const state=readWorkspaceRenamePending(w,actor.id);return <>{state.unavailable&&<p role="alert" className="callout warning">{uiText("本机空间改名的原请求暂不可读，原数据保留，没有自动重放。")}</p>}{state.items.length>0&&<section className="callout warning" aria-label={uiText("空间名称待核结果")}><p>{uiText("有空间名称保存结果尚待核对。空间身份和业务记录不变。")}</p>{state.items.map(p=><button className="text-link" key={p.input.operationId} onClick={()=>onRecover(p)}>{uiText("核对原空间名称结果 · ")}{p.input.name}</button>)}</section>}</>;}
export function WorkspaceRenameDialog({w,actor,recover,onClose,onSaved,back,onRefresh}:{onRefresh?():void;back?():void;w:string;actor:LocalActor;recover?:WorkspaceRenamePending;onClose():void;onSaved(r:WorkspaceRenameReceipt):void}){
 const started=useRef(false),compact=!!useContext(WritingContext);
 const [editing,edit]=useState(false),[absent,markAbsent]=useState(false);

 const [key]=useState(()=>{try{return recover?.draftKey??workspaceRenameKey(w,actor.id,knowledgeWindow());}catch{return '';}}),[draft,setDraft]=useState<WorkspaceRenameDraft|null>(()=>{try{return recover?JSON.parse(recover.draftRaw):key?readWorkspaceRenameDraft(key,w,actor.id):null;}catch{return null;}}),[bad,setBad]=useState(()=>{try{if(!key)return true;if(recover)return false;readWorkspaceRenameDraft(key,w,actor.id);return false;}catch{return true;}}),[current,setCurrent]=useState<WorkspacePreferences|null>(null),[pending,setPending]=useState<WorkspaceRenamePending|null>(recover??null),[busy,setBusy]=useState(false),[failure,setFailure]=useState(''),[tick,setTick]=useState(0),[conflict,setConflict]=useState(false);
 useEffect(()=>{const abort=new AbortController();void api.read(w,abort.signal).then(v=>{if(abort.signal.aborted)return;setCurrent(v);setDraft(old=>old??{workspaceId:w,actorId:actor.id,name:v.workspace.name,expectedRevision:v.revision,pendingOperationId:null});}).catch(()=>{if(!abort.signal.aborted)setFailure('当前空间资料暂不可读，原名称稿与请求保留，可以重试。');});return()=>abort.abort();},[w,tick]);
 useEffect(()=>{if(draft?.pendingOperationId&&!pending){const saved=readWorkspaceRenamePending(w,actor.id).items.find(p=>p.input.operationId===draft.pendingOperationId);if(saved)setPending(saved);else{setBad(true);setFailure('原名称稿记录了未决操作，但原请求暂不可读；未重新生成或发送。');}}},[draft?.pendingOperationId,pending,w,actor.id]);
 function changeName(name:string){if(!draft||pending||busy)return;const next={...draft,name};setDraft(next);try{saveWorkspaceRenameDraft(key,next);setFailure('');}catch{setFailure('本次名称稿暂未保全，当前输入保持；恢复本机存储后再保存。');}}
 async function save(resolve=false,retry=false){if(started.current||busy||bad||!draft||!key||(!resolve&&!current))return;started.current=true;markAbsent(false);let entry=pending;setBusy(true);setFailure('');try{if(!resolve){if(pending)throw Error('Original result unresolved');saveWorkspaceRenameDraft(key,draft);entry=await navigator.locks.request(personalKey(w,actor.id),{ifAvailable:true},lock=>{
   if(!lock||localStorage.getItem('aurora.restore.'+w+'.'+actor.id)){
    setFailure('请先核对本地资料操作，名称稿已保留。');return null;
   }
   return holdWorkspaceRename(key,draft,{workspaceId:w,operationId:crypto.randomUUID(),expectedRevision:draft.expectedRevision,name:draft.name});
  });
  if(!entry)return;
  setPending(entry);}if(!entry)throw Error('Missing original request');if(retry&&!readWorkspaceRenamePending(w,actor.id).items.some(p=>p.input.operationId===entry?.input.operationId)){
   setFailure('原请求已变化，请重新打开空间资料核对。');return
  }
  const result=!resolve?await api.rename(entry.input):!retry?await api.lookup(entry.input):await api.resolve(entry.input);
 if(!result){markAbsent(true);setFailure('尚未查到原回执，未重新提交。');return}
 try{settleWorkspaceRename(entry,false);}catch{/* Original receipt remains resolvable; never undo a committed rename. */}onSaved(result);}catch(e){const code=e instanceof ManagementClientError?e.code:'LOCAL_STORAGE';if(code==='REVISION_CONFLICT'){if(compact)setCurrent(null);setConflict(true);setTick(n=>n+1);}const known=e instanceof ManagementClientError&&(!resolve||e.knownUnapplied)&&['INVALID_INPUT','FORBIDDEN','REVISION_CONFLICT','OPERATION_CONFLICT'].includes(code);if(known&&entry){try{settleWorkspaceRename(entry,true);setPending(null);setDraft(old=>old?{...old,pendingOperationId:null}:old);}catch{setBad(true);}}setFailure(errorText[code]??'名称尚未保存，原稿和请求保持。');}finally{started.current=false;setBusy(false);}}
 if(compact){
  const close=()=>{if(!busy)onClose()};
  const recoveries=readWorkspaceRenamePending(w,actor.id);
  const summary=!editing||!!pending;
  const rebase=(keep:boolean)=>{
   if(!current||!draft||pending||busy)return;
   const next={...draft,expectedRevision:current.revision,name:keep?draft.name:current.workspace.name};
   try{saveWorkspaceRenameDraft(key,next);setDraft(next);setConflict(false);setFailure('');if(!keep){edit(false);onRefresh?.()}}
   catch{setBad(true)}
  };
  return <Sheet key={summary?"summary":conflict?"conflict":"edit"} title={summary?uiText('空间资料'):conflict?uiText('名称已更新'):uiText('更改空间名称')} close={close}
   back={busy?undefined:summary?back:()=>edit(false)}>
   <div className="sx-local">
   {summary?<><dl><div><dt>{uiText("当前空间")}</dt><dd>{current?.workspace.name??uiText('待核对')}</dd></div>
    <div><dt>{uiText("本地操作者")}</dt><dd>{actor.name}</dd></div></dl>
    {pending?<>{!failure&&<p role="status">{uiText("更名结果待核对，暂不重复提交。")}</p>}
      <button disabled={busy} className="sx-option" onClick={()=>void save(true)}>{uiText("核对原操作")}</button>
      <p>{pending.input.name}</p>
      {absent&&<button className="sx-option" onClick={()=>void save(true,true)}>{uiText("按原操作号重试")}</button>}</>:recoveries.items.length?<>{recoveries.items.map(entry=><button className="sx-option" key={entry.input.operationId} onClick={()=>setPending(entry)}>{uiText("核对更名 · ")}{entry.input.name}</button>)}</>:
      current&&!bad&&!recoveries.unavailable&&<Option name={uiText("更改空间名称")} click={()=>edit(true)}/>}</>:
    conflict?<><dl><div><dt>{uiText("本人输入")}</dt><dd>{draft?.name}</dd></div><div><dt>{uiText("另一窗口已保存")}</dt><dd>{current?.workspace.name??uiText('正在读取…')}</dd></div></dl>
    <p>{uiText("保留输入后，可按新版本继续编辑。")}</p>
    <button className="sx-option" disabled={!current||busy} onClick={()=>rebase(true)}>{uiText("保留本人输入")}</button>
    <button className="sx-option" disabled={!current||busy} onClick={()=>rebase(false)}>{uiText("采用已保存名称")}</button></>:
    <form onSubmit={e=>{e.preventDefault();if(current&&draft?.name.trim()&&draft.name.trim()!==current.workspace.name)void save()}}>
     <label className="field">{uiText("空间名称")}<input name="workspaceName" data-focus maxLength={200} value={draft?.name??''} disabled={!draft||busy||bad} onChange={e=>changeName(e.target.value)}/></label>
     <p>{uiText("只改当前空间的名称。资料位置、操作者和任务责任不变。")}</p>
     <footer><button type="button" disabled={busy} onClick={()=>edit(false)}>{uiText("取消")}</button>
      <button type="submit" className="sx-main" disabled={busy||bad||!current||!draft?.name.trim()||draft.name.trim()===current.workspace.name}>{uiText("保存名称")}</button></footer>
    </form>}
   {(bad||recoveries.unavailable)&&<p role="alert">{uiText("本地名称稿或原操作暂不可读，未覆盖原记录。")}</p>}
   {failure&&(!conflict||!current)&&<p role="alert">{uiLabel(failure)}</p>}
   {failure&&!current&&<button className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试空间资料")}</button>}
   </div></Sheet>
 }
 return <Dialog className="wh-rename-dialog" title={uiText("本地工作空间")} description={uiText("首期一个本地空间；更正名称不切换数据，也不改写已有责任与记录。")} busy={busy} onClose={onClose}><form onSubmit={e=>{e.preventDefault();void save();}}><div className="dialog-body"><label className="field"><span>{uiText("空间名称")}</span><input aria-label={uiText("空间名称")} name="workspaceName" aria-invalid={!!draft&&!draft.name.trim()} value={draft?.name??''} maxLength={200} disabled={!draft||busy||!!pending||bad} onChange={e=>changeName(e.target.value)}/>{draft&&!draft.name.trim()&&<small role="status">{uiText("空间名称不能为空。")}</small>}</label><label className="field"><span>{uiText("本地操作者")}</span><input value={actor.name} readOnly/><small>{uiText("操作者沿当前本地用户记录。负责人和外部执行者在各对象中分别记录。")}</small></label><p className="callout">{uiText("本地管理无需登录。")}</p>{bad&&<p role="alert" className="callout warning">{uiText("原名称稿或本机存储暂不可读，没有覆盖旧数据或发送新的改名。")}</p>}{failure&&<p role="alert" className="callout warning">{uiLabel(failure)}</p>}{!current&&<button type="button" className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试空间资料")}</button>}{pending&&<button type="button" className="btn secondary" disabled={busy} onClick={()=>void save(true)}>{uiText("核对原空间名称结果")}</button>}{pending&&absent&&<button type="button" className="btn secondary" disabled={busy} onClick={()=>void save(true,true)}>{uiText("按原操作号重试")}</button>}{conflict&&!pending&&<section className="callout"><p>{uiText("当前名称：")}{current?.workspace.name??uiText('待核对')}{uiText("；本次原稿：")}{draft?.name}。</p><button type="button" className="text-link" onClick={()=>{setTick(n=>n+1);}}>{uiText("读取当前名称与基准")}</button><button type="button" className="text-link" disabled={!current||busy||current.revision===draft?.expectedRevision} onClick={()=>{if(!draft||!current)return;const next={...draft,expectedRevision:current.revision};try{saveWorkspaceRenameDraft(key,next);setDraft(next);setConflict(false);setFailure('已按已读基准保留本次名称稿，请再保存。');}catch{setBad(true);}}}>{uiText("按已读基准保留本次稿")}</button></section>}</div><footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>{uiText("取消并保留名称稿")}</button><button type="submit" className="btn primary" disabled={busy||bad||!!pending||conflict||!current||!draft?.name.trim()}>{uiText("保存空间名称")}</button></footer></form></Dialog>;
}
