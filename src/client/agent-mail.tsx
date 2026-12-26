import {uiText} from './language.ts';
import {useDispatchReceipt} from './dispatch-receipt.ts';
import {useEffect,useRef,useState} from 'react';
import type {MailContact,MailEntry,MailFile,MailView} from '../shared/agent-mail.ts';
import type {CollaborationController} from './collaboration-state.ts';
import './agent-mail.css';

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

// Historical records expose no transport commands. A refresh only reads this task.
export function useAgentMail(workspaceId:string|undefined,c:CollaborationController){
 const id=c.view?.item.id;
 const [view,set]=useState<MailView>(),[error,setError]=useState(''),[busy,wait]=useState(false);
 const receipt=useDispatchReceipt(workspaceId,id,'mail');
 const epoch=useRef(0);
 async function run(){
  if(!workspaceId||!id)return;
  const n=++epoch.current;
  wait(true);setError('');
  try{
   const response=await fetch('/api/tasks/'+id+'/agent-mail',{signal:AbortSignal.timeout(15000)});
   const local=await response.json() as MailView;
   if(!response.ok||!validView(local)||local.from!==null||
    local.threads.some(t=>t.sync||t.entries.some(e=>e.actions.length)))throw Error();
   if(n!==epoch.current)return;
   set(local);return local;
  }catch{
   if(n===epoch.current)setError('历史邮件记录暂不可读，请重新核对。');
  }finally{if(n===epoch.current)wait(false);}
 }
 useEffect(()=>{
  set(undefined);setError('');wait(false);
  void run();
  return ()=>{epoch.current++;};
 },[workspaceId,id]);
 return {view,error,busy,receipt,clearError:()=>setError(''),run};
}
export type AgentMail=ReturnType<typeof useAgentMail>;
export function MailFiles({files}:{files:MailFile[]}){
 return <div className="am-files">
  <h3>{uiText("附件 · ")}{files.length}{uiText(" 件 · 合计 ")}{files.reduce((sum,x)=>sum+x.size,0)} B</h3>
  {files.map((f,i)=><details key={i}><summary>{f.name}　·　{f.size}{uiText(" B　·　查看内容")}</summary>
   {f.text!==null&&<div className="am-raw">{f.text}</div>}
   {f.contentId&&<a className="text-link" href={'/api/contents/'+encodeURIComponent(f.contentId)+'/bytes'} download>{uiText("下载准确原件")}</a>}
   {f.text===null&&!f.contentId&&<p>{uiText("原件暂不可读，请先核对收取记录。")}</p>}
   <small>SHA-256 {f.sha256}</small></details>)}
 </div>;
}
export function MailEnvelope({message,to}:{message:MailEntry;to?:string}){
 return <><div className="am-envelope"><header><h3>{message.subject}</h3><div>{uiText("发件人　")}{message.from}</div>{to&&<div>{uiText("收件人　")}{to}</div>}</header>
  <div className="am-raw">{message.body}</div></div>
  {!!message.files.length&&<MailFiles files={message.files}/>}</>;
}
