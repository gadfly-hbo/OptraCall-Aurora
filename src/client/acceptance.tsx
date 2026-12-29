import {uiText,uiLabel} from './language.ts';
import {createPortal} from 'react-dom';
import {useContext} from 'react';
import {Writing,WritingContext} from './six-writing.tsx';
import {ExternalRecord} from './delivery-external.tsx';
import type {DeliveryDetail} from '../shared/delivery-contracts.ts';
import {Refine} from './linked-method.tsx';
import {OutcomeEntry} from './knowledge-work.tsx';
import {DecisionNotice,GapMail,useGapTarget,communicate} from './dispatch-gap.tsx';
import {DeliveryCheck} from './delivery-check.tsx';
import {AssistantEntry} from './assistant.tsx';
import {requireDraft,useDestination,type Preparation} from './assistant-destinations.ts';
import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
import {useEffect,useRef,useState} from 'react';
import type {TaskRoot} from '../shared/root-contracts.ts';import type {AcceptanceView,AcceptanceContext,GapRecord,ReviewSource,ReviewOpinion,ProfessionalReviewDraft} from '../shared/acceptance-contracts.ts';
import {createAcceptanceClient,opinion} from './acceptance-api.ts';import type {AcceptanceWrite} from './acceptance-api.ts';
import {createDeliveryClient} from './delivery-api.ts';import {createSelfCompletionClient} from './self-completion-api.ts';
import {readAcceptancePending,validAcceptancePending,holdAcceptance,settleAcceptance,notifyAcceptance} from './acceptance-storage.ts';import type {AcceptancePending} from './acceptance-storage.ts';
import {otherTaskWrites} from './self-completion-storage.ts';import {ManagementClientError,managementValidation as v} from './management-api.ts';
import {Dialog,errorText} from './ui.tsx';import {MarkdownDocument} from './markdown.tsx';import {ExactReferenceReader} from './brief-sources.tsx';import type {BriefReference} from '../shared/brief-contracts.ts';import './acceptance.css';
const api=createAcceptanceClient(),delivery=createDeliveryClient(),self=createSelfCompletionClient();
const labels={accepted:'通过本份',supplement:'要求补充',rejected:'不接受'},communications={copied:'已复制',sent:'已登记传达',reply:'收到人工回复'};
const original=(s:ReviewSource)=>`/tasks/${s.taskId}?tab=delivery&delivery=${s.deliveryId}&version=${s.version}`;
const opinionLink=(o:ReviewOpinion)=>o.deliveryId!==null?original({taskId:o.taskId,deliveryId:o.deliveryId,version:o.version!}):`/tasks/${o.taskId}?completion=${o.selfCompletionId}`;
const explain=(e:unknown)=>e instanceof ManagementClientError?errorText[e.code]??'准确材料或原操作暂不可核；原稿保留。':'设备保全或读取失败；原稿与原请求保留。';
const unapplied=(e:unknown)=>e instanceof ManagementClientError&&(e.knownUnapplied||['INVALID_INPUT','FORBIDDEN','NOT_FOUND','REVISION_CONFLICT','INVALID_STATE','PARENT_CLOSED','OPERATION_CONFLICT'].includes(e.code));
function useDevice(){const [n,setN]=useState(0);useEffect(()=>{const f=()=>setN(x=>x+1);window.addEventListener('storage',f);window.addEventListener('aurora:acceptance-pending',f);return()=>{window.removeEventListener('storage',f);window.removeEventListener('aurora:acceptance-pending',f);};},[]);return n;}
export function AcceptancePendingRecovery({workspaceId:w,changed,navigate}:{workspaceId:string;changed():void;navigate(path:string):void}){useDevice();let rows:AcceptancePending[]=[],invalid=false;try{rows=readAcceptancePending(w);}catch{invalid=true;}const [busy,setBusy]=useState(false),[error,setError]=useState('');async function resolve(e:AcceptancePending){setBusy(true);try{await api.resolve(e.input);settleAcceptance(e);changed();setError('');}catch(x){if(x instanceof ManagementClientError&&x.knownUnapplied){try{settleAcceptance(e,true);changed();setError('已核实原请求未保存，原稿保留。请打开原任务核对基准。');}catch{setError(explain(x));}}else setError(explain(x));}finally{setBusy(false);}}
 return rows.length||invalid||error?<section className="callout warning" aria-label={uiText("验收待核操作")}>{invalid&&<p role="alert">{uiText("验收原请求暂不可读，原记录保留，暂停相关新写入。")}</p>}{error&&<p role="alert">{uiLabel(error)}</p>}{rows.map(e=><p key={e.input.operationId}>{e.title} <button className="btn secondary small" disabled={busy||invalid} onClick={()=>void resolve(e)}>{uiText("核对验收原结果 ")}{e.input.operationId.slice(0,8)}</button> <button className="text-link" onClick={()=>navigate(`/tasks/${e.input.taskId}?tab=delivery`)}>{uiText("打开原任务")}</button></p>)}</section>:null;
}
export function AcceptanceFacts({slot,actor,current,detail,launch,consume,task,source,collaborationRevision,blocked=false,saved,refresh,onPrepare,onResponse,readonly=false}:{slot?:HTMLElement|null;actor?:string;current?:boolean;detail?:DeliveryDetail;launch?:boolean;consume?:()=>void;task:TaskRoot;source:ReviewSource;collaborationRevision:number|null;blocked?:boolean;saved(t:TaskRoot):void;refresh():void;onPrepare?(d:ProfessionalReviewDraft):void;onResponse?(g:GapRecord):void;readonly?:boolean}){
 const compact=!!useContext(WritingContext);
 const linkedLocal=detail?.delivery.basis.kind==='local-assessment'&&detail.delivery.source.author==='Aurora for Buddy';
 const [mailResult,reportMail]=useState('');
 const [data,setData]=useState<AcceptanceView|null>(null),[failed,setFailed]=useState(false),[tick,setTick]=useState(0),[open,setOpen]=useState<'review'|'supplement'|GapRecord|null>(null),[error,setError]=useState(''),[preparing,setPreparing]=useState(false);
 useEffect(()=>{const a=new AbortController();setFailed(false);void api.view(task.workspaceId,source,a.signal).then(x=>{if(!a.signal.aborted){if(x.item.revision<task.revision)throw Error();setData(x);}}).catch(()=>{if(!a.signal.aborted)setFailed(true);});return()=>a.abort();},[task.workspaceId,task.id,task.revision,source.deliveryId,source.version,tick]);
 const [proposal,receive]=useState<Preparation|null>(null);
 useDestination((t,s)=>{
  if(t.kind!=='task'||s.kind!=='review'||t.part!=='delivery'||t.object!==task.id||t.record!==source.deliveryId||
    t.version!==source.version||lock||readonly||open)return false;
  requireDraft(s,`aurora.acceptance.draft.${task.workspaceId}.${task.id}.${source.deliveryId}.${source.version}.review`);
  receive(s);setOpen('review');return true;
 });
 const ready=!!data&&!failed&&data.item.revision>=task.revision,lock=blocked||!ready||collaborationRevision===null;
 async function prepare(){setPreparing(true);try{const d=await api.prepare(task.workspaceId,source);onPrepare?.(d);setError('');}catch(e){setError(explain(e));}finally{setPreparing(false);}}
 const action=<button className={slot?'sx-main':'btn secondary small'} disabled={lock} onClick={()=>setOpen('review')}>{data?.current?uiText('更正验收记录'):uiText('验收此份交付')}</button>;
 return <section className="acceptance-facts"  aria-label={uiText("本份验收与补充")}>
 {actor&&current&&!readonly&&ready&&data?.current?.decision==='accepted'&&((detail?.linkedSubmission||detail?.delivery.basis.kind==='local-assessment'&&(linkedLocal||location.hash.endsWith('/'+data.current.id)))&&detail.body&&!detail.body.noticeOnly&&detail.completeOriginal?<Refine key={data.current.id} w={task.workspaceId} actor={actor} name={task.name} id={task.id} reviewId={data.current.id} deliveryId={source.deliveryId} version={source.version} text={detail.body?.text??''}/>:<OutcomeEntry delivery={detail??null} w={task.workspaceId} name={task.name} note={data.current.note} origin={{kind:'delivery',taskId:task.id,record:source.deliveryId,version:source.version}}/>)}
 {actor&&current&&!readonly&&data&&!data.current&&!open&&<DeliveryCheck w={task.workspaceId} actor={actor} source={source} blocked={lock}
  prepare={()=>setOpen('supplement')} launch={!!launch} consume={()=>consume?.()}/>}
 {!compact&&<details><summary>{uiText("其他讨论与专业审阅草稿")}</summary><AssistantEntry className="text-link small" target={{kind:'task',object:task.id,part:'delivery',record:source.deliveryId,version:source.version}}>{uiText("讨论这份交付")}</AssistantEntry></details>}{failed?<p className="callout warning" role="alert">{uiText("本份验收暂不可读，不能当作尚未验收。")}<button className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试验收记录")}</button></p>:!data?<p role="status" className="small muted">{uiText("正在读取准确验收记录…")}</p>:<>
  {current&&!readonly&&data.current?.basis.handoffId&&!detail?.linkedSubmission&&(compact||data.current.correctsId||data.current.decision!=='supplement')&&
   <DecisionNotice key={data.current.id} review={data.current} disabled={lock}/>}
  {data.current?<div className="acceptance-current"><strong>{uiLabel(labels[data.current.decision])}{data.current.correctsId?uiText(' · 已追加更正'):''}</strong><p className="small muted">{uiText("实际确认 ")}{data.current.actor.name} · {formatTime(data.current.recordedAt)}<br/>{data.current.completeTask?uiText('本次通过并完成 Task'):data.current.stateEffect==='reopen'?uiText('明确恢复原要求；外部未自动重启'):uiText('本份结论；保留已有本地 Task 状态')}</p>{data.current.note&&<p>{data.current.note}</p>}{data.current.correctionReason&&<p>{uiText("更正原因：")}{data.current.correctionReason}</p>}{data.current.opinions.map((o,n)=><p key={n}><a className="text-link" href={opinionLink(o)}>{uiText("阅读关联的准确审阅意见 ")}{n+1}</a></p>)}</div>:!compact&&<p className="small muted">{uiText("本份尚未记录验收结论。")}</p>}
  {data.history.length>1&&<details><summary>{uiText("原验收及更正链 · ")}{data.history.length}{uiText(" 条")}</summary>{data.history.map(r=><article key={r.id}><strong>{uiLabel(labels[r.decision])}{uiText(" · 修订 ")}{r.taskRevision}</strong><p>{r.note||uiText('通过说明未填写')}</p>{r.correctionReason&&<p>{uiText("更正：")}{r.correctionReason}</p>}<p className="small muted">{r.actor.name} · {formatTime(r.recordedAt)} · {r.beforeStatus} → {r.afterStatus} · {r.correctsId?uiText('更正 ')+r.correctsId:uiText('首次结论')}</p></article>)}</details>}
  {!readonly&&<div className="acceptance-actions">{slot&&!data.current?createPortal(action,slot):action}{onPrepare&&<button className="text-link small" disabled={lock||preparing} onClick={()=>void prepare()}>{uiText("准备专业审阅任务草稿")}</button>}</div>}
  {data.reviewTasks.map(link=><p key={link.reviewTaskId} className="small"><a className="text-link" href={`/tasks/${link.reviewTaskId}`}>{uiText("打开关联专业审阅任务")}</a>{uiText(" · 意见与本份验收分别确认")}</p>)}
  {data.gaps.map(g=><article className="acceptance-gap" key={g.id}><h4>{uiText("原要求内的补充缺口")}</h4><strong>{data.responses.some(r=>r.gapId===g.id)?uiText('已有补交，按原缺口复核'):linkedLocal?(data.current?.id===g.reviewId?uiText('待本机补交 · 无需外发'):''):data.communications.some(r=>r.gapId===g.id&&r.kind!=='copied')?uiText('已登记传达 · 待补交'):!g.basis.handoffId?uiText('待传达 · 复制不会发送'):''}</strong>
   {g.basis.handoffId&&!detail?.linkedSubmission&&(!compact&&!data.current?.correctsId||data.current?.id!==g.reviewId||!current)&&<GapMail slot={slot??null} key={tick} onResult={()=>reportMail('')} gap={g} active={data.current?.id===g.reviewId&&!data.responses.some(r=>r.gapId===g.id)&&!data.communications.some(c=>c.gapId===g.id&&c.kind!=='copied')} disabled={lock||!!readonly}/>}<p>{g.note}</p><p className="small muted">{uiText("原交付 v")}{g.version}{uiText(" · 原 Brief v")}{g.basis.brief.version}{uiText(" · 不改原要求或重新派发")}</p>{data.communications.filter(c=>c.gapId===g.id).map(c=><p key={c.id} className="small">{uiLabel(communications[c.kind])} · {c.evidence}<br/>{c.actor.name}{uiText(" 登记于 ")}{formatTime(c.recordedAt)}{uiText(" · 外部发生时间 ")}{c.occurredAt?formatTime(c.occurredAt):uiText('未知')}</p>)}{!linkedLocal&&!data.communications.some(c=>c.gapId===g.id)&&<p className="small muted">{uiText("尚无人工传达或回复记录；不能推断外部已收到。")}</p>}{data.responses.filter(r=>r.gapId===g.id).map(r=><p key={r.operationId}><a className="text-link" href={original(r)}>{uiText("阅读此缺口的补交回应 · v")}{r.version}</a></p>)}{!linkedLocal&&!readonly&&<div className="acceptance-actions"><button className="text-link small" disabled={lock} onClick={()=>setOpen(g)}>{uiText("登记人工传达／回复")}</button>{onResponse&&<button className="text-link small" disabled={lock} onClick={()=>onResponse(g)}>{uiText("导入此缺口的补交")}</button>}</div>}</article>)}
 </>}{mailResult&&<p role="status" className="callout">{mailResult} <a className="text-link" href={'/tasks/'+task.id+'?tab=dispatch'}>{uiText("核对邮件往来")}</a></p>}{error&&<p role="alert"  className="callout warning">{uiLabel(error)}</p>}{open&&data&&<AcceptanceForm actor={actor??''} supplement={open==='supplement'} reportMail={reportMail} proposal={proposal} key={typeof open==='string'?'review':open.id} task={task} source={source} previous={data.current?.id??null} collaborationRevision={collaborationRevision} blocked={blocked} gap={typeof open==='string'?null:open} close={()=>{receive(null);setOpen(null);}} saved={t=>{saved(t);setTick(n=>n+1);}} refresh={()=>{refresh();setTick(n=>n+1);}}/>}</section>;
}
type Fields={decision:'accepted'|'supplement'|'rejected';note:string;completeTask:boolean;correctionReason:string;stateEffect:'keep'|'reopen';supplementAndSend:boolean;opinions:ReviewOpinion[];kind:'copied'|'sent'|'reply';evidence:string;occurredAt:string};
interface Draft {fields:Fields;revision:number;collaborationRevision:number;previous:string|null;pending:AcceptancePending|null}
function validDraft(x:unknown,w:string,key:string):x is Draft{return v.record(x)&&v.record(x.fields)&&['accepted','supplement','rejected'].includes(String(x.fields.decision))&&v.str(x.fields.note)&&typeof x.fields.completeTask==='boolean'&&v.str(x.fields.correctionReason)&&['keep','reopen'].includes(String(x.fields.stateEffect))&&typeof x.fields.supplementAndSend==='boolean'&&Array.isArray(x.fields.opinions)&&x.fields.opinions.every(opinion)&&['copied','sent','reply'].includes(String(x.fields.kind))&&v.str(x.fields.evidence)&&v.str(x.fields.occurredAt)&&v.integer(x.revision)&&x.revision>0&&v.integer(x.collaborationRevision)&&(x.previous===null||v.id(x.previous))&&(x.pending===null||validAcceptancePending(x.pending,w)&&x.pending.draftKey===key&&x.pending.input.expectedRevision===x.revision&&('gapId'in x.pending.input?x.pending.input.kind===x.fields.kind&&x.pending.input.evidence===x.fields.evidence:x.pending.input.expectedCollaborationRevision===x.collaborationRevision&&x.pending.input.previousReviewId===x.previous&&x.pending.input.decision===x.fields.decision&&x.pending.input.note===x.fields.note&&x.pending.input.completeTask===x.fields.completeTask&&x.pending.input.stateEffect===x.fields.stateEffect&&x.pending.input.supplementAndSend===x.fields.supplementAndSend&&JSON.stringify(x.pending.input.opinions)===JSON.stringify(x.fields.opinions)));}
function LocalReview({detail}:{detail:DeliveryDetail}){
 const {delivery:d,body,response}=detail;
 const [prior,set]=useState<{text:string;note:string}|null>();
 const previous=d.replaces;
 useEffect(()=>{
  if(!previous)return;
  const c=new AbortController();
  const source={taskId:d.taskId,...previous};
  void Promise.all([delivery.detail(d.workspaceId,d.taskId,previous.deliveryId,previous.version,c.signal),
   api.view(d.workspaceId,source,c.signal)]).then(([before,review])=>{
    if(!c.signal.aborted)set({text:before.body?.text||before.delivery.summary,note:review.gaps.find(g=>g.id===response?.gapId)?.note||''});
   }).catch(()=>{if(!c.signal.aborted)set(null)});
  return ()=>c.abort();
 },[d.workspaceId,d.taskId,previous,response]);
 return <section className="local-review">
  <strong>{d.source.author} · {uiText('交付')} V{d.version}</strong>
  <p>{body?.text||d.summary||d.title}</p>
  {detail.materials.filter(x=>x.material.kind!=='body').map(x=><small key={x.material.id}>{x.material.name}</small>)}
  {previous&&<>{prior?.note&&<p className="callout warning">{prior.note}</p>}
   <details><summary>{uiText('上版成果')} V{previous.version}</summary>
    {prior?.text&&<p>{prior.text}</p>}
    <a className="text-link" href={original({taskId:d.taskId,...previous})}>{uiText('阅读本份交付与原件')}</a>
   </details></>}
 </section>;
}
function AcceptanceForm({actor,supplement,task,source,previous,collaborationRevision,blocked,gap,close,saved,refresh,proposal,reportMail}:{actor:string;supplement:boolean;reportMail(message:string):void;proposal:Preparation|null;task:TaskRoot;source:ReviewSource;previous:string|null;collaborationRevision:number|null;blocked:boolean;gap:GapRecord|null;close():void;saved(t:TaskRoot):void;refresh():void}){
 const w=task.workspaceId,key=`aurora.acceptance.draft.${w}.${task.id}.${source.deliveryId}.${source.version}.${gap?'communication.'+gap.id:'review'}${proposal?'.pi.'+proposal.id:''}`,[copyKey]=useState(()=>key+'.copy.'+crypto.randomUUID()),[initial]=useState(()=>{const fallback:Draft={fields:{decision:supplement?'supplement':'accepted',note:proposal?.text??'',completeTask:false,correctionReason:'',stateEffect:'keep',supplementAndSend:false,opinions:[],kind:'sent',evidence:'',occurredAt:''},revision:task.revision,collaborationRevision:collaborationRevision??0,previous,pending:null};try{const raw=localStorage.getItem(key);if(raw){const d:unknown=JSON.parse(raw);if(!validDraft(d,w,key))throw Error();return {draft:d,invalid:false};}return {draft:fallback,invalid:false};}catch{return {draft:fallback,invalid:true};}}),[draft,setDraft]=useState(initial.draft),[context,setContext]=useState<AcceptanceContext|null>(null),[readFailed,setReadFailed]=useState(false),[tick,setTick]=useState(0),[error,setError]=useState(''),[storageError,setStorageError]=useState(false),[busy,setBusy]=useState(false),[reference,setReference]=useState<BriefReference|null>(null),[choices,setChoices]=useState<{value:ReviewOpinion;label:string}[]>([]),[opinionError,setOpinionError]=useState(false),mounted=useRef(true);useDevice();
 useEffect(()=>{if(proposal?.state==='pending'&&!initial.invalid)persist(draft);},[]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{const a=new AbortController();setReadFailed(false);void api.context(w,source,a.signal).then(c=>{if(!a.signal.aborted){if(c.item.revision<task.revision)throw Error();setContext(c);}}).catch(()=>{if(!a.signal.aborted)setReadFailed(true);});return()=>a.abort();},[w,task.id,task.revision,source.deliveryId,source.version,tick]);
 async function loadOpinions(){if(!context)return;setOpinionError(false);const rows:{value:ReviewOpinion;label:string}[]=[];try{for(const link of context.reviewTasks){const d=await delivery.list(w,link.reviewTaskId),s=await self.view(w,link.reviewTaskId);for(const item of d.deliveries)rows.push({value:{taskId:link.reviewTaskId,deliveryId:item.id,version:item.version,selfCompletionId:null},label:`${d.item.name} · ${item.title} · v${item.version}${item.supersededBy?uiText('（已替换的历史意见）'):''}`});if(s.current)rows.push({value:{taskId:link.reviewTaskId,deliveryId:null,version:null,selfCompletionId:s.current.id},label:`${s.item.name} · ${uiText("实际自办记录")} · ${s.current.note?.slice(0,60)}`});}if(mounted.current)setChoices(rows);}catch{if(mounted.current)setOpinionError(true);}}
 const savedRaw=useRef<string|null|undefined>(undefined);
 if(savedRaw.current===undefined)try{savedRaw.current=localStorage.getItem(key);}catch{}
 function persist(next:Draft){setDraft(next);try{localStorage.setItem(copyKey,JSON.stringify(next));localStorage.setItem(key,JSON.stringify(next));savedRaw.current=JSON.stringify(next);setStorageError(false);notifyAcceptance();return true;}catch{setStorageError(true);setError('设备不能保全原稿，新的写入尚未发送。恢复存储前请保留屏幕文字。');return false;}}
 function field<K extends keyof Fields>(k:K,value:Fields[K]){const next={...draft.fields,[k]:value};if(k==='decision'&&value!=='accepted')next.completeTask=false;if(k==='decision'&&value!=='supplement')next.supplementAndSend=false;persist({...draft,fields:next});}
 let others=true,copies:{key:string;draft:Draft}[]=[];try{others=otherTaskWrites(w,task.id,draft.pending?.input.operationId);for(let n=0;n<localStorage.length;n++){const k=localStorage.key(n);if(!k?.startsWith(key+'.copy.')||k===copyKey)continue;const d:unknown=JSON.parse(localStorage.getItem(k)??'null');if(!validDraft(d,w,key))throw Error();copies.push({key:k,draft:d});}}catch{others=true;}
 const compact=!!useContext(WritingContext);
 const [picked,pick]=useState(!compact||!!gap||!!supplement||!!proposal||!!draft.pending||!!draft.fields.note);
 function decide(decision:Fields['decision'],completeTask=false){
  pick(true);persist({...draft,fields:{...draft.fields,decision,completeTask,supplementAndSend:false}})
 }
 const f=draft.fields,conflict=!context||draft.revision!==context.item.revision||draft.revision!==task.revision||draft.collaborationRevision!==collaborationRevision||draft.previous!==(context.current?.id??null),lock=busy||!!draft.pending||initial.invalid,ready=!!context&&!readFailed&&!blocked&&!conflict&&!others,invalid=!picked||(gap?!f.evidence.trim():f.decision!=='accepted'&&!f.note.trim()||!!draft.previous&&!f.correctionReason.trim()||f.completeTask&&!context?.canComplete||f.stateEffect==='reopen'&&!context?.canReopen||f.decision==='accepted'&&!context?.canAccept);
 const basis=context?.detail.delivery.basis;
 const target=useGapTarget(task.id,!gap&&f.decision==='supplement'?basis?.handoffId:null);
 const tooLong=f.note.length>4000;
 const sendable=!compact&&target&&!draft.pending&&!f.supplementAndSend;
 const direct=compact&&!gap&&!proposal&&!draft.pending&&!draft.previous&&!picked&&context?.canComplete&&context.canAccept;
 async function submit(sendMail=false,finish=false){if(finish&&(!direct||!ready))return;
  const f=finish?{...draft.fields,decision:'accepted' as const,completeTask:true,supplementAndSend:false}:draft.fields;
  if(busy||storageError||initial.invalid||sendMail&&(!sendable||tooLong))return;let current={...draft,fields:f},entry=current.pending;setBusy(true);setError('');try{if(!entry){if(!ready||(!finish&&invalid))throw new ManagementClientError('INVALID_STATE');const input:AcceptanceWrite=gap?{workspaceId:w,operationId:crypto.randomUUID(),taskId:task.id,expectedRevision:current.revision,gapId:gap.id,kind:f.kind,evidence:f.evidence,occurredAt:f.occurredAt?new Date(f.occurredAt).toISOString():null}:{workspaceId:w,operationId:crypto.randomUUID(),...source,expectedRevision:current.revision,expectedCollaborationRevision:current.collaborationRevision,decision:f.decision,note:f.note,completeTask:f.completeTask,previousReviewId:current.previous,correctionReason:current.previous?f.correctionReason:null,stateEffect:f.stateEffect,supplementAndSend:f.supplementAndSend,opinions:f.opinions};entry={input,draftKey:key,title:(gap?'登记缺口传达':current.previous?'追加验收更正':'确认验收')+' · '+task.name};holdAcceptance(entry);current={...current,pending:entry};if(!persist(current))return;}
  const receipt=draft.pending?await api.resolve(entry.input):await api.write(entry.input);if(!mounted.current)return;
  settleAcceptance(entry);localStorage.removeItem(copyKey);
  if(sendMail&&target){
   const g='gap'in receipt?receipt.gap:null;
   let status='补充要求已保存。请在原缺口核对传达结果。';
   if(g&&g.deliveryId===source.deliveryId&&g.version===source.version&&g.basis.handoffId===target.round&&g.note===f.note){
    try{
     const result=await communicate(g,target,null);
     status=result.state==='accepted'?'补充要求已保存，邮件已提交。':result.state==='rejected'?
      '补充要求已保存，邮件未提交。可从原缺口再次传达。':'补充要求已保存，提交结果待核，请先核对原邮箱。';
    }catch{/* Recover only transmission from the saved gap. */}
   }else status='补充要求已保存。原交付发生变化，未发送邮件。';
   if(!mounted.current)return;
   reportMail(status);
  }else reportMail('');
  saved(receipt.item);close();
 }catch(e){if(!mounted.current)return;setError(explain(e));if(entry&&unapplied(e)){try{settleAcceptance(entry,true);persist({...current,pending:null});refresh();setTick(n=>n+1);}catch{setStorageError(true);}}}finally{if(mounted.current)setBusy(false);}}
 const safeClose=()=>{if(storageError)setError('原稿尚未安全保全，请先恢复存储或复制屏幕文字。');else close();};
 if(reference)return <ExactReferenceReader reference={reference} onClose={()=>setReference(null)}/>;
 return <Dialog wide={!compact} extra={compact&&picked&&!gap&&<Writing disabled={lock||!ready} fields={draft.previous?
  [['更正原因',f.correctionReason,text=>field('correctionReason',text)],['验收说明',f.note,text=>field('note',text)]]:
  [['验收说明',f.note,text=>field('note',text)]]}/>} className={'delivery-dialog acceptance-dialog'+(compact&&location.hash.startsWith('#linked-task/')?' linked-review':'')}  title={gap?uiText('登记补充传达与回复'):draft.previous?uiText('追加验收更正'):uiText('验收交付')} description={`${task.name}${uiText(" · 准确交付 v")}${source.version}${uiText("。实际确认人自动记录，负责人和外部执行者另列。")}`} onClose={safeClose} busy={busy}><form onSubmit={e=>{e.preventDefault();void submit();}}><div className="dialog-body stack">
  {error&&<p role="alert" className="callout warning">{uiLabel(error)}{storageError&&<button type="button" className="text-link" onClick={()=>persist(draft)}>{uiText("重试保全验收原稿")}</button>}</p>}{initial.invalid&&<p role="alert">{uiText("原验收草稿暂不可读，保留原记录，未覆盖或发送。")}</p>}{readFailed&&<p role="alert" className="callout warning">{uiText("准确原件或验收基准暂不可得。")}<button type="button" className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试验收依据")}</button></p>}{!context&&!readFailed&&<p role="status">{uiText("正在核对准确原件与验收资格…")}</p>}{others&&<p className="callout warning">{uiText("本任务还有待核原请求，请先核对已有结果。")}</p>}
  {context&&conflict&&<div className="callout warning"><p>{uiText("当前 Task、协作或验收结论已变化，原稿保留。请核对准确依据与更正对象后继续。")}</p><button type="button" className="text-link" disabled={lock||blocked||readFailed||collaborationRevision===null||context.item.revision!==task.revision} onClick={()=>persist({...draft,revision:context.item.revision,collaborationRevision:collaborationRevision!,previous:context.current?.id??null})}>{uiText("已核对当前验收，保留本稿继续")}</button></div>}
  {compact&&!gap&&context?.detail.delivery.basis.kind==='local-assessment'&&<LocalReview key={source.deliveryId+source.version} detail={context.detail}/>}
  {context&&<div className="acceptance-basis"><ExternalRecord proof={context.detail.delivery.basis.external}/><strong>{context.detail.delivery.basis.kind==='handoff'?uiText('准确原交接'):uiText('本次本地核对')}{uiText(" · 说明书 v")}{context.detail.delivery.basis.brief.version}</strong><details><summary>{uiText("阅读冻结要求与准确资料")}</summary><MarkdownDocument text={context.detail.delivery.basis.brief.body}/>{context.detail.delivery.basis.references.map(r=><p key={r.key}><button type="button" className="text-link" onClick={()=>setReference(r.reference)}>{uiText("阅读准确资料 · ")}{r.reference.kind==='input'?r.reference.title:r.reference.metadata.label}</button></p>)}</details><p className="small muted">{context.canAccept?context.detail.acceptanceBasis?uiText('外部版本与要求已核实'):uiText('必要原件与准确依据可核'):uiText('关键原件或准确依据缺失／不可读，不能通过或完成')} · <a className="text-link" href={original(source)}>{uiText("阅读本份交付与原件")}</a></p></div>}
  {gap?<><p className="callout">{uiText("原缺口：")}{gap.note}<br/>{uiText("记录已经发生的人工行为；平台不会代发、调用外部渠道或推断对方已收到。")}</p><label className="field"><span>{uiText("实际人工行为")}</span><select aria-label={uiText("实际人工行为")} disabled={lock} value={f.kind} onChange={e=>field('kind',e.target.value as Fields['kind'])}><option value="sent">{uiText("已人工传达（事实中说明实际对象）")}</option><option value="copied">{uiText("已复制补充要求")}</option><option value="reply">{uiText("已收到人工回复")}</option></select></label><label className="field"><span>{uiText("传达／回复事实与证据")}</span><textarea aria-label={uiText("传达／回复事实与证据")} required disabled={lock} rows={4} maxLength={20000} value={f.evidence} onChange={e=>field('evidence',e.target.value)}/></label><label className="field"><span>{uiText("外部发生时间（未知可空）")}</span><input aria-label={uiText("外部发生时间")} type="datetime-local" disabled={lock} value={f.occurredAt} onChange={e=>field('occurredAt',e.target.value)}/></label></>:<>
   {direct&&<p className="small muted">{uiText("通过并完成将直接保存本人决定并结束此任务，不改变目标或 Case。")}</p>}
   {compact?<div className="sx-decisions">
    {context?.canAccept&&<button type="button" disabled={lock} aria-pressed={picked&&f.decision==='accepted'&&!f.completeTask} onClick={()=>decide('accepted')}>{uiText("只通过本份")}</button>}
    {context?.canComplete&&context.canAccept&&<button type="button" disabled={lock||!!direct&&(!ready||storageError)} aria-pressed={picked&&f.decision==='accepted'&&f.completeTask} onClick={()=>direct?void submit(false,true):decide('accepted',true)}>{uiText("通过并完成")}</button>}
    <button type="button" disabled={lock} aria-pressed={picked&&f.decision==='supplement'} onClick={()=>decide('supplement')}>{uiText("要求补充")}</button>
    <button type="button" disabled={lock} aria-pressed={picked&&f.decision==='rejected'} onClick={()=>decide('rejected')}>{uiText("不接受")}</button>
   </div>:<label className="field"><span>{uiText("本份结论")}</span><select aria-label={uiText("本份结论")} disabled={lock} value={f.decision} onChange={e=>field('decision',e.target.value as Fields['decision'])}><option value="accepted">{uiText("通过本份")}</option><option value="supplement">{uiText("要求补充")}</option><option value="rejected">{uiText("不接受")}</option></select></label>}
   {picked&&<>
   {!compact&&target&&<div className="acceptance-basis">
    <strong>{uiText("回复原邮件 · 说明书 v")}{basis?.brief.version}</strong>
    <p className="body-copy">{target.from} → {target.to}<br/>{target.subject}</p>
    {target.reply&&<small>{uiText("回复 ")}{new Date(target.reply.at).toLocaleString()}{uiText(" 的来信")}</small>}
    <small>{uiText("仅发送下面的验收说明，不附带原材料。")}</small>
    {tooLong&&<p role="alert">{uiText("邮件补充要求限 4000 字。可缩短内容或只记录本地结论。")}</p>}
   </div>}
   {!compact&&actor&&f.decision==='supplement'&&!draft.previous&&!proposal&&<DeliveryCheck w={w} actor={actor} source={source} blocked={!ready||lock||storageError}
    editor={{note:f.note,raw:()=>{try{const raw=localStorage.getItem(key);if(raw===savedRaw.current)return raw;}catch{}return undefined;},change:value=>field('note',value)}}/>}
   <label className="field"><span>{compact?f.decision==='accepted'?uiText('说明（选填）'):uiText('理由'):uiText('验收说明（通过可空；补充／不接受必填）')}</span><textarea aria-label={uiText("验收说明")} rows={4} maxLength={20000} required={f.decision!=='accepted'} disabled={lock} value={f.note} onChange={e=>field('note',e.target.value)}/></label>
   {!compact&&<label className="field"><span>{uiText("本地 Task 处理")}</span><select aria-label={uiText("本地 Task 处理")} disabled={lock} value={f.completeTask?'yes':'no'} onChange={e=>field('completeTask',e.target.value==='yes')}><option value="no">{uiText("仅记录本份结论，不完成 Task")}</option><option value="yes" disabled={f.decision!=='accepted'||!context?.canComplete}>{uiText("本份通过并完成 Task（仅当前完整最终交付）")}</option></select></label>}{context&&!context.canComplete&&<p className="small muted">{context.completionReason}。</p>}
   {draft.previous&&<><label className="field"><span>{uiText("更正原因（必填）")}</span><textarea aria-label={uiText("更正原因")} rows={3} maxLength={5000} required disabled={lock} value={f.correctionReason} onChange={e=>field('correctionReason',e.target.value)}/></label><label className="field"><span>{uiText("更正对本地状态的影响")}</span><select aria-label={uiText("更正对本地状态的影响")} disabled={lock} value={f.stateEffect} onChange={e=>field('stateEffect',e.target.value as Fields['stateEffect'])}><option value="keep">{uiText("保留现有 Task 状态")}</option><option value="reopen" disabled={!context?.canReopen}>{uiText("明确重新推进原要求（不表示外部已重新开始）")}</option></select></label></>}
   {f.decision==='supplement'&&<><p className="small muted">{uiText("仅填原要求内的缺口。新增范围须先保存新版 Brief，再明确交接。")}</p>
    {(!compact||context?.detail.delivery.basis.kind!=='local-assessment')&&<label className="acceptance-checkbox"><input type="checkbox" disabled={lock||context?.detail.delivery.basis.kind!=='handoff'} checked={f.supplementAndSend} onChange={e=>field('supplementAndSend',e.target.checked)}/><span>{uiText("同时登记：我已按原交接向同一执行者人工传达此缺口（时间未知，平台不代发）")}</span></label>}</>}
   {!!context?.reviewTasks.length&&<details><summary>{uiText("关联专业审阅意见 · 可选")}</summary><button type="button" className="text-link" disabled={lock} onClick={()=>void loadOpinions()}>{uiText("读取关联任务的实际意见")}</button>{opinionError&&<p role="alert">{uiText("意见暂不可读，所选准确定位保留；未按 Task 状态补造意见。")}</p>}{choices.map(c=><label className="acceptance-checkbox" key={JSON.stringify(c.value)}><input type="checkbox" disabled={lock} checked={f.opinions.some(o=>JSON.stringify(o)===JSON.stringify(c.value))} onChange={e=>field('opinions',e.target.checked?[...f.opinions,c.value]:f.opinions.filter(o=>JSON.stringify(o)!==JSON.stringify(c.value)))}/><span>{c.label} <a className="text-link" href={opinionLink(c.value)}>{uiText("阅读准确意见")}</a></span></label>)}{f.opinions.map((o,n)=><p key={n}><a className="text-link" href={opinionLink(o)}>{uiText("原稿所选意见 ")}{n+1}</a> <button type="button" className="text-link" disabled={lock} onClick={()=>field('opinions',f.opinions.filter((_,i)=>i!==n))}>{uiText("移除此意见")}</button></p>)}</details>}
  </>}
  </>}
  {!!copies.length&&<details><summary>{uiText("保留的其他验收草稿 · ")}{copies.length}</summary>{copies.map(c=><article key={c.key}><pre className="body-copy">{c.draft.fields.note||c.draft.fields.evidence}{'\n'}{c.draft.fields.correctionReason}</pre><button type="button" className="text-link" disabled={lock||!!c.draft.pending} onClick={()=>persist(c.draft)}>{uiText("继续编辑这份验收原稿")}</button></article>)}</details>}
  <p className="small muted">{uiText("原成果、原验收与实际责任事实保留。验收不自动结束 Case、重启或停止外部执行、发布知识或更新目标实绩。")}</p>
 </div><footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy||storageError} onClick={safeClose}>{uiText("关闭并保留草稿")}</button><button type="submit" hidden={!!direct} className={'btn '+(sendable?'secondary':'primary')} disabled={busy||storageError||initial.invalid||!draft.pending&&(!ready||invalid)}>{draft.pending?uiText('核对验收原结果'):gap?uiText('登记实际人工行为'):sendable?uiText('仅记录补充'):draft.previous?uiText('追加更正记录'):uiText('确认验收结论')}</button>
 {sendable&&<button type="button" className="btn primary" disabled={lock||storageError||!ready||invalid||tooLong} onClick={()=>void submit(true)}>{uiText("确认并回复")}</button>}</footer></form></Dialog>;
}
