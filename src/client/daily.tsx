import {uiText,uiLabel,locale,inEnglish} from './language.ts';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {MailDirectory} from '../shared/mail-contracts.ts';
import type {AssistantView} from '../shared/assistant.ts';
import {plannedAction,roundKey,actionName,type DailyFacts,sameAction,workDay,type DailyItem} from '../shared/daily.ts';
import {useHub} from './workspace-hub-state.ts';
import {usePreparation} from './preparation.tsx';
import {Icon} from './ui.tsx';
import {generation} from './workspace-generation.ts';
import './daily.css';

// Retain the original round title, including a disambiguating ID when present.
export function dailyAction(key:string,facts?:DailyFacts){
 const original=actionName(key,facts);
 if(!inEnglish())return original;
 const [action,ref,version]=key.split(':');
 const prefix=original.slice(0,-actionName(key).length);
 switch(action){
  case 'adopt':return 'Save brief using knowledge v'+version;
  case 'brief':return 'Save brief V'+ref;
  case 'send':return 'Hand off brief V'+ref;
  case 'feedback':return prefix+'Send feedback · deliverable v'+version;
  case 'accept':return prefix+'Approve deliverable v'+version;
  case 'answer':return 'Reply to original question';
  case 'follow':return 'Send follow-up';
  default:return uiText(original);
 }
}

export const DailyMailbox=createContext<MailDirectory|null>(null);
type Props={compact?:boolean;plan?:boolean;ids:string[];filter:string;path:string;navigate(path:string):void;
 read(task:string,action:string):void;reader?:HTMLElement|null;narrow?(question:string):boolean};
type Pointer={conversation:string;filter:string;path:string;date:string};
function pointer(key:string):Pointer|undefined{
 try{
  const p=JSON.parse(sessionStorage.getItem(key)??'null');
  if(p&&typeof p.conversation==='string'&&typeof p.filter==='string'&&typeof p.path==='string'&&
    /^\/(mail|tasks)(\?|$)/u.test(p.path)&&p.date===workDay())return p;
 }catch{/* No reliable return position. */}
}
export function useDay(){
 const [date,set]=useState(workDay);
 useEffect(()=>{
  const tick=()=>set(workDay());
  const timer=window.setInterval(tick,15000);window.addEventListener('focus',tick);
  return ()=>{clearInterval(timer);window.removeEventListener('focus',tick);};
 },[]);
 return date;
}
export function status(box:MailDirectory,row:DailyItem){
 const facts=box.threads.find(t=>t.task.item.id===row.task)?.daily;
 return facts?.completed.includes(row.action)?'已办理':facts?.choices.includes(row.action)?'待办理':'待复核';
}
export function dailyTaskPath(task:string,action:string){
 const round=roundKey(action);
 if(round)return '/tasks/'+task+'?tab=delivery&delivery='+round.replace(':','&version=');
 return '/tasks/'+task+(/^(send|answer|follow):/.test(action)?'?tab=dispatch':'?tab=brief');
}
export function NextToday({id,navigate}:{id:string;navigate(path:string):void}){
 const box=useContext(DailyMailbox),h=useHub(),date=useDay();
 const personal=h?.personal,items=personal?.days?.find(d=>d.date===date)?.items;
 if(!box||!h?.personalReady||personal?.actorId!==box.actor.id||personal?.workspaceId!==box.workspace.id||!items?.some(i=>i.task===id))return null;
 const pending=items.find(i=>i.task!==id&&status(box,i)==='待办理');
 return <div className="dw-bar">{uiText("今日安排 ")}{items.filter(i=>status(box,i)==='已办理').length}/{items.length}
  {pending&&<button className="text-link" onClick={()=>navigate(dailyTaskPath(pending.task,pending.action))}>{uiText("继续下一项")}</button>}
 </div>;
}
export function AddToday({id,compact}:{id:string;compact?:boolean}){
 const box=useContext(DailyMailbox),h=useHub(),[choosing,choose]=useState(false);
 const facts=box?.threads.find(t=>t.task.item.id===id)?.daily,choices=facts?.choices;
 if(!choices?.length||!h?.personalReady||h.personal?.actorId!==box?.actor.id||h.personal?.workspaceId!==box?.workspace.id)return null;
 const date=workDay(),items=h.personal?.days?.find(x=>x.date===date)?.items??[];
 if(compact){
  const added=items.filter(x=>x.task===id);
  if(added.length)return <div>{added.map(item=><button className="sx-option" key={item.action} disabled={h.personalBusy} onClick={()=>void h.edit({kind:'daily',date,item,move:'remove'})}>{uiText("移出今日")}{added.length>1?' · '+dailyAction(item.action,facts):''}</button>)}</div>;
  if(choices.length===1)return <button className="sx-option" disabled={h.personalBusy} onClick={()=>void h.edit({kind:'daily',date,add:[{task:id,action:choices[0]!}]})}>{uiText("加入今日")}</button>;
 }
 return <div className="dw-add"><button className="text-link small" aria-expanded={choosing} onClick={()=>choose(!choosing)}>{uiText("加入今日")}</button>
 {choosing&&choices.map(action=>{
  const item={task:id,action},added=items.some(x=>sameAction(x,item));
  return <button className="btn secondary small" key={action} disabled={added||h.personalBusy}
   onClick={async()=>{if(await h.edit({kind:'daily',date,add:[item]}))choose(false);}}>{dailyAction(action,facts)}{added?uiText(' · 已加入'):''}</button>;
 })}</div>;
}
export function DailyBar(props:Props){
 const box=useContext(DailyMailbox),h=useHub();
 if(!box||!h?.personalReady||h.personal?.workspaceId!==box.workspace.id||h.personal.actorId!==box.actor.id)return null;
 return <Work key={box.workspace.id+box.actor.id} {...props} box={box}/>;
}
function Work({compact,plan,box,ids,filter,path,navigate,read,reader,narrow}:Props&{box:MailDirectory}){
 const w=box.workspace.id,a=box.actor.id,h=useHub()!,date=useDay();
 const key=['aurora.daily',generation,w,a,reader===undefined?'tasks':'mail'].join('.');
 const [last,save]=useState(()=>pointer(key)),[mode,open]=useState<'closed'|'ask'|'plan'|'report'>('closed');
 const [view,show]=useState<AssistantView>(),[question,set]=useState(''),[notice,say]=useState('');
 const ai=usePreparation(w,a,mode==='report');
 const days=h.personal?.days??[],items=days.find(x=>x.date===date)?.items??[];
 const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);
 const carry=days.find(x=>x.date===workDay(yesterday))?.items.filter(x=>status(box,x)==='待办理'&&!items.some(i=>sameAction(i,x))&&
  (!plannedAction(x.action)||!days.some(d=>d.date>date&&d.items.some(i=>sameAction(i,x)))&&
   !h.personal?.removedPlans?.some(i=>sameAction(i,x))))??[];
 const done=items.filter(x=>status(box,x)==='已办理').length;
 const pending=items.filter(x=>status(box,x)==='待办理');
 const row=(id:string)=>box.threads.find(t=>t.task.item.id===id);
 const scope=ids.slice(0,200).map(id=>'task:'+id);
 const signature=JSON.stringify([filter,date,ids.map(id=>[id,row(id)?.task.item.revision])]);
 const live=useRef(signature);live.current=signature;
 const changed=last&&(last.filter!==filter||last.date!==date);
 const [verified,verify]=useState('');
 const visible=mode==='report'&&last&&!changed&&view?.thread.conversation===last.conversation&&verified===signature&&
  ai.policy?.valid&&ai.policy.state==='active'&&!view.stale;
 const turn=visible?view?.turns.at(-1):undefined;
 const valid=turn?.state==='done'&&!turn.error&&turn.range===view?.range;
 const suggestions=valid?turn.daily??[]:[];
 const [skip,exclude]=useState<string[]>([]);
 useEffect(()=>exclude([]),[turn?.operationId]);
 const chosen=suggestions.filter(x=>!skip.includes(x.task+':'+x.action));
 const advice=valid?view?.exchanges.find(x=>x.operationId===turn.operationId)?.answer:'';
 const [restore,back]=useState('');
 useEffect(()=>{
  if(!last||changed||mode!=='report'||ai.loading){verify('');return;}
  let active=true,revision=0;
  function reload(){
   const attempt=++revision;
   verify('');
   void ai.api.request(last!.conversation).then(v=>{
    if(!active||attempt!==revision)return;
    if(v.thread.target.part!=='daily'||JSON.stringify(v.thread.scope.include)!==JSON.stringify(scope)){
     say('原范围内的任务已变化，请重新梳理。');return;
    }
    show(v);verify(signature);
   },()=>{if(active)say('暂时无法核实原建议，请稍后再试。');});
  }
  reload();window.addEventListener('focus',reload);
  return ()=>{active=false;window.removeEventListener('focus',reload);};
 },[last,signature,mode,ai.loading,ai.policy?.epoch]);
 function run(input:string,again=false){
  if(!ids.length||ai.loading)return;
  if(narrow?.(input)){open('closed');set('');return;}
  const previous=again&&valid?view?.thread:undefined;
  open('report');say('');verify('');
  void ai.start({topic:previous?.target??{kind:'workspace',object:w,part:'daily',version:1,record:crypto.randomUUID()},
   resume:previous?.conversation,...(previous?{}:{include:scope}),question:input||'梳理当前任务，说明优先顺序、影响和下一步。',
   current:()=>live.current===signature&&workDay()===date,
   complete:({view:v})=>{
    const p={conversation:v.thread.conversation,date,filter,path};
    show(v);verify(signature);save(p);set('');
    try{sessionStorage.setItem(key,JSON.stringify(p));}catch{say('本页可查看，重开后请核对原记录。');}
   }});
 }
 function handle(task:string,action=''){
  back(path);open('closed');read(task,action);
 }
 async function adopt(list:DailyItem[]){
  if(!view||!valid||!turn)return;
  try{
   const current=await ai.api.request(view.thread.conversation),last=current.turns.at(-1);
   if(live.current!==signature||current.stale||current.range!==view.range||last?.state!=='done'||last.error||
    last.operationId!==turn.operationId||!list.every(x=>last.daily?.some(i=>sameAction(i,x))))throw Error('Changed');
   await add(list);
  }catch{verify('');say('授权或原工作已变化，请重新核对。');}
 }
 async function add(list:DailyItem[]){
  const exact=list.map(({task,action})=>({task,action}));
  if(!exact.length||exact.some(x=>status(box,x)!=='待办理')||!await h.edit({kind:'daily',date,add:exact})){
   say('工作已变化或安排无法保存，请核对原单。');return;
  }
  say('');open('plan');
 }
 const button=compact?<>{plan&&!!(items.length||carry.length)&&<button className="text-link sx-adjust" aria-label={carry.length?uiText('昨日未办 ')+carry.length:uiText('调整安排')} onClick={()=>open('plan')}><Icon name="list" size={18}/><span>{carry.length?uiText('昨日未办 ')+carry.length:uiText('调整安排')}</span></button>}{ids.length>=2&&<button className="sx-icon sx-spark" title={uiText("梳理工作")} aria-label={uiText("梳理工作")} disabled={!ids.length||ai.loading} onClick={()=>{open('ask');set('')}}>✧</button>}</>:<div className="dw-bar">
  <button aria-label={uiText("梳理工作")} className="dw-trigger" disabled={!ids.length||ai.loading} onClick={()=>run('')}>{uiText("✧ 梳理工作")}</button>
  <button aria-label={uiText("先说梳理条件")} className="text-link" disabled={!ids.length||ai.loading} onClick={()=>{open('ask');set('');}}>⌄</button>
  {last&&<button className="text-link small" onClick={()=>open('report')}>{restore?uiText('返回梳理'):uiText('上次梳理')}</button>}
  {!!(items.length||carry.length)&&<button className="text-link small" onClick={()=>open('plan')}>{items.length?uiText('今日安排 ')+done+'/'+items.length:uiText('昨日未办 ')+carry.length}</button>}
 </div>;
 const ask=<form className="dw-input" onSubmit={e=>{e.preventDefault();if(question.trim())run(question.trim(),mode==='report');}}>
  <input aria-label={uiText("梳理要求")} placeholder={uiText("上午只有一小时，先办两件")} value={question} onChange={e=>set(e.target.value)}/>
  <button className="btn primary small" disabled={ai.loading||!question.trim()}>{mode==='ask'?uiText('开始梳理'):uiText('追问')}</button>
 </form>;
 function card(item:DailyItem,i:number,reason?:string){
  const t=row(item.task)?.task,state=status(box,item);
  return <article key={item.task+item.action} className="dw-row">
   {compact&&mode==='report'?<input type="checkbox" aria-label={uiText('安排 ')+t?.item.name} checked={chosen.some(x=>sameAction(x,item))}
    onChange={e=>{const key=item.task+':'+item.action;exclude(e.target.checked?skip.filter(k=>k!==key):[...skip,key])}}/>:
    <span>{String(i+1).padStart(2,'0')}</span>}<div>
    <strong>{t?.item.name??uiText('原任务不可读')} · {dailyAction(item.action,row(item.task)?.daily)}</strong>
    <small>{t?.parent.state==='ready'?t.parent.item.name+' · ':''}{t?.item.code} · {uiLabel(state)}</small>
    {reason&&<p>{reason}</p>}
    <div className="dw-bar">{mode==='plan'?<>
     {i>0&&<button className="text-link" disabled={h.personalBusy} onClick={()=>void h.edit({kind:'daily',date,item,move:'up'})}>{uiText("提前")}</button>}
     <button className="text-link" disabled={h.personalBusy} onClick={()=>void h.edit({kind:'daily',date,item,move:'remove'})}>{uiText("移出今日")}</button>
    </>:<button className="text-link" disabled={h.personalBusy||state!=='待办理'} onClick={()=>void adopt([item])}>{uiText("加入今日")}</button>}
    {t&&<button className="text-link" onClick={()=>handle(item.task,item.action)}>{uiText("查看原任务 ›")}</button>}</div>
   </div></article>;
 }
 const panel=mode==='closed'?null:<section className="dw-panel" aria-label={uiText("每日工作")}>
  <button className="text-link" disabled={ai.loading} onClick={()=>{open('closed');set('');say('');if(restore){navigate(restore);back('');}}} aria-label={uiText("返回阅读")}>{uiText("← 返回阅读")}</button>
  {mode==='plan'?<div className="card card-body">
   <h2>{uiText("今日安排　")}{items.length?done+'/'+items.length+uiText(' 已办理'):uiText('今天还未安排')}</h2>
   <p className="muted">{uiText("只记录本人选定的动作，不改变任务优先级或期限。")}</p>
   {items.map((x,i)=>card(x,i))}
   {pending[0]&&<button className="btn primary" onClick={()=>handle(pending[0]!.task,pending[0]!.action)}>{done?uiText('继续下一项'):uiText('继续办理')}</button>}
   {carry.map(x=><p key={x.task+x.action}>{uiText("昨日未办 · ")}{row(x.task)?.task.item.name} · {dailyAction(x.action,row(x.task)?.daily)}　<button className="text-link" disabled={h.personalBusy} onClick={()=>void add([x])}>{uiText("带入今天")}</button></p>)}
  </div>:mode==='ask'?<><h2>{uiText("先说说今天的条件")}</h2>{ask}<button className="text-link" onClick={()=>open('closed')}>{uiText("取消")}</button></>:<>
  {changed&&!ai.loading?<p className="callout">{uiText("范围已变化，原建议已收起。")}{last.date===date&&<button className="text-link" onClick={()=>{back(path);navigate(last.path);}}>{uiText("回看原范围")}</button>}</p>:
   valid&&view?<><h2>{suggestions.length?uiText('建议先处理 ')+suggestions.length+uiText(' 件事'):uiText('当前工作')}</h2>
    <details><summary>{uiText("依据与范围 · ")}{ids.length}{uiText(" 项任务 · 本地记录截至 ")}{new Date(turn.startedAt).toLocaleString(locale())}</summary>
    {ids.map(id=><p key={id}>{row(id)?.task.item.code} · {turn.sources.some(s=>s.key==='task:'+id&&s.level==='summary')?uiText('已读取'):view.authorized.includes('task:'+id)?uiText('未读详情'):uiText('未覆盖')}</p>)}</details>
    <p className="wp-answer">{advice}</p>
    <div className="card card-body">{suggestions.map((x,i)=>card(x,i,x.reason))}
     <details><summary>{uiText("其余工作")}</summary>{ids.filter(id=>!suggestions.some(x=>x.task===id)).map(id=><p key={id}><button className="text-link" onClick={()=>handle(id)}>{row(id)?.task.item.name} · {row(id)?.task.item.code}</button></p>)}</details>
    </div>
    {ask}{!!suggestions.length&&<button className="btn primary" disabled={h.personalBusy||ai.loading||!chosen.length} onClick={()=>void adopt(chosen)}>{uiText("按这个安排")}</button>}
   </>:last&&!ai.loading&&<p>{uiText("正在核对或原建议已失效，请核对来源与授权。")}</p>}
   {ids.length>200&&<p>{uiText("本轮只覆盖前 200 项，请缩小筛选。")}</p>}
   {!valid&&!ai.loading&&<button className="text-link" disabled={!ids.length} onClick={()=>run('')}>{uiText("按当前筛选重新梳理")}</button>}
  </>}
  {notice&&<p role="status">{uiLabel(notice)}</p>}{ai.control}
 </section>;
 return <>{button}{reader?createPortal(panel,reader):panel}</>;
}
