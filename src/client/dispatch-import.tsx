import {uiText,uiLabel} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import {packetLimits,type ImportPacket,type ImportPreview} from '../shared/dispatch.ts';
import {createManagementClient,managementValidation as v,ManagementClientError} from './management-api.ts';
import {announceLocalChange} from './local-change.ts';
import {Dialog} from './ui.tsx';
import './dispatch-dialog.css';

const api=createManagementClient();
function previewResult(x:unknown):x is ImportPreview{
 return v.record(x)&&v.str(x.name)&&v.str(x.text)&&v.str(x.source)&&typeof x.code==='string'&&(x.version===null||v.integer(x.version))&&
  v.str(x.digest)&&/^[a-f0-9]{64}$/.test(x.digest)&&(x.taskId===null||v.id(x.taskId))&&typeof x.conflict==='boolean'&&
  Array.isArray(x.files)&&x.files.every(f=>v.record(f)&&v.str(f.name)&&v.integer(f.size)&&v.str(f.sha256));
}
function encode(bytes:Uint8Array){
 const chunks:string[]=[];
 for(let n=0;n<bytes.length;n+=16384)chunks.push(String.fromCharCode(...bytes.subarray(n,n+16384)));
 return btoa(chunks.join(''));
}
type Props={workspace:string|undefined;navigate(path:string):void};
export function DispatchImport({workspace,navigate}:Props){
 const [open,show]=useState(false);
 return <><button className="text-link" disabled={!workspace} onClick={()=>show(true)}>{uiText("导入说明书")}</button>
  {open&&workspace&&<ImportDialog key={workspace} workspace={workspace} navigate={navigate} close={()=>show(false)}/>}</>;
}
export function ImportDialog({workspace,navigate,close,initial}:{initial?:File;workspace:string;navigate(path:string):void;close():void}){
 const [file,select]=useState<File|undefined>(initial),[text,edit]=useState(''),[source,label]=useState(''),[code,identify]=useState(''),[version,number]=useState('');
 const [review,show]=useState<{input:ImportPacket;preview:ImportPreview}>();
 const [busy,working]=useState(false),[error,fail]=useState('');
 const action=useRef<AbortController|null>(null),picker=useRef<HTMLInputElement>(null);
 useEffect(()=>()=>action.current?.abort(),[]);
 function done(id:string){announceLocalChange(workspace);close();navigate('/tasks/'+id);}
 async function submit(){
  if(action.current)return;
  if(review?.preview.taskId){done(review.preview.taskId);return;}
  const active=new AbortController();action.current=active;working(true);fail('');
  try{
   if(!file&&text.length>200000){fail('文字超过本地说明书的 20 万字符上限，请核对内容。');return;}
   const zip=!!file&&/\.zip$/i.test(file.name);
   if(file&&(!/\.(?:zip|md|markdown)$/i.test(file.name)||file.size>(zip?packetLimits.bytes+2*packetLimits.manifest:packetLimits.document))){
    fail('请选择不超过 1 MiB 的 Markdown，或由 Aurora 导出的交接包。');return;
   }
   const input:ImportPacket=review?{...review.input,confirm:review.preview.digest}:{
    workspaceId:workspace,kind:zip?'zip':'markdown',source,code,version,
    data:encode(file?new Uint8Array(await file.arrayBuffer()):new TextEncoder().encode(text)),
   };
   if(active.signal.aborted)return;
   const preview=await api.request('/api/dispatch/import',previewResult,input,active.signal);
   if(active.signal.aborted)return;
   if(!review)show({input,preview});
   else if(preview.taskId&&preview.digest===review.preview.digest)done(preview.taskId);
   else fail('未能确认结果。请重新预览，核对原草稿。');
  }catch(e){
   if(!active.signal.aborted)fail(e instanceof ManagementClientError&&e.code==='MATERIAL_UNAVAILABLE'
    ?'无法导入。请检查文件格式、大小和完整性，使用未改动的原交接包，或粘贴说明书文字。'
    :'未能核对导入结果。请重新预览相同材料，已建草稿可直接打开。');
  }finally{action.current=null;if(!active.signal.aborted)working(false);}
 }
 const p=review?.preview;
 return <Dialog className="dispatch-sheet packet-import" title={uiText("导入说明书")} isolateCancel busy={busy&&!!p} onClose={close}>
  <div className="dialog-body packet-body" onDragOver={e=>e.preventDefault()} onDrop={e=>{
   e.preventDefault();if(p||busy)return;
   if(e.dataTransfer.files.length!==1){select(undefined);fail('请一次拖入一份说明书或交接包。');return}
   select(e.dataTransfer.files[0]);fail('')
  }}>
   {!p?<><div className="packet-row"><span>{uiText("粘贴内容，或拖入一个文件")}</span>
    <input hidden ref={picker} type="file" accept=".md,.markdown,.zip" onChange={e=>{select(e.target.files?.[0]);e.target.value='';fail('');}}/>
    <button className="text-link" disabled={busy} onClick={()=>picker.current?.click()}>{uiText("选择 Markdown 或交接包")}</button></div>
    {file?<div className="packet-row"><span>{file.name}</span><button className="text-link" disabled={busy} onClick={()=>select(undefined)}>{uiText("移除")}</button></div>
    :<label className="field">{uiText("任务说明书")}<textarea rows={4} disabled={busy} placeholder={uiText("粘贴对方发来的任务说明书")} value={text} onChange={e=>edit(e.target.value)}/></label>}
    <details className="packet-message"><summary>{uiText("补录来源、编号和版本（选填）")}</summary>
     <label className="field">{uiText("来源")}<input value={source} maxLength={100} disabled={busy} placeholder={uiText("人工交接")} onChange={e=>label(e.target.value)}/></label>
     <label className="field">{uiText("协作编号")}<input value={code} maxLength={64} disabled={busy} onChange={e=>identify(e.target.value)}/></label>
     <label className="field">{uiText("版本")}<input inputMode="numeric" maxLength={9} value={version} disabled={busy} onChange={e=>number(e.target.value)}/></label>
    </details></>:<>
    <strong>{p.name}</strong><div>{p.source} · {p.code||uiText('未注明编号')} · {p.version?'v'+p.version:uiText('未注明版本')}</div>
    {p.taskId?<p className="packet-note">{uiText("相同来源和内容已导入，可直接打开。")}</p>:p.conflict&&<p className="callout warning">{uiText("相同编号已有不同内容。继续将另建草稿，保留原记录。")}</p>}
    <pre className="packet-text">{p.text}</pre>
    {p.files.map(f=><div className="packet-file" key={f.name}><span>{f.name}</span><small>{f.size}{uiText(" 字节")}</small></div>)}
    {!p.files.length&&<small>{uiText("未附带原件")}</small>}</>}
   <div className="packet-note">{uiText("仅在本地创建草稿，不自动承接、执行或回复。")}</div>
   {error&&<p role="alert" className="callout warning">{uiLabel(error)}</p>}
  </div>
  <footer className="dialog-footer"><button className="text-link" disabled={busy} onClick={()=>{if(!p)close();else{show(undefined);fail('');}}}>{p?uiText('返回'):uiText('取消')}</button>
   <button className="btn primary" disabled={busy||(!file&&!text.trim())} onClick={()=>void submit()}>{p?p.taskId?uiText('打开原草稿'):uiText('创建本地草稿'):uiText('预览导入')}</button>
  </footer>
 </Dialog>;
}
