import {uiText,uiLabel,inEnglish} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {drafts,newDraft,useGraph,type FocusGoal} from './five-goals.tsx';
import {recent,discussionPath,type DiscussionRef} from './gsa-api.ts';
import {Icon} from './ui.tsx';

export type HomeActions={task():void;discuss(text:string):Promise<void>;menu():void;refresh:number;goal(value:FocusGoal):void};
type Props=HomeActions&{directory:ManagementDirectory;pending:boolean;busy:boolean;message:string;submit():void;navigate(path:string):void};
type Result={key:string;title:string;label:string;icon:'task'|'folder'|'target'|'edit'|'plus';open():void};
export function Landing({task,discuss,directory:d,menu,goal,refresh,pending,busy,message,submit,navigate,initial,edit}:Props&{initial:string;edit(text:string):void}){
 const [text,set]=useState(initial),[expanded,toggle]=useState(true),[selection,point]=useState(''),input=useRef<HTMLTextAreaElement>(null);
 const [history,record]=useState<DiscussionRef[]>([]),[failed,fail]=useState(false),[opening,lock]=useState(false);
 const [warning,warn]=useState(''),sending=useRef(false);
 useEffect(()=>{let live=true;void recent().then(x=>{if(live)record(x.reverse())},()=>{if(live)fail(true)});return ()=>{live=false}},[d.workspace.id,d.actor.id,refresh]);
 const long=text.length>200||/[\r\n]/u.test(text);
 async function start(){
  if(!text.trim()||sending.current||pending||busy)return;
  sending.current=true;lock(true);warn('');
  try{await discuss(text)}catch{warn('讨论保存待核对，请先查看最近讨论。')}
  finally{sending.current=false;lock(false)}
 }
 const q=text.trim(),term=q.toLocaleLowerCase(),visible=!!q&&expanded&&!pending;
 const {nodes,error,loading}=useGraph(d.workspace.id,refresh,visible?'search:'+d.actor.id+':'+term:'idle');
 const results:Result[]=[],saved=visible&&!error&&!loading?drafts(d):{list:[],failed:false};
 function change(value:string){queue('');warn('');set(value);point('');toggle(true)}
 const cases=new Map(nodes.filter(n=>n.kind==='case').map(n=>[n.objectId,n.title]));
 for(const n of nodes){
  if(!n.title.toLocaleLowerCase().includes(term))continue;
  if(n.kind==='goal'&&n.currentDefinition)results.push({key:n.key,title:n.title,label:uiText('目标 · V')+n.version,icon:'target',open:()=>goal({id:n.objectId,version:n.version!})});
  if(n.kind==='case')results.push({key:n.key,title:n.title,label:'Case'+(n.status==='closed'?uiText(' · 已结束'):''),icon:'folder',open:()=>navigate('/cases/'+n.objectId)});
  if(n.kind==='task')results.push({key:n.key,title:n.title,label:uiText('任务')+(n.caseId&&cases.has(n.caseId)?' · '+cases.get(n.caseId):''),icon:'task',open:()=>navigate('/tasks/'+n.objectId)})
 }
 for(const g of saved.list)if(g.name.toLocaleLowerCase().includes(term))results.push({key:g.key,title:g.name,label:uiText('目标草稿'),icon:'edit',open:()=>goal(g)});
 for(const h of history)if(h.intent.toLocaleLowerCase().includes(term))results.push({key:h.draftId,title:h.intent,label:uiText('本人讨论'),icon:'edit',open:()=>navigate(discussionPath(h.draftId))});
 const rank=(r:Result)=>(r.title.toLocaleLowerCase()===term?0:10)+['task','folder','target','edit'].indexOf(r.icon);
 results.sort((a,b)=>rank(a)-rank(b));
 const actions:Result[]=long?[]:[{key:'task',title:uiText('新建任务「')+q+(inEnglish()?'”':'」'),label:'',icon:'plus',open:submit},{key:'goal',title:uiText('新建目标「')+q+(inEnglish()?'”':'」'),label:'',icon:'target',open:()=>goal(newDraft(d,q))}];
 const all=[...results,...actions];
 // Explicit creation is anchored to the action, never to a shifting search result index.
 const pendingHit=loading&&selection==='first';
 const cursor=selection==='first'?(results.length?0:-1):all.findIndex(r=>r.key===selection);
 const [waiting,queue]=useState('');
 useEffect(()=>{
  if(loading||selection!=='first')return;
  const hit=results[0];
  point(hit?.key??'');
  if(waiting&&waiting===text&&visible&&!error&&!saved.failed)hit?.open();
  queue('');
 },[waiting,loading,error,text,visible,selection]);
 useEffect(()=>{if(!pendingHit&&cursor>=0)document.getElementById('hit-'+cursor)?.scrollIntoView({block:'nearest'})},[cursor,pendingHit]);
 useEffect(()=>{if(innerWidth>960)input.current?.focus()},[]);
 function option(r:Result,i:number){
  return <button key={r.key} disabled={opening||busy} role="option" id={'hit-'+i} aria-selected={!pendingHit&&cursor===i} className={i===results.length?'vdivider':''} onClick={r.open}>
   <Icon name={r.icon} size={17}/><span>{r.title}</span><small>{r.label}</small></button>
 }
 return <div id="vx"><div className="vhome" onPointerDown={e=>{if(!(e.target as Element).closest('.vbox'))toggle(false)}}>
 <button className="sx-icon sx-mobile" aria-label={uiText("打开导航")} onClick={menu}><Icon name="menu"/></button>
 <div className="vbox"><h1>{uiText("想做什么？")}</h1><div className="vfield">
 <textarea id="vh" ref={input} placeholder={uiText("想做什么？")} aria-label={uiText("查找或新建任务、目标")} role="combobox" aria-controls="vHits" aria-expanded={visible} aria-autocomplete="list" aria-activedescendant={visible&&!pendingHit&&cursor>=0?'hit-'+cursor:undefined}
 autoComplete="off" value={text} readOnly={busy||pending||opening} onFocus={()=>toggle(true)} onClick={()=>toggle(true)}
 onChange={e=>{change(e.target.value);edit(e.target.value)}} onKeyDown={e=>{
 if(e.nativeEvent.isComposing||e.keyCode===229||pending||busy||opening)return;
 if(e.key==='Enter'&&e.repeat){e.preventDefault();return}
 if(e.key==='Escape'){queue('');toggle(false);point('');return}
 if(!q)return;
 if(e.key==='Enter'){
  if(e.shiftKey)return;
  e.preventDefault();
  if(visible&&pendingHit){queue(text);return}
  if(visible&&selection){all[cursor]?.open();return}
  void start();return
 }
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){
  if(text.includes('\n')&&!selection)return;
  e.preventDefault();queue('');toggle(true);
  const down=e.key==='ArrowDown',i=down?(cursor+1)%all.length:cursor<=0?all.length-1:cursor-1;
  point(down&&loading&&i===0?'first':all[i]?.key??'')
 }
 }}/>
 <div className="gs-tools"><small>{uiText('回车讨论 · Shift+Enter 换行')}</small>
 {!!text&&!pending&&!opening&&<button className="sx-icon" aria-label={uiText("清空")} onClick={()=>{change('');edit('');input.current?.focus()}}><Icon name="close" size={17}/></button>}
 <button className="gs-send" disabled={!q||pending||busy||opening} onClick={()=>void start()} aria-label={uiText('开始讨论')}><Icon name="arrow" size={18}/></button></div></div>
 {long&&<p role="status">{uiText('快捷创建请缩短为单行 200 字以内，讨论保留全文。')}</p>}
 {warning&&<p role="alert">{uiText(warning)}</p>}
 {pending&&!busy&&<button className="text-link" onClick={submit}>{uiText("核对原操作")}</button>}
 {message&&<p role="alert">{uiLabel(message)}</p>}
 {visible&&<div role="listbox" id="vHits">
 {(error||saved.failed)&&<small role="status">{uiText("部分结果未核全")}</small>}
 {results.length>0&&<div className="vfound">{results.map(option)}</div>}
 {actions.map((r,i)=>option(r,i+results.length))}</div>}
 {!visible&&!pending&&<>
 <div className="gs-short"><button disabled={long||busy||opening} onClick={q?submit:task}>{uiText('新建独立任务')}</button>
 <button disabled={long||busy||opening} onClick={()=>goal(newDraft(d,q))}>{uiText('新建目标')}</button></div>
 <div className="gs-recent"><h2>{uiText('最近的 Case 和讨论')}</h2>
 {failed&&<p role="alert">{uiText('本人讨论暂不可读')}</p>}
 {!failed&&!history.length&&!d.cases.length&&<p>{uiText('暂无最近记录')}</p>}
 {history.slice(0,5).map(h=><button key={h.draftId} onClick={()=>navigate(discussionPath(h.draftId))}><span>{h.intent}</span><small>{uiText('本人讨论')} · V{h.revision}</small></button>)}
 {d.cases.slice(0,3).map(c=><button key={c.id} onClick={()=>navigate('/cases/'+c.id)}><span>{c.name}</span><small>Case</small></button>)}</div></>}
 </div></div></div>
}
