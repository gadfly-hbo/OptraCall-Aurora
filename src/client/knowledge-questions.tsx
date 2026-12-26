import {uiText,locale} from './language.ts';
import {useContext} from 'react';
import {CaseTools} from './six-cases.tsx';
import {Sheet,Spark} from './six-layer.tsx';
import {useEffect,useRef,useState} from 'react';
import {KnowledgeComparisonReader} from './knowledge-tools.tsx';
import {useHub} from './workspace-hub-state.ts';
import {usePreparation} from './preparation.tsx';
import {assistantClient} from './assistant-api.ts';
import {createKnowledgeClient} from './knowledge-api.ts';
import type {KnowledgeImpact} from '../shared/knowledge-impact.ts';
import type {KnowledgeDetail,KnowledgeQuery,KnowledgeDirectory} from '../shared/knowledge-contracts.ts';
import type {Source} from '../shared/assistant.ts';

type Hit={id:string;version:number};
const key=(x:Hit)=>'knowledge:'+x.id+':'+x.version;
const recentKey=(w:string,a:string)=>'aurora.recent.knowledge.'+w+'.'+a;
function recent(w:string,a:string):Hit[]{
 const value=JSON.parse(localStorage.getItem(recentKey(w,a))??'[]');
 return value.filter((r:Hit)=>/^[a-f0-9-]{36}$/u.test(r.id)&&Number.isSafeInteger(r.version)).slice(0,12);
}
export function RecentKnowledge({w,open}:{w:string;open(id:string,v:number):void}){
 const actor=useHub()?.data?.actor.id,tools=useContext(CaseTools);
 const [items,set]=useState<KnowledgeDetail[]>(),[error,fail]=useState(false);
 useEffect(()=>{
  if(!actor)return;
  const c=new AbortController();
  async function read(){
   const api=createKnowledgeClient();
   const values=await Promise.all(recent(w,actor!).map(x=>api.version(w,x.id,x.version,c.signal).catch(()=>null)));
   if(!c.signal.aborted){set(values.filter(x=>x!==null));fail(values.includes(null));}
  }
  void read().catch(()=>fail(true));return()=>c.abort();
 },[actor,w]);
 if(tools&&items?.length)return <div>{items.filter((d,i)=>items.findIndex(v=>v.item.id===d.item.id)===i).map(({version:v})=>
 <button className="sk-row" key={v.id} onClick={()=>open(v.id,v.version)}><strong>{v.snapshot.name}</strong>
 <time>{new Date(v.recordedAt).toLocaleDateString(locale(),{month:'short',day:'numeric'})}</time><span>v{v.version} · {v.snapshot.summary||v.snapshot.body.slice(0,120)}</span></button>)}
 {error&&<p>{uiText("部分记录暂不可读。")}</p>}</div>;
 return <div className="kw-work">{items?.map(({version:v})=><button className="text-link" key={v.fingerprint} onClick={()=>open(v.id,v.version)}>{v.snapshot.name} · v{v.version}</button>)}
 {error?uiText('部分记录暂不可读。'):!items?uiText('正在核对最近使用…'):!items.length?uiText('还没有打开过确认版。'):''}</div>;
}
export function useImpact(w:string,ids:string[],refresh=0){
 const actor=useHub()?.data?.actor.id,group=ids.join(',');
 const [result,set]=useState<KnowledgeImpact[]>(),[error,fail]=useState(false);
 useEffect(()=>{
  if(!actor||!group)return;
  let live=true;
  function read(){
   set(undefined);fail(false);
   void assistantClient(w,actor!).impact(group.split(',')).then(r=>{if(live)set(r);}).catch(()=>{if(live)fail(true);});
  }
  read();window.addEventListener('aurora-policy',read);
  return ()=>{live=false;window.removeEventListener('aurora-policy',read);};
 },[w,actor,group,refresh]);
 return {result,error};
}
export function summary(row?:KnowledgeImpact){
 if(!row)return '';
 return [row.scope,'当前引用 '+new Set(row.references.filter(r=>r.current).map(r=>r.task)).size+' 项任务',
  row.restricted?'受来源限制':''].filter(Boolean).join(' · ');
}
type Response={text:string;resume:string;epoch:number;sources:Source[];keys:string[]};
function Answer({result}:{result:Response}){
 const tools=useContext(CaseTools);
 return <div className="kw-work"><div className="body-copy">{result.text}</div><div className="kw-line">{uiText("实际读取")}{result.sources.map(x=><a className="text-link" href={x.link} key={x.key} onClick={event=>{
   if(tools&&x.link.startsWith('/knowledge?')&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey){event.preventDefault();tools.go(x.link)}
  }}>{x.title}{x.level==='excerpt'?uiText(' · 节选'):''}</a>)}</div>
  {result.keys.length>result.sources.length&&<small>{uiText("其余命中未读取，不作为回答依据。")}</small>}</div>;
}
export function useLibrary(w:string,text:string,query:KnowledgeQuery|undefined,hits:Hit[]|null,data:KnowledgeDirectory|null){
 const actor=useHub()?.data?.actor.id??'',ai=usePreparation(w,actor);
 const [result,set]=useState<Response>(),[note,say]=useState('');
 const [choices,pick]=useState<string[]>([]);
 const list=(data?.items??[]).filter(i=>!i.management.retired&&!i.management.outboundBlocked)
  .map(i=>({title:i.name,version:i.currentVersion,k:key({id:i.id,version:i.currentVersion})}));
 const scope=JSON.stringify([query,hits,choices]),current=useRef('');current.current=scope+text;
 const last=useRef(scope),requested=useRef('');
 useEffect(()=>{
  if(!actor||!requested.current||query?.q!==requested.current)return;
  const page=hits??(data?.query.q===requested.current?data.items.map(i=>({id:i.id,version:i.currentVersion})):[]);
  if(!page.length)return;
  requested.current='';void ai.api.hits(page.map(key)).catch(()=>say('本次命中未能记入统计。'));
 },[hits,actor,query,ai.api,data]);
 useEffect(()=>{if(last.current!==scope){last.current=scope;set(undefined);say('');}},[scope]);
 const active=result&&result.epoch===ai.policy?.epoch?result:undefined;
 async function ask(){
  if(!actor||!text.trim()||!query)return;
  say('');
  const before=current.current;
  let keys=active?.keys??(choices.length?choices:hits?.map(key));
  if(choices.length&&choices.some(k=>!list.some(x=>x.k===k))){say('选定依据已变化，请重新选择。');return}
  try{
   if(!keys){
    const api=createKnowledgeClient();
    const terms=Array.from(new Intl.Segmenter('zh',{granularity:'word'}).segment(text),x=>x.segment).filter(t=>t.length>=2);
    const candidates=new Set<string>();
    for(const q of [...new Set([text,...terms])].slice(0,7)){
     const page=await api.directory(w,{...query,q,offset:0,body:true});
     if(before!==current.current)return;
     for(const i of page.items)if(!i.management.retired&&!i.management.outboundBlocked)candidates.add(key({id:i.id,version:i.currentVersion}));
     if(candidates.size)break;
    }
    keys=[...candidates].slice(0,12);
   }
   if(!keys.length){say('没有匹配的可读版本，请先调整搜索词或筛选范围。');return;}
   const selected=keys;
   await ai.start({topic:{kind:'workspace',part:'library',object:w,version:1},include:selected,resume:active?.resume,
    question:text,current:()=>current.current===before,complete:({turn,answer,view,epoch})=>set({text:answer,epoch,
     sources:turn.sources.filter(x=>selected.includes(x.key)&&['full','excerpt'].includes(x.level)),keys:selected,resume:view.thread.conversation})});
  }catch{say('本地查找暂不可用，请重试。');}
 }
 const selection=!hits&&list.length>0?<details><summary>{uiText("限定回答依据")}{choices.length?' · '+choices.length:''}</summary>
 {list.map(({title,k,version})=><label key={k}><input type="checkbox" disabled={ai.loading||choices.length>=12&&!choices.includes(k)}
 checked={choices.includes(k)} onChange={()=>pick(old=>old.includes(k)?old.filter(x=>x!==k):[...old,k])}/>{title} · v{version}</label>)}
 {!!choices.length&&<button type="button" className="text-link" onClick={()=>pick([])}>{uiText("取消限定")}</button>}</details>:null;
 return {actor,ask,selection,count:choices.length,reset:(term:string)=>{pick([]);requested.current=term;set(undefined);say('');},loading:ai.loading,view:<>{ai.control}{note&&<p role="status">{note}</p>}
  {active&&<><Answer result={active}/><button className="text-link" onClick={()=>set(undefined)}>{uiText("结束追问，重新查找")}</button></>}</>};
}
export function MethodUpdates({w,items,closed}:{w:string;items:{id:string;version:number}[];closed:boolean}){
 const {result}=useImpact(w,[...new Set(items.map(i=>i.id))]);
 const [pair,compare]=useState<{id:string;left:number;right:number}>();
 const changes=result?.filter(x=>items.some(i=>i.id===x.id&&(!closed&&x.current>i.version||x.alerts.some(a=>a.kind!=='重大纠错'||a.version>i.version))));
 if(!changes?.length)return null;
 return <details className="kw-work"><summary>{uiText("知识依据有变化 · ")}{changes.length}{uiText(" 项，原约定保持")}</summary>
 {changes.map(x=><div key={x.id} className="kw-line">
 {x.alerts.filter(a=>a.kind!=='重大纠错'||items.some(i=>i.id===x.id&&a.version>i.version)).map(a=><strong key={a.kind+a.version}>{uiText(a.kind)} · v{a.version}{uiText("，请复核")}</strong>)}
 {[...new Set(items.filter(i=>i.id===x.id).map(i=>i.version))].map(v=><span key={v}>
 <a className="text-link" href={'/knowledge?asset='+x.id+'&version='+v}>{uiText("原依据 v")}{v}</a>
 {x.current>v&&<button type="button" className="text-link" onClick={()=>compare({id:x.id,left:v,right:x.current})}>{uiText("对照新版 v")}{x.current}</button>}
 </span>)}</div>)}
 {pair&&<KnowledgeComparisonReader workspaceId={w} {...pair} onClose={()=>compare(undefined)}
  onHistory={()=>location.assign('/knowledge?asset='+pair.id+'&version='+pair.right+'&history=1')}
  onVersion={v=>location.assign('/knowledge?asset='+pair.id+'&version='+v)}/>}
 </details>;
}
export function Reading({detail,canAnalyze=false,mode,close}:{canAnalyze?:boolean;detail:KnowledgeDetail;mode?:string;close?:()=>void}){
 const actor=useHub()?.data?.actor.id;
 return actor?<Version canAnalyze={canAnalyze} detail={detail} actor={actor} mode={mode} close={close}/>:null;
}
function Version({detail,canAnalyze,actor,mode,close}:{canAnalyze:boolean;detail:KnowledgeDetail;actor:string;mode:string|undefined;close:(()=>void)|undefined}){
 const {id,version,workspaceId:w,snapshot}=detail.version,tools=useContext(CaseTools);
 const ai=usePreparation(w,actor),[result,set]=useState<Response>(),[question,ask]=useState('');
 const {result:rows,error}=useImpact(w,[id],result?.sources.length),row=rows?.[0];
 useEffect(()=>{
  try{localStorage.setItem(recentKey(w,actor),JSON.stringify([{id,version},...recent(w,actor).filter(x=>x.id!==id||x.version!==version)].slice(0,12)));}catch{/* Reading remains available without preferences. */}
 },[w,id,version,actor]);
 const active=result&&result.epoch===ai.policy?.epoch?result:undefined;
 function interpret(){
  void ai.start({topic:{kind:'knowledge',object:id,version,part:'interpret'},resume:active?.resume,
   question:question||'解读此版本的要点、适用条件、例外与不确定处。',current:()=>true,
   complete:({answer,turn,view,epoch})=>{set({text:answer,epoch,resume:view.thread.conversation,keys:[key({id,version})],sources:turn.sources.filter(x=>x.key===key({id,version}))});ask('');}});
 }
 const qa=<>
  <section className="kw-work">
   <div className="kw-line"><input aria-label={uiText("就此版本提问")} placeholder={uiText("只依据本版确认正文提问")} value={question} onChange={e=>ask(e.target.value)}/>
   <button className="btn secondary small" disabled={ai.loading} onClick={interpret}>{active?uiText('继续追问'):uiText('解读此版本')}</button></div>
   {ai.control}{active&&<Answer result={active}/>}
   {snapshot.outcomes?.map(o=><a className="text-link" key={o.record} href={'/tasks/'+o.taskId+(o.kind==='delivery'?'?tab=delivery&delivery='+o.record+'&version='+o.version:'?completion='+o.record)}>{o.kind==='self'?uiText('自办完成'):uiText('验收交付')} · v{o.version}</a>)}
  </section>
</>;
 const impact=<>  {row&&<>
   <p>{uiText("当前确认 v")}{row.current}{uiText("。新版本不替换原任务依据或既有交接。")}</p>
   {row.alerts.map(a=><p key={a.kind+a.version}>{uiText(a.kind)} · v{a.version}{uiText(" · 关联 ")}{new Set(row.references.filter(x=>a.kind!=='重大纠错'||x.version<a.version).map(x=>x.task)).size}{uiText(" 项任务")}</p>)}
   {[true,false].map(now=><div key={String(now)}><strong>{now?uiText('当前引用'):uiText('历史快照')}</strong>
    {row.references.filter(x=>x.current===now&&(!close||x.version===version)).map(x=><p key={x.task+':'+x.version}>
     <a className="text-link" href={'/tasks/'+x.task} onClick={e=>{
      if(tools&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();tools.go('/tasks/'+x.task)}
     }}>{x.name}</a>{uiText(" · 说明书 v")}{x.brief}{uiText(" · 知识 v")}{x.version} · {x.range==='full'?uiText('全文'):uiText('节选')}{now&&x.version!==row.current?uiText(' · 可对照新版'):''}</p>)}</div>)}
   {close&&<div><strong>{uiText("本人稿")}</strong>{row.drafts?.filter(x=>x.version===version).map(x=><p key={x.task}>
    <button className="text-link" onClick={()=>tools?.go('/tasks/'+x.task)}>{x.name}</button>{uiText(" · 未保存为新版 · ")}{x.range==='full'?uiText('全文'):uiText('节选')}</p>)}</div>}
   {row.handoffs.filter(x=>!close||x.version===version).map(x=><p key={x.task+':'+x.sequence+':'+x.version}>{x.name}{uiText(" · 第 ")}{x.sequence}{uiText(" 轮 · v")}{x.version} · {x.sent?x.provided?uiText('已登记提供'):uiText('已传达，未附此版'):uiText('交接快照，未核实发送')}</p>)}
   {(['本机检索','辅助使用'] as const).map(kind=><p key={kind}>{uiText(kind)} · v{version}{uiText(" 共 ")}{row.usage.filter(x=>x.version===version&&x.kind===kind).length}{uiText(" 次")}</p>)}
   {close&&<p>{uiText("外部实际访问 · 尚无读取凭证，无法核实")}</p>}
   {!!row.usage.length&&<details><summary>{uiText("各工作使用记录")}</summary>{row.usage.filter(x=>!close||x.version===version).map((u,i)=><p key={i}>{u.work} · v{u.version} · {uiText(u.kind)} · {u.purpose} · {new Date(u.at).toLocaleString()}</p>)}</details>}
  </>}</>;
 if(close)return mode==='解读本版'||mode==='引用与影响'?<Sheet title={uiText(mode)} style="panel" close={close}>
 {mode==='引用与影响'&&canAnalyze&&row&&<Analysis w={w} ids={[{id,version}]} prompt={'从本版说明使用风险和应核对的变更，不替换引用。当前版被引用的任务数为'+new Set(row.references.filter(x=>x.current&&x.version===version).map(x=>x.task)).size}/>}
 {mode==='解读本版'?qa:error?<p>{uiText("暂时无法核对影响。")}</p>:row?impact:<p>{uiText("正在核对…")}</p>}</Sheet>:null;
 return <>{qa}
  <details className="knowledge-detail-section"><summary>{uiText("查看影响 · ")}{error?uiText('暂不可核对'):summary(row)}</summary>
{impact}</details>
 </>;
}

export function Analysis({w,ids,prompt}:{w:string;ids:Hit[];prompt:string}){
 const actor=useHub()?.data?.actor.id??'',ai=usePreparation(w,actor);
 const [answer,set]=useState<Response>();
 function ask(){
  const keys=ids.map(key);
  void ai.start({topic:{kind:'workspace',part:'library',object:w,version:1},include:keys,question:prompt,
   current:()=>true,complete:({turn,answer,view,epoch})=>set({text:answer,epoch,keys,resume:view.thread.conversation,sources:turn.sources.filter(x=>keys.includes(x.key))})})
 }
 return <><Spark name={uiText("解读所看版本")} click={ask} disabled={!actor||ai.loading}/>{ai.control}
 {answer&&answer.epoch===ai.policy?.epoch&&<Answer result={answer}/>}</>
}
