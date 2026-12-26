import {uiText,uiLabel} from './language.ts';
import {useState} from 'react';
import {DailyBar} from './daily.tsx';
import {Sheet} from './six-layer.tsx';
import {useHub} from './workspace-hub-state.ts';
import {defaultAttentionQuery,reminderPreference,scopedWorkspaceAttention,snoozeDeadline} from './workspace-attention.ts';
import {ReplyButton} from './dispatch-replies.tsx';
import type {AttentionQuery} from './workspace-attention.ts';

export function TaskReminders({w,navigate,changed,read,close}:{w:string;navigate(path:string):void;changed():void;read(id:string):void;close():void}){
 const h=useHub()!,[q,set]=useState<AttentionQuery>(defaultAttentionQuery),[later,choose]=useState('');
 const [category,filter]=useState('all');
 const {items:source,complete}=scopedWorkspaceAttention(h.data,h.personal,q);
 const items=source.filter(t=>category==='all'||category==='review'&&t.type==='review'||
  category==='gap'&&t.id.startsWith('gap:')||category==='reply'&&t.id.startsWith('request:'));
 const ready=complete&&h.personalReady&&!h.loading&&!h.readError;
 const disabled=h.personalBusy||!ready;
 const tasks=[...new Set(items.flatMap(t=>t.taskId?[t.taskId]:[]))];
 return <Sheet title={uiText("待处理")} close={close} extra={ready&&tasks.length>=2&&<DailyBar compact ids={tasks} filter={'待处理 '+category+' '+q.view} path="/" navigate={navigate} read={read}/>}>
 <div className="sx-tabs">{([['active','待处理'],['later','稍后'],['hidden','已隐藏']] as const).map(([view,label])=>
 <button key={view} aria-pressed={view===q.view} onClick={()=>{choose('');set({...q,view})}}>{uiLabel(label)}</button>)}</div>
 <div className="sx-tabs">{([['all','全部'],['review','待验收'],['gap','需要补充'],['reply','等你答复']] as const).map(([type,label])=>
 <button key={type} aria-pressed={type===category} onClick={()=>filter(type)}>{uiLabel(label)}</button>)}</div>
 <ReplyButton workspaceId={w} navigate={navigate} changed={changed}/>
 {!ready&&<p>{uiText("当前范围未核全　")}<button className="text-link" onClick={h.retry}>{uiText("重新读取")}</button></p>}
 {ready&&!items.length&&<p className="sx-muted">{uiText("当前没有匹配的提醒")}</p>}
 {items.map(t=>{
  const pref=reminderPreference(h.personal,t.id);
  return <section key={t.id} className="sx-rem">
   <button className="sx-hit" onClick={()=>{if(t.taskId&&t.objectKind==='task')read(t.taskId);else navigate(t.path)}}>{t.objectName}<small>{uiLabel(t.title)} · {pref.readAt?uiText('已读'):uiText('未读')}</small></button>
   <div className="sx-tabs">{q.view==='active'?<>
   <button disabled={disabled} onClick={()=>void h.edit({kind:'reminder',id:t.id,patch:{readAt:pref.readAt?null:new Date().toISOString()}})}>{pref.readAt?uiText('标为未读'):uiText('标为已读')}</button>
   <button disabled={disabled} onClick={()=>choose(later===t.id?'':t.id)}>{uiText("稍后")}</button>
   <button disabled={disabled} onClick={()=>void h.edit({kind:'reminder',id:t.id,patch:{hidden:true}})}>{uiText("隐藏")}</button></>:
   <button disabled={disabled} onClick={()=>void h.edit({kind:'reminder',id:t.id,patch:{hidden:false,snoozedUntil:null}})}>{uiText("恢复")}</button>}</div>
   {later===t.id&&q.view==='active'&&<div className="sx-tabs">{([['hour','一小时后'],['tomorrow','明天'],['week','一周后']] as const).map(([period,label])=>
    <button key={period} disabled={disabled} onClick={()=>void h.edit({kind:'reminder',id:t.id,patch:{snoozedUntil:snoozeDeadline(period)}})}>{uiLabel(label)}</button>)}</div>}
  </section>
 })}
 <button className="text-link" onClick={()=>{close();h.open(q)}}>{uiText("全部提醒与来源")}</button>
 </Sheet>
}
