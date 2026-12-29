import {useEffect,useState} from 'react';
import {createManagementClient,managementValidation as valid} from './management-api.ts';
import {uiText} from './language.ts';
import type {Entrusted} from '../shared/entrusted.ts';
import {Dialog} from './ui.tsx';

const api=createManagementClient();
export function ImportedAssignment({workspaceId,task,blocked}:{workspaceId:string;task:string;blocked:boolean}){
 const [row,set]=useState<Entrusted>(),[busy,wait]=useState(false),[error,fail]=useState(false);
 const [from,sender]=useState('');
 const [mode,open]=useState(''),[body,edit]=useState(''),[checked,check]=useState(false);
 function close(){sender('');open('');edit('');check(false);}
 async function run(step:string,signal?:AbortSignal){
  wait(true);fail(false);
  try{
   const data=await api.request('/api/tasks/'+task+'/collaboration/entrusted',(x):x is Entrusted=>
    valid.record(x)&&x.contract==='aurora.entrusted/1'&&x.task===task&&typeof x.body==='string'&&
    typeof x.revision==='number'&&typeof x.stage==='string'&&['draft','working','pending','recorded'].includes(x.stage),
    {workspaceId,step,...(step==='inspect'?{}:{revision:row?.revision,checked:true,operation:crypto.randomUUID(),
     ...(step==='feedback'?{from,body}:step==='supplement'?{gap:body}:step==='record'||step==='take'?{}:{body})})},signal);
   if(!signal?.aborted){set(data);close();}
  }catch{if(!signal?.aborted)fail(true);}
  finally{if(!signal?.aborted)wait(false);}
 }
 useEffect(()=>{
  const abort=new AbortController();
  void run('inspect',abort.signal);
  return ()=>abort.abort();
 },[task,workspaceId]);
 if(error)return <p role="alert">{uiText('请核对原件和办理记录，结果未明时请勿重发。')} <button className="text-link" onClick={()=>void run('inspect')}>{uiText('重新读取')}</button></p>;
 if(!row)return null;
 if(blocked)return <p>{row.body}</p>;
 const title=mode==='feedback'?'核对验收反馈':mode==='question'?'先澄清':mode==='decline'?'拒绝':mode==='supplement'?'核对补充要求':'准备原信回复';
 const action=(step:string,label:string)=><button type="button" className={step==='result'?'btn primary':'text-link'} disabled={busy} onClick={()=>open(step)}>{uiText(label)}</button>;
 const decision=row.stage==='draft'||row.stage==='recorded'&&row.kind==='question';
 return <div className="entrusted-reply">
  {decision?<><p>{row.revision?uiText('已登记澄清回信，尚未承接。'):uiText('仅创建了本地草稿。请核对原发件人、版本和材料。')}</p>
   <label><input type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/> {uiText('已核对原信和要求')}</label>
   <p><button className="btn primary" disabled={!checked||busy} onClick={()=>void run('take')}>{uiText('承接并自行办理')}</button>{' '}
   {checked&&<>{action('question','先澄清')} {action('decline','拒绝')}</>}</p></>:
  row.stage==='working'?<><p>{uiText('已承接 · 本地自行办理，原派发方验收。')} {row.gap}</p>{action('result','准备原信回复')}</>:
  row.stage==='pending'?<><p>{uiText('已保存，请在原邮箱回复。发送结果不明时请勿重发。')}</p>
   <textarea aria-label={uiText('回复内容')} rows={4} value={row.body} readOnly onFocus={e=>e.target.select()}/>
   <p><button className="btn primary" disabled={busy} onClick={()=>void run('record')}>{uiText('已在原邮箱回复并核实原件')}</button></p></>:
  <><p>{row.kind==='decline'?uiText('已登记拒绝回信，未承接。'):row.verdict?uiText('对方反馈')+' · '+uiText(row.verdict):uiText('已回复，尚未收到反馈。')}</p>
   {row.edition>0&&<><details><summary>{uiText('查看成果')} V{row.edition}</summary>{row.body}</details>{row.verdict?<p>{row.opinion}</p>:<>{row.sender&&action('feedback','核对验收反馈')} {action('supplement','办理补交')}</>}</>}</>}
  {mode&&<Dialog title={uiText(title)} onClose={close} busy={busy}><div className="dialog-body">
   <p>{row.code} · v{row.version} · {uiText('仅保存在本机，不会自动发信。')}</p>
   {mode==='feedback'&&<><p>{uiText('请核实原线程、收件人及版本，粘贴通知正文。')} V{row.edition}</p>
    <label className="field">{uiText('原发件邮箱')}<input type="email" value={from} onChange={e=>sender(e.target.value)}/></label></>}
   <label className="field">{uiText(mode==='supplement'?'补充要求':'回复内容')}<textarea rows={6} maxLength={mode==='feedback'?2200:mode==='result'?12000:2000} value={body} onChange={e=>edit(e.target.value)}/></label>
   <button className="btn primary" disabled={busy||!body.trim()||mode==='feedback'&&!from.trim()} onClick={()=>void run(mode)}>{uiText(mode==='feedback'?'核实并登记':mode==='supplement'?'确认并办理':'确认保存')}</button>
  </div></Dialog>}
 </div>;
}
