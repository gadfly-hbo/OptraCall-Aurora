import {useDispatchReceipt} from './dispatch-receipt.ts';
import {useEffect,useRef,useState} from 'react';
import type {CollaborationController} from './collaboration-state.ts';
import {createManagementClient,ManagementClientError} from './management-api.ts';
import {announceLocalChange} from './local-change.ts';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import {createCollaborationClient} from './collaboration-api.ts';

interface Route{repo:string;login:string;publisher:number;repositoryId:string;anchor:string}
interface Connection{contract:'aurora.market-connection/1';route:Route|null;state:'configured'|'absent'|'invalid'|'unavailable'|'verified'}
interface Ticket{
 issueNumber?:number;
 contract:'aurora.market-view/1';taskId:string;route:Route|null;revision:number;
 current:null|{questions:{operation:string;actor:number;handoff:string;message:string}[];active:string|null;worker:number|null;target:number|null;attempt:number;started:boolean;stopping:boolean;offer:string|null;head:string;until:number};
 intent:null|{state:string;operation:string;cancelling:boolean;event:{kind:string;message:string}};
 events:{login:string;actor:number;at:string;sha:string;event:{handoff:string;operation:string;kind:string;message:string}}[];
 received:{operation_id:string;delivery_id:string}[];
 ops:{handoff_id:string;operation:string;kind:string;message:string;checked_at:string|null;state:string}[];
}
const api=createManagementClient(),collaboration=createCollaborationClient();
const labels:Record<string,string>={cancel:'已取消未确认操作',publish:'发布',replace:'替换未领要求',propose:'提出新要求',resend:'补发',withdraw:'撤回',stop:'请求停止',clarify:'请求澄清',reply:'答复',claim:'已承接',decline:'已拒绝',adopt:'已采用',start:'已开始',progress:'进展',blocked:'遇到阻塞',unblocked:'解除阻塞',paused:'暂停反馈',resumed:'恢复反馈',renew:'续租',deliver:'提交交付',stopped:'已确认停止'};
function validRoute(x:Route|null){return x===null||!!x&&typeof x.repo==='string'&&typeof x.login==='string'&&Number.isSafeInteger(x.publisher)&&typeof x.anchor==='string'&&typeof x.repositoryId==='string';}
function connection(value:unknown):value is Connection{
 const x=value as Connection;
 return x?.contract==='aurora.market-connection/1'&&validRoute(x.route)&&(x.route===null?['absent','invalid']:['configured','unavailable','verified']).includes(x.state);
}
function ticket(id:string){
 return (value:unknown):value is Ticket=>{
  const x=value as Ticket;
  return x?.contract==='aurora.market-view/1'&&x.taskId===id&&(x.issueNumber===undefined||Number.isSafeInteger(x.issueNumber)&&x.issueNumber>0)&&validRoute(x.route)&&Array.isArray(x.ops)&&Array.isArray(x.received)&&Array.isArray(x.events)&&
   x.events.every(r=>typeof r.login==='string'&&typeof r.event?.message==='string'&&!!labels[r.event.kind]&&Number.isFinite(Date.parse(r.at)));
 };
}
const path='/api/market';
export function useChannel(){
 const [data,set]=useState<Connection>(),[error,fail]=useState(false);
 useEffect(()=>{const a=new AbortController();void api.request(path,connection,undefined,a.signal).then(x=>{if(!a.signal.aborted)set(x);}).catch(()=>{if(!a.signal.aborted)fail(true);});return()=>a.abort();},[]);
 return {data,set,error,fail};
}
export function MarketSettings({w,a,channel}:{w:string;a:string;channel:ReturnType<typeof useChannel>}){
 const {data,set,error,fail}=channel,[busy,wait]=useState(false),[checked,stamp]=useState('');
 async function check(){
  wait(true);fail(false);
  try{set(await api.request(path,connection,{workspaceId:w,actorId:a,action:'check'}));stamp(new Date().toISOString());}
  catch{fail(true);}finally{wait(false);}
 }
 const route=data?.route;
 return <div className="market-block"><strong>GitHub 任务市场</strong>
  <p>{route?route.login+' · '+route.repo+' · 私有仓成员可读':'尚未连接账号和目标仓库。'}</p>
  <p role="status">{error?'连接状态暂不可读':data?({absent:'未配置市场连接，请在本机配置市场并重启服务。仍可手工交接。',configured:'已配置，尚未检查',verified:'已核对账号、私有仓写入权限与协议',invalid:'配置失效，请核对 Host 连接',unavailable:'账号或仓库不可用，请检查本机 GitHub 登录、仓库权限和网络。原请求仍保留'})[data.state]:'正在读取配置…'}</p>
  <button className="btn secondary small" onClick={check} disabled={busy||!data&&!error}>{busy?'正在检查…':'检查市场连接'}</button>
  <small>{checked&&time(checked)+' · '}只核对权限，不发送任务或领取。旧请求仍须使用原账号和目标。</small>
 </div>;
}
export function useMarket(c:CollaborationController,onChanged?:()=>void){
 const {data}=useChannel(),v=c.view,id=v?.item.id,w=v?.item.workspaceId;
 const [saved,set]=useState<Ticket>(),[notice,note]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false);
 const receipt=useDispatchReceipt(w,id,'market');
 const generation=useRef(0),sending=useRef(false);
 const value=saved?.taskId===id?saved:undefined;
 useEffect(()=>{
  if(!id)return;
  const n=++generation.current,a=new AbortController();
  if(!value){fail('');note('');}
  void api.request(path+'/'+id,ticket(id),undefined,a.signal).then(x=>{if(!a.signal.aborted&&n===generation.current)set(x);})
   .catch(()=>{if(!a.signal.aborted)fail('市场记录暂不可读，请重开任务核对。');});
  return ()=>a.abort();
 },[id,v?.revision]);
 async function run(action:string,extra:object={}){
  if(!id||!v||!w||sending.current||action==='publish'&&receipt.pending)return false;
  sending.current=true;wait(true);fail('');note('');const n=++generation.current;
  const route=data?.route;
  try{
   const result=await api.request(path+'/'+id,ticket(id),{workspaceId:w,actorId:v.actor.id,action,
    repositoryId:route?.repositoryId,publisher:route?.publisher,anchor:route?.anchor,...extra});
   if(n!==generation.current){if(action==='publish')receipt.hold();return false;}
   set(result);
   if('prompt' in extra){
    if(result.current?.head!==value?.current?.head||result.intent||result.current?.worker||result.current?.stopping)
     note('市场状态已变化，未复制。请核对最新记录。');
   }else if(action==='refresh'||action==='collect')note(result.events.length===(value?.events.length??0)&&result.received.length===(value?.received.length??0)?'核对完成，暂无新记录。':'已更新市场记录。');
   if(result.revision!==v.item.revision){
    const latest=await collaboration.view(w,id,new AbortController().signal);
    if(n!==generation.current)return false;
    c.acceptMarket(latest);announceLocalChange(w);
   }
   if('operationId' in extra&&result.ops.some(o=>o.operation===extra.operationId&&o.state==='conflict')){
    fail('原版本已变化，输入已保留，请核对后再操作。');return false;
   }
   return result;
  }catch(error){
   if(action==='publish'&&(!(error instanceof ManagementClientError)||error.code==='OUTCOME_UNKNOWN'))receipt.hold();
   if(n!==generation.current)return false;
   const offline=!navigator.onLine||error instanceof ManagementClientError&&error.code==='MARKET_NETWORK';
   fail(offline?'无法连接市场，请联网后核对原操作。已有快照和接收内容保留。':action==='issue'?'未确认 Issue，请先更新市场进展，再找回原链接。若仍失败，请联系仓主核对原单，勿重复新建。':action==='collect'?'接收未完全成功，已收到的内容保留。请核对网络与原交付后重试。':action==='refresh'?'市场暂不可读，请核对网络和原账号。保留上次已知进展。':'未确认市场结果，请核对原账号、接收者、材料与当前记录。保留上次已知进展。');
   c.refresh();
   try{const latest=await api.request(path+'/'+id,ticket(id));if(n===generation.current)set(latest);}catch{/* keep last snapshot */}
   return false;
  }finally{sending.current=false;wait(false);if(!('prompt' in extra)&&action!=='issue')onChanged?.();}
 }
 const linked=(h:string)=>!!value?.ops.some(o=>o.handoff_id===h)||!!v?.facts.some(f=>f.handoffId===h&&f.source==='github');
 const match=!!value?.route&&!!data?.route&&value.route.login===data.route.login&&value.route.repo===data.route.repo&&value.route.repositoryId===data.route.repositoryId&&value.route.publisher===data.route.publisher&&value.route.anchor===data.route.anchor;
 async function readLocal(){
  if(!id||sending.current)return false;
  const n=++generation.current;
  const snapshot=await api.request(path+'/'+id,ticket(id));
  if(n!==generation.current)return false;
  set(snapshot);fail('');return true;
 }
 return {value,route:data?.route,run,error,busy,linked,match,notice,receipt,readLocal};
}
export type MarketController=ReturnType<typeof useMarket>;
// Start the write in the click gesture even when GitHub still needs to verify the publication.
async function copyVerified(text:Promise<string|null>){
 try{
  if(navigator.clipboard?.write&&typeof ClipboardItem!=='undefined'){
   const blob=text.then(value=>{
    if(!value)throw new Error('No verified prompt');
    return new Blob([value],{type:'text/plain'});
   });
   // A denied clipboard may reject before consuming the item.
   void blob.catch(()=>{});
   await navigator.clipboard.write([new ClipboardItem({'text/plain':blob})]);
  }else{
   const value=await text;
   if(!value)return false;
   await navigator.clipboard.writeText(value);
  }
  return true;
 }catch{return false;}
}

function ClaimPrompts({market:m,value:v}:{market:MarketController;value:Ticket}){
 const [pending,start]=useState(false),[copied,success]=useState(false),[manual,show]=useState('');
 const area=useRef<HTMLDivElement>(null);
 async function copy(issue:boolean){
  const node=area.current,c=v.current;
  if(!node||!c?.active||pending||m.busy)return;
  start(true);success(false);show('');
  const text=m.run(issue?'issue':'refresh',{head:c.head,prompt:true}).then(result=>{
   if(!result||!node.isConnected||result.intent||result.current?.head!==c.head||
    result.current.active!==c.active||result.current.worker||result.current.stopping||!result.route)return null;
   const repo=result.route.repo;
   if(issue)return result.issueNumber?
    '请按以下 GitHub Issue 的接单规范，仅领取这一单，自主执行、反馈进展并交付，留给我验收。\nhttps://github.com/'+repo+'/issues/'+result.issueNumber:null;
   const title=result.events.find(r=>r.event.handoff===c.active&&['publish','replace','propose'].includes(r.event.kind))?.event.message;
   if(!title)return null;
   return '请按 Aurora 的 docs/market-agent.md，仅领取 '+repo+' 的任务 '+JSON.stringify(title.replace(/\p{Bidi_Control}/gu,''))+
    '（job '+result.taskId+'，head 前缀 '+c.head.slice(0,12)+'）。版本变化先暂停，否则自主执行、反馈进展并交付，留给我验收。';
  });
  const ok=await copyVerified(text),value=await text;
  if(!node.isConnected)return;
  start(false);
  if(value){if(ok)success(true);else show(value);}
 }
 return <div ref={area}>
  <div className="collaboration-actions">
   <button className="btn secondary small" disabled={m.busy||pending} onClick={()=>copy(false)}>复制接单 Prompt</button>
   <button className="btn secondary small" disabled={m.busy||pending} onClick={()=>copy(true)}>复制 Issue 接单 Prompt</button>
  </div>
  <small>已安装 Aurora 的 Agent 用第一条。免安装用第二条，点击会创建或找回 GitHub Issue。</small>
  {pending?<p role="status">正在核对接单信息…</p>:copied?<p role="status">已复制，可直接发送给 Agent</p>:manual&&
   <label className="field"><span role="status">无法写入剪贴板，请手动复制以下全文。</span>
    <textarea aria-label="接单 Prompt 全文" readOnly rows={4} value={manual} onFocus={e=>e.currentTarget.select()}/>
   </label>}
 </div>;
}

export function MarketProgress({market:m}:{market:MarketController}){
 const [message,edit]=useState('');
 const v=m.value,c=v?.current,route=v?.route,i=v?.intent;
 if(!v||!route||!c)return v?.ops.length&&!m.error?<p className="callout">原市场请求已取消或冲突，未产生发布回执。</p>:m.error?<p role="alert" className="callout warning">{m.error}</p>:null;
 const match=m.match;
 const worker=v.events.findLast(r=>r.event.kind==='claim')?.login;
 const at=v.ops.at(-1)?.checked_at;
 const last=at??v.ops.findLast(o=>!!o.checked_at)?.checked_at;
 const command=(action:string,replyTo?:string)=>void m.run(action,{replyTo,operationId:crypto.randomUUID(),head:c.head,message:message.trim()||labels[action]}).then(ok=>{if(ok)edit('');});
 return <div className="market-block" aria-label="市场记录">
  <strong>GitHub 任务市场 · {route.repo}</strong>
  <p>原账号 {route.login} · {last?'最近核对 '+time(last):'尚未核对'} · {c.worker?'执行者 '+worker+' · 第 '+c.attempt+' 次承接':c.active?'待承接':'无有效承接'}</p>
  {c.worker&&<p>{c.stopping?'已请求停止，等待对方确认':c.until<=Date.now()?'租约已到期，先核对旧委托，不可直接改派':'租约至 '+time(new Date(c.until).toISOString())}{c.offer?' · 新要求待采用':''}</p>}
  {!match&&<p className="callout warning">请切回原账号与市场仓库。原操作不会迁移。</p>}
  {m.notice&&<p role="status">{m.notice}</p>}
  {m.error&&<p role="alert" className="callout warning">{m.error}</p>}
  {match&&c.active&&!c.worker&&!c.stopping&&!i&&<ClaimPrompts key={v.taskId+c.head} market={m} value={v}/>}
  {v.ops.filter(o=>o.state==='conflict').map(o=><details key={o.operation} className="callout warning">
   <summary>{labels[o.kind]}时版本已变化，原请求未覆盖新结果。查看原说明</summary>
   <p>{o.message}</p>
   {['reply','clarify','stop','resend','withdraw'].includes(o.kind)&&!message&&c.active&&<button className="text-link small" onClick={()=>edit(o.message)}>填入协作说明</button>}
  </details>)}
  {v.events.at(-1)?.event.kind==='cancel'&&<p role="status">已核对取消回执，原操作不会生效。</p>}
  {i&&<p role="status">{labels[i.event.kind]} · {i.cancelling?'正在核对取消结果，不重发原请求':i.state==='unknown'?'结果待核，不自动重发':'请求已保留，待联网核对后发送'} · {i.event.message}</p>}
  <div className="collaboration-actions">
   <button className="btn secondary small" disabled={m.busy||!match} onClick={()=>m.run('refresh')}>{m.busy?'正在核对…':i?.state==='unknown'?'核对原操作':'更新市场进展'}</button>
   {c.active&&!c.stopping&&!i&&(match&&v.issueNumber?
    <a className="text-link small" target="_blank" rel="noreferrer" href={'https://github.com/'+route.repo+'/issues/'+v.issueNumber}>打开 GitHub Issue #{v.issueNumber}</a>:
    <button className="btn secondary small" disabled={m.busy||!match} onClick={()=>m.run('issue',{head:c.head})}>生成或找回 GitHub Issue</button>)}
   {i?.state==='unknown'&&at&&<>{!i.cancelling&&<button className="btn secondary small" disabled={!match||m.busy} onClick={()=>m.run('send',{operationId:i.operation})}>原版本未见写入，按原请求重试</button>}
   <button className="btn secondary small" disabled={!match||m.busy} onClick={()=>m.run('abandon',{operationId:i.operation})}>{i.cancelling?'续办原取消':'尝试取消未确认操作'}</button>
   <small>只在原版本未变化时取消。若原操作先完成，以实际回执为准。</small></>}
   {i?.state==='pending'&&<><button className="btn primary small" disabled={m.busy||!match} onClick={()=>m.run('send',{operationId:i.operation})}>续办原请求</button>
   <button className="text-link small" disabled={m.busy} onClick={()=>m.run('cancel',{operationId:i.operation})}>取消待发送</button></>}
  </div>
  {v.events.filter(r=>r.event.kind==='deliver').map(r=><div key={r.sha}>
   <strong>{r.login} · {r.event.message}</strong>　{v.received.some(x=>x.operation_id===r.event.operation)?'已接收，完整性见交付与验收':
    '已发现，请到交付与验收接收'}
  </div>)}
  {!c.active&&v.events.length>0&&<small>已结束的委托不能继续执行，原仓成员仍可读取历史资料。</small>}
  {match&&c.active&&!i&&<fieldset disabled={m.busy} className="market-controls">
   <label className="field">协作说明<input value={message} maxLength={3500} onChange={e=>edit(e.target.value)}/></label>
   {c.questions.map(q=><p key={q.operation}>{q.actor===route.publisher?'等待对方答复':'待我答复'} · {q.message}
    {q.actor!==route.publisher&&<button className="text-link small" disabled={!message.trim()} onClick={()=>command('reply',q.operation)}>用协作说明答复此项</button>}</p>)}
   <div className="collaboration-actions">{['clarify',...c.stopping?[]:['resend',c.worker?'stop':'withdraw']].map(k=>
    <button key={k} disabled={!message.trim()&&['clarify','reply'].includes(k)} className="btn secondary small" onClick={()=>command(k)}>{labels[k]}{k==='withdraw'?'未领发布':''}</button>)}</div>
  </fieldset>}
  <details><summary>市场回执 · {v.events.length}</summary>{v.events.slice().reverse().map(r=><p key={r.sha}>{time(r.at)} · {r.login} · {labels[r.event.kind]} · {r.event.message} · <code>{r.sha}</code></p>)}</details>
 </div>;
}

export function MarketInbox({c,blocked,received}:{c:CollaborationController;blocked:boolean;received():void}){
 const m=useMarket(c),v=m.value,deliveries=v?.events.filter(r=>r.event.kind==='deliver')??[];
 return <div className="delivery-receive-strip">
  <strong>进展按需接收到本地</strong>
  <p className="small muted">{v?.route?
   'GitHub · 已发现 '+deliveries.length+' 份，已接收 '+v.received.length+' 份。接收时核对原件，保全情况见各份交付。'+(m.match?'':'请核对原账号和仓库。'):
   v?'本任务尚无市场委托，可导入已有成果。':'正在核对市场记录…'}</p>
  <button className="btn secondary small" disabled={blocked||!m.match||m.busy}
   onClick={()=>void m.run('collect').then(ok=>{if(ok)received();})}>{m.busy?'正在接收…':'接收最新进展'}</button>
  {m.error&&<p role="alert">{m.error}</p>}{m.notice&&<p role="status">{m.notice}</p>}
 </div>;
}
