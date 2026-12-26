import {uiText,uiLabel} from './language.ts';
import {useDispatchReceipt} from './dispatch-receipt.ts';
import {useEffect,useRef,useState} from 'react';
import type {CollaborationController} from './collaboration-state.ts';
import {createManagementClient} from './management-api.ts';
import {formatWorkspaceTime as time} from './workspace-time.ts';

interface Route{repo:string;login:string;publisher:number;repositoryId:string;anchor:string}
interface Ticket{
 issueNumber?:number;
 contract:'aurora.market-view/1';taskId:string;route:Route|null;revision:number;
 current:null|{questions:{operation:string;actor:number;handoff:string;message:string}[];active:string|null;worker:number|null;target:number|null;attempt:number;started:boolean;stopping:boolean;offer:string|null;head:string;until:number};
 intent:null|{state:string;operation:string;cancelling:boolean;event:{kind:string;message:string}};
 events:{login:string;actor:number;at:string;sha:string;event:{handoff:string;operation:string;kind:string;message:string}}[];
 received:{operation_id:string;delivery_id:string}[];
 ops:{handoff_id:string;operation:string;kind:string;message:string;checked_at:string|null;state:string}[];
}
const api=createManagementClient();
const labels:Record<string,string>={cancel:'已取消未确认操作',publish:'发布',replace:'替换未领要求',propose:'提出新要求',resend:'补发',withdraw:'撤回',stop:'请求停止',clarify:'请求澄清',reply:'答复',claim:'已承接',decline:'已拒绝',adopt:'已采用',start:'已开始',progress:'进展',blocked:'遇到阻塞',unblocked:'解除阻塞',paused:'暂停反馈',resumed:'恢复反馈',renew:'续租',deliver:'提交交付',stopped:'已确认停止'};
function validRoute(x:Route|null){return x===null||!!x&&typeof x.repo==='string'&&typeof x.login==='string'&&Number.isSafeInteger(x.publisher)&&typeof x.anchor==='string'&&typeof x.repositoryId==='string';}
function ticket(id:string){
 return (value:unknown):value is Ticket=>{
  const x=value as Ticket;
  return x?.contract==='aurora.market-view/1'&&x.taskId===id&&(x.issueNumber===undefined||Number.isSafeInteger(x.issueNumber)&&x.issueNumber>0)&&validRoute(x.route)&&Array.isArray(x.ops)&&Array.isArray(x.received)&&Array.isArray(x.events)&&
   x.events.every(r=>typeof r.login==='string'&&typeof r.event?.message==='string'&&!!labels[r.event.kind]&&Number.isFinite(Date.parse(r.at)));
 };
}
const path='/api/market';
export function useMarket(c:CollaborationController){
 const v=c.view,id=v?.item.id,w=v?.item.workspaceId;
 const [saved,set]=useState<Ticket>(),[error,fail]=useState('');
 const receipt=useDispatchReceipt(w,id,'market');
 const generation=useRef(0);
 const value=saved?.taskId===id?saved:undefined;
 useEffect(()=>{
  if(!id)return;
  const n=++generation.current,a=new AbortController();
  fail('');
  void api.request(path+'/'+id,ticket(id),undefined,a.signal).then(x=>{if(!a.signal.aborted&&n===generation.current)set(x);})
   .catch(()=>{if(!a.signal.aborted)fail('市场记录暂不可读，请重开任务核对。');});
  return ()=>a.abort();
 },[id,v?.revision]);
 const linked=(h:string)=>!!value?.ops.some(o=>o.handoff_id===h)||!!v?.facts.some(f=>f.handoffId===h&&f.source==='github');
 async function readLocal(){
  if(!id)return false;
  const n=++generation.current;
  const snapshot=await api.request(path+'/'+id,ticket(id));
  if(n!==generation.current)return false;
  set(snapshot);fail('');return true;
 }
 return {value,error,linked,receipt,readLocal};
}
export type MarketController=ReturnType<typeof useMarket>;
export function MarketProgress({market:m}:{market:MarketController}){
 const v=m.value;
 if(m.error)return <p role="alert" className="callout warning">{uiLabel(m.error)}</p>;
 if(!v||!v.ops.length&&!v.events.length&&!v.intent)return null;
 return <details className="market-block">
  <summary>{uiText("历史市场记录 · ")}{v.route?.repo??uiText('原仓库待核')} · {v.events.length}{uiText(" 条回执")}</summary>
  {v.intent&&<p className="callout warning">{uiText("原提交结果待核，核实前请勿改派。")}</p>}
  {v.current?.active&&<p>{uiText("请联系原承接方核对执行情况。停用旧渠道不会停止已在执行的任务。")}</p>}
  {v.ops.map(o=><div key={o.operation}>{uiLabel(labels[o.kind])??o.kind} · {o.state} · {o.checked_at?time(o.checked_at):uiText('待核')}<p>{o.message}</p><code>{o.operation}</code></div>)}
  {v.events.map(e=><div key={e.sha}>{uiLabel(labels[e.event.kind])} · {e.login} · {time(e.at)}<p>{e.event.message}</p><code>{e.sha}</code></div>)}
 </details>;
}
