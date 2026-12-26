import {uiText,uiLabel,inEnglish} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {drafts,newDraft,useGraph,type FocusGoal} from './five-goals.tsx';
import {Icon} from './ui.tsx';

export type HomeActions={menu():void;refresh:number;goal(value:FocusGoal):void};
type Props=HomeActions&{directory:ManagementDirectory;pending:boolean;busy:boolean;message:string;submit():void;navigate(path:string):void};
type Result={title:string;label:string;icon:'task'|'folder'|'target'|'edit'|'plus';open():void};
export function Landing({directory:d,menu,goal,refresh,pending,busy,message,submit,navigate,initial,edit}:Props&{initial:string;edit(text:string):void}){
 const [text,set]=useState(initial),[expanded,toggle]=useState(true),[selection,point]=useState<number|'task'|'goal'>(-1),input=useRef<HTMLInputElement>(null);
 const q=text.trim(),term=q.toLocaleLowerCase(),visible=!!q&&expanded&&!pending;
 const {nodes,error,loading}=useGraph(d.workspace.id,refresh,visible?'search:'+d.actor.id+':'+term:'idle');
 const results:Result[]=[],saved=visible&&!error&&!loading?drafts(d):{list:[],failed:false};
 function change(value:string){queue('');set(value);point(-1);toggle(true)}
 const cases=new Map(nodes.filter(n=>n.kind==='case').map(n=>[n.objectId,n.title]));
 for(const n of nodes){
  if(!n.title.toLocaleLowerCase().includes(term))continue;
  if(n.kind==='goal'&&n.currentDefinition)results.push({title:n.title,label:uiText('目标 · V')+n.version,icon:'target',open:()=>goal({id:n.objectId,version:n.version!})});
  if(n.kind==='case')results.push({title:n.title,label:'Case'+(n.status==='closed'?uiText(' · 已结束'):''),icon:'folder',open:()=>navigate('/cases/'+n.objectId)});
  if(n.kind==='task')results.push({title:n.title,label:uiText('任务')+(n.caseId&&cases.has(n.caseId)?' · '+cases.get(n.caseId):''),icon:'task',open:()=>navigate('/tasks/'+n.objectId)})
 }
 for(const g of saved.list)if(g.name.toLocaleLowerCase().includes(term))results.push({title:g.name,label:uiText('目标草稿'),icon:'edit',open:()=>goal(g)});
 const rank=(r:Result)=>(r.title.toLocaleLowerCase()===term?0:10)+['task','folder','target','edit'].indexOf(r.icon);
 results.sort((a,b)=>rank(a)-rank(b));
 const actions:Result[]=[{title:uiText('新建任务「')+q+(inEnglish()?'”':'」'),label:uiText('回车 ↵'),icon:'plus',open:submit},{title:uiText('新建目标「')+q+(inEnglish()?'”':'」'),label:'',icon:'target',open:()=>goal(newDraft(d,q))}];
 const all=[...results,...actions];
 // Explicit creation is anchored to the action, never to a shifting search result index.
 const cursor=selection==='goal'?results.length+1:selection==='task'?results.length:selection;
 const pendingHit=loading&&typeof selection==='number'&&selection>=0;
 const [waiting,queue]=useState('');
 useEffect(()=>{
  if(waiting&&waiting===text&&!loading){
   queue('');if(!error&&!saved.failed&&visible&&cursor>=0)all[cursor]?.open();point(-1)
  }
 },[waiting,loading,error,text,visible,cursor]);
 useEffect(()=>{if(!pendingHit&&cursor>=0)document.getElementById('hit-'+cursor)?.scrollIntoView({block:'nearest'})},[cursor,pendingHit]);
 useEffect(()=>{if(innerWidth>960)input.current?.focus()},[]);
 function option(r:Result,i:number){
  return <button key={i} role="option" id={'hit-'+i} aria-selected={!pendingHit&&cursor===i} className={i===results.length?'vdivider':''} onClick={r.open}>
   <Icon name={r.icon} size={17}/><span>{r.title}</span><small>{r.label}</small></button>
 }
 return <div id="vx"><div className="vhome" onPointerDown={e=>{if(!(e.target as Element).closest('.vbox'))toggle(false)}}>
 <button className="sx-icon sx-mobile" aria-label={uiText("打开导航")} onClick={menu}><Icon name="menu"/></button>
 <div className="vbox"><div className="vfield"><Icon name="search" size={22}/>
 <input id="vh" ref={input} placeholder={uiText("想做什么？")} aria-label={uiText("查找或新建任务、目标")} maxLength={200} role="combobox" aria-controls="vHits" aria-expanded={visible} aria-autocomplete="list" aria-activedescendant={visible&&!pendingHit&&cursor>=0?'hit-'+cursor:undefined}
 autoComplete="off" value={text} readOnly={busy||pending} onFocus={()=>toggle(true)} onClick={()=>toggle(true)}
 onChange={e=>{change(e.target.value);edit(e.target.value)}} onKeyDown={e=>{
 if(e.nativeEvent.isComposing||e.keyCode===229||pending||busy)return;
 if(e.key==='Escape'){queue('');toggle(false);point(-1);return}
 if(!q)return;
 if(e.key==='Enter'){e.preventDefault();if(e.repeat)return;if(visible&&pendingHit){queue(text);return}(visible&&cursor>=0?all[cursor]:actions[0])?.open()}
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){
  e.preventDefault();queue('');toggle(true);
  const down=e.key==='ArrowDown',i=down?(cursor+1)%all.length:cursor<=0?all.length-1:cursor-1;
  if(down&&i===0&&loading)point(0);
  else point(i===results.length?'task':i===results.length+1?'goal':i)
 }
 }}/>
 {!!text&&!pending&&<button className="sx-icon" aria-label={uiText("清空")} onClick={()=>{change('');edit('');input.current?.focus()}}><Icon name="close" size={17}/></button>}</div>
 {pending&&!busy&&<button className="text-link" onClick={submit}>{uiText("核对原操作")}</button>}
 {message&&<p role="alert">{uiLabel(message)}</p>}
 {visible&&<div role="listbox" id="vHits">
 {(error||saved.failed)&&<small role="status">{uiText("部分结果未核全")}</small>}
 {results.length>0&&<div className="vfound">{results.map(option)}</div>}
 {actions.map((r,i)=>option(r,i+results.length))}</div>}
 </div></div></div>
}
