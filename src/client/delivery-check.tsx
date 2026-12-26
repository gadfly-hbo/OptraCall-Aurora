import {uiText,uiLabel} from './language.ts';
import {useContext} from 'react';
import {WritingContext} from './six-writing.tsx';
import {Sheet,Spark} from './six-layer.tsx';
import {useEffect,useRef,useState} from 'react';
import type {AssistantView,Topic} from '../shared/assistant.ts';
import type {ReviewSource} from '../shared/acceptance-contracts.ts';
import type {DeliveryDetail} from '../shared/delivery-contracts.ts';
import {createDeliveryClient} from './delivery-api.ts';
import {assistantError,sameTopic} from './assistant-api.ts';
import {usePreparation} from './preparation.tsx';

interface Editor {
 note:string;
 raw():string|null|undefined;
 change(value:string):void;
}
type Props={w:string;actor:string;source:ReviewSource;blocked:boolean;editor?:Editor;
 prepare?():void;launch?:boolean;consume?():void};
const deliveries=createDeliveryClient();

export function DeliveryCheck(props:Props){
 const {w,actor,source:s,editor,blocked}=props;
 const topic:Topic={kind:'task',object:s.taskId,part:'check',record:s.deliveryId,version:s.version};
 const ai=usePreparation(w,actor);
 const [original,read]=useState<DeliveryDetail>(),[view,show]=useState<AssistantView>();
 const [query,ask]=useState(''),[notice,say]=useState(''),[tick,refresh]=useState(0);
 const [undo,keep]=useState<{from:string;to:string;raw:string|null|undefined;epoch:number}>();
 const [dismissed,dismiss]=useState('');
 const latest=useRef(props);latest.current=props;
 const alive=useRef(true);
 const turn=view?.turns.at(-1);
 const verified=turn?.state==='done'&&!turn.error&&!view?.stale&&ai.policy?.valid&&ai.policy.state==='active';
 const answer=verified&&!blocked&&original?.completeOriginal&&!original.supersededBy&&original.relation!=='historical'?view?.exchanges.find(x=>x.operationId===turn.operationId)?.answer:'';
 const draft=verified&&!blocked&&original?.completeOriginal&&!original.supersededBy&&original.relation!=='historical'?turn.suggestions.find(x=>x.kind==='review'&&x.text&&x.id!==dismissed):undefined;
 const unknown=turn?.state==='unknown';
 const loading=ai.loading||!!view?.active;
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  alive.current=true;
  const controller=new AbortController();
  const current=()=>!controller.signal.aborted;
  let timer=0;
  async function load(){
   try{
    const [detail,threads]=await Promise.all([deliveries.detail(w,s.taskId,s.deliveryId,s.version,controller.signal),ai.api.list()]);
    if(!current())return;
    read(detail);
    const existing=threads.find(x=>sameTopic(x.target,topic));
    const data=existing?await ai.api.request(existing.conversation):undefined;
    if(current()){
     show(data);setReady(true);
     if(data?.active)timer=window.setTimeout(()=>refresh(n=>n+1),1300);
    }
   }catch{if(current())say('暂时无法核实交付，请重读原件。');}
  }
  void load();
  return ()=>{alive.current=false;controller.abort();clearTimeout(timer);};
 },[s.taskId,s.deliveryId,s.version,w,actor,tick,ai.policy?.epoch]);
 // A channel receipt can acquire the same turn while a manual request opens.
 const wasLoading=useRef(false);
 useEffect(()=>{
  if(wasLoading.current&&!ai.loading)refresh(n=>n+1);
  wasLoading.current=ai.loading;
 },[ai.loading]);
 const usable=ready&&!blocked&&original?.completeOriginal&&original.body?.text&&!original.supersededBy&&original.relation!=='historical';
 async function apply(text:string,revert=false){
  if(!editor||!view||!turn||!usable||loading)return;
  const raw=editor.raw();
  try{
   const check=await ai.api.request(view.thread.conversation);
   const last=check.turns.at(-1);
   if(raw===undefined||!alive.current||last?.operationId!==turn.operationId||last.error||check.stale||
     latest.current.blocked||latest.current.editor?.note!==editor.note||editor.raw()!==raw||
     (revert?undo?.raw!==raw:!last.suggestions.some(x=>x.id===draft?.id&&x.text===text)))throw Error();
   editor.change(text);
   keep(revert?undefined:{from:editor.note,to:text,raw:editor.raw(),epoch:ai.policy!.epoch});
   dismiss(draft?.id??'');say('');
  }catch{say('授权、依据或稿件已变化，已保留当前内容。');}
 }
 function run(kind:'review'|'question'|'draft'){
  if(!usable||loading||unknown)return;
  const note=editor?.note??'',raw=editor?.raw();
  let question=kind==='draft'?'准备补充意见，仅限原要求。现有本人稿与修改要求如下：'+JSON.stringify([note,query]):
    kind==='question'?'只解释，不修改稿件。'+query:original.response?'先复核原缺口，再核对其他变动。':'按本轮依据核对交付。';
  say('');
  void ai.start({topic,resume:view?.thread.conversation,question,current:()=>alive.current&&!latest.current.blocked,
   complete:({view:v,turn:t,epoch})=>{
    show(v);ask('');window.dispatchEvent(new Event('aurora-check'));
    if(kind==='draft'){
     const candidate=t.suggestions.find(x=>x.kind==='review');
     if(!candidate)return;
     if(editor&&raw!==undefined&&!note&&!latest.current.editor?.note&&editor.raw()===raw&&candidate.text.length<=20000){
      editor.change(candidate.text);keep({from:'',to:candidate.text,raw:editor.raw(),epoch});dismiss(candidate.id);
     }else say('保留本人稿，请比较后采用。');
    }
   }});
 }
 useEffect(()=>{
  if(!ready||blocked||!props.launch)return;
  props.consume?.();if(!turn)run('review');
 },[ready,blocked,props.launch]);
 async function resolve(){
  if(!view||!turn)return;
  try{show(await ai.api.request(view.thread.conversation,view.active?'stop':'reconcile',{operationId:turn.operationId}));refresh(n=>n+1);}
  catch{say('请核对原请求，没有重新发起。');}
 }
 const [opened,open]=useState(false),compact=!!useContext(WritingContext)&&!editor;
 const check=<section className="wd-check">
 {!editor&&original&&<>{original.body&&<div className="wd-body">{original.body.text}</div>}
 <details><summary>{uiText("本轮依据 · ")}{original.delivery.basis.adoptionFactId?uiText('实际采用'):uiText('仅本地核对')} v{original.delivery.basis.brief.version}</summary>
 <div className="wd-body">{original.delivery.basis.brief.body}</div></details>
 {!original.completeOriginal||!original.body?<p className="callout warning">{uiText("原件不全或没有可读正文，请打开原件核实。不能根据摘要作出判断。")}</p>:
 <small>{uiText("核对使用交付正文。附件、链接和其他条件需另行核实。")}</small>}</>}
 {!editor&&original?.response&&<p className="callout">{uiText("本份回应原交付 v")}{original.response.version}{uiText("。请先看原缺口，再检查其他变动。")}<a className="text-link" href={'/tasks/'+s.taskId+'?tab=delivery&delivery='+original.response.deliveryId+'&version='+original.response.version}>{uiText("对照原交付与补充意见")}</a></p>}
 {!editor&&<div className="wd-actions"><button className="btn secondary small" disabled={!usable||loading||unknown} onClick={()=>run('review')}>{answer?uiText('重新核对'):original?.response?uiText('复核补交'):uiText('核对交付')}</button>
 {props.prepare&&<button className="text-link" disabled={blocked||loading} onClick={props.prepare}>{answer?uiText('准备补充意见'):uiText('要求补充')}</button>}</div>}
 {answer&&<article className="callout"><strong>{uiText("本轮核对 · 供本人判断")}</strong><div className="wd-body">{answer}</div>
 <details><summary>{uiText("核对依据与记录")}</summary>{turn?.sources.map(x=><p key={x.key}>{x.title}</p>)}
 {view?.exchanges.slice(0,-1).map(x=><p key={x.operationId}>{x.question}<br/>{x.answer}</p>)}</details></article>}
 {(editor||answer)&&<div className="wd-actions">
 <textarea aria-label={editor?uiText('调整要求'):uiText('追问交付')} placeholder={editor?uiText('说明希望怎样调整补充意见…'):uiText('追问原要求或缺口…')} value={query} rows={2} onChange={e=>ask(e.target.value)}/>
 <button type="button" className="text-link" disabled={!usable||!query.trim()||loading||unknown} onClick={()=>run('question')}>{uiText("追问")}</button>
 {editor&&<button type="button" className="btn secondary small" disabled={!usable||loading||unknown} onClick={()=>run('draft')}>{editor.note?uiText('修改意见'):uiText('起草意见')}</button>}</div>}
 {editor&&<small>{uiText("仅补充原要求。新增要求请另办任务，或回到说明书保存新版后重新交接。")}</small>}
 {editor&&draft&&<article className="callout"><strong>{uiText("补充意见建议 · 尚未登记")}</strong><div className="wd-body">{draft.text}</div>
 <button type="button" className="text-link" disabled={!usable||loading||draft.text.length>20000} onClick={()=>void apply(draft.text)}>{uiText("采用修改")}</button>
 <button type="button" className="text-link" onClick={()=>dismiss(draft.id)}>{uiText("保留原稿")}</button></article>}
 {editor&&undo&&undo.to===editor.note&&undo.epoch===ai.policy?.epoch&&<button type="button" className="text-link" onClick={()=>void apply(undo.from,true)}>{uiText("撤销采用")}</button>}
 {ai.control}
 {unknown&&!ai.loading&&<button type="button" className="text-link" onClick={()=>void resolve()}>{view?.active?uiText('正在核对 · 停止'):uiText('核对原请求')}</button>}
 {turn?.error&&!ai.loading&&<p role="status">{uiLabel(assistantError(Error(turn.error)))}</p>}
 {notice&&<p role="status">{uiLabel(notice)}</p>}
 {!ready&&notice&&<button type="button" className="text-link" onClick={()=>{say('');refresh(n=>n+1);}}>{uiText("重读交付")}</button>}
 </section>;
 if(!compact)return check;
 return <><Spark name={uiText("对照交付与工作要求")} click={()=>open(true)}/>
 {answer&&<details><summary>{uiText("查看核对意见")}</summary><p className="td-text">{answer}</p></details>}
 {(opened||props.launch)&&<Sheet title={uiText("核对交付")} close={()=>{open(false);props.consume?.()}}>{check}</Sheet>}</>
}
