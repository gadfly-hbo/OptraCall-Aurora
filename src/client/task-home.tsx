import {uiText,uiLabel,inEnglish,calendarDate} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {inMailFolder,queryMail,needsMail,type MailThread,type MailFolder} from '../shared/mail-contracts.ts';
import {workDay} from '../shared/daily.ts';
import {MailTaskReader,type useMailbox} from './mail.tsx';
import {dailyAction,useDay,DailyBar} from './daily.tsx';
import {TaskHelp} from './memory-work.tsx';
import {TaskReminders} from './task-reminders.tsx';
import {plannedAction} from '../shared/daily.ts';
import {useModes} from './gsa-plans.tsx';
import {QuickNote} from './quick-note.tsx';
import {Option,Sheet} from './six-layer.tsx';
import {Icon} from './ui.tsx';
import {useHub} from './workspace-hub-state.ts';
import {attentionUnread} from './workspace-attention.ts';
import {ReplyButton} from './dispatch-replies.tsx';
import type {TaskFormRequest} from './task-forms.tsx';
import {views,sorts,type Display} from './six-settings.tsx';

const scopes={active:'未结束任务',inbox:'收件箱',drafts:'草稿箱',sent:'已外发',outside:'外部协作',archive:'已归档',all:'全部任务',self:'自做',handoff:'拟外发',today:'今日安排'};
type Scope=keyof typeof scopes;
const entries=Object.keys(scopes) as Scope[];
const empty={text:'',caseId:'',state:'',person:'',sort:''};
type Filter=typeof empty;
function state(t:MailThread){
 if(t.mail==='held'||t.mail==='unknown')return '待核对回执';
 if(t.mail==='failed')return '未提交';
 if(t.task.item.status==='terminated')return '已终止';
 if(t.task.item.status==='done')return '已完成';
 if(t.task.item.status==='review')return '等你验收';
 if(t.task.item.status==='changes')return '需要补充';
 if(t.waitingLocal)return '等你答复';
 if(t.blocked)return '待处理';
 if(inMailFolder(t,'sent'))return '已外发';
 return needsMail(t)?'待处理':'待推进';
}
function due(s:string|null){
 if(!s)return '';
 const d=new Date();if(s===workDay(d))return uiText('今天');d.setDate(d.getDate()+1);
 if(s===workDay(d))return uiText('明天');
 return inEnglish()?calendarDate(s):Number(s.slice(5,7))+'月'+Number(s.slice(8))+'日';
}
type Props={activeView:string|null;fromCalendar:boolean;target:string;directory:ManagementDirectory;box:ReturnType<typeof useMailbox>;navigate(path:string):void;form(r:TaskFormRequest):void;
 changed():void;globalSearch(q?:string):void;menu():void;prefs:Display;change(p:Partial<Display>):void;helpTopic(t:string):void};
export function TaskHome({activeView,fromCalendar,target,directory,box,navigate,form,changed,globalSearch,menu,prefs,change,helpTopic}:Props){
 const hub=useHub(),[panel,show]=useState(''),[scope,switchScope]=useState<Scope>('active');
 const [filter,setFilter]=useState(empty),[draft,edit]=useState(empty),[expanded,expand]=useState(false);
 const [selected,select]=useState(''),[reader,mount]=useState<HTMLDivElement|null>(null);
 const returnToMore=useRef('');
 const summary=useRef<HTMLElement>(null),list=useRef<HTMLDivElement>(null),home=useRef<HTMLDivElement>(null);
 const w=directory.workspace.id;
 const byPlan=scope==='self'||scope==='handoff';
 const projection=useModes(w,directory.actor.id,!!activeView&&(byPlan||panel==='stats'));
 const threads=box.data?.threads??[];
 const date=useDay();
 const today=hub?.personal?.days?.find(x=>x.date===date)?.items??[];
 const unread=hub?.data&&hub.complete?attentionUnread(hub.data.attention,hub.personal):null;
 const alert=hub?.complete&&!hub.loading&&!hub.readError&&!selected&&hub.data?.attention.find(a=>a.source.kind==='memory_change');
 const impacted=alert&&hub?.data?.tasks.find(t=>t.id===alert.taskId);
 const needBell=unread!==0&&(unread!==null||!!hub?.readError);
 function read(id:string){
  if(target&&id!==target){
   // A different row changes the addressed task. Only closing returns to the origin.
   if(id){navigate('/tasks/'+id);return}
   navigate('/');
  }
  const previous=list.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
  select(id);show('');helpTopic(id);
  requestAnimationFrame(()=>{
   const trigger=id&&id===returnToMore.current?summary.current?.querySelector('button[data-task-more]'):null;
   returnToMore.current='';
   const target=id?trigger??summary.current?.querySelector('button'):
    previous?.isConnected&&previous.getClientRects().length?previous:list.current?.querySelector('.sx-head button');
   if(target instanceof HTMLElement)target.focus({preventScroll:true})
  })
 }
 useEffect(()=>{if(target)read(target)},[target]);
 useEffect(()=>{if(activeView==='today'){setFilter(empty);setScope('today')}else if(activeView==='tasks'&&scope==='today'){setScope('active')}},[activeView]);
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if(e.defaultPrevented||e.isComposing||!home.current?.getClientRects().length||document.querySelector('dialog[open]'))return;
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='n'){
    e.preventDefault();if(selected)read('');
    requestAnimationFrame(()=>home.current?.querySelector('textarea')?.focus());return;
   }
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'||e.key==='/'&&!(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLElement&&e.target.isContentEditable)){
    e.preventDefault();edit(filter);expand(false);show('search')
   }else if(e.key==='Escape'&&selected){e.preventDefault();read('')}
  }
  document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
 },[filter,selected,target]);
 function query(s:Scope,f:Filter){
  const folder:MailFolder=s==='active'||s==='today'||s==='outside'||s==='self'||s==='handoff'?'all':s;
  const result=queryMail(threads,{folder,caseId:f.caseId,query:f.text,needs:false});
  const rows=result.rows.filter(t=>{
   const task=t.task.item;
   if((s==='self'||s==='handoff')&&projection?.item?.modes[task.id]!==s)return false;
   if(s==='active'&&inMailFolder(t,'archive')||s==='today'&&!today.some(x=>x.task===task.id)||
      s==='outside'&&!(t.mail||t.recipient||t.task.externalHistory==='recorded'||inMailFolder(t,'sent')))return false;
   return (!f.state||state(t)===f.state)&&(!f.person||[task.owner?.name,t.recipient].includes(f.person));
  });
  const sort=f.sort||prefs.sort;
  if(s==='today')rows.sort((a,b)=>today.findIndex(x=>x.task===a.task.item.id)-today.findIndex(x=>x.task===b.task.item.id));
  else if(sort==='截止日期')rows.sort((a,b)=>(a.task.item.dueDate??'9999-12-31').localeCompare(b.task.item.dueDate??'9999-12-31','zh',{ignorePunctuation:false}));
  else if(sort==='名称')rows.sort((a,b)=>a.task.item.name.localeCompare(b.task.item.name,'zh'));
  else if(sort==='默认顺序')rows.sort((a,b)=>Number(needsMail(b))-Number(needsMail(a)));
  return {rows,complete:result.complete&&!result.rows.some(t=>!inMailFolder(t,'archive')&&t.collaboration!=='ready')};
 }
 const {rows,complete}=query(scope,filter),hits=query(scope,draft),active=threads.find(t=>t.task.item.id===selected);
 const filtered=Object.values(filter).some(Boolean);
 const close=()=>show('');
 function setScope(s:Scope){switchScope(s);read('');list.current?.scrollTo(0,0)}
 function openSearch(){edit(filter);expand(filtered);show('search')}
 function reminder(){show('reminders');hub?.retry()}
 const counts=new Map<string,number>();
 for(const {task:{item}} of rows)counts.set(item.name,(counts.get(item.name)??0)+1);
 function labelFor(t:MailThread){
  const item=t.task.item;
  return <>{item.name}{counts.get(item.name)!>1&&<small>　{item.code}</small>}</>
 }
 function row(t:MailThread){
  const item=t.task.item,label=state(t),urgent=t.mail==='held'||t.mail==='failed'||t.mail==='unknown'||needsMail(t)||t.blocked||t.waitingLocal;
  return <button key={item.id} className={'sx-row'+(urgent?' important':'')} aria-pressed={selected===item.id} onClick={()=>read(item.id)}>
   <span>{labelFor(t)}</span>{urgent&&<small>{uiText(label)}</small>}<time>{due(item.dueDate)}</time></button>
 }
 const workable=rows.filter(t=>!inMailFolder(t,'archive')).map(t=>t.task.item.id);
 const view=prefs.view;
 const heading=scope==='active'?'任务':scopes[scope];
 return <div ref={home} className={'sx-work'+(selected?' reading':'')}>
 <div ref={list} className="sx-paper"><section className="sx-surface">
 <header className="sx-head"><button aria-label={uiText("打开导航")} className="sx-icon sx-mobile" onClick={menu}><Icon name="menu"/></button>
 <h1><button aria-label={uiText("任务范围")} onClick={()=>show('scope')}>{inEnglish()&&scope==='active'?'Tasks':uiText(heading)}<span aria-hidden="true">﹀</span></button></h1>
 {(filtered||scope!=='active')&&<button className="sx-icon" aria-label={filtered?uiText('清除筛选'):uiText('返回未结束任务')} onClick={()=>{setFilter(empty);setScope(filtered?scope:'active')}}><Icon name="close"/></button>}
 <div className="sx-tools">
 {scope==='today'&&<button className="sx-icon" aria-label={uiText("打开今日日历")} onClick={()=>navigate('/?view=calendar')}><Icon name="calendar"/></button>}
 {(workable.length>=2||scope==='today')&&!selected&&!box.failed&&complete&&<DailyBar compact plan={scope==='today'} ids={workable} filter={heading+' '+filter.text} path="/" navigate={navigate} read={read} reader={reader}/>}
 <button className="sx-icon" title={uiText("搜索任务")} aria-label={uiText("搜索任务")} onClick={openSearch}><Icon name="search" size={19}/></button>
 {needBell&&<button className="sx-icon sx-dot" aria-label={uiText("待处理")} onClick={reminder}><Icon name="bell" size={19}/></button>}
 </div></header>
 {box.failed||!complete?<p role="alert">{box.failed?uiText('读取失败，保留上次内容'):uiText('部分任务未核全')}　<button className="text-link" onClick={box.retry}>{uiText("重新读取")}</button></p>:null}
 {impacted&&alert&&<TaskHelp key={alert.id} w={w} actor={directory.actor.id} id={impacted.id} revision={impacted.revision} notice={impacted.name}/>}
 <QuickNote plan={scope==='today'?date:undefined} empty={!!box.data&&!threads.length&&!box.failed} directory={directory} navigate={navigate} changed={changed}/>
 {byPlan&&(!projection?.item||projection.item.restricted)&&<p role="status">{uiText(projection?'原依据待核，暂不显示受限内容。':'正在读取…')}</p>}
 {filtered&&<button className="text-link" onClick={openSearch}>{[filter.text,filter.person,filter.state,filter.caseId==='none'?'独立任务':directory.cases.find(c=>c.id===filter.caseId)?.name,filter.sort].filter(Boolean).join(' · ')}</button>}
 {scope==='today'&&today.map((item,index)=>{
 const t=rows.find(r=>r.task.item.id===item.task);
 if(filtered&&!t)return null;
 return <div key={item.task+item.action} className="sx-today">
 <button aria-pressed={selected===item.task} onClick={()=>read(item.task)}>{t?labelFor(t):uiText('原任务暂不可读')}</button>
 {t&&<small>{plannedAction(item.action)||today.filter(x=>x.task===item.task).length>1?dailyAction(item.action,t.daily)+' ':''}{t.daily?.completed.includes(item.action)?uiText('已办理 '):!t.daily?.choices.includes(item.action)?uiText('待复核 '):''}{needsMail(t)?state(t)+' ':''}{due(t.task.item.dueDate)}</small>}
 {index>0&&t?.daily?.choices.includes(item.action)&&<button className="sx-icon" aria-label={uiText("提前一位")} title={uiText("提前一位")} disabled={!hub?.personalReady} onClick={()=>void hub?.edit({kind:'daily',date,item,move:'up'})}>↑</button>}
 <button className="text-link" disabled={!hub?.personalReady} onClick={()=>void hub?.edit({kind:'daily',date,item,move:'remove'})}>{uiText("移出今日")}</button></div>})}
 {!rows.length&&(!byPlan||projection?.item&&!projection.item.restricted)&&(scope!=='today'||!!hub?.personalReady)&&complete&&box.data&&!box.failed&&(filtered||scope!=='active')&&<p className="sx-muted">{uiText("没有匹配的任务")}</p>}
 {scope!=='today'&&(view==='表格'&&rows.length?<table className="sx-table"><thead><tr><th>{uiText("任务")}</th><th>{uiText("负责人")}</th><th>{uiText("状态")}</th><th>{uiText("日期")}</th></tr></thead><tbody>
 {rows.map(t=><tr key={t.task.item.id}><td><button aria-pressed={selected===t.task.item.id} onClick={()=>read(t.task.item.id)}>{labelFor(t)}</button></td><td>{t.task.item.owner?.kind==='local'&&t.task.item.owner.id===directory.actor.id?uiText('我'):t.task.item.owner?.name}</td><td>{uiText(state(t))}</td><td>{due(t.task.item.dueDate)}</td></tr>)}</tbody></table>:
 view==='看板'&&rows.length?<div className="sx-board">{['需我处理','待推进','协作中','已归档'].map((name,i)=>{
  const group=rows.filter(t=>(inMailFolder(t,'archive')?3:needsMail(t)||t.blocked||t.waitingLocal?0:t.recipient||inMailFolder(t,'sent')?2:1)===i);
  return group.length?<section key={name}><h3>{uiText(name)}</h3>{group.map(row)}</section>:null;
 })}</div>:rows.map(row))}
 </section></div>
 <div className="sx-daily" ref={mount}/>
 {selected&&<section ref={summary} className="sx-reader mail-reader">
 {active?<MailTaskReader compact={{fromCalendar,directory,read,returnToMore:()=>{returnToMore.current=selected},children:threads.filter(x=>x.task.followupOf===selected).map(x=>x.task.item)}} key={selected} initial={active.task} stale={box.failed} incoming={inMailFolder(active,'inbox')} round="" navigate={navigate} form={form} onSaved={changed} back={()=>read('')}/>:
 <><p>{uiText("原任务暂不可读")}</p><button onClick={()=>read('')}>{uiText("返回列表")}</button></>}
 </section>}
 {panel==='reminders'&&<TaskReminders w={w} navigate={p=>{close();navigate(p)}} changed={changed} read={read} close={close}/>}
 {panel==='scope'&&<Sheet style="popup" title={uiText("任务范围")} close={close}>
 {entries.map(s=><Option key={s} name={uiLabel(scopes[s])} selected={scope===s} click={()=>setScope(s)}/>)}
 <hr/><Option name={uiText("待处理")} click={reminder}/><Option name={uiText("刷新本地记录")} click={()=>{box.retry();close()}}/>
 {scope==='outside'&&threads.some(t=>t.mail==='sent')&&<ReplyButton workspaceId={w} navigate={path=>{close();navigate(path)}} changed={changed}/>}
 <Option name={uiText("显示方式")} value={uiText(view)} click={()=>show('view')}/></Sheet>}
 {panel==='view'&&<Sheet title={uiText("显示方式")} style="panel" back={()=>show('scope')} close={close}>
 {views.map(v=><Option key={v} name={uiText(v)} selected={view===v} click={()=>{change({view:v});close()}}/>)}
 <Option name={uiText("任务统计")} click={()=>show('stats')}/>
 <Option name={uiText("排序")} value={uiText(filter.sort||prefs.sort)} click={()=>show('sort')}/></Sheet>}
 {panel==='sort'&&<Sheet title={uiText("排序")} style="panel" back={()=>show('view')} close={close}>
 {sorts.map(sort=><Option key={sort} name={uiText(sort)} selected={sort===(filter.sort||prefs.sort)} click={()=>{change({sort});setFilter({...filter,sort:''});close()}}/>)}</Sheet>}
 {panel==='stats'&&<Sheet title={uiText("任务统计")} style="panel" back={()=>show('view')} close={close}>
 <p className="sx-muted">{uiText("按当前筛选条件 · 各项可有重叠")}</p>{entries.filter(s=>s!=='today').map(s=>{
 const r=query(s,filter);return <Option key={s} name={uiLabel(scopes[s])} value={r.complete&&!box.failed&&box.data&&(!(s==='self'||s==='handoff')||projection?.item&&!projection.item.restricted)?String(r.rows.length):uiText('待核')} click={()=>setScope(s)}/>
 })}</Sheet>}
 {panel==='search'&&<Sheet title={uiText("搜索任务")} style="search" close={close}>
 <div className="sx-find"><Icon name="search"/><input data-focus aria-label={uiText("搜索关键词")} placeholder={uiText("名称、编号、负责人或 Case")} value={draft.text} onChange={e=>edit({...draft,text:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){setFilter(draft);read('')}}}/>
 <button aria-label={uiText("关闭")} onClick={close}><Icon name="close"/></button></div>
 <div className="sx-scope"><span>{uiLabel(scopes[scope])}</span><button onClick={()=>{close();globalSearch(draft.text)}}>{uiText("整个工作空间")}</button>
 <button onClick={()=>expand(!expanded)}>{uiText("筛选")}</button></div>
 {expanded&&<div className="sx-form"><div className="sx-pair">
 <label>{uiText("状态")}<select value={draft.state} onChange={e=>edit({...draft,state:e.target.value})}><option value="">{uiText("不限")}</option>{[...new Set(threads.map(state))].map(n=><option key={n} value={n}>{uiText(n)}</option>)}</select></label>
 <label>{uiText("参与人")}<select value={draft.person} onChange={e=>edit({...draft,person:e.target.value})}><option value="">{uiText("不限")}</option>{[...new Set(threads.flatMap(t=>[t.recipient,t.task.item.owner?.name]))].filter(Boolean).map(n=><option key={n}>{n}</option>)}</select></label></div>
 <label>{uiText("所属 Case")}<select value={draft.caseId} onChange={e=>edit({...draft,caseId:e.target.value})}><option value="">{uiText("不限")}</option><option value="none">{uiText("独立任务")}</option>{directory.cases.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>{uiText("列表排序")}<select value={draft.sort} onChange={e=>edit({...draft,sort:e.target.value})}><option value="">{uiText("沿用当前")}</option>{sorts.map(n=><option key={n} value={n}>{uiText(n)}</option>)}</select></label></div>}
 <div className="sx-end"><button className="text-link" onClick={()=>{setFilter(draft);read('')}}>{uiText("在列表查看")}</button></div>
 {hits.rows.map(t=><button className="sx-hit" key={t.task.item.id} onClick={()=>{setFilter(draft);read(t.task.item.id)}}>{t.task.item.name}<small>{t.task.parent.state==='ready'?t.task.parent.item.name:uiText('独立任务')} · {uiText(state(t))} · {t.task.item.owner?.name}</small></button>)}
 {!hits.complete||box.failed?<p>{uiText("部分任务未核全")}</p>:!hits.rows.length&&<p>{uiText("没有匹配的任务")}</p>}</Sheet>}
 </div>
}
