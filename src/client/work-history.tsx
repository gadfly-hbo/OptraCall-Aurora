import {uiText,uiLabel} from './language.ts';
import {originalInput} from '../shared/assistant.ts';
import {useEffect,useMemo,useState} from 'react';
import type {AssistantView,Thread,Topic,Turn} from '../shared/assistant.ts';
import {assistantClient,assistantError,topics,levels,workParts} from './assistant-api.ts';
import {generation} from './workspace-generation.ts';
import {Dialog} from './ui.tsx';
import {formatWorkspaceTime as time} from './workspace-time.ts';

type Row=Pick<Thread,'conversation'|'target'|'updatedAt'>&{title:string};
function origin(t:Topic){
 if(t.kind==='task')return '/tasks/'+t.object+(t.part==='delivery'||t.part==='check'?
  '?tab=delivery&delivery='+t.record+'&version='+t.version:t.part==='brief'?'?tab=brief&version='+t.version:
  t.part==='handoff'?'?tab=dispatch':'');
 if(t.kind==='case')return '/cases/'+t.object;
 if(t.kind==='goal')return '/goals?goal='+t.object+'&version='+t.version;
 if(t.kind==='knowledge')return '/knowledge?asset='+t.object+'&version='+t.version;
 return '';
}
function unresolved(t:Turn){
 return t.state==='unknown'||t.activity.some(a=>a.state==='unknown')||t.suggestions.some(s=>s.state==='unknown');
}
function label(t:Topic){
 const subject=t.part?workParts[t.part]:'';
 return topics[t.kind]+(subject?' · '+subject:'')+(t.kind==='workspace'?(subject?'':' · 原讨论'):' · v'+t.version)+(t.record?' · '+t.record.slice(0,8):'');
}
export function WorkHistory({w,a,close,navigate,compact=false}:{compact?:boolean;w:string;a:string;close():void;navigate(path:string):void}){
 const api=useMemo(()=>assistantClient(w,a),[w,a]);
 const [rows,setRows]=useState<Row[]>([]),[query,search]=useState('');
 const [limit,more]=useState(12),[hasMore,next]=useState(false);
 const [id,select]=useState(''),[tick,reload]=useState(0);
 const [view,show]=useState<AssistantView|null>(null),[busy,lock]=useState(false);
 const [writing,setWriting]=useState(false);
 const [error,fail]=useState(''),[message,say]=useState(''),[confirm,ask]=useState(false);
 const key='aurora.assistant.'+w+'.'+a+(generation?'.'+generation:'');
 function local(c:string,field='input'){
  try{return sessionStorage.getItem(key+'.'+field+'.'+c);}catch{return null;}
 }
 function windowNote(c:string){
  try{
   const note=JSON.parse(local(c,'scope')??'null')?.temporary;
   return typeof note==='string'?note:'';
  }catch{return '';}
 }
 useEffect(()=>{
  let live=true;
  function refresh(){show(null);setRows([]);ask(false);reload(x=>x+1);}
  const channel=new BroadcastChannel('aurora-policy-'+w+'-'+a);
  channel.onmessage=refresh;
  window.addEventListener('aurora-policy',refresh);
  window.addEventListener('focus',refresh);
  async function load(){
   lock(true);fail('');
   if(id){
    const value=await api.request(id);
    if(live)show(value);
    return;
   }
   const list=await api.list(),matches:Row[]=[];
   const q=query.trim().toLowerCase();
   for(let i=0;live&&i<list.length;i+=12){
    const batch=list.slice(i,i+12);
    const titles=await api.headlines(batch.map(x=>x.conversation),q);
    const localMatches=batch.filter(x=>!titles[x.conversation]&&
     [local(x.conversation),windowNote(x.conversation),label(x.target)].join(' ').toLowerCase().includes(q));
    if(localMatches.length&&live)Object.assign(titles,await api.headlines(localMatches.map(x=>x.conversation)));
    for(const item of batch){
     const title=titles[item.conversation];
     if(title)matches.push({...item,title});
    }
    if(matches.length>limit)break;
   }
   if(live){setRows(matches.slice(0,limit));next(matches.length>limit);}
  }
  const timer=setTimeout(()=>void load().catch(e=>{if(live)fail(assistantError(e));}).finally(()=>{if(live)lock(false);}),!id&&query?180:0);
  return ()=>{live=false;clearTimeout(timer);channel.close();window.removeEventListener('aurora-policy',refresh);window.removeEventListener('focus',refresh);};
 },[api,w,a,id,tick,query,limit]);
 function choose(c:string){show(null);setRows([]);select(c);ask(false);say('');fail('');}
 async function act(fn:()=>Promise<void>){
  setWriting(true);fail('');say('');
  try{await fn();}catch(e){fail(assistantError(e));}finally{setWriting(false);}
 }
 const draft=local(id),note=windowNote(id),pending=local(id,'pending');

 const path=view&&origin(view.thread.target);
 const blocked=view&&(view.active||view.turns.some(unresolved)||pending&&!view.turns.some(t=>t.operationId===pending));
 function input(value:string){
  return <div><p className="wh-old-text">{value}</p>
   <button className="text-link" onClick={()=>void navigator.clipboard.writeText(value).then(()=>say('已复制，粘贴前请核对目标和版本。'),()=>fail('请选中输入手工复制。'))}>{uiText("复制输入")}</button></div>;
 }
 return <Dialog drawer={compact} wide={!compact} className={compact?'sx-history':''} title={compact?uiText('旧讨论记录'):uiText('旧助手记录')} description={uiText("仅搜索本人在当前空间的辅助记录。查看不会请求模型或写入业务稿。")} onClose={close} busy={writing}>
  <div className="dialog-body stack wh-old">
   {error&&<p role="alert">{uiLabel(error)}</p>}
   {message&&<p role="status">{uiLabel(message)}</p>}
   {id&&<button className="text-link" disabled={writing||busy} onClick={()=>choose('')}>{uiText("返回记录")}</button>}
   {busy&&<p role="status">{uiText("正在核对原记录…")}</p>}
   {error&&<button className="text-link" disabled={writing||busy} onClick={()=>reload(x=>x+1)}>{uiText("重新读取")}</button>}
   {!id&&<>
    <label className="field">{uiText("搜索旧记录")}<input type="search" maxLength={200} placeholder={uiText("提问、未发输入、临时资料或对象类型")} value={query} onChange={e=>{setRows([]);more(12);next(false);lock(true);search(e.target.value);}}/></label>
    {!busy&&!error&&!rows.length&&<p>{uiText("没有匹配的辅助记录")}</p>}
    {rows.map(r=><button className="wh-old-row" key={r.conversation} onClick={()=>choose(r.conversation)}>
     <strong>{r.title}</strong><small>{label(r.target)} · {time(r.updatedAt)} · {r.conversation.slice(0,8)}</small></button>)}
    {hasMore&&<button className="text-link" disabled={writing||busy} onClick={()=>more(limit+12)}>{uiText("更多记录")}</button>}
   </>}
   {view&&<>
    <div><h3>{view.title}</h3><small>{label(view.thread.target)} · {time(view.thread.updatedAt)}{uiText(" · 只读查看")}</small></div>
    {view.stale&&<p>{uiText("原对象或基准已变化。请核对准确版本，勿直接采用旧建议。")}</p>}
    {view.historyUnavailable&&<p role="alert">{uiText("原件或历史暂不可读，已保留记录。")}</p>}
    {view.thread.input&&<section><h4>{uiText("已保存的未发送输入")}</h4>{input(view.thread.input)}</section>}
    {draft&&draft!==view.thread.input&&<section><h4>{uiText("本窗口另有输入")}</h4>{input(draft)}</section>}
    {(view.thread.scope.temporary||note)&&<section>
     <h4>{uiText("本人填写的临时资料")}</h4><small>{uiText("仅供核对和复制，不沿用当时的资料授权。")}</small>
     {view.thread.scope.temporary&&<><strong>{uiText("已保存")}</strong>{input(view.thread.scope.temporary)}</>}
     {note&&note!==view.thread.scope.temporary&&<><strong>{uiText("本窗口另有内容")}</strong>{input(note)}</>}
    </section>}
    {view.turns.map(t=>{
     const x=view.exchanges.find(x=>x.operationId===t.operationId);
     return <section className="wh-old-turn" key={t.operationId}>
      <small>{time(t.startedAt)} · {t.state==='done'?uiText('已回答'):t.state==='cancelled'?uiText('已停止'):t.state==='failed'?uiText('未完成'):uiText('待核对')}</small>
      {x&&<>{compact?input(originalInput(view.thread.target,x.question)):<h4>{x.question}</h4>}<p className="wh-old-text">{x.answer}</p></>}
      {t.sources.map(s=><p key={s.key}>{s.title} · {levels[s.level]}</p>)}
      {t.suggestions.map(s=><div key={s.id}><strong>{s.title}</strong> · {uiLabel(({pending:'未采用',discarded:'已放弃',prepared:'已带入原表单',applied:'已采用',unknown:'待核对'})[s.state])}
       {s.state==='pending'&&s.text&&<details><summary>{uiText("查看原建议")}</summary><p className="wh-old-text">{s.text}</p>
        <button className="text-link" disabled={writing||busy||!!blocked} onClick={()=>void act(async()=>{await api.request(id,'discard',{operationId:t.operationId,candidate:s.id});reload(n=>n+1);})}>{uiText("放弃未采用建议")}</button></details>}
      </div>)}
      <details><summary>{uiText("原操作与回执")}</summary>{t.operationId}{t.activity.map((a,i)=><p key={i}>{a.label} · {a.state==='saved'?uiText('已保存'):a.state==='unknown'?uiText('待核对'):a.state} {a.operationId}</p>)}</details>
      {unresolved(t)&&!view.active&&<button disabled={writing||busy} className="btn secondary" onClick={()=>void act(async()=>{await api.request(id,'reconcile',{operationId:t.operationId});reload(n=>n+1);})}>{uiText("核对原操作")}</button>}
     </section>;
    })}
    {path&&<button className="btn secondary" onClick={()=>{close();navigate(path);}}>{uiText("打开原业务对象")}</button>}
    {blocked&&<p role="status">{uiText("原操作尚未核实，请先核对。不会自动重发或清理。")}</p>}
    {view.active&&<button className="btn secondary" disabled={writing||busy} onClick={()=>void act(async()=>{await api.request(id,'stop',{operationId:view.active});reload(n=>n+1);})}>{uiText("停止本轮")}</button>}
    <button className="text-link" disabled={writing||busy} onClick={()=>{show(null);ask(false);reload(n=>n+1);}}>{uiText("重新核对状态")}</button>
    {!confirm?<button className="text-link" disabled={writing||busy||!!blocked||view.historyUnavailable} onClick={()=>ask(true)}>{uiText("清理本项历史")}</button>:
     <div className="callout warning">{uiText("仅清理「")}{view.title}{uiText("」本条辅助历史、输入、临时资料及建议。正式正文、业务原件、引用与业务回执不变。已导出的备份仍可包含旧记录。")}<div className="aa-actions"><button className="btn secondary" disabled={writing||busy} onClick={()=>ask(false)}>{uiText("取消清理")}</button>
       <button className="btn primary" disabled={writing||busy||!!blocked} onClick={()=>void act(async()=>{
        await api.forget(view);
        try{
         for(const field of ['input','permit','scope','base','pending'])sessionStorage.removeItem(key+'.'+field+'.'+id);
         if(sessionStorage.getItem(key)===id)sessionStorage.removeItem(key);
        }catch{fail('本窗口缓存未能清理，请关闭本窗口。');}
        choose('');say('已清理本项历史');
       })}>{uiText("确认清理")}</button></div>
     </div>}
   </>}
  </div>
 </Dialog>;
}
