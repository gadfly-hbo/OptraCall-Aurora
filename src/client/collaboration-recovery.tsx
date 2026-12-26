import {uiText} from './language.ts';
import {useEffect,useState} from 'react';
import {readPending} from './collaboration-state.ts';
import {managementValidation as v} from './management-api.ts';
export function CollaborationPendingRecovery({workspaceId:w,actorId:a,onRecover}:{workspaceId:string;actorId:string;onRecover(t:string,op:string):void}){
 const [,tick]=useState(0);useEffect(()=>{const f=()=>tick(x=>x+1);window.addEventListener('storage',f);window.addEventListener('aurora-collaboration-pending',f);return()=>{window.removeEventListener('storage',f);window.removeEventListener('aurora-collaboration-pending',f);};},[]);
 const tasks=new Set<string>();let invalid=false;try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key?.startsWith(`aurora.collaboration.${w}.`)||!key.endsWith('.pending'))continue;const t=key.slice(`aurora.collaboration.${w}.`.length,`aurora.collaboration.${w}.`.length+36);if(v.id(t)&&key.startsWith(`aurora.collaboration.${w}.${t}.${a}.`))tasks.add(t);}}catch{invalid=true;}
 const rows=[...tasks].flatMap(t=>{const result=readPending(w,t,a);invalid||=result.invalid;return result.items.map(p=>({t,p}));});
 return <>{invalid&&<p className="callout warning">{uiText("交接原请求暂不可读，原数据保留，未自动重放。")}</p>}{rows.length>0&&<section className="callout warning" aria-label={uiText("交接待核结果")}><p>{uiText("有 ")}{rows.length}{uiText(" 项交接或文件保全结果待核对，原请求持续保留。")}</p>{rows.map(({t,p})=><p key={p.input.operationId}><button className="text-link" onClick={()=>onRecover(t,p.input.operationId)}>{uiText("核对")}{p.kind==='file'?uiText('文件保全'):uiText('交接')}{uiText("原请求 · ")}{p.taskName}</button></p>)}</section>}</>;
}
