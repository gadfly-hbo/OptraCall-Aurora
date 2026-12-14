import {createContext,useContext,useEffect,useRef,useState,useMemo} from 'react';
import type {ReactNode} from 'react';
import type {AssistantView,Topic,Range,TextSelection,Suggestion,Turn} from '../shared/assistant.ts';
import {assistantClient,assistantError,sameTopic,levels,topics} from './assistant-api.ts';
import {RangeDialog,CandidateDialog} from './assistant-dialogs.tsx';
import {Icon,Dialog} from './ui.tsx';
import {AssistantDestinations} from './assistant-destinations.ts';
import {MarkdownDocument} from './markdown.tsx';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import './assistant.css';

export interface Start {target?:Topic;input?:string;selection?:TextSelection;modal?:boolean;beforeDraft?:()=>boolean;afterDraft?:()=>Promise<void>}
export const OpenAssistant=createContext<(options:Start)=>void>(()=>{});
export function AssistantEntry({children='AI 助手',className='btn secondary',...options}:Start&{children?:ReactNode;className?:string}){
 const open=useContext(OpenAssistant);
 return <button type="button" className={className} onClick={()=>open(options)}><Icon name="sparkle"/>{children}</button>;
}
interface Props {pins:{id:string;name:string}[];w:string;actor:string;workspace:string;page:Topic;start:Start;close():void;navigate(path:string):void;changed():void;prepare(t:Topic,s:Suggestion,text:string):Promise<void>}
const hints={
 workspace:['梳理下一步','解释产品分工','查找准确资料'],task:['解释协作边界','梳理当前进展','检查要求变化','准备说明书建议'],
 case:['梳理下一步','建议任务拆解','整理范围与约定'],knowledge:['解释本版口径','核对适用条件','准备修订稿'],goal:['检查定义缺项','梳理本版实绩','准备跟进稿']
};
const stamp=(w:string,actor:string)=>'aurora.assistant.'+w+'.'+actor;
function read(key:string){try{return sessionStorage.getItem(key);}catch{return null;}}
function keep(k:string,v:string|null){try{if(v===null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v);return true;}catch{return false;}}
export function Assistant({pins,w,actor,workspace,page,start,close,navigate,changed,prepare}:Props){
 const destinations=useContext(AssistantDestinations);
 const client=useMemo(()=>assistantClient(w,actor),[w,actor]);
 const [view,display]=useState<AssistantView|null>(null);
 const [input,setInput]=useState(''),[note,notify]=useState(''),[busy,lock]=useState(false);
 const [range,setRange]=useState<'edit'|'send'|null>(null),[forget,askForget]=useState(false);
 const [candidate,showCandidate]=useState<{item:Suggestion;op:string;edit:boolean}|null>(null);
 const [titles,headlines]=useState<Record<string,string>>({});
 const [limit,more]=useState(12);
 const [history,setHistory]=useState<Awaited<ReturnType<typeof client.list>>|null>(null);
 const [events,updateEvents]=useState<Turn['activity']>([]);
 const [sending,wait]=useState<string|null>(null),[selection,select]=useState(start.selection);
 const [different,ack]=useState(true),[stopping,stoppingNow]=useState(false);
 const area=useRef<HTMLTextAreaElement>(null),panel=useRef<HTMLDialogElement>(null),scroll=useRef<HTMLDivElement>(null);
 const generation=useRef(0),text=useRef(''),current=useRef<AssistantView|null>(null);
 const key=stamp(w,actor);
 const pending=(id:string)=>key+'.pending.'+id;
 function change(v:string,c=view?.thread.conversation){
  text.current=v;setInput(v);
  if(c&&!keep(key+'.input.'+c,v))notify('当前设备暂不能保留未发送内容，关闭前请复制。');
 }
 function accept(value:AssistantView,reset=false){
  const c=value.thread.conversation;
  const sent=read(pending(c));
  if(sent&&value.turns.some(x=>x.operationId===sent&&x.state!=='unknown')){
   keep(pending(c),null);
   const question=value.exchanges.find(x=>x.operationId===sent)?.question;
   if(value.turns.some(x=>x.operationId===sent&&x.state==='done')){
    const local=read(key+'.input.'+c);
    if(local===question)keep(key+'.input.'+c,null);
    if(!reset&&(text.current===question||local===null)){
     text.current=value.thread.input;setInput(value.thread.input);
    }
   }
  }
  display(value);current.current=value;
  if(reset){
   keep(key,c);setHistory(null);ack(true);
   const v=read(key+'.input.'+c)??value.thread.input;
   text.current=v;setInput(v);
  }
 }
 async function open(target:Topic,mode:'auto'|'new'|'switch',id?:string){
  const g=++generation.current;
  lock(true);notify('');wait(null);
  try{
   const last=id??(mode==='auto'&&!start.target?read(key):null);
   let value;
   try{value=last?await client.request(last):await client.open(target,mode==='new');}
   catch(e){if(!last||id||!(e instanceof Error&&e.message==='NOT_FOUND'))throw e;value=await client.open(target);}
   if(g!==generation.current)return;
   accept(value,true);
   select(mode==='auto'?start.selection:undefined);
   if(mode==='auto'&&start.input){
    if(text.current&&text.current!==start.input)notify('原输入已保留。请先处理本对话的未发送内容。');
    else{change(start.input,value.thread.conversation);if(value.model)setRange('send');}
   }
  }catch(e){if(g===generation.current)notify(assistantError(e));}
  finally{if(g===generation.current)lock(false);}
 }
 useEffect(()=>{
  void open(start.target??page,'auto');
  const element=panel.current!,previous=document.activeElement;
  return ()=>{generation.current++;element.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 const nested=!!(range||candidate||forget);
 useEffect(()=>{
  // Reopening the parent as modal would cover the active child dialog.
  if(nested)return;
  const element=panel.current!,media=matchMedia('(max-width:600px)');
  function layout(){
   const modal=media.matches||!!start.modal;
   if(element.open&&element.matches(':modal')===modal)return;
   if(element.open)element.close();
   if(modal)element.showModal();else element.show();
   area.current?.focus();
  }
  layout();media.addEventListener('change',layout);
  return ()=>media.removeEventListener('change',layout);
 },[nested,start.modal]);
 const thread=view?.thread,c=thread?.conversation,active=sending??view?.active;
 useEffect(()=>{if(!range&&!history)area.current?.focus({preventScroll:true});},[c,range,history]);
 useEffect(()=>{if(scroll.current&&!history)scroll.current.scrollTop=scroll.current.scrollHeight;},[c,view?.turns.length,view?.active,history]);
 useEffect(()=>{
  updateEvents([]);
  if(!sending||!c)return;
  let ended=false,timer:number;
  async function refresh(id:string,op:string){
   try{
    const activity=await client.activity(id,op);
    if(!ended)updateEvents(activity);
   }catch{/* The send response still owns the final outcome. */}
   if(!ended)timer=window.setTimeout(()=>void refresh(id,op),1000);
  }
  timer=window.setTimeout(()=>void refresh(c,sending),800);
  return ()=>{ended=true;clearTimeout(timer);};
 },[client,c,sending]);
 useEffect(()=>{
  if(!view?.active||!c||sending)return;
  let ended=false;
  const timer=setTimeout(()=>{void client.request(c).then(next=>{if(!ended){accept(next);if(!next.active)changed();}}).catch(e=>{if(!ended)notify(assistantError(e));});},900);
  return ()=>{ended=true;clearTimeout(timer);};
 },[view,sending]);
 function exit(){
  const v=current.current;
  if(v&&text.current!==v.thread.input&&!busy&&!sending&&!v.active){
   const {conversation,revision,scope}=v.thread;
   void client.request(conversation,'edit',{revision,scope,input:text.current}).catch(()=>{/* The window draft remains recoverable. */});
  }
  close();
 }
 function go(path:string){exit();navigate(path);}
 const pendingId=c&&read(pending(c));
 const missingTurn=!!pendingId&&!active&&!view?.turns.some(t=>t.operationId===pendingId);
 async function reload(){
  if(!c)return;
  try{
   const next=await client.request(c);
   if(current.current?.thread.conversation!==c)return;
   accept(next);
   const matched=pendingId&&next.turns.find(t=>t.operationId===pendingId);
   notify(matched?'已重新读取原操作。':text.current!==next.thread.input?'输入尚未提交，请核对本机稿。':'已刷新对话记录。');
  }
  catch(e){notify(assistantError(e));}
 }
 async function save(scope:Range,send:boolean){
  if(!view||!thread||!c)return;
  const g=generation.current,question=text.current,op=crypto.randomUUID();
  let dispatched=false;
  lock(true);notify('');
  try{
   const fresh=await client.request(c,'edit',{input:question,scope,revision:thread.revision});
   if(g!==generation.current)return;
   accept(fresh);setRange(null);
   if(!send)return;
   // Only pasted text can be added in the same confirmation. A newly resolved
   // source or changed version must be displayed before it can be sent.
   const changedSource=fresh.authorized.some(k=>k!=='temporary'&&!view.catalog.some(s=>
    s.key===k&&fresh.catalog.some(x=>x.key===k&&x.digest===s.digest&&s.title===x.title)));
   if(!fresh.model||fresh.model.revision!==view.model?.revision||fresh.historyUnavailable||changedSource||
      fresh.range!==view.range&&JSON.stringify(scope)===JSON.stringify(thread.scope)){
    notify('模型或资料范围已变化，请重新核对后发送。');return;
   }
   if(!keep(pending(c),op)){notify('无法保留本次操作编号，输入尚未提交。请恢复浏览器存储。');return;}
   dispatched=true;
   wait(op);lock(false);
   const next=await client.request(c,'send',{operationId:op,revision:fresh.thread.revision,modelRevision:fresh.model.revision,
    range:fresh.range,...(selection?{selection}:{})});
   if(g!==generation.current)return;
   accept(next);
   const result=next.turns.find(x=>x.operationId===op);
   if(result?.state==='done'){
    if(text.current===question){change('');keep(key+'.input.'+c,null);}
    keep(key+'.permit.'+c,fresh.range+':'+fresh.model.revision);select(undefined);
   }
   if(result?.activity.some(x=>x.state==='saved'))changed();
  }catch(e){
   if(g===generation.current){
    setRange(null);
    let matched=false;
    try{
     const latest=await client.request(c);
     if(g!==generation.current)return;
     accept(latest);
     matched=latest.turns.some(t=>t.operationId===op);
     if(latest.turns.some(t=>t.operationId===op&&t.activity.some(x=>x.state==='saved')))changed();
    }catch{/* Keep the existing projection. */}
    if(g===generation.current)notify(matched?'已按本轮操作重新读取记录。':send&&!dispatched?'输入尚未提交，请核对本机稿。':assistantError(e));
   }
  }finally{if(g===generation.current){lock(false);wait(null);stoppingNow(false);}}
 }
 function submit(){
  if(!view?.model||!c||active||busy||unknown||missingTurn||view.historyUnavailable||!text.current.trim())return;
  if(read(key+'.permit.'+c)!==view.range+':'+view.model.revision)setRange('send');
  else void save(view.thread.scope,true);
 }
 async function stop(){
  if(!active||!c)return;
  stoppingNow(true);
  try{await client.request(c,'stop',{operationId:active});await reload();}
  catch{notify('停止结果待核对，请重读本轮记录。');}
  finally{stoppingNow(false);}
 }
 async function apply(value:string){
  if(!candidate||!c||!thread)return;
  const {item,op}=candidate;
  if(item.kind==='brief'||item.kind==='selection'){
   const fromEditor=start.target&&sameTopic(thread.target,start.target);
   const mounted=destinations?.brief;
   if(fromEditor&&start.beforeDraft&&!start.beforeDraft())throw Error('REVISION_CONFLICT');
   const adopted=fromEditor&&start.afterDraft?start.afterDraft:mounted?.id===thread.target.object?await mounted.capture():undefined;
   accept(await client.request(c,'apply',{operationId:op,candidate:item.id,text:value}));
   await adopted?.();changed();showCandidate(null);notify('建议已进入原说明书编辑稿，保存版未改动。');
  }else{
   await client.request(c,'prepare',{operationId:op,candidate:item.id});
   await prepare(thread.target,item,value);
   await client.request(c,'prepared',{operationId:op,candidate:item.id}).catch(()=>notify('请在原表单核对，带入记录暂不可读。'));
   showCandidate(null);exit();
  }
 }
 async function resume(item:Suggestion){
  if(!thread)return;
  try{await prepare(thread.target,item,item.text);exit();}
  catch{notify('请在原对象页核对原稿，可能已保存、版本已变化或本机原稿不可读。未新建原稿。');}
 }
 async function discard(op:string,id:string){
  if(!c)return;
  try{const next=await client.request(c,'discard',{operationId:op,candidate:id});if(c===current.current?.thread.conversation)accept(next);}
  catch(e){notify(assistantError(e));}
 }
 async function recent(){
  if(history){setHistory(null);return;}
  const g=generation.current;
  try{
   const rows=await client.list();
   if(g!==generation.current)return;
   more(12);headlines({});setHistory(rows);
  }catch(e){notify(assistantError(e));}
 }
 const target=thread?.target;
 const ordered=useMemo(()=>{
  const same=(x:{target:Topic})=>!!target&&sameTopic(x.target,target);
  const local=history?.filter(same)??[],other=history?.filter(x=>!same(x))??[];
  return {local,other};
 },[history,target]);
 useEffect(()=>{
  if(!history)return;
  let live=true;
  const ids=[...ordered.local,...ordered.other].slice(limit-12,limit).map(x=>x.conversation);
  if(ids.length)void client.headlines(ids).then(values=>{if(live)headlines(prev=>({...prev,...values}));})
   .catch(()=>{if(live)notify('部分对话标题暂不可读。');});
  return ()=>{live=false;};
 },[history,limit,client,ordered]);
 function group(name:string,items:typeof ordered.local,count:number){
  if(count<=0||!items.length)return null;
  return <div className="aa-history"><h3>{name} · {items.length}</h3>
   {items.slice(0,count).map(x=><button key={x.conversation} aria-current={x.conversation===c?'true':undefined} onClick={()=>void open(x.target,'switch',x.conversation)}>
    <span><strong>{titles[x.conversation]??'读取标题…'}</strong><small>{topics[x.target.kind]} · {x.target.part==='handoff'?'交接 #':'v'}{x.target.version} · {time(x.updatedAt)}</small></span>
    {x.conversation===c&&<span className="badge">当前</span>}</button>)}
  </div>;
 }
 const label=target?topics[target.kind]+' · '+view?.title:'正在读取对话';
 const unresolved=(t:Turn)=>t.state==='unknown'||t.suggestions.some(s=>s.state==='unknown')||t.activity.some(a=>a.state==='unknown');
 const unknown=!active&&view?.turns.some(unresolved);
 async function reconcile(operationId:string){
  if(!c||busy||active)return;
  lock(true);
  try{
   const next=await client.request(c,'reconcile',{operationId});
   if(current.current?.thread.conversation!==c)return;
   accept(next);changed();
   notify(next.turns.some(unresolved)?'未找到完整回执，已保留待核对状态。':'已按原操作核对。');
  }catch(e){notify(assistantError(e));}finally{lock(false);}
 }
 const mismatch=target&&different&&(target.object!==page.object||target.kind!==page.kind||!target.part&&page.version!==target.version);
 useEffect(()=>ack(true),[page.kind,page.object,page.version]);
 function renderTurn(t:Turn){
  const x=view?.exchanges.find(y=>y.operationId===t.operationId);
  return <article key={t.operationId} className="aa-turn">
   {x?.question&&<div className="aa-question">{x.question}</div>}
   <div className="aa-line aa-caption"><Icon name="sparkle"/>管理助手 · {time(t.startedAt)}
    {x?.answer&&<button className="text-link" onClick={()=>void navigator.clipboard.writeText(x.answer).catch(()=>notify('复制失败，请手动选择正文。'))}>复制</button>}</div>
   {x?.answer&&<MarkdownDocument text={x.answer} prefix={t.operationId}/>}
   {t.error&&<p role="status" className="aa-warning">{assistantError(t.error)}</p>}
   {unresolved(t)&&!active&&<p>上次结果待核对，未自动重发。<button className="text-link" disabled={busy} onClick={()=>void reconcile(t.operationId)}>核对原操作</button></p>}
   {t.state==='failed'&&x?.question&&<button className="text-link" onClick={()=>{if(!input)change(x.question);else notify('已保留当前输入。');}}>取回原问题</button>}
   <div className="aa-tags">{t.sources.map(s=><button key={s.key} disabled={!s.link} onClick={()=>go(s.link)}><Icon name="book" size={12}/>{s.title} · {levels[s.level]}</button>)}</div>
   {t.suggestions.map(item=><section className="aa-suggestion" key={item.id}>
    <small>{label} · {item.state==='prepared'?'已带入原表单，请在原处核对保存状态':item.state==='applied'?'已进入原稿':item.state==='discarded'?'已放弃':item.state==='unknown'?'待核对':'待核对采用'}</small>
    <h3>{item.title}</h3><small>{{brief:'替换说明书编辑稿全文',selection:'替换所选片段',case:'编辑事项',decision:'记录决定',feedback:'记录反馈',agreement:'编辑工作约定',milestone:'新增节点',review:'验收意见',reviewTask:'准备专业审阅任务',strategy:'Case 内策略',goal:'目标定义',task:'新建任务',knowledge:'知识编辑'}[item.kind]} · 尚需原模块确认</small><div className="aa-preview"><MarkdownDocument text={item.text} prefix={item.id}/></div>
    {item.state==='prepared'&&<button className="text-link" onClick={()=>void resume(item)}>继续编辑原稿</button>}
    {item.state==='pending'&&item.text&&<div className="aa-actions">
     <button onClick={()=>showCandidate({op:t.operationId,item,edit:false})}>预览拟改内容</button>
     <button className="btn secondary small" onClick={()=>showCandidate({op:t.operationId,item,edit:true})}>修改后采用</button>
     <button onClick={()=>void discard(t.operationId,item.id)}>放弃此候选</button></div>}
   </section>)}
   {t.activity.length>0&&<details><summary>本轮读取与操作记录 · {t.activity.length}</summary>{t.activity.map((a,i)=><p key={i}>{a.label} · {a.state==='saved'?'已保存':a.state==='unknown'?'待核对':a.state} {a.before} {a.after&&'→ '+a.after} {time(a.at)} {a.operationId}</p>)}</details>}
   <details><summary>本次回答依据与配置</summary>{actor} · {t.model.provider} · {t.model.model} · r{t.model.revision} · {{done:'已回答',failed:'未完成',cancelled:'已停止',unknown:'待核对'}[t.state]} · {t.operationId}</details>
  </article>;
 }
 return <dialog ref={panel} className="aa-panel" aria-label="AI 管理助手" onCancel={e=>{e.preventDefault();if(e.target===panel.current&&!range&&!candidate&&!forget)exit();}}
  onKeyDown={e=>{if(e.key==='Escape'&&!range&&!candidate&&!forget){e.stopPropagation();e.preventDefault();exit();}}}>
  <header className="aa-header"><span><Icon name="sparkle"/></span><div><strong>AI 管理助手</strong><small>{history?'对话历史':view?.turns.length?label:'新对话'}</small></div>
   <button aria-label="对话历史" onClick={()=>void recent()}><Icon name="list"/></button><button aria-label="关闭管理助手" onClick={exit}><Icon name="close"/></button></header>
  {view&&target&&<div className="aa-context">
   <div className="aa-line"><span>{workspace}</span><span>管理辅助</span></div>
   <div className="aa-line"><Icon name={target.kind==='workspace'?'home':target.kind==='goal'?'target':target.kind==='knowledge'?'book':target.kind}/>
    <div><strong>{label}</strong><small>{target.kind==='workspace'?'本人可见工作':(target.part?{brief:'保存版',draft:'编辑稿基于',delivery:'交付',strategy:'Case 内策略',handoff:'交接'}[target.part]:'对象')+(!target.part&&['task','case'].includes(target.kind)?' · r':' · v')+target.version+(target.revision?' / 稿 r'+target.revision:'')}{view.stale?' · 基准已变化':''}</small></div>
    <button onClick={()=>setRange('edit')} disabled={!!active||busy}><Icon name="book" size={13}/>资料与范围</button></div>
   {mismatch&&<div className="aa-switch">仍讨论原对象，当前页面为{topics[page.kind]}。
    <div className="aa-actions"><button onClick={()=>ack(false)}>继续原对象</button><button className="btn secondary small" onClick={()=>void open(page,'switch')}>切到当前页面的对话</button></div></div>}
   <div className="aa-line aa-model"><div>{view.model?.model??'尚未配置模型'}<small>{view.model?view.model.provider+' · 提供方处理':'普通管理可以继续'}</small></div>
    <button className="text-link" onClick={()=>go('/settings')}>{view.model?'模型与提供范围':'配置模型'}</button></div>
  </div>}
  {(missingTurn||note||view?.historyUnavailable||unknown)&&<div className="aa-warning" role="status">{missingTurn?
   <>未找到本轮提交记录，无法确认是否送达。请重读记录，避免重复提交。
    <button className="text-link" disabled={busy} onClick={()=>{
     if(c&&read(pending(c))===pendingId&&keep(pending(c),null)){
      keep(key+'.permit.'+c,null);notify('已保留输入，未重发。再次发送前请核对范围。');
     }
    }}>保留为未发送稿</button></>:note||(view?.historyUnavailable?'原记录暂不可用。':'原操作结果待核对。')} <button className="text-link" onClick={()=>void reload()}>重新读取</button></div>}
  {active&&<div role="status" className="aa-progress">{stopping?'正在请求停止':'正在准备回答，可关闭面板继续工作'}
   {sending&&events.length>0&&<details><summary>本轮活动 · {events.length}</summary>{events.map((a,i)=><p key={i}>{a.label} · {a.state==='saved'?'已保存':a.state==='unknown'?'待核对':a.state} · {time(a.at)}</p>)}</details>}</div>}
  <div className="aa-scroll-region" ref={scroll}>
   {history?<><div className="aa-line"><div><strong>对话历史</strong><small>按原对象继续，准确来源会重新核对</small></div>
    <button className="text-link" onClick={()=>setHistory(null)}>返回对话</button></div>
    {group('当前对象的对话',ordered.local,limit)}
    {group('其他对话',ordered.other,limit-ordered.local.length)}
    {history.length>limit&&<button className="text-link" onClick={()=>more(limit+12)}>更多对话</button>}
    {view&&<button className="text-link" disabled={!!active||unknown} onClick={()=>askForget(true)}>清理当前对话</button>}</>:
   view&&target&&!view.turns.length?<div className="aa-empty"><span><Icon name="sparkle" size={24}/></span><h3>把工作说清楚，继续推进</h3>
    <p>可以直接提问、解释变化或准备草稿。业务任务交给外部执行，正式动作沿原入口确认。</p>
    {hints[target.kind].map(x=><button key={x} onClick={()=>{change(input?input+'\n'+x:x);area.current?.focus();}}>{x}<Icon name="arrow" size={13}/></button>)}</div>:view?.turns.map(renderTurn)}
  </div>
  {view&&<footer className="aa-composer">
   <div><textarea ref={area} rows={2} maxLength={30000} placeholder="直接提问，或说说想准备什么草稿…" aria-label="向管理助手提问" disabled={!view||busy} value={input}
    onChange={e=>change(e.target.value)} onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();submit();}}}/>
    <div className="aa-actions"><button onClick={()=>setRange('edit')} disabled={!view||!!active||busy}><Icon name="book" size={13}/>资料</button>
     <button disabled={busy} onClick={()=>void open(target??page,'new')}><Icon name="plus" size={13}/>新对话</button>
     {active?<button className="btn secondary small" disabled={stopping} onClick={()=>void stop()}>停止本轮</button>:
      <button className="btn primary small" disabled={!input.trim()||!view?.model||busy||unknown||missingTurn||view.historyUnavailable} onClick={submit}><Icon name="send" size={13}/>发送</button>}</div>
   </div><small>未发送输入保留在当前对话 · {selection?'已选中说明书片段':'⌘ / Ctrl + Enter 发送'}</small>
  </footer>}
  {range&&view&&<RangeDialog pins={pins} w={w} view={view} confirm={range==='send'} onClose={()=>setRange(null)} save={s=>save(s,range==='send')}/>}
  {candidate&&<CandidateDialog item={candidate.item} edit={candidate.edit} close={()=>showCandidate(null)} apply={apply}/>}
  {forget&&view&&<Dialog title="清理当前对话" onClose={()=>askForget(false)} isolateCancel><div className="aa-form">移除本机该对话、输入与候选。原业务记录、编辑稿和外部动作不变。
   <button className="btn primary" onClick={()=>void client.forget(view).then(()=>{keep(key,null);keep(key+'.input.'+c,null);keep(key+'.permit.'+c,null);close();}).catch(e=>{askForget(false);notify(assistantError(e));})}>确认清理</button></div></Dialog>}
 </dialog>;
}
