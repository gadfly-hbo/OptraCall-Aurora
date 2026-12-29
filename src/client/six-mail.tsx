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
 const [evidence,refreshEvidence]=useState(0);
 useLinkChanges(true,k=>{if(k==='work'||k==='ready')refreshEvidence(n=>n+1)});
 const [item,show]=useState<DeliveryDetail|null>(),[failed,fail]=useState(false),[reading,read]=useState(false);
 const w=task.workspaceId,id=task.id,revision=task.revision,adopted=collaboration?.adoptedHandoffId;
 useEffect(()=>{
  const a=new AbortController();fail(false);
  void api.list(w,id,a.signal).then(async list=>{
   if(list.item.revision!==revision)throw Error();
   const [,record,version]=location.hash.split('/');
   const pinned=location.hash.startsWith('#linked-task/');
   const latest=list.deliveries.filter(d=>!d.supersededBy&&d.handoffId===adopted&&
    (!pinned||d.id===record&&String(d.version)===version)).sort((x,y)=>y.recordedAt.localeCompare(x.recordedAt))[0];
   if(pinned&&!latest)throw Error();
   const detail=latest?await api.detail(w,id,latest.id,latest.version,a.signal):null;
   if(!a.signal.aborted)show(detail)
  }).catch(()=>{if(!a.signal.aborted){show(undefined);fail(true)}});
  return()=>a.abort()
 },[w,id,revision,adopted,collaboration?.revision,evidence]);
 const d=item?.delivery;
 return <section className="sx-latest">
 {failed&&<p role="alert">{uiText("交付暂不可读，请在全部往来核对。")}</p>}
 {item&&d&&<><small>{d.source.author} · {d.kind==='stage'?uiText('阶段成果'):uiText('交付')} V{d.version}</small>
 <p className="td-text">{item.body?.text||d.summary||d.title}</p>
 {item.integrity!=='complete'&&item.acceptanceBasis!=='external'&&<p role="alert">{uiText("请核实缺少的交付原件。")}</p>}
 <button className="text-link" onClick={()=>read(true)}>{uiText("查看交付与原件")}</button>
 {reading&&<DeliveryReader task={task} id={d.id} version={d.version} onClose={()=>read(false)}/>}
 <AcceptanceFacts detail={item} slot={slot} key={d.id+':'+d.version} actor={collaboration?.actor.id??''} current={!item.supersededBy} task={task}
  source={{taskId:id,deliveryId:d.id,version:d.version}} collaborationRevision={collaboration?.revision??null}
  blocked={blocked} saved={saved} refresh={refresh}/>
 </>}
 <button className="text-link" onClick={history}>{uiText("全部往来　›")}</button></section>
}
