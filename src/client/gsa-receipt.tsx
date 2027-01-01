import {reconcile,takeInitialApply,type ScheduleRow} from './gsa-calendar.ts';
import {useEffect,useRef,useState} from 'react';
import type {Submission} from '../shared/gsa.ts';
import {assistantClient} from './assistant-api.ts';
import {uiText as t} from './language.ts';

const effects={new:'新建任务',reuse:'复用任务',reference:'只读参考'};
export function CaseReceipt({w,actor,id,go,names,planned}:{planned():void;w:string;actor:string;id:string;go(path:string):void;names:Map<string,string>}){
 const [value,set]=useState<Submission&{initial:boolean}>(),[failed,fail]=useState(false),[attempt,retry]=useState(0);
 useEffect(()=>{
  let live=true;
  const ref=window.history.state?.gsaReceipt;
  const api=assistantClient(w,actor),exact=ref?.caseId===id&&!!ref.draftId&&!!ref.operationId;
  // Claim the one-time operation before any asynchronous read.
  // A failed lookup, retry, restored entry or abandoned view cannot inherit the claim.
  const initial=takeInitialApply(exact?ref.operationId:'');
  const read=exact?api.submission(ref.draftId,ref.operationId):api.submission('','',id);
  void read.then(v=>{
   if(live){
    const saved=v.state==='committed'&&v.caseId===id?v:undefined;
    fail(exact&&!saved);set(saved?{...saved,initial}:undefined);if(saved)planned();
   }
  },()=>{if(live){set(undefined);fail(true)}});
  return ()=>{live=false};
 },[w,actor,id,attempt]);
 if(failed)return <button className="text-link" onClick={()=>retry(attempt+1)}>{t('查询原回执')}</button>;
 if(!value||value.caseId!==id)return null;
 const tasks=value.bindings.filter(n=>n.kind==='action'),count=(s:string)=>tasks.filter(n=>n.effect===s).length;
 const next=tasks.find(n=>n.effect==='new'&&names.has(n.id))??tasks.find(n=>n.effect==='reuse'&&names.has(n.id));
 return <section className="gi-receipt">
 <div role="status"><strong>{t('已提交到 Case')}</strong> · V{value.version} · {t('新增')} {count('new')} · {t('复用')} {count('reuse')} · {t('只读参考')} {count('reference')} · {t('提交时未交接')}</div>
 {!!value.intents.length&&<ScheduleReceipt key={value.operationId} w={w} actor={actor} value={value}/>}
 <div className="gi-next">
 {next&&<button className="text-link" title={names.get(next.id)} onClick={()=>go('/tasks/'+next.id)}>{t('去任务办理')}</button>}
 <button className="text-link" onClick={()=>go('/?view=calendar')}>{t('查看日历')}</button></div>
 <details><summary>{t('查看行动去向')}</summary>
 <ol>{tasks.map(n=><li key={n.nodeId}>{names.has(n.id)?<button className="text-link" onClick={()=>go('/tasks/'+n.id)}>{names.get(n.id)}</button>:t('暂不可读')} · {t(effects[n.effect])}</li>)}</ol>
 <small>{t('操作号')} · {value.operationId}</small></details></section>;
}

const states={placed:'已安排',unknown:'本机待核',missing:'待恢复',removed:'已移出',expired:'日期已过',done:'已办'};
function ScheduleReceipt({w,actor,value}:{w:string;actor:string;value:Submission&{initial:boolean}}){
 const [rows,set]=useState<ScheduleRow[]>(),busy=useRef(false);
 const tasks=value.bindings.filter(n=>n.kind==='action');
 async function check(how:'enter'|'read'|'repair'){
  if(busy.current)return;
  busy.current=true;
  try{set(await reconcile(w,actor,value,how))}
  catch{set(value.intents.map(i=>({action:'',day:i.day,state:'unknown'})))}
  finally{busy.current=false}
 }
 useEffect(()=>{
  const read=()=>{if(!document.hidden)void check('read')};
  const changed=(e:StorageEvent)=>{if(!e.key||e.key.startsWith('aurora.wh.personal:'))read()};
  void check(value.initial?'enter':'read');
  window.addEventListener('focus',read);
  window.addEventListener('storage',changed);
  document.addEventListener('visibilitychange',read);
  return ()=>{
   window.removeEventListener('focus',read);
   window.removeEventListener('storage',changed);
   document.removeEventListener('visibilitychange',read);
  };
 },[w,actor,value.operationId]);
 if(!rows)return <div role="status">{t('正在核对本人安排')}</div>;
 const placed=rows.filter(x=>x.state==='placed').length,missing=rows.filter(x=>x.state==='missing').length;
 return <div role="status">
 {!!placed&&<span>{t('已安排')} {placed} {t('项')}</span>}
 {!!missing&&<> <span>{missing} {t('项安排待恢复')}</span> <button className="text-link" onClick={()=>void check('repair')}>{t('只补缺项')}</button></>}
 {rows.some(x=>x.state==='unknown')&&<button className="text-link" onClick={()=>void check('read')}>{t('重新核对本机安排')}</button>}
 <div>{value.intents.map((i,j)=>{
  const row=rows[j]!;
  return 'A'+(tasks.findIndex(n=>n.nodeId===i.nodeId)+1)+' '+row.day+' '+t(i.action==='self'?'自做':'准备交接')+(row.state==='placed'?'':' · '+t(states[row.state]));
 }).join(' · ')}</div></div>;
}
