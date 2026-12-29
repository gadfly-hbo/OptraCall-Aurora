import {uiText,uiLabel} from './language.ts';
import {useContext} from 'react';
import {useRead as useLink,stillLinked,type LocalRecipients} from './personal-link.tsx';
import {Writing,WritingContext} from './six-writing.tsx';
import {MailBook} from './six-mail.tsx';
import {MailReview,discardMail,previewMail,submitMail} from './dispatch-mail.tsx';
import type {EmailPreview} from '../shared/dispatch.ts';
import {useEffect,useRef,useState} from 'react';
import {handoffReferenceKey,type HandoffSummary,type HandoffKind} from '../shared/collaboration-contracts.ts';
import type {ImportOrigin,PacketSummary,PacketOutput,PacketInput,RegisterPacket} from '../shared/dispatch.ts';
import {missingMailItems} from '../shared/agent-mail.ts';
import {handoffBody} from '../shared/handoff-body.ts';
import {useAccountBook} from './dispatch-accounts.tsx';
import {ContactDialog,useContacts} from './dispatch-contacts.tsx';
import type {BriefController} from './brief-state.ts';
import type {CollaborationController} from './collaboration-state.ts';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {materialRangeLabel,materialTitle,materialVersion} from './material-sources.tsx';
import {referenceLabel} from './brief-sources.tsx';
import {createManagementClient,managementValidation as valid,ManagementClientError} from './management-api.ts';
import {createCollaborationClient} from './collaboration-api.ts';
import {DispatchTabs,type DispatchTab} from './dispatch-tabs.tsx';
import {Dialog,Icon,errorText} from './ui.tsx';
import {announceLocalChange} from './local-change.ts';
import './dispatch-dialog.css';

const api=createManagementClient();
const collaboration=createCollaborationClient();
const path=(id:string)=>'/api/tasks/'+id+'/collaboration/';
const settings='/settings#mail-collaborators';
function message(error:unknown){
 if(error instanceof ManagementClientError){
  if(error.code==='MATERIAL_UNAVAILABLE')return '请检查必需文件、原件版本、文件名和大小，移除重名或不支持的文件后再试。';
  if(error.code==='HANDOFF_CONFLICT')return '交接或草稿已变化，请核对当前任务和原准备记录。';
  if(error.code==='OUTBOUND_BLOCKED')return '有内容不允许外发。请检查内部背景、私人路径及分享范围。';
  if(error.code==='OUTCOME_UNKNOWN')return '操作结果待核。请先核对原任务的准备与交接记录。';
  if(errorText[error.code])return errorText[error.code];
 }
 return '未能核对准确材料，请重新读取原任务。';
}
function scope(c:CollaborationController){
 const {item,revision}=c.view!;
 return {workspaceId:item.workspaceId,id:item.id,operationId:crypto.randomUUID(),expectedRevision:item.revision,expectedCollaborationRevision:revision};
}
function isSummary(x:unknown):x is PacketSummary{
 return valid.record(x)&&valid.id(x.id)&&valid.integer(x.version)&&valid.instant(x.preparedAt)&&(x.updateOf===undefined||valid.id(x.updateOf))&&
  ['copy','markdown','zip'].includes(String(x.format))&&Array.isArray(x.files)&&x.files.every(f=>valid.record(f)&&valid.id(f.id)&&valid.str(f.name));
}
function download(name:string,data:Blob){
 const url=URL.createObjectURL(data),link=document.createElement('a');
 link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function initialDraft(key:string,legacy:string,version:number){
 const blank={mode:'email' as DispatchTab,note:'',returnTo:''};
 try{
  const raw=sessionStorage.getItem(key);
  if(raw){
   const x=JSON.parse(raw);
   if(x.version===version&&['manual','email'].includes(x.mode)&&typeof x.note==='string'&&typeof x.returnTo==='string')return {...blank,mode:x.mode as DispatchTab,note:String(x.note),returnTo:String(x.returnTo)};
   return blank;
  }
  const tab=sessionStorage.getItem('aurora.collaboration.tab');
  if(!tab)return blank;
  const old=JSON.parse(localStorage.getItem(legacy.replace('{tab}',tab))??'null');
  if(old?.expectedBriefVersion===version&&typeof old.note==='string'&&['manual','copy','direct'].includes(old.localChannel)){
   return {...blank,mode:old.localChannel==='direct'?'email' as const:'manual' as const,note:old.note};
  }
 }catch{/* A corrupt draft cannot authorize or preselect anything. */}
 return blank;
}

export function usePackets(c:CollaborationController){
 const id=c.view?.item.id,rev=c.view?.revision;
 const [saved,set]=useState<{id:string;items:PacketSummary[];source:ImportOrigin|null}>(),[error,fail]=useState(false),[epoch,tick]=useState(0);
 useEffect(()=>{
  if(!id)return;
  const abort=new AbortController();
  void api.request(path(id)+'packets',(x):x is {items:PacketSummary[];source:ImportOrigin|null}=>valid.record(x)&&x.taskId===id&&Array.isArray(x.items)&&x.items.every(isSummary)&&
    (x.source===null||valid.record(x.source)&&valid.str(x.source.source)&&typeof x.source.code==='string'&&(x.source.version===null||valid.integer(x.source.version))&&
     Array.isArray(x.source.files)&&x.source.files.every(f=>valid.record(f)&&valid.id(f.id)&&valid.str(f.name))),undefined,abort.signal)
   .then(x=>{if(!abort.signal.aborted){set({id,items:x.items,source:x.source});fail(false);}})
   .catch(()=>{if(!abort.signal.aborted)fail(true);});
  return ()=>abort.abort();
 },[id,rev,epoch]);
 return {source:saved?.id===id?saved?.source:null,items:saved?.id===id?saved?.items??[]:[],error,refresh:()=>tick(n=>n+1)};
}
type History=ReturnType<typeof usePackets>;
export function RegisterDialog({c,history,onClose,onSaved,initial}:{initial?:string;onSaved?():void;c:CollaborationController;history:History;onClose():void}){
 const [selected,select]=useState(initial??history.items[0]?.id);
 const packet=history.items.find(p=>p.id===selected);
 const [files,pick]=useState(()=>packet?.format==='zip'?packet.files.map(f=>f.id):[]);
 const [feedback,include]=useState(false),[kind,choose]=useState<NonNullable<RegisterPacket['feedback']>['kind']|''>('');
 const [evidence,describe]=useState('');
 const original=packet?.updateOf?c.view?.handoffs.find(h=>h.id===packet.updateOf):undefined;
 const [entered,edit]=useState(''),[when,time]=useState(''),[busy,working]=useState(false),[error,fail]=useState('');
 const person=packet?.updateOf?original?.recipient??'':entered;
 const blocked=!packet||!person.trim()||busy||!c.canWrite||feedback&&(!kind||!evidence.trim());
 const locked=useRef(false);
 async function register(){
  if(!packet||blocked||locked.current)return;
  const date=when?new Date(when):new Date();
  if(!Number.isFinite(date.getTime())||date.getTime()>Date.now()||date.getTime()+60000<Date.parse(packet.preparedAt)){fail('请核对实际转交时间，不能早于准备时间或晚于现在。');return;}
  const {id,...input}:RegisterPacket={...scope(c),packetId:packet.id,files,recipient:person.trim(),occurredAt:date.toISOString(),
   ...(feedback&&kind?{feedback:{kind,evidence:evidence.trim()}}:{})};
  locked.current=true;working(true);fail('');
  try{
   await api.request(path(id)+'register',(x):x is {operationId:string}=>valid.record(x)&&x.contract==='aurora.collaboration-mutation/1'&&x.taskId===id&&x.operationId===input.operationId&&valid.record(x.handoff)&&x.handoff.id===packet.id,input);
   const next=await collaboration.view(input.workspaceId,id);
   c.acceptMarket(next);announceLocalChange(input.workspaceId);history.refresh();(onSaved??onClose)();
  }catch(e){fail(message(e)??'请核对原交接。');c.refresh();history.refresh();}
  finally{working(false);locked.current=false;}
 }
 return <Dialog title={uiText("登记交接")} className="dispatch-sheet" isolateCancel busy={busy} onClose={onClose}>
  <div className="dialog-body packet-body">
   <p className="packet-note">{uiText("请在实际转交后登记。")}</p>
   {packet?<><label className="packet-line"><span>{uiText("交接内容")}</span><select aria-label={uiText("交接内容")} value={selected} disabled={busy} onChange={e=>{
    const p=history.items.find(p=>p.id===e.target.value)!;select(p.id);include(false);choose('');describe('');edit('');time('');pick(p.format==='zip'?p.files.map(f=>f.id):[]);fail('');
   }}>{history.items.map(p=><option key={p.id} value={p.id}>{uiText("说明书 v")}{p.version} · {new Date(p.preparedAt).toLocaleString()} · {p.id.slice(0,8)}</option>)}</select></label>
   <div>{uiText("实际附带")}{!packet.files.length&&uiText('　无')}{packet.files.map(f=><label className="packet-file" key={f.id}><input type="checkbox" checked={files.includes(f.id)} disabled={busy} onChange={e=>pick(e.target.checked?[...files,f.id]:files.filter(id=>id!==f.id))}/>{f.name}</label>)}</div>
   {files.length<packet.files.length&&<small role="status">{uiText("还有 ")}{packet.files.length-files.length}{uiText(" 份未转交，将记录缺件。")}</small>}
   <label className="packet-line"><span>{uiText("实际交给谁")}</span><input placeholder={uiText("例如：自己 · Mac mini")} maxLength={200} value={person} readOnly={!!packet.updateOf} disabled={busy} onChange={e=>edit(e.target.value)}/></label>
   <label className="packet-line"><span>{uiText("转交时间")}</span><input type="datetime-local" value={when} disabled={busy} onChange={e=>time(e.target.value)}/>{!when&&<small>{uiText("刚刚")}</small>}</label>
   <label><input type="checkbox" checked={feedback} disabled={busy} onChange={e=>{include(e.target.checked);choose('');describe('');}}/>{uiText(" 同时登记收到的反馈")}</label>
   {feedback&&<>
    <label className="packet-line">{uiText("反馈类型")}<select aria-label={uiText("反馈类型")} value={kind} disabled={busy} onChange={e=>choose(e.target.value as typeof kind)}>
     <option value="">{uiText("根据原话选择")}</option><option value="received">{uiText("确认收到")}</option>
     {packet.updateOf?<option value="adopted">{uiText("明确采用 v")}{packet.version}</option>:<option value="accepted">{uiText("确认承接 v")}{packet.version}</option>}
     <option value="declined">{uiText("婉拒")}</option>
    </select></label>
    <label className="field">{uiText("实际反馈与来源")}<textarea rows={3} value={evidence} disabled={busy} maxLength={5000} onChange={e=>describe(e.target.value)}/></label>
   </>}
   </>:<p>{uiText("请回到原任务核对已登记的交接。")}</p>}
   {error&&<p role="alert">{uiLabel(error)}</p>}
  </div>
  <footer className="dialog-footer"><button className="btn primary" disabled={blocked} onClick={()=>void register()}>{uiText("确认登记")}</button></footer>
 </Dialog>;
}

export function DispatchDialog({c,b,original,kind,predecessor,history,onClose,onEditBrief,onSubmit}:{
 original?:import('../shared/dispatch.ts').EmailStatus;
 c:CollaborationController;b:BriefController;kind:HandoffKind;predecessor:HandoffSummary|null;
 history:History;onClose():void;onEditBrief():void;onSubmit(registered:boolean):void;
}){
 const v=c.view!,item=v.item,saved=b.view!.current!,version=saved.version;
 const key=['aurora.dispatch','draft',item.workspaceId,v.actor.id,item.id,kind,predecessor?.id??'first'].join('.');
 const compact=!!useContext(WritingContext),[settingsOpen,manage]=useState(false);

 const legacy=['aurora.collaboration',item.workspaceId,item.id,v.actor.id,'{tab}','prepare-'+kind+'-'+(predecessor?.id??'first'),'draft'].join('.');
 const [draft,change]=useState(()=>initialDraft(key,legacy,version));
 const book=useAccountBook(),directory=useContacts();
 const [sender,from]=useState(''),[adding,add]=useState(false);
 const available=book.data?.accounts.filter(a=>a.active)??[],account=original?available.find(a=>a.id===original.account&&a.email===original.from):available.find(a=>a.id===sender)??available.find(a=>a.primary)??available[0];
 const {state:links}=useLink<LocalRecipients>(compact&&!original&&draft.mode!=='manual'?'recipients':null,item.id);
 const local=links?.id===item.id?links.addresses:[];
 const recentKey=['aurora.dispatch.recipient',item.workspaceId,v.actor.id,item.caseId||item.id,account?.id].join('.');
 const suggested=useRef(false);
 const manual=draft.mode==='manual';
 const [to,address]=useState(original?.to??''),[picker,pick]=useState(false),[people,showPeople]=useState(false),[reply,showReply]=useState(!!draft.returnTo);
 const contacts=(directory.items??[]).filter(c=>c.enabled&&(!to||[c.name,c.email].some(x=>x.toLowerCase().includes(to.toLowerCase()))));
 const [localEpoch,bindLocal]=useState<string>();
 const [quick,selectQuick]=useState(false);
 function chooseRecipient(email:string){
  reset();bindLocal(local.includes(email)?links?.epochs[email]:undefined);address(email);selectQuick(true);
 }
 const [chosen,set]=useState<string[]>([]),[pending,mark]=useState<string[]>([]),[omit,confirm]=useState(false);
 const [error,fail]=useState(''),[status,note]=useState(''),[phase,working]=useState<'preview'|'commit'>(),[doc,read]=useState(''),[register,open]=useState(false);
 const [prepared,remember]=useState<string>();
 const latest=prepared?history.items.find(p=>p.id===prepared):history.items[0];
 const opener=useRef<HTMLElement|null>(null);
 const [review,reviewMail]=useState<EmailPreview>(),sending=useRef(false);
 const preview=useRef<{key:string;id:string}|null>(null);
 const abort=useRef<AbortController|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;abort.current?.abort();};},[]);
 const body=handoffBody(saved.body);
 const options=[...saved.references.map(r=>({key:handoffReferenceKey(r),name:referenceLabel(r),file:false})),
  ...(saved.materials??[]).map(m=>({key:m.key,name:[materialTitle(m),materialVersion(m.versionLabel),
   ...(m.reference.kind==='knowledge'?[knowledgeCode(m.reference.id),uiText(b.view?.knowledgeCategories?.[m.key]??'分类待核')]:[]),
   materialRangeLabel(m)].join(' · '),file:false})),
  ...c.uploads.map(f=>({key:f.id,name:f.name,file:true}))];
 const selected=options.filter(o=>chosen.includes(o.key)),fileCount=selected.filter(o=>o.file).length;
 const missing=missingMailItems(body.body,selected.filter(o=>o.file).map(o=>o.name),[
  ...saved.references.filter(r=>chosen.includes(handoffReferenceKey(r))).map(r=>r.kind==='input'?r.title:r.metadata.label),
  ...(saved.materials??[]).filter(m=>chosen.includes(m.key)).map(m=>m.title),
 ]);
 const busy=phase==='commit',locked=!!phase||c.busy,blocked=locked||missing.length>0||!c.canWrite||b.dirty||b.busy||b.readFailure||!!b.pending||!!body.removed.length&&!omit;
 function reset(){reviewMail(undefined);suggested.current=true;selectQuick(false);preview.current=null;set([]);mark([]);confirm(false);fail('');note('');showPeople(false);}
 function chooseMaterials(keys:string[]){
  if(keys.length===chosen.length&&keys.every(k=>chosen.includes(k)))return;
  reviewMail(undefined);preview.current=null;set(keys);confirm(false);fail('');note('');
 }
 function patch(update:Partial<typeof draft>){
  reviewMail(undefined);const next={...draft,...update};change(next);
  try{if(compact&&!next.note.trim()&&!next.returnTo.trim()){sessionStorage.removeItem(key);return}sessionStorage.setItem(key,JSON.stringify({...next,version}));}catch{fail('当前窗口无法保存草稿，请保留输入。');}
 }
 useEffect(()=>{
  if(!manual){preview.current=null;set([]);mark([]);confirm(false);read('');pick(false);}
 },[book.data?.revision]);
 useEffect(()=>{
  const refresh=()=>{book.refresh();directory.refresh();};
  window.addEventListener('focus',refresh);return ()=>window.removeEventListener('focus',refresh);
 },[]);
 useEffect(()=>{
  if(!review)return;
  return ()=>{if(!sending.current)discardMail(item.workspaceId,item.id,review);};
 },[review]);
 useEffect(()=>{if(!sending.current)reviewMail(undefined);},[book.data?.revision]);
 useEffect(()=>{
  if(suggested.current||!compact||manual||original||to||!account||available.length!==1||blocked||draft.note||chosen.length||kind!=='initial')return;
  let email;
  try{email=sessionStorage.getItem(recentKey)}catch{return}
  if(email?.startsWith('local:')){
   const target=email.slice(6);
   if(local.includes(target))chooseRecipient(target);
  }else if(email&&contacts.some(c=>c.email===email))chooseRecipient(email);
 },[links,directory.items,recentKey,blocked,manual,to]);
 useEffect(()=>{
  if(!quick||manual||!to||!account||blocked||book.failure)return;
  selectQuick(false);
  void build('markdown');
 },[quick,manual,to,account?.id,blocked,book.failure]);
 async function send(){
  if(!review||sending.current||blocked)return;
  sending.current=true;working('commit');fail('');
  try{
   if(localEpoch){
    const valid=await stillLinked(item.id,to,localEpoch);
    if(!alive.current)return;
    if(!valid){discardMail(item.workspaceId,item.id,review);throw Error('预览已失效，请重新核对。')}
   }
   const result=await submitMail(item.workspaceId,item.id,review);
   if(!alive.current)return;
   if(result.state==='accepted'&&result.registered)try{
    sessionStorage.removeItem(key);
    if(!original&&compact&&result.to===to&&result.from===account?.email)sessionStorage.setItem(recentKey,localEpoch?'local:'+to:to);
   }catch{/* Draft storage may be unavailable. */}
   onSubmit(result.state==='accepted'&&result.registered);onClose();announceLocalChange(item.workspaceId);c.refresh();history.refresh();
  }catch(e){
   if(!alive.current)return;
   reviewMail(undefined);preview.current=null;
   fail(e instanceof ManagementClientError?'请先核对原投递记录，切勿重复提交。':e instanceof Error?e.message:'请重新核对。');
   onSubmit(false);c.refresh();
  }finally{if(alive.current)working(undefined);sending.current=false;}
 }
 function switchMode(mode:DispatchTab){reset();bindLocal(undefined);address(original?.to??'');from('');patch({mode});}
 async function build(format:PacketInput['format'],viewOnly=false){
  if(abort.current||blocked)return;
  opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const active=new AbortController();abort.current=active;working(viewOnly?'preview':'commit');fail('');note('');
  const {id,...input}:PacketInput={...scope(c),kind,predecessorId:predecessor?.id??null,expectedBriefVersion:version,
   referenceKeys:selected.filter(o=>!o.file).map(o=>o.key),contentIds:selected.filter(o=>o.file).map(o=>o.key),
   format,note:manual?'':draft.note,returnTo:manual?draft.returnTo.trim():'',omitBackground:omit};
  const fingerprint=JSON.stringify({...input,operationId:null,format:null,mode:draft.mode,to,sender:account?.id});
  if(preview.current?.key===fingerprint)input.operationId=preview.current.id;
  let text='';
  try{
   if(!manual&&!viewOnly){
    if(!account||!book.data||!to.trim())return;
    const result=await previewMail({...(localEpoch?{localEpoch}:{}),packet:{id,...input},to:to.trim(),account:account.id,accountRevision:book.data.revision},active.signal);
    if(alive.current&&!active.signal.aborted)reviewMail(result);
    return;
   }
   const output=await api.request(path(id)+(viewOnly?(manual?'document':'mail-document'):'packets'),(x):x is PacketOutput=>valid.record(x)&&x.operationId===input.operationId&&
    typeof x.text==='string'&&!!x.text&&Array.isArray(x.warnings)&&x.warnings.every(valid.str)&&(format!=='zip'||typeof x.zip==='string'),input,active.signal);
   if(active.signal.aborted||!alive.current)return;
   text=output.text;
   if(viewOnly){preview.current={key:fingerprint,id:input.operationId};read(text);return;}
   preview.current=null;remember(output.operationId);
   history.refresh();
   if(format==='copy'){
    await navigator.clipboard.writeText(text);
    note(fileCount?'已复制文字，还有 '+fileCount+' 份文件未转交。':'已复制说明书。');
   }else{
    if(format==='markdown')download('任务说明书 v'+version+'.md',new Blob([text],{type:'text/markdown;charset=utf-8'}));
    else download('交接包 v'+version+'.zip',new Blob([Uint8Array.from(atob(output.zip!),c=>c.charCodeAt(0))],{type:'application/zip'}));
    note('已发起下载，请核对保存结果。');
   }
  }catch(e){
   if(!alive.current)return;
   if(text&&format==='copy'){read(text);fail('复制失败，可手动复制下方文字。');}
   else fail(!manual&&e instanceof Error&&!(e instanceof ManagementClientError)?e.message:message(e)??'请重新核对选材。');
   history.refresh();
  }finally{if(alive.current)working(undefined);abort.current=null;}
 }
 const inline=compact&&review;
 return <Dialog title={inline?uiText("邮件预览"):uiText("外发任务")} busy={busy} extra={compact&&!manual?<Writing disabled={locked} fields={[[ '附言',draft.note,text=>{
  if(text.length>5000){fail('附言最多 5000 字，请缩短后再采用。');return}
  patch({note:text})
 }]]}/>:undefined} className="dispatch-sheet dispatch-compose" onClose={onClose} isolateCancel>
  <div className="dialog-body packet-body">
   <DispatchTabs active={draft.mode} choose={switchMode} disabled={locked}/>
   {compact?<>{!manual&&<div className="sx-to">
    <label>{uiText("收件人")}<input type="text" autoComplete="off" readOnly={!!original} placeholder={uiText("姓名或一个完整邮箱地址")} value={to} disabled={locked} onChange={e=>{reset();bindLocal(undefined);address(e.target.value);showPeople(true)}}/></label>
    {!original&&!locked&&!to&&local.map(email=><button className="sx-option" key={email} onClick={()=>chooseRecipient(email)}>{uiText("本机 WorkBuddy")} · {email}</button>)}
    {!original&&!to&&<small>{uiText("其他设备、协作人或普通邮箱可直接输入地址")}</small>}
    {!original&&!locked&&(people||!to)&&contacts.filter(person=>!local.includes(person.email)).slice(0,5).map(person=><button className="sx-option" key={person.key} onClick={()=>chooseRecipient(person.email)}>{person.name} · {person.email}</button>)}
    {account&&!original&&<label>{uiText("发件邮箱")}<select disabled={locked} value={account.id} onChange={e=>{reset();from(e.target.value)}}>
     {available.map(a=><option key={a.id} value={a.id}>{a.provider==='qq'?uiText('QQ 邮箱'):'Gmail'} · {a.email}</option>)}</select></label>}
    {directory.error&&<small>{uiText("联系人暂不可读，可手填地址")}</small>}
   </div>}</>:
   !manual&&<div>
    <div className="packet-line"><span>{uiText("发件人")}</span>{book.failure?<button className="text-link" onClick={book.refresh}>{uiText("重新读取邮箱")}</button>:!book.data?uiText('正在读取…'):account?
     <select aria-label={uiText("发件邮箱")} title={account.email} disabled={locked} value={account.id} onChange={e=>{reset();from(e.target.value);}}>{available.map(a=><option key={a.id} value={a.id}>{a.email} · {a.provider==='qq'?uiText('QQ 邮箱'):'Gmail'}{a.primary?uiText('（默认）'):''}</option>)}</select>:
     <a className="text-link" href={settings} target="_blank" rel="noreferrer">{uiText("＋ 绑定邮箱")}</a>}</div>
    <div className="packet-line"><label htmlFor="packet-address">{uiText("收件人")}</label><input id="packet-address" type="email" autoComplete="off" placeholder={uiText("输入邮箱或选联系人")} value={to} disabled={locked} onChange={e=>{reset();bindLocal(undefined);address(e.target.value);}}/>
     <button className="text-link packet-action" onClick={()=>showPeople(!people)}><Icon name="person" size={14}/>{uiText("联系人")}</button></div>
    {people&&<div>{contacts.map(person=><button key={person.key} className="packet-file text-link" onClick={()=>{reset();bindLocal(undefined);address(person.email);}}>{person.name} · {person.email}</button>)}
     {directory.error?<p role="alert">{uiText("联系人暂不可读")}</p>:<button className="text-link" onClick={()=>add(true)}>{uiText("＋ 新建联系人")}</button>}</div>}
   </div>}
   {compact?<><div className="sx-require">
    <small>{uiText("工作要求 V")}{version}{item.dueDate?' · '+item.dueDate:''}</small><div>{inline?inline.subject:item.name}</div>
    {inline?<><pre className="packet-text">{inline.text}</pre>
     {inline.files.map(f=><div className="packet-file" key={f.name}><Icon name="file"/><span>{f.name}</span><small>{f.size}{uiText(" 字节")}</small></div>)}
     {inline.warnings.map(w=><p className="callout warning" key={w}>{w}</p>)}</>:<p>{body.body.slice(0,320)}{body.body.length>320?'…':''}</p>}
    <button className="text-link" disabled={blocked} onClick={()=>inline?read(inline.document):void build('markdown',true)}>{manual?uiText('查看对外全文'):uiText('查看全文')}</button></div>
    {b.dirty&&<p role="alert">{uiText("先保存本人稿，再交接。 ")}<button className="text-link" onClick={()=>{onClose();onEditBrief()}}>{uiText("返回编辑")}</button></p>}
    {!!body.removed.length&&<label><input type="checkbox" checked={omit} disabled={locked} onChange={e=>{reviewMail(undefined);confirm(e.target.checked)}}/>{uiText(" 确认排除 ")}{body.removed.length}{uiText(" 段内部背景")}</label>}
    {!!missing.length&&<p role="alert">{uiText("缺少必需材料 · ")}{missing.map(m=>m.name||'未命名项').join('、')}</p>}
    <details open={!!missing.length||!!draft.note||!!selected.length}><summary>{manual?uiText('材料与回传'):uiText('附言与材料')}</summary>
     {manual?<input type="email" aria-label={uiText("回传邮箱")} placeholder={uiText("回传邮箱（选填）")} value={draft.returnTo} disabled={locked} onChange={e=>{reset();patch({returnTo:e.target.value})}}/>:
      <><textarea rows={3} disabled={locked} aria-label={uiText("附言")} placeholder={uiText("选填")} maxLength={5000} value={draft.note} onChange={e=>{patch({note:e.target.value})}}/>
      </>}
     <button className="text-link" disabled={locked} onClick={()=>{mark(chosen);pick(true)}}>＋ {selected.length?uiText('调整材料'):uiText('添加材料')}</button>
     {selected.map(o=><div className="packet-file" key={o.key}><span>{o.name}</span>{o.file&&<a href={'/api/contents/'+o.key+'/bytes'} download={o.name}>{uiText("核对原件")}</a>}
      <button className="text-link" disabled={locked} onClick={()=>chooseMaterials(chosen.filter(k=>k!==o.key))}>{uiText("移除")}</button></div>)}
    </details>
    {manual?<><details><summary>{uiText("其他格式")}</summary>
     <button className="sx-option" disabled={blocked} onClick={()=>void build('markdown')}>{uiText("仅下载说明书")}</button>
     <button className="sx-option" disabled={blocked} onClick={()=>void build('zip')}>{uiText("导出交接包")}</button></details>
     {latest&&!history.error&&<p>{uiText("已准备 V")}{latest.version}{uiText("，未登记转交。 ")}<button className="text-link" disabled={locked} onClick={()=>open(true)}>{uiText("登记交接")}</button></p>}
     {history.error&&<button onClick={history.refresh}>{uiText("重读准备记录")}</button>}</>:
     book.failure?<button onClick={book.refresh}>{uiText("重新读取邮箱")}</button>:!book.data?<small>{uiText("正在读取…")}</small>:!account?
     <button className="text-link" onClick={()=>manage(true)}>{uiText("连接邮箱，或切换人工交接")}</button>:
     original?<small>{uiText("原邮箱 · ")}{account.email}</small>:<button className="text-link" onClick={()=>manage(true)}>{uiText("邮箱与联系人")}</button>}
     {settingsOpen&&<MailBook w={item.workspaceId} close={()=>{manage(false);book.refresh();directory.refresh()}}/>}
    </>:
    <>
   <div className="packet-brief"><div className="packet-row"><strong>{item.name}</strong><small>v{version}</small></div>
    <div>{body.body.slice(0,100)}{body.body.length>100?uiText('…（节选）'):''}</div>
    <div className="small muted">{manual?draft.returnTo?uiText('回传至 ')+draft.returnTo:uiText('请通过原转交渠道反馈。'):uiText('收件人直接回复原邮件即可。')}</div></div>
   {!manual&&book.data&&!book.failure&&!account&&<p className="packet-note"><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v2"/></svg>{uiText("尚未绑定邮箱。也可以直接使用人工交接。")}</p>}
   {b.dirty&&<p role="alert">{uiText("请先保存说明书修改。")}<button className="text-link" onClick={()=>{onClose();onEditBrief();}}>{uiText("返回编辑")}</button></p>}
   {!!body.removed.length&&<label><input type="checkbox" checked={omit} disabled={locked} onChange={e=>{reviewMail(undefined);confirm(e.target.checked)}}/>{uiText(" 确认排除 ")}{body.removed.length}{uiText(" 段内部背景")}</label>}
   <div><div className="packet-row"><strong>{manual?uiText('交接材料'):uiText('随信材料')}</strong><button className="text-link" disabled={locked} onClick={()=>{mark(chosen);pick(true);}}>＋ {selected.length?uiText('调整材料'):uiText('添加材料')}</button></div>
    <div className="packet-file"><Icon name="file"/><span>{uiText("任务说明书 v")}{version}.md</span><small>{uiText("自动附上")}</small><button className="text-link" disabled={blocked} onClick={()=>void build('markdown',true)}>{uiText("查看")}</button></div>
    {!!missing.length&&<p className="callout warning" role="alert">{uiText("请添加必需材料或修正说明书中的名称。缺少 ")}{missing.map(m=>m.name||'未命名项').join('、')}</p>}
    {selected.map(o=><div key={o.key} className="packet-file"><span>{o.name}</span>{o.file&&<a className="text-link" href={'/api/contents/'+o.key+'/bytes'} download={o.name}>{uiText("核对原件")}</a>}<button className="text-link" disabled={locked} onClick={()=>chooseMaterials(chosen.filter(k=>k!==o.key))}>{uiText("移除")}</button></div>)}
   </div>
   {manual?<><div className="packet-row"><button className="text-link" disabled={locked} onClick={()=>showReply(!reply)}>{uiText("指定回传邮箱")}</button>
    <button className="text-link packet-action" disabled={blocked} onClick={()=>void build('markdown')}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5"/></svg>{uiText("仅下载说明书")}</button></div>
    {reply&&<input aria-label={uiText("回传邮箱")} type="email" placeholder={uiText("输入回传邮箱")} value={draft.returnTo} disabled={locked} onChange={e=>{reset();patch({returnTo:e.target.value});}}/>}
    {latest&&!history.error&&<p className="packet-note">{uiText("已准备 v")}{latest.version}{uiText("，尚未登记转交。 ")}<button className="text-link" disabled={locked} onClick={()=>open(true)}>{uiText("登记交接")}</button></p>}
   </>:<details className="packet-message" open={!!draft.note}><summary>{uiText("补充留言（选填）")}</summary><textarea rows={2} aria-label={uiText("补充留言")} value={draft.note} maxLength={5000} onChange={e=>patch({note:e.target.value})}/></details>}
   </>}
   {status&&<p role="status">{uiLabel(status)}</p>}{(error||c.failure)&&<p role="alert" className="callout warning">{uiLabel(error)||errorText[c.failure!]}</p>}
  </div>
  <footer className="dialog-footer">
   {inline?<><button className="text-link" disabled={busy} onClick={()=>reviewMail(undefined)}>{uiText("返回修改")}</button>
    <button className="btn primary" disabled={blocked} onClick={()=>void send()}>{busy?uiText('正在提交…'):uiText('确认发送')}</button></>:compact?<><button className="text-link" disabled={busy} onClick={onClose}>{uiText("取消")}</button>
    {manual?<><small>{fileCount?uiText('另交 ')+fileCount+uiText(' 个文件'):''}</small><button className="btn primary" disabled={blocked} onClick={()=>void build('copy')}>{uiText("复制全文")}</button></>:
    <button className="btn primary" disabled={blocked||!account||book.failure||!to.trim()} onClick={()=>void build('markdown')}>{uiText("预览邮件")}</button>}</>:
   manual?<><span className="small muted">{fileCount?uiText('复制只带文字，文件请用交接包'):uiText('实际转交后再登记')}</span>
    <button className={'btn '+(fileCount?'primary':'secondary')} disabled={blocked} onClick={()=>void build('zip')}><Icon name="archive"/>{uiText("导出交接包")}</button>
    <button className={'btn '+(fileCount?'secondary':'primary')} disabled={blocked} onClick={()=>void build('copy')}><Icon name="copy"/>{uiText("复制说明书")}</button></>:
    <><a className="text-link" href={settings} target="_blank" rel="noreferrer">{uiText("管理邮箱")}</a><button className="btn primary" disabled={blocked||!account||book.failure||!to.trim()} onClick={()=>void build('markdown')}><Icon name="mail"/>{uiText("预览邮件")}</button></>}
  </footer>
  {review&&!compact&&<MailReview opener={opener.current} value={review} busy={busy} close={()=>{reviewMail(undefined);preview.current=null;}} submit={()=>void send()}/>}
  {doc&&<Dialog opener={opener.current} title={uiText("任务说明书")} className="dispatch-sheet" isolateCancel onClose={()=>read('')}><div className="dialog-body">{error&&<p role="alert">{uiLabel(error)}</p>}<pre className="packet-text">{doc}</pre></div><footer className="dialog-footer"><button className="btn secondary" onClick={()=>read('')}>{uiText("返回")}</button></footer></Dialog>}
  {picker&&<Dialog title={uiText("添加材料")} className="dispatch-sheet" isolateCancel onClose={()=>{c.cancelUpload();pick(false);}}>
   <div className="dialog-body packet-body">
    {options.map(o=><label className="packet-file" key={o.key}><input type="checkbox" checked={pending.includes(o.key)} onChange={e=>mark(e.target.checked?[...pending,o.key]:pending.filter(k=>k!==o.key))}/>{o.name}</label>)}
    <label className="field">{uiText("添加本地文件")}<input type="file" disabled={c.busy} onChange={async e=>{
     const file=e.target.files?.[0];if(!file)return;
     e.target.value='';const added=await c.upload(file);if(added&&alive.current)mark(prev=>[...prev,added.id]);
    }}/></label>
    {c.failure&&<p role="alert">{uiLabel(errorText[c.failure])}</p>}
   </div><footer className="dialog-footer"><button className="btn primary" disabled={c.busy} onClick={()=>{chooseMaterials(pending);pick(false);}}>{uiText("确定")}</button></footer>
  </Dialog>}
  {adding&&<ContactDialog workspace={item.workspaceId} onClose={()=>add(false)} onSaved={person=>{reset();bindLocal(undefined);address(person.email);add(false);directory.refresh();}}/>}
  {register&&latest&&<RegisterDialog initial={latest.id} c={c} history={history} onClose={()=>open(false)} onSaved={onClose}/>}
 </Dialog>;
}
