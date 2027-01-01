import {useContext,useEffect,useState} from 'react';
import {assistantClient} from './assistant-api.ts';
import {uiText as t} from './language.ts';
import {TaskVisible,useLinkChanges} from './link-changes.ts';
import type {FormalNode} from '../shared/gsa.ts';
import './gsa-plans.css';

// Historical text is fetched only on request, never cached in browser storage.
function useProjection<T>(key:string,load:()=>Promise<T>){
 const visible=useContext(TaskVisible);
 if(!visible)key='';
 const [value,set]=useState<{key:string;item?:T}>(),[version,refresh]=useState(0);
 function reset(){set(undefined);refresh(n=>n+1)}
 useLinkChanges(!!key,what=>{if(['work','access','ready','lost'].includes(what))reset()});
 useEffect(()=>{
  if(!key){set(undefined);return}
  let live=true,running=false;
  async function read(){
   if(!live||running)return;
   if(document.hidden){set(undefined);return}
   running=true;
   try{const item=await load();if(live)set({key,item})}
   catch{if(live)set({key})}
   finally{running=false}
  }
  void read();
  const timer=window.setInterval(()=>void read(),3000);
  document.addEventListener('visibilitychange',reset);
  return ()=>{live=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',reset)};
 },[key,version]);
 return value?.key===key?value:null;
}
export function useModes(w:string,a:string,enabled:boolean){
 return useProjection(enabled?w+a:'',()=>assistantClient(w,a).modes());
}
const effect={new:'新增',reuse:'复用',reference:'只读参考'};
const status:Record<string,string>={active:'有效',retired:'已停用',draft:'草稿',ready:'待办理',queued:'已排队',running:'办理中',
 review:'待验收',changes:'待修改',done:'已完成',terminated:'已终止'};
function Original({n,all}:{n:FormalNode;all:FormalNode[]}){
 const label=n.kind==='goal'?'G':(n.kind==='action'?'A':'S')+(all.filter(x=>x.kind===n.kind).indexOf(n)+1);
 const c=n.current;
 return <div className="gp-row"><div>
 <b>{label} · {n.title}</b> · {t(effect[n.effect])}
 {n.kind!=='action'?' V'+n.version:n.version?' · '+t('说明书')+' V'+n.version:''}
 {n.basis&&<p>{n.basis}</p>}
 {n.mode&&<p><strong>{t(n.mode==='self'?'自做':'拟外发')}</strong> · {n.recipient||n.assignee}</p>}
 {n.day&&<p>{t('本人安排')} · {n.day}</p>}
 {n.due&&<p>{t('截止')} · {n.due}</p>}
 {n.condition&&<p>{n.condition}</p>}
 {!!n.dependencies.length&&<p>{t('前提行动')} · {n.dependencies.map(k=>'A'+(all.filter(x=>x.kind==='action').findIndex(x=>x.nodeId===k)+1)).join('、')}</p>}
 </div><div>{c?<><b>{c.title}</b> {n.kind==='action'?'r':'V'}{c.version}
 {c.status&&<p>{t(status[c.status]??c.status)}</p>}{c.due&&<p>{t('截止')} · {c.due}</p>}</>:t('暂不可读')}</div></div>;
}

type Props={w:string;actor:string;caseId:string;task?:string;go(path:string):void};
export function PlanHistory({w,actor,caseId,task,go}:Props){
 const [created,mark]=useState('');
 useEffect(()=>{
  if(!task)return;
  let live=true;
  void assistantClient(w,actor).origin(caseId,task).then(id=>{if(live)mark(id)},()=>{});
  return ()=>{live=false};
 },[w,actor,caseId,task]);
 const [open,expand]=useState(false),[choice,select]=useState(''),[talk,display]=useState('');
 const result=useProjection(open?w+actor+caseId+talk:'',()=>assistantClient(w,actor).plans(caseId,talk));
 const plans=result?.item?.items??[],row=task?plans.find(d=>d.nodes.some(n=>n.kind==='action'&&n.effect==='new'&&n.id===task)):
  choice?plans.find(d=>d.id===choice):plans[0];
 const nodes=row?.nodes??[];
 if(task&&created!==task)return null;
 return <section className="gp-history">
 <button className="text-link" aria-expanded={open} onClick={()=>{expand(!open);display('');select('')}}>{t(task?'任务来源':'查看确认方案')}</button>
 {open&&<div className="gp-paper">
 {!result?<p role="status">{t('正在读取…')}</p>:<>
 {(!result.item||result.item.restricted||!row)&&<p role="status">{t('原依据待核，暂不显示受限内容。')}</p>}
 {!task&&plans.length>1&&<div className="gp-pick">{plans.map(p=><button key={p.id} aria-pressed={row===p}
  onClick={()=>{display('');select(p.id)}}>V{p.version}</button>)}</div>}
 {row&&<>
 <p><b>{row.caseName} · V{row.version}</b> · {new Date(row.at).toLocaleString(document.documentElement.lang||'zh-CN')}</p>
 <div className="gp-row gp-key"><strong>{t('当时确认')}</strong><strong>{t('当前状态')}</strong></div>
 {nodes.filter(n=>!task||n.id===task).map(n=><Original key={n.nodeId} n={n} all={nodes}/>)}
 {!task&&<>
 {row.constraints.map((x,i)=><p key={i}>{x}</p>)}
 {row.questions.map((x,i)=><p key={i}>{t('待定')} · {x}</p>)}
 {row.sources.length>0&&<details><summary>{t('当时依据')}</summary>{row.sources.map((s,i)=>
  <p key={i}>{s.link?<button className="text-link" onClick={()=>go(s.link)}>{s.title}</button>:s.title}</p>)}</details>}
 <button className="text-link" aria-expanded={!!talk} onClick={()=>display(talk?'':row.id)}>{t('本人讨论')}</button>
 {row.discussion?.map((x,i)=><div key={i}><p className="gp-own">{x.question}</p><p>{x.answer}</p></div>)}
 </>}
 </>}
 </>}
 </div>}
 </section>;
}
