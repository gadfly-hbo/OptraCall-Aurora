import {uiText,uiLabel,locale} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import {createManagementClient,ManagementClientError,managementValidation as v} from './management-api.ts';
import type {CheckState,ModelAttempt,ModelOperation,ModelView,SavedModel,SaveModel} from '../shared/model-settings.ts';

const path='/api/workspace/model';
const {request}=createManagementClient();
const labels:Record<CheckState,string>={balance:'账户额度不足',organization:'提供方要求组织验证',summary:'推理摘要不可用',parameter:'请求参数不兼容',verified:'校验可用',auth:'鉴权失败',credential:'凭据不可用',quota:'请求频率或用量受限',
 network:'网络或服务异常',model:'模型不可用',cancelled:'已停止',unknown:'结果待核对',failed:'校验未通过'};
const date=(s:string)=>new Intl.DateTimeFormat(locale(),{dateStyle:'long',timeStyle:'long'}).format(new Date(s));
function attempt(x:unknown):x is ModelAttempt{
 return v.record(x)&&v.id(x.operationId)&&v.integer(x.revision)&&v.instant(x.startedAt)&&v.str(x.state)&&
  Object.hasOwn(labels,x.state)&&(x.state==='unknown'?x.finishedAt===null:v.instant(x.finishedAt));
}
function saved(x:unknown,w:string,a:string):x is SavedModel{
 return v.record(x)&&x.contract==='aurora.model-settings/1'&&x.workspaceId===w&&x.actorId===a&&v.id(x.operationId)&&
  v.str(x.provider)&&v.str(x.model)&&v.str(x.route)&&v.integer(x.revision)&&x.revision>0&&v.instant(x.savedAt);
}
function read(w:string,a:string){
 return request(path,(x):x is ModelView=>v.record(x)&&x.contract==='aurora.model-view/1'&&x.workspaceId===w&&x.actorId===a&&
  Array.isArray(x.routes)&&x.routes.every(r=>v.record(r)&&v.str(r.label)&&v.str(r.route)&&v.str(r.provider)&&
   v.str(r.baseUrl)&&typeof r.available==='boolean'&&Array.isArray(r.models)&&r.models.every(m=>v.record(m)&&v.str(m.id)&&v.str(m.name)))&&
  (x.saved===null||saved(x.saved,w,a))&&(x.active===null||attempt(x.active))&&
  (x.latest===null||attempt(x.latest)&&x.saved?.revision===x.latest.revision));
}
function matches(x:unknown,input:SaveModel):x is SavedModel{
 return saved(x,input.workspaceId,input.actorId)&&x.operationId===input.operationId&&x.revision===input.expectedRevision+1&&
  input.route===x.route&&input.provider===x.provider&&input.model===x.model;
}
async function original(input:SaveModel){
 const row=await request('/api/operations/'+input.operationId,(x):x is {item:SavedModel|null}=>
  v.record(x)&&x.contract==='aurora.operation/1'&&x.operationId===input.operationId&&x.workspaceId===input.workspaceId&&
  (x.state==='not_found'&&x.item===null||x.state==='committed'&&matches(x.item,input)));
 return row.item;
}
type Props={w:string;a:string};
export function ModelSettings({w,a}:Props){
 const [data,setData]=useState<ModelView>(),[error,fail]=useState('');
 const [draft,edit]=useState<{route:string;model:string;revision:number}>();
 const [pending,remember]=useState<SaveModel>(),[saving,saveBusy]=useState(false);
 const [running,track]=useState<ModelOperation>(),[stopping,stopBusy]=useState(false);
 const generation=useRef(0),unresolved=useRef<SaveModel|undefined>(undefined);
 const [notice,notify]=useState('');
 function settle(){unresolved.current=undefined;remember(undefined);}
 async function reload(){
  const id=++generation.current;
  try{
   const view=await read(w,a);
   const input=unresolved.current;
   if(input&&view.saved&&view.saved.revision>input.expectedRevision){
    const committed=matches(view.saved,input)?view.saved:await original(input);
    if(id!==generation.current||unresolved.current!==input)return;
    settle();
    if(committed){
     edit(undefined);
     notify(view.saved.operationId===input.operationId?'已核对原操作，模型配置已保存。':'原操作已保存，之后又有更新。下方显示最新配置。');
    }
   }
   if(generation.current===id){setData(view);fail('');}
  }catch{if(generation.current===id)fail('暂时无法读取模型配置。当前选择已保留。');}
 }
 useEffect(()=>{void reload();return ()=>{generation.current++;};},[w,a]);
 useEffect(()=>{
  if(!data?.active||running||saving)return;
  const timer=setTimeout(()=>void reload(),1500);
  return ()=>clearTimeout(timer);
 },[data,running,saving]);
 const current=data?.saved,revision=current?.revision??0;
 const route=draft?.route??current?.route??'',model=draft?.model??current?.model??'';
 const selected=data?.routes.find(r=>r.route===route);
 const conflict=!pending&&draft&&draft.revision!==revision;
 const dirty=!!draft&&(route!==current?.route||model!==current?.model);
 const active=running??(data?.active?{workspaceId:w,actorId:a,operationId:data.active.operationId,expectedRevision:data.active.revision}:null);
 const disabled=!data||saving||!!pending;
 async function save(){
  if(!selected||!model||conflict||saving)return;
  const input=pending??{workspaceId:w,actorId:a,expectedRevision:revision,operationId:crypto.randomUUID(),route,provider:selected.provider,model};
  generation.current++;saveBusy(true);remember(input);fail('');notify('');
  try{
   const result=await request(path+'/save',(x):x is SavedModel=>matches(x,input),input);
   generation.current++;
   setData(d=>d&&({...d,saved:result,latest:null}));edit(undefined);settle();
   await reload();
  }catch(e){
   if(e instanceof ManagementClientError&&e.code==='REVISION_CONFLICT'){settle();await reload();}
   else if(e instanceof ManagementClientError&&e.code==='OUTCOME_UNKNOWN'){unresolved.current=input;fail('本地保存结果待核对。检查权限与可用空间后，可用原操作核对并重试。');}
   else{settle();fail('保存未完成。请核对提供方和模型后重试。');}
  }finally{saveBusy(false);}
 }
 async function run(stop:boolean){
  if(!current||stop&&!active||!stop&&active)return;
  const input=stop?active!:{workspaceId:w,actorId:a,expectedRevision:revision,operationId:crypto.randomUUID()};
  if(stop)stopBusy(true);else track(input);
  fail('');
  try{
   await request(path+(stop?'/stop':'/check'),(x):x is ModelAttempt=>attempt(x)&&x.operationId===input.operationId&&x.revision===input.expectedRevision,input);
   await reload();
  }catch{
   await reload();
   if(!stop)fail('校验回执未收到，请核对原操作。刷新状态不会重新发送。');
   else fail('停止结果待核对，请刷新状态。');
  }finally{if(stop)stopBusy(false);else track(undefined);}
 }
 const last=data?.latest;
 const savedRoute=data?.routes.find(r=>r.route===current?.route&&r.provider===current.provider);
 const status=active&&active.expectedRevision===revision?'校验中':
  current&&!savedRoute?.models.some(m=>m.id===current.model)?'原服务或模型不可用':
  last?.state==='verified'&&!savedRoute?.available?'凭据不可用':last?labels[last.state]:current?'已保存，尚未校验':data?'未配置':'正在读取模型配置…';
 return <>
  <div className="ol-grid">
   <label className="field"><span>{uiText("模型提供方")}</span><select aria-label={uiText("模型提供方")} value={route} disabled={disabled}
    onChange={e=>edit({route:e.target.value,model:'',revision:draft?.revision??revision})}>
    <option value="">{uiText("请选择提供方")}</option>
    {route&&!selected&&<option value={route}>{uiText("原服务不可用")}</option>}
    {data?.routes.map(r=><option key={r.route} value={r.route}>{r.label}</option>)}</select></label>
   <label className="field"><span>{uiText("模型标识")}</span><select aria-label={uiText("模型标识")} value={model} disabled={disabled||!selected}
    onChange={e=>edit({route,model:e.target.value,revision:draft?.revision??revision})}>
    <option value="">{uiText("请选择模型")}</option>
    {model&&!selected?.models.some(m=>m.id===model)&&<option value={model}>{model}{uiText("（不可用）")}</option>}
    {selected?.models.map(m=><option value={m.id} key={m.id}>{m.id}</option>)}</select>
    <small>{uiText("由 Pi 目录或本机已配置的兼容服务提供。")}</small></label>
   <label className="field"><span>{uiText("凭据状态")}</span><input readOnly value={selected?.available?'本机专用凭据已配置':'未配置'}/>
    <small>{uiText("凭据由本机服务读取，无需在此输入密钥。")}</small></label>
  </div>
  <details><summary>{uiText("高级连接选项")}</summary><div className="ol-grid">
   <label className="field"><span>{uiText("服务地址")}</span><input readOnly value={selected?.baseUrl??''} placeholder={uiText("选择提供方后显示")}/><small>{uiText("自定义兼容地址与专用凭据由本机服务绑定。")}</small></label>
   <label className="field"><span>{uiText("处理位置")}</span><input readOnly value={!selected?'未选择':selected.baseUrl.startsWith('http://127.0.0.1:')?'本机服务':'远端服务'}/><small>{uiText("校验仅发送简短测试指令，不含业务资料。")}</small></label>
  </div></details>
  {conflict&&<div role="alert" className="callout warning ol-recovery"><p>{uiText("另一窗口已保存 ")}{current?.provider} / {current?.model}{uiText("。请核对当前选择。")}</p>
   <button className="text-link" type="button" onClick={()=>edit({...draft,revision})}>{uiText("保留选择并按最新版本编辑")}</button>
   <button className="text-link" type="button" onClick={()=>edit(undefined)}>{uiText("采用最新配置")}</button></div>}
  {notice&&<p role="status">{uiLabel(notice)}</p>}
  {error&&<div role="alert" className="callout warning ol-recovery">{uiLabel(error)} <button className="text-link" type="button" onClick={()=>void reload()}>{uiText("刷新状态")}</button></div>}
  <div className="ol-actions">
   <button type="button" className="btn primary" disabled={saving||!!conflict||!dirty||!selected?.models.some(m=>m.id===model)} onClick={()=>void save()}>
    {saving?uiText('正在保存…'):pending?uiText('核对并重试原保存'):uiText('保存模型配置')}</button>
   {active?<button type="button" className="btn" disabled={stopping} onClick={()=>void run(true)}>{stopping?uiText('停止中…'):uiText('停止校验')}</button>:
    <button type="button" className="btn" disabled={!current||disabled||dirty||!!conflict||!selected?.available||!selected.models.some(m=>m.id===model)} onClick={()=>void run(false)}>{uiText("校验已保存配置")}</button>}
   <span>{uiText("仅发送简短测试指令，可能产生少量费用。")}</span>
  </div>
  <div className="ol-model-state" role="status">
   <span className="badge subtle">{uiLabel(status)}</span>
   <div>{dirty&&<p>{uiText("当前模型选择未保存。")}</p>}
    {current&&<p>{uiText("本地已保存 ")}{current.provider} / {current.model} · {date(current.savedAt)}</p>}
    {active&&active.expectedRevision!==revision&&<p>{uiText("正在校验旧版本，结果仅归原配置。")}</p>}
    {last?.finishedAt&&<p>{uiText("最近校验 · ")}{date(last.finishedAt)}</p>}
    {last?.state==='unknown'&&!active&&<p>{uiText("上次校验未取得最终回执，未自动重发。")}</p>}
   </div>
  </div>
 </>;
}
