import {uiText,uiLabel} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import type {AssistantView,Grant,Topic,PolicyView,Turn} from '../shared/assistant.ts';
import type {CaseRoot} from '../shared/root-contracts.ts';
import {useHub} from './workspace-hub-state.ts';
import {emptyKnowledgeSnapshot} from '../shared/knowledge-contracts.ts';
import {saveKnowledgeDraft,knowledgeDraftKey,knowledgeWindow} from './knowledge-storage.ts';
import {generation} from './workspace-generation.ts';
import {Consent,coversComposition,usePolicy} from './assistant-policy.tsx';
import {assistantError} from './assistant-api.ts';

type Result={turn:Turn;answer:string;view:AssistantView;epoch:number};
type Input={textOnly?:boolean;resume?:string|undefined;topic:Topic;question:string;include?:string[];complete:(result:Result)=>void;current:()=>boolean};
type Work=Input&{view:AssistantView;policy:PolicyView;op:string};
export function usePreparation(w:string,actor:string,observe=true){
 const state=usePolicy(w,actor,observe),{api}=state;
 const cancelled=useRef(false);
 const request=useRef<Work|null>(null),busy=useRef(false),alive=useRef(true);
 const [loading,load]=useState(false),[consent,ask]=useState<Work>(),[message,say]=useState('');
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 function finish(){busy.current=false;request.current=null;load(false);ask(undefined);}
 function check(work:Input){
  if(cancelled.current)throw Error('CANCELLED');
  if(!alive.current||!work.current())throw Error('REVISION_CONFLICT');
 }
 async function run(work:Work,grant?:Grant){
  ask(undefined);load(true);
  const {op,question}=work,c=work.view.thread.conversation;
  try{
   check(work);
   let {view,policy}=work;
   if(grant&&!(work.textOnly&&work.topic.part==='compose'&&coversComposition(policy))){
    const p=await state.save({type:'grant',grant,range:view.range,modelRevision:view.model!.revision,operation:op},c,policy);
    check(work);
    if(!p)throw Error('FORBIDDEN');
    policy=p;view=await api.request(c);
   }
   check(work);
   if(view.thread.revision!==work.view.thread.revision||view.model?.revision!==work.view.model!.revision)throw Error('REVISION_CONFLICT');
   const ready=await api.request(c,'edit',{revision:view.thread.revision,input:question,scope:view.thread.scope});
   check(work);
   if(ready.range!==view.range)throw Error('REVISION_CONFLICT');
   request.current=work;say('正在整理…');
   let done:AssistantView;
   try{
    done=await api.request(c,'send',{revision:ready.thread.revision,modelRevision:work.view.model!.revision,
     operationId:op,range:ready.range,restart:!work.resume||!!grant});
   }catch(e){
    if(!['reflection','extract'].includes(work.topic.part??'')||
      !(e instanceof TypeError||e instanceof SyntaxError||e instanceof Error&&['UNKNOWN','STORAGE_UNKNOWN'].includes(e.message)))throw e;
    check(work);
    if(request.current!==work)return;
    const original=await api.request(c,'reconcile',{operationId:op}).catch(()=>null);
    if(!original||!original.turns.some(t=>t.operationId===op&&t.state!=='unknown')){
     check(work);
     say('提炼结果待核，已保留本人稿，未重复提交。');return;
    }
    done=original;
   }
   if(request.current!==work)return;
   check(work);
   const turn=done.turns.find(t=>t.operationId===op);
   if(turn?.state!=='done'||turn.error||done.stale||done.range!==ready.range)throw Error(turn?.error||'SOURCE_CHANGED');
   const latest=await state.refresh();
   check(work);
   if(latest.epoch!==policy.epoch||!latest.valid||request.current!==work)throw Error('SOURCE_CHANGED');
   const answer=done.exchanges.find(e=>e.operationId===op)?.answer??'';
   if(!answer&&!turn.plans?.length)throw Error('UNKNOWN');
   say('');work.complete({turn,answer,view:done,epoch:policy.epoch});
  }catch(e){say(assistantError(e));}finally{finish();}
 }
 async function start(input:Input){
  if(busy.current)return;
  cancelled.current=false;busy.current=true;load(true);say('');
  try{
   if(input.question.length>30000){say('本次要求过长，请缩短到三万字以内。');finish();return;}
   const policy=await state.refresh();check(input);
   if(!policy.model){say('请先在设置中确认模型与处理位置。仍可手工办理。');finish();return;}
   if(policy.state==='paused'){say('智能辅助已暂停。仍可手工办理。');finish();return;}
   let view=input.resume?await api.request(input.resume):await api.open(input.topic,true);
   check(input);
   if(view.thread.target.object!==input.topic.object||view.thread.target.part!==input.topic.part||
     view.thread.target.version!==input.topic.version||view.thread.target.record!==input.topic.record)throw Error('SOURCE_CHANGED');
   if(view.active||view.turns.some(t=>t.state==='unknown'))throw Error('INVALID_STATE');
   if(input.include)view=await api.request(view.thread.conversation,'edit',{revision:view.thread.revision,input:'',scope:{...view.thread.scope,include:input.include}});
   check(input);
   if(!view.model||view.stale)throw Error('SOURCE_CHANGED');
   const work={...input,view,policy,op:crypto.randomUUID()},g=policy.grant;
   if(input.textOnly||!policy.valid||policy.state!=='active'||!g||g.mode==='once'||g.mode==='case'||
      input.topic.part==='interpret'&&!view.authorized.includes('knowledge:'+input.topic.object+':'+input.topic.version)||
      input.topic.part==='library'&&!view.authorized.some(k=>input.include?.includes(k))||
      (input.topic.part==='reflection'||input.topic.part==='extract')&&input.include?.some(k=>!view.authorized.includes(k))||
      input.topic.part==='reflection'&&!view.authorized.includes('self:'+input.topic.record+':'+input.topic.version)||
      (input.topic.part==='check'||input.topic.part==='extract')&&!view.authorized.includes('delivery:'+input.topic.record+':'+input.topic.version)||
      input.topic.part==='plan'&&!view.authorized.includes('case:'+input.topic.object)||
      (input.topic.part==='daily'||input.topic.part==='portfolio')&&input.include?.some(k=>!view.authorized.includes(k)&&
       !g.excluded?.includes(k)&&!g.excluded?.includes(k.replace('focus:','case:'))&&!policy.limits[k.replace('focus:','case:')])||
      (g.mode==='work'||g.mode==='custom'&&g.source==='attached')&&g.object!==input.topic.kind+':'+input.topic.object){
    ask(work);load(false);return;
   }
   await run(work);
  }catch(e){say(assistantError(e));finish();}
 }
 async function stop(){
  const work=request.current;
  cancelled.current=true;
  if(!work){say('已停止，没有发送模型请求。');return;}
  request.current=null;say('已停止采用结果，已提供的资料无法收回。');
  try{await api.request(work.view.thread.conversation,'stop',{operationId:work.op});}
  catch{say('停止状态待核对，迟到结果不会应用。');}
 }
 const control=<>{(state.error||message)&&<p className="form-hint" role="status">{uiLabel(state.error)||uiLabel(message)}</p>}
 {loading&&<button type="button" className="btn secondary small" onClick={()=>void stop()}>{uiText("停止")}</button>}
 {consent&&<Consent textOnly={!!consent.textOnly} view={consent.view} policy={consent.policy} onClose={()=>{finish();say('尚未提供。可继续手工办理。');}} busy={loading} confirm={g=>void run(consent,g)}/>}</>;
 return {start,loading,control,api,policy:state.policy,savePolicy:state.save};
}

export function PersonalDraft({w,actor,id,name,body,adopt,discard,compact}:{compact?:boolean;w:string;actor:string;id:string;name:string;body:string;adopt(text:string):void;discard():void}){
 const ai=usePreparation(w,actor),[result,set]=useState<{text:string;before:string;epoch:number}>();
 const basis=JSON.stringify([name,body]),current=useRef(basis);current.current=basis;
 const [confirm,ask]=useState(false);
 return <div className="wp-personal">
 {!compact&&<button type="button" className="text-link" disabled={ai.loading||!(name+body).trim()} onClick={()=>void ai.start({
  topic:{kind:'workspace',object:w,version:1,part:'compose',record:id},question:'梳理以下任务要求，保留原意，只回复建议正文。'+basis,
  current:()=>current.current===basis,complete:r=>set({text:r.answer,before:basis,epoch:r.epoch})})}>{uiText("✦ 梳理要求")}</button>}
 <button type="button" className="text-link" onClick={()=>ask(true)}>{uiText("放弃个人稿")}</button>
 {confirm&&<span>{uiText("将清除当前未提交稿。")}<button type="button" className="text-link" onClick={discard}>{uiText("确认放弃")}</button><button type="button" className="text-link" onClick={()=>ask(false)}>{uiText("返回")}</button></span>}
 {ai.control}
 {result&&ai.policy?.epoch===result.epoch&&<section className="callout"><strong>{uiText("建议 · 仅根据本次输入")}</strong>
 <p className="wp-answer">{result.text}</p>
 {result.before===basis?<button type="button" className="text-link" onClick={()=>{adopt(result.text);set(undefined);}}>{uiText("带入个人稿")}</button>:<span>{uiText("个人稿已经修改，请重新梳理。")}</span>}
 <button type="button" className="text-link" onClick={()=>set(undefined)}>{uiText("放弃建议")}</button></section>}
 </div>;
}

type Report={scope?:string;conversation?:string;op?:string;name:string;answer:string;epoch:number;keys:string[]};
type SelectionProps={progress?:boolean;navigate?(path:string):void;items:CaseRoot[];w:string;actor:string;filter:string};
export function Portfolio(props:SelectionProps){
 const [opened,open]=useState(false);
 return <details className="wp-portfolio" onToggle={event=>{if(event.currentTarget.open)open(true);}}>
  <summary>{props.progress?uiText('分析推进情况'):uiText('总结 Case')}{uiText(" · 当前筛选 ")}{props.items.length}{uiText(" 项")}</summary>
  {opened&&<Selection {...props}/>}</details>;
}
export function Selection({items,w,actor,filter,progress,navigate}:SelectionProps){
 const ai=usePreparation(w,actor),[ids,pick]=useState<string[]>([]);
 const [question,ask]=useState(''),[resume,keep]=useState<{ids:string;c:string}>();
 const storage=[progress?'aurora.progress':'aurora.portfolio',w,actor,generation].join('.');
 const [failed,notice]=useState(false);
 const [reports,save]=useState<Report[]>(()=>{
  try{
   const data=JSON.parse(localStorage.getItem(storage)??'[]');
   if(Array.isArray(data)&&data.every(x=>typeof x?.name==='string'&&typeof x.answer==='string'&&Array.isArray(x.keys)))return data;
  }catch{/* Preserve an unreadable previous record. */}
  notice(true);return [];
 });
 const hub=useHub();
 const chosen=items.filter(x=>ids.includes(x.id)),list=chosen.length?chosen:items;
 const scopeKey=JSON.stringify([chosen.length?'选择':'筛选',filter,list.map(c=>[c.id,c.revision])]);
 const latest=useRef(scopeKey);latest.current=scopeKey;
 function summarize(follow=false){
  const scope=list.slice(0,200),mode=chosen.length?'选定集合':'筛选结果 · '+filter;
  const cases=scope.map(x=>'focus:'+x.id);
  const tasks=progress?hub?.data?.tasks.filter(x=>x.caseId&&cases.includes('focus:'+x.caseId))??[]:[];
  const keys=[...cases,...tasks.map(t=>'task:'+t.id)].slice(0,200);
  void ai.start({topic:{kind:'workspace',object:w,version:1,part:'portfolio'},resume:follow&&resume?.ids===JSON.stringify([scopeKey,keys])?resume.c:undefined,question:follow?question:progress?'分析选定 Case 推进情况，解释阻碍、优先次序和缺少的依据。':'逐项核对选定 Case，概括进展和待查事项，注明范围与局限。',
   include:keys,current:()=>latest.current===scopeKey,complete:({answer,epoch,view,turn})=>{
    keep({ids:JSON.stringify([scopeKey,keys]),c:view.thread.conversation});ask('');
    const covered=scope.map(x=>{
     const key='focus:'+x.id,s=view.catalog.find(r=>r.key===key);
     return x.code+' · '+(s?.title??'r'+x.revision)+(view.authorized.includes(key)?turn.sources.some(y=>y.key===key&&y.level!=='metadata')?'':'（未读详情）':'（未覆盖）');
    });
    const readTasks=turn.sources.filter(s=>s.key.startsWith('task:')&&s.level==='summary');
    if(progress)covered.push('关联任务已读 '+readTasks.length+'/'+tasks.length+' · '+readTasks.map(x=>x.title).join('、'));
    const detail={scope:scopeKey,conversation:view.thread.conversation,op:turn.operationId,name:mode+' · '+covered.join('、')+(list.length>200?'，另有 '+(list.length-200)+' 项未覆盖':''),answer,epoch,keys:view.authorized};
    // Carry forward only when this refresh expanded coverage under the same processor.
    const next=[detail,...reports.map(old=>!progress&&ai.policy?.valid&&ai.policy.epoch===old.epoch&&epoch===old.epoch+1&&
     old.keys.every(k=>view.authorized.includes(k))?{...old,epoch}:old)].slice(0,20);
    save(next);
    try{
     if((localStorage.getItem(storage)??'[]')!==JSON.stringify(reports))throw Error();
     if(!failed)localStorage.setItem(storage,JSON.stringify(next));
    }catch{notice(true);}
   }});
 }
 async function draft(report:Report){
  if(report.scope!==scopeKey||!ai.policy?.valid||ai.policy.epoch!==report.epoch||!navigate||!report.conversation||!report.op)return;
  try{
   const v=await ai.api.request(report.conversation),t=v.turns.find(x=>x.operationId===report.op);
   if(v.thread.target.part!=='portfolio'||v.stale||!t||t.error||t.state!=='done'||t.range!==v.range||
    v.exchanges.find(x=>x.operationId===report.op)?.answer!==report.answer)throw Error('Source changed');
   const id=crypto.randomUUID();
   const snapshot={...emptyKnowledgeSnapshot(),name:'Case 推进记录',body:report.answer+'\n\n本次读取 · '+t.sources.filter(s=>s.level==='summary').map(s=>s.title).join('、')};
   saveKnowledgeDraft(knowledgeDraftKey(w,knowledgeWindow(),id),{workspaceId:w,id,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,files:[],pendingOperation:null,reason:''});
   navigate('/knowledge?draft='+id);
  }catch{notice(true);}
 }
 return <><small>{chosen.length?uiText('已选 ')+chosen.length+uiText(' 项'):uiText('使用当前筛选结果')}</small>
 <div className="wp-options">{items.map(x=><label key={x.id}><input type="checkbox" disabled={ai.loading} checked={ids.includes(x.id)} onChange={()=>pick(old=>old.includes(x.id)?old.filter(y=>y!==x.id):[...old,x.id])}/>{x.name} · {x.code}</label>)}</div>
 <button className="btn secondary small" disabled={ai.loading||!list.length} onClick={()=>summarize()}>{progress?uiText('分析推进情况'):reports.length?uiText('按当前范围刷新'):chosen.length?uiText('总结所选'):uiText('总结全部')}</button>
 {progress&&<><div className="dw-input"><input aria-label={uiText("追问推进情况")} placeholder={uiText("优先推进哪个？")} value={question} onChange={e=>ask(e.target.value)}/>
 <button className="btn primary small" disabled={!question.trim()||!list.length||ai.loading} onClick={()=>summarize(true)}>{uiText("追问")}</button></div>
 {list.map(x=><div key={x.id} className="dw-bar"><button className="text-link" onClick={()=>navigate?.('/cases/'+x.id)}>{x.name} · {x.code}</button>
 <button className="text-link" onClick={()=>navigate?.('/tasks?status=all&caseId='+x.id)}>{uiText("关联任务")}</button></div>)}
 </>}
 {failed&&<p role="alert">{uiText("本机记录不可读或另一窗口已更新，未覆盖原记录。")}</p>}
 {ai.control}{reports.map((r,i)=><div key={i} className="callout">{r.scope!==scopeKey&&<p>{uiText("此前范围 · 仅供回看")}</p>}<strong>{ai.policy?.valid&&r.epoch===ai.policy.epoch?r.name:uiText('历史范围待核对')}</strong><p className="wp-answer">{ai.policy?.valid&&r.epoch===ai.policy.epoch?r.answer:uiText('授权已变化，请重新核对。')}</p>{progress&&r.scope===scopeKey&&ai.policy?.valid&&r.epoch===ai.policy.epoch&&<button className="text-link" onClick={()=>void draft(r)}>{uiText("整理为知识稿")}</button>}</div>)}</>;
}
