import {sourceTitle,inEnglish,uiText,uiLabel} from './language.ts';
import {Option,Sheet} from './six-layer.tsx';
import {WritingContext} from './six-writing.tsx';
import {createContext,useContext,useEffect,useRef,useState,useMemo} from 'react';
import type {ReactNode} from 'react';
import type {AssistantView,Topic,Range,TextSelection,Suggestion,Turn} from '../shared/assistant.ts';
import {generation as workspaceGeneration} from './workspace-generation.ts';
import {assistantClient,assistantError,sameTopic,levels,topics,workParts} from './assistant-api.ts';
import {RangeDialog,CandidateDialog} from './assistant-dialogs.tsx';
import {Icon,Dialog} from './ui.tsx';
import {AssistantDestinations} from './assistant-destinations.ts';
import {MarkdownDocument} from './markdown.tsx';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import './assistant.css';

export interface Start {target:Topic;sheetTitle?:string;input?:string;selection?:TextSelection;modal?:boolean;beforeDraft?:()=>boolean;afterDraft?:()=>Promise<void>}
export const OpenAssistant=createContext<(options:Start)=>void>(()=>{});
export function AssistantEntry({children,symbol,className='btn secondary',...options}:Start&{children:ReactNode;symbol?:string|undefined;className?:string}){
 const compact=useContext(WritingContext);
 if(compact&&!symbol&&(options.target.kind==='case'||options.target.kind==='goal'||options.target.part==='goalDraft')){
  symbol=typeof children==='string'?children:'讨论';children='✧';className='sx-icon sx-spark'
 }
 if(compact&&symbol&&(options.target.kind==='case'||options.target.kind==='goal')){
  options={...options,sheetTitle:options.sheetTitle??symbol};
 }
 const open=useContext(OpenAssistant);
 return <button type="button" className={className} title={uiLabel(symbol)} aria-label={uiLabel(symbol)} onClick={e=>open(compact&&e.currentTarget.closest("dialog")?{...options,modal:true}:options)}>{!symbol&&<Icon name="sparkle"/>}{children}</button>;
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
 const {sheetTitle}=start;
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
 const key=stamp(w,actor)+(workspaceGeneration?'.'+workspaceGeneration:'');
 const [conflict,compare]=useState(false);
 const [restart,redo]=useState(false);
 const base=(id:string)=>key+'.base.'+id;
 const scopeKey=(id:string)=>key+'.scope.'+id;
 function windowScope(id:string):Range|null{
  try{
   const s=JSON.parse(read(scopeKey(id))??'null');
   if(s&&Array.isArray(s.include)&&Array.isArray(s.exclude)&&typeof s.temporary==='string')return s;
  }catch{/* Invalid window data cannot expand the saved scope. */}
  return null;
 }
 const pending=(id:string)=>key+'.pending.'+id;
 function change(v:string,c=view?.thread.conversation){
  text.current=v;setInput(v);
  if(c&&read(key+'.input.'+c)===null)keep(base(c),String(current.current?.thread.revision));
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
    else if(local!==null&&value.thread.input===''&&value.thread.revision===value.turns.find(x=>x.operationId===sent)!.revision+1)
     keep(base(c),String(value.thread.revision));
    if(!reset&&(text.current===question||local===null)){
     text.current=value.thread.input;setInput(value.thread.input);
    }
   }
  }
  const local=read(key+'.input.'+c);
  const draft=windowScope(c),saved=value.thread.scope;
  const sameRange=draft&&draft.temporary===saved.temporary&&JSON.stringify(draft.include)===JSON.stringify(saved.include)&&
   JSON.stringify(draft.exclude)===JSON.stringify(saved.exclude);
  if(sameRange)keep(scopeKey(c),null);
  const changed=!!((local!==null&&local!==value.thread.input||draft&&!sameRange)&&read(base(c))!==String(value.thread.revision));
  compare(changed);
  if(!changed){
   keep(base(c),String(value.thread.revision));
   if(!reset&&local===null){text.current=value.thread.input;setInput(value.thread.input);}
  }
  display(value);current.current=value;
  if(reset){
   keep(key,c);setHistory(null);ack(true);redo(false);
   const v=read(key+'.input.'+c)??value.thread.input;
   text.current=v;setInput(v);
  }
 }
 async function open(target:Topic,mode:'auto'|'new'|'switch',id?:string){
  const g=++generation.current;
  lock(true);notify('');wait(null);
  try{
   const value=id?await client.request(id):await client.open(target,mode==='new');
   if(g!==generation.current)return;
   if(!sameTopic(value.thread.target,target))throw new Error('NOT_FOUND');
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
  void open(start.target,'auto');
  const element=panel.current,previous=document.activeElement;
  return ()=>{
   generation.current++;
   // Sheet restores its own trigger. Only the legacy floating panel needs manual cleanup.
   if(!element)return;
   element.close();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[]);
 const nested=!!(range||candidate||forget);
 useEffect(()=>{
  // Reopening the parent as modal would cover the active child dialog.
  if(nested||sheetTitle)return;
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
 },[nested,start.modal,sheetTitle]);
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
  if(v&&!conflict&&!windowScope(v.thread.conversation)&&text.current!==v.thread.input&&!busy&&!sending&&!v.active){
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
 // Only point to a successful discussion's existing review. The Host binds
 // range to target, versions, processor and grant epoch, and rechecks on send.
 function caseReviewKey({target,scope}:AssistantView['thread']){
  return target.kind==='case'&&!target.part&&!scope.temporary&&!scope.include.length&&!scope.exclude.length
   ?key+'.caseReview.'+target.object:null;
 }
 async function save(scope:Range,send:boolean,reuseCaseReview=false){
  if(!view||!thread||!c||conflict)return;
  const g=generation.current,question=text.current,op=crypto.randomUUID();
  if(!keep(base(c),String(thread.revision))||!keep(scopeKey(c),JSON.stringify(scope)))
   throw Error('STORAGE_UNKNOWN');
  let dispatched=false;
  lock(true);notify('');
  try{
   const fresh=await client.request(c,'edit',{input:question,scope,revision:thread.revision});
   if(g!==generation.current)return;
   keep(scopeKey(c),null);accept(fresh);setRange(null);
   if(!send)return;
   // Only pasted text can be added in the same confirmation. A newly resolved
   // source or changed version must be displayed before it can be sent.
   // On-demand historical reads are listed on the completed turn, not
   // the initial catalog. Only reuse a live, identical receipt on both sides.
   const sources=(v:AssistantView)=>v.coveredCase&&v.range===view.range
    ?v.catalog.concat(v.turns.filter(t=>t.state==='done'&&t.range===v.range)
      .flatMap(t=>t.sources.filter(s=>s.key.startsWith('memory:')&&!v.catalog.some(x=>x.key===s.key))))
    :v.catalog;
   const before=sources(view),after=sources(fresh);
   const changedSource=fresh.authorized.some(k=>k!=='temporary'&&!before.some(s=>
    s.key===k&&after.some(x=>x.key===k&&x.digest===s.digest&&s.title===x.title)));
   if(view.coveredCase&&!fresh.coveredCase&&!selection||!fresh.model||fresh.model.revision!==view.model?.revision||fresh.historyUnavailable||changedSource||
      fresh.range!==view.range&&JSON.stringify(scope)===JSON.stringify(thread.scope)){
    notify('模型或资料范围已变化，请重新核对后发送。');return;
   }
   if(reuseCaseReview){
    const policy=await client.policy();
    if(g!==generation.current)return;
    if(fresh.stale||!fresh.authorized.length||policy.state==='paused'||policy.state==='revoked'){
     notify('模型或资料范围已变化，请重新核对后发送。');return;
    }
    if(policy.state!=='active'||!policy.valid||!policy.grant||policy.grant.mode==='once'){
     setRange('send');return;
    }
   }
   if(!keep(pending(c),op)){notify('无法保留本次操作编号，输入尚未提交。请恢复浏览器存储。');return;}
   dispatched=true;
   wait(op);lock(false);
   const next=await client.request(c,'send',{operationId:op,revision:fresh.thread.revision,modelRevision:fresh.model.revision,
    range:fresh.range,...(restart?{restart:true}:{}),...(selection?{selection}:{})});
   if(g!==generation.current)return;
   accept(next);
   const result=next.turns.find(x=>x.operationId===op);
   if(result?.state==='done'){
    if(text.current===question){change('');keep(key+'.input.'+c,null);}
    redo(false);select(undefined);
    const review=caseReviewKey(fresh.thread);
    if(keep(key+'.permit.'+c,fresh.range+':'+fresh.model.revision)&&review&&!selection)keep(review,c);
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
  if(!view?.model||!c||active||busy||conflict||view.stale||unknown||missingTurn||view.historyUnavailable||!text.current.trim())return;
  if(windowScope(c)){setRange('edit');return;}
  if(view.coveredCase&&!selection)return void save(view.thread.scope,true);
  const signature=view.range+':'+view.model.revision;
  if(read(key+'.permit.'+c)===signature)return void save(view.thread.scope,true);
  const review=caseReviewKey(view.thread);
  const previous=review&&!selection&&!view.turns.length?read(review):null;
  if(previous&&previous!==c){
   if(!view.authorized.length){notify(assistantError(Error('FORBIDDEN')));return;}
   if(read(key+'.permit.'+previous)===signature)return void save(view.thread.scope,true,true);
  }
  setRange('send');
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
 async function resume(item:Suggestion,op:string){
  if(!thread||!c||!item.text)return;
  try{
   await client.request(c,'prepare',{operationId:op,candidate:item.id});
   await prepare(thread.target,item,item.text);exit();}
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
   more(12);headlines({});setHistory(rows.filter(r=>sameTopic(r.target,start.target)));
  }catch(e){notify(assistantError(e));}
 }
 const target=thread?.target;
 const unsavedRange=c&&windowScope(c);
 useEffect(()=>{
  if(!history)return;
  let live=true;
  const ids=history.slice(limit-12,limit).map(x=>x.conversation);
  if(ids.length)void client.headlines(ids).then(values=>{if(live)headlines(prev=>({...prev,...values}));})
   .catch(()=>{if(live)notify('部分对话标题暂不可读。');});
  return ()=>{live=false;};
 },[history,limit,client]);
 function group(name:string,items:NonNullable<typeof history>,count:number){
  if(count<=0||!items.length)return null;
  return <div className="aa-history"><h3>{uiText(name)} · {items.length}</h3>
   {items.slice(0,count).map(x=><button key={x.conversation} aria-current={x.conversation===c?'true':undefined} onClick={()=>void open(x.target,'switch',x.conversation)}>
    <span><strong>{titles[x.conversation]??uiText('读取标题…')}</strong><small>{uiText(topics[x.target.kind])} · {x.target.part==='handoff'?uiText('交接 #'):'v'}{x.target.version} · {time(x.updatedAt)}</small></span>
    {x.conversation===c&&<span className="badge">{uiText("当前")}</span>}</button>)}
  </div>;
 }
 const label=target?uiText(topics[target.kind])+' · '+view?.title:uiText('正在读取对话');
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
 // A nested sheet, e.g. a goal on the star map, owns the topic while the page behind it stays put.
 const entryPage=useRef(page);
 const inSourceSheet=sheetTitle&&start.modal&&target&&sameTopic(target,start.target)&&sameTopic(page,entryPage.current);
 const mismatch=!inSourceSheet&&target&&target.part!=='personal'&&target.part!=='goalDraft'&&different&&(target.object!==page.object||target.kind!==page.kind||!target.part&&page.version!==target.version);
 useEffect(()=>ack(true),[page.kind,page.object,page.version]);
 function renderTurn(t:Turn){
  const x=view?.exchanges.find(y=>y.operationId===t.operationId);
  return <article key={t.operationId} className="aa-turn">
   {x?.question&&<div className="aa-question">{x.question}</div>}
   <div className="aa-line aa-caption"><Icon name="sparkle"/>{uiText("辅助记录 · ")}{time(t.startedAt)}
    {x?.answer&&<button className="text-link" onClick={()=>void navigator.clipboard.writeText(x.answer).catch(()=>notify('复制失败，请手动选择正文。'))}>{uiText("复制")}</button>}</div>
   {x?.answer&&<MarkdownDocument text={x.answer} prefix={t.operationId}/>}
   {t.error&&<p role="status" className="aa-warning">{uiLabel(assistantError(t.error))}</p>}
   {unresolved(t)&&!active&&<p>{uiText("上次结果待核对，未自动重发。")}<button className="text-link" disabled={busy} onClick={()=>void reconcile(t.operationId)}>{uiText("核对原操作")}</button></p>}
   {t.state==='failed'&&x?.question&&<button className="text-link" onClick={()=>{if(!input)change(x.question);else notify('已保留当前输入。');}}>{uiText("取回原问题")}</button>}
   <div className="aa-tags">{t.sources.map(s=><button key={s.key} disabled={!s.link} onClick={()=>go(s.link)}><Icon name="book" size={12}/>{sourceTitle(s)} · {uiLabel(levels[s.level])}</button>)}</div>
   {t.suggestions.map(item=><section className="aa-suggestion" key={item.id}>
    <small>{label} · {item.state==='prepared'?uiText('已带入原表单，请在原处核对保存状态'):item.state==='applied'?uiText('已进入原稿'):item.state==='discarded'?uiText('已放弃'):item.state==='unknown'?uiText('待核对'):uiText('待核对采用')}</small>
    <h3>{item.title}</h3><small>{uiLabel({brief:'替换说明书编辑稿全文',selection:'替换所选片段',case:'编辑事项',decision:'记录决定',feedback:'记录反馈',agreement:'编辑工作约定',milestone:'新增节点',review:'验收意见',reviewTask:'准备专业审阅任务',strategy:'Case 内策略',goal:'目标定义',task:'新建任务',knowledge:'知识编辑'}[item.kind])}{uiText(" · 尚需原模块确认")}</small><div className="aa-preview"><MarkdownDocument text={item.text} prefix={item.id}/></div>
    {view?.manualOnly&&item.text&&item.state==='pending'&&<p className="aa-warning">{uiText("本轮涉及知识资料。自动带入会丢失来源，请核对后在原业务页手工办理。")}</p>}
    {!view?.manualOnly&&item.state==='prepared'&&item.text&&<button className="text-link" onClick={()=>void resume(item,t.operationId)}>{uiText("继续编辑原稿")}</button>}
    {item.state==='pending'&&item.text&&<div className="aa-actions">
     {!view?.manualOnly&&<><button onClick={()=>showCandidate({op:t.operationId,item,edit:false})}>{uiText("预览拟改内容")}</button>
     <button className="btn secondary small" onClick={()=>showCandidate({op:t.operationId,item,edit:true})}>{uiText("修改后采用")}</button></>}
     <button onClick={()=>void discard(t.operationId,item.id)}>{uiText("放弃此候选")}</button></div>}
   </section>)}
   {t.activity.length>0&&<details><summary>{uiText("本轮读取与操作记录 · ")}{t.activity.length}</summary>{t.activity.map((a,i)=><p key={i}>{a.label} · {a.state==='saved'?uiText('已保存'):a.state==='unknown'?uiText('待核对'):a.state} {a.before} {a.after&&'→ '+a.after} {time(a.at)} {a.operationId}</p>)}</details>}
   <details><summary>{uiText("本次回答依据与配置")}</summary>{actor} · {t.model.provider} · {t.model.model} · r{t.model.revision} · {uiLabel({done:'已回答',failed:'未完成',cancelled:'已停止',unknown:'待核对'}[t.state])} · {t.operationId}</details>
  </article>;
 }
 const disabled=!input.trim()||!view?.model||busy||conflict||view.stale||unknown||missingTurn||view.historyUnavailable;
 const prompts=(target?.part==='goalDraft'?['整理目标与衡量标准','检查目标还缺哪些条件']:
  target?.part==='personal'?['梳理提问中的目标','找出还需补充的条件']:target?hints[target.kind]:[]).map(uiText);
 function suggest(x:string){change(input?input+'\n'+x:x);area.current?.focus()}
 const switchNotice=mismatch&&<div className="aa-switch">{uiText("仍讨论原对象，当前页面为")}{uiText(topics[page.kind])}。
    <div className="aa-actions"><button onClick={()=>ack(false)}>{uiText("继续原对象")}</button><button className="btn secondary small" onClick={exit}>{uiText("返回当前页面")}</button></div></div>;
 const body=<>
  {sheetTitle&&view&&target&&!history&&<div className="aa-scope">
   <details key={c}>
    <summary>{uiText("本次资料 · ")}{view.authorized.length}{uiText(" 项")}</summary>
    <small>{workspace} · {target.part?uiText(workParts[target.part]):uiText(topics[target.kind])} · {target.kind==='case'&&!target.part?'r':'V'}{target.version}</small>
    <Option name={uiText("资料与范围")} click={()=>setRange('edit')} disabled={conflict||busy}/>
    {view.model&&<Option name={uiText("模型与提供范围")} value={view.model.model} click={()=>go('/settings')}/>}
    <Option name={uiText("本项记录")} disabled={busy} click={()=>void recent()}/>
    <Option name={uiText("另起讨论")} disabled={busy} click={()=>void open(start.target,'new')}/>
   </details>
   <div>{view.title}</div>
  </div>}
  {view&&target&&!sheetTitle&&<div className="aa-context">
   <div className="aa-line"><span>{workspace}</span><span>{uiText("管理辅助")}</span></div>
   <div className="aa-line"><Icon name={target.kind==='workspace'?'home':target.kind==='goal'?'target':target.kind==='knowledge'?'book':target.kind}/>
    <div><strong>{label}</strong><small>{target.kind==='workspace'?(target.part==='personal'?uiText('未建档 · 不自动读取表单'):uiText('本人可见工作')):(target.part?uiText(workParts[target.part]):uiText('对象'))+(!target.part&&['task','case'].includes(target.kind)?' · r':' · v')+target.version+(target.revision?uiText(' / 稿 r')+target.revision:'')}{view.stale?uiText(' · 基准已变化'):''}</small></div>
    <button onClick={()=>setRange('edit')} disabled={conflict||busy}><Icon name="book" size={13}/>{uiText("资料与范围")}</button></div>
   {switchNotice}
   <div className="aa-line aa-model"><div>{view.model?.model??uiText('尚未配置模型')}<small>{view.model?view.model.provider+uiText(' · 提供方处理'):uiText('普通管理可以继续')}</small></div>
    <button className="text-link" onClick={()=>go('/settings')}>{view.model?uiText('模型与提供范围'):uiText('配置模型')}</button></div>
  </div>}
  {sheetTitle&&switchNotice}
  {sheetTitle&&view?.stale&&<div role="alert" className="aa-warning">{uiText("基准已变化，请重新核对。")}</div>}
  {(missingTurn||note||view?.historyUnavailable||unknown)&&<div className="aa-warning" role="status">{missingTurn?
   <>{uiText("未找到本轮提交记录，无法确认是否送达。已保留输入，未自动重发。")}<button className="text-link" disabled={busy} onClick={()=>{
     if(c&&read(pending(c))===pendingId&&keep(pending(c),null)){
      keep(key+'.permit.'+c,null);notify('已保留输入，未重发。再次发送前请核对范围。');
     }
    }}>{uiText("保留为未发送稿")}</button></>:uiLabel(note)||(view?.historyUnavailable?uiText('原记录暂不可用。'):uiText('原操作结果待核对。'))} <button className="text-link" onClick={()=>void reload()}>{uiText("重新读取")}</button></div>}
  {active&&<div role="status" className="aa-progress">{stopping?uiText('正在请求停止'):uiText('正在准备回答，可关闭面板继续工作')}
   {sending&&events.length>0&&<details><summary>{uiText("本轮活动 · ")}{events.length}</summary>{events.map((a,i)=><p key={i}>{a.label} · {a.state==='saved'?uiText('已保存'):a.state==='unknown'?uiText('待核对'):a.state} · {time(a.at)}</p>)}</details>}</div>}
  <div className="aa-scroll-region" ref={scroll}>
   {history?<><div className="aa-line"><div><strong>{uiText("本项记录")}</strong><small>{uiText("按原对象继续，准确来源会重新核对")}</small></div>
    <button className="text-link" onClick={()=>setHistory(null)}>{uiText("返回对话")}</button></div>
    {group('当前对象的对话',history,limit)}

    {history.length>limit&&<button className="text-link" onClick={()=>more(limit+12)}>{uiText("更多对话")}</button>}
    {view&&<button className="text-link" disabled={!!active||unknown||missingTurn||view.historyUnavailable||busy} onClick={()=>askForget(true)}>{uiText("清理当前对话")}</button>}</>:
   view&&target&&!view.turns.length?sheetTitle?<div className="aa-start">
    <h3>{uiText("想从哪里开始？")}</h3>
    {prompts.map(x=><Option key={x} name={x} click={()=>suggest(x)}/>)}
   </div>:<div className="aa-empty"><span><Icon name="sparkle" size={24}/></span><h3>{uiText("本次需要梳理什么？")}</h3>
    <p>{uiText("可以直接提问、解释变化或准备草稿。业务任务交给外部执行，正式动作沿原入口确认。")}</p>
    {prompts.map(x=><button key={x} onClick={()=>suggest(x)}>{x}<Icon name="arrow" size={13}/></button>)}</div>:view?.turns.map(renderTurn)}
  </div>
  {view&&(!sheetTitle||!history)&&<footer className={sheetTitle?'aa-reply':'aa-composer'}>
   {conflict&&c&&<div className="aa-warning aa-compare" role="alert">{uiText("另一窗口已更改输入或资料范围，请核对后选择。")}<details><summary>{uiText("已存输入")}</summary><p>{view.thread.input||uiText('空白')}</p>
     <strong>{uiText("已存临时资料")}</strong><p>{view.thread.scope.temporary||uiText('无')}</p>
     <strong>{uiText("已存资料范围")}</strong><p>{view.catalog.filter(s=>view.authorized.includes(s.key)).map(sourceTitle).join(inEnglish()?', ':'、')||uiText('无')}</p>
    </details>
    {unsavedRange&&<details><summary>{uiText("本窗临时资料与选择")}</summary><p>{unsavedRange.temporary||uiText('无')}</p>
     <p>{uiText("新增选择 ")}{unsavedRange.include.length}{uiText(" 项，排除 ")}{unsavedRange.exclude.length}{uiText(" 项。保留后请打开资料核对。")}</p></details>}
    <div className="aa-actions"><button className="text-link" onClick={()=>{keep(base(c),String(view.thread.revision));compare(false);}}>{uiText("保留本窗输入")}</button>
    <button className="text-link" onClick={()=>{change(view.thread.input);keep(key+'.input.'+c,null);keep(scopeKey(c),null);compare(false);}}>{uiText("使用已存输入")}</button></div>
   </div>}
   {!conflict&&unsavedRange&&<p className="aa-warning">{uiText("本窗资料尚未保存。请先打开资料核对。")}</p>}
   {!!view.turns.length&&!active&&<label><input type="checkbox" checked={restart} onChange={e=>redo(e.target.checked)}/>{uiText("仅按本次重做 ")}<small>{uiText("不带入历史消息和工具结果")}</small></label>}
   {sheetTitle&&!view.model&&<p>{uiText("尚未配置模型　")}<button className="text-link" onClick={()=>go('/settings')}>{uiText("配置模型")}</button></p>}
   <div className={sheetTitle?'td-question':undefined}><textarea ref={area} rows={sheetTitle?1:2} maxLength={30000}
    placeholder={sheetTitle?(view.turns.length?uiText('继续说你的想法…'):uiText('说说你的想法…')):uiText('直接提问，或说说想准备什么草稿…')}
    aria-label={uiText("本项要求")} disabled={busy} value={input} onChange={e=>change(e.target.value)}
    onKeyDown={e=>{
     if(e.key!=='Enter'||e.nativeEvent.isComposing||e.keyCode===229)return;
     if(sheetTitle ? !e.shiftKey : e.ctrlKey||e.metaKey){e.preventDefault();submit()}
    }}/>
    {sheetTitle?active?<button disabled={stopping} aria-label={uiText("停止本轮")} onClick={()=>void stop()}>■</button>:
     <button disabled={disabled} aria-label={uiText("发送")} onClick={submit}>↑</button>:
    <div className="aa-actions"><button onClick={()=>setRange('edit')} disabled={!view||conflict||busy}><Icon name="book" size={13}/>{uiText("资料")}</button>
     <button disabled={busy} onClick={()=>void open(start.target,'new')}><Icon name="plus" size={13}/>{uiText("另起讨论")}</button>
     {active?<button className="btn secondary small" disabled={stopping} onClick={()=>void stop()}>{uiText("停止本轮")}</button>:
      <button className="btn primary small" disabled={disabled} onClick={submit}><Icon name="send" size={13}/>{uiText("发送")}</button>}</div>}
   </div>{!sheetTitle&&<small>{uiText("未发送输入保留在当前对话 · ")}{selection?uiText('已选中说明书片段'):uiText('⌘ / Ctrl + Enter 发送')}</small>}
  </footer>}
  {range&&view&&<RangeDialog initial={windowScope(view.thread.conversation)} pins={pins} w={w} view={view} confirm={range==='send'} onClose={()=>setRange(null)} save={s=>save(s,range==='send')}/>}
  {candidate&&<CandidateDialog item={candidate.item} edit={candidate.edit} close={()=>showCandidate(null)} apply={apply}/>}
  {forget&&view&&c&&<Dialog title={uiText("清理当前对话")} onClose={()=>askForget(false)} isolateCancel><div className="aa-form">{uiText("仅清理这条讨论、输入与候选。正式记录、编辑稿、业务回执和已有备份不变。")}<button className="btn primary" onClick={()=>void client.forget(view).then(()=>{keep(key,null);keep(key+'.input.'+c,null);keep(key+'.permit.'+c,null);keep(scopeKey(c),null);keep(base(c),null);close();}).catch(e=>{askForget(false);notify(assistantError(e));})}>{uiText("确认清理")}</button></div></Dialog>}
 </>;
 if(sheetTitle)return <div className="six aa-compact">
  <Sheet title={uiText(sheetTitle)} close={exit}>{body}</Sheet>
 </div>;
 return <dialog ref={panel} className="aa-panel" aria-label={uiText("本项讨论")} onCancel={e=>{e.preventDefault();if(e.target===panel.current&&!range&&!candidate&&!forget)exit();}}
  onKeyDown={e=>{if(e.key==='Escape'&&!range&&!candidate&&!forget){e.stopPropagation();e.preventDefault();exit();}}}>
  <header className="aa-header"><span><Icon name="sparkle"/></span><div><strong>{start.target.kind==='workspace'?(start.target.part==='goalDraft'?uiText('准备目标草稿'):uiText('讨论个人稿')):uiText(topics[start.target.kind])+uiText(' · 本项讨论')}</strong><small>{history?uiText('本项记录'):label}</small></div>
   <button aria-label={uiText("本项记录")} onClick={()=>void recent()}><Icon name="list"/></button><button aria-label={uiText("关闭本项讨论")} onClick={exit}><Icon name="close"/></button></header>
  {body}
 </dialog>;
}
