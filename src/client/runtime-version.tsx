import {useEffect,useRef,useState} from 'react';
import {inEnglish} from './language.ts';
import {versionView,type LoadedBuild,type RuntimeVersion} from '../shared/runtime-version.ts';
declare const __AURORA_PAGE__:LoadedBuild;

export function VersionInformation(){
 const english=inEnglish(),t=(zh:string,en:string)=>english?en:zh;
 const [info,set]=useState<RuntimeVersion>();
 const [copied,tell]=useState<boolean>();
 const field=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{
  let live=true,timer:number;
  const controller=new AbortController();
  async function read(){
   try{
    const r=await fetch('/api/runtime-version',{method:'POST',body:'{}',headers:{'X-Aurora-Request':'1','Content-Type':'application/json'},
     signal:AbortSignal.any([controller.signal,AbortSignal.timeout(4000)])});
    if(r.status===404||r.status===405){
     if(live)set({product:'aurora',state:'unknown'});
     return;
    }
    if(!r.ok)throw Error();
    const result:RuntimeVersion=await r.json();
    if(result.product!=='aurora')throw Error();
    if(!live)return;
    set(result);
    if(result.peer)timer=window.setTimeout(read,1500);
   }catch{if(live)set({product:'aurora',state:'error'})}
  }
  void read();
  return()=>{live=false;clearTimeout(timer);controller.abort()};
 },[]);
 useEffect(()=>{if(copied===false)field.current?.select()},[copied]);
 if(!info)return <div role="status">{t('读取中','Loading')}</div>;
 const v=versionView(info,typeof __AURORA_PAGE__==='undefined'?undefined:__AURORA_PAGE__,english);
 async function copy(){
  try{await navigator.clipboard.writeText(v.copy);tell(true)}
  catch{tell(false);field.current?.select()}
 }
 return <div className="sx-version">
  <strong>{v.name}</strong><div className="version-number">{v.title}</div>
  <div className={v.warn?'version-warning':'version-state'}>{v.status}</div>
  {v.note&&<p>{v.note}</p>}{v.time&&<p className="sx-muted">{v.time}</p>}
  <dl>{v.facts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  {v.peer&&<div><div className="sx-muted">{t('本机联用','Local connection')}</div><p><span>{v.peer}</span><br/><span className="sx-muted">{v.capability}</span></p></div>}
  <div role="status">{copied===true?t('已复制版本信息','Version information copied'):copied===false?t('未能复制，请选中下方文字手动复制。','Select the text and copy it manually.'):''}</div>
  {copied===false&&<textarea ref={field} rows={5} readOnly value={v.copy} aria-label={t('版本信息','Version information')}/>}
  <div className="sx-end"><button className="sx-main" onClick={copy}>{t('复制版本信息','Copy version information')}</button></div>
 </div>;
}
