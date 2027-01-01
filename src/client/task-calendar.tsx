import {uiText,uiLabel,inEnglish,calendarDate} from './language.ts';
import {useEffect,useMemo,useRef,useState,type DragEvent} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {MailThread,MailDirectory} from '../shared/mail-contracts.ts';
import {plannedAction,type DailyItem,type DayPlan} from '../shared/daily.ts';
import {inverse,localDate,monday,monthShift,move,realDate,shift,type CalendarChange} from '../shared/calendar.ts';
import {useHub} from './workspace-hub-state.ts';
import {dailyAction,useDay} from './daily.tsx';
import {QuickNote} from './quick-note.tsx';
import {Icon} from './ui.tsx';
import {Option,Sheet} from './six-layer.tsx';

type Props={directory:ManagementDirectory;mail:MailDirectory|null;failed:boolean;retry():void;menu():void;go(path:string):void;changed():void;path:string;focus:{current:string};positions:Map<string,number>};
const lenses=['日','周','月','年'] as const;
type Lens=typeof lenses[number];
const span=(n:number)=>Array.from({length:n},(_,i)=>i);
const first=(s:string)=>s.slice(0,7)+'-01';
const short=(s:string)=>inEnglish()?calendarDate(s):Number(s.slice(5,7))+'月'+Number(s.slice(8))+'日';
const weekday=(s:string)=>inEnglish()?calendarDate(s,'weekday'):'日一二三四五六'[localDate(s).getDay()];
const available=(t:MailThread)=>!['terminated','done'].includes(t.task.item.status);
const id=(t:MailThread)=>t.task.item.id;
type EventRow={thread:MailThread;actions:DailyItem[]};
type Selection={thread:MailThread;date:string;from:string|null;action:string;origin:string|null;today:string;days:DayPlan[]};
function indexCalendar(threads:MailThread[],days:DayPlan[]){
 const live=new Map(threads.filter(available).map(t=>[id(t),t])),dates=new Map<string,Map<string,EventRow>>();
 function add(date:string,t:MailThread,item?:DailyItem){
  let list=dates.get(date);if(!list){list=new Map();dates.set(date,list)}
  let row=list.get(id(t));if(!row){row={thread:t,actions:[]};list.set(id(t),row)}
  if(item)row.actions.push(item)
 }
 let stale=false;
 for(const d of days)for(const item of d.items){
  const t=live.get(item.task);
  if(t?.daily?.choices.includes(item.action))add(d.date,t,item);
  else if(t&&!t.daily?.completed.includes(item.action))stale=true
 }
 for(const t of live.values())if(t.task.item.dueDate)add(t.task.item.dueDate,t);
 return {live,dates,stale}
}
function urgency(t:MailThread,date:string,today:string){
 const x=t.task.item;
 if(x.dueDate&&x.dueDate<today)return ['逾期','red'];
 if(x.dueDate===date)return [date===today?'今日截止':'截止','amber'];
 return x.priority==='high'?['高优先级','blue']:['','']
}
export function TaskCalendar({directory,mail,failed,retry,menu,go,changed,path,focus,positions}:Props){
 const today=useDay(),hub=useHub(),days=hub?.personal?.days??[];
 const params=new URLSearchParams(path.split('?')[1]),date=params.get('date')??'';
 const s=realDate(date)?date:today,z=lenses.find(l=>l===params.get('lens'))??'日',m=monday(s);
 const [adding,add]=useState(''),[query,find]=useState(''),[choice,select]=useState<Selection>(),[when,setDate]=useState('');
 const [undo,remember]=useState<CalendarChange>(),[notice,say]=useState(''),[warning,warn]=useState(''),[busy,setBusy]=useState(false);
 const drag=useRef<Selection|null>(null),panel=useRef<HTMLDivElement>(null);
 const current=mail?.workspace.id===directory.workspace.id&&mail.actor.id===directory.actor.id&&!failed&&hub?.personalReady;
 const {dates,live,stale}=useMemo(()=>indexCalendar(current?mail.threads:[],days),[mail,hub?.personal,current]);
 const rows=(d:string)=>[...(dates.get(d)?.values()??[])];
 const at=rows(s),planned=at.filter(x=>x.actions.length),due=at.filter(x=>!x.actions.length);
 const late=s!==today?[]:[...live.values()].filter(t=>t.task.item.dueDate&&t.task.item.dueDate<s&&!dates.get(s)?.has(id(t))).map(thread=>({thread,actions:[]}));
 const title=z==='日'?short(s):z==='周'?short(m)+' – '+short(shift(m,6)):inEnglish()?(z==='月'?calendarDate(s,'month')+' ':'')+s.slice(0,4):s.slice(0,4)+' 年'+(z==='月'?' '+Number(s.slice(5,7))+' 月':'');
 const year=(z==='日'||z==='周')&&s.slice(0,4)!==today.slice(0,4)?s.slice(0,4)+(inEnglish()?' · ':'年'):'';
 function close(){add('');select(undefined);find('');warn('')}
 useEffect(()=>{close();const el=panel.current;if(el){el.scrollTop=positions.get(path)??0;el.querySelector<HTMLElement>('[data-task="'+focus.current+'"]')?.focus({preventScroll:true})}},[path]);
 function jump(d:string,lens:Lens=z){
  if(!realDate(d))return;
  focus.current='';go('/?view=calendar&date='+d+'&lens='+encodeURIComponent(lens))
 }
 function step(n:number){jump(z==='年'||z==='月'?monthShift(s,n*(z==='年'?12:1)):shift(s,n*(z==='周'?7:1)))}
 function read(t:MailThread,d=s){
  positions.set(path,panel.current?.scrollTop??0);focus.current=d+':'+id(t);go('/tasks/'+id(t))
 }
 function selected(t:MailThread,d:string,items:DailyItem[]):Selection{
  const choices=t.daily?.choices??[];
  return {thread:t,date:d,today,days,origin:items.length?d:null,from:items.length?d:null,action:items.length===1?items[0]!.action:!items.length&&choices.length===1?choices[0]!:''}
 }
 function open(x:Selection){select(x);setDate(x.date<today?today:x.date);warn('')}
 function fault(message:string){if(adding||choice)warn(message);else say(message)}
 async function commit(cmd:CalendarChange,back=false){
  if(!current||!hub||busy)return;
  setBusy(true);
  try{
   if(!await hub.edit(cmd))throw Error();
   close();remember(back?undefined:inverse(cmd));say(back?'已撤销安排调整':'已调整个人安排')
  }catch{fault('任务或安排已变化，或本机写入失败。原记录保留，请刷新核对。');retry();hub.retry()}
  finally{setBusy(false)}
 }
 function place(x:Selection,d:string|null){
  if(!x.action){open(x);if(d)setDate(d);return}
  if(x.from===d){close();return}
  try{void commit(move(x.days,{task:id(x.thread),action:x.action},x.from,d,x.today))}
  catch{fault('请选择今天或以后的有效日期，并核对原安排。')}
 }
 function draggable(x:Selection){
  return {draggable:!!x.action&&(!x.from||x.from>=today),onDragStart:(e:DragEvent)=>{drag.current=x;e.dataTransfer.setData('text/plain',id(x.thread));e.dataTransfer.effectAllowed='move'},onDragEnd:()=>{drag.current=null}}
 }
 function target(d:string){
  return {'data-date':d,onDragOver:(e:DragEvent)=>{if(drag.current&&d>=today)e.preventDefault()},onDrop:(e:DragEvent)=>{e.preventDefault();e.stopPropagation();const x=drag.current;drag.current=null;if(x&&d>=today)place(x,d)}}
 }
 function plus(d:string){
  return d<today?null:<button className="sx-icon" aria-label={z==='日'?uiText('安排任务'):inEnglish()?'Schedule a task for '+short(d):'在'+short(d)+'安排任务'} onClick={()=>add(d)}><Icon name="plus" size={z==='日'?20:15}/></button>
 }
 function small(d:string,annual=false){
  const start=first(d),begin=monday(start),name=inEnglish()?calendarDate(start,'month'):Number(start.slice(5,7))+' 月';
  return <div key={start} className="vsmall"><div className="vmhead">{annual?<button className="vmname" onClick={()=>jump(start,'月')}>{name}</button>:<>
   <strong>{inEnglish()?name+' '+d.slice(0,4):d.slice(0,4)+' 年 '+name}</strong><div className="grow"/>{[-1,1].map(n=><button key={n} className="sx-icon" aria-label={n<0?uiText('上个月'):uiText('下个月')} onClick={()=>jump(monthShift(d,n))}>{n<0?'‹':'›'}</button>)}</>}</div>
   <div className="vsmgrid">{Array.from(inEnglish()?['Mo','Tu','We','Th','Fr','Sa','Su']:'一二三四五六日',k=><small key={k}>{k}</small>)}{span(42).map(i=>{
    const day=shift(begin,i),out=first(day)!==start,list=rows(day),deadline=list.some(x=>x.thread.task.item.dueDate===day);
    if(annual&&out)return <i key={day}/>;
    const label=short(day)+' · '+list.length+uiText(' 件')+(deadline?uiText('，含截止'):'');
    return <button {...target(day)} key={day} title={label} aria-label={label} className={'vcell '+(day===today?'vtoday ':'')+(day===s?'vsel ':'')+(out?'vother':'')} onClick={()=>jump(day,'日')}>
     <span>{Number(day.slice(8))}</span>{!!list.length&&<i className={deadline?day<today?'red':'amber':''}/>}</button>
   })}</div></div>
 }
 function line({thread:t,actions}:EventRow){
  const task=t.task.item,x=selected(t,s,actions),[tag,color]=urgency(t,s,today);
  const sub=[...actions.filter(a=>plannedAction(a.action)).map(a=>dailyAction(a.action,t.daily)),directory.cases.find(c=>c.id===task.caseId)?.name,task.dueDate&&task.dueDate!==s?(inEnglish()?'Due '+short(task.dueDate):short(task.dueDate)+'截止'):'',actions.length>1?actions.length+uiText(' 项办理'):''].filter(Boolean).join(' · ');
  return <div className="vline" key={id(t)} {...draggable(x)}>
   <button className="vread" data-task={s+':'+id(t)} onClick={()=>read(t)}><span className="vtxt"><strong>{task.name}</strong>{sub&&<small>{sub}</small>}</span>{tag&&<span className={'vtag '+color}>{uiText(tag)}</span>}</button>
   <button className="sx-icon" aria-label={uiText('调整安排 · ')+task.name} onClick={()=>open(x)}>···</button></div>
 }
 function board(week:boolean){
  const start=week?m:monday(first(s)),last=shift(monthShift(first(s),1),-1);
  const length=week?7:Math.ceil(((localDate(first(s)).getDay()+6)%7+localDate(last).getDate())/7)*7;
  return <div className={week?'vweek':'vmonth'}>{!week&&Array.from(inEnglish()?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:'一二三四五六日',k=><div className="vweekday" key={k}>{!inEnglish()&&'周'}{k}</div>)}
  {span(length).map(i=>{
   const day=shift(start,i),list=rows(day),deadline=list.some(e=>e.thread.task.item.dueDate===day);
   return <div key={day} {...target(day)} className={'vslot '+(day===today?'vtoday ':'')+(day===s?'vsel ':'')+(!week&&first(s)!==first(day)?'vother':'')} onClick={e=>{if(!(e.target as Element).closest('button')&&day>=today)add(day)}}>
   <div className="vslothead"><button className="vnum" aria-label={(inEnglish()?'View ':'查看')+short(day)} onClick={()=>jump(day,'日')}>{week&&<small>{!inEnglish()&&'周'}{weekday(day)}</small>}<span>{Number(day.slice(8))}</span></button>{plus(day)}</div>
   {list.slice(0,week?undefined:2).map(({thread:t,actions})=>{
    const x=selected(t,day,actions),[tag,color]=urgency(t,day,today),name=t.task.item.name;
    return <button key={id(t)} {...draggable(x)} className={'vchip '+color} data-task={day+':'+id(t)} title={name} onClick={()=>open(x)}>
    {tag&&<small>{week&&actions.length>0&&t.task.item.dueDate===day?uiText('已排 · '):''}{uiText(tag)}</small>}<span>{actions.filter(a=>plannedAction(a.action)).map(a=>dailyAction(a.action,t.daily)+' · ')}{name}</span></button>
   })}
   {!week&&list.length>2&&<button className="vrest" onClick={()=>jump(day,'日')}>{uiText("另 ")}{list.length-2}{uiText(" 件")}</button>}
   {!week&&<button className={'vbrief '+(deadline?day<today?'red':'amber':'')} aria-label={inEnglish()?short(day)+', '+list.length+(list.length===1?' task':' tasks'):short(day)+'共'+list.length+'件'} onClick={()=>list.length||day<today?jump(day,'日'):add(day)}>{list.length?(deadline?'· ':'')+list.length+uiText(' 件'):''}</button>}
   </div>
  })}</div>
 }
 const picked=choice&&live.get(id(choice.thread)),options=picked?.daily?.choices??[];
 const source=choice?.origin&&picked?choice.days.find(d=>d.date===choice.origin)?.items.filter(x=>x.task===id(picked))??[]:[];
 return <div id="vx" ref={panel}><section className={'vpanel '+(z==='日'?'vdaily':'')}>
 <div className="vtools"><button className="sx-icon sx-mobile" aria-label={uiText("打开导航")} onClick={menu}><Icon name="menu"/></button><h1>{year}{title}{z==='日'&&<small>{!inEnglish()&&'星期'}{weekday(s)}</small>}</h1>
 <div className="vstep"><button className="sx-icon" aria-label={uiText('上一')+uiText(z)} onClick={()=>step(-1)}>‹</button><button className="vnow" onClick={()=>jump(today)}>{uiText("今天")}</button><button className="sx-icon" aria-label={uiText('下一')+uiText(z)} onClick={()=>step(1)}>›</button></div>
 <div className="grow"/><div className="vseg">{lenses.map(l=><button key={l} aria-pressed={l===z} onClick={()=>jump(s,l)}>{uiText(l)}</button>)}</div></div>
 {!current?<p role="status">{failed||hub?.personalError?<button onClick={()=>{retry();hub?.retry()}}>{uiText("读取未完成，重试")}</button>:uiText('读取中…')}</p>:
 z==='日'?<div className="vday"><div className="vagenda">
 <div className="vsubhead">{s===today?<button onClick={()=>go('/?view=today')}>{uiText("今日安排")}<Icon name="chevron" size={15}/></button>:<strong>{uiText("当日安排")}</strong>}<small>{planned.length}{inEnglish()&&planned.length===1?' item':uiText(' 件')}</small><div className="grow"/>{plus(s)}</div>
 {planned.length?planned.map(line):s>=today?<button className="vempty" onClick={()=>add(s)}>{uiText("＋ 安排任务")}</button>:<p>{uiText("当日无未办安排")}</p>}
 {!!due.length&&<section className="vsection"><h3>{uiText("当日截止")}</h3>{due.map(line)}</section>}
 {!!late.length&&<section className="vsection"><h3>{uiText("已逾期")}</h3>{late.map(line)}</section>}
 </div><aside className="vcalaside">{small(s)}<div className="vlegend"><span>{uiText("已安排")}</span><span>{uiText("有截止")}</span><span>{uiText("已逾期")}</span></div></aside></div>:
 z==='年'?<div className="vyear">{span(12).map(i=>small(s.slice(0,4)+'-'+String(i+1).padStart(2,'0')+'-01',true))}</div>:board(z==='周')}
 {stale&&<small>{uiText("部分办理条件已变化，请在任务中复核。")}</small>}
 {notice&&<div className="vmsg" role="status">{uiLabel(notice)} {undo&&<button className="text-link" disabled={busy} onClick={()=>void commit(undo,true)}>{uiText("撤销")}</button>}</div>}
 </section>
 {adding&&current&&<Sheet title={(inEnglish()?'Schedule for ':'安排到')+(adding===today?uiText('今天'):short(adding))} close={close}><div className="sc-pad">
 <QuickNote calendar={{filter:find,created:()=>{close();remember(undefined);say('任务已建并安排')}}} plan={adding} empty={false} directory={directory} navigate={go} changed={changed}/>
 <small>{uiText("或选择已有任务")}</small>
 {[...live.values()].filter(t=>t.task.item.name.includes(query.trim())&&t.daily?.choices.some(a=>!dates.get(adding)?.get(id(t))?.actions.some(x=>x.action===a))).map(t=>{
  return <Option key={id(t)} name={t.task.item.name} click={()=>{
   const x=selected(t,adding,[]);if(x.action)place(x,adding);else{add('');open(x)}
  }}/>
 })}{warning&&<p role="alert">{uiLabel(warning)}</p>}</div></Sheet>}
 {choice&&<Sheet title={picked?.task.item.name??uiText('任务已变化')} close={close}><div className="sc-pad five-edit">
 {picked&&<><small>{picked.task.item.dueDate?uiText('截止 ')+picked.task.item.dueDate:uiText('无截止日期')}{inEnglish()?' · Priority ':' · 优先级'}{picked.task.item.priority==='high'?uiText('高'):picked.task.item.priority==='low'?uiText('低'):uiText('普通')}</small>
 <Option name={uiText("打开任务")} click={()=>read(picked,choice.date)}/>
 {options.length>1&&<label>{uiText("办理动作")}<select value={choice.action} onChange={e=>select({...choice,action:e.target.value,from:source.some(x=>x.action===e.target.value)?choice.origin:null})}>
 <option value="">{uiText("请选择")}</option>{options.map(a=><option key={a} value={a}>{dailyAction(a,picked.daily)}{source.some(x=>x.action===a)?uiText(' · 已安排'):''}</option>)}</select></label>}
 {!options.length?<p>{uiText("没有可安排的办理动作")}</p>:choice.from&&choice.from<today?<p>{uiText("历史安排只读")}</p>:<>
 <label>{uiText("个人安排日期")}<input type="date" min={today} value={when} onChange={e=>setDate(e.target.value)}/></label><small>{uiText("调整安排不改变任务截止日期。")}</small>
 <div className="sc-actions">{choice.from!==today&&<button disabled={busy||!choice.action} onClick={()=>place(choice,today)}>{uiText("加入今日")}</button>}
 {choice.from&&<button disabled={busy||!choice.action} onClick={()=>place(choice,null)}>{uiText("移出安排")}</button>}</div>
 <button className="sx-main" disabled={busy||!choice.action||!when} onClick={()=>place(choice,when)}>{uiText("保存安排")}</button></>}
 </>}{warning&&<p role="alert">{uiLabel(warning)}</p>}</div></Sheet>}
 </div>
}
