import {uiText,uiLabel} from './language.ts';
import {formatWorkspaceTime} from './workspace-time.ts';
import {useEffect,useRef,useState} from 'react';
import type {KnowledgeQuery} from '../shared/knowledge-contracts.ts';
import {semanticBases,type SemanticResult} from '../shared/semantic-contracts.ts';
import {knowledgeId,knowledgeObject} from '../shared/knowledge-input.ts';

export const messages={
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
 return Number.isSafeInteger(x.totalReadable)&&x.version==='0.7.0'&&typeof x.watermark==='string'&&Number.isSafeInteger(x.total)&&Number(x.total)>=x.items.length&&
  (x.nextOffset===null||Number.isSafeInteger(x.nextOffset))&&x.items.every(item=>ref(item)&&Number.isSafeInteger(item.currentVersion)&&item.currentVersion>=item.version&&
   (item.owner===null||typeof item.owner==='string')&&typeof item.truncated==='boolean'&&typeof item.archived==='boolean'&&typeof item.basis==='string'&&Object.hasOwn(semanticBases,item.basis)&&
   ['term','excerpt','category','summary','source','scope','conditions','recordedAt'].every(k=>typeof item[k]==='string')&&
   ['validFrom','validUntil'].every(k=>item[k]===null||typeof item[k]==='string')&&(item.basis==='source'?ref(item.from):item.from===null));
}
export function SemanticSearch({hits,workspaceId,query,history,open,fallback}: {hits?(values:{id:string;version:number}[]):void;workspaceId:string;query:KnowledgeQuery;history:boolean;open(id:string,n:number):void;fallback():void}){
 const panel=useRef<HTMLElement|null>(null);
 const [result,setResult]=useState<SemanticResult|null>(null);
 const [status,setStatus]=useState<'running'|'cancelled'|'failed'|'forbidden'|'done'>('running');
 const [offset,setOffset]=useState(0);
 const active=useRef<AbortController|null>(null);
 function cancel(){active.current?.abort();active.current=null;setStatus('cancelled');panel.current?.focus({preventScroll:true});}
 async function request(action:'search'|'rebuild',start=0,watermark?:string){
  active.current?.abort();
  const ctrl=new AbortController();active.current=ctrl;
  const timer=setTimeout(()=>ctrl.abort(),55000);
  hits?.([]);setResult(null);setStatus('running');setOffset(start);
  panel.current?.scrollIntoView({block:'nearest'});
  panel.current?.focus({preventScroll:true});
  try{
   const response=await fetch('/api/knowledge/semantic',{method:'POST',signal:ctrl.signal,headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},
    body:JSON.stringify({workspaceId,action,query:{...query,body:false,offset:start,limit:10},history,watermark})});
   if(response.status===403){if(active.current===ctrl)setStatus('forbidden');return;}
   const value:unknown=await response.json();
   if(!response.ok||!valid(value,workspaceId))throw Error('unverified');
   if(active.current===ctrl){hits?.(value.items.map(({id,version})=>({id,version})));setResult(value);setStatus('done');}
  }catch{if(active.current===ctrl)setStatus('failed');}
  finally{clearTimeout(timer);if(active.current===ctrl)active.current=null;}
 }
 useEffect(()=>{void request('search');return()=>{active.current?.abort();active.current=null;};},[]);
 const state=result?.state??status;
 return <section ref={panel} tabIndex={-1} className="knowledge-directory-shell card semantic-results" aria-label={uiText("本地语义查询")}>
  <header className="knowledge-list-heading"><div><h2>{uiText("已确认的知识")}</h2>
   {result?.state==='ready'&&<p>{uiText("当前空间可读 ")}{result.totalReadable}{uiText(" 份 · 此次命中 ")}{result.total}{uiText(" 个版本 · 本页 ")}{result.items.length}{uiText(" 项")}</p>}
   <p>{uiText("本地语义查询 · “")}{query.q}” · {history?uiText('含准确历史版'):uiText('当前确认版')}{uiText(" · 不含停用知识")}</p></div>
   <button className="text-link" onClick={fallback}>{uiText("改用关键词查找")}</button></header>
  <div className="semantic-state">
   <p role="status">{state==='running'?uiText('正在核对可读版本和索引…'):state==='cancelled'?uiText('已取消本次查询。'):state==='ready'?
    `${uiText("按术语和引用关系查找。请核对各版条件，口径可能不同。")}`:state==='done'?'':uiLabel(messages[state])}</p>
   {state==='running'?<button className="btn secondary small" onClick={cancel}>{uiText("取消查询")}</button>:<>
    {['cancelled','failed','busy','ready','forbidden'].includes(state)&&<button className="text-link" onClick={()=>void request('search')}>{uiText("重新查询")}</button>}
    {['missing','stale','failed','ready'].includes(state)&&<button className="btn secondary small" onClick={()=>void request('rebuild')}>{uiText("重建语义索引")}</button>}
   </>}
  </div>
  {result?.incomplete&&<p role="status">{uiText("部分声明未能纳入索引。请打开对应版本核对原件与依赖。")}</p>}
  {result?.state==='ready'&&<>
   {!result.total&&<p>{uiText("没有匹配的可读版本。可以换个词或调整筛选。")}</p>}
   {!!result.items.length&&<div className="knowledge-directory card"><table>
    <caption className="sr-only">{uiText("本地语义命中目录")}</caption>
    <thead><tr><th>{uiText("知识与适用背景")}</th><th>{uiText("本地确认")}</th><th>{uiText("云端提供")}</th><th>{uiText("负责人")}</th><th>{uiText("操作")}</th></tr></thead>
    <tbody>{result.items.map(item=><tr key={item.fingerprint+item.id+item.version}>
     <td><button className="knowledge-name" onClick={()=>open(item.id,item.version)}>{item.name}</button>
      {item.summary&&<p>{item.summary}</p>}<span className="badge">{uiText(item.category)}</span>{item.archived&&<span className="badge">{uiText("已归档")}</span>}
      <div className="semantic-match">
       <header><strong>{uiText("命中准确 v")}{item.version}</strong><button className="text-link" onClick={()=>open(item.id,item.version)}>{uiText("查看命中版")}</button></header>
       {item.from?<p>{uiText("由 ")}<button className="text-link" onClick={()=>open(item.from!.id,item.from!.version)}>{item.from.name} v{item.from.version}</button>{uiText(" 引用")}</p>:<p>{semanticBases[item.basis]}{uiText("命中「")}{item.term}」</p>}
       <p>{uiText("正文开头")}{item.truncated?uiText('（已截短）'):''}{uiText(" · 原句与页段定位未知")}</p>
       <p>{item.excerpt}{item.truncated?'…':''}</p>
       <p>{uiText("范围 ")}{item.scope||uiText('未注明')}{uiText(" · 条件 ")}{item.conditions||uiText('未注明')}</p>
       <p>{uiText("来源 ")}{item.source||uiText('未注明')}{uiText(" · 确认于 ")}{formatWorkspaceTime(item.recordedAt)}</p>
       <p>{uiText("有效期 ")}{item.validFrom||uiText('未注明')}{uiText(" 至 ")}{item.validUntil||uiText('未注明')}</p>
      </div>
     </td>
     <td><button className="knowledge-version" onClick={()=>open(item.id,item.currentVersion)}>v{item.currentVersion}</button><small>{uiText("当前已确认")}</small></td>
     <td><span className="badge">{uiText("仅本地")}</span><small>{uiText("尚未对外提供")}</small></td>
     <td>{item.owner??uiText('待指定')}</td>
     <td><button className="text-link" onClick={()=>open(item.id,item.version)}>{uiText("查看")}</button></td>
    </tr>)}</tbody>
   </table></div>}
   {(offset>0||result.nextOffset!==null)&&<nav className="knowledge-pagination" aria-label={uiText("语义查询分页")}>
    <button className="btn secondary small" disabled={!offset} onClick={()=>void request('search',offset-10,result.watermark!)}>{uiText("上一页")}</button>
    <span>{uiText("第 ")}{offset/10+1}{uiText(" 页")}</span>
    <button className="btn secondary small" disabled={result.nextOffset===null} onClick={()=>void request('search',result.nextOffset!,result.watermark!)}>{uiText("下一页")}</button>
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
    setInfo(uiText('已核对本空间可读、未停用的确认版（含历史和归档）。重建于 ')+`${formatWorkspaceTime(x.builtAt)} · ${x.builtBy} · Semantica ${x.version}${x.incomplete?uiText(' · 部分声明不可用'):''}`);
   else setInfo(x.state!=='ready'&&Object.hasOwn(messages,x.state)?messages[x.state]:messages.failed);
  }catch{if(!ctrl.signal.aborted)setInfo(messages.failed);}
 }
 return <div className="knowledge-local-note"><p role="status">{info}</p><button className="text-link" onClick={()=>void check()}>{uiText("核对本地索引状态")}</button></div>;
}
