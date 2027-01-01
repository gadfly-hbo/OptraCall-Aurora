import {BusinessFolder} from './business.tsx';
import {ImportedAssignment} from './entrusted.tsx';
import {TaskHelp} from './memory-work.tsx';
import type {EmailPreview} from "../shared/dispatch.ts";
import {LinkTask,request} from "./personal-link.tsx";
import {uiText,uiLabel} from './language.ts';
import {KnowledgeActions} from './six-knowledge.tsx';
import {RequestMail} from './dispatch-gap.tsx';
import {MailReview,submitMail,discardMail,useMailStatus,MailStatus} from './dispatch-mail.tsx';
import {DispatchDialog,usePackets,RegisterDialog} from './dispatch-dialog.tsx';
import {ReplyButton} from './dispatch-replies.tsx';
import {LatestDelivery} from './six-mail.tsx';
import {FactDialog,RequestDialog} from './collaboration.tsx';
import {useContext,useEffect,useRef,useState} from 'react';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {TaskRoot} from '../shared/root-contracts.ts';
import type {TaskDetail} from '../shared/task-contracts.ts';
import type {BriefController,BriefGuard} from './brief-state.ts';
import type {CollaborationController} from './collaboration-state.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {TaskForm,type TaskFormRequest} from './task-forms.tsx';
import {BriefDocument,BriefSidebar,BriefVersionReader,ImportDialog} from './brief.tsx';
import {BriefPicker,ExactReferenceReader,useReferenceStates,referenceKey,referenceLabel} from './brief-sources.tsx';
import {MaterialReader,MaterialNotice,materialRangeLabel,materialKindLabel,materialTitle,materialVersion} from './material-sources.tsx';
import {createTaskClient} from './task-api.ts';
import {createBriefClient} from './brief-api.ts';
import {TaskProcess} from './tasks.tsx';
import {taskStatusLabels} from './task-status.tsx';
import {TaskStrategyPanel} from './case-strategies.tsx';
import {HandoffReader,CollaborationPanel,lastSent} from './collaboration.tsx';
import {SelfForm,useSelf} from './self-completions.tsx';
import {otherTaskWrites} from './self-completion-storage.ts';
import {OutcomeEntry} from './knowledge-work.tsx';
import {DeliveryPanel} from './deliveries.tsx';
import {AddToday} from './daily.tsx';
import {Writing} from './writing.tsx';
import {usePolicy} from './assistant-policy.tsx';
import {Option,Sheet,Spark} from './six-layer.tsx';
import {Icon,formatTime,errorText} from './ui.tsx';
import './task-desk.css';

type Props={checkingTask:boolean;verifyingSave:boolean;registered(revisions:{from:number;to:number}):void;desk:{fromCalendar?:boolean;returnToMore():void;directory:ManagementDirectory;read(id:string):void;children:TaskRoot[]};detail:TaskDetail;b:BriefController;c:CollaborationController;readonly:boolean;incoming:boolean;canNew:boolean;
 navigate(url:string):void;form(request:TaskFormRequest):void;back():void;saved(t:TaskRoot):void;retry():void};
function PrivateNote({w,actor,id,close}:{w:string;actor:string;id:string;close():void}){
 const state=usePolicy(w,actor),p=state.policy;
 const [base,start]=useState<typeof p>(),[value,change]=useState('');
 useEffect(()=>{if(p&&!base){start(p);change(p.notes[id]??'')}},[p,base]);
 return <Sheet title={uiText("本人备注")} close={close}><div className="td-stack">
 <textarea data-focus aria-label={uiText("本人备注")} rows={8} maxLength={5000} value={value} disabled={!base} onChange={e=>change(e.target.value)}/>
 <small>{uiText("仅本人可见，不用于讨论或交接。")}</small>
 {state.error&&<p role="alert">{uiLabel(state.error)}</p>}
 <button className="sx-main" disabled={!base} onClick={()=>void state.save({type:'note',task:id,text:value},'',base).then(ok=>{if(ok)close()})}>{uiText("保存备注")}</button></div></Sheet>
}
function CompareDraft({b,close}:{b:BriefController;close():void}){
 const v=b.view!,e=b.editor!,n=e.baseVersion;
 const [original,set]=useState<typeof v.current>(null),[failed,fail]=useState(false),[count,retry]=useState(0);
 useEffect(()=>{
  if(!n||n===v.current?.version)return;
  const abort=new AbortController();fail(false);
  void createBriefClient().version(v.item.workspaceId,v.item.id,n,abort.signal).then(r=>{if(!abort.signal.aborted)set(r.version)},()=>{if(!abort.signal.aborted)fail(true)});
  return ()=>abort.abort();
 },[n,v.current?.version,count]);
 const awaiting=!!n&&n!==v.current?.version&&!original;
 function copy(title:string,x:typeof e|typeof v.draft|typeof v.current){
  return x&&<section><small>{title}</small><p className="td-text">{x.body||uiText('空白正文')}</p>
  {x.references.map(r=><div key={referenceKey(r)}>{referenceLabel(r)} {'version' in r?'V'+r.version:''}</div>)}
  {x.materials?.map((m,i)=><div key={i}>{'title' in m?materialTitle(m):materialKindLabel(m.reference.kind)} · {materialRangeLabel(m)}</div>)}</section>
 }
 return <Sheet title={b.conflict?uiText('保留两份内容'):uiText('和保存版比较')} style="panel" close={close}><div className="td-stack td-compare">
 {awaiting&&<p>{failed?uiText('暂时无法读取原版'):uiText('正在读取原版')} {failed&&<button onClick={()=>retry(x=>x+1)}>{uiText("重试")}</button>}</p>}
 {n!==v.current?.version&&copy(uiText('原来依据的 V')+n,original)}
 {copy(uiText('当前保存的 V')+v.current?.version,v.current)}
 {v.draft&&v.draft.revision!==e.draftRevision&&copy(uiText('另一处保留的本人稿'),v.draft)}
 {copy(uiText('我的本人稿'),e)}
 {b.conflict&&<button className="sx-main" disabled={!b.canWrite||awaiting} onClick={()=>void b.rebase().then(()=>{b.setEditing(true);close()})}>{uiText("核对过了，继续改我的稿")}</button>}
 </div></Sheet>
}

function BuddyDispatch({id,space,refresh}:{id:string;space:string;refresh:()=>void}){
 const [draft,set]=useState<EmailPreview>(),[notice,show]=useState(''),[busy,hold]=useState(false);
 const lock=useRef(false);
 const [fragment,changeFragment]=useState(location.hash);
 useEffect(()=>{
  const changed=()=>changeFragment(location.hash);
  window.addEventListener('hashchange',changed);
  return ()=>window.removeEventListener('hashchange',changed);
 },[]);
 useEffect(()=>{
  set(undefined);if(!fragment)return;
  show('');
  const key=fragment.match(/^#buddy-send\/([a-f0-9-]{36})$/u)?.[1];
  if(!key||location.pathname!=='/tasks/'+id)return;
  let active=true;
  request<EmailPreview>({op:'resumeDispatch',id,key}).then(d=>{if(active)set(d)},()=>{
   if(active)show('外发预览已失效。请在 Buddy 重新核对。');
  });
  return ()=>{active=false};
 },[id,space,fragment]);
 function close(){
  changeFragment('');
  history.replaceState(history.state,'',location.pathname);
  set(undefined);
 }
 async function send(){
  if(lock.current||!draft||fragment!==location.hash)return;
  lock.current=true;hold(true);
  try{
   const result=await submitMail(space,id,draft);
   show(result.state==='accepted'&&result.registered?'独立端已发送，请在这里查看回信。':'请在外发与往来核对原结果，勿重发。');
  }catch{show('预览失效或结果待核，请先核对原记录。')}
  finally{lock.current=false;close();hold(false)}
 }
 useEffect(()=>{
  if(notice&&!fragment)refresh();
 },[notice,fragment]);
 return <>{notice&&<p role="status">{uiText(notice)}</p>}
  {draft&&<MailReview opener={null} value={draft} busy={busy} close={()=>{if(!lock.current){discardMail(space,id,draft);close()}}} submit={()=>void send()}/>}</>;
}

import {PlanHistory} from './gsa-plans.tsx';
export function TaskDesk({registered,checkingTask,verifyingSave,desk,detail,b,c,readonly,incoming,canNew,navigate,form,back,saved,retry}:Props){
 const t=detail.item,w=t.workspaceId,id=t.id,v=b.view,e=b.editor,s=v?.current;
 const self=useSelf(t),facts=self.view,actor=v?.actor.id;
 const [slot,mountSlot]=useState<HTMLSpanElement|null>(null);
 const [panel,open]=useState(''),[mode,act]=useState<'complete'|'correct'>();
 const [refIndex,preview]=useState(0),[handoff,see]=useState(''),[message,say]=useState('');
 const [undo,keep]=useState<{before:BriefGuard;after:BriefGuard}>();
 const [discuss,talk]=useState(false),[warning,warn]=useState(false);
 const editing=b.editing&&!!v&&!!e;
 const shell=useRef<HTMLDivElement>(null);
 const close=()=>{if(panel==='source'||panel==='material')updateNotices(n=>n+1);open('')};
 function read(){if(editing&&(b.dirty||v?.draft))b.retain();talk(false);act(undefined);b.setEditing(false);close()}
 function edit(){if(b.canWrite){close();b.edit()}}
 // During the post-save readback an immediate click or Enter must not bypass the read guard.
 const deferredEdit=useRef<{element:HTMLElement;revision:number;version:number}|null>(null);
 function enterDocument(element:HTMLElement){
  if(verifyingSave&&s&&!mode&&!panel&&(!b.conflict||b.followingReceipt)&&!b.pending){
   deferredEdit.current={element,revision:t.revision,version:s.version};
  }else edit();
 }
 useEffect(()=>{
  const request=deferredEdit.current;
  if(!request)return;
  if(request.element!==document.activeElement||request.revision!==t.revision||request.version!==s?.version||
     panel||mode||editing||b.pending||b.conflict&&!b.followingReceipt||b.readFailure||b.storageFailure||document.querySelector('dialog[open]')){
   deferredEdit.current=null;return;
  }
  if(verifyingSave)return;
  deferredEdit.current=null;
  if(b.canWrite)edit();
 });
 function taskForm(kind:'follow'|'rename'|'edit'){
  const create=kind==='follow';
  return <TaskForm key={kind} directory={desk.directory} request={{
   desk:{kind,source:t,version:s?.version??0},
   ...(create?{mode:'create',followupOf:id,initialReferences:[],...(t.caseId?{caseId:t.caseId}:{})}:{mode:'edit',task:detail})
  }} onClose={close} refreshDirectory={retry} onSaved={item=>{
   close();
   if(create){retry();desk.read(item.id)}else saved(item)
  }}/>
 }
 const parentOk=detail.parent.state==='none'||detail.parent.state==='ready'&&detail.parent.item.status!=='closed';
 const local=!readonly&&!!v&&!b.readFailure&&self.ready&&facts?.item.revision===t.revision&&(detail.externalHistory==='never'||facts.canCorrect&&facts.qualification==='known_local')&&!!c.view&&!c.failed;
 let pending=true;try{pending=otherTaskWrites(w,id)}catch{/* unreadable receipts block new actions */}
 const eligible=local&&!pending&&!b.pending;
 const mail=useMailStatus(id,c.view?.revision),packets=usePackets(c);
 const received=packets.source?.code&&packets.source.version?packets.source:null;
 const active=!received&&eligible&&facts?.canComplete&&!mail.held&&mail.ready;
 const round=c.view?.handoffs.find(h=>h.id===c.view?.currentHandoffId);
 const feedback=round&&c.view?.facts.findLast(f=>f.handoffId===round.id&&f.applied&&!['sent','copied','exported'].includes(f.kind));
 const request=round&&c.view?.requests.findLast(r=>r.handoffId===round.id&&r.state==='prepared');
 const question=!request&&feedback&&!c.view?.requests.some(x=>x.handoffId===round?.id&&x.kind==='clarification'&&x.state!=='cancelled'&&x.createdAt>=feedback.recordedAt)&&['question','awaiting_reply','blocked'].includes(feedback.kind);
 const unlocked=!!round&&!c.view?.facts.some(f=>f.handoffId===round.id&&['github','device'].includes(f.source));
 const canSend=canNew&&s&&parentOk&&!readonly&&!pending&&!b.pending&&!b.dirty&&!b.busy&&!b.readFailure&&!b.conflict&&
  c.canWrite&&!c.failed&&c.view&&!c.view.handoffs.length&&!c.view.priorHistoryUnknown&&mail.ready&&!mail.held&&!incoming&&
  !['review','changes','done','terminated'].includes(t.status);
 const changed=()=>{mail.refresh();packets.refresh();retry()};
 const current=facts?.current,done=t.status==='done',ended=done||t.status==='terminated';
 const [version,showVersion]=useState<number>();
 const sent=c.view&&lastSent(c.view);
 const adopted=c.view?.handoffs.find(h=>h.id===c.view?.adoptedHandoffId);
 const parent=detail.parent.state==='ready'?detail.parent.item:null;
 function openParent(){
  if(!parent)return;
  if(panel)close();
  navigate('/cases/'+parent.id);
 }
 const meta=[t.dueDate,t.owner&&(t.owner.kind!=='local'||t.owner.id!==actor)?t.owner.name:'',t.priority==='normal'?'':uiText(t.priority==='high'?'高优先级':'低优先级'),t.purpose].filter(Boolean);
 const materials=editing?e.materials:s?.materials;
 const refs=editing?e.references:s?.references;
 const [epoch,updateNotices]=useState(0);
 const states=useReferenceStates(refs??[],epoch);
 const source=refs?.[refIndex];
 const known=[...(v?.draft?.materials??[]),...(s?.materials??[])];
 const canSave=b.canWrite&&!b.conflict;
 const reuse=useContext(KnowledgeActions);
 useEffect(()=>{
  const input=reuse?.pending;
  if(!input||input.task!==id||checkingTask||b.busy||!v&&!b.readFailure||v&&v.item.id!==id)return;
  reuse.pick();
  if(!v||readonly||!canSave||!parentOk||ended||b.pending){say('当前无法编辑，未加入知识。');return}
  const materials=e?.materials??v.draft?.materials??v.current?.materials??[];
  edit();
  const ref=input.source.reference;
  if(ref.kind==='knowledge'&&!materials.some(m=>m.reference.kind==='knowledge'&&m.reference.id===ref.id&&m.reference.version===ref.version)){
   b.change({materials:[...materials.map(({reference,range})=>({reference,range})),input.source]});
  }
 },[reuse?.pending,id,v,b.busy,b.pending,b.readFailure,checkingTask,readonly,canSave,parentOk,ended]);
 const title=t.name;
 const [termination,reason]=useState('');
 useEffect(()=>{
  reason('');
  if(t.status!=='terminated')return;
  const ctrl=new AbortController();
  void createTaskClient().history(w,id,undefined,ctrl.signal).then(r=>{
   if(!ctrl.signal.aborted)reason(r.events.find(x=>x.action==='task_terminated')?.reason??'')
  },()=>{});
  return()=>ctrl.abort();
 },[t.status,t.revision,w,id]);
 const letters=panel==='letters'||panel==='send';
 const lastView=useRef({editing,mode,discuss,letters});
 useEffect(()=>{
  const prior=lastView.current;lastView.current={editing,mode,discuss,letters};
  const root=shell.current;if(!root||discuss||document.querySelector('dialog[open]'))return;
  if(!prior.discuss)root.scrollTop=0;
  const selector=editing?'[name=briefBody]':mode?'textarea':letters?'.td-bar button':
   prior.editing||prior.mode||prior.letters?'.td-doc, .td-blank, .td-resume':null;
  if(selector)(root.querySelector<HTMLElement>(selector)??root.querySelector('button'))?.focus({preventScroll:true});
 },[editing,mode,discuss,letters]);
 useEffect(()=>{
  function key(event:KeyboardEvent){
   if(event.key!=='Escape'||event.isComposing||document.querySelector('dialog[open]')||!shell.current?.getClientRects().length)return;
   if(panel||editing||mode){event.preventDefault();if(panel)close();else read()}
  }
  document.addEventListener('keydown',key,true);return()=>document.removeEventListener('keydown',key,true)
 });
 if(panel==='letters')return <div ref={shell} className="td-reader td-letters">
  <header className="td-bar"><button onClick={close}><Icon name="back"/>{uiText(" 返回任务")}</button></header>
  <h2>{title}</h2>
  <section id="mail-correspondence" className="mail-correspondence" aria-label={uiText("在途回执与协作往来")}>
   <CollaborationPanel compact c={c} b={b} canNew={canNew} onReadBrief={showVersion} onEditBrief={edit}/>
  </section>
  {(!received||round)&&<DeliveryPanel mail round="" onPrepare={d=>form({mode:'create',name:d.name,initialBody:d.body,reviewOf:{...d.source,expectedRevision:d.sourceRevision},...(t.caseId?{caseId:t.caseId}:{})})}
   task={t} collaboration={c.view} blocked={readonly||c.failed} saved={saved} refresh={retry}/>}
  {version!==undefined&&<BriefVersionReader workspaceId={w} id={id} number={version} onClose={()=>showVersion(undefined)}/>}
 </div>;
 const history=<Option name={uiText("版本与记录")} click={()=>open('history')}/>;
 const more=<button data-task-more={!editing||undefined} className="sx-icon" aria-label={editing?uiText('编辑选项'):uiText('更多操作')} onClick={()=>open('menu')}>···</button>;
 return <div ref={shell} className="td-reader">
 <header className="td-bar">
 <button onClick={mode||editing?read:back}><Icon name="back"/> {mode?uiText('返回'):editing?uiText('保留稿并返回'):desk.fromCalendar?uiText('返回日历'):uiText('返回列表')}</button>
 {!mode&&<>
 {!panel&&!discuss&&!readonly&&!b.pending&&(editing||!round)&&<Spark name={editing?uiText('辅助编写工作要求'):uiText('梳理任务进展')} disabled={!canSave} click={()=>{edit();talk(true)}}/>}
 {editing?<button className="sx-main" disabled={!canSave} onClick={()=>ended&&!e.reason.trim()?open('metadata'):void b.save()}>{uiText("保存新版")}</button>:
 mail.held?null:
 mail.latest?.state==='rejected'&&canNew&&!round&&s&&mail.ready?<button className="sx-main" onClick={()=>open(sent?'letters':'send')}>{uiText("修改重试")}</button>:
 round&&sent&&s&&sent.briefVersion!==s.version&&canNew&&unlocked&&mail.ready&&!pending?<button className="sx-main" onClick={()=>open('send')}>{uiText("交接新版")}</button>:
 round&&question&&unlocked?<button className="sx-main" disabled={!c.canWrite} onClick={()=>open('reply')}>{uiText("答复")}</button>:
 received&&!round?<button className="sx-main" onClick={()=>open('letters')}>{uiText("查看往来")}</button>:
 canSend?<><button className="sx-main" onClick={()=>open('send')}>{uiText("外发任务")}</button>{active&&<button onClick={()=>act('complete')}>{uiText("完成")}</button>}</>:
 active?<button className="sx-main" onClick={()=>act('complete')}>{uiText("完成")}</button>:
 done&&parentOk&&!readonly?<button className="sx-main" onClick={()=>open('create')}>{uiText("建后续")}</button>:
 t.status==='terminated'&&eligible&&parentOk?<button className="sx-main" onClick={()=>open('restore')}>{uiText("恢复")}</button>:
 !round&&(incoming||detail.externalHistory==='recorded')?<button className="sx-main" onClick={()=>open('letters')}>{uiText("查看往来")}</button>:null}
 {!editing&&(t.status==='review'||t.status==='changes')&&<span ref={mountSlot}/>}
 {more}</>}
 </header>
 {panel==='rename'?taskForm('rename'):<h2>{editing||mode?title:<button disabled={readonly} onClick={()=>open(ended||!parentOk?'edit':'rename')}>{title}</button>}</h2>}
 {!readonly&&<BuddyDispatch key={id} id={id} space={t.workspaceId} refresh={()=>{changed();c.refresh()}}/>}
 {panel==='send'&&(!mail.ready||mail.held||!c.view||!s)&&<Sheet title={uiText("核对外发记录")} style="panel" close={close}>
 <p>{uiText("请先核对原交接和已保存要求。")}</p><Option name={uiText("查看往来")} click={()=>open('letters')}/></Sheet>}
 {panel==='send'&&c.view&&s&&mail.ready&&!mail.held&&<>
 <DispatchDialog key={id+':'+s.version+':'+c.view.revision} onClose={close} onEditBrief={edit} onSubmit={ok=>{if(ok)registered({from:t.revision,to:t.revision+1});changed()}} {...(round&&mail.delivered?.operationId===round.id?{original:mail.delivered}:{})} c={c} b={b} history={packets} kind={round?'update':'initial'} predecessor={round??null}/>
 </>}
 {panel==='register'&&<RegisterDialog history={packets} c={c} onClose={close} onSaved={close}/>}
 {panel==='reply'&&round&&<RequestDialog c={c} h={round} kind="clarification" onClose={close}/>}
 {panel==='fact'&&round&&<FactDialog c={c} h={round} kind="progress" onClose={close}/>}
 {panel==='stop'&&round&&<RequestDialog c={c} h={round} kind="stop" onClose={close}/>}
 {panel==='edit'&&taskForm('edit')}
 {panel==='create'&&taskForm('follow')}
 {(panel==='associate'||panel==='terminate'||panel==='restore')&&
  <TaskForm key={panel} directory={desk.directory} request={{mode:panel,task:detail}} onClose={close} back={()=>open('detail')}
   refreshDirectory={retry} onSaved={next=>{close();saved(next)}}/>}
 {parent&&<button className="td-meta" onClick={openParent}>{parent.name}</button>}
 {parent&&t.caseId&&!editing&&!mode&&<PlanHistory key={w+id} w={w} actor={desk.directory.actor.id} caseId={t.caseId} task={id} go={navigate} editable={!!active&&parentOk} clean={!!canSend} revision={t.revision}/>}
 {parent&&!!meta.length&&'　'}
 {!!meta.length&&<button className="td-meta" onClick={()=>open('detail')}>{meta.join('　')}</button>}
 {readonly&&<p role="status">{uiText("正在核对任务信息 ")}<button onClick={retry}>{uiText("重新读取")}</button></p>}
 {self.failed&&<p role="alert">{uiText("自办资格暂不可读 ")}<button onClick={self.reload}>{uiText("重试")}</button></p>}
 {b.readFailure&&<p role="alert">{uiText("工作要求暂不可读 ")}<button onClick={b.refresh}>{uiText("重试")}</button></p>}
 {b.storageFailure&&<p role="alert">{uiText("本设备无法保全原稿，请先复制文字并恢复存储。")}</p>}
 {b.pending&&!b.busy?<p role="alert">{uiText("保存结果待核对 ")}<button disabled={!b.canRecover} onClick={()=>void b.save(true)}>{uiText("核对说明书原结果")}</button></p>:
 b.failure&&!b.conflict&&<p role="alert">{uiLabel(errorText[b.failure])??uiText('原稿保留，尚未保存。')} <button onClick={b.refresh}>{uiText("核对最新基准")}</button></p>}
 {message&&<p role="status">{uiLabel(message)}</p>}
 {mode&&facts&&actor&&<SelfForm key={mode} view={facts} actor={actor} action={mode} inline={mode==='complete'} saved={saved} close={read} refresh={self.reload} blocked={!local}/>}
 {!mode&&!editing&&current&&<section className="td-result"><small>{uiText("已完成")}</small><p className="td-text">{current.note}</p>
 {eligible&&facts.canCorrect&&<button className="text-link" onClick={()=>act('correct')}>{uiText("更正并恢复")}</button>}</section>}
 {t.status==='terminated'&&<p>{uiText("已终止")}{termination?' · '+termination:''}　<button className="text-link" onClick={()=>open('process')}>{uiText("查看终止记录")}</button></p>}
 {!editing&&!mode&&<>
 {(mail.error||mail.held||mail.latest?.state==='rejected')&&<MailStatus state={mail} id={id} workspaceId={w} current={false} returned={false} refresh={changed}/>}
 {panel!=='send'&&!!packets.items.length&&<p>{uiText("已准备 V")}{packets.items[0]!.version}{uiText("，尚未转交。 ")}<button className="text-link" disabled={!c.canWrite||mail.held} onClick={()=>open('register')}>{uiText("登记交接")}</button></p>}
 {received?<section className="sx-exchange">
  <small>{uiText("导入自 ")}{received.source} · {received.code} · v{received.version}</small>
  {v?.draft?.body&&<div className="td-text"><strong>{uiText("本人稿摘录 · 要求以原信为准")}</strong>
   <p>{v.draft.body.slice(0,500)}{v.draft.body.length>500?'…':''}</p></div>}
  {received.files.map(f=><div key={f.id}><a className="text-link" href={'/api/contents/'+f.id+'/bytes'} download={f.name}>{f.name}</a></div>)}
  <ImportedAssignment key={id} task={id} workspaceId={w} blocked={readonly||c.failed||ended||!parentOk}/>
 </section>:packets.source&&<small>{uiText("导入自 ")}{packets.source.source}{uiText(" · 本人稿")}</small>}
 {round&&<section className="sx-exchange">
  {c.view?.nativeMail&&<p>{uiText("由 WorkBuddy 原生邮箱发出。请在 Buddy 核对回信与补交通知，回这里验收。")}</p>}
  <small>{round.recipient}　<button className="text-link" onClick={()=>see(round.id)}>{uiText("交接 V")}{round.briefVersion}</button></small>
  {feedback?feedback.source==='email'?<small>{uiText("　已收回信")}</small>:<p className="td-text">{feedback.evidence}</p>:<p>{uiText("已交接，尚待对方确认。")}</p>}
  {mail.delivered&&<BusinessFolder w={w} task={id} inline/>}
  {request&&<><p className="td-text">{uiText("待转达 · ")}{request.message}</p>
   <RequestMail request={request} disabled={!c.canWrite} refresh={changed}/></>}
  <div className="sx-correspond">
  {mail.delivered&&<ReplyButton sender={mail.delivered} workspaceId={w} task={id} changed={r=>{if(r)registered(r);changed()}}/>}
  {unlocked&&<button className="text-link" disabled={!c.canWrite} onClick={()=>open('fact')}>{uiText("补录反馈")}</button>}
 </div></section>}
 {(sent||incoming||detail.externalHistory==='recorded'||t.status==='review'||t.status==='changes')&&<LatestDelivery slot={slot} task={t} collaboration={c.view} blocked={readonly||c.failed} saved={saved} refresh={retry} history={()=>open('letters')}/>}
 </>}
 {c.failed?<p role="alert">{uiText("交接记录暂不可核 ")}<button onClick={retry}>{uiText("重试")}</button></p>:
 s&&sent&&(sent.briefVersion!==s.version||adopted?.briefVersion!==s.version)&&<p className="td-versions">{uiText("本地 V")}{s.version} · <button className="text-link" onClick={()=>see(sent.id)}>{uiText("已交接 V")}{sent.briefVersion}</button>
  {' · '}{adopted?<button className="text-link" onClick={()=>see(adopted.id)}>{uiText("已采用 V")}{adopted.briefVersion}</button>:uiText('采用未登记')}
 </p>}
 {b.conflict?<p className="td-warning">{uiText("保存基准已变化，你的稿件仍在。 ")}<button className="text-link" onClick={()=>open('compare')}>{uiText("核对两份内容")}</button></p>:
 !editing&&!mode&&!b.pending&&b.dirty&&<p>{uiText("有一份本人稿，尚未保存为新版。 ")}<button className="text-link td-resume" disabled={!canSave} onClick={edit}>{uiText("继续写")}</button></p>}
 {editing?<section className="td-editor">
 <div><button onClick={()=>open('sources')}>{uiText("＋ 引用资料")}</button><small>{b.dirty?uiText('本人稿'):e.baseVersion?uiText('从 V')+e.baseVersion+uiText(' 编辑'):uiText('首稿')}</small></div>
 <Writing b={b} compact={{discuss,close:()=>talk(false)}}>{null}</Writing>
 {warning&&<p>{uiText("已从本人稿移除，请核对涉及的正文。")}</p>}
 {undo&&undo.after.generation===b.guard()?.generation&&<button className="text-link" disabled={!canSave} onClick={async()=>{if(await b.replace(undo.before.start,'撤销外部全文',undo.after))keep(undefined)}}>{uiText("撤销替换")}</button>}
 </section>:s?.body?<div className="td-doc" onBlur={()=>{deferredEdit.current=null}} role="group" aria-label={uiText("工作要求")} tabIndex={0} onKeyDown={ev=>{if(ev.key==='Enter'&&!ev.nativeEvent.isComposing&&ev.target===ev.currentTarget){ev.preventDefault();enterDocument(ev.currentTarget)}}} onClick={ev=>{if(!mode&&!(ev.target as Element).closest('a,button,summary')&&!window.getSelection()?.toString())enterDocument(ev.currentTarget)}}><BriefDocument version={s}/></div>:
 !mode&&v&&!b.pending&&!b.dirty&&!b.conflict&&<button className="td-blank" onClick={edit} disabled={!canSave}>{uiText("写下工作要求")}</button>}
 <div className="td-sources">
 {refs?.map((r,i)=>{
  const original=[...s?.references??[],...v?.draft?.references??[]].find(x=>referenceKey(x)===referenceKey(r)&&('version' in x?x.version:0)===('version' in r?r.version:0));
  return <button key={referenceKey(r)} onClick={()=>{preview(i);open('source')}}><Icon name="file"/>{referenceLabel(original??r)} {'version' in r?' V'+r.version:''}
   {states[referenceKey(r)]!=='准确版本可读'&&<span className="td-alert">{uiLabel(states[referenceKey(r)])}</span>}</button>
 })}
 {materials?.map((m,i)=>{
  const match=known.find(x=>canonicalJson(m.reference)===canonicalJson(x.reference)&&canonicalJson(m.range)===canonicalJson(x.range));
  return <button key={i} onClick={()=>{preview(i);open('material')}}><Icon name="file"/>{match?materialTitle(match):materialKindLabel(m.reference.kind)} {match&&materialVersion(match.versionLabel)} · {materialRangeLabel(m)}<MaterialNotice selection={{reference:m.reference,range:m.range}} epoch={epoch}/></button>
 })}
 </div>
 {!editing&&!mode&&!readonly&&v&&<LinkTask key={id} id={id} workspace={v.item.workspaceId}/>}
 {detail.followupOf&&<button className="text-link" onClick={()=>desk.read(detail.followupOf!)}>{uiText("查看原任务")}</button>}
 {desk.children.map(child=><p key={child.id}><button className="text-link" onClick={()=>desk.read(child.id)}>{uiText("后续 · ")}{child.name}</button></p>)}
 {panel==='menu'&&<Sheet title={editing?uiText('编辑选项'):uiText('更多操作')} style="popup" close={close}>
 {editing?<><Option name={uiText("和保存版比较")} click={()=>open('compare')}/><Option name={uiText("修改说明与提供者")} click={()=>open('metadata')}/><Option name={uiText("粘贴外部全文")} click={()=>open('import')}/>
 {b.dirty&&<Option name={uiText("放弃本人稿")} click={()=>open('discard')}/>}</>:<>
 {canNew&&<Option name={uiText("外发与往来")} click={()=>open(received||!c.view||c.view.handoffs.length||c.view.priorHistoryUnknown||!s||!mail.ready||mail.held||pending||!parentOk||c.failed||!c.canWrite?'letters':'send')}/>}
 {question&&unlocked&&<Option name={uiText("答复")} click={()=>open('reply')}/>}
 {unlocked&&round&&c.canWrite&&<Option name={uiText("请求停止")} click={()=>open('stop')}/>}
 <Option name={uiText("任务详情")} click={()=>open('detail')}/><Option name={uiText("编辑要求")} click={edit}/></>}
 {history}
 {current&&<OutcomeEntry w={w} name={title} onOpen={()=>{desk.returnToMore();close()}} note={current.note??''} origin={{kind:'self',taskId:id,record:current.id,version:current.taskRevision}}/>}
 {!editing&&<>{actor&&<Option name={uiText("本人备注")} click={()=>open('note')}/>}<AddToday compact id={id}/>
 {active&&<Option name={uiText("终止任务…")} click={()=>open('terminate')}/>}</>}
 </Sheet>}
 {panel==='detail'&&<Sheet title={uiText("任务详情")} close={close}><div className="td-stack">
 <small>{t.code} · {uiLabel(taskStatusLabels[t.status])} · {t.creator.name}{uiText(" 创建于 ")}{formatTime(t.createdAt)}</small>
 <strong>{title}</strong>{t.summary&&<p className="td-text">{t.summary}</p>}
 <div>{uiText("负责人　")}{t.owner?.name??uiText('待指定')}</div><div>{uiText("期望日期　")}{t.dueDate??uiText('未设置')}</div>
 <div>{uiText("优先级　")}{uiLabel({high:'高',normal:'普通',low:'低'}[t.priority])}</div><div>{uiText("用途　")}{t.purpose||uiText('未设置')}</div>
 <Option name={uiText("编辑任务信息")} click={()=>open('edit')}/>
 {t.caseId?<><p>{uiText("主 Case　")}{parent?<button className="text-link" onClick={openParent}>{parent.name}</button>:uiText('暂不可读')}</p><TaskStrategyPanel task={t} navigate={navigate} changed={retry} blocked={readonly}/></>:detail.canAssociate&&<Option name={uiText("关联 Case")} click={()=>open('associate')}/>}
 <BusinessFolder w={w} task={id}/>
 {!readonly&&actor&&<TaskHelp key={w+actor+id+t.revision} w={w} actor={actor} id={id} revision={t.revision}/>}
 {history}</div></Sheet>}
 {panel==='note'&&actor&&<PrivateNote w={w} actor={actor} id={id} close={close}/>}
 {panel==='compare'&&v&&e&&<CompareDraft b={b} close={close}/>}
 {panel==='sources'&&v&&e&&<Sheet title={uiText("引用资料")} close={close}><div className="td-stack">
 <BriefPicker unified={close} workspaceId={w} caseId={t.caseId} projectId={t.projectId} references={e.references} materials={e.materials??[]} knownMaterials={known}
 disabled={!canSave} onChange={references=>{warn(references.length<e.references.length);b.change({references})}} onMaterialsChange={materials=>{warn(materials.length<(e.materials?.length??0));b.change({materials})}}/>
 </div></Sheet>}
 {panel==='material'&&materials?.[refIndex]&&<MaterialReader selection={materials[refIndex]} onClose={close}/>}
 {panel==='source'&&source&&<ExactReferenceReader reference={source} onClose={close}/>}
 {panel==='metadata'&&e&&<Sheet title={uiText("修改说明与提供者")} close={close}><div className="td-stack">
 <label>{uiText("修改说明")}{ended?uiText(' · 结束后纠错必填'):''}<textarea data-focus value={e.reason} maxLength={5000} onChange={ev=>b.change({reason:ev.target.value})}/></label>
 <label>{uiText("原文提供者")}<input value={e.providedBy} maxLength={200} onChange={ev=>b.change({providedBy:ev.target.value})}/></label>
 <button className="sx-main" onClick={close}>{uiText("返回编辑")}</button></div></Sheet>}
 {panel==='import'&&<ImportDialog b={b} imported={before=>{const after=b.guard();if(after)keep({before,after})}} onClose={close}/>}
 {panel==='discard'&&v&&<Sheet title={uiText("放弃本人稿")} style="panel" close={close}><div className="td-stack">{s?uiText('将恢复当前正式版，原稿保留副本。'):uiText('尚无正式版。放弃后将清空本人稿，原稿保留副本。')}
 <button className="sx-main" disabled={!canSave} onClick={async()=>{if(await b.replace({...s??{body:'',providedBy:'',references:[]},resetReason:true},'放弃前的本人稿',b.guard()))read();else say('基准已变化，请核对。')}}>{s?uiText('恢复正式版内容'):uiText('确认放弃')}</button></div></Sheet>}
 {panel==='history'&&<Sheet title={uiText("版本与记录")} close={close}><div className="td-stack">
 {b.backups.length>0&&<details><summary>{uiText("保留的本人稿副本")}</summary>
 {b.backups.map((x,i)=><section key={i}>
 <small>{uiText(x.label)} · {formatTime(x.at)} · {x.editor.baseVersion?'V'+x.editor.baseVersion:uiText('首稿')}</small>
 <p className="td-text">{x.editor.body||uiText('空白正文')}</p>
 {x.editor.references.map(r=><p key={referenceKey(r)}>{referenceLabel(r)} {'version'in r?'V'+r.version:''}</p>)}
 {x.editor.materials?.map((m,j)=><p key={j}>{materialKindLabel(m.reference.kind)} {'version'in m.reference?'V'+m.reference.version:''} · {materialRangeLabel(m)}</p>)}
 <button className="text-link" disabled={!canSave} onClick={async()=>{if(await b.replace({...x.editor,restoreReason:x.editor.reason},'恢复副本前的本人稿',b.guard()))close();else say('当前稿未改动，请核对基准。')}}>{uiText("恢复到本人稿，保留现稿副本")}</button>
 </section>)}</details>}
 <Option name={uiText("全部记录")}  click={()=>open('process')}/>
 {facts?.history.map(r=><div key={r.id}><small>{r.action==='complete'?uiText('完成'):uiText('更正')} · {r.actor.name} · {formatTime(r.recordedAt)}</small><p className="td-text">{r.note??r.reason}</p></div>)}
 <BriefSidebar b={b} collaboration={c.view} collaborationFailed={c.failed} onReadHandoff={see}/>
 </div></Sheet>}
 {panel==='process'&&<TaskProcess detail={detail} c={c} navigate={navigate} onClose={close}/>}
 {handoff&&<HandoffReader c={c} id={handoff} onClose={()=>see('')}/>}
 </div>
}
