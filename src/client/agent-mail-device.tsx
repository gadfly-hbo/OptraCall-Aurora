import {useEffect,useRef,useState} from 'react';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import type {AgentMail} from './agent-mail.tsx';

const tools={codex:'Codex',qoder:'Qoder'} as const;
type Tool=keyof typeof tools;
const roles={book:'MacBook · 发单端',mini:'Mac mini · 接单端'} as const;
type Role=keyof typeof roles;
import {MiniQueue,useSchedule,type QueueView} from './agent-mail-queue.tsx';
interface Device extends QueueView{
 self:string;peer:string|null;role:Role|null;peerLogin:string|null;email:string|null;login:string;
 enabled:Record<Tool,boolean>;paused:boolean;last:string|null;notice:string;failed?:boolean;
}
type Request={action:'pair';role:Role;peer:string}|{action:'check'|'unpair'}|{action:'enable';tool:Tool;enabled:boolean;confirmedBudget:boolean}|{action:'pause';enabled:boolean};
function useDevice(workspaceId?:string){
 const [device,set]=useState<Device>(),[busy,wait]=useState(false),[error,fail]=useState(''),generation=useRef(0),running=useRef(false);
 async function run(command?:Request){
  if(!workspaceId||running.current)return;
  running.current=true;wait(true);fail('');
  const n=++generation.current;
  try{
   const response=await fetch('/api/agent-mail/device',{signal:AbortSignal.timeout(30000),...(command?{
    method:'POST',headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({...command,...(command.action==='enable'||command.action==='pause'||command.action==='unpair'?{self:device?.self,peer:device?.peer}:{}),workspaceId,operationId:crypto.randomUUID()})
   }:{})});
   const value=await response.json();
   if(n!==generation.current)return;
   if(!response.ok){fail(typeof value?.error?.message==='string'?value.error.message:'设备状态暂不可用，请核对配对信息。');return false;}
   const d:Device=value;
   if(!d||typeof d.self!=='string'||typeof d.notice!=='string'||typeof d.login!=='string'||typeof d.enabled?.codex!=='boolean'||
    typeof d.enabled?.qoder!=='boolean'||typeof d.paused!=='boolean'||d.failed!==undefined&&typeof d.failed!=='boolean'||!['book','mini',null].includes(d.role)||
    [d.peer,d.peerLogin,d.email,d.last].some(x=>x!==null&&typeof x!=='string'))throw Error();
   set(d);return true;
  }catch{if(n===generation.current){fail('设备状态待核，请重新读取后再操作。');return false;}}
  finally{if(n===generation.current){running.current=false;wait(false);}}
 }
 useEffect(()=>{
  running.current=false;set(undefined);fail('');wait(false);
  if(workspaceId)void run();
  return ()=>{generation.current++;};
 },[workspaceId]);
 return {device,busy,error,run};
}

const freshness=5*60*1000;
export function MailDeviceSettings({workspaceId,mail}:{workspaceId:string;mail:AgentMail}){
 const {device:d,busy:reading,error,run}=useDevice(mail.view||mail.error?workspaceId:undefined);
 const [role,choose]=useState<Role>('book'),[peer,edit]=useState(''),[approved,approve]=useState(false);
 const [failedCheck,remember]=useState<string|null>(),[now,stamp]=useState(Date.now);
 const paired=d?.peer&&d.role,busy=reading||mail.busy,last=Date.parse(d?.last??'');
 useEffect(()=>{
  const current=Date.now(),age=current-last;
  stamp(current);
  if(!Number.isFinite(age)||age<0||age>freshness)return;
  const timer=window.setTimeout(()=>stamp(Date.now()),freshness-age+1);
  return ()=>window.clearTimeout(timer);
 },[last]);
 const failed=!!d&&(d.failed||failedCheck===d.last);
 const expired=now-last>freshness;
 const connected=!error&&!failed&&!!d?.login&&!!mail.view?.from&&now>=last&&!expired;
 async function apply(command:Request){
  approve(false);
  const ok=await run(command);
  if(command.action==='check'&&ok!==undefined){
   remember(ok?undefined:d?.last??null);
   void mail.run();
  }
 }
 return <div className="am-device">
  <div className="am-row"><h3>设备配对</h3><span className="badge subtle">{paired?'已配对':d?'未配对':error?'连接状态未知':'待核对'}</span></div>
  {error&&<p className="callout warning" role="alert">{error} <button className="text-link" disabled={busy} onClick={()=>void run()}>重新读取</button></p>}
  {d&&<>
   <div className="am-channel" aria-label="本机角色">{(['book','mini'] as const).map(r=><button key={r} disabled={busy||!!paired} aria-pressed={(paired||role)===r} onClick={()=>choose(r)}>{roles[r]}</button>)}</div>
   <p>本机市场账号　{d.login?'@'+d.login:'未配置'} · 两端须核对同一私有市场、设备公钥、账号与专用信箱。</p>
   <details open={!paired}><summary>本机配对码</summary><code>{d.self||'配对码暂不可得，请检查本机身份。'}</code></details>
   {paired?<div className="am-row">
    <div><strong>信任设备 · {paired==='book'?'Mac mini':'MacBook'}</strong><p>{d.peerLogin?'@'+d.peerLogin:'对端账号待核'} · {d.email||'对端邮箱待核'}</p></div>
    <button className="btn secondary small" disabled={busy} onClick={()=>{edit('');apply({action:'unpair'});}}>解除配对</button>
   </div>:<div className="am-address">
    <label className="field"><span>对端配对码</span><input autoComplete="off" placeholder="粘贴已核对的对端公钥配对码" value={peer} disabled={busy} onChange={e=>edit(e.target.value)}/></label>
    <button className="btn secondary" disabled={busy||!d.self||!peer.trim()} onClick={()=>apply({action:'pair',role,peer:peer.trim()})}>确认配对</button>
   </div>}
   {paired==='mini'&&<>
    <div className="am-row"><strong>自动接单服务</strong>
     <button className="btn secondary small" disabled={busy} onClick={()=>apply({action:'pause',enabled:!d.paused})}>{d.paused?'恢复接单':'暂停接单'}</button>
    </div>
    <p>首次关闭。只处理已授权本机的有效市场提醒。两款工具合计一次一单，暂停接新不停止在途执行。</p>
    <label className="checkbox-row"><input type="checkbox" checked={approved} disabled={busy} onChange={e=>approve(e.target.checked)}/>已核对工具权限与可用额度，不新增付费</label>
    <div className="am-addressbook">{(['codex','qoder'] as const).map(tool=><div className="am-row" key={tool}>
     <div><strong>{tools[tool]}</strong><p>{d.enabled[tool]?'已启用，运行仍需逐单授权':'未启用'} · 独立目录</p></div>
     <button className="btn secondary small" disabled={busy||!d.enabled[tool]&&!approved}
      onClick={()=>apply({action:'enable',tool,enabled:!d.enabled[tool],confirmedBudget:approved})}>{d.enabled[tool]?'关闭':'启用'} {tools[tool]}</button>
    </div>)}</div>
    <MiniQueue workspaceId={workspaceId} device={d} busy={busy} connected={connected} refresh={()=>void run()}/>
   </>}
   <div className="am-row">
    <div role="status">
     <strong>{connected?'本机已连接':'连接状态未知'}</strong>
     <p>{d.last?'最近成功检查 '+time(d.last):'暂无成功检查记录'}{failed?' · 最近检查失败':expired?' · 超过 5 分钟，请重新检查':''}</p>
    </div>
    <button className="text-link small" disabled={busy} onClick={()=>void apply({action:'check'})}>检查设备</button>
   </div>
   <p>仅核对本机邮箱和市场连接，不证明对方在线。{!mail.view?.from&&'请先在上方检查邮箱连接。'}</p>
   {d.notice&&!error&&<small>{!connected&&d.last?'上次记录 · ':''}{d.notice}</small>}
   {paired&&<small>解除配对会使旧授权失效。已发出的邮件无法收回。</small>}
  </>}
 </div>;
}

interface Target{key:string;rev:number;tool:Tool|null;email:string;github:string;name:string}
export function useMarketNotice(workspaceId:string|undefined,mail:AgentMail,recipient:string,fixed:boolean,priority:string){
 const {device,error}=useDevice(workspaceId);
 const [selected,select]=useState(''),[notify,remind]=useState(false),[execute,allow]=useState(false),[receive,accept]=useState(false);
 const timing=useSchedule(()=>{allow(false);accept(false);});
 const targets:Target[]=(mail.view?.contacts??[]).filter(c=>c.enabled&&c.github).map(c=>({...c,tool:null}));
 if(device?.role==='book'&&device.peer&&device.peerLogin&&device.email){
  for(const tool of ['codex','qoder'] as const)targets.push({key:'mini:'+tool,rev:0,tool,name:'Mac mini · '+tools[tool],email:device.email,github:device.peerLogin});
 }
 const target=targets.find(t=>t.key===selected&&t.github.toLowerCase()===recipient.toLowerCase());
 function reset(key?:string){if(key!==undefined){select(key);timing.reset();}remind(false);allow(false);accept(false);}
 const badTime=notify&&!!target?.tool&&timing.invalid;
 const invalid=badTime||notify&&(!workspaceId||!target||!mail.view?.from);
 const request=notify&&target&&!invalid?{...(target.tool?{self:device?.self,peer:device?.peer,...execute?{schedule:timing.request}:{}}:{}),contact:target.tool?'mini':target.key,rev:target.rev,tool:target.tool,execute:!!target.tool&&execute,receive:!!target.tool&&execute&&receive}:undefined;
 function address(change:(login:string)=>void){
  return <label className="field am-market-address"><span>市场协作对象</span>
   <select aria-label="市场协作对象" value={target?.key??''} onChange={e=>{
    const x=targets.find(t=>t.key===e.target.value);
    change(x?.github??(fixed?recipient:''));reset(x?.key??'');
   }}>
    <option value="">仅市场定向 · 按上方 GitHub 登录名</option>
    {targets.filter(t=>!fixed||t.github.toLowerCase()===recipient.toLowerCase()).map(t=>
     <option key={t.key} value={t.key}>{t.name} · {t.email} · @{t.github}</option>)}
   </select>
   <small>{error||'选择已填 GitHub 账号的对象。实际领取资格由市场核验。'}</small>
  </label>;
 }
 const panel=<div className="am-notice">
  <div className="am-row"><strong>腾讯 Agent Mail</strong><span className="badge subtle">{mail.view?.from?'已绑定':'未绑定发件邮箱'}</span></div>
  <label className="checkbox-row"><input type="checkbox" aria-label="发布成功后发送邮件提醒" disabled={!notify&&(!target||!mail.view?.from)} checked={notify} onChange={e=>{reset();remind(e.target.checked);}}/>发布成功后发送邮件提醒</label>
  {invalid&&!badTime&&<p role="alert">当前对象或邮箱已变化，请重新选择或取消提醒。</p>}
  {target?<p className="small muted">{mail.view?.from||'请绑定发件邮箱'} → {target.email}</p>:<p className="small muted">仅发布无需邮箱。若需提醒，请先选择市场协作对象。</p>}
  {notify&&<details><summary>预览对方将收到的通知</summary>
   <p>请到已绑定的私有市场核对委托。通知含协议版本、通知号、委托、交接、发布提交、目标和截止时间。准确编号与提交在发布后生成，不带任务正文或附件。</p>
  </details>}
  {target?.tool?<div>
   <div className="am-row"><strong>仅授权本次交接</strong><span className="badge subtle">{target.name}</span></div>
   {notify&&timing.panel}
   {badTime?<p role="alert">请选择未来 24 小时内明确且不重复的本机时间。</p>:notify&&timing.changed&&!execute&&<p role="status">时限已变更，如需自动执行请重新勾选授权。</p>}
   <label className="checkbox-row"><input type="checkbox" checked={execute} disabled={!notify} onChange={e=>{allow(e.target.checked);accept(false);}}/>允许 Mac mini 自动领取并用 {tools[target.tool]} 执行</label>
   <label className="checkbox-row"><input type="checkbox" checked={receive} disabled={!execute} onChange={e=>accept(e.target.checked)}/>自动接收本轮交付</label>
   <p className="small muted">按任务优先级（{priority==='high'?'高':priority==='low'?'低':'普通'}）排队，一次执行一单。只读本单输入，仅用已获准额度，不新增付费。成果经原市场交付，由你验收。对端离线、暂停或未启用工具时可能无法领取。</p>
  </div>:null}
  <p className="small muted">{!notify?'仅发布，不提醒。':execute?receive?'本版自动执行并接收本轮交付。':'本版自动执行，交付由你接收。':'只发提醒，由对方核对后人工接单。'}</p>
 </div>;
 return {request,invalid,reset,address,panel};
}
