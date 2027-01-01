import {useEffect,useState} from 'react';
import type {Submission} from '../shared/gsa.ts';
import {assistantClient} from './assistant-api.ts';
import {uiText as t} from './language.ts';

const effects={new:'新建任务',reuse:'复用任务',reference:'只读参考'};
export function CaseReceipt({w,actor,id,go,names,planned}:{planned():void;w:string;actor:string;id:string;go(path:string):void;names:Map<string,string>}){
 const [value,set]=useState<Submission>(),[failed,fail]=useState(false),[attempt,retry]=useState(0);
 useEffect(()=>{
  let live=true;
  const ref=window.history.state?.gsaReceipt;
  const api=assistantClient(w,actor),exact=ref?.caseId===id&&!!ref.draftId&&!!ref.operationId;
  const read=exact?api.submission(ref.draftId,ref.operationId):api.submission('','',id);
  void read.then(v=>{
   if(live){
    const saved=v.state==='committed'&&v.caseId===id?v:undefined;
    fail(exact&&!saved);set(saved);if(saved)planned();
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
 {!!value.intents.length&&<div>{t('待安排')} {value.intents.length} · {value.intents.map(i=>
  'A'+(tasks.findIndex(n=>n.nodeId===i.nodeId)+1)+' '+i.day+' '+t(i.action==='self'?'自做':'准备交接')).join(' · ')}</div>}
 <div className="gi-next">
 {next&&<button className="text-link" title={names.get(next.id)} onClick={()=>go('/tasks/'+next.id)}>{t('去任务办理')}</button>}
 <button className="text-link" onClick={()=>go('/?view=calendar')}>{t('查看日历')}</button></div>
 <details><summary>{t('查看行动去向')}</summary>
 <ol>{tasks.map(n=><li key={n.nodeId}>{names.has(n.id)?<button className="text-link" onClick={()=>go('/tasks/'+n.id)}>{names.get(n.id)}</button>:t('暂不可读')} · {t(effects[n.effect])}</li>)}</ol>
 <small>{t('操作号')} · {value.operationId}</small></details></section>;
}
