import {uiText,uiLabel,locale} from './language.ts';
import {MailAccounts} from './dispatch-accounts.tsx';
import {AssistanceSettings} from './assistant-policy.tsx';
import {Contacts} from './dispatch-contacts.tsx';
import {WorkspaceBackup,HistoryBoundary} from './workspace-backup.tsx';
import {Card,Row} from './settings-card.tsx';
import {CloudSettings} from './cloud-settings.tsx';
import {ModelSettings} from './model-settings.tsx';
import {SemanticStatus} from './semantic-search.tsx';
import {useEffect,useRef,useState} from 'react';
import type {LocalSettings,LocalValues,SaveSettings} from '../shared/local-settings.ts';
import {checkSettings,readSettings,validInput} from './local-settings-api.ts';
import type {Theme} from './device-preferences.ts';
import {Icon} from './ui.tsx';

const sections=['AI 辅助','外部协作','知识云连接','本地数据'] as const;
const icons=['sparkle','send','globe','archive','send'] as const;
type Fields={changedAssistant:boolean;changedRecipient:boolean;changedChannel:boolean};
type Pending=SaveSettings&Fields;
function changes(values:LocalValues,base:LocalSettings):Fields{
 return {changedAssistant:values.assistant!==base.assistant,changedRecipient:values.recipient!==base.recipient,changedChannel:values.channel!==base.channel};
}
function restore(x:LocalValues&Fields,base:LocalValues):LocalValues{
 return {assistant:x.changedAssistant?x.assistant:base.assistant,recipient:x.changedRecipient?x.recipient:base.recipient,channel:x.changedChannel?x.channel:base.channel};
}
function requestOf(x:Pending):SaveSettings{
 const {workspaceId,actorId,operationId,expectedRevision,assistant,recipient,channel}=x;
 return {workspaceId,actorId,operationId,expectedRevision,assistant,recipient,channel};
}
const channels={manual:'人工交接',copy:'复制任务说明书 / 本地导出',directed:'GitHub 任务市场 · 定向安排',open:'GitHub 任务市场 · 开放领取'};
const date=(s:string)=>new Intl.DateTimeFormat(locale(),{dateStyle:'long',timeStyle:'long'}).format(new Date(s));
type Props={sheet?:{close():void;back():void};initialSection?:number;workspace:{id:string;name:string};actor:{id:string;name:string};theme:Theme;appearance():void};
function exportText(values:LocalValues){
 const text=['当前偏好输入 · 仅供本人留存','旧版偏好：'+values.assistant,'默认协作者提示：'+values.recipient,'更多方式偏好：'+channels[values.channel]].join('\n');
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='本地偏好输入.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function SettingsPage({sheet,workspace,actor,theme,appearance,initialSection}:Props){
 const w=workspace.id,a=actor.id,key='aurora.settings.'+w+'.'+a;
 const [section,select]=useState(initialSection??(location.hash==='#mail-collaborators'?1:0)),[base,setBase]=useState<LocalSettings|null>(null);
 const [draft,edit]=useState<LocalValues>({assistant:'',recipient:'',channel:'copy'});
 const [error,fail]=useState(''),[busy,working]=useState(false),[pending,track]=useState<Pending|null>(null);
 const [conflict,compare]=useState<LocalSettings|null>(null),[reload,retry]=useState(0),[missing,setMissing]=useState(false);
 const [storageError,setStorageError]=useState(false);
 const prefix=key+'.pending.';
 // Navigation leaves the operation on disk for explicit reconciliation by the next page.
 const active=useRef(false),unwritten=useRef(false);
 const [rereading,setRereading]=useState(false);
 useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
 function original(){
  for(const k of Object.keys(localStorage)){
   if(!k.startsWith(prefix))continue;
   const x:Pending=JSON.parse(localStorage.getItem(k)??'null');
   if(!x||Object.keys(x).length!==10||![x.changedAssistant,x.changedRecipient,x.changedChannel].every(v=>typeof v==='boolean')||
     !validInput(requestOf(x),w,a)||k!==prefix+x.operationId)throw Error();
   return x;
  }
  return null;
 }
 useEffect(()=>{
  const ctl=new AbortController();
  void readSettings(w,a,ctl.signal).then(value=>{
   if(ctl.signal.aborted)return;
   setBase(value);edit(value);fail('');compare(null);
   try{
    setStorageError(false);
    const input=original();
    track(input);
    const recovered=input?restore(input,value):value;
    edit(recovered);
    const raw=sessionStorage.getItem(key+'.draft');
    if(raw){
     const x=JSON.parse(raw);
     if(!x||typeof x.assistant!=='string'||x.assistant.length>80||typeof x.recipient!=='string'||x.recipient.length>200||
       typeof x.channel!=='string'||!Object.hasOwn(channels,x.channel)||!Number.isSafeInteger(x.revision))throw Error();
     // Other windows can have unrelated unsaved edits. Layer only their explicitly edited fields.
     edit(restore(x,recovered));
     if(!input&&x.revision!==value.revision)compare(value);
    }
   }catch{setStorageError(true);}
  }).catch(()=>{if(!ctl.signal.aborted)fail('暂时读不到本地偏好，未用默认值覆盖。');})
    .finally(()=>{if(!ctl.signal.aborted)setRereading(false);});
  return ()=>ctl.abort();
 },[w,a,reload]);
 function remember(next:LocalValues,current:LocalSettings){
  edit(next);
  try{
   if(next.assistant===current.assistant&&next.recipient===current.recipient&&next.channel===current.channel)sessionStorage.removeItem(key+'.draft');
   else sessionStorage.setItem(key+'.draft',JSON.stringify({assistant:next.assistant,recipient:next.recipient,channel:next.channel,revision:current.revision,
     ...changes(next,current)}));
   unwritten.current=false;
   return true;
  }catch{unwritten.current=true;setStorageError(true);return false;}
 }
 function discardLegacy(next:LocalValues){
  if(!base||busy||pending||conflict||storageError)return;
  if(!remember(next,base)){
   // Failed removal leaves the original visible and exportable.
   edit(draft);unwritten.current=false;
  }
 }
 function recoverStorage(){
  if(rereading||busy)return;
  if(unwritten.current&&base&&!remember(draft,base))return;
  setRereading(true);retry(n=>n+1);
 }
 function release(input:SaveSettings){
  try{
   localStorage.removeItem(prefix+input.operationId);
   const other=original();track(other);setMissing(false);
   if(other)retry(n=>n+1);
  }
  catch{setStorageError(true);}
 }
 // Personal channel preferences have retired. Only check the old operation.
 async function checkOriginal(){
  if(!base||busy||!pending||conflict)return;
  const input=requestOf(pending);
  working(true);fail('');setMissing(false);
  try{
   const result=await checkSettings(input);
   if(!active.current)return;
   if(!result){setMissing(true);return;}
   const current=await readSettings(w,a);
   if(!active.current)return;
   const next={assistant:draft.assistant.trim()===result.assistant?current.assistant:draft.assistant,
    recipient:draft.recipient.trim()===result.recipient?current.recipient:draft.recipient,channel:draft.channel===result.channel?current.channel:draft.channel};
   setBase(current);
   if(!remember(next,current))return;
   release(input);
   if(current.revision!==result.revision)fail('原操作已经保存，此后又有更新。当前显示最新保存值和保留的输入。');
  }catch{
   if(active.current)fail('保存结果待核对。请恢复连接后核对原操作。');
  }finally{if(active.current)working(false);}
 }
 const disabled=rereading||busy||!!pending||!base;
 const dirty=base&&(draft.recipient!==base.recipient||draft.channel!==base.channel);
 const locked=disabled||!!conflict||storageError;
 const recovery=(error||pending||conflict||storageError)&&<div className="callout warning ol-recovery" role="alert">
  {error&&<p>{uiLabel(error)}</p>}
  {!base&&error&&<button className="text-link" onClick={()=>retry(n=>n+1)}>{uiText("重试读取")}</button>}
  {storageError&&<p>{uiText("当前标签页的偏好草稿或待核记录不可用。当前输入可导出。恢复浏览器存储后重试。")}<button className="text-link" disabled={rereading||busy} onClick={recoverStorage}>{uiText("重新读取本地偏好")}</button></p>}
  {conflict&&<><p>{uiText("已保存偏好与原稿的基准不同。请核对最新内容后继续。协作者提示为「")}{conflict.recipient||uiText('空')}{uiText("」，交接方式为「")}{uiLabel(channels[conflict.channel])}」。</p>
   <button className="text-link" onClick={()=>{
    if(!base)return;
    const next=restore({...draft,...changes(draft,base)},conflict);
    setBase(conflict);remember(next,conflict);compare(null);fail('');
   }}>{uiText("保留旧版输入")}</button>
   <button className="text-link" onClick={()=>{setBase(conflict);remember(conflict,conflict);compare(null);fail('');}}>{uiText("放弃输入并采用最新值")}</button></>}
  {pending&&!busy&&<><p>{uiText("原偏好保存待核对 · 协作者「")}{pending.recipient||uiText('空')}」 · {uiLabel(channels[pending.channel])}</p>
   <button className="text-link" onClick={()=>exportText(pending)}>{uiText("导出原操作输入")}</button>
   <button className="text-link" onClick={()=>void checkOriginal()}>{uiText("核对原保存结果")}</button>
   {missing&&<p>{uiText("暂未找到原回执。旧偏好已停用，保留原操作供核对。")}</p>}</>}
  {base&&!busy&&<button className="text-link" onClick={()=>exportText(draft)}>{uiText("导出当前输入")}</button>}
 </div>;
 if(sheet)return <WorkspaceBackup w={w} a={a} blocked={disabled||!!storageError||!!conflict||!!(base&&Object.values(changes(draft,base)).some(Boolean))}
  sheet={{...sheet,name:workspace.name,actor:actor.name,recovery,diagnostics:<>
   <p>{uiText("本机目录 · aurora.sqlite 保存业务关系，contents 存放已接收原件。")}</p>
   <p>{uiText("个人偏好 · ")}{base?.savedAt?date(base.savedAt):base?uiText('尚未保存'):uiText('待核对')}</p>
   <SemanticStatus workspaceId={w}/></>}}/>;
 return <section className="ol-page">
  <header><p className="eyebrow">WORKSPACE SETTINGS</p><h1>{uiText("设置")}</h1><p>{uiText("配置辅助环境、外部协作与知识云连接，管理本地资料。")}</p></header>
  <div className="ol-layout"><nav aria-label={uiText("设置分区")}>{sections.map((name,n)=><button key={name} aria-current={section===n?'page':undefined} onClick={()=>select(n)}><Icon name={icons[n]!}/>{uiText(name)}</button>)}</nav>
   <div className="ol-body">{recovery}
   {base&&draft.assistant!==base.assistant&&<div className="callout">{uiText("旧版偏好输入 · ")}{draft.assistant||uiText('空白')}{uiText("。此项已停用，不随协作偏好提交。")}<button className="text-link" onClick={()=>exportText(draft)}>{uiText("导出旧版输入")}</button>
    <button className="text-link" disabled={locked} onClick={()=>discardLegacy({...draft,assistant:base.assistant})}>{uiText("放弃旧版输入")}</button></div>}
   {!base&&!error&&<p role="status">{uiText("正在读取本地偏好…")}</p>}
   {section===0&&<>
    <AssistanceSettings w={w} a={a}/>
    <Card title={uiText("管理辅助配置")} intro={uiText("个人默认配置用于下一次请求，在途请求保留原配置。")}>
     {base&&<ModelSettings w={w} a={a}/>}
     <p>{uiText("模型只用于业务中的智能操作。未配置时仍可手工办理。")}</p>
    </Card></>}
   {section===1&&<>
    <MailAccounts key={w+a} workspace={w}/>
    <Contacts workspace={w}/>
    {dirty&&<div className="callout">{uiText("旧版协作偏好已停用，未保存的输入仍保留。")}<button className="text-link" onClick={()=>exportText(draft)}>{uiText("导出旧版输入")}</button>
     <button className="text-link" disabled={locked} onClick={()=>discardLegacy({...draft,recipient:base.recipient,channel:base.channel})}>{uiText("放弃旧版协作输入")}</button></div>}
   </>}
   {section===2&&<CloudSettings key={w+a} w={w} a={a}/>}
   {section===3&&<>
    <Card title={uiText("本地保存与范围")} intro={uiText('当前工作空间 · ')+workspace.name}>
     <p>{uiText("本地语义索引只用于当前工作空间。重建不发布知识，也不授予云端读取权。")}</p><SemanticStatus key={workspace.id} workspaceId={workspace.id}/>
     <Row name={uiText("本机应用数据目录")} text={uiText("业务记录、准确版本和关系保存在本机 aurora.sqlite，已接收的原件由本机 contents 文件目录管理。")} state="本地存储"/>
     <Row name={uiText("个人偏好")} text={base?.savedAt?uiText('最近成功保存偏好 · ')+date(base.savedAt):base?uiText('尚未保存个人偏好'):uiText('保存时间待核对')} state={pending?'结果待核对':base?'本空间本人':'暂不可读'}/>
     <Row name={uiText("设备外观")} text={uiText('当前主题 · ')+uiLabel(({system:'跟随系统',light:'浅色',dark:'深色'})[theme])+uiText('。仅保存在当前浏览器。')} state={<button className="btn secondary small" onClick={appearance}>{uiText("调整外观")}</button>}/>
    </Card>
    <WorkspaceBackup w={w} a={a} blocked={disabled||!!conflict||!!(base&&Object.values(changes(draft,base)).some(Boolean))}/>
    <Card title={uiText("辅助历史与数据边界")} intro={uiText("从搜索工作空间的旧助手记录按原身份查看或清理。")}>
     <HistoryBoundary/>
    </Card></>}
   </div>
  </div>
 </section>;
}
