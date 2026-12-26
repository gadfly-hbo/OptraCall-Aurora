import {uiText} from './language.ts';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {compositionBoundary} from '../shared/assistant.ts';
import {usePreparation} from './preparation.tsx';
import {Sheet,Spark} from './six-layer.tsx';

export const WritingContext=createContext<{w:string;a:string}|null>(null);
type Field=[string,string,(text:string)=>void];
type Props={fields:Field[];disabled:boolean};
export function Writing(props:Props){
 const [undo,keep]=useState<{label:string;before:string;after:string}>();
 const field=undo&&props.fields.find(([name,current])=>undo.label===name&&undo.after===current);
 const auth=useContext(WritingContext),[visible,show]=useState(false);
 if(!auth||props.disabled)return null;
 return <><Spark name={uiText('推敲')+props.fields.map(x=>uiText(x[0])).join(uiText('与'))} click={()=>show(true)}/>
 {field&&undo&&<button type="button" className="text-link" onClick={()=>{field[2](undo.before);keep(undefined)}}>{uiText("撤销采用")}</button>}
 {visible&&<Composer {...props} fields={props.fields.map(([label,before,apply])=>[label,before,after=>{keep({label,before,after});apply(after)}])} {...auth} close={()=>show(false)}/>}</>
}
function Composer({fields,w,a,close}:Props&{w:string;a:string;close():void}){
 const ai=usePreparation(w,a),[index,pick]=useState(0),[question,ask]=useState('');
 const [label,value,apply]=fields[index]!;
 const draft=useRef<HTMLTextAreaElement>(null);
 const [selection,select]=useState<[number,number]>();
 const [text,edit]=useState(value),[answer,set]=useState<{epoch:number;answer:string}>();
 const stamp=JSON.stringify([label,value,text,question]),current=useRef(stamp);current.current=stamp;
 const [basis]=useState(()=>fields.map(f=>f[1]));
 useEffect(()=>{
  const node=draft.current!;
  function remember(){
   const {selectionStart:a,selectionEnd:b}=node;
   if(a!==b){select([a,b]);set(undefined)}
  }
  node.addEventListener('select',remember);
  node.addEventListener('selectionchange',remember);
  return ()=>{node.removeEventListener('select',remember);node.removeEventListener('selectionchange',remember)};
 },[index]);
 function range():[number,number]|undefined{
  const node=draft.current;
  // React can coalesce consecutive select events. Never widen a remembered selection on blur.
  return node&&node.selectionStart!==node.selectionEnd?[node.selectionStart,node.selectionEnd]:selection;
 }
 const latest=useRef(range);latest.current=range;
 function run(){
  const chosen=range();
  select(chosen);set(undefined);
  void ai.start({textOnly:true,topic:{kind:'workspace',object:w,version:1,part:'compose',record:crypto.randomUUID()},
   question:'推敲'+label+'的表述，不代作判断或变更数值。'+question+compositionBoundary+(chosen?text.slice(...chosen):text),
   current:()=>current.current===stamp&&JSON.stringify(latest.current())===JSON.stringify(chosen),complete:r=>set({epoch:r.epoch,answer:r.answer})});
 }
 const valid=answer&&ai.policy?.valid&&answer.epoch===ai.policy.epoch;
 return <Sheet title={uiText('推敲')+uiText(label)} style="panel" close={close}>
 {fields.length>1&&<div className="sc-chips">{fields.map(([name,body],i)=><button type="button" key={name} disabled={ai.loading} aria-pressed={index===i}
 onClick={()=>{pick(i);select(undefined);edit(body);set(undefined);ask('')}}>{uiText(name)}</button>)}</div>}
 <div className="sx-form"><label>{uiText("本人稿")}<textarea key={index} ref={draft} rows={5} value={text} onChange={e=>{select(undefined);edit(e.target.value);set(undefined)}}/></label>
 <label>{uiText("想一起想什么？")}<input value={question} onChange={e=>{ask(e.target.value);set(undefined)}}/></label>
 <button type="button" className="btn secondary" disabled={ai.loading||!(question.trim()||text.trim())} onClick={run}>{uiText("讨论")}</button>
 {selection&&<button type="button" className="text-link" onClick={()=>{draft.current?.setSelectionRange(0,0);select(undefined);set(undefined)}}>{uiText("仅讨论选段 · 改用全文")}</button>}
 {ai.control}
 {valid&&<><textarea aria-label={uiText("建议稿")} rows={6} value={answer.answer} onChange={e=>set({...answer,answer:e.target.value})}/>
 <button type="button" className="btn primary" disabled={basis[index]!==value||!answer.answer.trim()||answer.answer.length>20000}
 onClick={()=>{apply(selection?text.slice(0,selection[0])+answer.answer+text.slice(selection[1]):answer.answer);close()}}>{uiText("填回")}{uiText(label)}</button></>}</div></Sheet>
}
