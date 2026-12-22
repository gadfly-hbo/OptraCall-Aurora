import {emptyPlan} from '../shared/agent-mail-development.ts';
import {AccessDirectory,usePermissions,type AccessAction} from './agent-mail-access.tsx';
import type {Access,AccessView} from '../shared/agent-mail-access.ts';
import {useEffect,useRef,useState} from 'react';
import {formatWorkspaceTime as time} from './workspace-time.ts';
import type {AgentMail} from './agent-mail.tsx';

const tools={codex:'Codex',qoder:'Qoder'} as const;
type Tool=keyof typeof tools;
const roles={book:'MacBook · 发单端',mini:'Mac mini · 接单端'} as const;
type Role=keyof typeof roles;
import {MiniQueue,useSchedule,type QueueView,type TimingDraft} from './agent-mail-queue.tsx';
interface Device extends QueueView{
 access?:AccessView;
 self:string;peer:string|null;role:Role|null;peerLogin:string|null;email:string|null;login:string;
 enabled:Record<Tool,boolean>;paused:boolean;last:string|null;notice:string;failed?:boolean;
}
type Request=AccessAction|{action:'pair';role:Role;peer:string}|{action:'check'|'unpair'}|{action:'enable';tool:Tool;enabled:boolean;confirmedBudget:boolean}|{action:'pause';enabled:boolean};
function useDevice(workspaceId?:string){
 const [device,set]=useState<Device>(),[busy,wait]=useState(false),[error,fail]=useState(''),generation=useRef(0),running=useRef(false);
 async function run(command?:Request){
  if(!workspaceId||running.current)return;
  running.current=true;wait(true);fail('');
  const n=++generation.current;
  try{
   const response=await fetch('/api/agent-mail/device',{signal:AbortSignal.timeout(command?.action==='advanceProject'?180000:30000),...(command?{
    method:'POST',headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({...command,...(command.action!=='check'&&command.action!=='pair'?{self:device?.self,peer:device?.peer}:{}),workspaceId,operationId:crypto.randomUUID()})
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
   {paired&&d.access&&<AccessDirectory workspaceId={workspaceId} view={d.access} mini={paired==='mini'} busy={busy} apply={x=>void apply(x)}/>}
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
function restoredExecution(raw:string){
 if(!raw)return;
 try{
  const {key,timing,choice}=JSON.parse(raw) as {key:string;timing:TimingDraft;choice?:Access};
  if(!['mini:qoder','mini:codex'].includes(key)||!['2','12','24','custom'].includes(timing.ttl)||
    ![30,60,120,240,480].includes(timing.minutes)||typeof timing.value!=='string')return;
  if(choice&&(!['research','custom','analysis','development'].includes(choice.mode)||typeof choice.query!=='string'||!Number.isSafeInteger(choice.serial)||
    !Array.isArray(choice.resources)||!choice.resources.every(x=>typeof x==='string')))return;
  return {key,timing,choice:choice?{...(choice.development?{development:{...emptyPlan,base:choice.development.base}}:{}),...(choice.compute?{compute:{...choice.compute,local:false}}:{}),mode:choice.mode,resources:choice.resources,query:choice.query,serial:choice.serial,confirmed:true as const,share:false}:undefined};
 }catch{return;}
}
export function useMarketNotice(workspaceId:string|undefined,mail:AgentMail,recipient:string,fixed:boolean,priority:string,
 raw:string,save:(value:string)=>void){
 const [initial]=useState(()=>restoredExecution(raw));
 const {device,error}=useDevice(workspaceId);
 const [selected,select]=useState(initial?.key??''),[notify,remind]=useState(false),[execute,allow]=useState(false),[receive,accept]=useState(false);
 const timing=useSchedule(()=>{allow(false);accept(false);permissions.revokeShare();},initial?.timing);
 const targets:Target[]=(mail.view?.contacts??[]).filter(c=>c.enabled&&c.github).map(c=>({...c,tool:null}));
 if(device?.role==='book'&&device.peer&&device.peerLogin&&device.email){
  for(const tool of ['codex','qoder'] as const)targets.push({key:'mini:'+tool,rev:0,tool,name:'Mac mini · '+tools[tool],email:device.email,github:device.peerLogin});
 }
 const target=targets.find(t=>t.key===selected&&t.github.toLowerCase()===recipient.toLowerCase());
 const permissions=usePermissions(device?.access,target?.tool??undefined,()=>{allow(false);accept(false);},initial?.choice);
 const choice=permissions.value;
 const snapshot=selected.startsWith('mini:')?JSON.stringify({key:selected,timing:timing.draft,
  choice:choice?{...(choice.development?{development:{...emptyPlan,base:choice.development.base}}:{}),...(choice.compute?{compute:{...choice.compute,local:false}}:{}),mode:choice.mode,resources:choice.resources,query:choice.query,serial:choice.serial}:undefined}):'';
 useEffect(()=>{if(snapshot!==raw)save(snapshot);},[snapshot]);
 function reset(key?:string){if(key!==undefined){permissions.reset();select(key);timing.reset();}remind(false);allow(false);accept(false);}
 const badTime=notify&&!!target?.tool&&timing.invalid;
 const invalid=!!target?.tool&&execute&&!!permissions.issue||badTime||notify&&(!workspaceId||!target||!mail.view?.from);
 const request=notify&&target&&!invalid?{...(target.tool?{self:device?.self,peer:device?.peer,...execute?{schedule:timing.request,...(permissions.value?{access:permissions.value}:{})}:{}}:{}),contact:target.tool?'mini':target.key,rev:target.rev,tool:target.tool,execute:!!target.tool&&execute,receive:!!target.tool&&execute&&receive}:undefined;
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
  {target?.tool&&<><details className="am-schedule">
   <summary>{timing.summary}</summary>{permissions.panel}{timing.panel}
  </details>{permissions.summary}</>}
  <label className="checkbox-row"><input type="checkbox" aria-label="发布成功后发送邮件提醒" disabled={!notify&&(!target||!mail.view?.from)} checked={notify} onChange={e=>{reset();if(!e.target.checked)permissions.revokeShare();remind(e.target.checked);}}/>发布成功后发送邮件提醒</label>
  {invalid&&!badTime&&!permissions.value&&<p role="alert">当前对象或邮箱已变化，请重新选择或取消提醒。</p>}
  {target?<p className="small muted">{mail.view?.from||'请绑定发件邮箱'} → {target.email}</p>:<p className="small muted">仅发布无需邮箱。若需提醒，请先选择市场协作对象。</p>}
  {notify&&<details><summary>预览对方将收到的通知</summary>
   <p>请到已绑定的私有市场核对委托。通知含协议版本、通知号、委托、交接、发布提交、目标和截止时间。准确编号与提交在发布后生成，不带任务正文或附件。</p>
  </details>}
  {target?.tool?<div>
   <div className="am-row"><strong>仅授权本次交接</strong><span className="badge subtle">{target.name}</span></div>
   <label className="checkbox-row"><input type="checkbox" checked={execute} disabled={!notify||!!permissions.issue} onChange={e=>{allow(e.target.checked);accept(false);}}/>允许 Mac mini 自动领取并用 {tools[target.tool]} 执行</label>
   <label className="checkbox-row"><input type="checkbox" checked={receive} disabled={!execute||permissions.value?.share===false} onChange={e=>accept(e.target.checked)}/>自动接收本轮交付</label>
   {badTime?<p role="alert">请选择未来 24 小时内明确且不重复的本机时间。</p>:notify&&timing.changed&&!execute&&<p role="status">时限已变更，如需自动执行请重新勾选授权。</p>}
   <p className="small muted">按任务优先级（{priority==='high'?'高':priority==='low'?'低':'普通'}）排队，一次执行一单。{permissions.value?'仅允许本次所选范围。':'只读本单输入。'}仅用已获准额度，不新增付费。由你验收。对端离线、暂停或未启用工具时可能无法领取。</p>
  </div>:null}
  <p className="small muted">{!notify?'仅发布，不提醒。':execute?receive?'本版自动执行并接收本轮交付。':permissions.value?.share===false?'仅在 Mini 保留结果。':'本版自动执行，交付由你接收。':'只发提醒，由对方核对后人工接单。'}</p>
 </div>;
 return {request,invalid,reset,address,panel,addressLabel:target&&target.name+' · '+target.email};
}

export function PermissionRequest({workspaceId,job,notice,disabled,release,project,share}:{project:boolean;share:boolean;workspaceId:string;job:string;notice:string;disabled:boolean;release:boolean}){
 const {device,busy,run,error}=useDevice(workspaceId);
 const pending=device?.access?.pending.find(q=>q.job===job&&q.notice===notice);
 useEffect(()=>{
  const id=window.setInterval(()=>{if(!document.hidden)void run();},15000);
  return ()=>clearInterval(id);
 },[workspaceId,notice]);
 const row=device?.access?.catalog.resources.find(r=>r.id===pending?.resource);
 return <div className="am-access">
  {project&&share&&<>
   <button className="text-link" disabled={busy||disabled||!device} onClick={()=>void run({action:'pollProject',job,notice})}>收取工程进展</button>
   {device?.access?.updates?.filter(x=>x.id===notice).map(x=><p key={x.id}>配对端记录 · {time(new Date(x.at).toISOString())} · {x.message} 候选 {x.proof}</p>)}
   {!device?.access?.updates?.some(x=>x.id===notice)&&<small>暂无独立工程进展。交付与验收以原任务为准。</small>}
  </>}
  {!project&&!release&&<button className="text-link" disabled={busy||disabled||!device} onClick={()=>void run({action:'pollAccess',job})}>查看权限申请</button>}
  {release&&<>
   <button className="text-link" disabled={busy||disabled||!device} onClick={()=>void run({action:'pollFile',job,notice})}>核对单件申请</button>
   {device?.access?.releases?.filter(r=>r.offer.notice===notice&&r.offer.job===job).map(({offer:q,state})=><div className="callout" key={q.request}>
    <strong>单件放行 · {q.final?'最终':'阶段'} · 版本 {q.sequence} · {q.type} · {q.size} 字节</strong>
    <p>SHA-256 {q.sha} · 私有市场成员可读 · {q.audience}</p>
    <p>有效至 {time(new Date(q.until).toISOString())}。仅此文件，接收后另行验收，不授权重新执行。</p>
    {state==='pending'?[true,false].map(allow=><button className="btn secondary small" key={String(allow)} disabled={busy||disabled||Date.now()>=q.until}
     onClick={()=>void run({action:'decideFile',selection:q.request,job,notice,allow})}>{allow?'允许此文件':'拒绝此文件'}</button>):state==='sent'?'市场交付已核对，请在原交接查看接收和验收状态':state==='allowed'?'已允许，等待接单端发送':state==='declined'?'已拒绝':'决定待核'}
   </div>)}
  </>}
  {error&&<p role="alert">{error}</p>}
  {release?null:pending&&row?<div className="callout warning">
   <strong>Mac mini · {pending.tool} 申请增加 · {row.label}</strong><p>{pending.reason}</p>
   <p>允许本轮模型读取，{pending.share?'报告可回传私有市场':'报告只留 Mini'}。拒绝后仅按原范围执行或受阻。截止 {time(new Date(pending.until).toISOString())}，不延长执行时间。</p>
   <div className="am-row">{[true,false].map(allow=><button disabled={disabled||busy} className="btn secondary small" key={String(allow)}
    onClick={()=>void run({action:'decide',selection:pending.request,allow})}>{allow?'允许本次':'拒绝'}</button>)}</div>
  </div>:<small>{device?.access?.message||'暂无待批申请。可通过原市场入口请求停止。'}</small>}
 </div>;
}

export function MailApprovals({workspaceId,job,open,count}:{count:(value:number)=>void;workspaceId:string;job:string;open:(job:string)=>void}){
 const {device,run,error}=useDevice(workspaceId);
 useEffect(()=>{
  if(device?.role!=='book')return;
  const timer=window.setInterval(()=>{if(!document.hidden)void run();},15000);
  return ()=>clearInterval(timer);
 },[workspaceId,device?.role]);
 const pending=device?.access?.pending.filter(q=>q.until>Date.now()&&(!job||job===q.job))??[];
 const releases=device?.role==='book'?device.access?.releases?.filter(x=>x.state==='pending'&&x.offer.until>Date.now()&&(!job||x.offer.job===job))??[]:[];
 const updates=device?.access?.updates?.filter(x=>x.job&&(!job||job===x.job))??[];
 const total=pending.length+releases.length+updates.length;
 useEffect(()=>{count(total);return ()=>count(0);},[total,count]);
 if(error)return <p role="status">单次权限申请暂不可读，请到原任务核对。</p>;
 return <>{updates.map(x=><article key={x.id} className="callout">
  <strong>设备进展 · {time(new Date(x.at).toISOString())}</strong><p>配对端登记，交付和验收另行核对。</p>
  <button className="text-link" onClick={()=>open(x.job!)}>回原单查看进展</button></article>)}
 {releases.map(({offer:x})=><article key={x.request} className="callout warning"><strong>单件成果待放行 · 版本 {x.sequence}</strong>
  <p>放行不代表已接收或验收。</p><button className="text-link" onClick={()=>open(x.job)}>回原单核对放行</button></article>)}
 {pending.map(q=><article key={q.request} className="callout warning">
  <strong>{q.title} · {q.tool} 申请增加 {device?.access?.catalog.resources.find(r=>r.id===q.resource)?.label}</strong>
  <p>{q.reason} · 有效至 {time(new Date(q.until).toISOString())}</p>
  <p>{q.share?'模型读取后报告可回传市场':'模型读取后报告只留 Mini'}。未批准则保持原范围，可能受阻。</p>
  <button className="text-link" onClick={()=>open(q.job)}>到原任务核对权限或停止</button>
 </article>)}</>;
}
