import {useLinkChanges} from './link-changes.ts';
import {uiText} from './language.ts';
import {Sheet} from './six-layer.tsx';
import {MailAccounts} from './dispatch-accounts.tsx';
import {Contacts} from './dispatch-contacts.tsx';
import './six-mail.css';

export function MailBook({w,close,back}:{w:string;close():void;back?:()=>void}){
 return <Sheet title={uiText("邮箱与联系人")} style="panel" back={back} close={close}>
  <div className="sx-mailbook"><MailAccounts workspace={w}/>
  <details><summary>{uiText("联系人")}</summary><Contacts workspace={w}/></details></div>
 </Sheet>
}

import {useEffect,useState} from 'react';
import type {TaskRoot} from '../shared/root-contracts.ts';
import type {CollaborationView} from '../shared/collaboration-contracts.ts';
import type {DeliveryDetail} from '../shared/delivery-contracts.ts';
import {createDeliveryClient} from './delivery-api.ts';
import {DeliveryReader} from './deliveries.tsx';
import {AcceptanceFacts} from './acceptance.tsx';
const api=createDeliveryClient();

export function LatestDelivery({slot,task,collaboration,blocked,saved,refresh,history}:{
 slot:HTMLElement|null;task:TaskRoot;collaboration:CollaborationView|null;blocked:boolean;saved(t:TaskRoot):void;refresh():void;history():void
}){
 const [successor,setSuccessor]=useState<string>();
 const [missing,setMissing]=useState(false);
 const [evidence,refreshEvidence]=useState(0);
 useLinkChanges(true,k=>{if(k==='work'||k==='ready')refreshEvidence(n=>n+1)});
 const [item,show]=useState<DeliveryDetail|null>(),[failed,fail]=useState(false),[reading,read]=useState(false);
 const w=task.workspaceId,id=task.id,revision=task.revision,adopted=collaboration?.adoptedHandoffId;
 useEffect(()=>{
  const a=new AbortController();fail(false);setMissing(false);setSuccessor(undefined);
   const changed=()=>{show(undefined);read(false);refreshEvidence(n=>n+1)};
   window.addEventListener('hashchange',changed);
  void api.list(w,id,a.signal).then(async list=>{
   if(list.item.revision!==revision)throw Error();
   const [,record,version]=location.hash.split('/');
   const pinned=location.hash.startsWith('#linked-task/');
   const rows=list.deliveries.filter(d=>d.handoffId===adopted);
   const latest=pinned?rows.find(d=>d.id===record&&String(d.version)===version):
    rows.filter(d=>!d.supersededBy).sort((x,y)=>y.recordedAt.localeCompare(x.recordedAt))[0];
   if(pinned&&!latest){if(!a.signal.aborted){show(null);setMissing(true)}return}
   const detail=latest?await api.detail(w,id,latest.id,latest.version,a.signal):null;
   if(a.signal.aborted)return;
   show(detail);
   let next=latest;
   for(let n=0;next?.supersededBy&&n<rows.length;n++){
    const ref=next.supersededBy;
    next=rows.find(x=>x.id===ref.deliveryId&&x.version===ref.version);
   }
   if(detail?.supersededBy&&next&&!next.supersededBy&&latest){
    const current=await api.detail(w,id,next.id,next.version,a.signal).catch(()=>null);
    if(!a.signal.aborted&&current&&!current.supersededBy&&current.integrity==='complete')
     setSuccessor('#linked-task/'+next.id+'/'+next.version);
   }
  }).catch(()=>{if(!a.signal.aborted){show(undefined);fail(true)}});
  return()=>{a.abort();window.removeEventListener('hashchange',changed)}
 },[w,id,revision,adopted,collaboration?.revision,evidence]);
 const d=item?.delivery;
 return <section className="sx-latest">
 {missing&&<p role="alert">{uiText("未找到原交付，请核对原链接与任务。")}</p>}
 {failed&&<p role="alert">{uiText("交付暂不可读，请在全部往来核对。")}</p>}
 {item&&d&&<><small>{d.source.author} · {d.kind==='stage'?uiText('阶段成果'):uiText('交付')} V{d.version}</small>
 <p className="td-text">{item.body?.text||d.summary||d.title}</p>
 {item.integrity!=='complete'&&item.acceptanceBasis!=='external'&&<p role="alert">{uiText("请核实缺少的交付原件。")}</p>}
 <button className="text-link" onClick={()=>read(true)}>{uiText("查看交付与原件")}</button>
 {reading&&<DeliveryReader task={task} id={d.id} version={d.version} onClose={()=>read(false)}/>}
 {item.supersededBy?<div className="callout">
   {successor?<><p>{uiText("这是 V")}{d.version}{uiText("，已补交 V")}{successor.split('/')[2]}{uiText("。旧版仅供查看。")}</p>
   <button className="text-link" onClick={()=>{location.hash=successor}}>{uiText("查看当前 V")}{successor.split('/')[2]}</button></>:uiText('历史版本仅供查看，请核对当前版本的权限及原件。')}
 </div>:<AcceptanceFacts detail={item} slot={slot} key={d.id+':'+d.version} actor={collaboration?.actor.id??''} current={!item.supersededBy} task={task}
  source={{taskId:id,deliveryId:d.id,version:d.version}} collaborationRevision={collaboration?.revision??null}
  blocked={blocked} saved={saved} refresh={refresh}/>}
 </>}
 <button className="text-link" onClick={history}>{uiText("全部往来　›")}</button></section>
}
