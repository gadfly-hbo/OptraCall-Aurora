import {DeviceSettings} from './my-devices.tsx';
import {MailDeviceSettings} from './agent-mail-device.tsx';
import {MailSettings,useAgentMail} from './agent-mail.tsx';
import {WorkspaceBackup,HistoryBoundary} from './workspace-backup.tsx';
import {MarketSettings,useChannel} from './task-market.tsx';
import {Card,Row} from './settings-card.tsx';
import {CloudSettings} from './cloud-settings.tsx';
import {AssistantEntry} from './assistant.tsx';
import {ModelSettings} from './model-settings.tsx';
import {SemanticStatus} from './semantic-search.tsx';
import {useEffect,useRef,useState} from 'react';
import {validValues,type LocalSettings,type LocalValues,type SaveSettings} from '../shared/local-settings.ts';
import {checkSettings,readSettings,saveSettings,validInput} from './local-settings-api.ts';
import {ManagementClientError} from './management-api.ts';
import type {Theme} from './device-preferences.ts';
import {Icon} from './ui.tsx';

const sections=['AI 辅助','外部协作','知识云连接','本地数据','我的设备'] as const;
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
const date=(s:string)=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'long',timeStyle:'long'}).format(new Date(s));
type Props={workspace:{id:string;name:string};actor:{id:string;name:string};theme:Theme;appearance():void};
function exportText(values:LocalValues){
 const text=['当前偏好输入 · 仅供本人留存','助手显示名称：'+values.assistant,'默认协作者提示：'+values.recipient,'默认交接方式：'+channels[values.channel]].join('\n');
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='本地偏好输入.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function SettingsPage({workspace,actor,theme,appearance}:Props){
 const w=workspace.id,a=actor.id,key='aurora.settings.'+w+'.'+a;
 const market=useChannel();
 const marketAvailable=!!market.data?.route&&!market.error&&!['unavailable','invalid'].includes(market.data.state);
 const [section,select]=useState(0),[base,setBase]=useState<LocalSettings|null>(null);
 const mail=useAgentMail(section===1?w:undefined);
 const [draft,edit]=useState<LocalValues>({assistant:'',recipient:'',channel:'copy'});
 const [error,fail]=useState(''),[busy,working]=useState(false),[pending,track]=useState<Pending|null>(null);
 const [conflict,compare]=useState<LocalSettings|null>(null),[reload,retry]=useState(0),[missing,setMissing]=useState(false);
 const [choice,setChoice]=useState<LocalSettings|null>(null);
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
   setBase(value);edit(value);fail('');compare(null);setChoice(null);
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
 function recoverStorage(){
  if(rereading||busy)return;
  if(unwritten.current&&base&&!remember(draft,base))return;
  setRereading(true);retry(n=>n+1);
 }
 function change(patch:Partial<LocalValues>){if(base){remember({...draft,...patch},base);if(!conflict)fail('');}}
 function release(input:SaveSettings){
  try{
   localStorage.removeItem(prefix+input.operationId);
   const other=original();track(other);setMissing(false);
   if(other)retry(n=>n+1);
  }
  catch{setStorageError(true);}
 }
 function resolveDraft(useOriginal:boolean){
  if(!choice||!pending||!base)return;
  const next=useOriginal?restore(pending,draft):draft;
  if(!remember(next,base))return;
  compare(choice);setChoice(null);release(pending);
 }
 async function save(mode:'save'|'check'|'retry'){
  if(!base||busy||conflict||choice||mode==='save'&&(pending||storageError))return;
  const input=pending?requestOf(pending):{workspaceId:w,actorId:a,operationId:crypto.randomUUID(),expectedRevision:base.revision,
   assistant:section===0?draft.assistant.trim():base.assistant,recipient:section===1?draft.recipient.trim():base.recipient,channel:section===1?draft.channel:base.channel};
  if(!validValues(input)){fail('请检查显示名称或协作者提示，使用不含控制字符的单行文字。');return;}
  const entry=pending??{...input,...changes(input,base)};
  try{
   const item=prefix+input.operationId,stored=localStorage.getItem(item);
   if(stored!==null&&stored!==JSON.stringify(entry))throw Error();
   localStorage.setItem(item,JSON.stringify(entry));
  }catch{setStorageError(true);return;}
  track(entry);working(true);fail('');setMissing(false);
  try{
   const result=mode==='check'?await checkSettings(input):await saveSettings(input);
   if(!active.current)return;
   if(!result){setMissing(true);return;}
   const current=mode==='save'?result:await readSettings(w,a);
   if(!active.current)return;
   const next={assistant:draft.assistant.trim()===result.assistant?current.assistant:draft.assistant,
    recipient:draft.recipient.trim()===result.recipient?current.recipient:draft.recipient,channel:draft.channel===result.channel?current.channel:draft.channel};
   setBase(current);
   if(!remember(next,current))return;
   release(input);
   if(current.revision!==result.revision)fail('原操作已经保存，此后又有更新。当前显示最新保存值和保留的输入。');
  }catch(e){
   if(!active.current)return;
   if(mode==='check'||!(e instanceof ManagementClientError)||e.code==='OUTCOME_UNKNOWN'||(mode==='retry'&&e.code!=='REVISION_CONFLICT')){
    fail('保存结果待核对。请检查本地空间和写入权限，恢复连接后核对原操作。');return;
   }
   if(mode==='retry'&&e.code==='REVISION_CONFLICT'&&(
      entry.changedAssistant&&entry.assistant!==draft.assistant.trim()||
      entry.changedRecipient&&entry.recipient!==draft.recipient.trim()||
      entry.changedChannel&&entry.channel!==draft.channel)){
    try{setChoice(await readSettings(w,a));}
    catch{fail('无法核对最新版本。请恢复连接，原操作和当前输入均已保留。');}
    return;
   }
   // A reopened tab can have only the original operation. Preserve its unsaved fields before releasing it.
   if(!remember(draft,base))return;
   release(input);
   if(e.code==='REVISION_CONFLICT'){
    try{compare(await readSettings(w,a));}
    catch{fail('偏好版本已变化，暂时读不到最新值。请恢复连接后重试。');}
   }else fail('未能保存。请检查本地可用空间和写入权限，修复后重试。');
  }finally{if(active.current)working(false);}
 }
 const disabled=rereading||busy||!!pending||!base;
 const dirty=base&&(section===0?draft.assistant!==base.assistant:draft.recipient!==base.recipient||draft.channel!==base.channel);
 const status=busy?'正在保存或核对…':pending?'保存结果待核对':conflict?'当前输入待核对':dirty?'当前输入尚未保存':base?.savedAt?'已保存到本地 · '+date(base.savedAt):'尚未保存个人偏好';
 const locked=disabled||!!conflict||storageError;
 const actions=<div className="ol-actions">
  <button type="submit" className="btn primary" disabled={locked||!dirty}>{section===0?'保存助手名称':'保存协作偏好'}</button>
  {dirty&&<button type="button" className="btn secondary" disabled={locked} onClick={()=>{
   if(!base)return;
   const next=section===0?{...draft,assistant:base.assistant}:{...draft,recipient:base.recipient,channel:base.channel};
   if(remember(next,base))fail('');
   else edit(draft);
  }}>{section===0?'取消名称修改':'取消协作修改'}</button>}
  <span role="status">{status}</span>
 </div>;
 const recovery=(error||pending||conflict||storageError)&&<div className="callout warning ol-recovery" role="alert">
  {error&&<p>{error}</p>}
  {!base&&error&&<button className="text-link" onClick={()=>retry(n=>n+1)}>重试读取</button>}
  {storageError&&<p>当前标签页的偏好草稿或待核记录不可用。当前输入可导出。恢复浏览器存储后重试。<button className="text-link" disabled={rereading||busy} onClick={recoverStorage}>重新读取本地偏好</button></p>}
  {conflict&&<><p>已保存偏好与原稿的基准不同。请核对最新内容后继续。助手显示名称为「{conflict.assistant||'空'}」，协作者提示为「{conflict.recipient||'空'}」，交接方式为「{channels[conflict.channel]}」。</p>
   <button className="text-link" onClick={()=>{
    if(!base)return;
    const next=restore({...draft,...changes(draft,base)},conflict);
    setBase(conflict);remember(next,conflict);compare(null);fail('');
   }}>保留输入并按最新版本编辑</button>
   <button className="text-link" onClick={()=>{setBase(conflict);remember(conflict,conflict);compare(null);fail('');}}>放弃输入并采用最新值</button></>}
  {pending&&!busy&&<><p>原偏好保存待核对 · 助手「{pending.assistant||'空'}」 · 协作者「{pending.recipient||'空'}」 · {channels[pending.channel]}</p>
   {choice?<><p>本窗口与原操作编辑了相同字段，内容不同。请先核对并选择要保留的输入。选择后仍需另行保存。</p>
    <button className="text-link" onClick={()=>exportText(pending)}>导出原操作输入</button>
    <button className="text-link" onClick={()=>resolveDraft(false)}>保留本窗口的冲突字段</button>
    <button className="text-link" onClick={()=>resolveDraft(true)}>使用原操作的冲突字段</button></>:
    <button className="text-link" onClick={()=>void save('check')}>核对原保存结果</button>}
   {missing&&<><p>暂未找到原回执。可用相同操作重新提交，不会重复保存。</p><button className="text-link" onClick={()=>void save('retry')}>重试原保存</button></>}</>}
  {base&&!busy&&<button className="text-link" onClick={()=>exportText(draft)}>导出当前输入</button>}
 </div>;
 return <section className="ol-page">
  <header><p className="eyebrow">WORKSPACE SETTINGS</p><h1>设置</h1><p>配置辅助环境、交接偏好与知识云连接，管理本地资料。</p></header>
  <div className="ol-layout"><nav aria-label="设置分区">{sections.map((name,n)=><button key={name} aria-current={section===n?'page':undefined} onClick={()=>select(n)}><Icon name={icons[n]!}/>{name}</button>)}</nav>
   <div className="ol-body">{recovery}
   {!base&&!error&&<p role="status">正在读取本地偏好…</p>}
   {section===0&&<>
    <Card title="管理辅助配置" intro="个人默认配置用于下一次请求，在途请求保留原配置。">
     {base&&<form onSubmit={e=>{e.preventDefault();void save('save');}}>
      <ModelSettings w={w} a={a} nameActions={dirty||base.savedAt?actions:null}>
       <label className="field"><span>助手显示名称</span><input value={draft.assistant} disabled={disabled} maxLength={80} placeholder="管理助手" onChange={e=>change({assistant:e.target.value})}/><small>选填。名称单独保存，切换页面会保留草稿。</small></label>
      </ModelSettings>
     </form>}
    </Card>
    <Card title="同一个管理助手" intro="本地任务和知识管理无需先配置模型。" status="管理辅助">
     <AssistantEntry target={{kind:'workspace',object:workspace.id,version:1}}>打开管理助手</AssistantEntry>
     <p>管理助手用于梳理背景、写清要求和准备草稿。研究、分析与交付由外部协作者完成。</p>
    </Card></>}
   {section===1&&<>
    <Card title="外部协作偏好" intro="协作者自选执行工具，Aurora 管理交接、交付与验收。">
     {base&&<form onSubmit={e=>{e.preventDefault();void save('save');}}>
      <div className="ol-grid">
       <label className="field"><span>默认协作者提示</span><input disabled={disabled} value={draft.recipient} placeholder="团队、外部 Agent 或人工名称" maxLength={200} onChange={e=>change({recipient:e.target.value})}/><small>提示文字不代表身份或授权。</small></label>
       <label className="field"><span>默认交接方式</span><select disabled={disabled} value={draft.channel} onChange={e=>change({channel:e.target.value as LocalValues['channel']})}>
        <option value="copy">{channels.copy}</option><option value="manual">{channels.manual}</option>
        <option value="directed" disabled={!marketAvailable}>{channels.directed}</option>
        <option value="open" disabled={!marketAvailable}>{channels.open}</option>
       </select>{!marketAvailable&&<small>市场暂不可选，可在下方检查市场连接。原有偏好保留。</small>}</label>
      </div>
      <p className="callout">只预填新交接草稿中尚未选择的字段。你可以修改，已有稿件和准确交接保持原样。</p>
      {actions}
      <p>仅用于你在「{workspace.name}」中的交接。保存不会发送任务、领取、改派、启动外部 Agent 或授予知识访问。</p>
     </form>}
    </Card>
    <Card title="交接渠道与身份" intro="渠道连接与默认偏好分开，离线也能准备交接。">
     <Row name={channels.copy} text="复制准确要求或导出 Markdown 材料。" state="本地可用"/>
     <Row name="人工交接" text="在任务内核对接收对象、材料范围和实际提供情况。" state="本地可用"/>
     <MailSettings key={w+a} mail={mail}/>
     <MarketSettings w={w} a={a} channel={market}/>
     <MailDeviceSettings key={w+a+'device'+(mail.view?.from??'')} workspaceId={w} mail={mail}/>
    </Card></>}
   {section===4&&<DeviceSettings/>}
   {section===2&&<CloudSettings key={w+a} w={w} a={a}/>}
   {section===3&&<>
    <Card title="本地保存与范围" intro={'当前工作空间 · '+workspace.name}>
     <p>本地语义索引只用于当前工作空间。重建不发布知识，也不授予云端读取权。</p><SemanticStatus key={workspace.id} workspaceId={workspace.id}/>
     <Row name="本机应用数据目录" text="业务记录、准确版本和关系保存在本机 aurora.sqlite，已接收的原件由本机 contents 文件目录管理。" state="本地存储"/>
     <Row name="个人偏好" text={base?.savedAt?'最近成功保存偏好 · '+date(base.savedAt):base?'尚未保存个人偏好':'保存时间待核对'} state={pending?'结果待核对':base?'本空间本人':'暂不可读'}/>
     <Row name="设备外观" text={'当前主题 · '+({system:'跟随系统',light:'浅色',dark:'深色'})[theme]+'。仅保存在当前浏览器。'} state={<button className="btn secondary small" onClick={appearance}>调整外观</button>}/>
    </Card>
    <WorkspaceBackup w={w} a={a} blocked={disabled||!!conflict||!!(base&&Object.values(changes(draft,base)).some(Boolean))}/>
    <Card title="助手历史与数据边界" intro="会话沿用统一管理助手。">
     <HistoryBoundary/>
     <AssistantEntry target={{kind:'workspace',object:w,version:1}}>查看统一管理助手</AssistantEntry>
    </Card></>}
   </div>
  </div>
 </section>;
}
