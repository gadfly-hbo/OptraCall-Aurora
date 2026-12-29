import {useEffect,useState} from 'react';
import {assistantClient} from './assistant-api.ts';
import {usePolicy} from './assistant-policy.tsx';
import type {DecisionHelp} from '../shared/assistant.ts';
import {inEnglish} from './language.ts';
const label=(zh:string,en:string)=>inEnglish()?en:zh;

export const memoryDeletionNotice=()=>label(
 '这条经验和直接或间接依赖它的个人记忆都将删除，无法恢复。原件、正式知识、历史交接和必要回执保留。外部已读内容无法收回，其他副本清理情况未知。默认阻止从同一来源重新学习。',
 'This permanently deletes this insight and all personal memories that depend on it, directly or indirectly. Originals, formal knowledge, past handoffs and required receipts remain. Content already read elsewhere cannot be recalled. Other copies are unverified. Relearning from the same source is blocked by default.'
);

export function Continuity({state}:{state:ReturnType<typeof usePolicy>}){
 const p=state.policy!,c=p.continuity;
 const [risk,optIn]=useState(c?.risk??false);
 const [review,delegate]=useState(c?.review??false);
 const [limit,edit]=useState(''),[consent,agree]=useState(false);
 if(!p.processorKey||!p.modelRevision||!p.discovery||!(p.state==='off'||p.state==='active'&&p.grant?.memory&&p.valid))
  return c?<button className="text-link" onClick={()=>void state.save({type:'endContinuity'})}>{label('停止后台学习','Stop background learning')}</button>:null;
 const requests=Number(limit||0);
 return <section className="td-learning"><h3>{label('业务学习','Business learning')}</h3>
 {!p.grant&&<label><input type="checkbox" checked={consent} onChange={e=>agree(e.target.checked)}/>{label('允许当前模型处理本空间现有及后续业务资料，保留本人业务经验并跨工作使用','Allow this model to use current and future workspace business records and reuse personal insights across tasks')}</label>}
 <p className="sx-muted">{label('按范围提供相关片段，经验保存在本机。可暂停或撤销，不自动转为正式知识。','Selected content goes to the configured model. Insights stay local and private. Pause or revoke at any time.')}</p>
 <label>{label('后台学习上限（次）','Background request limit ')}<input type="number" min={0} max={1000} value={limit} placeholder="0" onChange={e=>edit(e.target.value)}/></label>
 <p className="sx-muted">{label('0 关闭学习。仅随业务变化使用，续调与重试均计次，不占交付核对额度。','0 disables learning. Includes continuations and retries. Delivery checks are separate.')}</p>
 <label><input type="checkbox" checked={review} onChange={e=>delegate(e.target.checked)}/>{label('已开启自动核对时，同时学习有用的业务经验','Learn from reviewed material during enabled automatic checks')}</label>
 <small>{label('只用本轮核对的原件，不单独发起核对。','Only the original being checked. Does not start another review.')}</small>
 <label><input type="checkbox" checked={risk} onChange={e=>optIn(e.target.checked)}/>{label('在工作台提醒临近且可能造成重大损失的依据变化','Show imminent material risks in the workspace')}</label>
 <small>{label('仅在授权内判断，使用后台学习额度。不发送到外部。','Uses the background allowance. No external notifications.')}</small>
 {c&&<p>{label('后台剩余请求 ','Background requests left ')}{c.requests}　<button className="text-link" onClick={()=>void state.save({type:'endContinuity'})}>{label('停止使用','Stop')}</button></p>}
 <button className="sx-main" disabled={(!p.grant&&!consent)||!!c?.pending&&!c.pendingTo||!Number.isSafeInteger(requests)||requests<0||requests>1000||!requests&&!review&&!(c?.requests&&!limit)||!!c&&!limit&&review===!!c.review&&risk===!!c.risk}
 onClick={()=>void state.save({type:'continuity',workspace:consent,risk,review,keepBudget:!!c&&!limit,requests:limit?requests:c?.requests??0,assist:false,modelRevision:p.modelRevision!,processorKey:p.processorKey!}).then(x=>{if(x)edit('')})}>
 {c?label('替换限额与范围','Replace scope and limit'):label('保存范围','Save scope')}</button></section>
}
export function TaskHelp({w,actor,id,revision,notice}:{w:string;actor:string;id:string;revision:number;notice?:string}){
 const [data,set]=useState<{items?:DecisionHelp[];risk?:{stamp:string;evidence:string}}>();
 const risk=data?.risk;
 const [deleting,confirm]=useState<string>();
 const [allow,relearn]=useState(false);
 const [receipt,notify]=useState('');
 const [draft,edit]=useState<{key:string;value:string}>();
 const [busy,wait]=useState(false);
 const state=usePolicy(w,actor,false);
 const [readFailed,failRead]=useState(false);
 const error=readFailed?label('未能核实使用范围，操作未提交。','Scope unavailable. No change submitted.'):state.error;
 async function submit(change:Parameters<typeof state.save>[0]){
  wait(true);notify('');failRead(false);
  try{
   const current=await state.refresh().catch(()=>{
    // No write was sent. Drop stale evidence and recheck only the current read scope.
    failRead(true);set(undefined);
    window.dispatchEvent(new Event('aurora-policy'));
   });
   if(current)return await state.save(change,'',current);
  }finally{wait(false);}
 }
 async function decide(change:Extract<import('../shared/assistant.ts').PolicyChange,{type:'omitOnce'|'riskResponse'}>){
  if(await submit(change)){
    notify(change.type==='omitOnce'?(change.omit?label('仅排除本任务下一次求助及其续调','Excluded for the next request and its continuations'):label('已取消排除','Exclusion cancelled')):
     change.state==='known'?label('已知悉，仍需处理','Acknowledged, still open'):change.state==='later'?label('已暂缓，本次不再突出','Deferred'):label('已处理','Resolved'));
  }
 }
 async function control(key:string,action:'stop'|'correct'|'delete',qualification=''){
  if(await submit({type:'memory',key,action,qualification,...(action==='delete'?{relearn:allow?'allow' as const:'block' as const}:{})})){
    edit(undefined);confirm(undefined);relearn(false);
    notify(action==='delete'?(allow?label('已删除，允许重新学习','Deleted. Relearning allowed.'):label('已删除，阻止同源重学','Deleted. Relearning blocked.')):action==='stop'?label('已停用','Stopped'):label('已更正','Corrected'));
  }
 }
 useEffect(()=>{
  const api=assistantClient(w,actor);
  let seq=0;
  function check(){
   const n=++seq;set(undefined);
   if(document.hidden)return;
   void api.taskHelp(id,revision).then(x=>{if(seq===n)set(x)},()=>{});
  }
  let watch:AbortController|undefined;
  function subscribe(){
   watch?.abort();
   seq++;set(undefined);
   if(document.hidden)return;
   const current=watch=new AbortController();
   void api.watchTasks(current.signal,check).catch(()=>{}).finally(()=>{
    if(!current.signal.aborted){seq++;set(undefined);watch=undefined;}
   });
  }
  const focus=()=>watch?check():subscribe();
  const channel=new BroadcastChannel('aurora-policy-'+w+'-'+actor);
  channel.onmessage=subscribe;
  window.addEventListener('aurora-policy',subscribe);window.addEventListener('focus',focus);window.addEventListener('online',subscribe);
  document.addEventListener('visibilitychange',subscribe);subscribe();
  return ()=>{seq++;watch?.abort();channel.close();window.removeEventListener('aurora-policy',subscribe);window.removeEventListener('focus',focus);window.removeEventListener('online',subscribe);document.removeEventListener('visibilitychange',subscribe)};
 },[w,actor,id,revision]);
 if((notice||!data?.items?.length)&&!risk)return error?<small role="alert">{error}</small>:receipt?<small role="status">{receipt}</small>:null;

 return <section className={risk?"td-memory td-risk":"td-memory"}>
 {receipt&&<small role="status">{receipt}</small>}
 {risk&&<div role="status"><b>{notice&&notice+' · '}{label('在办任务的依据已变化','Basis changed')}</b><p>{risk.evidence}</p>
 {(['known','later','resolved'] as const).map((s,i)=><button key={s} type="button" disabled={busy} onClick={()=>void decide({type:'riskResponse',task:id,stamp:risk.stamp,state:s})}>{[label('知道了','Acknowledge'),label('暂缓','Later'),label('已处理','Resolved')][i]}</button>)}</div>}
 {!notice&&!!data?.items?.length&&<details><summary>{label('依据与使用范围','Evidence and scope')}</summary>
 {data.items.map(help=>{
 const current=draft?.key===help.key?draft.value:undefined;
 return <article key={help.key}>
 <p>{help.title} · v{help.version}</p><blockquote>{label('原文　','Original ')}{help.evidence}</blockquote>
 <p>{label('归纳　','Method ')}{help.method}</p><small>{label('适用条件　','Scope ')}{help.boundary}</small><br/>
 <p>{label('关联与已知影响（含本任务） · 任务数 ','Linked and affected tasks including this one ')}{help.impact}</p>
 <button type="button" disabled={busy} onClick={()=>void decide({type:'omitOnce',task:id,key:help.key,omit:!help.omitted,version:revision})}>{help.omitted?label('取消排除','Cancel exclusion'):label('本次不用','Skip once')}</button>
 <button type="button" disabled={busy} onClick={()=>{confirm(undefined);edit({key:help.key,value:help.boundary})}}>{label('纠正','Correct')}</button>
 <button type="button" disabled={busy} onClick={()=>void control(help.key,'stop')}>{label('停用','Stop using')}</button>
 <button type="button" disabled={busy} onClick={()=>{relearn(false);edit(undefined);confirm(help.key)}}>{label('删除经验','Delete insight')}</button>
 {deleting===help.key&&<div>
 <p>{memoryDeletionNotice()}</p>
 <label><input type="checkbox" checked={allow} disabled={busy} onChange={e=>relearn(e.target.checked)}/>{label('允许从原件重新学习','Allow relearning from the original')}</label>
 <button type="button" disabled={busy} onClick={()=>confirm(undefined)}>{label('取消','Cancel')}</button>
 <button type="button" className="td-confirm-delete" disabled={busy} onClick={()=>void control(help.key,'delete')}>{label('确认删除','Confirm deletion')}</button>
 </div>}
 {current!==undefined&&<div><label>{label('适用条件','Scope')}<input maxLength={800} value={current} onChange={e=>edit({key:help.key,value:e.target.value})}/></label>
 <button type="button" disabled={busy||!current.trim()||current.trim()===help.boundary} onClick={()=>void control(help.key,'correct',current.trim())}>{label('保存','Save')}</button></div>}
 </article>})}
 </details>}
 {error&&<small role="alert">{error}</small>}
 </section>;
}
