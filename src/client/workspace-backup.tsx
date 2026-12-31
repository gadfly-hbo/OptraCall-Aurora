import {BusinessFolder} from './business.tsx';
import {uiText,uiLabel} from './language.ts';
import {readWorkspaceRenamePending} from './workspace-rename-storage.ts';
import {readTaskPending} from './task-forms.tsx';
import {readPendingSaves} from './case-goal-drafts.ts';
import {Sheet} from './six-layer.tsx';
import {useRef,useState,type ReactNode} from 'react';
import {Dialog} from './ui.tsx';
import {Card} from './settings-card.tsx';
import {formatWorkspaceTime} from './workspace-time.ts';
import {loadWorkspacePersonal,personalKey} from './workspace-personal.ts';
import {backupBase,generation} from './workspace-generation.ts';
import type {BackupCounts,BackupPreview,WorkspacePersonal} from '../shared/backup.ts';

const labels:Record<keyof BackupCounts,string>={
 cases:'Case',tasks:'任务',goals:'目标',knowledge:'知识',versions:'知识版本',operations:'操作记录',drafts:'说明书草稿',
 contents:'已保存文件',bytes:'已存文件总字节',threads:'助手会话',sessions:'Pi 原生记录',unavailable:'缺原生记录',
 damaged:'缺失或损坏文件',pendingFiles:'待核文件操作',receipts:'接收映射',pending:'待核请求',pins:'个人关注',reminders:'提醒偏好'
};
function Counts({value}:{value:BackupCounts}){
 return <dl className="backup-counts">{(Object.keys(labels) as (keyof BackupCounts)[]).map(k=>
  <div key={k}><dt>{uiLabel(labels[k])}</dt><dd>{value[k].toLocaleString()}</dd></div>)}</dl>;
}
type Review=BackupPreview&{file:File;personal:WorkspacePersonal};
const omitted='含已保存业务版本、说明书编辑稿、本人已存输入、建议、授权记录和可读取的 Pi 原生历史。未提交的窗口输入、凭据、设备外观和派生索引不在备份中。未落盘的会话内容无法还原。';
async function request(action:string,data:File|WorkspacePersonal,headers:Record<string,string>={}){
 const response=await fetch(backupBase+action,{method:'POST',headers:{'X-Aurora-Request':'1',
  'Content-Type':data instanceof File?'application/octet-stream':'application/json',...headers},body:data instanceof File?data:JSON.stringify(data)});
 if(!response.ok){
  const error=await response.json().catch(()=>null);
  if(error?.error==='SESSION_VALIDATOR_REQUIRED')throw Error('SESSION_VALIDATOR_REQUIRED');
  if(error?.error==='OPERATIONS_CHANGED')throw Error('OPERATIONS_CHANGED');
  throw Error(response.status===409?'STALE':response.status===503?'BUSY':'FAILED');
 }
 return response;
}
type BackupSheet={name:string;actor:string;recovery:ReactNode;diagnostics:ReactNode;close():void;back():void};
// A completed response belongs to this document, not to other windows or restored generations.
let recent:{w:string;a:string;time:string;counts:BackupCounts}|undefined;
export function WorkspaceBackup({w,a,blocked,sheet}:{w:string;a:string;blocked:boolean;sheet?:BackupSheet}){
 const picker=useRef<HTMLInputElement>(null);
 const initial=recent?.w===w&&recent.a===a?recent:undefined;
 const [time,record]=useState(initial?.time??''),[rejected,reject]=useState(false);
 function reopen(){location.replace(sheet?'/?restored=1':'/settings')}
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [review,setReview]=useState<Review>(),[agreed,setAgreed]=useState(false);
 const pendingKey='aurora.restore.'+w+'.'+a;
 function pending(){try{return localStorage.getItem(pendingKey)??'';}catch{return '';}}
 const [last,setLast]=useState<BackupCounts|undefined>(initial?.counts),[unknown,setUnknown]=useState(pending);
 function settle(token:string){
  if(localStorage.getItem(pendingKey)===token)localStorage.removeItem(pendingKey);
  setUnknown('');
 }
 async function run(fn:()=>Promise<void>){
  setBusy(true);setMessage('');setError('');
  try{await fn();}
  catch(e){
   const code=e instanceof Error?e.message:'';
   setError(code==='SESSION_VALIDATOR_REQUIRED'?'缺少助手会话校验组件。请保留原备份，在本机兼容的 Aurora 独立端核验后再恢复。':
    code==='OPERATIONS_CHANGED'?'备份与当前成果、已存稿、授权或操作记录不一致。当前资料已保留，请先备份当前空间并核对版本。':
    code==='STALE'?'资料、文件或预览已变化，请重新选择备份。':
    code==='BUSY'?'本机还有操作正在进行，完成后请重试。':
    code==='RENAME_PENDING'?'请先核对空间更名的原操作。当前资料已保留，未提交替换。':
    code==='IN_FLIGHT'?'有在途操作或待核回执，请先核对邮件、知识云、市场或模型请求。当前资料未替换。':
    code==='WORK_PENDING'?'请先核对任务、Case 或其他待处理的原操作。当前资料已保留，未提交替换。':
    code==='HOLD'?'无法保留恢复操作标识，尚未提交。请检查浏览器存储后重试。':
    code==='EXPORT'?'无法生成完整备份。请检查原件、会话、个人状态和磁盘空间后重试。':
    '备份未通过检查。请核对格式、版本、空间、本人和文件完整性。当前资料未替换。');
  }finally{setBusy(false);}
 }
 // A restore can replace the only receipt for a local operation. Re-read
 // browser records on both sides of preview and inside the confirmation lock.
 function checkPending(){
  const rename=readWorkspaceRenamePending(w,a);
  if(rename.items.length||rename.unavailable)throw Error('RENAME_PENDING');
  const tasks=readTaskPending(w),cases=readPendingSaves(w);
  if(tasks.items.length||tasks.unavailable||cases.pending.length||cases.unavailable)throw Error('WORK_PENDING');
 }
 const locked=(fn:(value:WorkspacePersonal)=>Promise<void>)=>navigator.locks.request(personalKey(w,a),async()=>fn(await loadWorkspacePersonal(w,a)));
 function download(){void run(async()=>{
  try{
   setMessage('正在核对本机资料并生成备份…');
   await locked(async value=>{
    const response=await request('export',value),blob=await response.blob();
    const time=response.headers.get('X-Aurora-Time')!;
    if(!blob.size||blob.size!==Number(response.headers.get('Content-Length')))throw Error();
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='Aurora-'+time.slice(0,10)+'.aurora';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),60_000);
    recent={w,a,time:formatWorkspaceTime(time),counts:JSON.parse(response.headers.get('X-Aurora-Counts')!)};
    record(recent.time);setLast(recent.counts);
    setMessage('已生成 · '+formatWorkspaceTime(time)+'。请在浏览器下载记录中确认保存。');
   });
  }catch(e){setMessage('');if(e instanceof Error&&e.message==='SESSION_VALIDATOR_REQUIRED')throw e;throw Error('EXPORT');}
 });}
 function select(file:File){reject(false);void run(async()=>{
  setMessage('正在检查备份，尚未替换…');
  try{
   checkPending();
   const data:BackupPreview=await (await request('preview',file)).json(),personal=await loadWorkspacePersonal(w,a);
   checkPending();
   if(data.current.pending)throw Error('IN_FLIGHT');
   data.current.pins=personal.pins.length;data.current.reminders=Object.keys(personal.notifications).length;
   setReview({...data,file,personal});setAgreed(false);
  }catch(e){reject(true);throw e}finally{setMessage('');}
 });}
 async function query(token:string){
  try{
   const r=await fetch(backupBase+'status',{cache:'no-store'});
   if(!r.ok)throw Error();
   const status=await r.json();
   if(status.token===token){settle(token);reopen();return;}
   if(status.token!==generation)throw Error();
   settle(token);setError('当前仍是原资料。请重新选择备份。');
  }catch{setUnknown(token);if(!sheet)setMessage('恢复结果待核对。请勿再次提交。');}
 }
 function confirm(item:Review){void run(async()=>{
  try{
   await locked(async now=>{
    checkPending();
    if(JSON.stringify(item.personal)!==JSON.stringify(now))throw Error('STALE');
    if(pending()){setUnknown(pending());return;}
    try{
     localStorage.setItem(pendingKey,item.token);
     if(pending()!==item.token)throw Error();
    }catch{throw Error('HOLD');}
    try{
     const r=await request('restore',item.file,{'X-Aurora-Confirm':'replace','X-Aurora-Preview':item.token});
     const state=await r.json();
     if(state.token!==item.token)throw Error('UNKNOWN');
     if(!state.durable){
      setUnknown(item.token);setMessage('已切换，但磁盘持久化待核对。保留备份，请检查磁盘后再重开。');return;
     }
     settle(item.token);reopen();
    }catch(e){
     if(e instanceof Error&&['STALE','BUSY','OPERATIONS_CHANGED','SESSION_VALIDATOR_REQUIRED'].includes(e.message)){settle(item.token);throw e;}
     await query(item.token);
    }
   });
  }finally{setReview(undefined);}
 });}
 if(sheet){
  function cancel(){setReview(undefined);reject(false);setError('');setMessage('');setAgreed(false)}
  const back=review||rejected?cancel:sheet.back;
  const title=review?'恢复预检':rejected?'未通过预检':'本地数据与备份';
  const control=<input ref={picker} hidden aria-label={uiText("选择备份文件")} type="file" accept=".aurora" disabled={busy||blocked||!!unknown||!!review}
   onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)select(file)}}/>;
  return <Sheet key={title} title={uiLabel(title)} close={()=>{if(!busy)sheet.close()}} back={busy?undefined:back}>
   <div className="sx-local">{control}
   {review?<><p>{uiText("同一空间、本人、格式和原件检查通过。")}</p>
    <dl><div><dt>{uiText("空间名称")}</dt><dd>{review.currentName} → {review.workspace.name}</dd></div>
    {(['tasks','cases','knowledge'] as const).map(k=><div key={k}><dt>{uiLabel(labels[k])}</dt><dd>{review.current[k]} → {review.incoming[k]}</dd></div>)}</dl>
    <details><summary>{uiText("核对完整范围")}</summary><p>{review.file.name} · {formatWorkspaceTime(review.createdAt)}{uiText(" · 数据库 ")}{review.schema}</p>
     <h3>{uiText("备份内容")}</h3><Counts value={review.incoming}/><h3>{uiText("当前资料")}</h3><Counts value={review.current}/><p>{omitted}</p></details>
    {!!review.current.damaged&&<p role="alert">{uiText("当前缺失或损坏 ")}{review.current.damaged}{uiText(" 份文件。")}</p>}
    <p className="sx-risk">{uiText("将替换本地资料，保留恢复前目录。不会合并记录。未提交的窗口输入不随备份恢复。")}</p>
    <p>{uiText("保留设备外观。凭据不会恢复，邮件、授权与模型请求不会自动重发。")}</p>
    <label><input type="checkbox" checked={agreed} disabled={busy} onChange={e=>setAgreed(e.target.checked)}/>{uiText(" 已核对范围，同意替换本地资料")}</label>
    <footer><button disabled={busy} onClick={cancel}>{uiText("取消")}</button>
     <button className="sx-main" disabled={busy||!agreed||blocked} onClick={()=>confirm(review)}>{busy?uiText('正在恢复…'):uiText('确认替换')}</button></footer></>:
    rejected?<><p role="alert">{uiLabel(error)}</p><button className="sx-option" disabled={busy||blocked} onClick={()=>picker.current?.click()}>{uiText("重新选择")}</button></>:
    <><BusinessFolder w={w}/><dl><div><dt>{uiText("空间")}</dt><dd>{sheet.name}</dd></div><div><dt>{uiText("最近生成")}</dt><dd>{time||uiText('尚无本次记录')}</dd></div></dl>
     {unknown?<><p className="sx-risk">{uiText("恢复结果未明。请先核对原操作，不能重新提交。")}</p>
      <button className="sx-option" disabled={busy} onClick={()=>void run(()=>query(unknown))}>{uiText("核对原结果")}</button></>:<>
      <button className="sx-option" disabled={busy} onClick={download}><span>{uiText("生成本地备份")}</span><span aria-hidden="true">›</span></button>
      <button className="sx-option" disabled={busy||blocked} onClick={()=>picker.current?.click()}><span>{uiText("从备份恢复")}</span><span aria-hidden="true">›</span></button>
      {blocked&&<p>{uiText("请先核对本地偏好与未完成的设置。")}</p>}</>}
     <p>{uiText("仅在本机生成，未加密，上限 2 GiB。请妥善保管，不会上传到云端。")}</p>
     {message&&<p role="status">{uiLabel(message)}</p>}{error&&<p role="alert">{uiLabel(error)}</p>}
     {generation&&!unknown&&<p role="status">{uiText("已切换本地资料，原目录保留。授权待核对，请检查模型处理方、邮箱、知识云和未完成的操作。历史记录不代表当前权限。")}</p>}
     <details><summary>{uiText("备份包含什么")}</summary><p>{omitted}</p>
      <p>{uiText("仅含本机已存原件、接收回执和当前浏览器本人的关注与提醒。缓存及临时文件不入包。")}</p>
      {last&&<><h3>{uiText("本次范围与缺项")}</h3><Counts value={last}/></>}</details>
     <details><summary>{uiText("诊断信息")}</summary><p>{uiText("本地操作者 · ")}{sheet.actor}</p>{sheet.diagnostics}</details>
    </>}
    {sheet.recovery}
   </div>
  </Sheet>
 }
 return <Card title={uiText("本地业务备份")} intro={uiText("本机实际导出，恢复前先检查和预览。")}>
  <div className="backup-actions">
   {generation&&<p className="callout">{uiText("当前空间已从本地备份恢复。授权待核对。请先核对当前版本、模型处理方和未完回执，不会自动重发。")}</p>}
   <p>{uiText("包括业务记录、准确版本和关系、实际文件、个人设置及本浏览器的关注与提醒。备份未加密，上限 2 GiB，请妥善保管。不会上传知识云。")}</p>
   <button className="btn primary" disabled={busy||!!unknown} onClick={download}>{uiText("下载本地业务备份")}</button>
   {last&&<details><summary>{uiText("查看本次备份范围")}</summary><Counts value={last}/></details>}
   <h3>{uiText("检查并恢复备份")}</h3>
   <p>{uiText("选择同一空间、本人的备份，只做本机检查。确认后才替换当前快照。")}</p>
   <label className="field"><span>{uiText("选择备份文件")}</span><input type="file" accept=".aurora" disabled={busy||blocked||!!unknown}
    onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)select(file);}}/></label>
   {blocked&&<small>{uiText("请先保存或核对尚未处理的设置。")}</small>}
   {message&&<p role="status">{uiLabel(message)}</p>}{error&&<p role="alert">{uiLabel(error)}</p>}
   {unknown&&!message&&<p role="status">{uiText("上次恢复结果仍待核对。请勿再次提交。")}</p>}
   {unknown&&<button className="btn secondary" disabled={busy} onClick={()=>void run(()=>query(unknown))}>{uiText("核对恢复结果")}</button>}
  </div>
  {review&&<Dialog title={uiText("恢复本地业务备份")} description={uiText("先核对替换范围。取消保持现有资料，恢复不触发外发或重新授权。")} wide focusClose busy={busy} className="backup-modal" onClose={()=>setReview(undefined)}>
   <div className="dialog-body">
    <dl className="backup-meta"><dt>{uiText("来源空间")}</dt><dd>{review.workspace.name} · {review.workspace.id}</dd>
     <dt>{uiText("备份时间")}</dt><dd>{formatWorkspaceTime(review.createdAt)}</dd><dt>{uiText("来源版本")}</dt><dd>{uiText("Aurora · 数据库 ")}{review.schema}</dd>
     <dt>{uiText("备份包大小")}</dt><dd>{review.file.size.toLocaleString()} bytes</dd>
     <dt>{uiText("已存文件总字节")}</dt><dd>{review.incoming.bytes.toLocaleString()} bytes</dd></dl>
    <p className="small muted">{uiText("备份包还包含数据库和清单。已存文件只统计本地保存的文件内容。")}</p>
    {review.current.damaged>0&&<p role="alert">{uiText("当前有 ")}{review.current.damaged}{uiText(" 份文件缺失或损坏，已从当前可读文件数扣除。")}</p>}
    <h3>{uiText("将恢复的范围")}</h3><Counts value={review.incoming}/>
    <details><summary>{uiText("查看当前本地范围")}</summary><Counts value={review.current}/></details>
    <p className="callout warning">{uiText("本地业务快照将被替换。不会合并记录。目录和偏好将回到备份时的状态，请先下载当前资料。")}</p>
    <h3>{uiText("未覆盖及需另行核对")}</h3><p>{omitted}</p>
    <p className="callout warning">{uiText("发送、发布与授权回执只作历史。不会自动重发或恢复权限，请按原操作核对远端状态。其他页面需刷新。")}</p>
    <label><input type="checkbox" checked={agreed} disabled={busy} onChange={event=>setAgreed(event.target.checked)}/>{uiText(" 已核对范围，明确恢复此本地快照，远端状态另行核对。")}</label>
   </div>
   <footer className="dialog-footer"><button className="btn secondary" disabled={busy} onClick={()=>setReview(undefined)}>{uiText("取消")}</button>
    <button className="btn primary" disabled={busy||!agreed||blocked} onClick={()=>confirm(review)}>{busy?uiText('正在恢复…'):uiText('确认恢复本地快照')}</button></footer>
  </Dialog>}
 </Card>;
}
export function HistoryBoundary(){return <p>{omitted}</p>;}
