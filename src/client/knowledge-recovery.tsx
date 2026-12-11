import {useEffect,useRef,useState} from 'react';
import {createKnowledgeClient} from './knowledge-api.ts';
import {ManagementClientError} from './management-api.ts';
import {readKnowledgePending,settleKnowledge} from './knowledge-storage.ts';
import type {KnowledgePending} from './knowledge-storage.ts';
const api=createKnowledgeClient();
export function KnowledgePendingRecovery({workspaceId,navigate,changed,verified=true}:{workspaceId:string;navigate(path:string):void;changed():void;verified?:boolean}){
 const [items,setItems]=useState<KnowledgePending[]>([]),[unreadable,setUnreadable]=useState(false),[tick,setTick]=useState(0),[busy,setBusy]=useState<string|null>(null),[notice,setNotice]=useState('');
 const context=useRef(workspaceId);context.current=workspaceId;const abort=useRef(new AbortController());useEffect(()=>{const controller=new AbortController();abort.current=controller;setBusy(null);setNotice('');return()=>controller.abort();},[workspaceId]);
 useEffect(()=>{const update=()=>setTick(n=>n+1);window.addEventListener('storage',update);window.addEventListener('aurora:knowledge-storage',update);return()=>{window.removeEventListener('storage',update);window.removeEventListener('aurora:knowledge-storage',update);};},[]);
 useEffect(()=>{try{setItems(readKnowledgePending(workspaceId));setUnreadable(false);}catch{setItems([]);setUnreadable(true);}},[workspaceId,tick]);
 async function recover(entry:KnowledgePending){if(busy||!verified)return;const signal=abort.current.signal,w=workspaceId;setBusy(entry.input.operationId);setNotice('');try{const receipt=await api.resolve(entry.input,signal);if(signal.aborted||context.current!==w)return;try{settleKnowledge(entry,receipt);}catch{setNotice('原确认已提交，但本地恢复标记未能整理；原请求继续保留。');}changed();navigate(`/knowledge?asset=${receipt.id}&version=${receipt.version.version}`);}catch(e){if(signal.aborted||context.current!==w)return;if(e instanceof ManagementClientError&&e.knownUnapplied){try{settleKnowledge(entry,null);setNotice('原知识请求已核实未生效，原稿和原基准仍保留，可回知识目录继续处理。');}catch{setNotice('原请求未生效，但本地标记未能更新，仍保留原文。');}}else setNotice('知识原结果暂时不可核对，原操作号、正文与基准保持；未派发新的操作。');}finally{if(!signal.aborted&&context.current===w){setBusy(null);setTick(n=>n+1);}}}
 if(!items.length&&!unreadable&&!notice)return null;
 return <section className="callout warning knowledge-recovery" aria-label="知识确认结果待核对">{unreadable?<p role="alert">本地知识恢复信息暂不可读，原始信息已保留；未自动重放确认。<button className="text-link" onClick={()=>setTick(n=>n+1)}>重试知识恢复信息</button></p>:<>{!!items.length&&<p>有 {items.length} 项知识确认结果待核对。导航和刷新不会把未知结果当成失败。</p>}{items.map(entry=><article key={entry.input.operationId}><strong>{entry.input.snapshot.name}</strong><button className="btn secondary small" disabled={!!busy||!verified} onClick={()=>void recover(entry)}>核对知识原结果</button><details><summary>查看保全原稿</summary><pre>{entry.input.snapshot.body}</pre><p>原准确基准 v{entry.input.expectedVersion}，本地确认意图保持。</p></details></article>)}</>}{notice&&<p role="status">{notice}</p>}</section>;
}
