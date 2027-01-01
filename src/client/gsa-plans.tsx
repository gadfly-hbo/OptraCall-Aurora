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

type Props={w:string;actor:string;caseId:string;task?:string;go(path:string):void;editable?:boolean;clean?:boolean;revision?:number};
function TaskDuty({w,actor,caseId,task,editable,clean,revision}:Props&{task:string}){
 const [version,refresh]=useState(0),[busy,lock]=useState(false),[notice,say]=useState('');
 const [edit,show]=useState<{key:string;prepare:boolean;self:boolean;person:string}|null>(null);
 const api=assistantClient(w,actor);
 const result=useProjection([w,actor,task,caseId,revision,version].join('/'),()=>api.duty(caseId,task));
 const item=result?.item;
 const canEdit=!!item?.canChange&&editable,canPrepare=!!item?.canPrepare&&clean&&canEdit;
 const stale=edit&&(item?.key!==edit.key||!canEdit||edit.prepare&&!canPrepare);
 async function save(){
  if(!edit||busy||stale)return;
  lock(true);say('');
  const operationId=crypto.randomUUID();
  const change={operationId,key:edit.key,kind:edit.prepare?'prepare' as const:'assign' as const,
   mode:edit.self?'self' as const:'handoff' as const,recipient:edit.self?'':edit.person.trim()};
  try{
   const saved=await api.duty(caseId,task,change);
   if(saved.last!==operationId)throw Error();
  }catch{
   try{
    if((await api.duty(caseId,task)).last!==operationId)say(t('未核实变更，请核对当前分工。'));
   }catch{say(t('结果待核，请重新读取。'))}
  }finally{lock(false);show(null);refresh(v=>v+1)}
 }
 if(!item)return result?<p>{t('分工暂不可核')}</p>:null;
 return <div className="gp-duty">
 <strong>{item.mode==='self'?t('本人自做'):item.mode==='handoff'?t('拟外发')+' · '+(item.recipient||t('待指定')):t('分工待定')}</strong>
 {canEdit&&!edit&&<button className="text-link" onClick={()=>show({key:item.key,prepare:false,self:item.mode==='handoff',person:''})}>{t('改分工')}</button>}
 {canPrepare&&!edit&&<button className="text-link" onClick={()=>show({key:item.key,prepare:true,self:false,person:item.recipient})}>{t('核对交接准备')}</button>}
 {item.prepared&&<span>{t('准备已核，尚未交接')} · V{item.version}</span>}
 {!item.canChange&&<small>{t('请按原办理记录继续')}</small>}
 {canEdit&&!canPrepare&&!item.prepared&&item.mode==='handoff'&&<small>{t('先核对并保存正式说明书')}</small>}
 {edit&&!stale&&<div className="gp-paper">
 {edit.prepare?<p>{t('正式说明书')} V{item.version} · {t('仅核正文，不附材料。记录准备不会发送。')}</p>:
 <label>{t('办理方式')} <select disabled={busy} value={edit.self?'self':'handoff'} onChange={e=>show({...edit,self:e.target.value==='self'})}>
 <option value="self">{t('自做')}</option><option value="handoff">{t('拟外发')}</option></select></label>}
 {!edit.self&&<label>{t('拟接收人')} <input disabled={busy} maxLength={200} value={edit.person} onChange={e=>show({...edit,person:e.target.value})}/></label>}
 <button disabled={busy||!edit.self&&!edit.person.trim()} className="sx-main" onClick={()=>void save()}>{t(edit.prepare?'记为已准备':'保存分工')}</button>
 </div>}
 {stale&&<small>{t('基准已变，请重新核对。')}</small>}
 {edit&&<button disabled={busy} className="text-link" onClick={()=>show(null)}>{t('取消')}</button>}
 {notice&&<span role="status">{notice}</span>}
 </div>;
}
export function PlanHistory(props:Props){
 const {w,actor,caseId,task,go}=props;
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
 {task&&<TaskDuty {...props} task={task}/>}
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
