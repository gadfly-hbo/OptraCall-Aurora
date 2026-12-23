import {type ReactNode,useEffect,useRef,useState} from 'react';
import type {Account,AccountView,Provider} from '../shared/dispatch-accounts.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import {Dialog,Icon} from './ui.tsx';
import './dispatch-dialog.css';

const api=createManagementClient(),path='/api/dispatch/accounts';
const names={gmail:'Gmail',qq:'QQ 邮箱'};
const problems:Record<string,string>={
 INVALID_INPUT:'请检查邮箱和网页直接显示的 16 位客户端授权码。',ACCOUNT_EXISTS:'这个邮箱已绑定，请从原邮箱重新授权。',
 credentials:'认证失败。请核对邮箱和客户端授权码。',disabled:'邮箱服务未开启，请在网页版开启 IMAP/SMTP 服务。',
 network:'暂时无法连接邮箱服务，请检查网络后重试。',unverified:'未能验证此项权限。',CANCELLED:'已取消授权。',
 VAULT_UNAVAILABLE:'系统安全存储不可用。请核对钥匙串和当前连接状态。',NOT_CONFIGURED:'当前版本尚未配置 Google 桌面授权。可先用 QQ 邮箱或人工交接。',
 IDENTITY_MISMATCH:'账号与原邮箱不一致，请重新选择原账号。',REVISION_CONFLICT:'另一窗口已更改邮箱，请返回核对。',REAUTHORIZE:'授权已失效，请重新授权。',
 SEND_DENIED:'未获得发信权限，保留原设置。',CLEANUP_REQUIRED:'已停用本机访问，旧凭据清理待核。请同时在邮箱服务商处撤销授权。',
};
const problem=(code:string)=>problems[code]??'未能核对结果，请返回设置核对原记录。';
const capability=(state:string)=>state==='verified'?'已验证':state==='off'?'未开启':problem(state);
export function isBook(value:unknown):value is AccountView{
 return v.record(value)&&Number.isSafeInteger(value.revision)&&Array.isArray(value.accounts)&&value.accounts.every(a=>v.record(a)&&
  v.id(a.id)&&v.str(a.email)&&['qq','gmail'].includes(String(a.provider))&&typeof a.primary==='boolean'&&typeof a.active==='boolean'&&typeof a.read==='boolean');
}
export function useAccountBook(){
 const [data,set]=useState<AccountView>(),[failure,fail]=useState(false),[epoch,reload]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  void api.request(path,isBook,undefined,controller.signal).then(value=>{
   if(!controller.signal.aborted){set(value);fail(false);}
  },()=>{if(!controller.signal.aborted)fail(true);});
  return ()=>controller.abort();
 },[epoch]);
 return {data,set,failure,refresh:()=>reload(n=>n+1)};
}
type Result=AccountView&{check?:{send:string;read:string};readIssue?:string};
type Screen='add'|'account'|'connect'|'disconnect'|'check';
function status(a:Account){return !a.active?'需重新授权':a.read?'可收发':'仅发信';}
type OriginalMailbox={id:string;email:string;receive:ReactNode};
export function MailAccounts({workspace,original}:{workspace:string;original?:OriginalMailbox}){
 const {data,set,failure,refresh}=useAccountBook();
 const [screen,show]=useState<Screen>(),[account,choose]=useState<Account>(),[provider,pick]=useState<Provider>('qq');
 const [read,allow]=useState(true),[busy,working]=useState(false),[error,fail]=useState(''),[notice,note]=useState('');
 const [check,checked]=useState<Result['check']>();
 const active=useRef<AbortController|null>(null),email=useRef<HTMLInputElement>(null),code=useRef<HTMLInputElement>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 function open(step?:Screen){fail('');show(step);}
 function exit(){active.current?.abort();active.current=null;working(false);open();refresh();}
 function connect(provider:Provider,read=true){pick(provider);allow(read);open('connect');}
 function back(){if(original){exit();return;}if(screen==='connect'||screen==='check'||screen==='disconnect')open(account?'account':'add');else exit();}
 async function submit(action:'connect'|'disconnect'|'primary'|'verify'){
  if(!data||active.current)return;
  const controller=new AbortController();active.current=controller;
  working(true);fail('');note('');
  try{
   const payload={workspaceId:workspace,operationId:crypto.randomUUID(),expectedRevision:data.revision,account:account?.id??null,action,
    ...(action==='connect'?{read,provider,...(provider==='qq'?{email:email.current?.value.trim(),code:code.current?.value.trim()}:{})}:{})};
   if(code.current)code.current.value='';
   const result=await api.request(path,(x):x is Result|{problem:string}=>isBook(x)||v.record(x)&&v.str(x.problem),payload,controller.signal);
   if(controller.signal.aborted)return;
   if('problem' in result){
    if(action==='verify'&&['REAUTHORIZE','IDENTITY_MISMATCH','SEND_DENIED'].includes(result.problem)){
     refresh();choose(a=>a?{...a,active:false,primary:false}:a);
     fail('授权已失效，请重新授权。');return;
    }
    fail(problem(result.problem));return;
   }
   set(result);
   if(result.check){choose(result.accounts.find(a=>a.id===account?.id));checked(result.check);open('check');return;}
   if(result.readIssue)note('已连接，仅发信。'+problem(result.readIssue));
   if(action==='disconnect')note('已解除本机绑定。如需撤销上游权限，请前往邮箱安全设置。');
   open();
  }catch{if(!controller.signal.aborted)fail(problem('UNKNOWN'));}
  finally{if(active.current===controller){working(false);active.current=null;}}
 }
 const title=screen==='add'?'添加邮箱':screen==='account'?names[provider]:screen==='disconnect'?'解除绑定':screen==='check'?'连接验证':'连接 '+names[provider];
 const sender=original&&data?.accounts.find(a=>a.id===original.id&&a.email===original.email);
 return <>{original?<>{failure?<button className="text-link" onClick={refresh}>重试读取原邮箱</button>:
   !data?<small role="status">正在核对本机绑定…</small>:!sender?<small>原邮箱已解绑，请人工登记。</small>:
   sender.active&&sender.read?original.receive:<button className="btn primary small" onClick={()=>{choose(sender);connect(sender.provider);}}>{sender.active?'开启查信':'重新连接'}</button>}
   {notice&&<small role="status">{notice}</small>}</>:<section className="ol-card"><header><div><h2>我的邮箱</h2><p>只在主动检查时读取相关回信。</p></div>
  <button className="btn primary small" disabled={!data||failure} onClick={()=>{choose(undefined);open('add');}}><Icon name="plus"/>添加邮箱</button></header>
  <div>{failure?<p role="alert">邮箱暂不可读。<button className="text-link" onClick={refresh}>重试</button></p>:!data?<p role="status">正在读取本机连接…</p>:
   data.accounts.length?data.accounts.map(a=><button key={a.id} className="account-row" onClick={()=>{choose(a);pick(a.provider);open('account');}}>
    <Icon name="mail"/><span>{a.email}{a.primary&&<small>默认</small>}<small>{names[a.provider]} · {status(a)}</small></span>›</button>):
    <p className="small muted">还没有绑定邮箱。人工交接可以直接使用。</p>}
   {notice&&<p role="status">{notice}</p>}</div></section>}
  {screen&&<Dialog className="dispatch-sheet" title={title} isolateCancel onClose={busy?exit:back} busy={busy&&screen!=='connect'}>
   <div className="dialog-body packet-body">
   {screen==='add'&&<div>{(['qq','gmail'] as const).map(type=><button key={type} className="account-row" onClick={()=>connect(type)}>
    <Icon name="mail"/><span>{names[type]}<small>{type==='qq'?'使用 16 位客户端授权码':'通过 Google 授权'}</small></span>›</button>)}</div>}
   {screen==='connect'&&<>
    {provider==='qq'?<>
     <div className="packet-note">1. 在 QQ 邮箱网页版点头像，进入「设置 → 账号与安全 → 安全设置」。<br/>2. 开启 IMAP/SMTP 服务，点击「生成授权码」。<br/>3. 验证后网页直接显示 16 位码，无需等待邮件。</div>
     <label className="packet-line"><span>邮箱</span><input type="email" defaultValue={account?.email} autoComplete="off" disabled={busy||!!account} ref={email} placeholder="你的 QQ 邮箱"/></label>
     <label className="packet-line"><span>授权码</span><input type="password" ref={code} disabled={busy} autoComplete="off" placeholder="16 位客户端授权码，非登录密码"/></label>
    </>:<p className="packet-note">{account?'请使用 '+account.email+' 重新授权。':'通过 Google 核对账号并授权发送邮件。'}你可以选择是否允许只读查信。</p>}
    <label><input type="checkbox" checked={read} disabled={busy} onChange={e=>allow(e.target.checked)}/> 允许主动检查回信</label>
    {provider==='qq'&&<small>关闭后 Aurora 只发信，授权码本身仍可能具备读取权限。</small>}
   </>}
   {screen==='account'&&account&&<><strong>{account.email} · {status(account)}</strong>
    <div>{account.primary?<p>默认发件邮箱</p>:account.active&&<button className="account-row" disabled={busy} onClick={()=>void submit('primary')}>设为默认发件邮箱</button>}
     {account.active&&<><button className="account-row" disabled={busy} onClick={()=>connect(provider,!account.read)}>{account.read?'改为仅发信':'开启主动查信'}</button>
      <button className="account-row" disabled={busy} onClick={()=>void submit('verify')}>验证连接</button></>}
     <button className="account-row" disabled={busy} onClick={()=>connect(provider,account.read)}>重新授权</button>
     <button className="account-row" disabled={busy} onClick={()=>open('disconnect')}>解除绑定</button>
    </div></>}
   {screen==='check'&&check&&<><p>发信 · {capability(check.send)}</p><p>主动查信 · {capability(check.read)}</p><p className="packet-note">验证连接不会发送探测邮件。</p></>}
   {screen==='disconnect'&&<p className="callout warning">解除 {account?.email} 后，所有在途任务将无法再用此绑定收取回信或发送补充，原记录保留。同址重新绑定也不会恢复旧任务查信，请人工登记。</p>}
   {busy&&<p role="status">{screen==='connect'&&provider==='gmail'?'请在 Google 授权页操作…':'正在核对…'}</p>}
   {error&&<p role="alert" className="callout warning">{error}</p>}
   </div>
   <footer className="dialog-footer">
    <button className="text-link" disabled={busy&&screen!=='connect'} onClick={busy?exit:back}>{original||busy||screen==='add'?'取消':'返回'}</button>
    {screen==='connect'&&<button className="btn primary" disabled={busy} onClick={()=>void submit('connect')}>{provider==='qq'?'验证连接':'通过 Google 授权'}</button>}
    {screen==='disconnect'&&<button className="btn primary" disabled={busy} onClick={()=>void submit('disconnect')}>确认解绑</button>}
   </footer>
  </Dialog>}
 </>;
}
