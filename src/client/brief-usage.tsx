import {uiText} from './language.ts';
import {useEffect,useState} from 'react';
import type {BriefAgreementUsage} from '../shared/brief-contracts.ts';
import type {ProjectRecord} from '../shared/project-record-contracts.ts';
import {createBriefClient} from './brief-api.ts';
import {BriefVersionReader} from './brief.tsx';
const api=createBriefClient();
export function BriefAgreementUsageView({record}:{record:ProjectRecord}){
 const [value,setValue]=useState<BriefAgreementUsage|null>(null),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0),[read,setRead]=useState<{id:string;version:number}|null>(null);
 useEffect(()=>{const abort=new AbortController();setValue(null);setFailed(false);void api.agreementUsage(record.workspaceId,record.caseId,record.projectId,record.id,record.version,abort.signal).then(setValue).catch(e=>{if(e.code!=='ABORTED')setFailed(true);});return()=>abort.abort();},[record.workspaceId,record.projectId,record.id,record.version,retry]);
 return <section className="brief-agreement-uses"><h4>{uiText("此准确约定的说明书使用者")}</h4>{failed?<p className="small muted">{uiText("使用情况暂不可核，未当作无人引用。")}<button className="text-link" onClick={()=>setRetry(n=>n+1)}>{uiText("重试使用情况")}</button></p>:value?value.tasks.length?<ul>{value.tasks.map(row=><li key={row.task.id}><a className="text-link" href={`/tasks/${row.task.id}`}>{row.task.code} · {row.task.name}</a><p>{row.versions.map(n=><button className="text-link small" key={n} onClick={()=>setRead({id:row.task.id,version:n})}>{uiText("准确说明书 v")}{n}</button>)}</p></li>)}</ul>:<p className="small muted">{uiText("当前没有已保存说明书引用此准确版。")}</p>:<p className="small muted" role="status">{uiText("正在核对准确保存版使用情况…")}</p>}<p className="small muted">{uiText("只统计不可变保存版；未提交稿与外部交接采用分别管理。")}</p>{read&&<BriefVersionReader workspaceId={record.workspaceId} id={read.id} number={read.version} onClose={()=>setRead(null)}/>}</section>;
}
