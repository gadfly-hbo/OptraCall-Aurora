import {uiText} from './language.ts';
import {useEffect,useState} from 'react';
import {managementValidation as v} from './management-api.ts';
export function BriefPendingRecovery({workspaceId:w,actorId,onRecover}:{workspaceId:string;actorId:string;onRecover(taskId:string,operationId:string):void}){
 const [,setTick]=useState(0);useEffect(()=>{const refresh=()=>setTick(x=>x+1);window.addEventListener('storage',refresh);window.addEventListener('aurora-brief-pending',refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('aurora-brief-pending',refresh);};},[]);
 const pending:{id:string;operationId:string;name:string}[]=[],seen=new Set<string>();let invalid=false;
 try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(`aurora.brief.${w}.`)||!key.endsWith('.pending'))continue;const id=key.slice(`aurora.brief.${w}.`.length,`aurora.brief.${w}.`.length+36);if(!v.id(id)||!key.startsWith(`aurora.brief.${w}.${id}.${actorId}.`))continue;
  try{const p:unknown=JSON.parse(localStorage.getItem(key)??'null');if(p===null)continue;if(!v.record(p)||!v.record(p.input)||p.input.workspaceId!==w||p.input.id!==id||!v.id(p.input.operationId))throw Error();if(!seen.has(p.input.operationId)){seen.add(p.input.operationId);pending.push({id,operationId:p.input.operationId,name:v.str(p.taskName)?p.taskName:p.input.id.slice(0,8)});}}catch{invalid=true;}
 }}catch{invalid=true;}
 return <>{invalid&&<p className="callout warning" role="alert">{uiText("当前设备的说明书原请求暂不可读，原数据保留，未自动重放。")}</p>}{pending.length>0&&<section className="callout warning" aria-label={uiText("说明书待核保存结果")}><p>{uiText("有 ")}{pending.length}{uiText(" 项说明书保存结果待核对，导航或重开后原请求继续保留。")}</p>{pending.map(p=><p key={p.operationId}><button className="text-link" onClick={()=>onRecover(p.id,p.operationId)}>{uiText("核对说明书原请求 · ")}{p.name}</button></p>)}</section>}</>;
}
