import {formatWorkspaceTime} from './workspace-time.ts';
import {useEffect,useRef,useState} from 'react';
import type {KnowledgeQuery} from '../shared/knowledge-contracts.ts';
import {semanticBases,type SemanticResult} from '../shared/semantic-contracts.ts';
import {knowledgeId,knowledgeObject} from '../shared/knowledge-input.ts';

const messages={
 forbidden:'无权读取此空间的语义结果。请核对当前空间和可读范围。',
 missing:'尚未建立本地语义索引。重建后可查概念、别名和所引知识。',
 stale:'知识版本、范围或状态有变化。请重建后重新查询。',
 busy:'另一个本地语义作业正在进行，请稍后重试。',
 failed:'暂时无法核实语义结果。可以重试或重建索引，已确认知识保持不变。',
 limit:'当前知识超过本地语义索引处理上限。可以改用关键词查找。',
 not_connected:'尚未连接本地语义引擎。仍可按关键词和正文查找。'
};
function valid(x:unknown,w:string):x is SemanticResult{
 if(!knowledgeObject(x)||x.contract!=='aurora.semantic/1'||x.workspaceId!==w||!Array.isArray(x.items))return false;
 if(x.state!=='ready')return typeof x.state==='string'&&Object.hasOwn(messages,x.state)&&x.total===null&&!x.items.length;
 const ref=(item:unknown)=>knowledgeObject(item)&&knowledgeId(item.id)&&Number.isSafeInteger(item.version)&&Number(item.version)>0&&
  typeof item.name==='string'&&typeof item.fingerprint==='string'&&/^[0-9a-f]{64}$/u.test(item.fingerprint);
 return x.version==='0.7.0'&&typeof x.watermark==='string'&&Number.isSafeInteger(x.total)&&Number(x.total)>=x.items.length&&
  (x.nextOffset===null||Number.isSafeInteger(x.nextOffset))&&x.items.every(item=>ref(item)&&typeof item.basis==='string'&&Object.hasOwn(semanticBases,item.basis)&&
   ['term','excerpt','source','scope','conditions','recordedAt'].every(k=>typeof item[k]==='string')&&
   ['validFrom','validUntil'].every(k=>item[k]===null||typeof item[k]==='string')&&(item.basis==='source'?ref(item.from):item.from===null));
}
export function SemanticSearch({workspaceId,query,history,open,fallback}:{workspaceId:string;query:KnowledgeQuery;history:boolean;open(id:string,n:number):void;fallback():void}){
 const panel=useRef<HTMLElement|null>(null);
 const [result,setResult]=useState<SemanticResult|null>(null);
 const [status,setStatus]=useState<'running'|'cancelled'|'failed'|'forbidden'|'done'>('running');
 const [offset,setOffset]=useState(0);
 const active=useRef<AbortController|null>(null);
 function cancel(){active.current?.abort();active.current=null;setStatus('cancelled');}
 async function request(action:'search'|'rebuild',start=0,watermark?:string){
  active.current?.abort();
  const ctrl=new AbortController();active.current=ctrl;
  const timer=setTimeout(()=>ctrl.abort(),55000);
  setResult(null);setStatus('running');setOffset(start);
  panel.current?.scrollIntoView({block:'nearest'});
  panel.current?.focus({preventScroll:true});
  try{
   const response=await fetch('/api/knowledge/semantic',{method:'POST',signal:ctrl.signal,headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},
    body:JSON.stringify({workspaceId,action,query:{...query,body:false,offset:start,limit:10},history,watermark})});
   if(response.status===403){if(active.current===ctrl)setStatus('forbidden');return;}
   const value:unknown=await response.json();
   if(!response.ok||!valid(value,workspaceId))throw Error('unverified');
   if(active.current===ctrl){setResult(value);setStatus('done');}
  }catch{if(active.current===ctrl)setStatus('failed');}
  finally{clearTimeout(timer);if(active.current===ctrl)active.current=null;}
 }
 useEffect(()=>{void request('search');return()=>{active.current?.abort();active.current=null;};},[]);
 const state=result?.state??status;
 return <section ref={panel} tabIndex={-1} className="knowledge-directory-shell card semantic-results" aria-label="本地语义查询">
  <header className="knowledge-list-heading"><div><h2>本地语义查询</h2><p>“{query.q}” · {history?'含准确历史版':'当前确认版'} · 不含停用知识</p></div>
   <button className="text-link" onClick={fallback}>改用关键词查找</button></header>
  <div className="semantic-state">
   <p role="status">{state==='running'?'正在核对可读版本和索引…':state==='cancelled'?'已取消本次查询。':state==='ready'?
    `命中 ${result?.total} 个版本 · 按术语和引用关系查找。请核对各版条件，口径可能不同。`:state==='done'?'':messages[state]}</p>
   {state==='running'?<button className="btn secondary small" onClick={cancel}>取消查询</button>:<>
    {['cancelled','failed','busy','ready','forbidden'].includes(state)&&<button className="text-link" onClick={()=>void request('search')}>重新查询</button>}
    {['missing','stale','failed','ready'].includes(state)&&<button className="btn secondary small" onClick={()=>void request('rebuild')}>重建语义索引</button>}
   </>}
  </div>
  {result?.state==='ready'&&<>
   {!result.total&&<p>没有匹配的可读版本。可以换个词或调整筛选。</p>}
   {result.items.map(item=><article key={item.fingerprint+item.id+item.version}>
    <h3>{item.name} · v{item.version}</h3>
    {item.from?<p>由 <button className="text-link" onClick={()=>open(item.from!.id,item.from!.version)}>{item.from.name} v{item.from.version}</button> 引用</p>:<p>{semanticBases[item.basis]}命中「{item.term}」</p>}
    <p>{item.excerpt}</p>
    <p className="muted">范围 {item.scope||'未注明'} · 条件 {item.conditions||'未注明'}</p>
    <p className="muted">来源 {item.source||'未注明'} · 确认于 {formatWorkspaceTime(item.recordedAt)}</p>
    <p className="muted">有效期 {item.validFrom||'未注明'} 至 {item.validUntil||'未注明'}</p>
    <button className="btn secondary small" onClick={()=>open(item.id,item.version)}>查看命中版</button>
   </article>)}
   {(offset>0||result.nextOffset!==null)&&<nav className="knowledge-pagination" aria-label="语义查询分页">
    <button className="btn secondary small" disabled={!offset} onClick={()=>void request('search',offset-10,result.watermark!)}>上一页</button>
    <span>第 {offset/10+1} 页</span>
    <button className="btn secondary small" disabled={result.nextOffset===null} onClick={()=>void request('search',result.nextOffset!,result.watermark!)}>下一页</button>
   </nav>}
  </>}
 </section>;
}

export function SemanticStatus({workspaceId}:{workspaceId:string}){
 const [info,setInfo]=useState('本地索引可重建，覆盖本空间可读且未停用的确认版本，含归档和历史。');
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
 async function check(){
  active.current?.abort();
  const ctrl=new AbortController();active.current=ctrl;
  setInfo('正在核对本地索引…');
  try{
   const r=await fetch('/api/knowledge/semantic',{method:'POST',signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(55000)]),
    headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({workspaceId,action:'status'})});
   if(r.status===403){if(!ctrl.signal.aborted)setInfo(messages.forbidden);return;}
   const x:SemanticResult=await r.json();
   if(!r.ok||x.contract!=='aurora.semantic/1'||x.workspaceId!==workspaceId)throw Error('unverified');
   if(ctrl.signal.aborted)return;
   if(x.state==='ready'&&x.version==='0.7.0'&&typeof x.builtAt==='string'&&typeof x.builtBy==='string')
    setInfo(`已核对本空间可读、未停用的确认版（含历史和归档）。重建于 ${formatWorkspaceTime(x.builtAt)} · ${x.builtBy} · Semantica ${x.version}`);
   else setInfo(x.state!=='ready'&&Object.hasOwn(messages,x.state)?messages[x.state]:messages.failed);
  }catch{if(!ctrl.signal.aborted)setInfo(messages.failed);}
 }
 return <div className="knowledge-local-note"><p role="status">{info}</p><button className="text-link" onClick={()=>void check()}>核对本地索引状态</button></div>;
}
