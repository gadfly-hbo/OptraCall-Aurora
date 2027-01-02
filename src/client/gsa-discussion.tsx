import {allowInitialApply,markOrigin} from './gsa-calendar.ts';
import {useEffect,useRef,useState,type RefObject} from 'react';
import {useEditing,whileAlone} from './gsa-presence.ts';
import {ImpactReview} from './gsa-impact.tsx';
import type {Impact} from '../shared/gsa.ts';
import {VersionDialog,RewritePanel} from './gsa-versions.tsx';
import type {Versions,RevisionChange} from '../shared/gsa.ts';
import {DraftReview,type ReviewPosition} from './gsa-review.tsx';
import {complete,type DraftTarget,type Content,type ReviewChange} from '../shared/gsa.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {AssistantView,PolicyView} from '../shared/assistant.ts';
import {assistantClient,levels} from './assistant-api.ts';
import {begin,discussionPath,draftCommand,enter,recent,type DiscussionRef} from './gsa-api.ts';
import {createCaseStrategyClient} from './case-strategy-api.ts';
import {readCaseGoal} from './case-goal-api.ts';
import {workDay} from '../shared/daily.ts';
import {markSingle,singleFact,singleSchedule,type ScheduleRow} from './gsa-calendar.ts';
import type {SingleReceipt} from '../shared/gsa.ts';
import {useLinkChanges} from './link-changes.ts';
import {uiText} from './language.ts';

function turnIssue(code:string){
 switch(code){
  case 'GSA_LIMIT':return uiText('剩余额度不足以发出下一次请求。');
  case 'UNBOUNDED':return uiText('无法核实请求上限，已停止发送。');
  case 'REQUEST_LIMIT':return uiText('本轮已达六次请求，已停止发送。');
  case 'RATE_LIMIT':return uiText('服务限流，请稍后再试。');
  case 'PAYMENT':return uiText('服务要求核对付款状态。');
  case 'BALANCE':return uiText('服务账户余额不足。');
  case 'UNSETTLED':return uiText('用量待核对，未自动重发。');
  case 'QUOTA':return uiText('额度受限，具体原因待核对。');
  default:return '';
 }
}
import {Icon} from './ui.tsx';

type Props={directory:ManagementDirectory;caseId:string;draftId:string;go(s:string):void;home():void;menu():void;changed():void;first:RefObject<string>};
type Session=Awaited<ReturnType<typeof enter>>;
export function CaseDiscussions({id,closed,go}:{id:string;closed:boolean;go:Props['go']}){
 const [rows,set]=useState<DiscussionRef[]>([]);
 useEffect(()=>{let live=true;void recent().then(x=>{if(live)set(x.filter(h=>h.target?.caseId===id))},()=>{});return ()=>{live=false}},[id]);
 return <div className="gs-case"><button className="text-link" onClick={()=>go('/?view=discussion'+(closed?'':'&case='+id))}>
 {uiText(closed?'另开讨论':'讨论新意图')}</button>
 {rows.map(h=><button className="text-link" key={h.draftId} onClick={()=>go(discussionPath(h.draftId))}>{uiText('继续讨论')} · {h.intent}</button>)}</div>
}

function Coverage({w,target}:{w:string;target:NonNullable<DraftTarget>}){
 const [lines,set]=useState<string[]>([]),[failed,fail]=useState(false);
 useEffect(()=>{
  const c=new AbortController(),id=target.caseId;
  void Promise.all([readCaseGoal(w,id,c.signal),createCaseStrategyClient().view(w,id,c.signal)]).then(([goal,work])=>{
   if(c.signal.aborted)return;
   if(goal.item.revision!==target.version||work.item.revision!==target.version){fail(true);return}
   const g=goal.definition;
   set([g?g.name+' · V'+g.version:uiText('尚未关联主目标'),...work.strategies.map(s=>s.name),
    ...work.tasks.map(({item:x})=>x.name+' · '+uiText(x.status==='done'?'已完成':x.status==='terminated'?'已终止':x.status==='review'?'待验收':'在办'))]);
  },()=>{if(!c.signal.aborted)fail(true)});
  return ()=>c.abort();
 },[w,target.caseId,target.version]);
 return <section className="gs-panel"><strong>{uiText('当前目标与已有工作')}</strong>
 {failed?<p>{uiText('本案资料未核全，请返回原案核对。')}</p>:lines.map((s,i)=><p key={i}>{s}</p>)}</section>
}

function Outline({content:c}:{content:Content}){
 const nodes=c.nodes??[],actions=nodes.filter(x=>x.kind==='action');
 return <>
 <section><small>{uiText('拟定目标')}</small><p>{nodes.find(x=>x.kind==='goal')?.title??uiText('待讨论')}</p></section>
 <section><small>{uiText('策略方向')}</small>{nodes.filter(x=>x.kind==='strategy').map((s,i)=><div key={s.nodeId}><p>S{i+1}　{s.title}</p>
 {actions.map((a,j)=>a.parent===s.nodeId&&<details key={a.nodeId}><summary>A{j+1}　{a.title} · {a.assignee||uiText('待分工')}</summary>
 <p>{a.due||uiText('未排期')}</p><p>{a.brief||uiText('说明待补充')}</p></details>)}</div>)}</section>
 {!!actions.length&&<small>{uiText('行动分工')} · {actions.length}</small>}
 {!!c.constraints.length&&<section><small>{uiText('已记录的条件')}</small>{c.constraints.map((s,i)=><p key={i}>{s}</p>)}</section>}
 {!!c.questions.length&&<section><small>{uiText('待定')}</small>{c.questions.map((s,i)=><p key={i}>{s}</p>)}</section>}
 </>
}

function authorized(p:PolicyView,v:AssistantView){
 const g=p.grant;
 return !!(p.valid&&v.model?.revision===p.modelRevision&&p.state==='active'&&g?.business&&
  (g.mode==='workspace'||g.mode==='custom'&&g.source==='space'||g.mode==='work'&&g.object==='gsa:'+v.thread.conversation));
}

export function Discussion({directory:d,draftId,caseId,first,go,menu,home,changed}:Props){
 const api=assistantClient(d.workspace.id,d.actor.id);
 const storage=['aurora.gsa.submit',d.workspace.id,d.actor.id,draftId].join('/');
 const [pending,remember]=useState(()=>{try{return draftId&&localStorage.getItem(storage)||''}catch{return ''}});
 const [notice,report]=useState('');
 const [occupied,notify]=useState(false);
 const [impact,inspect]=useState<Impact>();
 const [history,display]=useState<{entries:Versions;key:string}>();
 const [fallback,watch]=useState(true);
 const [session,set]=useState<Session>(),[input,edit]=useState(''),[busy,lock]=useState(!!draftId);
 const [message,warn]=useState(''),[sending,track]=useState(''),[confirm,ask]=useState(false),[continuing,resume]=useState(false);
 const [allowWork,work]=useState(false),[cap,limit]=useState(300000);
 const [invalid,hide]=useState(false),[conflict,hold]=useState(false),[disconnected,offline]=useState(false);
 const active=useRef(false),writing=useRef(false),messages=useRef<HTMLDivElement>(null);
 const attempt=useRef({text:'',op:crypto.randomUUID()}),sequence=useRef(0),reading=useRef(0);
 const view=session?.view,plan=view?.planning,policy=session?.policy,conversation=session?.ref.conversation??'';
 const item=d.cases.find(x=>x.id===(session?.ref.target?.caseId??caseId));
 const target=session?.ref.target??(item?{caseId:item.id,version:item.revision}:null);
 const blocked=invalid||disconnected||conflict||!!plan?.restricted||!!view?.stale||!!view?.historyUnavailable||!!draftId&&!plan||
  !!(target||caseId)&&(!item||item.status==='closed'||item.revision!==target?.version);
 const position=useRef<ReviewPosition>({scroll:0,selected:''});
 const preview=plan?.generated&&!continuing&&!blocked&&!input&&!view?.thread.input&&!view?.active;
 const mayType=useEditing(draftId,!!session&&!preview);
 const last=view?.turns.at(-1),unknown=last?.state==='unknown';
 const waiting=sending||view?.active;
 const grant=!!(policy&&view&&view.model&&!authorized(policy,view));
 const repeatOnce=policy?.grant?.mode==='once'&&policy.grant.object==='gsa:'+conversation&&!!last;
 const content=!blocked?plan?.content:undefined;
 const choices=content?.cases??[];
 const single=content?.single,receipt=plan?.singleReceipt;
 const [dates,chooseDates]=useState({day:'',due:'',today:''});
 const [schedule,showSchedule]=useState<ScheduleRow>();
 const past=[dates.day,dates.due].some(date=>date&&date<workDay());
 const w=d.workspace.id,a=d.actor.id;
 useEffect(()=>{
  let live=true;
  showSchedule(undefined);
  if(receipt?.day&&single)void singleSchedule(w,a,receipt,'read').then(row=>{if(live)showSchedule(row)});
  return ()=>{live=false};
 },[receipt,single,w,a]);
 const original=session?.ref.intent;
 function apply(s:Session,keep=false){
  inspect(undefined);display(undefined);set(s);hide(false);offline(false);hold(false);ask(false);
  if(!keep)edit(s.view.thread.input||(!s.view.turns.length&&s.view.thread.revision===1?s.ref.intent:''));
 }
 async function run(fn:()=>Promise<void>){
  if(writing.current)return;
  writing.current=true;lock(true);warn('');sequence.current++;
  try{await fn()}catch(e){
   if(!active.current)return;
   inspect(undefined);
   const code=e instanceof Error?e.message:'';
   if(['REVISION_CONFLICT','OPERATION_CONFLICT','BUSY'].includes(code))hold(true);
   else if(code==='FORBIDDEN')hide(true);
   else offline(true)
  }finally{writing.current=false;if(active.current){lock(false);track('')}}
 }
 async function send(s:Session,text:string,approve=false){
  const c=s.ref.conversation;
  let v=s.view,p=s.policy;
  if(!v.model||!authorized(p,v)&&!approve||v.stale||v.historyUnavailable||!v.planning||v.planning.restricted||v.planning.content.cases?.length)return;
  const operationId=crypto.randomUUID();
  if(approve){
   p=await api.savePolicy(p.revision,{type:'grant',operation:operationId,range:v.range,modelRevision:v.model.revision,
    grant:{mode:allowWork?'work':'once',business:true,knowledge:false,future:false}},c);
   v=await api.request(c);
  }
  if(!active.current||!v.model||v.thread.revision!==s.view.thread.revision||v.draftRevision!==s.view.draftRevision||
     v.planning?.restricted||v.range!==s.view.range&&!approve||v.thread.target.part!=='gsa')throw Error('REVISION_CONFLICT');
  if(v.thread.input!==text){
   const before=v;
   v=await api.request(c,'edit',{input:text,scope:v.thread.scope,revision:v.thread.revision});
   if(v.range!==before.range||v.draftRevision!==before.draftRevision||v.model?.revision!==before.model?.revision)throw Error('REVISION_CONFLICT');
  }
  if(!active.current||!v.model)return;
  set({...s,view:v,policy:p});track(operationId);ask(false);
  const result=await api.request(c,'send',{revision:v.thread.revision,operationId,range:v.range,modelRevision:v.model.revision,
   expectedDraftRevision:v.draftRevision,maxTokens:cap});
  if(!active.current)return;
  apply({...s,view:result,policy:p});
  resume(true);
 }
 useEffect(()=>{
  active.current=true;
  let live=true;
  if(pending){lock(false);first.current=''}
  else if(draftId)void enter(d,draftId).then(s=>{
   if(!live)return;
   apply(s);lock(false);
   // Only a fresh, explicit gesture owns this one-shot send. URL and reload never do.
   if(first.current===draftId){
    first.current='';
    if(!s.view.turns.length&&!s.view.thread.input)void run(()=>send(s,s.ref.intent));
   }
  },async()=>{
   if(!live)return;
   first.current='';
   try{
    const saved=await api.submission(draftId);
    if(live&&saved.state==='committed'){arrive(saved);return}
   }catch{/* An unverified draft remains hidden. */}
   if(live){hide(true);lock(false);warn('讨论暂不可读，请核对身份和当前空间。')}
  });
  return ()=>{active.current=false;live=false};
 },[draftId]);
 useEffect(()=>{const el=messages.current;if(el)el.scrollTop=el.scrollHeight},[view?.turns.length,view?.exchanges.length,sending]);
 function recheck(change:string){
  if(!session||writing.current||document.hidden)return;
  // A slow read still owns the next fallback tick. A real access
  // invalidation or user operation always supersedes that read.
  if(change==='lost'&&reading.current&&reading.current===sequence.current)return;
  const token=++sequence.current;
  reading.current=token;
  let expired=false;
  const timeout=window.setTimeout(()=>{
   expired=true;
   if(active.current&&token===sequence.current)hide(true);
  },6000);
  if(change==='access')hide(true);
  void api.request(conversation).then(next=>{
   if(expired||!active.current||token!==sequence.current)return;
   if(next.planning?.restricted||next.range!==view?.range||next.stale||next.historyUnavailable)hide(true);
   // An open editor still belongs to its original revision. On save the
   // Host records a private copy instead of overwriting a newer window.
   else if(preview&&position.current.editing&&next.draftRevision!>=view.draftRevision!&&!next.thread.input&&!next.active)return;
   else if(view.thread.revision!==next.thread.revision||view.draftRevision!==next.draftRevision)hold(true);
   else if(view.active&&!next.active)apply({...session,view:next});
   else hide(false);
  },()=>{if(active.current&&token===sequence.current)hide(true)}).finally(()=>{
   window.clearTimeout(timeout);
   if(reading.current===token)reading.current=0;
  });
 }
 useLinkChanges(!!view,change=>{
  if(change==='lost')watch(true);
  if(change==='ready')watch(false);
  if(['access','ready','work','lost'].includes(change))recheck(change);
 });
 useEffect(()=>{
  if(!view||!fallback||!view.turns.length)return;
  // The change feed can be unavailable on older or busy Hosts. Never
  // retry sends. Only refresh visibility while this discussion is open.
  const timer=window.setInterval(()=>recheck('lost'),2000);
  return ()=>window.clearInterval(timer);
 },[fallback,session,impact]);
 useEffect(()=>{
  if(blocked)inspect(undefined);
 },[blocked]);
 // A preview is never resumed by browser navigation.
 const ticket=useRef('');
 useEffect(()=>{
  ticket.current=impact?.key??'';
  return ()=>{if(ticket.current)void api.dropPreview(conversation,ticket.current).catch(()=>{})};
 },[impact?.key]);
 function submit(){
  if(!input.trim()||input.length>30000||busy||blocked||waiting||unknown||choices.length)return;
  if(!session){
   void run(async()=>{
    if(attempt.current.text!==input)attempt.current={text:input,op:crypto.randomUUID()};
    const id=await begin(input,target,attempt.current.op);
    if(active.current){first.current=id;go(discussionPath(id))}
   });
  }else if(view?.model)void run(()=>send(session,input,grant));
 }
 async function refresh(){
  const updated=await enter(d,draftId);
  const pending=updated.view.turns.find(t=>t.state==='unknown');
  if(pending&&!updated.view.active)updated.view=await api.request(updated.ref.conversation,'reconcile',{operationId:pending.operationId});
  const done=updated.view.exchanges.some(x=>x.question===input&&!view?.exchanges.some(y=>y.operationId===x.operationId)&&
   updated.view.turns.some(t=>t.operationId===x.operationId&&t.state==='done'));
  apply(updated,!!input&&!done);
 }
 async function choose(destination:DraftTarget){
  if(!session||!view)return;
  const fresh=await api.request(conversation);
  if(fresh.range!==view.range||fresh.planning?.restricted||fresh.thread.revision!==view.thread.revision)throw Error('REVISION_CONFLICT');
  await draftCommand({action:'choose',operationId:crypto.randomUUID(),draftId,expectedRevision:view.draftRevision,target:destination});
  const next=await enter(d,draftId);
  apply(next);
  if(destination)edit(next.ref.intent);
 }
 // A resumed composer can have a server-side value. Clearing it must be a
 // revision-checked edit before the Host can bind a preview or quick action.
 async function cleared(){
  if(!view||input.trim())throw Error('REVISION_CONFLICT');
  const current=view.thread.input?await api.request(conversation,'edit',{input:'',scope:view.thread.scope,revision:view.thread.revision}):view;
  if(current.thread.input||current.range!==view.range||current.draftRevision!==view.draftRevision||
     current.planning?.restricted||current.stale||current.active)throw Error('REVISION_CONFLICT');
  return current;
 }
 async function generate(){
  if(!session)return;
  const current=await cleared();
  const result=current.planning?.generated?current:await api.request(conversation,'generate',{
   revision:current.thread.revision,range:current.range,expectedDraftRevision:current.draftRevision});
  apply({...session,view:result});resume(false);
 }
 async function calculate(picks=impact?.picks??{}){
  if(!session||!view||!preview||input)return;
  const result=await api.impactPreview(conversation,{revision:view.thread.revision,range:view.range,
   expectedDraftRevision:view.draftRevision,key:impact?.key??'',picks});
  if(result.draftId!==draftId||result.revision!==view.draftRevision)throw Error('REVISION_CONFLICT');
  if(active.current){inspect(result);notify(false);report('')}
 }
 async function leaveImpact(later=false){
  if(!impact)return;
  await api.dropPreview(conversation,impact.key);ticket.current='';
  inspect(undefined);if(later)home();
 }
 function arrive(saved:import('../shared/gsa.ts').Submission){
  if(!active.current)return;
  const {caseId,operationId}=saved;
  changed();go('/cases/'+caseId);
  // A normal Case entry still opens the latest receipt. Refresh and Back
  // on this history entry must retain the exact submission, even after V2.
  const h=window.history;
  h.replaceState({...h.state,gsaReceipt:{caseId,draftId,operationId}},'',location.href);
  try{
   if(localStorage.getItem(storage)===operationId){
    localStorage.removeItem(storage);
    if(saved.intents.length)allowInitialApply(operationId);
   }
  }catch{/* The committed receipt remains readable without automatic scheduling. */}
 }
 async function commit(){
  if(!impact||!view||input||!preview||impact.counts.pending||pending)return;
  notify(false);report('');
  const done=await whileAlone(draftId,async()=>{
   if(!active.current)return;
   const prior=localStorage.getItem(storage);
   if(prior){remember(prior);return}
   const op=crypto.randomUUID();
   try{localStorage.setItem(storage,op)}catch{report('无法保存操作号，未提交。');return}
   try{markOrigin(d.workspace.id,d.actor.id,draftId,op)}catch{/* Preserve the core submission even when the calendar is unavailable. */}
   try{
    const saved=await api.submit(conversation,draftId,op,{key:impact.key,picks:impact.picks,
     revision:view.thread.revision,expectedDraftRevision:impact.revision,range:view.range});
    arrive(saved);
   }catch(e){
    if(!active.current)return;
    const code=e instanceof Error?e.message:'';
    if(['REVISION_CONFLICT','OPERATION_CONFLICT','INVALID_INPUT','INVALID_STATE','FORBIDDEN'].includes(code)){
     // A rejected preview can have lost its sources. Mask it before the
     // receipt read, even when the read fails or is delayed.
     hide(true);inspect(undefined);
     const result=await api.submission(draftId,'').catch(()=>null);
     if(result?.state==='committed'){arrive(result);return}
     if(result?.state==='absent'){
      localStorage.removeItem(storage);
      const live=await api.request(conversation);
      if(!active.current)return;
      if(session&&live.range===view.range&&!live.planning?.restricted&&!live.stale&&!live.historyUnavailable)
       apply({...session,view:live},true);
      report(code==='INVALID_STATE'||code==='INVALID_INPUT'?'未提交，改动已回滚。请核对草稿。':'预览已失效，请重新核对。');
      return;
     }
    }
    remember(op);inspect(undefined);
   }
  });
  if(!done)notify(true);
 }
 async function recover(){
  const result=await api.submission(draftId,pending).catch(async e=>{
   if(e instanceof Error&&e.message==='REVISION_CONFLICT')return api.submission(draftId);
   throw e;
  });
  if(result.state==='committed')arrive(result);
  else if(result.state==='absent'){
   localStorage.removeItem(storage);
   report('原操作未提交，请重新审阅。');
  }
 }
 async function discard(){
  if(!impact||!view||input||!preview)return;
  notify(false);
  const done=await whileAlone(draftId,async()=>{
   const result=await draftCommand({action:'discard',operationId:crypto.randomUUID(),draftId,
    expectedRevision:impact.revision,threadRevision:view.thread.revision});
   if(result.discarded!==true)throw Error('UNKNOWN');
  });
  if(!done){notify(true);return}
  inspect(undefined);home();
 }
 async function loadVersions(key:string){
  if(!session||!view||input.trim())return;
  const current=await cleared();
  const entries=await api.versions(conversation,{key,revision:current.thread.revision,range:current.range,expectedDraftRevision:current.draftRevision});
  if(!active.current)return;
  if(current!==view)set({...session,view:current});
  display({entries,key});
 }
 async function revise(change:RevisionChange){
  if(!session||!view||input.trim())return;
  const current=await cleared();
  const result=await api.request(conversation,'review',{operationId:crypto.randomUUID(),change,
   revision:current.thread.revision,range:current.range,expectedDraftRevision:current.draftRevision});
  if(!active.current)return;
  if(result.draftRevision!==current.draftRevision!+1)throw Error('REVISION_CONFLICT');
  apply({...session,view:result});
  if(change.type==='restore'){position.current={scroll:0,selected:''};resume(false);}
  else warn(change.index===null?'已保留原值。':'已按你的选择修改。');
 }
 async function saveReview(change:ReviewChange){
  if(!session||!view||!preview||!view.draftRevision)return false;
  let saved=false;
  await run(async()=>{
   try{
    const next=await api.request(conversation,'review',{operationId:crypto.randomUUID(),
     revision:view.thread.revision,range:view.range,expectedDraftRevision:view.draftRevision,change});
    if(!active.current)return;
    if(!next.planning?.savedCopy&&next.draftRevision!==view.draftRevision&&next.draftRevision!==view.draftRevision!+1)throw Error('REVISION_CONFLICT');
    apply({...session,view:next});saved=true;
   }catch(e){
    if(!(e instanceof Error&&e.message==='INVALID_INPUT'))throw e;
   }
  });
  return saved;
 }
 async function arrange(r:SingleReceipt,how:'enter'|'repair'){
  const result=await singleSchedule(w,a,r,how,localStorage,undefined,async()=>{
   const current=await api.request(conversation);
   if(!active.current||current.stale||current.active||current.historyUnavailable||current.planning?.restricted||
      current.planning?.singleReceipt?.origin!==r.origin||current.draftRevision!==r.revision||
      current.planning.localDay!==workDay())return;
   const fact=await singleFact(w,a,r);
   if(active.current&&current.planning.localDay===workDay())return fact;
  });
  if(active.current)showSchedule(result);
 }
 async function createTask(){
  if(!single||!view||!session||past)return;
  if(dates.today!==workDay()){ask(false);warn('日期已变化，请重新核对。');return}
  const current=await cleared(),fresh=await api.request(conversation);
  if(fresh.thread.input||fresh.thread.revision!==current.thread.revision||fresh.draftRevision!==view.draftRevision||!fresh.planning?.content.single||
    fresh.planning.restricted||fresh.range!==view.range||fresh.active)throw Error('REVISION_CONFLICT');
  if(!active.current)return;
  if(fresh.planning.singleReceipt){apply({...session,view:fresh});return}
  const origin=crypto.randomUUID();
  if(dates.day)markSingle(w,a,draftId,origin);
  let result;
  try{
   result=await api.single(conversation,{draftId,revision:fresh.thread.revision,expectedDraftRevision:fresh.draftRevision,
    range:fresh.range,origin,...dates});
   const r=result.receipt;
   if(r.draftId!==draftId||r.origin!==origin||r.day!==dates.day||r.due!==dates.due||r.revision!==fresh.draftRevision)throw Error('UNKNOWN');
  }catch(error){
   // Unknown POST outcome. Only read the original operation, never resend.
   const read=await api.request(conversation);
   if(!active.current)return;
   apply({...session,view:read});
   if(!read.planning?.singleReceipt&&!read.planning?.restricted){
    if(read.stale||read.historyUnavailable)throw error;
    warn('未查到建单回执，请核对日期、时钟和当前版本。');
   }
   return;
  }
  if(!active.current)return;
  const r=result.receipt;
  if(!r.day){changed();go('/tasks/'+r.taskId);return}
  if(result.created)await arrange(r,'enter');
  const after=await api.request(conversation);
  if(!active.current)return;
  apply({...session,view:after});changed();
 }
 if(pending)return <div className="gs-page"><div className="gs-wrap"><section className="gs-panel">
  <h2>{uiText('提交结果待核')}</h2><p>{uiText('操作号')} · {pending}</p>
  {notice?<><p>{uiText(notice)}</p><button onClick={()=>location.reload()}>{uiText('返回审阅')}</button></>:
  <button className="gs-primary" disabled={busy} onClick={()=>void run(recover)}>{uiText('查询原回执')}</button>}
  {disconnected&&<p role="alert">{uiText('暂时无法查询，请稍后重试。')}</p>}
 </section></div></div>;
 const maySend=!busy&&!blocked&&!waiting&&!unknown&&!choices.length&&!!input.trim()&&input.length<=30000&&(!view||!!view.model)&&
  Number.isSafeInteger(cap)&&cap>0&&cap<=1000000;
 const heading=preview?'初稿':blocked?'待核对':waiting?'正在讨论…':'讨论中';
 return <div className="gs-page"><div className="gs-wrap">
 <header className="gs-flow"><button className="sx-icon sx-mobile" aria-label={uiText('打开导航')} onClick={menu}><Icon name="menu"/></button>
 <button onClick={()=>go(target?'/cases/'+target.caseId:'/cases')}>Case</button>
 {['讨论意图','审阅 GSA','提交办理'].map((x,i)=><span key={x} aria-current={i===(preview&&impact?2:preview?1:0)?'step':undefined}><b>{i+1}</b>{uiText(x)}</span>)}</header>
 <div className="gs-title"><h1>{item?.name||content?.nodes?.find(n=>n.kind==='goal')?.title||original||uiText('讨论新意图')}</h1><span>{uiText(heading)}{preview?' V'+view?.draftRevision:''}</span></div>
 {history&&content&&view?.draftRevision&&!waiting&&<VersionDialog caseLabel={id=>view.authorized.includes('focus:'+id)?d.cases.find(c=>c.id===id)?.name:undefined} entries={history.entries} selected={history.key}
 current={content} revision={view.draftRevision} busy={busy} close={()=>display(undefined)} select={key=>void run(()=>loadVersions(key))}
 restore={key=>void run(()=>revise({type:'restore',key}))}/>}
 {notice&&<p role="alert">{uiText(notice)}</p>}
 {preview&&impact&&content?<ImpactReview submit={()=>void run(commit)} occupied={occupied} reset={()=>notify(false)} value={impact} content={content} busy={busy}
  materials={view!.catalog.filter(s=>s.level==='full'&&s.key.startsWith('knowledge:')&&view!.authorized.includes(s.key))}
  choose={(id,x)=>void run(()=>calculate({...impact.picks,[id]:x}))}
  back={()=>void run(()=>leaveImpact())} later={()=>void run(()=>leaveImpact(true))} discard={()=>void run(discard)}/>:
  preview&&content?<DraftReview draftId={draftId} materials={view!.catalog.filter(s=>s.level==='full'&&s.key.startsWith('knowledge:')&&view!.authorized.includes(s.key))} revision={view!.draftRevision!} savedCopy={!!plan.savedCopy} versions={()=>void run(()=>loadVersions(''))} content={content} linked={plan.linkedGoal} busy={busy} position={position}
  save={saveReview} back={()=>resume(true)} later={home} impact={()=>void run(()=>calculate())}/>:<div className="gs-grid"><div className="gs-chat"><div className="gs-messages" ref={messages}>
 {target&&<Coverage w={d.workspace.id} target={target}/>}
 {blocked&&original&&<p className="gs-mine">{original}</p>}
 {view?.exchanges.map(x=>{
  const turn=view.turns.find(t=>t.operationId===x.operationId);
  if(blocked||turn?.state!=='done')return x.question!==original&&x.question!==input?<p key={x.operationId} className="gs-mine">{x.question}</p>:null;
  const effect=turn.draftEffect;
  const version=effect&&effect.state!=='unchanged'?effect.revision:undefined;
  return <section key={x.operationId}><p className="gs-mine">{x.question}</p>
   <div className="gs-answer"><strong>✦　Aurora</strong><p>{x.answer}</p>
   {effect&&<div><small>{effect.state==='unchanged'?uiText('尚未写入草稿，可继续补充。'):
    effect.state==='choice'?uiText(plan?.decision?.turn===x.operationId?'建议待本人选择':'当时仅提出建议'):
    uiText(effect.state==='matched'?'候选已记录':'草稿已保存')+' · V'+effect.revision}</small>
    {effect.state==='saved'&&version&&content?<button className="text-link" disabled={busy||!!waiting||!!input.trim()||unknown}
     onClick={()=>void run(()=>loadVersions('v'+version))}>{uiText('查看更改')}</button>:null}</div>}
   {!!turn?.sources.length&&<details><summary>{uiText('查看依据')} · {turn.sources.length}</summary>
   {turn.sources.map(s=><p key={s.key}>{s.link.startsWith('/')&&!s.link.startsWith('//')?<button className="text-link" onClick={()=>go(s.link)}>{s.title}</button>:s.title} · {uiText(levels[s.level])}</p>)}</details>}</div></section>
 })}
 {!blocked&&plan?.savedCopy&&<p role="status">{uiText('另一窗口已更新。你的修改已另存为副本。')}</p>}
 {content&&plan?.decision&&!waiting&&<RewritePanel content={content} decision={plan.decision} busy={busy||!!input.trim()}
 choose={index=>void run(()=>revise({type:'resolve',turn:plan.decision!.turn,index}))}/>}
 {waiting&&<p className="gs-mine">{input}</p>}
 {!blocked&&!!choices.length&&<div className="gs-panel"><strong>{uiText('这次讨论属于哪一案？')}</strong>
 {d.cases.filter(c=>choices.includes(c.id)&&c.status!=='closed').map(c=><button key={c.id} disabled={busy} onClick={()=>void run(()=>choose({caseId:c.id,version:c.revision}))}>{c.name} · r{c.revision}</button>)}
 <button disabled={busy} onClick={()=>void run(()=>choose(null))}>{uiText('独立讨论')}</button></div>}
 {single&&!waiting&&<div className="gs-panel"><strong>{receipt&&receipt.revision!==view?.draftRevision?uiText('原独立任务'):single.title}</strong>
 {receipt?<><p>{uiText('任务已建')} · {receipt.due?uiText('截止日期')+' '+receipt.due:uiText('无截止')}</p>
 <p role="status">{!receipt.day?uiText('未排期'):schedule?.state==='placed'?uiText('已安排')+' · '+schedule.day:
  schedule?.state==='removed'?uiText('安排已移除'):schedule?.state==='expired'?uiText('安排日期已过'):
  schedule?.state==='done'?uiText('已完成'):uiText('安排待核')+' · '+receipt.day}</p>
 {schedule?.state==='missing'&&receipt.revision===view?.draftRevision&&<button disabled={busy} onClick={()=>void run(()=>arrange(receipt,'repair'))}>{uiText('补办安排')}</button>}
 {receipt.day&&<button disabled={busy} onClick={()=>void run(async()=>showSchedule(await singleSchedule(w,a,receipt,'read')))}>{uiText('核对安排')}</button>}
 <button onClick={()=>go('/tasks/'+receipt.taskId)}>{uiText('查看任务')}</button></>:<>
 <p>{uiText('不关联 Case 或策略')}</p>
 {confirm?<><label>{uiText('本人安排')} <input type="date" min={workDay()} value={dates.day} disabled={busy} onChange={e=>chooseDates({...dates,day:e.target.value})}/></label>
 <label>{uiText('截止日期')} <input type="date" min={workDay()} value={dates.due} disabled={busy} onChange={e=>chooseDates({...dates,due:e.target.value})}/></label>
 <p>{uiText(past?'日期已过，请核对日期。':dates.day?'确认后建单并尝试写入本人日历。':'只建任务，未排期。')}</p>
 <button disabled={busy||!!input.trim()||past||unknown} onClick={()=>void run(createTask)}>{uiText('确认新建独立任务')}</button>
 <button disabled={busy} onClick={()=>ask(false)}>{uiText('取消')}</button></>:<>
 <p>{single.day?uiText('本人安排')+' '+single.day:uiText('未排期')} · {single.due?uiText('截止日期')+' '+single.due:uiText('无截止')}</p>
 <button disabled={busy||!!input.trim()||unknown} onClick={()=>{chooseDates({day:single.day||'',due:single.due,today:workDay()});ask(true)}}>{uiText('核对任务与日期')}</button></>}</>}</div>}
 {!blocked&&view?.thread.input&&input!==view.thread.input&&<details><summary>{uiText('上次暂存的意见')}</summary><p>{view.thread.input}</p></details>}
 {message&&<p role="alert">{uiText(message)}</p>}
 {(blocked||unknown)&&!waiting&&!busy?<div className="gs-panel" role="status">
 <strong>{uiText(conflict?'另一窗口已更新讨论':unknown||disconnected?'回执待核对':'部分资料或原案已不可读')}</strong>
 <p>{uiText(plan?.generated&&!continuing&&!input?
  conflict?'请载入最新草稿。编辑框中未保存的修改不会恢复。':'请核对最新草稿。不会自动重发，编辑框中未保存的修改不会恢复。':
  '保留本人输入，不自动重发。')}</p>
 {draftId&&<button onClick={()=>void run(refresh)}>{uiText(conflict?'载入最新版':'核对进度')}</button>}
 <button onClick={()=>go('/?view=discussion')}>{uiText('另开讨论')}</button></div>:
 !blocked&&view&&!view.model?<div className="gs-panel"><strong>{uiText('没有可用模型')}</strong><p>{uiText('原话已保留。仍可从首页显式新建任务或目标。')}</p>
 <button onClick={home}>{uiText('返回首页')}</button><button onClick={()=>void run(refresh)}>{uiText('核对进度')}</button></div>:
 !blocked&&view&&policy&&grant&&!waiting?<div className="gs-panel">
 <strong>{uiText('本轮资料使用')}</strong><p>{policy.model}</p>
 <p>{uiText(repeatOnce?'核对原讨论、当前输入和资料范围，仅允许下一次发送。':'授权会替换现有助手授权，并停止持续学习。仅允许本次输入与所列业务资料，不包含知识与记忆。')}</p>
 <details><summary>{uiText('核对资料范围')} · {view.catalog.length}</summary>{view.catalog.map(s=><p key={s.key}>{s.title} · {uiText(levels[s.level])}</p>)}</details>
 {!repeatOnce&&<label><input type="checkbox" checked={allowWork} onChange={e=>work(e.target.checked)}/> {uiText('在本讨论后续回合沿用此范围')}</label>}
 <button disabled={!maySend} onClick={submit}>{uiText(allowWork?'授权本讨论并发送':'允许本次并发送')}</button>
 </div>:null}
 {!blocked&&last&&!waiting&&['cancelled','failed'].includes(last.state)&&<p role="status">{uiText(last.state==='cancelled'?'本轮已停止':'本轮未完成，输入已保留。')} {last.state==='failed'&&turnIssue(last.localBudget?'GSA_LIMIT':last.error)}</p>}
 </div>
 <div className="gs-editor">
 <textarea aria-label={uiText('继续补充…')} placeholder={uiText('继续补充…')} value={input} readOnly={!mayType||busy||!!waiting||!!unknown||blocked} onChange={e=>{edit(e.target.value);ask(false)}}
 onKeyDown={e=>{if(e.key!=='Enter'||e.shiftKey||e.nativeEvent.isComposing||e.keyCode===229)return;e.preventDefault();if(!e.repeat&&!grant&&maySend)submit()}}/>
 {input.length>30000&&<p role="alert">{uiText('请缩短至 30000 字以内，原文已保留。')}</p>}
 <div className="gs-tools"><small>{uiText('仅本人可见')}</small>
 {view?.model&&!blocked&&<details><summary>{uiText('本轮上限')} · {cap}</summary>
 <label>{policy?.model} · Token <input type="number" disabled={busy} value={cap} min={1} max={1000000} onChange={e=>limit(Number(e.target.value))}/></label></details>}
 {view?.active&&!sending&&<button className="text-link" onClick={()=>void run(refresh)}>{uiText('核对进度')}</button>}
 {waiting?<button className="text-link" onClick={()=>void api.request(conversation,'stop',{operationId:waiting}).then(()=>{if(!sending)void run(refresh)},()=>warn('请核对本轮进度。'))}>{uiText('停止')}</button>:
 <button aria-label={uiText('发送')} className="gs-send" disabled={!maySend||grant} onClick={submit}><Icon name="arrow" size={18}/></button>}</div></div>
 </div>
 <section className="gs-recap"><h2>✦　{uiText('当前讨论要点')}{view?.draftRevision?' · V'+view.draftRevision:''}</h2>
 {single?<p>{uiText('独立任务')} · {single.title}</p>:content?<Outline content={content}/>:<p>{uiText('暂无可展示方案')}</p>}
 {!single&&<button className="gs-primary" disabled={busy||blocked||!content||!complete(content)||!!waiting||!!input.trim()||unknown||!plan?.generated&&last?.state!=='done'}
 onClick={()=>void run(generate)}>{uiText(plan?.generated?'查看初稿':'确认讨论，生成初稿')}</button>}
 {content&&view?.draftRevision&&view.draftRevision>1?<button className="text-link" disabled={busy||!!waiting||!!input.trim()||unknown}
 onClick={()=>void run(()=>loadVersions(''))}>{uiText('版本')} {view.draftRevision}</button>:null}
 <small>{uiText(single?receipt?'后续讨论不会更改已建任务。':'确认后才会创建独立任务。':
  input.trim()&&content&&complete(content)?'请先发送或清空意见。':'此时不会创建正式任务。')}</small>
 <button className="text-link" disabled={busy||blocked&&!!input.trim()||!session&&!!input.trim()} onClick={()=>void run(async()=>{
  if(session&&!blocked&&!unknown&&(input!==view?.thread.input||!input&&view?.thread.revision===1)){
   await api.request(conversation,'edit',{input,revision:session.view.thread.revision,scope:session.view.thread.scope});
  }
  home();
 })}>{uiText('稍后继续')}</button>
 </section></div>}</div></div>
}
