import {uiText,uiLabel} from './language.ts';
import {Sheet,Option} from './six-layer.tsx';
import {useEffect,useRef,useState} from 'react';
import type {AssistantView,Grant,PolicyView,Suggestion,TextSelection} from '../shared/assistant.ts';
import {assistantError} from './assistant-api.ts';
import {Consent,Limits,usePolicy} from './assistant-policy.tsx';
import type {BriefController,BriefGuard} from './brief-state.ts';
import {Dialog} from './ui.tsx';

type Ready=NonNullable<Awaited<ReturnType<BriefController['assistantBaseline']>>>;
const checkOnly='只检查所选文字，指出缺项和歧义，直接回复，不生成替换文字。';
function pendingSuggestion(view:AssistantView){
 const turn=view.turns.at(-1);
 if(turn?.state!=='done')return;
 const exchange=view.exchanges.find(x=>x.operationId===turn.operationId);
 if(!exchange||exchange.question===checkOnly)return;
 return turn.suggestions.find(s=>s.state==='pending'&&s.text);
}
type Work={ready:Ready;before:BriefGuard;view:AssistantView;op:string;policy:PolicyView;selection?:TextSelection;question:string;action:string};
type Choice={work:Work;s:Suggestion};
type Undo={before:BriefGuard;after:BriefGuard;policy:PolicyView};
function Changes({from,to}:{from:string;to:string}){
 let i=0,j=0;
 while(i<from.length&&from[i]===to[i])i++;
 while(j<Math.min(from.length,to.length)-i&&from[from.length-1-j]===to[to.length-1-j])j++;
 return <div className="aw-changes" aria-label={uiText("正文修改对比")}>{from.slice(0,i)}<del>{from.slice(i,from.length-j)}</del><ins>{to.slice(i,to.length-j)}</ins>{j?from.slice(-j):''}</div>;
}
function result(original:string,s:Suggestion){
 const a=s.selection;
 return a?original.slice(0,a.start)+s.text+original.slice(a.end):s.text;
}
export function Writing({b,children,compact}:{compact?:{discuss:boolean;close():void};b:BriefController;children:import('react').ReactNode}){
 const v=b.view!,e=b.editor!,id=v.item.id,key='task:'+id;
 const state=usePolicy(v.item.workspaceId,v.actor.id),{api,policy:p}=state;
 const topic={kind:'task' as const,part:'writing' as const,object:id,version:e.baseVersion||1};
 const [panel,open]=useState(''),[note,write]=useState(''),[noteBase,base]=useState<PolicyView>();
 const [selection,select]=useState<TextSelection>(),[choice,choose]=useState<Choice>(),[undo,keep]=useState<Undo>();
 const [request,ask]=useState<Work>(),[running,run]=useState<Work>(),[busy,wait]=useState(false);
 const [missingModel,unavailable]=useState(false);
 const [message,say]=useState(''),[answer,reply]=useState(''),[compare,show]=useState(false),[expanded,expand]=useState(false);
 const [question,type]=useState(''),[last,setLast]=useState<AssistantView>();
 const resultEpoch=useRef<number|undefined>(undefined);
 const life=useRef(0),stopped=useRef(''),dirty=useRef(false);
 const [updates,changes]=useState<string[]>([]);
 const attached=(e.materials??[]).flatMap(m=>m.reference.kind==='knowledge'?[m.reference.id+':'+m.reference.version]:[]);
 useEffect(()=>{
  const next:string[]=[];
  for(const k of attached){
   const [asset,n]=k.split(':');
   const item=p?.objects.find(o=>o.key==='knowledge:'+asset);
   if(item?.version&&item.version>Number(n))next.push(item.name+'（原 v'+n+'）');
  }
  changes(next);
 },[p,e.materials]);
 const [merge,setMerge]=useState<{text:string;guard:BriefGuard}>();
 const inputKey=['aurora.writing',v.item.workspaceId,v.actor.id,id,e.baseVersion,e.workspaceGeneration].join('.');
 useEffect(()=>{
  try{const value=sessionStorage.getItem(inputKey);if(value){type(value);dirty.current=true;expand(true);}}catch{say('未发问题暂不能自动保留。');}
 },[inputKey]);
 function draft(text:string){
  dirty.current=true;type(text);
  try{sessionStorage.setItem(inputKey,text);}catch{say('未发问题暂不能自动保留。');}
 }
 // Keep the user's live edits in the existing durable editor during review.
 // Explicit saves still use the standard revision checks.
 useEffect(()=>{
  b.setReviewing(!!running||!!choice);
  return ()=>b.setReviewing(false);
 },[running,choice,b.setReviewing]);
 const blocked=!b.canWrite||b.conflict||busy||!p;
 const area=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{
  const node=area.current;
  node?.addEventListener('select',selectionChanged);
  return ()=>node?.removeEventListener('select',selectionChanged);
 },[compare]);
 const close=()=>open('');
 function selectionChanged(){
  const node=area.current;
  if(!node||node.selectionStart===node.selectionEnd){select(undefined);return;}
  select({start:node.selectionStart,end:node.selectionEnd,text:node.value.slice(node.selectionStart,node.selectionEnd)});
 }
 useEffect(()=>{
  const seq=++life.current;
  void api.list().then(async list=>{
   const thread=list.find(x=>x.target.part==='writing'&&x.target.object===id&&x.target.version===topic.version);
   if(!thread)return;
   const view=await api.request(thread.conversation);
   if(life.current!==seq||dirty.current)return;
   setLast(view);
   const turn=view.turns.at(-1);
   if(view.thread.input||turn){
    type(view.thread.input);reply(view.exchanges.at(-1)?.answer??'');
    if(view.active)say('仍在处理，可停止或稍后重新读取。');
    else if(turn?.state==='unknown')say('上次处理结果待核对。');
    else if(pendingSuggestion(view))say('有未采用建议，可继续比较。');
   }
  }).catch(err=>say(assistantError(err)));
  return ()=>{life.current++;};
 },[api,id,topic.version]);
 useEffect(()=>{
  if(p&&last&&(p.state!=='active'||!p.valid||resultEpoch.current!==undefined&&resultEpoch.current!==p.epoch||choice&&choice.work.policy.epoch!==p.epoch)){
   choose(undefined);setMerge(undefined);keep(undefined);reply('');show(false);setLast(undefined);
  }
 },[p,last,choice]);
 async function adopt({work,s}:Choice){
  if(!work.ready.unchanged()){show(true);say('人工稿已变化。请核对差异，按当前稿重新准备。');return;}
  wait(true);
  try{
   await api.request(work.view.thread.conversation,'apply',{operationId:work.op,candidate:s.id,text:s.text});
   await work.ready.adopted();
   const after=b.guard();
   if(!after||after.draftRevision!==work.before.draftRevision+1||after.start.body!==result(work.before.start.body,s))throw Error('REVISION_CONFLICT');
   keep({before:work.before,after,policy:work.policy});choose(undefined);setMerge(undefined);show(false);select(undefined);
   compact?.close();say('已填入本人编辑稿，尚未保存为新版本。');expand(true);
  }catch(err){say(assistantError(err));}finally{wait(false);}
 }
 function beginMerge(item:Choice){
  const g=b.guard(),original=item.work.before.start;
  if(!g||g.version!==item.work.before.version||g.draftRevision!==item.work.before.draftRevision||
   JSON.stringify([g.start.materials,g.start.references,g.start.reason,g.start.providedBy])!==
    JSON.stringify([original.materials,original.references,original.reason,original.providedBy])){
   say('版本、资料或其他字段已变化。请按当前稿重新准备。');return;
  }
  setMerge({guard:g,text:g.start.body+'\n\n'+item.s.text});
 }
 async function send(work:Work,grant?:Grant){
  wait(true);ask(undefined);
  const seq=life.current;
  try{
   const {op,question:q,selection:part,action}=work,c=work.view.thread.conversation;
   let view=work.view;
   if(grant){
    if(!work.ready.unchanged()||seq!==life.current)throw Error('REVISION_CONFLICT');
    const policy=await state.save({type:'grant',grant,range:view.range,modelRevision:view.model!.revision,operation:op},c,work.policy);
    if(!policy)return;
    if(action==='调整范围'){say('已更新资料范围，未发起调用。');return;}
    work={...work,policy};
    const next=await api.request(c);
    if(next.thread.revision!==view.thread.revision)throw Error('REVISION_CONFLICT');
    view=next;
   }
   if(!work.ready.unchanged()||seq!==life.current)throw Error('REVISION_CONFLICT');
   if(!view.authorized.some(k=>k.startsWith('brief:')))throw Error('FORBIDDEN');
   const approved=view.range;
   view=await api.request(c,'edit',{revision:view.thread.revision,input:q,scope:view.thread.scope});
   if(view.range!==approved||!work.ready.unchanged()||seq!==life.current||view.model?.revision!==work.view.model?.revision)throw Error('REVISION_CONFLICT');
   run(work);say('正在核对依据和说明书…');reply('');choose(undefined);setMerge(undefined);show(false);
   const done=await api.request(c,'send',{revision:view.thread.revision,operationId:op,range:view.range,modelRevision:view.model!.revision,
    ...(part?{selection:part}:{}),...(grant?.mode==='once'?{restart:true}:{})});
   if(seq!==life.current)return;
   resultEpoch.current=work.policy.epoch;setLast(done);
   const turn=done.turns.find(t=>t.operationId===op);
   if(stopped.current===op||turn?.state==='cancelled'){say('已停止，原稿保留。已经提供的资料无法收回。');return;}
   if(turn?.state!=='done'||turn.error)throw Error(turn?.error||'UNKNOWN');
   const text=done.exchanges.find(x=>x.operationId===op)?.answer??'';
   reply(text);say('');expand(true);draft('');
   const s=turn.suggestions.find(s=>s.state==='pending'&&s.kind===(part?'selection':'brief')&&s.text);
   if(!s||action==='解释'||action==='只检查这段')return;
   const next={work,s};
   choose(next);
   if(!compact&&action==='智能起草'&&!work.before.start.body.trim()&&work.ready.unchanged()&&!done.manualOnly&&turn.suggestions.length===1&&
      !done.catalog.some(x=>['missing','denied','unavailable'].includes(x.level))&&!s.conflict&&text.trim()==='已核对，可填入。'){
    await adopt(next);
   }else{show(true);if(!work.ready.unchanged())say('起草期间你修改了正文或资料。已保留人工稿。');}
  }catch(err){say(assistantError(err));}finally{run(undefined);wait(false);}
 }
 async function start(action:string,part?:TextSelection){
  dirty.current=true;wait(true);say('');
  try{
   unavailable(false);
   if(!p?.model&&!(await state.refresh()).model){unavailable(true);return;}
   const ready=await b.assistantBaseline(),before=b.guard();
   if(!ready||!before||!ready.unchanged())throw Error('REVISION_CONFLICT');
   const view=await api.open(topic),policy=await state.refresh();
   if(!view.model){unavailable(true);return;}
   const q=action==='更新相关内容'?'核对以下新旧准确版本，只准备正文变化和拟引用建议。核对变更的金额、期限及关联条件，使用 aurora_cite_source 提议新版。发现冲突先说明：'+updates.join('、'):action==='追问'?question:action==='解释'?'只解释所选文字，不修改。':action==='智能改写'?'仅改写选段，用 selection 准备替换文字。':
    action==='压缩选段'?'压缩所选文字，保留数字和限制。用 selection 准备替换文字。':
    action==='只检查这段'?checkOnly:
    action==='自定义要求'?'仅按以下要求修改选段，用 selection 准备替换文字：'+question:
    action==='智能起草'?'根据当前任务和获准依据，起草完整任务说明书。如有疑问先问我。':'检查当前说明书和引用，指出冲突、缺项，准备完善后的全文建议。';
   if(view.active){setLast(view);say('仍在处理，可停止或稍后重新读取。');return;}
   const work:Work={ready,before,view,policy,question:q,action,op:crypto.randomUUID(),...(part?{selection:part}:{})};
   if(action==='比较修改'){
    const turn=view.turns.at(-1),s=pendingSuggestion(view);
    if(!turn||!s||s.baseline===''||turn.range!==view.range)throw Error('SOURCE_CHANGED');
    choose({work:{...work,op:turn.operationId},s});show(true);return;
   }
   if(action==='调整范围'||!view.authorized.some(x=>x.startsWith('brief:'))||!policy.valid||policy.state!=='active'||policy.grant?.mode==='once'||policy.grant?.mode==='work'&&policy.grant.object!==key){ask(work);return;}
   await send(work);
  }catch(err){say(assistantError(err));}finally{wait(false);}
 }
 async function stop(){
  const op=running?.op??last?.active,c=running?.view.thread.conversation??last?.thread.conversation;
  if(!op||!c)return;
  stopped.current=op;say('正在停止…');
  try{setLast(await api.request(c,'stop',{operationId:op}));say('已请求停止，已提供的资料无法收回。');}
  catch{say('停止结果待核对，请重新读取。');}
 }
 const canUndo=undo&&b.guard()?.generation===undo.after.generation&&e.draftRevision===undo.after.draftRevision&&p?.epoch===undo.policy.epoch&&p.valid;
 async function revert(){
  if(!undo||!canUndo)return;
  wait(true);
  try{
   const policy=await state.refresh();
   if(!policy.valid||policy.epoch!==undo.policy.epoch||!await b.replace(undo.before.start,'撤销智能操作前的稿件',undo.after))throw Error('REVISION_CONFLICT');
   keep(undefined);say('已恢复原稿及资料。');compact?.close();
  }catch(err){say(assistantError(err));}finally{wait(false);}
 }
 const comparing=compare&&choice;
 const turn=last?.turns.at(-1);
 const references=choice?.s.citations??[];
 const background=turn?.sources.filter(x=>x.level!=='metadata'&&!references.includes(x.key)&&!attached.some(a=>x.key==='knowledge:'+a)&&!x.key.startsWith('guide:'))??[];
 const pending=last&&pendingSuggestion(last);
 if(compact){
  // A read-only draft can keep the selection and receive focus when the sheet closes.
  const retaining=b.busy&&b.pending&&!b.pending.thenSave&&'body' in b.pending.input;
  const part=selection&&e.body.slice(selection.start,selection.end)===selection.text?selection:undefined;
  const intended=choice&&choice.work.ready.unchanged()&&choice.work.policy.epoch===p?.epoch&&
    (part?choice.s.selection?.start===part.start&&choice.s.selection.end===part.end&&choice.s.selection.text===part.text:!choice.s.selection);
  const submit=()=>{if(!blocked&&question.trim())void start(part?'自定义要求':'追问',part)};
  return <>
   <textarea ref={area} name="briefBody" aria-label={uiText("工作要求")} placeholder={uiText("写下工作要求…")} spellCheck={false} maxLength={200000} value={e.body}
    readOnly={!!retaining} disabled={!!b.pending&&!retaining} onSelect={selectionChanged} onChange={ev=>{select(undefined);b.change({body:ev.target.value})}}/>
   {canUndo&&<button className="text-link" disabled={blocked} onClick={()=>void revert()}>{uiText("撤销采用")}</button>}
   {message&&!compact.discuss&&<small role="status">{uiLabel(message)}</small>}
   {compact.discuss&&<Sheet title={part?uiText('修改选段'):uiText('工作要求')} close={compact.close}>
    <div className="td-stack td-talk">
     <small>{part?uiText('仅选中段落 · ')+part.text.length+uiText(' 字'):uiText('本人稿 · 基于 V')+e.baseVersion}</small>
     <strong>{v.item.name}</strong>
     {part&&<blockquote className="td-text">{part.text}</blockquote>}
     {missingModel&&<p>{uiText("尚未配置模型，可继续手工编辑。")}</p>}
     {(message||state.error)&&<p role="status">{uiLabel(message)||uiLabel(state.error)}</p>}
     {answer&&<p className="td-text">{answer}</p>}
     {choice&&intended?<><Changes from={part?.text??e.body} to={choice.s.text}/>
      <details><summary>{uiText("编辑建议")}</summary><textarea rows={6} aria-label={uiText("修改建议")} maxLength={100000} value={choice.s.text} onChange={ev=>choose({...choice,s:{...choice.s,text:ev.target.value}})}/></details>
      {references.length>0&&<p>{uiText("采用时同步更新依据 · ")}{references.map(k=>last?.catalog.find(x=>x.key===k)?.title??k).join('、')}</p>}
      {choice.s.conflict&&<p role="alert">{uiText("存在约束冲突，请核对原文和建议。")}</p>}
      <button className="sx-main" disabled={blocked||!choice.s.text.trim()} onClick={()=>void adopt(choice)}>{choice.s.conflict?.internal?uiText('仅保留内部例外'):uiText('采用到本人稿')}</button>
      <button onClick={()=>choose(undefined)}>{uiText("放弃建议")}</button></>:choice?<p>{uiText("原稿、选段或许可已变化，请重新讨论。")}</p>:null}
     {running||last?.active?<button onClick={()=>void stop()}>{uiText("停止")}</button>:<fieldset disabled={blocked}>
      <Option name={part?uiText('改得更清楚'):e.body.trim()?uiText('检查与完善'):uiText('起草全文')} click={()=>void start(part?'智能改写':e.body.trim()?'检查与完善':'智能起草',part)}/>
      {part&&<><Option name={uiText("压缩选段")} click={()=>void start('压缩选段',part)}/>
       <Option name={uiText("只检查这段")} click={()=>void start('只检查这段',part)}/></>}
      {!part&&<Option name={uiText("调整资料范围")} click={()=>void start('调整范围')}/>}
      {!choice&&pending&&<Option name={uiText("比较上次建议")} click={()=>void start('比较修改',part)}/>}
     </fieldset>}
     <div className="td-question"><textarea data-focus rows={2} aria-label={uiText("继续讨论")} placeholder={part?uiText('这段想怎么改？'):uiText('说说你的想法…')} value={question} disabled={busy}
      onChange={ev=>draft(ev.target.value)} onKeyDown={ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.nativeEvent.isComposing){ev.preventDefault();submit()}}}/>
      <button disabled={blocked||!question.trim()} onClick={submit} aria-label={uiText("发送要求")}>↑</button></div>
    </div>
    {request&&<Consent view={request.view} policy={request.policy} busy={busy} onClose={()=>{ask(undefined);say('尚未提供，仍可手工编辑。')}} confirm={g=>void send(request,g)}/>}
   </Sheet>}
  </>
 }
 return <>
 <header className="brief-document-header"><div><p className="eyebrow">{uiText("本人编辑稿 · 基于 v")}{e.baseVersion}</p><h2>{uiText("任务说明书")}</h2><small>{v.item.caseId?p?.objects.find(x=>x.key==='case:'+v.item.caseId)?.name??uiText('关联 Case'):uiText('独立任务')} · {v.item.owner?.name??uiText('未指定负责人')} · {v.item.dueDate??uiText('日期未定')}</small></div>
 <div className="brief-actions">
 {comparing?null:selection?<><button className="btn primary small" disabled={blocked} onClick={()=>void start('智能改写',selection)}>{uiText("智能改写")}</button><button className="btn secondary small" disabled={blocked} onClick={()=>void start('解释',selection)}>{uiText("解释")}</button><button className="btn secondary small" disabled={blocked} onClick={()=>{expand(true);open('custom');}}>{uiText("自定义要求")}</button></>:
 <button className="btn primary small" disabled={blocked} onClick={()=>void start(e.body.trim()?'检查与完善':'智能起草')}>✦ {e.body.trim()?uiText('检查与完善'):uiText('智能起草')}</button>}
 <button className="btn secondary small" disabled={!p} onClick={()=>{base(p);write(p?.notes[id]??'');open('note');}}>{uiText("编辑备注")}</button>
 <button className="btn quiet small" onClick={()=>open('limit')}>{uiText("资料限制")}</button>
 <button className="btn quiet small" disabled={blocked} onClick={()=>void start('调整范围')}>{uiText("调整范围")}</button>
 </div></header>
 <div className="brief-editor-body">{comparing&&merge?<textarea aria-label={uiText("核对合并稿")} value={merge.text} onChange={ev=>setMerge({...merge,text:ev.target.value})}/>:comparing?<Changes from={e.body} to={result(choice.work.before.start.body,choice.s)}/>:<>
 <label htmlFor="brief-full-body" className="sr-only">{uiText("Markdown 说明书全文")}</label>
 <textarea id="brief-full-body" ref={area} name="briefBody" spellCheck={false} placeholder={uiText("写下工作背景、交付要求、范围与验收标准，也可以从智能起草开始。")} value={e.body} maxLength={200000}
 onSelect={selectionChanged} onChange={event=>{select(undefined);b.change({body:event.target.value});}} disabled={!!b.pending}/></>}
 <div className="brief-editor-tools"><span>{comparing?uiText('比较修改 · 删除与新增'):uiText('Markdown · 自动保留本人稿')}</span><span>{e.body.length.toLocaleString()}{uiText(" / 200,000 字符")}</span></div>
 <div className="aw-tools">
 {missingModel&&<p role="status">{uiText("尚未配置模型，可直接手工编辑或")}<a href="/settings" target="_blank" rel="noopener noreferrer">{uiText("前往 AI 辅助设置")}</a>。</p>}
 {(message||state.error)&&<p role="status">{uiLabel(message)||uiLabel(state.error)}</p>}
 {(running||last?.active)&&<button className="btn secondary small" onClick={()=>void stop()}>{uiText("停止")}</button>}
 {last?.active&&!running&&<button className="text-link" onClick={()=>void api.request(last.thread.conversation).then(x=>{setLast(x);say(x.active?'仍在处理':'已读取最新结果');reply(x.exchanges.at(-1)?.answer??'');},err=>say(assistantError(err)))}>{uiText("重新读取")}</button>}
 {choice?.s.conflict&&<section className="callout warning"><strong>{uiText("要求与依据存在冲突 · ")}{last?.catalog.find(s=>s.key===choice.s.conflict?.key)?.title}</strong>
 <blockquote>{choice.s.conflict.quote}</blockquote><p>{choice.s.conflict.internal?uiText('此方案只保留为内部例外，采用后将阻止本任务交接。'):uiText('建议保留依据中的要求，请对照原文核对。')}</p></section>}
 {choice&&<div className="brief-actions">{comparing&&!choice.work.ready.unchanged()&&!choice.s.selection&&(merge?
 <><button className="btn primary small" disabled={blocked||!merge.text.trim()} onClick={()=>void adopt({work:{...choice.work,before:merge.guard,ready:{...choice.work.ready,...b.adoption(merge.guard)}},s:{...choice.s,text:merge.text}})}>{uiText("采用合并稿")}</button><button className="text-link" onClick={()=>setMerge(undefined)}>{uiText("取消合并")}</button></>:
 <button className="btn secondary small" disabled={blocked} onClick={()=>beginMerge(choice)}>{uiText("以人工稿为基础追加建议")}</button>)}
 {comparing&&choice.work.ready.unchanged()&&<button className="btn primary small" disabled={blocked} onClick={()=>void adopt(choice)}>{choice.s.conflict?.internal?uiText('仅保留内部例外'):choice.s.selection?uiText('替换选段'):uiText('采用修改')}</button>}
 <button className="btn secondary small" onClick={()=>show(!compare)}>{compare?uiText('查看原稿'):uiText('比较修改')}</button>
 {comparing&&<button className="text-link" onClick={()=>{show(false);expand(false);}}>{uiText("稍后处理")}</button>}
 <button className="text-link" disabled={busy} onClick={()=>void api.request(choice.work.view.thread.conversation,'discard',{operationId:choice.work.op,candidate:choice.s.id}).then(view=>{setLast(view);choose(undefined);setMerge(undefined);show(false);},err=>say(assistantError(err)))}>{uiText("放弃建议")}</button></div>}
 {undo&&canUndo&&!choice&&<button className="text-link" disabled={blocked} onClick={()=>void revert()}>{uiText("撤销上次智能操作")}</button>}
 {undo&&!canUndo&&!choice&&p?.valid&&p.epoch===undo.policy.epoch&&<button className="text-link" onClick={()=>open('prior')}>{uiText("比较修改")}</button>}
 {!undo&&!choice&&pending&&p?.valid&&p.state==='active'&&<button className="text-link" onClick={()=>void start('比较修改')}>{uiText("比较修改")}</button>}
 {expanded&&<><p className="aw-answer">{answer}</p><div className="brief-actions">
 <input aria-label={uiText("继续追问")} value={question} disabled={busy} placeholder={panel==='custom'?uiText('说明选段修改要求'):uiText('继续追问，或说明需要怎样修改')} onChange={ev=>{draft(ev.target.value);}}/>
 <button className="btn secondary small" disabled={blocked||!question.trim()} onClick={()=>{void (panel==='custom'?start('自定义要求',selection):start('追问'));close();}}>{uiText("发送要求")}</button></div></>}
 {(expanded||last)&&<button className="text-link" onClick={()=>expand(!expanded)}>{expanded?uiText('收起'):uiText('继续追问')}</button>}
 </div></div>
 {updates.length>0&&<p className="callout">{uiText("引用有新版 · ")}{updates.join('、')}{uiText("。原稿仍按已选版本。 ")}<button className="text-link" disabled={blocked} onClick={()=>void start('更新相关内容')}>{uiText("更新相关内容")}</button></p>}
 {comparing&&references.length>0&&<p className="callout">{uiText("采用时同步更新依据 · ")}{references.map(k=>last?.catalog.find(x=>x.key===k)?.title).join('、')}</p>}
 <details className="brief-editor-reference"><summary>{uiText("参考资料 · 编辑稿选入 ")}{e.references.length+(e.materials?.length??0)}{uiText(" 项 · 另参考 ")}{background.length}{uiText(" 项")}</summary>
 {children}
 {background.length>0&&<section className="aw-background"><strong>{uiText("本轮另参考 · 未增加正式引用")}</strong>
 {background.map(s=><p key={s.key}>{s.link?<a href={s.link} target="_blank" rel="noopener noreferrer">{s.title}</a>:s.title} · {s.level==='excerpt'?uiText('节选'):uiText('背景参考')}</p>)}</section>}
 <button className="text-link" disabled={blocked} onClick={()=>void start('调整范围')}>{uiText("排除或恢复提供范围")}</button></details>
 {panel==='prior'&&undo&&<Dialog title={uiText("比较修改")} description={uiText("已保留后续人工修改，不覆盖当前稿。")} onClose={close}><div className="dialog-body"><Changes from={undo.after.start.body} to={e.body}/>
 {[undo.after.start,e].map((x,i)=><section key={i}><strong>{i?uiText('当前'):uiText('智能采用后')}{uiText("资料 · ")}{x.references.length+(x.materials?.length??0)}</strong>
 {x.references.map((r,n)=><p key={n}>{r.kind==='input'?r.title:r.recordId+' v'+r.version}</p>)}
 {x.materials?.map(({reference:r,range},n)=><p key={n}>{r.kind==='knowledge'?p?.objects.find(o=>o.key==='knowledge:'+r.id)?.name:r.kind} · {'version' in r?'v'+r.version:uiText('准确版')} · {range.kind}</p>)}</section>)}</div></Dialog>}
 {panel==='note'&&<Dialog title={uiText("本人备注")} description={uiText("仅本人可见，不随说明书、模型输入或交接提供，不改变版本。")} onClose={close}><div className="dialog-body aw-form"><textarea aria-label={uiText("本人备注")} rows={6} value={note} maxLength={5000} onChange={ev=>write(ev.target.value)}/>{state.error&&<p role="alert">{uiLabel(state.error)}</p>}</div><footer className="dialog-footer"><button className="btn primary" onClick={()=>void state.save({type:'note',task:id,text:note},'',noteBase).then(x=>{if(x)close();})}>{uiText("保存备注")}</button></footer></Dialog>}
 {p&&panel==='limit'&&<Limits state={state} initial={key} close={close}/>}
 {request&&<Consent view={request.view} policy={request.policy} busy={busy} onClose={()=>{ask(undefined);say('尚未提供，仍可手工编辑。');}} confirm={g=>void send(request,g)}/>}
 </>;
}
