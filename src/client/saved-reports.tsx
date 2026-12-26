import {uiText,uiLabel} from './language.ts';
import {useEffect,useState} from 'react';
import type {TaskRoot} from '../shared/root-contracts.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import {Dialog,Panel} from './ui.tsx';

type Report={reportId:string;version:number;title:string;briefVersion:number};
type Draft={draftId:string;revision:number;name:string;reportId:string};
type Directory={items:Report[];drafts:Draft[]};
type Original={source:string;text:string;files:{id:string;name:string}[]};
type Review={stamp:string;taskRevision:number;base:number;previous:string;body:string;limited:boolean;matches:number;
 fields:{label:string;before:string;after:string}[];
 originals:{name:string;sizeBytes:number;added:boolean}[];
 references:{title:string;uses:string[]}[]};
type Receipt={confirmed:number;changed:boolean};
type Open={report:Report;original:Original}|{report:Report;draft:Draft;review:Review};
const {request}=createManagementClient();
function directory(x:unknown):x is Directory{
 return v.record(x)&&Array.isArray(x.items)&&Array.isArray(x.drafts)&&
  x.items.every(r=>v.record(r)&&v.id(r.reportId)&&v.integer(r.version)&&v.str(r.title)&&v.integer(r.briefVersion))&&
  x.drafts.every(d=>v.record(d)&&v.id(d.reportId)&&v.id(d.draftId)&&v.integer(d.revision)&&v.str(d.name));
}
function original(x:unknown):x is Original{
 return v.record(x)&&v.str(x.source)&&v.str(x.text)&&Array.isArray(x.files)&&x.files.every(f=>v.record(f)&&v.id(f.id)&&v.str(f.name));
}
function reviewed(x:unknown):x is Review|Receipt{
 return v.record(x)&&(v.integer(x.confirmed)&&typeof x.changed==='boolean'||
  v.str(x.stamp)&&/^[a-f0-9]{64}$/.test(x.stamp)&&v.integer(x.taskRevision)&&v.integer(x.base)&&v.str(x.previous)&&v.str(x.body)&&
  typeof x.limited==='boolean'&&v.integer(x.matches)&&
  Array.isArray(x.fields)&&x.fields.every(f=>v.record(f)&&v.str(f.label)&&v.str(f.before)&&v.str(f.after))&&
  Array.isArray(x.originals)&&x.originals.every(f=>v.record(f)&&v.str(f.name)&&v.integer(f.sizeBytes)&&typeof f.added==='boolean')&&
  Array.isArray(x.references)&&x.references.every(r=>v.record(r)&&v.str(r.title)&&Array.isArray(r.uses)&&r.uses.every(v.str)));
}
function load<T>(task:TaskRoot,action:string,valid:(x:unknown)=>x is T,report?:Report,draft?:Draft,review?:Review,signal?:AbortSignal){
 const identity={...(report?{reportId:report.reportId,version:report.version}:{}),
  ...(draft?{draftId:draft.draftId,revision:draft.revision}:{})};
 return request('/api/tasks/'+task.id+'/saved-reports',(x):x is T=>v.record(x)&&x.workspaceId===task.workspaceId&&x.taskId===task.id&&
  Object.entries(identity).every(([k,n])=>x[k]===n)&&valid(x),
  {workspaceId:task.workspaceId,action,...identity,...(review?{stamp:review.stamp,taskRevision:review.taskRevision}:{})},signal);
}

export function SavedReports({task,blocked}:{task:TaskRoot;blocked:boolean}){
 const [list,setList]=useState<Directory>(),[open,setOpen]=useState<Open>(),[tick,refresh]=useState(0);
 const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{
  const abort=new AbortController();
  void load(task,'list',directory,undefined,undefined,undefined,abort.signal).then(data=>{
   if(!abort.signal.aborted){setList(data);setFailed(false);}
  }).catch(()=>{if(!abort.signal.aborted)setFailed(true);});
  return ()=>abort.abort();
 },[task.id,task.workspaceId,task.revision,tick]);
 async function show(report:Report,draft?:Draft,confirm?:Review){
  if(busy)return;
  setBusy(true);setMessage('');
  try{
   if(!draft){
    setOpen({report,original:await load(task,'read',original,report)});return;
   }
   const result=await load(task,confirm?'confirm':'compare',reviewed,report,draft,confirm);
   if('confirmed' in result){
    setMessage((result.changed?'已确认 V':'内容未变，沿用 V')+result.confirmed);
    setOpen(undefined);refresh(n=>n+1);
   }else if(!confirm&&result.taskRevision===task.revision)setOpen({report,draft,review:result});
   else throw Error('RECHECK');
  }catch{
   setOpen(undefined);
   setFailed(true);
   setMessage(confirm?'确认结果待核对。请重新核对原草稿和正式版本，未自动重试。':'原件或版本需重新核对。请检查任务来源及草稿修订。');
  }finally{setBusy(false);}
 }
 if(!list?.items.length&&!failed)return null;
 const disabled=busy||blocked||failed;
 return <Panel title={uiText("阶段报告")} className="dw-delivery">
  <div className="card-body stack">
   {message&&<p role="status" className="callout">{uiLabel(message)}</p>}
   {failed&&<p role="alert" className="callout warning">{uiText("报告或草稿暂不可核实。 ")}<button className="text-link" onClick={()=>{setMessage('');refresh(n=>n+1);}}>{uiText("重新核对")}</button></p>}
   {list?.items.map(r=><article key={r.reportId} className="delivery-card">
    <header><strong>{r.title}</strong><small>{uiText("报告 V")}{r.version}{uiText(" · 说明书 V")}{r.briefVersion}</small></header>
    <button className="text-link" disabled={disabled} onClick={()=>void show(r)}>{uiText("查看报告")}</button>
    {list.drafts.filter(d=>d.reportId===r.reportId).map(d=><header key={d.draftId}>
     <span>{d.name}{uiText(" · 个人草稿 · 修订 ")}{d.revision}</span>
     <button className="btn secondary small" disabled={disabled} onClick={()=>void show(r,d)}>{uiText("继续空间草稿")}</button>
    </header>)}
   </article>)}
  </div>
  {open&&('original' in open?<Dialog title={open.report.title} description={open.original.source} onClose={()=>setOpen(undefined)}>
   <div className="dialog-body stack"><div className="record-copy">{open.original.text}</div>
    {open.original.files.map(f=><a key={f.id} className="text-link" href={'/api/contents/'+f.id+'/bytes'} download={f.name}>{uiText("下载原件 · ")}{f.name}</a>)}
   </div>
  </Dialog>:<Dialog title={open.review.base?uiText('确认修订 V')+(open.review.base+1):uiText('确认新知识')} description={open.draft.name+' · '+open.report.title+' V'+open.report.version}
    onClose={()=>setOpen(undefined)} busy={busy}>
   <div className="dialog-body stack">
    {open.review.base>0&&<><strong>{uiText("现行 V")}{open.review.base}</strong><div className="record-copy">{open.review.previous}</div></>}
    <strong>{uiText("修订后全文")}</strong><div className="record-copy">{open.review.body}</div>
    {open.review.fields.map(f=><div className="record-copy" key={f.label}>
     <b>{f.label}</b>　{open.review.base>0&&f.before!==f.after&&<>{f.before||uiText('未填写')} → </>}{f.after||uiText('未填写')}
    </div>)}
    {open.review.originals.length>0&&<div><strong>{uiText("随附原件")}</strong>
     {open.review.originals.map((f,i)=><div key={i} className="record-copy">{f.added?uiText('新增'):uiText('沿用')} · {f.name} · {f.sizeBytes}{uiText(" 字节")}</div>)}
    </div>}
    {open.review.base>0&&<div><strong>{uiText("沿用 V")}{open.review.base}{uiText(" 的引用对象 · ")}{open.review.references.length}</strong>
     {open.review.references.map((r,i)=><div className="record-copy" key={i}>{r.title}　{r.uses.join('、')}</div>)}
    </div>}
    {open.review.matches>0&&<p className="callout warning">{uiText("另有 ")}{open.review.matches}{uiText(" 份同名知识，本次仅确认当前草稿。")}</p>}
    {open.review.limited&&<p className="callout warning">{uiText("来源有限制，确认后限制仍然生效。")}</p>}
    <p className="callout">{uiText("历史交接和决定继续引用旧版。主动发现范围不扩大，内容相同不新增版本。")}</p>
   </div>
   <footer className="dialog-footer">
    <button className="btn secondary" disabled={busy} onClick={()=>setOpen(undefined)}>{uiText("保留草稿")}</button>
    <button className="btn primary" disabled={disabled||task.revision!==open.review.taskRevision}
     onClick={()=>void show(open.report,open.draft,open.review)}>{uiText("确认新版本")}</button>
   </footer>
  </Dialog>)}
 </Panel>;
}
