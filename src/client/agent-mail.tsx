import {useDispatchReceipt} from './dispatch-receipt.ts';
import {NativeSettings} from './mail-native.tsx';
import {useEffect,useRef,useState} from 'react';
import type {MailCommand,MailContact,MailDraft,MailEntry,MailFile,MailPreview,MailView} from '../shared/agent-mail.ts';
import {createCollaborationClient} from './collaboration-api.ts';
import type {CollaborationController} from './collaboration-state.ts';
import {announceLocalChange} from './local-change.ts';
import {Dialog,Icon} from './ui.tsx';
import './agent-mail.css';

export const gapIntro='请直接回复原邮件并附上补充成果。';
const collaboration=createCollaborationClient();
const uncertain='提交结果待核。请先刷新本单往来核对原记录，不要重复发送。';
function validFiles(files:MailFile[]){
 return Array.isArray(files)&&files.every(f=>f&&typeof f.name==='string'&&Number.isSafeInteger(f.size)&&f.size>=0&&typeof f.sha256==='string'&&(f.text===null||typeof f.text==='string')&&(f.contentId===null||typeof f.contentId==='string'));
}
function validContact(c:MailContact){
 return c&&[c.key,c.name,c.email,c.github].every(x=>typeof x==='string')&&Number.isInteger(c.rev)&&typeof c.enabled==='boolean'&&typeof c.preferred==='boolean';
}
function validEntry(e:MailEntry){
 return e&&[e.key,e.subject,e.body,e.kind,e.at,e.from,e.status,e.reason].every(x=>typeof x==='string')&&validFiles(e.files)&&Array.isArray(e.actions);
}
function validView(v:MailView){
 return v&&(v.from===null||typeof v.from==='string')&&typeof v.notice==='string'&&Array.isArray(v.contacts)&&v.contacts.every(validContact)
  &&Array.isArray(v.threads)&&v.threads.every(t=>t&&typeof t.status==='string'&&typeof t.code==='string'&&typeof t.key==='string'&&validContact(t.contact)&&Array.isArray(t.entries)&&t.entries.every(validEntry));
}

// Only the local snapshot is fetched when a task opens. Inbox access requires a separate command.
export function useAgentMail(workspaceId:string|undefined,c?:CollaborationController,taskId?:string){
 const id=taskId??c?.view?.item.id,path=id?'/api/tasks/'+id+'/agent-mail':'/api/agent-mail';
 const [view,set]=useState<MailView>(),[error,setError]=useState(''),[busy,wait]=useState(false);
 const receipt=useDispatchReceipt(workspaceId,id,'mail');
 const epoch=useRef(0),locked=useRef(false),previewError=useRef(false);
 async function run(command?:MailCommand,onError?:(message:string)=>void){
  function fail(message:string){if(command?.action==='send'&&message===uncertain)receipt.hold();previewError.current=preview&&!!message;setError(message);if(message)onError?.(message);}
  if(!workspaceId||locked.current)return;
  const n=++epoch.current;
  const preview=command?.action==='preview';
  const affectsTask=!!id&&!!command&&!preview&&command?.action!=='save'&&command?.action!=='check'&&command?.action!=='disconnect';
  const mutating=command&&!preview;
  const failureHint=command?.action==='check'||command?.action==='disconnect'?'邮箱操作结果待核，请重新读取本机绑定后检查连接。':uncertain;
  if(mutating||preview){locked.current=true;wait(true);}
  fail('');
  try{
   const response=await fetch(path,{signal:AbortSignal.timeout(60000),...(command?{
    method:'POST',headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({...command,workspaceId,operationId:crypto.randomUUID()})
   }:{})});
   const value=await response.json();
   if(n!==epoch.current)return;
   if(!response.ok){
    fail(mutating&&response.status>=500?failureHint:typeof value?.error?.message==='string'?value.error.message:'本次操作未完成，请核对邮箱和交接记录。');
    return;
   }
   if(preview){
    const p:MailPreview=value;
    if(!p||![p.token,p.to,p.from,p.subject,p.body].every(x=>typeof x==='string'&&!!x)||!Array.isArray(p.warnings)||!p.warnings.every(x=>typeof x==='string')||!validFiles(p.files))throw Error();
    return p;
   }
   const v:MailView=value;
   if(!validView(v))throw Error();
   set(v);
   return v;
  }catch{
   if(n===epoch.current)fail(mutating?failureHint:preview?'无法取得准确预览，未发送。请核对邮箱后重试。':'邮件记录暂不可读，请重新核对。');
  }finally{
   if(n===epoch.current){
    locked.current=false;wait(false);
    if(affectsTask&&c&&id){
     void collaboration.view(workspaceId,id,new AbortController().signal).then(latest=>{
      if(epoch.current===n){c.acceptMarket(latest);announceLocalChange(workspaceId);}
     }).catch(()=>{if(epoch.current===n)c.refresh();});
    }
   }
  }
 }
 useEffect(()=>{
  set(undefined);setError('');wait(false);locked.current=false;
  if(workspaceId&&(!c||id))void run();
  return ()=>{epoch.current++;};
 },[workspaceId,id]);
 return {view,error,busy,receipt,clearError:()=>setError(''),clearPreviewError:()=>{if(previewError.current)setError('');},run};
}
export type AgentMail=ReturnType<typeof useAgentMail>;
const emptyContact:MailContact={key:'',rev:0,name:'',email:'',type:'person',github:'',enabled:true,preferred:false};
const kind=(c:MailContact)=>c.type==='agent'?'外部 Agent':'人员';
export function ContactDialog({mail,initial=emptyContact,select,onClose}:{mail:AgentMail;initial?:MailContact;select?:(c:MailContact)=>void;onClose():void}){
 const [value,change]=useState(initial),[invalidPaste,pasteError]=useState(false);
 function guardPaste(e:React.ClipboardEvent<HTMLInputElement>){
  if(/[\r\n]/u.test(e.clipboardData.getData('text'))){e.preventDefault();pasteError(true);}
 }
 async function save(){
  if(invalidPaste)return;
  const next=await mail.run({action:'save',value});
  if(!next||!('contacts' in next))return;
  if(select){
   const email=value.email.trim().replace(/@.*$/u,x=>x.toLowerCase());
   const created=next.contacts.find(x=>x.enabled&&x.email===email);
   if(created)select(created);
  }
  onClose();
 }
 return <Dialog title={initial.key?'编辑协作对象':'添加协作对象'} description="只保存到本机，不会发送邮件或开通市场访问。" className="agent-mail-dialog" onClose={onClose} busy={mail.busy} isolateCancel>
  <form onSubmit={e=>{e.preventDefault();void save();}}><div className="dialog-body">
   <fieldset disabled={mail.busy}>
    <label className="field"><span>名称</span><input required value={value.name} onChange={e=>change({...value,name:e.target.value})}/></label>
    <label className="field"><span>邮箱</span><input required onPaste={guardPaste} inputMode="email" autoCapitalize="none" autoComplete="off" placeholder="一个完整邮箱地址" value={value.email} onChange={e=>{pasteError(false);change({...value,email:e.target.value});}}/></label>
    <div className="form-grid">
     <label className="field"><span>对象类型</span><select value={value.type} onChange={e=>change({...value,type:e.target.value==='agent'?'agent':'person'})}><option value="person">人员</option><option value="agent">外部 Agent</option></select></label>
     <label className="field"><span>GitHub 登录名 · 可选</span><input value={value.github} onChange={e=>change({...value,github:e.target.value})}/></label>
    </div>
   </fieldset>
   {invalidPaste&&<p className="callout warning" role="alert">邮箱不能包含换行，请重新输入。</p>}
   {mail.error&&<p className="callout warning" role="alert">{mail.error}</p>}
  </div><footer className="dialog-footer"><button className="btn secondary" type="button" disabled={mail.busy} onClick={onClose}>取消</button><button className="btn primary" disabled={mail.busy||invalidPaste||!value.name.trim()||!value.email.trim()}>{select?'保存并选用':'保存对象'}</button></footer></form>
 </Dialog>;
}
export function MailSettings({mail,w}:{mail:AgentMail;w:string}){
 const {view,busy,run}=mail,[edit,setEdit]=useState<MailContact>(),[checked,mark]=useState<string|null>();
 const failed=checked===null;
 const state=failed?'检查失败 · 待恢复':!view?'待核对':!view.from?'未连接':checked===view.from?'本机身份已核对':'已绑定 · 待检查';
 async function connection(action:'check'|'disconnect'){
  if(action==='disconnect'&&view?.from&&!confirm('断开本机邮箱并解除全部自主接单关系和设备配对？历史记录保留。'))return;
  mark(undefined);
  const result=await run({action});
  if(action==='check')mark(result&&'threads' in result?result.from:null);
 }
 const save=(value:MailContact)=>void run({action:'save',value});
 function open(c:MailContact){mail.clearError();setEdit(c);}
 return <div className="agent-mail-settings">
  <div className="am-row"><h3>腾讯 Agent Mail</h3><span className="badge subtle" role="status">{state}</span></div>
  <div className="am-row">
   <div><strong>{view?.from??(view?'尚未绑定专用发件地址':'本机发件身份待核对')}</strong>
    {!failed&&view?.notice&&!mail.error&&<p>{view.notice}</p>}
   </div>
   <div className="collaboration-actions">
    <button className="btn secondary small" disabled={busy} onClick={()=>void connection('check')}>{failed?'重新检查连接':'检查连接'}</button>
    {view?.from&&<button className="text-link small" disabled={busy} onClick={()=>void connection('disconnect')}>解除绑定</button>}
   </div>
  </div>
  {!edit&&mail.error&&<p role="alert" className="callout warning">{mail.error} <button className="text-link" onClick={()=>void run()}>重新读取</button></p>}
  <p>检查本机身份和收发授权，不发信或开启同步。回信收取请在原任务核对最近成功同步时间。{view?.from&&'解除绑定会停止同步、解除全部自主接单关系与设备配对，历史记录保留。'}</p>
  {!view&&<div className="am-row"><h3>邮箱协作对象</h3><span role="status">{mail.error?'通讯录暂不可读':'正在读取本机联系人…'}</span></div>}
  {view&&<NativeSettings key={view?.from??''} w={w} contacts={view?.contacts??[]}
   add={<button className="btn primary small" disabled={busy||!view} onClick={()=>open(emptyContact)}>添加协作对象</button>}
   ordinary={c=><div key={c.key} className="am-row">
   <span className="am-avatar" aria-hidden="true">{c.type==='person'?Array.from(c.name)[0]:<Icon name="sparkle"/>}</span>
   <div className="am-name"><strong>{c.name}</strong>{!c.enabled?<span className="badge subtle">已停用</span>:c.preferred?<span className="badge subtle">默认对象</span>:null}<p>{c.email}</p><small>{kind(c)} · 邮件直发{c.github&&' / GitHub @'+c.github}</small></div>
   <div className="collaboration-actions">
    {c.enabled&&!c.preferred&&<button className="text-link small" disabled={busy} onClick={()=>save({...c,preferred:true})}>设为默认</button>}
    <button className="btn secondary small" disabled={busy} onClick={()=>open(c)}>编辑</button>
    <button className="text-link small" disabled={busy} onClick={()=>save({...c,enabled:!c.enabled,preferred:false})}>{c.enabled?'停用':'恢复'}</button>
   </div>
  </div>}/>}
  {edit&&<ContactDialog mail={mail} initial={edit} onClose={()=>{mail.clearError();setEdit(undefined);}}/>}
 </div>;
}
export function MailFiles({files}:{files:MailFile[]}){
 return <div className="am-files">
  <h3>附件 · {files.length} 件 · 合计 {files.reduce((sum,x)=>sum+x.size,0)} B</h3>
  {files.map((f,i)=><details key={i}><summary>{f.name}　·　{f.size} B　·　查看内容</summary>
   {f.text!==null&&<div className="am-raw">{f.text}</div>}
   {f.contentId&&<a className="text-link" href={'/api/contents/'+encodeURIComponent(f.contentId)+'/bytes'} download>下载准确原件</a>}
   {f.text===null&&!f.contentId&&<p>原件暂不可读，请先核对收取记录。</p>}
   <small>SHA-256 {f.sha256}</small></details>)}
 </div>;
}
export function MailEnvelope({message,to}:{message:MailPreview|MailEntry;to?:string}){
 return <><div className="am-envelope"><header><h3>{message.subject}</h3><div>发件人　{message.from}</div>{to&&<div>收件人　{to}</div>}</header>
  <div className="am-raw">{message.body}</div></div>
  {!!message.files.length&&<MailFiles files={message.files}/>}</>;
}
export function MailReview({mail,review,onBack,onSent,blocked}:{mail:AgentMail;review:{draft:MailDraft;preview:MailPreview};onBack():void;onSent():void;blocked:boolean}){
 const {draft,preview}=review,[submitted,setSubmitted]=useState(false);
 async function submit(){
  if(submitted||mail.busy||blocked)return;
  setSubmitted(true);
  const result=await mail.run({action:'send',draft,token:preview.token});
  if(result&&'threads'in result)onSent();
 }
 return <Dialog wide className="agent-mail-dialog" title="发送前核对" description="以下是收件人看到的正文与附件。请核对完整地址与内容。" busy={mail.busy} onClose={onBack} isolateCancel>
  <div className="dialog-body">
   <MailEnvelope message={preview} to={preview.to}/>
   {preview.warnings.map((x,i)=><p className="callout warning" key={i}>{x}</p>)}
   <p className="muted small">{draft.mode==='invite'?'仅发送邀请，不含说明书或附件。回信请在邮箱查看。':(draft.sync?'已选本单回信同步':'仅主动收取回信')+' · 只发给上方一个地址，提交后无法保证撤回。'}</p>
   {blocked&&<p role="alert" className="callout warning">当前记录已变化，请返回重新核对。</p>}
   {mail.error&&<p role="alert" className="callout warning">{mail.error}</p>}
  </div>
  <footer className="dialog-footer"><button type="button" className="btn secondary" disabled={mail.busy} onClick={onBack}>返回修改</button>
   <button type="button" disabled={submitted||mail.busy||blocked} className="btn primary" onClick={()=>void submit()}><Icon name="send" size={14}/>{draft.mode==='invite'?'发送邀请':'发送任务邮件'}</button></footer>
 </Dialog>;
}
