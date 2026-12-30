import {TaskVisible,useLinkChanges} from './link-changes.ts';
import {uiText} from './language.ts';
import {generation} from './workspace-generation.ts';
import {useContext,useEffect,useState} from 'react';
import type {TaskChoice,LinkManagement,LinkedAgent,LinkScope,LinkDetail,Method} from '../shared/personal-link.ts';
import {Sheet,Option} from './six-layer.tsx';
import './personal-link.css';

export async function request<T>(a:object):Promise<T>{
 const response=await fetch('/api/personal-link',{method:'POST',headers:{'content-type':'application/json','x-aurora-link':'1'},body:JSON.stringify(a)});
 if(!response.ok)throw Error(response.headers.get('x-aurora-link-state')||'UNAVAILABLE');
 const result=await response.json();
 if(result.error)throw Error(result.error);
 return result;
}
export type LocalRecipients={id:string;addresses:string[];epochs:Record<string,string>};
export async function stillLinked(id:string,to:string,epoch:string){
 const latest=await request<LocalRecipients>({op:'recipients',id}).catch(()=>undefined);
 return latest?.id===id&&latest.epochs?.[to]===epoch;
}
export function useRead<T>(op:string|null,id='',version?:number){
 const visible=useContext(TaskVisible);
 const [state,set]=useState<T>(),[rev,bump]=useState(0),[failed,fail]=useState('');
 const refresh=()=>bump(n=>n+1);
 useLinkChanges(!!op,kind=>{
  if(kind==='notes'&&op!=='read'&&op!=='usage')return;
  refresh();
 });
 useEffect(()=>{
  if(!visible||!op)return;
  let live=true;
  request<T>(id?{op,id,version}:{op}).then(result=>{if(live){set(result);fail('')}},error=>{if(live){fail(error instanceof Error?error.message:'UNAVAILABLE');set(undefined)}});
  window.addEventListener('focus',refresh);
  return ()=>{live=false;window.removeEventListener('focus',refresh)};
 },[rev,id,op,version,visible]);
 return {state,refresh,failed};
}
export function LinkManager({caseId='',task='',close}:{caseId?:string;task?:string;close():void}){
 const {state,refresh,failed}=useRead<LinkManagement>('manage');
 const [selection,select]=useState<LinkScope>(),[editing,edit]=useState<LinkedAgent>(),[confirm,ask]=useState(''),[busy,lock]=useState(false),[message,tell]=useState('');
 const [pending,pick]=useState(''),[managing,manage]=useState(false);
 const current=state?.tasks.find(t=>t.id===task);
 const currentCase=current?.caseId||caseId;
 const initial:LinkScope={kind:currentCase?'case':'task',id:currentCase||task,methods:[]};
 const scope=selection??initial;
 const applicant=pending||state?.requests[0]?.request;
 useEffect(()=>{if(applicant&&!pending)pick(applicant)},[state?.requests]);
 const ids=new Map(state?.tasks.map(t=>[t.id,t.name+' · '+t.code]));
 const cases=new Map(state?.cases.map(t=>[t.id,t.name+' · '+t.code]));
 const choices=scope.kind==='case'?cases:ids;
 async function act(op:string,a?:LinkedAgent){
  if(busy)return;
  lock(true);tell('');
  try{
   await request({op,...(a?{agent:a.agent,epoch:a.epoch}:{request:applicant}),scope});
   select(undefined);edit(undefined);ask('');pick('');
   tell(({invite:uiText("请在两分钟内打开 Buddy 面板响应邀请。"),approve:'',cancel:uiText("已取消申请"),pause:uiText("联用已暂停"),resume:uiText("联用已恢复"),revoke:uiText("已撤销联用"),change:uiText("范围已更新")} as Record<string,string>)[op]??'');
  }catch{tell(uiText("申请或范围已变化，请重新核对。"))}
  finally{lock(false);refresh()}
 }
 async function recheck(){
  if(busy)return;
  lock(true);
  try{
   await fetch('/api/personal-link/recheck',{method:'POST',headers:{'content-type':'application/json','x-aurora-link':'1'}});
  }catch{/* The management read below is authoritative. */}
  finally{lock(false);refresh()}
 }
 if(!state){
  const hint=failed==='LINK_BUSY'?uiText("本机联用通道正被占用。请确认只打开了一个独立端。"):
   failed==='LINK_UNKNOWN'?uiText("无法确认原通道的归属，已保留原文件。请联系支持人员协助恢复。"):
   failed==='LINK_UNSAFE'?uiText("无法安全恢复本机联用。已保留现场，请检查本机权限后重试。"):
   uiText("本机联用暂不可用，请检查独立端和版本。");
  return <>
   <p role="status">{failed&&!busy?hint:uiText("正在读取…")}</p>
   <div className="sx-end"><button className="sx-main" disabled={busy||!failed} onClick={recheck}>{uiText("重新检查")}</button></div>
  </>;
 }
 const label=(s:LinkScope)=>s.kind==='all'?uiText("全部个人工作空间"):(s.kind==='case'?cases:ids).get(s.id)||uiText("请重新选择");
 if(editing&&!state.agents.some(a=>a.agent===editing.agent&&a.epoch===editing.epoch))
  return <p role="alert">{uiText('授权已变化，请重新核对。')}<button onClick={()=>{edit(undefined);select(undefined)}}>{uiText('返回')}</button></p>;
 const historical=state.agents.find(a=>a.agent===editing?.agent)?.authorized?.filter(m=>!state.methods.some(k=>k.id===m.id&&k.version===m.version))??[];
 const available=[...state.methods,...historical];
 const invalid=scope.methods.some(k=>!available.some(m=>m.id===k.id&&m.version===k.version));
 const options:[LinkScope['kind'],string,string][]=[['case',uiText("当前 Case"),uiText("包括以后加入的任务")],['task',uiText("指定任务"),uiText("仅这一项及允许的引用")],['all',uiText("全部个人工作空间"),uiText("包含后续任务，仍排除受限资料")]];
 if(!managing&&!editing&&applicant&&!state.requests.some(p=>p.request===applicant))return <p>{uiText("申请已失效。")}<button onClick={()=>{pick('');select(undefined);refresh()}}>{uiText("检查申请")}</button></p>;
 if(editing||applicant&&!managing)return <div className="link-box">
  <h3>{editing?uiText("调整联用范围"):uiText("联用 WorkBuddy")}</h3>
  <p>{uiText("允许本机的 Aurora for Buddy 查看任务、追加说明和引用知识。")}</p>
  {!editing&&<label>{uiText("申请标识")}<select value={applicant} onChange={e=>{pick(e.target.value);select(undefined)}}>
   {state.requests.map(r=><option key={r.request} value={r.request}>{r.request.slice(0,8)}</option>)}
  </select></label>}
  {!editing&&state.agents.length>0&&<button onClick={()=>manage(true)}>{uiText('管理已授权实例')}</button>}
  <b>{uiText("选择范围")}</b>
  {options.map(([kind,name,tip])=><label className="link-option" key={kind}>
   <input type="radio" name="scope" checked={scope.kind===kind} disabled={kind==='case'&&!cases.size}
    onChange={()=>select({kind,id:kind==='all'?'':kind==='case'?currentCase:task,methods:[]})}/>
   <span><b>{name}</b><small>{tip}</small></span></label>)}
  {scope.kind!=='all'&&<select aria-label={uiText("选择范围对象")} value={scope.id} onChange={e=>select({kind:scope.kind,id:e.target.value,methods:[]})}>
   <option value="">{uiText("请选择")}</option>{[...choices].map(([id,name])=><option value={id} key={id}>{name}</option>)}</select>}
  {scope.kind==='case'&&<fieldset>
   <label><input type="checkbox" checked={!!scope.createInCase} disabled={!scope.id} onChange={e=>{
    const {createInCase,...base}=scope;select(e.target.checked?{...base,createInCase:true}:base);
   }}/>{uiText("允许在此 Case 内创建任务")}</label>
   <small>{uiText("在 Buddy 拆解，回独立端一次确认。无需邮箱。")}</small>
  </fieldset>}
  <fieldset><legend>{uiText("本机办理")}</legend>
   <label><input type="checkbox" checked={!!scope.submitLocal} onChange={e=>{
    const {submitLocal,...base}=scope;select(e.target.checked?{...base,submitLocal:true}:base);
   }}/>{uiText("允许提交本机成果与补交")}</label>
   <small>{uiText("可查看本机交付原件和验收意见。模型取材和外发另行确认。")}</small>
  </fieldset>
  <fieldset><legend>{uiText("邮件协作")}</legend>
   <label><input type="checkbox" checked={scope.recipient!==undefined} onChange={e=>{
    const {recipient,outgoing,...base}=scope;
    select(e.target.checked?{...base,recipient:''}:base);
   }}/>{uiText("允许承接与交付")}</label>
   {scope.recipient!==undefined&&<><label>{uiText("办理收件地址")}<input type="email" aria-label={uiText("办理收件地址")} placeholder="buddy@agent.example" maxLength={254} value={scope.recipient} onChange={e=>select({...scope,recipient:e.target.value})}/></label>
    <small>{uiText("仅办理范围内交给这个地址的任务，可看到补交意见。验收留在独立端。地址不验证宿主账号。")}</small>
    <label><input type="checkbox" checked={!!scope.outgoing} onChange={e=>{
      const {outgoing,...base}=scope;select(e.target.checked?{...base,outgoing:true}:base);
    }}/>{uiText("允许发起邮件外发")}</label>
    <small>{uiText("可用上述原生邮箱交接、登记回信，或选择独立端可用邮箱地址，回独立端确认发送。")}</small></>}
  </fieldset>
  {available.length>0&&<fieldset><legend>{uiText("可引用的方法摘要")}</legend>{available.map(m=>{
   const checked=scope.methods.some(k=>k.id===m.id&&k.version===m.version);
   return <label key={m.id+':'+m.version}><input type="checkbox" checked={checked} onChange={()=>select({...scope,methods:checked?scope.methods.filter(k=>k.id!==m.id||k.version!==m.version):[...scope.methods,{id:m.id,version:m.version}]})}/>{m.name} · V{m.version}</label>;
  })}</fieldset>}
  <p className="link-tip">{uiText("不合并 Buddy 个人库。此次不授权模型取材、发信或定时执行。")}</p>
  <small>{uiText("仅适用于本人专用的系统账户。更换 WorkBuddy 登录账号后仍可能访问。同一系统用户下能读取配对凭据的程序也可能使用这些权限。")}</small>
  <p role="status">{message}</p>
  <div className="sx-end"><button disabled={busy} onClick={()=>editing?(edit(undefined),select(undefined)):void act('cancel')}>{uiText("取消")}</button>
  {invalid&&<button onClick={()=>select({...scope,methods:scope.methods.filter(k=>available.some(m=>m.id===k.id&&m.version===k.version))})}>{uiText('移除已受限方法')}</button>}
  <button className="sx-main" disabled={busy||invalid||scope.recipient!==undefined&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(scope.recipient)||scope.kind!=='all'&&!choices.has(scope.id)} onClick={()=>void act(editing?'change':'approve',editing)}>{editing?uiText("保存范围"):uiText("确认联用")}</button></div>
 </div>;
 return <div className="link-box">
  {state.agents.map(a=><section key={a.agent}>
   <h3>WorkBuddy · {a.paused?uiText("已暂停"):uiText("已联用")}</h3>
   <small>{uiText('已授权，在线状态以插件为准')} · {a.agent.slice(0,8)} · {label(a.scope)}</small>
   {a.scope.submitLocal&&<p>{uiText("允许提交本机成果与补交")}</p>}
   {a.scope.createInCase&&<p>{uiText("允许在此 Case 内创建任务")}</p>}
   {a.scope.outgoing&&<p>{uiText("允许发起邮件外发")}</p>}
   {a.scope.recipient&&<p>{uiText("允许承接与交付")} · <bdi>{a.scope.recipient}</bdi></p>}
   {confirm===a.agent?<><p>{uiText("停止后续访问，保留已保存记录和原个人库。已传出的内容无法收回，再次联用需重新确认。")}</p>
    <button onClick={()=>ask('')}>{uiText("取消")}</button><button disabled={busy} onClick={()=>void act('revoke',a)}>{uiText("确认撤销")}</button></>:
    <><Option name={uiText("调整联用范围")} click={()=>{edit(a);select({...a.scope,methods:(a.authorized??[]).map(({id,version})=>({id,version}))})}}/>
    <div className="sx-end"><button disabled={busy} onClick={()=>ask(a.agent)}>{uiText("撤销联用")}</button><button className="sx-main" disabled={busy} onClick={()=>void act(a.paused?'resume':'pause',a)}>{a.paused?uiText("恢复联用"):uiText("暂停联用")}</button></div></>}
  </section>)}
  {managing&&applicant&&<button onClick={()=>manage(false)}>{uiText('检查申请')}</button>}
  {state.awaiting>0&&<p role="status">{uiText('请在两分钟内返回原 Buddy 面板检查结果。领取前没有访问权限。')}</p>}
  {!state.awaiting&&!state.agents.length&&<><h3>{uiText("WorkBuddy · 未联用")}</h3><p>{uiText("在 Buddy 的 Aurora 面板点「联用本机 Aurora」，再回到这里确认。原个人库会保留。")}</p></>}
  <button disabled={busy} onClick={()=>void act('invite')}>{state.invited?uiText("重新邀请"):uiText("邀请 WorkBuddy 联用")}</button>
  <p role="status">{message}</p>
  <div className="sx-end"><button onClick={refresh}>{uiText("检查申请")}</button><button className="sx-main" onClick={close}>{uiText("完成")}</button></div>
 </div>;
}

export function LinkTask({id,workspace}:{id:string;workspace:string}){
 const key=['s1',workspace,generation,id].join('.');
 const [saved]=useState(()=>sessionStorage.getItem(key+'.draft'));
 const {state:t,refresh,failed}=useRead<LinkDetail>('read',id);
 const [panel,show]=useState(''),[draft,set]=useState(saved??''),[revision,base]=useState(Number(sessionStorage.getItem(key+'.revision'))||0),[message,tell]=useState('');
 const [audit,review]=useState('');
 const {state:available}=useRead<{methods:Method[]}>(panel==='methods'?'methods':null,id);
 const methods=available?.methods??[];
 const [busy,lock]=useState(false),[pending,hold]=useState(sessionStorage.getItem(key+'.pending')??'');
 useEffect(()=>{
  if(draft){sessionStorage.setItem(key+'.draft',draft);sessionStorage.setItem(key+'.revision',String(revision))}
  else sessionStorage.removeItem(key+'.draft');
 },[key,draft,revision]);
 function close(){show('');refresh()}
 async function save(method?:Method){
  if(!t||busy||pending)return;
  const operation=crypto.randomUUID();
  try{sessionStorage.setItem(key+'.pending',operation)}catch{tell(uiText("请先恢复本机存储。"));return}
  lock(true);
  try{
   await request(method?{op:'attach',method:method.id,version:method.version,revision:t.refRevision,id,operation}:
    {op:'append',id,revision,text:draft,operation});
   sessionStorage.removeItem(key+'.pending');if(!method)set('');
   tell(uiText("已保存"));close();
  }catch(e){
   if(e instanceof Error&&['REVISION_CONFLICT','ALREADY_LINKED','FORBIDDEN','INVALID_INPUT'].includes(e.message))sessionStorage.removeItem(key+'.pending');
   if(e instanceof Error&&e.message==='REVISION_CONFLICT'){refresh();tell(uiText("记录已更新，请比较后再提交。"))}
   else if(e instanceof Error&&['ALREADY_LINKED','FORBIDDEN','INVALID_INPUT'].includes(e.message)){tell(uiText("当前内容不可提交，请重新核对。"));close()}
   else{hold(operation);close();tell(uiText("保存结果待核。"))}
  }finally{lock(false)}
 }
 async function check(){
  try{
   const result=await request<{state:string;kind:string}>({op:'result',operation:pending,id});
   if(result.state==='rejected'){
    sessionStorage.removeItem(key+'.pending');hold('');tell(uiText('未保存，请核对草稿。'));refresh();return;
   }
   if(result.state!=='committed')throw Error();
   sessionStorage.removeItem(key+'.pending');hold('');if(result.kind==='note')set('');tell(uiText("原操作已保存。"));refresh();
  }catch{tell(uiText("未取得原结果，请稍后再查。"))}
 }
 if(failed||!t)return null;
 return <div className="link-box link-task">
  <div className="link-row"><span>{t.linked?uiText("本机已联用"):uiText("本机未联用")}</span><button className="text-link" onClick={()=>show('manage')}>{uiText("管理联用")}</button><button onClick={refresh}>{uiText("刷新联用")}</button></div>
  <section><div className="link-row"><b>{uiText("共享办理说明")}</b><button className="text-link" disabled={!!pending} onClick={()=>{if(!draft)base(t.revision);show('note')}}>{draft?uiText("继续草稿"):uiText("追加说明")}</button></div>
  {t.notes.map((n,i)=><div key={i}>{n.briefVersion&&<div className="link-tip">{uiText("修订建议 · 原说明书 V")}{n.briefVersion} · {uiText("当前版本")} V{t.version}<p>{t.brief}</p></div>}<p>{n.text}</p><small>{uiText(n.from)} · {new Date(n.at).toLocaleString()}</small></div>)}
  {!t.notes.length&&<small>{uiText("暂无说明。只在获准范围内共享。")}</small>}</section>
  <section><div className="link-row"><b>{uiText("知识引用")}</b><button className="text-link" disabled={!!pending} onClick={async()=>{
   show('methods')}
  }>{uiText("引用方法")}</button></div>
  {t.refs.map(m=><details key={m.id+':'+m.version}><summary>{m.name} · V{m.version}</summary>{m.summary}</details>)}
  {t.unavailable?<small>{uiText('方法或来源已受限，保留历史，不能再用。')}</small>:!t.refs.length&&<small>{uiText("尚未引用方法。")}</small>}</section>
  <small role="status">{pending?uiText("保存结果待核"):message}</small>{pending&&<button onClick={check}>{uiText("核对结果")}</button>}
  {!!t.recent?.length&&<details><summary>{uiText('核对本任务最近操作')}</summary>
   {t.recent.map(e=><button className="text-link" key={e.operation} onClick={async()=>{
    try{
     const result=await request<{state:string}>({op:'result',operation:e.operation,id});
     review(result.state==='committed'?uiText('原操作已保存。'):result.state==='rejected'?uiText('未保存，请核对草稿。'):uiText('保存结果待核'));
    }catch{review(uiText('保存结果待核'))}
   }}>{uiText(e.from)} · {new Date(e.at).toLocaleString()} · {e.operation.slice(0,8)}</button>)}
   <p role="status">{audit}</p></details>}
  {panel==='manage'&&<Sheet title={uiText("本机 Agent")} close={close}><LinkManager task={id} close={close}/></Sheet>}
  {panel==='note'&&<Sheet title={uiText("追加共享说明")} style="popup" close={close}><div className="link-box">
   {revision!==t.revision&&<><b>{uiText("说明有更新")}</b><p>{t.notes.at(-1)?.text}</p></>}
   <textarea aria-label={uiText("办理说明")} rows={5} maxLength={600} value={draft} onChange={e=>set(e.target.value)}/>
   <div className="sx-end"><button onClick={close}>{uiText("暂存草稿")}</button><button className="sx-main" disabled={busy||!draft.trim()} onClick={()=>revision===t.revision?void save():base(t.revision)}>{revision===t.revision?uiText("保存说明"):uiText("保留草稿并更新版本")}</button></div>
  </div></Sheet>}
  {panel==='methods'&&<Sheet title={uiText("引用方法")} style="popup" close={close}>{methods.map(m=><div key={m.id} className="link-box"><h3>{m.name} · V{m.version}</h3><p>{m.summary}</p>
   <button className="sx-main" disabled={busy||t.refs.some(v=>v.id===m.id&&v.version===m.version)} onClick={()=>void save(m)}>{uiText("引用 V")}{m.version}</button></div>)}
   {!methods.length&&<p>{uiText("暂无可用的正式方法知识。")}</p>}</Sheet>}
 </div>
}

export function MethodUsage({id,version,go}:{id:string;version:number;go(path:string):void}){
 const {state}=useRead<{tasks:TaskChoice[]}>('usage',id,version);
 if(!state?.tasks.length)return null;
 return <details><summary>{uiText('联用任务引用')} · V{version}</summary>
  {state.tasks.map(t=><button key={t.id} className="text-link" onClick={()=>go('/tasks/'+t.id)}>{t.code} · {t.name} · {uiText(({accepted:'独立验收',adopted:'已采纳',provided:'已提供',referenced:'已引用'})[t.use??'referenced'])}</button>)}
 </details>;
}
