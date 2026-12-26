import {uiText,uiLabel} from './language.ts';
import {createSelfCompletionClient} from './self-completion-api.ts';
import {WritingContext} from './six-writing.tsx';
import {Spark} from './six-layer.tsx';
import {useContext,useEffect,useRef,useState} from 'react';
import type {KnowledgeDetail,KnowledgeListItem,Outcome} from '../shared/knowledge-contracts.ts';
import {emptyKnowledgeSnapshot,knowledgeDraft} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeQuery} from '../shared/knowledge-input.ts';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import {ProductNavigation} from './navigation-context.ts';
import {useHub} from './workspace-hub-state.ts';
import {assistantClient} from './assistant-api.ts';
import {usePolicy} from './assistant-policy.tsx';
import {usePreparation} from './preparation.tsx';
import type {DeliveryDetail} from '../shared/delivery-contracts.ts';
import {createDeliveryClient} from './delivery-api.ts';
import {createBriefClient} from './brief-api.ts';
import {createKnowledgeClient} from './knowledge-api.ts';
import {readKnowledgeDraft,knowledgeDraftPrefix,discardKnowledgeDraft,saveKnowledgeDraft,knowledgeWindow,knowledgeDraftKey,type KnowledgeDraftState} from './knowledge-storage.ts';

const knowledge=createKnowledgeClient();
type Entry={onOpen?():void;w:string;name:string;origin:Outcome;note?:string;delivery?:DeliveryDetail|null};
function unavailable(d:DeliveryDetail){
 if(d.supersededBy)return '此份交付已被替换。';
 if(!d.delivery.materials.some(m=>m.kind==='body')||d.body?.noticeOnly)return '此份交付无可提炼的正文。';
 return !d.body||!d.completeOriginal?'请先核对交付原件。':'';
}
export function FindOutcomes({w}:{w:string}){
 const actor=useHub()?.data?.actor.id;
 const [open,show]=useState(false),[rows,set]=useState<Awaited<ReturnType<ReturnType<typeof assistantClient>['outcomes']>>>(),[failure,fail]=useState(false);
 useEffect(()=>{
  if(!open||!actor)return;
  let live=true;fail(false);set(undefined);
  void assistantClient(w,actor).outcomes().then(x=>{if(live)set(x);}).catch(()=>{if(live)fail(true);});
  return ()=>{live=false;};
 },[actor,w,open]);
 return <><button type="button" className="text-link" aria-expanded={open} onClick={()=>show(!open)}>{uiText("从成果提炼")}</button>
 {open&&<div className="kw-work kw-outcomes">{failure?uiText('暂时无法核对成果。'):!rows?uiText('正在读取…'):!rows.length?uiText('暂无可提炼的已验收正文或自办成果。'):rows.map(({name,at,origin})=>
 <div key={outcomeKey(origin)} className="kw-line">{name} · {origin.kind==='delivery'?uiText('验收交付'):uiText('自办完成')} v{origin.version} · {new Date(at).toLocaleString()}<OutcomeEntry w={w} name={name} origin={origin}/></div>)}</div>}</>;
}
export function OutcomeEntry(props:Entry){
 const actor=useHub()?.data?.actor.id;
 return actor?<EntryActions key={outcomeKey(props.origin)} {...props} actor={actor}/>:null;
}
function EntryActions({w,name,origin:o,actor,note,delivery,onOpen}:Entry&{actor:string}){
 const compact=!!useContext(WritingContext);
 const navigate=useContext(ProductNavigation),{policy,error,save,api}=usePolicy(w,actor);
 const [message,say]=useState(''),[busy,set]=useState(false);
 const [known,remember]=useState<{id:string;version:number}|null>();
 useEffect(()=>{let live=true;void api.confirmed(o).then(x=>{if(live)remember(x.item);}).catch(()=>{});return ()=>{live=false;};},[api,o.record,o.version]);
 const saved=policy?.experiences?.[outcomeKey(o)],controller=useRef(new AbortController());
 useEffect(()=>()=>controller.current.abort(),[]);
 function enter(path:string){if(navigate){onOpen?.();navigate(path)}}
 async function start(){
  const signal=controller.current.signal;set(true);
  try{
   if(compact){
    const existing=(await api.confirmed(o)).item;signal.throwIfAborted();
    if(existing){enter('/knowledge?asset='+existing.id+'&version='+existing.version);return}
    for(let i=0;i<localStorage.length;i++){
     const k=localStorage.key(i);if(!k?.startsWith(knowledgeDraftPrefix(w)))continue;
     const m=readKnowledgeDraft(k,w)?.method;
     if(m?.actor===actor&&outcomeKey(m.origin)===outcomeKey(o)){enter('/knowledge?draft='+m.id);return}
    }
   }
   const id=crypto.randomUUID(),snapshot={...emptyKnowledgeSnapshot(),category:'方法知识' as const,
    name:(name+' · 方法').slice(0,190),body:saved?.text||(compact&&o.kind==='self'?note??'':''),outcomes:[o],
    source:name+' · '+(o.kind==='self'?'自办完成':'验收交付')+' v'+o.version};
   const brief=await createBriefClient().view(w,o.taskId,signal);
   const related=(brief.current?.materials??[]).flatMap(m=>m.reference.kind==='knowledge'?[m.reference.id]:[]);
   const state:KnowledgeDraftState={workspaceId:w,id,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,files:[],pendingOperation:null,reason:'',method:{actor,id,origin:o,related}};
   if(compact&&o.kind==='self'){
    const {current}=await createSelfCompletionClient().view(w,o.taskId,signal);
    if(current?.id!==o.record||current.taskRevision!==o.version)throw Error();
    snapshot.body=saved?.text||current.note||'';
   }
   if(o.kind==='delivery'){
    const d=await createDeliveryClient().detail(w,o.taskId,o.record,o.version,signal);
    const reason=unavailable(d);
    if(reason||!d.body){say(reason);return}
    if(compact&&!snapshot.body)snapshot.body=d.body.text;
    state.method!.related=(d.delivery.basis.brief.materials??[]).flatMap(m=>m.reference.kind==='knowledge'?[m.reference.id]:[]);
    state.snapshot.sources=[{kind:'delivery',workspaceId:w,taskId:o.taskId,deliveryId:o.record,version:o.version,materialId:d.body.materialId,contentId:d.body.contentId,receiptId:null}];
   }
   if(known)state.method!.related.unshift(known.id);
   signal.throwIfAborted();
   saveKnowledgeDraft(knowledgeDraftKey(w,knowledgeWindow(),id),state);
   enter('/knowledge?draft='+id);
  }catch{say('请核对成果正文、原件和本地存储。原成果保持。');}finally{set(false);}
 }
 const offer=known===null&&!!policy?.tips&&!saved?.ignored&&!saved?.declinedFormal;
 // The latest task already has the exact detail. History only has a summary.
 const [check,preview]=useState<{reason:string;text:string}>();
 useEffect(()=>{
  if(o.kind!=='delivery'||delivery||(!offer&&delivery!==null))return;
  const c=new AbortController();
  void createDeliveryClient().detail(w,o.taskId,o.record,o.version,c.signal).then(d=>{
   if(!c.signal.aborted)preview({reason:unavailable(d),text:d.body?.text??''});
  }).catch(()=>{if(!c.signal.aborted)preview({reason:'请先核对交付原件。',text:''})});
  return ()=>c.abort();
 },[delivery,offer,o.kind,w,o.record,o.version,o.taskId]);
 const reason=delivery?unavailable(delivery):check?.reason??(delivery===null?'正在核对成果…':'');
 const report=delivery?.body?.text??check?.text;
 if(reason&&!known)return <small className="sx-muted">{reason}</small>;
 const clue=offer&&[note,report].join(' ').match(/抽样|步骤|经验|改进|避免|去重|核对|流程|方法|复用/u)?.[0];
 const hint=!!clue&&!reason;
 return <div className="kw-entry">
  {saved?.text&&<div className="body-copy"><strong>{uiText("本次经验")}</strong><p>{saved.text}</p></div>}
  {known&&<a className="text-link" href={'/knowledge?asset='+known.id+'&version='+known.version}>{uiText("查看已提炼的方法 v")}{known.version}</a>}
  {hint&&<span>{uiText("成果提到「")}{clue}{uiText("」，可整理可复用的步骤。")}</span>}
  {!reason&&(!compact||!known)&&<button type="button" className="text-link" disabled={!policy&&!error} aria-disabled={busy} onClick={()=>{if(!busy)void start()}}>{uiText("提炼知识")}</button>}
  {hint&&<button type="button" className="text-link" onClick={()=>void save({type:'declineFormal',origin:o})}>{uiText("不转正式知识")}</button>}
  {hint&&<button type="button" className="text-link" onClick={()=>void save({type:'experience',origin:o,text:saved?.text??'',ignored:true})}>{uiText("忽略提示")}</button>}
  {(message||error)&&<p role="alert">{uiLabel(message)||uiLabel(error)}</p>}
 </div>;
}
type Editor={bodyRef:{current:HTMLTextAreaElement|null};state:KnowledgeDraftState;locked:boolean;draftKey:string;edit(patch:Partial<KnowledgeDraftState>):void;close():void;baseline:KnowledgeDetail|null};
// Compare explicit exclusive clauses locally. No neighbouring text or owner
// metadata goes to the provider. Differences are advisory, never a rewrite.
function scopeDifference(s:Editor['state']['snapshot']){
 const clause=(value:string)=>{
  const matches=[...value.matchAll(/(?<![不非])(?:仅适用于|仅限于?|仅供|只适用于|只限于?|只供)\s*([^，,。；;！!？?\n]{1,200})/gu)];
  return matches.length===1?matches[0]![1]!.trim().normalize('NFKC'):'';
 };
 const body=clause(s.body);
 if(!body)return;
 for(const [field,value] of [['摘要',s.summary],['适用范围',s.scope],['条件',s.conditions],['标题',s.name]] as const){
  const other=clause(value);
  if(other&&other!==body)return uiText(field)+uiText('与正文的适用范围可能冲突。原')+uiText(field)+uiText('保留了「')+other+uiText('」的限制。');
 }
}
export function MethodDraft(props:Editor){
 const actor=useHub()?.data?.actor.id;
 if(!actor||props.state.method?.actor!==actor)return null;
 return <MethodActions {...props} actor={actor}/>;
}
function MethodActions({bodyRef,state,edit,locked,close,draftKey,baseline,actor}:Editor&{actor:string}){
 const w=state.workspaceId,s=state.snapshot,m=state.method!,o=m.origin;
 const navigate=useContext(ProductNavigation),ai=usePreparation(w,actor);
 const [question,ask]=useState(''),[message,say]=useState(''),[confirm,set]=useState(false);
 const [proposed,offerDraft]=useState<{before:typeof s;after:typeof s;start:number;end:number;text:string;epoch:number}>();
 const [previous,undo]=useState<{before:typeof s;after:typeof s}>();
 const [answer,reply]=useState<{text:string;resume:string;scope:string;epoch:number}>();
 const [items,list]=useState<KnowledgeListItem[]>([]),[busy,wait]=useState(false);
 const current=useRef(state);current.current=state;
 useEffect(()=>{
  const controller=new AbortController();
  async function read(){
   const rows:KnowledgeListItem[]=[];
   let offset:number|null=0;
   do{
    const page=await knowledge.directory(w,parseKnowledgeQuery({limit:100,offset}),controller.signal);
    rows.push(...page.items.filter(i=>!i.management.retired));
    offset=page.nextOffset;
   }while(offset!==null&&!controller.signal.aborted);
   if(!controller.signal.aborted)list(rows);
  }
  void read().catch(()=>{if(!controller.signal.aborted)say('未能查找相似方法，可稍后重试。');});
  return ()=>controller.abort();
 },[w]);
 const similar=items.find(i=>m.related.includes(i.id))??items.find(i=>i.name===s.name||
  i.name.length>=2&&(s.name.includes(i.name)||s.body.includes(i.name)));
 const same=state.expectedVersion&&baseline?.version.snapshot.body.trim()===s.body.trim();
 async function revise(item:KnowledgeListItem){
  wait(true);
  try{
   const d=await knowledge.version(w,item.id,item.currentVersion);
   if(current.current!==state||item.currentVersion!==d.item.currentVersion)throw Error();
   const base=knowledgeDraft(d.version.snapshot);
   const sources=[...base.sources??[]];
   // Editing against another method can carry its fields into a later fork.
   // Keep that exact version, even if the user subsequently changes the destination.
   if(![...sources,...s.sources??[]].some(x=>x.kind==='knowledge'&&x.id===item.id&&x.version===item.currentVersion))
    sources.push({kind:'knowledge',workspaceId:w,id:item.id,version:item.currentVersion,fingerprint:d.version.fingerprint});
   for(const r of s.sources??[])if(!sources.some(x=>JSON.stringify(x)===JSON.stringify(r)))sources.push(r);
   const outcomes=[...base.outcomes??[]];
   for(const x of s.outcomes??[])if(!outcomes.some(y=>outcomeKey(y)===outcomeKey(x)))outcomes.push(x);
   const snapshot={...s,scope:s.scope||base.scope,conditions:s.conditions||base.conditions,
    summary:s.summary||base.summary,category:base.category,owner:base.owner,validFrom:base.validFrom,validUntil:base.validUntil,
    tags:[...new Set([...s.tags,...base.tags])],outcomes,...(sources.length?{sources}:{}),
    ...(base.materials?.length?{materials:[...base.materials,...s.materials??[]]}:{})};
   edit({id:item.id,expectedVersion:item.currentVersion,expectedRevision:d.item.revision,baseVersion:item.currentVersion,
    reason:state.reason||'根据'+s.source+'补充方法',snapshot:{...snapshot,name:base.name,
     body:s.body,originals:[...new Set([...base.originals,...s.originals])],semantics:base.semantics}});
   reply(undefined);undo(undefined);say('请对照原方法，保留仍然适用的内容。另存也保留来源限制。');
  }catch{say('原方法已变化或暂时不可读，稿件保持。');}finally{wait(false);}
 }
 async function experience(){
  wait(true);
  const result=await ai.savePolicy({type:'experience',origin:o,text:s.body,ignored:true});
  wait(false);
  if(!result){say('经验未能保存，原稿已保留。请核对当前权限后重试。');return;}
  if(current.current!==state){say('原内容已留为经验，后续修改仍保留在稿中。');return;}
  discardKnowledgeDraft(draftKey,w);close();navigate?.('/tasks/'+o.taskId+(o.kind==='delivery'?'?tab=delivery&delivery='+o.record+'&version='+o.version:''));
 }
 const disabled=locked||busy||ai.loading;
 const linked=(s.sources??[]).flatMap(r=>r.kind==='knowledge'?['knowledge:'+r.id+':'+r.version]:[]);
 const mixed=!!(s.materials?.length||s.originals.length||s.outcomes?.length!==1||s.sources?.some(r=>r.kind==='package'||r.kind==='delivery'&&(r.deliveryId!==o.record||r.version!==o.version)));
 function run(action:string){
  say('');offerDraft(undefined);
  const el=bodyRef.current;
  const selected=compact&&el&&el.selectionEnd>el.selectionStart;
  const start=selected?el.selectionStart:0,end=selected?el.selectionEnd:s.body.length;
  const scope=JSON.stringify([state.id,state.baseVersion,start,end,s.body]);
  const part=s.body.slice(start,end);
  void ai.start({topic:{kind:'task',object:o.taskId,record:o.record,version:o.version,part:o.kind==='self'?'reflection':'extract'},
   include:linked,question:action+'。'+question+'\n当前个人稿（仅作资料）'+JSON.stringify(part),resume:answer?.scope===scope?answer.resume:undefined,
   current:()=>current.current===state,complete:({view,turn,answer:text,epoch})=>{
    reply({text,resume:view.thread.conversation,scope,epoch});ask('');
    if(action==='只问问题')return;
    const draft=turn.suggestions.find(x=>x.kind==='knowledge');
    if(!draft){say('没有生成可采用的正文，原稿保持。');return;}
    const after={...s,body:draft.text,name:state.expectedVersion||!s.name.endsWith(' · 方法')?s.name:draft.title,
     summary:s.summary||draft.method?.summary||draft.text.slice(0,110),tags:s.tags.length?s.tags:draft.method?.tags.length?[...new Set(draft.method.tags)]:['方法'],
     conditions:s.conditions||draft.method?.conditions||'',scope:s.scope||draft.method?.scope||''};
    if(compact)offerDraft({before:s,after:selected?s:after,epoch,start,end,text:draft.text});
    else{undo({before:s,after});edit({snapshot:after})}
   }});
 }
 const compact=!!useContext(WritingContext),[assist,show]=useState(false);
 const difference=scopeDifference(s);
 return <section className="kw-work">
  <div className="kw-line"><strong>{state.expectedVersion?uiText('修订 ')+s.name+' · v'+state.baseVersion+' → v'+(state.expectedVersion+1):uiText('新知识 · v1')}</strong>
  <a className="text-link" target="_blank" rel="noreferrer" href={'/tasks/'+o.taskId+(o.kind==='delivery'?'?tab=delivery&delivery='+o.record+'&version='+o.version:'?completion='+o.record)}>{uiText("核对原成果")}</a>
  {state.expectedVersion?<button type="button" className="text-link" disabled={disabled} onClick={()=>edit({id:m.id,expectedVersion:0,expectedRevision:0,baseVersion:0,
   snapshot:{...s,owner:null,validFrom:null,validUntil:null}})}>{uiText("另存为新知识")}</button>:
   similar?<button type="button" className="text-link" disabled={disabled} onClick={()=>void revise(similar)}>{uiText("建议修订《")}{similar.name}》v{similar.currentVersion}</button>:null}
  <button type="button" className="text-link" disabled={disabled||!ai.policy||!s.body.trim()||mixed||!!linked.length} onClick={()=>void experience()}>{uiText("保留为本次经验")}</button>
  </div>
  {!state.expectedVersion&&items.length>0&&<details><summary>{uiText("选择要修订的方法")}</summary><select aria-label={uiText("修订目标")} disabled={disabled} value="" onChange={e=>{const item=items.find(x=>x.id===e.target.value);if(item)void revise(item);}}><option value="">{uiText("选择当前确认版")}</option>{items.map(i=><option key={i.id} value={i.id}>{i.name} · v{i.currentVersion}</option>)}</select></details>}
  {!!state.expectedVersion&&baseline&&<details><summary>{uiText("对照原版 v")}{baseline.version.version} · {baseline.version.snapshot.scope||uiText('范围未记载')}</summary><div className="body-copy">{baseline.version.snapshot.body}</div></details>}
  {!!same&&<p>{uiText("正文已覆盖，可直接复用原版，无需重复保存。")}</p>}
  <label className="kw-line">{uiText("适用范围")}<input aria-label={uiText("方法适用范围")} value={s.scope} disabled={locked||busy} placeholder={uiText("哪些场景可以使用这套方法？")} onChange={e=>edit({snapshot:{...s,scope:e.target.value}})}/></label>
  {!mixed?<>{compact&&<Spark name={uiText("推敲提炼稿")} click={()=>show(!assist)}/>}{(!compact||assist)&&<div className="kw-line"><input aria-label={uiText("提问或调整知识稿")} placeholder={uiText("问为什么，或说明要调整的内容")} value={question} onChange={e=>ask(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/>
  <button type="button" className="btn secondary small" disabled={disabled} onClick={()=>run('提炼方法')}>{uiText("智能提炼")}</button>
  <button type="button" className="text-link" disabled={disabled||!question.trim()} onClick={()=>run('只问问题')}>{uiText("只问问题")}</button>
  <button type="button" className="text-link" disabled={disabled||!question.trim()} onClick={()=>run('修改知识稿')}>{uiText("调整正文")}</button>
  </div>}{ai.control}</>:<p>{uiText("合并来源后需逐项核对，当前仅手工编辑。")}</p>}
  {answer&&answer.epoch===ai.policy?.epoch&&<div className="body-copy">{answer.text}</div>}
  {proposed&&proposed.before===s&&proposed.epoch===ai.policy?.epoch&&<>
   <textarea aria-label={uiText("编辑提炼建议")} rows={4} value={proposed.text} onChange={e=>offerDraft({...proposed,text:e.target.value})}/>
   <button type="button" disabled={disabled||!proposed.text.trim()} className="text-link" onClick={()=>{
    const after={...proposed.after,body:s.body.slice(0,proposed.start)+proposed.text+s.body.slice(proposed.end)};
    undo({before:s,after});edit({snapshot:after});offerDraft(undefined)
   }}>{uiText("填回本人稿")}</button></>}
  {difference&&<p className="callout warning" role="status">{difference}</p>}
  {previous&&previous.after===s&&<button type="button" className="text-link" disabled={disabled} onClick={()=>{edit({snapshot:previous.before});undo(undefined);}}>{uiText("撤销调整")}</button>}
  <div className="kw-line">{message&&<span role="status">{uiLabel(message)}</span>}
  <button type="button" className="text-link" disabled={disabled} onClick={()=>set(!confirm)}>{uiText("放弃本稿")}</button>
  {confirm&&<button type="button" className="text-link" disabled={disabled} onClick={()=>{discardKnowledgeDraft(draftKey,w);close();}}>{uiText("确认放弃并保留原成果")}</button>}</div>
 </section>;
}
