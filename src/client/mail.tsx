import {useLinkChanges} from './link-changes.ts';
import {uiText,uiLabel,locale} from './language.ts';
import {TaskDesk} from './task-desk.tsx';
import {ReplyButton} from './dispatch-replies.tsx';
import {DispatchImport} from './dispatch-import.tsx';
import {assistantClient} from './assistant-api.ts';
import {roundKey} from '../shared/daily.ts';
import {DailyBar,AddToday} from './daily.tsx';
import {AssistantEntry} from './assistant.tsx';
import {DeliveryPanel} from './deliveries.tsx';
import {useEffect,useRef,useState} from 'react';
import type {MailDirectory,MailFolder,MailQuery,MailThread} from '../shared/mail-contracts.ts';
import {mailFolders,queryMail} from '../shared/mail-contracts.ts';
import type {TaskDetail} from '../shared/task-contracts.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {TaskRoot} from '../shared/root-contracts.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {TaskFormRequest} from './task-forms.tsx';
import {readMail} from './mail-api.ts';
import {createTaskClient} from './task-api.ts';
import {useBrief} from './brief-state.ts';
import {BriefBody,BriefSidebar,BriefVersionReader} from './brief.tsx';
import {useCollaboration} from './collaboration-state.ts';
import {activeExecutor,CollaborationPanel,HandoffReader,externalSummary} from './collaboration.tsx';
import {TaskStatus} from './tasks.tsx';
import {Icon,Empty} from './ui.tsx';

const api=createTaskClient();
export const folderLabels:Record<MailFolder,string>={inbox:'收件箱',drafts:'草稿箱',sent:'已外发',all:'全部任务',archive:'已归档'};
export function mailQuery(path:string):MailQuery&{selected:string} {
 const q=new URLSearchParams(path.split('?')[1]),folder=q.get('folder') as MailFolder;
 return {folder:mailFolders.includes(folder)?folder:'inbox',caseId:q.get('caseId')??'',query:q.get('q')?.slice(0,200)??'',needs:q.get('filter')==='needs',delivered:q.get('filter')==='delivered',selected:q.get('task')??''};
}
export function mailPath(q:MailQuery&{selected?:string}):string {
 const p=new URLSearchParams();if(q.folder!=='inbox')p.set('folder',q.folder);if(q.caseId)p.set('caseId',q.caseId);
 if(q.query)p.set('q',q.query);if(q.needs)p.set('filter','needs');else if(q.delivered)p.set('filter','delivered');if(q.selected)p.set('task',q.selected);
 return '/mail'+(p.size?'?'+p:'');
}
export function useMailbox(refresh:number){
 const [data,setData]=useState<MailDirectory|null>(null),[failed,setFailed]=useState(false),[epoch,setEpoch]=useState(0);
 useEffect(()=>{const abort=new AbortController();void readMail(abort.signal).then(v=>{if(!abort.signal.aborted){setData(v);setFailed(false);}}).catch(e=>{if(e.code!=='ABORTED')setFailed(true);});return()=>abort.abort();},[refresh,epoch]);
 return {data,failed,retry:()=>setEpoch(n=>n+1)};
}
export function MailFolders({path,data,failed,navigate}:{path:string;data:MailDirectory|null;failed:boolean;navigate(path:string):void}){
 const folder=path.startsWith('/mail')?mailQuery(path).folder:null;
 return <nav className="primary-nav mail-folder-nav" aria-label={uiText("任务信箱")}>{mailFolders.map((id,i)=>{
  const result=data?queryMail(data.threads,{folder:id,caseId:'',query:'',needs:false}):null;
  const count=failed||!result?'—':result.complete?String(result.rows.length):'待核';
  return <button key={id} className={`nav-item ${id===folder?'active':''}`} title={uiLabel(folderLabels[id])} aria-label={uiLabel(folderLabels[id])} aria-description={count==='待核'?uiText('任务数量尚未核全'):count==='—'?uiText('数量暂不可得'):`${count}${uiText(" 项任务")}`} aria-current={id===folder?'page':undefined} onClick={()=>navigate(mailPath({folder:id,caseId:'',query:'',needs:false}))}><Icon name={['inbox','edit','send','mail','archive'][i]!}/><span>{uiLabel(folderLabels[id])}</span><small aria-hidden="true" className="mail-folder-count">{count}</small></button>;
 })}</nav>;
}

// Display only a verified availability hint. The answer stays with its original
// delivery. Reading a mailbox must never schedule a new check.
function useVerifiedChecks(data:MailDirectory|null,rows:MailThread[]){
 const [checked,set]=useState<Set<string>>(new Set());
 const w=data?.workspace.id,a=data?.actor.id;
 const revisions=rows.filter(row=>row.daily?.delivery).map(row=>row.task.item.revision).join(',');
 const visible=rows.flatMap(row=>{
  const d=row.daily?.delivery;
  return d&&row.daily?.choices.includes('accept:'+d.id+':'+d.version)?
   [row.task.item.id+':'+d.id+':'+d.version]:[];
 }).join(',');
 useEffect(()=>{
  set(new Set());
  if(!w||!a||!visible)return;
  const api=assistantClient(w,a),wanted=new Set(visible.split(','));
  let attempt=0;
  async function load(){
   const n=++attempt;
   set(new Set());
   try{
    const policy=await api.policy();
    if(!policy.valid||policy.state!=='active'||n!==attempt)return;
    const ids=new Set<string>();
    for(const entry of await api.list()){
     if(n!==attempt)return;
     const t=entry.target;
     if(t.part!=='check'||!wanted.has(t.object+':'+t.record+':'+t.version))continue;
     const result=await api.request(entry.conversation),turn=result.turns.at(-1);
     if(!result.active&&!result.stale&&turn?.state==='done'&&!turn.error&&turn.range===result.range&&
       result.exchanges.some(x=>x.operationId===turn.operationId&&x.answer))ids.add(t.object);
    }
    if(n===attempt)set(ids);
   }catch{/* Do not present a cached badge when access or originals cannot be verified. */}
  }
  const channel=new BroadcastChannel('aurora-policy-'+w+'-'+a);
  channel.onmessage=load;
  void load();window.addEventListener('aurora-check',load);window.addEventListener('focus',load);window.addEventListener('aurora-policy',load);
  return ()=>{attempt++;channel.close();window.removeEventListener('aurora-check',load);window.removeEventListener('focus',load);window.removeEventListener('aurora-policy',load);};
 },[w,a,visible,revisions]);
 return checked;
}
export function MailView({path,box,management,navigate,form,createCase,onChanged}:{path:string;box:ReturnType<typeof useMailbox>;management:ManagementDirectory|null;navigate(path:string,options?:{replace?:boolean;focus?:boolean}):void;form(r:TaskFormRequest):void;createCase():void;onChanged():void}){
 const round=new URLSearchParams(path.split('?')[1]).get('round')??'';
 const q=mailQuery(path),result=box.data?queryMail(box.data.threads,q):null;
 const checked=useVerifiedChecks(box.failed?null:box.data,result?.rows??[]);
 const signature=JSON.stringify([q.folder,q.caseId,q.query,q.needs,q.delivered]);
 const [defaultSelection,setDefaultSelection]=useState<{key:string;id:string}|null>(null);
 const initialId=result?.rows[0]?.task.item.id??'';
 useEffect(()=>{setDefaultSelection(old=>old?.key===signature&&old.id?old:{key:signature,id:initialId});},[signature,initialId]);
 const selectedId=q.selected||(defaultSelection?.key===signature?defaultSelection.id:initialId);
 const selected=box.data?.threads.find(t=>t.task.item.id===selectedId);
 const change=(patch:Partial<typeof q>)=>navigate(mailPath({...q,selected:'',...patch}));
 const [reader,mount]=useState<HTMLDivElement|null>(null);
 const list=useRef<HTMLDivElement>(null);
 // URL carries selection and query; changing only the reader preserves the list scroll.
 useEffect(()=>{if(list.current)list.current.scrollTop=0;},[q.folder,q.caseId,q.query,q.needs,q.delivered]);
 return <section className={`mail-shell ${q.selected?'is-reading':''}`} aria-label={uiText("任务信箱")}>
  <aside className="mail-list-pane" aria-label={uiText("任务列表")}><header className="mail-list-header"><div className="mail-list-heading"><div><h1>{uiLabel(folderLabels[q.folder])}</h1><span>{box.failed?uiText('数量暂不可得'):result?result.complete?result.rows.length+uiText(' 封任务'):result.rows.length?uiText('已核实 ')+result.rows.length+uiText(' 封'):uiText('数量尚待核全'):uiText('正在读取…')}</span></div>{box.data&&<ReplyButton key={box.data.workspace.id} workspaceId={box.data.workspace.id} navigate={navigate}/>}<DispatchImport workspace={box.data?.workspace.id} navigate={navigate}/><select aria-label={uiText("信箱视图")} className="mail-view-select" value="mail" onChange={e=>navigate(e.target.value==='cases'?'/cases':'/tasks')}><option value="mail">{uiText("信箱视图")}</option><option value="tasks">{uiText("任务中心 · 表格/看板")}</option><option value="cases">{uiText("Case 总览")}</option></select><button className="icon-btn" aria-label={uiText("刷新信箱元数据")} title={uiText("只读取本地协作元数据，不收取正文")} onClick={box.retry}><Icon name="refresh"/></button></div>
   <label className="mail-search-box"><Icon name="search"/><input data-mail-search aria-label={uiText("搜索信箱任务")} maxLength={200} placeholder={uiText("搜索任务、执行者、Case…")} value={q.query} onChange={e=>navigate(mailPath({...q,query:e.target.value,selected:''}),{replace:true,focus:false})}/></label>
   <div className="mail-case-filter-row"><select aria-label={uiText("信箱Case筛选")} value={q.caseId} onChange={e=>change({caseId:e.target.value})}><option value="">{uiText("全部 Case 与独立任务")}</option><option value="none">{uiText("独立任务 · 未关联 Case")}</option>{management?.cases.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}{q.caseId&&!['none',...(management?.cases.map(c=>c.id)??[])].includes(q.caseId)&&<option value={q.caseId}>{uiText("原筛选Case暂不可读")}</option>}</select><button className="btn secondary small" disabled={!management} title={management?uiText('新建 Case'):uiText('Case目录暂不可读')} onClick={createCase}>＋ Case</button></div>
   <div className="mail-quick-filters"><button className={!q.needs&&!q.delivered?'is-active':''} aria-pressed={!q.needs&&!q.delivered} onClick={()=>change({needs:false,delivered:false})}>{uiText("全部")}</button><button className={q.needs?'is-active':''} aria-pressed={q.needs} onClick={()=>change({needs:true,delivered:false})}>{uiText("需我处理")}</button><button className={q.delivered?'is-active':''} aria-pressed={!!q.delivered} onClick={()=>change({needs:false,delivered:true})}>{uiText("有交付")}</button></div>
   <DailyBar ids={result?.rows.map(t=>t.task.item.id)??[]} path={round?path:mailPath({...q,selected:selectedId})} filter={signature} navigate={navigate} read={(selected,action)=>{
    const key=roundKey(action);
    navigate(mailPath({...q,selected})+(key?'&round='+encodeURIComponent(key):''));
   }} reader={reader}/>
  </header><div className="mail-thread-list" ref={list}>
   {box.failed&&<div role="alert" className="callout warning"><p>{uiText("信箱读取暂时失败，已有内容和选择保留，数量未重新核定。")}</p><button className="text-link" onClick={box.retry}>{uiText("重试信箱读取")}</button></div>}
   {result&&!result.complete&&<p className="callout warning">{uiText("部分协作元数据暂不可读；以下仅为已核实匹配项，未把未知算作零。")}</p>}
   {result?.rows.map(t=><ThreadRow key={t.task.item.id} thread={t} checked={checked.has(t.task.item.id)} active={selected?.task.item.id===t.task.item.id} onClick={()=>navigate(mailPath({...q,selected:t.task.item.id}))}/>)}
   {result&&!result.rows.length&&!box.failed&&<Empty title={result.complete?uiText("当前信箱没有匹配任务"):uiText("协作信息尚未核全")}>{result.complete?<>{q.needs?uiText('按本人可见的待处理事项筛选，负责人身份不决定是否列入。'):q.delivered?uiText('仅显示已登记交付的任务，发送要求不算交付。'):''}{uiText("可切换分类或撰写任务。独立任务无需先建立 Case。")}<button className="btn primary small" onClick={()=>form({mode:'create'})}>{uiText("撰写任务")}</button></>:<>{uiText("不能据此判断收件箱为空。")}<button className="text-link" onClick={box.retry}>{uiText("重试读取")}</button><button className="btn secondary small" onClick={()=>change({folder:'all',needs:false})}>{uiText("查看全部任务")}</button></>}</Empty>}
   {!box.data&&!box.failed&&<p role="status" className="card-body">{uiText("正在读取真实任务…")}</p>}
  </div></aside>
  <div className="mail-reading-pane" aria-label={uiText("任务阅读区")}>
   <div className="dw-host" ref={mount}/>
   {selectedId&&!selected?<div className="card-body"><p role="alert">{uiText("原任务暂不可读或不存在，保留原定位，未改选其他任务。")}</p><button className="btn secondary" onClick={box.retry}>{uiText("重试原任务")}</button><button className="text-link" onClick={()=>{setDefaultSelection(null);change({selected:''});}}>{uiText("返回列表")}</button></div>:selected?<><div className="mail-selection-note">{result&&!result.rows.some(t=>t.task.item.id===selectedId)&&uiText('所选任务已移出当前筛选，原阅读位置保留。')}</div><MailTaskReader key={selected.task.item.id} initial={selected.task} round={round} incoming={!!selected.daily?.delivery||!!round} stale={box.failed} navigate={navigate} form={form} onSaved={onChanged} back={()=>change({selected:''})}/></>:<Empty title={uiText("从任务信箱继续工作")}>{uiText("选择任务即可阅读说明书与准确往来，或直接撰写新任务。")}</Empty>}
  </div>
 </section>;
}
function ThreadRow({thread:t,active,onClick,checked}:{thread:MailThread;checked:boolean;active:boolean;onClick():void}){
 const item=t.task.item;
 return <button className={`mail-thread-item ${active?'is-selected':''}`} aria-pressed={active} data-task-id={item.id} onClick={onClick}><div className="mail-thread-top"><strong>{t.recipient??(['draft','ready'].includes(item.status)&&t.task.externalHistory==='never'?uiText('草稿 · 未指定收件方'):uiText('外部接收对象待核对'))}</strong><time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleDateString(locale(),{month:'numeric',day:'numeric'})}</time></div><h2>{item.name}</h2><p>{checked?uiText('已有本轮核对建议 · '):''}{(item.dueDate?uiText('期望 ')+item.dueDate+' · ':'')+(t.blocked?uiText('协作受阻，请核对原单'):t.waitingLocal?uiText('等待本人答复'):t.daily?.next||uiText('打开核对原任务'))}</p><footer><span>{t.task.parent.state==='none'?uiText('独立任务'):t.task.parent.state==='ready'?t.task.parent.item.name:uiText('原Case暂不可读')}</span><TaskStatus item={item} accepted={!!t.task.executor}/>{item.owner&&<span>{item.owner.name}</span>}{t.deliveries&&<span className="small muted">{t.deliveries.state==='ready'?`${t.deliveries.count}${uiText(" 份已接收交付")}`:uiText('交付数量暂不可得')}</span>}{t.acceptance&&<span className="small muted">{t.acceptance.state==='ready'?`${t.acceptance.reviewed}${uiText(" 份有验收记录 · ")}${t.acceptance.gaps}${uiText(" 条原要求缺口")}`:uiText('验收数量暂不可得')}</span>}{t.blocked&&<span className="badge">{uiText("受阻")}</span>}{t.waitingLocal&&<span className="badge">{uiText("待本地答复")}</span>}</footer></button>;
}
export function MailTaskReader({compact,initial,incoming,round,stale,navigate,form,onSaved,back}:{compact?:{fromCalendar?:boolean;returnToMore():void;directory:ManagementDirectory;read(id:string):void;children:TaskRoot[]};initial:TaskDetail;incoming:boolean;round:string;stale:boolean;navigate(path:string):void;form(r:TaskFormRequest):void;onSaved():void;back():void}){
 const [detail,setDetail]=useState(initial),[verified,setVerified]=useState<string|null>(null),[failed,setFailed]=useState(false),[epoch,setEpoch]=useState(0);
 const [remote,reread]=useState(0);
 useLinkChanges(!!compact,kind=>{if(kind==='work'||kind==='ready')reread(n=>n+1)});
 const [readBrief,setReadBrief]=useState<number|null>(null),[readHandoff,setReadHandoff]=useState<string|null>(null);
 const [localUpdate,record]=useState<{from:number;to:number}>();
 const correspondence=useRef<{item:TaskRoot;to:number}|null>(null);
 const item=detail.item,readKey=`${item.workspaceId}:${item.id}:${initial.item.revision}:${epoch}`;
 useEffect(()=>{
  const abort=new AbortController(),receipt=correspondence.current,before=receipt?.item;
  void api.detail(item.workspaceId,item.id,abort.signal).then(v=>{
   if(abort.signal.aborted)return;
   const next=v.item;
   if(next.revision<initial.item.revision)throw Error('Stale Task read');
   // A send registers one fact. A reply can register several facts and a delivery.
   // A later readback may include other windows' facts even if the text is identical.
   if(before&&receipt===correspondence.current&&next.revision===receipt.to&&v.externalHistory==='recorded'&&
      canonicalJson({...before,revision:next.revision,status:next.status,updatedAt:next.updatedAt})===canonicalJson(next)){
    record({from:before.revision,to:next.revision});
   }
   setDetail(old=>old.item.revision>next.revision?old:v);setVerified(readKey);setFailed(false);
  }).catch(()=>{if(!abort.signal.aborted)setFailed(true)}).finally(()=>{
   if(!abort.signal.aborted&&receipt===correspondence.current)correspondence.current=null;
  });
  return()=>abort.abort();
 },[readKey,remote]);
 const saved=(next:TaskRoot)=>{if(compact)record({from:item.revision,to:next.revision});setDetail(old=>({...old,item:next}));setEpoch(n=>n+1);onSaved();};
 const readonly=stale||failed||verified!==readKey;
 const b=useBrief(detail,readonly,saved,undefined,localUpdate),c=useCollaboration(item,readonly,saved);
 useEffect(()=>{if(remote)c.refresh()},[remote]);
 const closed=detail.parent.state==='ready'&&detail.parent.item.status==='closed';
 const recipient=c.view?.handoffs.find(h=>h.id===c.view?.currentHandoffId)??c.view?.handoffs.find(h=>h.id===c.view?.adoptedHandoffId)??c.view?.handoffs.at(-1);
 const canNew=!readonly&&(detail.parent.state==='none'||detail.parent.state==='ready'&&!closed)&&!['done','terminated'].includes(item.status);
 if(compact)return <TaskDesk registered={({from,to})=>{correspondence.current=from===item.revision?{item,to}:null}} checkingTask={!failed&&verified!==readKey} desk={compact} verifyingSave={!stale&&!failed&&localUpdate?.to===item.revision&&(verified!==readKey||!!b.view&&b.view.item.revision<item.revision||b.followingReceipt)} {...{detail,b,c,readonly,navigate,form,back,saved,incoming,canNew}} retry={()=>{setEpoch(n=>n+1);onSaved()}}/>;
 return <><header className="mail-reader-toolbar"><button className="text-link mail-back" onClick={back}><Icon name="back"/>{uiText("返回列表")}</button><button className="btn primary small" disabled={readonly} onClick={()=>document.getElementById('mail-correspondence')?.scrollIntoView({block:'start'})}><Icon name="send"/>{uiText("外发与往来")}</button><button className="btn secondary small" disabled={!b.canWrite} onClick={()=>{b.edit();requestAnimationFrame(()=>document.querySelector('.mail-document')?.scrollIntoView({block:'start'}));}}>{uiText("编辑说明书")}</button><AddToday id={item.id}/><AssistantEntry symbol={compact?uiText('梳理任务进展'):undefined} className="text-link" target={{kind:'task',object:item.id,version:item.revision}}>{compact?'✧':uiText('梳理任务进展')}</AssistantEntry><button className="text-link" onClick={()=>navigate(`/tasks/${item.id}`)}>{uiText("完整任务页 ↗")}</button></header>
  <div className={"mail-reader-content"+(incoming||["review","changes"].includes(item.status)?" dw-review":"")}>
   {failed&&<div className="callout warning" role="alert">{uiText("任务读取暂时失败，已有正文与原定位保留，新的写入已暂停。")}<button className="text-link" onClick={()=>setEpoch(n=>n+1)}>{uiText("重试任务读取")}</button></div>}
   <section className="card mail-envelope"><div className="mail-envelope-labels"><span className="code">{item.code}</span><TaskStatus item={item}/><span className="badge subtle">{uiLabel(({high:'高',normal:'普通',low:'低'})[item.priority])}{uiText("优先级")}</span></div><h2>{item.name}</h2><dl><dt>{uiText("创建人")}</dt><dd>{item.creator.name}</dd><dt>{uiText("收件方")}</dt><dd>{recipient?(activeExecutor(c.view)??recipient.recipient)+(recipient.state.send==='unrecorded'?uiText(' · 交接准备'):''):c.failed?uiText('暂不可得'):c.view?uiText('尚未指定 · 本地准备'):uiText('正在核对')}</dd><dt>{uiText("所属 Case")}</dt><dd>{detail.parent.state==='none'?uiText('独立任务'):detail.parent.state==='ready'?<button className="text-link" onClick={()=>navigate(`/cases/${detail.parent.state==='ready'?detail.parent.item.id:''}`)}>{detail.parent.item.name}</button>:uiText('原Case暂不可读')}</dd><dt>{uiText("期望收回")}</dt><dd>{item.dueDate??uiText('尚未设置')}<button className="text-link small" disabled={readonly} onClick={()=>form({mode:'edit',task:detail})}>{uiText("编辑任务信息")}</button></dd></dl></section>
   {c.view&&<div className="mail-version-line"><span>{uiText("当前保存 ")}{b.view?.current?`v${b.view.current.version}`:uiText('尚未建立')}</span><span>{uiText("准确已发出 ")}{c.view.handoffs.filter(h=>h.state.send==='sent').length?c.view.handoffs.filter(h=>h.state.send==='sent').map(h=><button key={h.id} className="text-link" onClick={()=>setReadHandoff(h.id)}>{uiText("交接 ")}{h.sequence} · v{h.briefVersion}</button>):uiText('尚未登记')}</span><span>{uiText("明确采用 ")}{c.view.adoptedHandoffId?`v${c.view.handoffs.find(h=>h.id===c.view?.adoptedHandoffId)?.briefVersion??uiText('待核对')}`:uiText('尚未登记')}</span></div>}
   <div className="mail-document"><BriefBody b={b} projectId={item.projectId} quietSavedDraft/><details className="card mail-versions"><summary>{uiText("当前保存版资料与准确版本历史")}</summary><BriefSidebar b={b} collaboration={c.view} collaborationFailed={c.failed} onReadHandoff={setReadHandoff}/></details></div>
   <section id="mail-correspondence" className="mail-correspondence" aria-label={uiText("在途回执与协作往来")}><CollaborationPanel c={c} b={b} canNew={canNew} onReadBrief={setReadBrief} onEditBrief={()=>{b.edit();requestAnimationFrame(()=>document.querySelector('.mail-document')?.scrollIntoView({block:'start'}));}}/></section>
   <DeliveryPanel key={round} mail round={round} onPrepare={d=>form({mode:'create',name:d.name,initialBody:d.body,reviewOf:{...d.source,expectedRevision:d.sourceRevision},...(item.caseId?{caseId:item.caseId}:{})})} task={item} collaboration={c.view} blocked={readonly||c.failed} saved={saved} refresh={()=>setEpoch(n=>n+1)}/><p className="mail-truth-note">{externalSummary(c.view,detail.externalHistory==='never')}{uiText("。交付可人工导入并保全，验收与传达分别记录。")}</p>
  </div>
  {readBrief!==null&&<BriefVersionReader workspaceId={item.workspaceId} id={item.id} number={readBrief} onClose={()=>setReadBrief(null)}/>}{readHandoff&&c.view&&<HandoffReader c={c} id={readHandoff} onClose={()=>setReadHandoff(null)}/>}
 </>;
}
