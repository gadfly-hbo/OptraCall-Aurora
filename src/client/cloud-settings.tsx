import {uiText,uiLabel,locale} from './language.ts';
import {useContext} from 'react';
import {WritingContext} from './six-writing.tsx';
import {useEffect,useRef,useState} from 'react';
import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';
import {Card,Row} from './settings-card.tsx';
import {isIdentity,type CloudRequest,type CloudReceipt,type CloudRoute,type CloudState,type CloudView} from '../shared/cloud.ts';

const {request}=createManagementClient();
const path='/api/workspace/cloud';
const labels:Record<CloudState,string>={saved:'已保存，尚未校验',verified:'身份已核实',denied:'认证未通过',
 credential:'本机凭据不可用',mismatch:'账号或空间不匹配',unavailable:'服务暂不可用',disconnected:'本机已断开'};
const key=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x);
const date=(s:string)=>new Intl.DateTimeFormat(locale(),{dateStyle:'long',timeStyle:'long'}).format(new Date(s));
function route(x:unknown):x is CloudRoute{
 return v.record(x)&&key(x.key)&&v.str(x.address)&&isIdentity(x);
}
function receipt(x:unknown,w:string,a:string):x is CloudReceipt{
 return v.record(x)&&x.contract==='aurora.cloud-receipt/1'&&x.workspaceId===w&&x.actorId===a&&v.id(x.operationId)&&
  v.integer(x.revision)&&x.revision>0&&v.str(x.name)&&route(x.route)&&v.instant(x.recordedAt)&&v.str(x.state)&&Object.hasOwn(labels,x.state);
}
function matches(x:unknown,i:CloudRequest):x is CloudReceipt{
 return receipt(x,i.workspaceId,i.actorId)&&x.operationId===i.operationId&&x.revision===i.expectedRevision+1&&x.route.key===i.target&&
  (i.action==='save'?x.name===i.name&&x.state==='saved':i.action==='disconnect'?x.state==='disconnected':!['saved','disconnected'].includes(x.state));
}
export function read(w:string,a:string){
 return request(path,(x):x is CloudView=>v.record(x)&&x.contract==='aurora.cloud-view/1'&&x.workspaceId===w&&x.actorId===a&&
  Array.isArray(x.routes)&&x.routes.every(route)&&(x.current===null||receipt(x.current,w,a))&&
  typeof x.verifiedNow==='boolean'&&(!x.verifiedNow||x.current?.state==='verified'));
}
function pendingAt(prefix:string,w:string,a:string){
 for(const k of Object.keys(localStorage)){
  if(!k.startsWith(prefix))continue;
  const x=JSON.parse(localStorage.getItem(k)??'null');
  if(!v.record(x)||x.workspaceId!==w||x.actorId!==a||!v.id(x.operationId)||prefix+x.operationId!==k||
    !key(x.target)||!v.integer(x.expectedRevision)||!['save','verify','disconnect'].includes(String(x.action)))throw Error();
  return x as unknown as CloudRequest;
 }
}
type Draft={name:string;target:string;revision:number};
import {useSnapshot} from './cloud-read.tsx';
import {ProvisionBar} from './cloud-provision.tsx';
import {useProvision} from './provision-api.ts';
export function CloudSettings({w,a}:{w:string;a:string}){
 const prefix='aurora.cloud.pending.'+w+'.'+a+'.';
 const [view,setView]=useState<CloudView>(),[draft,setDraft]=useState<Draft>();
 const [pending,hold]=useState<CloudRequest>(),[retry,allowRetry]=useState(false);
 const [confirmation,confirm]=useState<CloudRequest>(),[busy,lock]=useState(false);
 const [error,fail]=useState(''),[note,notify]=useState('');
 const generation=useRef(0);
 const [reading,setReading]=useState(false);
 async function reload(ack?:CloudReceipt){
  const id=++generation.current;
  setReading(true);
  try{
   const next=await read(w,a),held=pendingAt(prefix,w,a);
   if(id!==generation.current)return;
   setView(next);hold(held);allowRetry(false);fail('');confirm(undefined);
   const saved=next.current;
   if(saved?.state==='saved')setDraft(d=>d&&d.revision+1===saved.revision&&
    d.target===saved.route.key&&d.name.trim()===saved.name?undefined:d);
  }catch{
   if(id!==generation.current)return;
   if(ack)notify('操作回执 · '+(ack.state==='verified'?'该次校验通过':labels[ack.state]));
   fail('暂时读不到连接或原操作。已保留当前输入，请重试。');
  }finally{if(id===generation.current)setReading(false);}
 }
 useEffect(()=>{void reload();return ()=>{generation.current++;};},[w,a]);
 useEffect(()=>{
  // Keep listening while a command is refreshing. A newer read supersedes its delayed snapshot.
  function changed(e:StorageEvent){
   if(e.storageArea===localStorage&&e.key?.startsWith(prefix)){
    notify('');confirm(undefined);void reload();
   }
  }
  window.addEventListener('storage',changed);
  return ()=>window.removeEventListener('storage',changed);
 },[prefix]);
 const current=view?.current,revision=current?.revision??0;
 const provision=useProvision(w,current?.revision);
 useEffect(()=>{
  if(view?.verifiedNow&&provision.view?.route===current?.route.key&&provision.view&&!provision.view.verified&&!busy){
   notify('');void reload();
  }
 },[provision.view]);
 const probe=useSnapshot(provision);
 const known=!provision.error&&!provision.view?.stale&&provision.view?.catalogue;
 const uncertain=reading||busy||!!pending||!!error;
 const bound=!uncertain&&current&&current.state!=='disconnected'?current:null;
 const target=draft?.target??current?.route.key??view?.routes[0]?.key??'';
 const name=draft?.name??current?.name??'知识云';
 const selected=view?.routes.find(r=>r.key===target);
 const dirty=!bound||target!==bound.route.key||name.trim()!==bound.name;
 const conflict=draft&&draft.revision!==revision;
 const status=uncertain?'当前状态待核对':!view?'待读取':!current?'未配置':current.state==='verified'&&!view.verifiedNow?'上次已核实，本次待校验':labels[current.state];
 const disabled=uncertain||!view||!!confirmation;
 async function execute(input:CloudRequest,recover=false){
  if(busy)return;
  setReading(false);lock(true);notify('');allowRetry(false);generation.current++;
  const k=prefix+input.operationId;
  try{
   let ack:CloudReceipt;
   if(recover){
    const r=await request('/api/operations/'+input.operationId,(x):x is {item:CloudReceipt|null}=>
     v.record(x)&&x.contract==='aurora.operation/1'&&x.workspaceId===w&&x.operationId===input.operationId&&
     (x.item===null&&x.state==='not_found'||x.state==='committed'&&matches(x.item,input)));
    if(!r.item){allowRetry(true);notify('尚未查到回执。可按同一操作、原目标重试。');return;}
    ack=r.item;
   }else{
    localStorage.setItem(k,JSON.stringify(input));hold(input);
    ack=await request(path,(x):x is CloudReceipt=>matches(x,input),input);
   }
   localStorage.removeItem(k);hold(undefined);
   notify(recover?'已核对原操作。下方显示当前连接。':input.action==='save'?'已保存配置，没有发布知识。':input.action==='disconnect'?'已停止本机使用。远端授权未改变。':'已记录本次校验结果。');
   await reload(ack);
  }catch(e){
   if(!recover&&e instanceof ManagementClientError&&[400,403,409].includes(e.status??0)){
    try{localStorage.removeItem(k);}catch{fail('本机原请求暂不可读。');return;}
    hold(undefined);notify('配置或原连接已变化，未覆盖当前版本。请核对后再操作。');await reload();
   }else if(e instanceof ManagementClientError)notify('未取得准确回执，请核对原操作。');
   else fail('无法保全本机请求。请恢复浏览器存储并重新读取。');
  }finally{lock(false);confirm(undefined);}
 }
 function begin(action:CloudRequest['action']){
  if(disabled||conflict)return;
  const input:CloudRequest={workspaceId:w,actorId:a,action,expectedRevision:revision,operationId:crypto.randomUUID(),
   target:action==='save'?target:bound!.route.key,...(action==='save'?{name:name.trim()}:{})};
  if(bound&&(action==='disconnect'||action==='save'&&bound.route.key!==target))confirm({...input,previous:bound.route.key});
  else void execute(input);
 }
 const compact=!!useContext(WritingContext);
 return <>
  <Card title={uiText("知识云连接")} intro={uiText("连接当前工作空间。保存配置不会上传知识，也不会自动重发操作。")} status={!uncertain&&draft&&draft.target!==current?.route.key?'目标待保存':status}>
   <div className="ol-grid">
    <label className="field"><span>{uiText("连接名称")}</span><input value={name} maxLength={80} disabled={disabled} onChange={e=>setDraft({name:e.target.value,target,revision:draft?.revision??revision})}/></label>
    <label className="field"><span>{uiText("连接目标")}</span><select aria-label={uiText("连接目标")} value={target} disabled={disabled||!view?.routes.length} onChange={e=>setDraft({target:e.target.value,name,revision:draft?.revision??revision})}>
     {!selected&&<option value={target} disabled>{target?uiText('原连接暂不可用'):uiText('尚无核准服务')}</option>}
     {view?.routes.map(r=><option key={r.key} value={r.key}>{r.account} / {r.space} · {r.grant}</option>)}
    </select></label>
   </div>
   <details><summary>{uiText("服务地址与连接身份")}</summary>
    <div className="ol-grid"><div><strong>{uiText("知识服务地址")}</strong><p>{selected?.address??uiText('尚无可用地址')}</p></div>
    <div><strong>{uiText("云端账号与空间")}</strong><p>{selected?selected.account+' / '+selected.space:uiText('未配置')}</p></div></div>
    <p>{uiText("本机服务管理地址和专用凭据。自定义地址需先在本机配置中添加。")}</p>
   </details>
   {bound&&<div className="ol-model-state"><strong>{uiText("已保存目标")}</strong><div>{bound.route.account} / {bound.route.space} · {bound.route.address}</div></div>}
   {!view?.routes.length&&view&&<p className="callout">{uiText("本机尚未配置可用连接。请配置知识云地址、账号、空间和专用凭据引用后重新打开应用。本地管理仍可使用。")}</p>}
   {confirmation&&<div className="callout warning" role="alert">
    <strong>{confirmation.action==='save'?uiText('切换至 ')+selected?.address+' · '+selected?.account+' / '+selected?.space:uiText('停止本机使用当前连接')}</strong>
    <p>{uiText("原操作仍须回到原账号和空间核对，不会迁移或自动重发。断开本机不会撤回云端已生效的授权。")}</p>
    <div className="ol-actions"><button className="btn secondary" disabled={busy} onClick={()=>confirm(undefined)}>{uiText("取消")}</button>
    <button className="btn primary" disabled={busy} onClick={()=>void execute(confirmation)}>{confirmation.action==='save'?uiText('确认切换'):uiText('确认断开')}</button></div>
   </div>}
   {pending&&!busy&&!reading&&<div className="callout warning">{uiText("有一项连接操作结果待核对。")}<button className="text-link" onClick={()=>void execute(pending,true)}>{uiText("核对原操作")}</button>
    {retry&&<button className="text-link" onClick={()=>void execute(pending)}>{uiText("重试原操作")}</button>}</div>}
   {conflict&&<p className="callout warning">{uiText("已有其他窗口更新，原输入保留。")}<button className="text-link" onClick={()=>setDraft(undefined)}>{uiText("使用当前配置")}</button></p>}
   {error&&<p role="alert">{uiLabel(error)}<button disabled={busy} className="text-link" onClick={()=>{notify('');void reload();}}>{uiText("重新读取")}</button></p>}
   <div className="ol-actions">
    <button className="btn primary" disabled={disabled||!!conflict||!dirty||!selected||!name.trim()} onClick={()=>begin('save')}>{uiText("保存云连接")}</button>
    <button className="btn secondary" disabled={disabled||!!conflict||dirty||!bound} onClick={()=>begin('verify')}>{uiText("校验已保存连接")}</button>
    <button className="text-link" disabled={disabled||!!conflict||!bound||dirty} onClick={()=>begin('disconnect')}>{uiText("断开本机连接")}</button>
   </div>
   <p role="status">{busy?uiText('正在核对…'):note||uiText('凭据只由本机管理。仅主动校验时才请求云端身份。')}</p>
  </Card>
  <details open={!compact}><summary>{uiText("连接详情")}</summary><Card title={uiText("连接校验与外部读取")} intro={uiText("身份校验只核对服务、账号、空间与授权。知识提供状态按各自回执判断。")}>
   <Row name={bound?uiText('身份服务 · ')+bound.route.account+' / '+bound.route.space:uiText('身份服务')} text={uncertain?uiText('请核对后查看当前连接。'):bound&&bound.state!=='saved'?uiText('最近校验 · ')+date(bound.recordedAt):uiText('当前连接尚无校验时间。')} state={status}/>
   <Row name={uiText("正文服务")} text={uiText("可见目录不保证准确正文可读，请在知识资产按发布实例核对。")} state={!uncertain&&probe.page?.state==='ok'?"已核对目录":!uncertain&&known?"已同步记录":"待核对"}/>
   <Row name={uiText("只读 MCP")} text={bound?bound.route.address+'/mcp':uiText('校验连接后查看外部读取入口。')} state={probe.page&&!uncertain?'已核对四个只读工具':'待核对'}/>
   <div className="ol-actions">
    <button className="btn secondary small" disabled={!known||uncertain||probe.busy} onClick={()=>void probe.ask({query:{action:'search'},subject:null})}>{uiText("核对读取服务")}</button>
    {probe.error&&<span role="alert">{uiLabel(probe.error)}</span>}
    {!uncertain&&probe.page&&<span>{uiText("核对时间 · ")}{date(probe.page.at)}{uiText(" · 服务声明，外部调用须另验")}</span>}
   </div>
   <p className="small muted">{uiText("外部应用使用上述地址和单独签发的主体凭据，以 Streamable HTTP 连接。请勿分享个人凭据。请在下方记录核对主体、范围和撤回回执。")}</p>
   <Row name={uiText("索引服务")} text={uiText("本机语义索引与云端索引分别管理。")} state={!uncertain&&known?known.publications.filter(p=>p.index==='ready').length+' 项就绪':"未校验"}/>
   <details><summary>{uiText("外部读取与撤回")}</summary><p>{uiText("通用知识需单独授权，任务专属资料还须核对准确委托。断开仅解除本机认证关联。远端仍可能按原授权提供内容，撤回须在知识资产中取得云端回执。")}</p></details>
  </Card></details>
  <Card title={uiText("提供与同步记录")} intro={uiText("仅处理知识发布、授权及撤回，连接恢复不会自动提交未发意图。")}>
   {!uncertain?<ProvisionBar c={provision}/>:<p>{uiText("请先核对当前连接。")}</p>}
  </Card>
 </>;
}
