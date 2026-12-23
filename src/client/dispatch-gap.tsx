import {useEffect,useState} from 'react';
import type {GapRecord} from '../shared/acceptance-contracts.ts';
import type {GapStatus,GapTarget} from '../shared/dispatch.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import {formatWorkspaceTime as time} from './workspace-time.ts';

const api=createManagementClient();
const path=(id:string)=>'/api/dispatch/mail/'+id;
function targetValid(x:unknown,round:string):x is GapTarget{
 return v.record(x)&&x.round===round&&v.str(x.to)&&v.str(x.from)&&v.str(x.subject)&&
  (x.reply===undefined||v.record(x.reply)&&v.str(x.reply.key)&&v.str(x.reply.digest)&&v.instant(x.reply.at)&&v.integer(x.reply.revision));
}
function valid(x:unknown):x is GapStatus{
 return v.record(x)&&v.id(x.operationId)&&v.str(x.to)&&v.instant(x.at)&&['accepted','rejected','unknown'].includes(String(x.state));
}
export function useGapTarget(id:string,round?:string|null){
 const [value,set]=useState<GapTarget|null>();
 useEffect(()=>{
  set(undefined);if(!round)return;
  const c=new AbortController();
  void api.request(path(id)+'/target/'+round,(x):x is {value:GapTarget|null}=>v.record(x)&&(x.value===null||
   targetValid(x.value,round)),undefined,c.signal)
   .then(x=>{if(!c.signal.aborted)set(x.value);}).catch(()=>{if(!c.signal.aborted)set(null);});
  return ()=>c.abort();
 },[id,round]);
 return value?.round===round?value:null;
}
export async function communicate(g:GapRecord,target:GapTarget,previous:string|null){
 const operationId=crypto.randomUUID();
 return api.request(path(g.taskId)+'/gap/'+g.id,(x):x is GapStatus=>valid(x)&&x.operationId===operationId&&x.to===target.to,{
  workspaceId:g.workspaceId,operationId,deliveryId:g.deliveryId,version:g.version,note:g.note,target,previous,
 });
}
const labels={accepted:'补充邮件已提交 · 待补交',unknown:'提交结果待核，请先核对原邮箱，勿重发',rejected:'补充邮件未提交，可人工转达'};
export function GapMail({gap,active,disabled,onResult}:{gap:GapRecord;active:boolean;disabled:boolean;onResult():void}){
 const [state,set]=useState<GapStatus|null>(),[busy,wait]=useState(false),[failed,warn]=useState(false),[tick,refresh]=useState(0);
 const target=useGapTarget(gap.taskId,active&&state?.state!=='accepted'&&state?.state!=='unknown'?gap.basis.handoffId:null);
 useEffect(()=>{
  const c=new AbortController();
  void api.request(path(gap.taskId)+'/gap/'+gap.id,(x):x is {value:GapStatus|null}=>v.record(x)&&(x.value===null||valid(x.value)),undefined,c.signal)
   .then(x=>{if(!c.signal.aborted){set(x.value);warn(false);}}).catch(()=>{if(!c.signal.aborted)warn(true);});
  return ()=>c.abort();
 },[gap.taskId,gap.id,tick]);
 async function send(){
  if(!target||busy||disabled||!active||state===undefined||state&&state.state!=='rejected')return;
  wait(true);
  try{set(await communicate(gap,target,state?.operationId??null));onResult();}
  catch{warn(true);}finally{wait(false);}
 }
 if(failed)return <p role="alert">请先核对原结果，勿重复传达。<button className="text-link" onClick={()=>refresh(n=>n+1)}>核对传达结果</button></p>;
 if(state===undefined)return null;
 return <>
  {state?<p role="status">{active?labels[state.state]:state.state==='accepted'?'补充邮件已提交':labels[state.state]} · {time(state.at)} · {state.to}</p>:
   active&&<strong>待传达 · 复制不会发送</strong>}
  {active&&target&&(!state||state.state==='rejected')&&gap.note.length<=4000&&
   <details><summary>邮件传达</summary>
    <p>{target.from} → {target.to}<br/>{target.subject}</p>{target.reply&&<small>回复 {time(target.reply.at)} 的来信</small>}<p className="body-copy">{gap.note}</p>
    <button className="btn primary small" disabled={busy||disabled} onClick={()=>void send()}>确认并回复</button>
   </details>}
 </>;
}

export function RequestMail({request:r,disabled,refresh}:{
 request:import('../shared/collaboration-contracts.ts').CollaborationRequest;disabled:boolean;refresh():void;
}){
 const [target,set]=useState<GapTarget|null>(null),[busy,wait]=useState(false),[failed,warn]=useState(false);
 const url=path(r.taskId)+'/request/'+r.id,receipt=r.email;
 useEffect(()=>{
  set(null);warn(false);
  if(r.state!=='prepared'||receipt&&receipt.state!=='rejected')return;
  const c=new AbortController();
  void api.request(url,(x):x is {value:GapTarget|null}=>v.record(x)&&(x.value===null||
   targetValid(x.value,r.handoffId)),undefined,c.signal)
   .then(x=>{if(!c.signal.aborted)set(x.value);}).catch(()=>{if(!c.signal.aborted)set(null);});
  return ()=>c.abort();
 },[r,url,receipt]);
 async function send(){
  if(!target||busy||disabled||failed)return;
  const operationId=crypto.randomUUID();
  wait(true);
  try{
   await api.request(url,(x):x is GapStatus=>valid(x)&&x.operationId===operationId&&x.to===target.to,{
    workspaceId:r.workspaceId,operationId,note:r.message,target,previous:receipt?.operationId??null,
   });
   set(null);
  }catch{warn(true);}finally{wait(false);refresh();}
 }
 if(failed&&(!receipt||receipt.state==='rejected'))return <p role="alert">结果待核，请先核对原邮箱，勿重发。<button className="text-link" onClick={refresh}>核对传达结果</button></p>;
 return <>
  {receipt&&<p role="status">{receipt.state==='accepted'?'邮件已提交':receipt.state==='unknown'?'提交结果待核，请核对原邮箱，勿重发':'邮件未提交'} · {time(receipt.at)} · {receipt.to}</p>}
  {target&&r.state==='prepared'&&(!receipt||receipt.state==='rejected')&&<details><summary>回复原邮件</summary>
   <p>{target.from} → {target.to}<br/>{target.subject}</p>{target.reply&&<small>回复 {time(target.reply.at)} 的来信</small>}
   <p className="body-copy">{r.message}</p>
   <button className="btn primary small" disabled={busy||disabled||failed} onClick={()=>void send()}>确认并回复</button>
  </details>}
 </>;
}
