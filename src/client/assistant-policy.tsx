import {insightTitle,sourceTitle,uiText,uiLabel} from './language.ts';
import {useEffect,useMemo,useState} from 'react';
import {useHub} from './workspace-hub-state.ts';
import type {AssistantView,Grant,Limit,PolicyChange,PolicyView,Usage} from '../shared/assistant.ts';
import {assistantClient,assistantError} from './assistant-api.ts';
import {Dialog} from './ui.tsx';
import './writing.css';

export function usePolicy(w:string,a:string,observe=true){
 const api=useMemo(()=>assistantClient(w,a),[w,a]);
 const [policy,set]=useState<PolicyView>(),[error,fail]=useState('');
 useEffect(()=>{
  // The workspace hub can still be resolving the actor on a cold deep link.
  if(!observe||!w||!a)return;
  let live=true;
  function read(){api.policy().then(p=>{if(live)set(old=>old&&old.revision>p.revision?old:p);},e=>{if(live)fail(assistantError(e));});}
  const channel=new BroadcastChannel('aurora-policy-'+w+'-'+a);
  channel.onmessage=read;
  read();window.addEventListener('focus',read);window.addEventListener('aurora-policy',read);
  return ()=>{live=false;channel.close();window.removeEventListener('focus',read);window.removeEventListener('aurora-policy',read);};
 },[api,w,a,observe]);
 async function refresh(){
  const current=await api.policy();
  set(old=>old&&old.revision>current.revision?old:current);
  return current;
 }
 async function save(change:PolicyChange,c='',base=policy){
  if(!base)return;
  try{
   const next=await api.savePolicy(base.revision,change,c);
   set(next);fail('');
   const channel=new BroadcastChannel('aurora-policy-'+w+'-'+a);
   channel.postMessage(next.revision);channel.close();
   window.dispatchEvent(new Event('aurora-policy'));return next;
  }catch(e){fail(assistantError(e));window.dispatchEvent(new Event('aurora-policy'));return;}
 }
 return {api,policy,save,error,refresh};
}
type State=ReturnType<typeof usePolicy>;
const labels={case:'仅本 Case 指定节选',workspace:'工作空间内符合条件的资料',work:'仅当前工作及关联资料',custom:'自定义资料类别',once:'仅本次，不沿用之前的对话'};
// Local text-only composition uses a fresh thread and no context tools.
export function coversComposition(p:PolicyView){
 const g=p.grant;
 return p.valid&&p.state==='active'&&!!g&&(
  g.mode==='workspace'||g.mode==='custom'&&g.source==='space'||
  (g.mode==='work'||g.mode==='custom')&&g.object.startsWith('workspace:'));
}
export function Consent({view,policy:p,onClose,confirm,busy,textOnly=false}:{textOnly?:boolean;view:AssistantView;policy:PolicyView;onClose():void;confirm(g:Grant):void;busy:boolean}){
 const [mode,select]=useState<Grant['mode']>(textOnly?'once':'workspace'),[future,set]=useState(false),[knowledge,know]=useState(true),[business,work]=useState(true);
 const [source,origin]=useState<'attached'|'space'>(p.grant?.source??'attached'),[excluded,exclude]=useState<string[]>(p.grant?.excluded??[]),[excerpt,pick]=useState('');
 const filtered=['daily','portfolio'].includes(view.thread.target.part??'');
 const caseId=view.thread.target.part==='writing'&&p.objects.find(o=>o.key==='task:'+view.thread.target.object)?.parent?.slice(5);
 const materials=view.catalog.filter(x=>!x.key.startsWith('guide:')&&(view.thread.target.part==='check'||!x.key.startsWith('brief:'))).map(({key,title,level})=>({key,title,level}));
 if(view.thread.target.part!=='compose'&&(!filtered||future)&&(mode==='workspace'||mode==='custom'&&source==='space')){
  for(const o of p.objects){
   const key=o.version?o.key+':'+o.version:o.key;
   if((filtered||o.version||caseId&&o.parent==='case:'+caseId)&&!materials.some(x=>x.key===key))materials.push({key,title:o.name,level:'metadata'});
  }
 }
 const sourceId=(key:string)=>key.startsWith('focus:')?key.replace('focus:','case:'):/^(knowledge|material):[a-f0-9-]{36}:/u.test(key)?'knowledge:'+key.split(':')[1]:key;
 for(const key of p.grant?.excluded??[]){
  if(materials.some(m=>sourceId(m.key)===sourceId(key)))continue;
  const original=p.objects.find(x=>x.key===sourceId(key));
  materials.push({key,title:'原排除 · '+(original?.name??'其他工作的资料'),level:'metadata'});
 }
 function omitted(key:string){return excluded.some(k=>sourceId(k)===sourceId(key));}
 const excerpts=materials.filter(x=>x.level==='excerpt'&&x.key.startsWith('material:'));
 return <Dialog title={uiText("开启智能辅助")} onClose={onClose} busy={busy} description={uiText("仅为本人办理管理工作，模型调用可能产生费用。")}>
  <div className="dialog-body aw-form"><strong>{p.workspace} · {p.model||uiText('请先在 AI 辅助设置中确认模型和处理位置')}</strong>
  <p>{textOnly?uiText('仅提供本次选中的文字，未选中时提供当前输入。'):view.thread.target.part==='check'?uiText('仅核对本轮要求、交付正文及对应上次缺口和正文。编辑意见时提供当前意见。'):view.thread.target.part==='compose'?uiText('本次只提供任务名称及工作要求。'):view.thread.target.part==='plan'?uiText('本次提供拆解要求、待调整的候选值和按需读取的获准资料。'):uiText('资料在本机筛选，问题、所选文字及按需读取的资料交给上述模型服务处理。')}{uiText("默认排除本人备注、未获准来源和附件。不会授权交接或执行。")}</p>
  {(Object.keys(labels) as Grant['mode'][]).filter(k=>textOnly?k==='once':(k!=='case'||caseId)&&(!['daily','portfolio'].includes(view.thread.target.part??'')||!['work','custom'].includes(k))).map(k=><label key={k}><input type="radio" name="grant" checked={mode===k} onChange={()=>select(k)}/>{uiLabel(labels[k])}{k==='workspace'?uiText('（推荐）'):''}</label>)}
  {mode==='case'&&<><small>{uiText("只提供当前正文、任务及所选准确节选。请先在参考资料内选取节选，不延伸到新版或其他 Case。")}</small>
 <select aria-label={uiText("指定准确节选")} value={excerpt} onChange={e=>pick(e.target.value)}><option value="">{uiText("选择已选入稿件的节选")}</option>{excerpts.map(x=><option key={x.key} value={x.key}>{sourceTitle(x)}</option>)}</select></>}
 {mode==='custom'&&<><select aria-label={uiText("允许来源")} value={source} onChange={e=>origin(e.target.value as 'attached'|'space')}><option value="attached">{uiText("仅当前工作已关联来源")}</option><option value="space">{uiText("工作空间内获准来源")}</option></select><label><input type="checkbox" checked={business} onChange={()=>work(!business)}/>{uiText("任务背景与业务记录")}</label><label><input type="checkbox" checked={knowledge} onChange={()=>know(!knowledge)}/>{uiText("知识资产")}</label><small>{uiText("只在已勾选的类别及来源内使用。逐项恢复不会开启已关闭的类别。")}</small></>}
  {!textOnly&&(mode!=='case'||!!excluded.length)&&<details><summary>{uiText("逐项排除或恢复 · 已排除 ")}{excluded.length}{uiText(" 项")}</summary>
 {materials.map(x=><label key={x.key}><input type="checkbox" checked={!omitted(x.key)} onChange={()=>exclude(omitted(x.key)?excluded.filter(k=>sourceId(k)!==sourceId(x.key)):[...excluded,x.key])}/>{sourceTitle(x)}</label>)}
 <small>{uiText("排除节选同时排除原件及其他版本。只决定本次确认的上限，不能恢复上级禁止的内容。含受限依据的正文需要先核对。")}</small></details>}
 {mode!=='once'&&mode!=='case'&&<label><input type="checkbox" checked={future} onChange={()=>set(!future)}/>{filtered?uiText('授权全空间现有及后续符合条件的资料'):uiText('包含后续新增的符合条件资料')}</label>}
  {mode==='workspace'&&future&&<small>{uiText("允许跨工作发现时，助手可在本机为你长期保留获准业务经验，供本人跨案使用。可在使用范围中关闭发现或撤销授权。")}</small>}
  {filtered&&mode==='workspace'&&<small>{future?uiText('允许使用工作空间内全部符合条件的现有及新增资料。'):uiText('仅授权当前目录中勾选的工作。')}{uiText("本次只梳理所选范围。")}</small>}
  {textOnly?<small>{coversComposition(p)?uiText('只处理本次输入，原授权保持。'):p.grant&&p.grant.mode!=='once'?uiText('当前授权范围不含这次输入。确认后会将原授权改为仅本次。'):uiText('本次结束后不自动续用。')}</small>:<small>{uiText("未包含新增资料时，只使用本次目录里的来源。当前编辑稿随本人修改更新。可随时暂停或撤销，已提供的内容无法收回。")}</small>}</div>
  <footer className="dialog-footer"><button type="button" className="btn secondary" disabled={busy} onClick={onClose}>{uiText("暂不开启")}</button><button type="button" className="btn primary" disabled={busy||!p.model||mode==='case'&&(!excerpt||omitted(excerpt))} onClick={()=>confirm({mode,future,source,excluded,...(mode==='workspace'&&future?{memory:true}:{}),...(mode==='case'?{excerpt,caseId:caseId as string}:{}),knowledge:mode!=='custom'||knowledge,business:mode!=='custom'||business})}>{uiText("确认范围")}</button></footer>
 </Dialog>;
}
export function Limits({state,initial='',close}:{state:State;initial?:string;close():void}){
 const {policy:p,save}=state;
 const [only,filter]=useState(false),[q,query]=useState(''),[key,select]=useState(initial);
 const object=p?.objects.find(x=>x.key===key);
 const [rows,list]=useState<import('../shared/assistant.ts').OwnerMemory[]>([]),[failed,fail]=useState(false);
 const [note,edit]=useState(''),[stop,check]=useState(false);
 useEffect(()=>{
  let live=true;
  list([]);fail(false);
  state.api.memories().then(v=>{if(live)list(v)},()=>{if(live)fail(true)});
  return ()=>{live=false};
 },[state.api,p?.revision]);
 const entries=rows.map(row=>({...row,name:insightTitle(row.name,row.stopped)}));
 const memory=entries.find(x=>x.key===key);
 function choose(value:string){
  select(value);check(false);edit(rows.find(x=>x.key===value)?.qualification??'');
 }
 const [rule,set]=useState<Limit>({mode:'inherit',outbound:false});
 useEffect(()=>{set(p?.limits[key]??{mode:'inherit',outbound:false});},[p,key]);
 if(!p)return null;
 const parent=object?.parent&&p.limits[object.parent];
 const mode={local:'仅限本机',current:'仅当前工作使用',inherit:'遵循空间'};
 return <Dialog title={uiText("管理例外")} description={uiText("原件查看权限不变。上级和来源限制优先，子项只能进一步收紧。")} onClose={close}>
  <div className="dialog-body aw-form"><input aria-label={uiText("查找资料")} placeholder={uiText("按名称或编号查找")} value={q} onChange={e=>query(e.target.value)}/>
   <label><input type="checkbox" checked={only} onChange={()=>filter(!only)}/>{uiText("只看已有例外")}</label>
   <select aria-label={uiText("调整对象")} value={key} onChange={e=>choose(e.target.value)}><option value="">{uiText("选择 Case、任务、知识或经验")}</option>
   {p.objects.filter(o=>o.key===key||(!only||p.limits[o.key])&&o.name.includes(q)).map(o=><option key={o.key} value={o.key}>{o.name}</option>)}
   {entries.filter(o=>o.key===key||(!only||o.qualification||o.stopped)&&(o.name+' '+o.qualification).includes(q)).map(o=><option key={o.key} value={o.key}>{o.name}</option>)}</select>
   {failed&&<small role="alert">{uiText("经验暂时不可用，其他例外可照常调整。")}</small>}
   {memory&&<><strong>{memory.name}</strong>
    <label>{uiText("本人更正")}<textarea maxLength={800} value={note} disabled={stop||memory.stopped} onChange={e=>edit(e.target.value)}/></label>
    <label><input type="checkbox" checked={stop} onChange={e=>check(e.target.checked)}/>{memory.stopped?uiText('恢复使用这条经验'):uiText('停用这条经验')}</label>
    <small>{uiText("仅调整这条经验。原件和其他经验保持不变。")}</small></>}
   {object&&<><strong>{object.name}</strong>
   {parent&&<p>{uiText("上级 Case · ")}{uiLabel(mode[parent.mode])} {parent.outbound&&uiText('· 禁止外发')}</p>}
   {(Object.keys(mode) as Limit['mode'][]).map(m=><label key={m}><input type="radio" name="limit" checked={rule.mode===m} onChange={()=>set({...rule,mode:m})}/>{uiLabel(mode[m])}</label>)}
   <label><input type="checkbox" checked={rule.outbound} onChange={()=>set({...rule,outbound:!rule.outbound})}/>{uiText("另行禁止交接外发")}</label>
   <small>{uiText("仅限本机可继续手工查看和编辑，不交给模型。仅当前工作限制跨工作发现。实际提供还需核对原件及接收方。")}</small></>}
   {state.error&&<p role="alert">{uiLabel(state.error)}</p>}</div>
  <footer className="dialog-footer"><button className="btn secondary" onClick={close}>{uiText("取消")}</button><button className="btn primary" disabled={memory?!stop&&(memory.stopped||!note.trim()||note.trim()===memory.qualification):!object} onClick={()=>void save(memory?{type:'memory',key,action:stop?(memory.stopped?'restore':'stop'):'correct',qualification:stop?'':note}:{type:'limit',key,limit:rule}).then(v=>{if(v)close();})}>{uiText("保存例外")}</button></footer>
 </Dialog>;
}
export function AssistanceSettings({w,a}:{w:string;a:string}){
 const state=usePolicy(w,a),{api,policy:p,save}=state;
 const [panel,open]=useState(''),[rows,show]=useState<Usage[]>([]),[q,filter]=useState('');
 const [error,fail]=useState('');
 useEffect(()=>{
  if(panel!=='usage')return;
  let live=true;show([]);api.usage().then(r=>{if(live)show(r);},e=>fail(assistantError(e)));
  return ()=>{live=false;};
 },[api,p,panel]);
 const close=()=>open('');
 if(!p)return <p role="status">{uiLabel(state.error)||uiText('读取资料使用设置…')}</p>;
 const status=p.grant?.mode==='once'?'仅单次授权，下次重新确认':p.grant&&!p.valid?'处理方已变化，需重新确认':({active:'已授权',paused:'已暂停',revoked:'已撤销',off:'尚未开启'})[p.state];
 return <><section className="card aw-settings"><h2>{uiText("资料使用")}</h2><p>{uiText(status)} · {p.grant?uiLabel(labels[p.grant.mode]):uiText('首次使用时确认范围')} · {p.grant?.future?uiText('包含新增'):uiText('不含新增')}</p>
 <div className="brief-actions"><button className="btn secondary small" onClick={()=>open('manage')}>{uiText("管理授权")}</button><button className="btn secondary small" onClick={()=>open('limits')}>{uiText("管理例外")}</button><button className="btn secondary small" onClick={()=>open('usage')}>{uiText("使用记录")}</button></div>
 {p.grant&&<small>{uiText("本机筛选 · ")}{p.model} · {p.discovery?uiText('允许发现'):uiText('已暂停发现')}</small>}
 {state.error&&<p role="alert">{uiLabel(state.error)}</p>}</section>
 <CheckPreferences state={state} compact={false}/>
 {panel==='limits'&&<Limits state={state} close={close}/>}
 {panel==='manage'&&<Dialog title={uiText("管理授权")} onClose={close} description={uiText("撤销或暂停会停止后续提供，已经发送的内容无法收回。")}>
 <div className="dialog-body aw-form"><strong>{p.workspace} · {p.model||uiText('未配置模型')}</strong><p>{uiText(status)} · {p.grant?uiLabel(labels[p.grant.mode]):uiText('在需要智能辅助的工作里选择资料。')}</p>
 <label><input type="checkbox" checked={p.discovery} onChange={()=>void save({type:'discovery',value:!p.discovery})}/>{uiText("允许跨工作发现")}</label>
 {p.grant&&<><button className="btn secondary" disabled={!p.valid&&p.state==='paused'} onClick={()=>void save({type:p.state==='paused'?'resume':'pause'})}>{p.state==='paused'?uiText('恢复智能辅助'):uiText('暂停智能辅助')}</button>
 <button className="btn secondary" onClick={()=>void save({type:'revoke'})}>{uiText("撤销授权")}</button></>}</div></Dialog>}
 {panel==='usage'&&<Dialog wide title={uiText("使用记录")} onClose={close} description={uiText("最近 100 条。本机检索不等于模型接收。服务返回成功仅说明该次请求被接收。")}>
 <div className="dialog-body aw-form"><input placeholder={uiText("工作、资料、时间、用途或接收方")} aria-label={uiText("筛选记录")} value={q} onChange={e=>filter(e.target.value)}/>
 {uiLabel(error)||!rows.length&&uiText('暂无记录')}{rows.map((r,i)=>{
 const title=p.objects.find(o=>o.key===r.object)?.name??'本工作空间';
 return (title+JSON.stringify(r)).includes(q)&&<details key={i}><summary>{r.state} · {title} · {r.purpose} · {r.recipient} · {new Date(r.at).toLocaleString()}</summary>
 <pre>{r.passages.join('\n')||uiText('不展示原文')}</pre></details>;
 })}</div></Dialog>}</>;
}
export function ObjectLimit({target}:{target:string}){
 const hub=useHub(),[open,set]=useState(false);
 if(!hub?.data)return null;
 return <><button className="text-link" onClick={()=>set(true)}>{uiText("资料限制")}</button>
 {open&&<ScopedLimit w={hub.data.workspaceId} a={hub.data.actor.id} initial={target} close={()=>set(false)}/>}</>;
}
function ScopedLimit({w,a,initial,close}:{w:string;a:string;initial:string;close():void}){
 const state=usePolicy(w,a);
 return state.error?<span role="alert">{uiLabel(state.error)}</span>:<Limits state={state} initial={initial} close={close}/>;
}

export function DeliveryPreferences({w,a}:{w:string;a:string}){
 const state=usePolicy(w,a);
 return <CheckPreferences state={state} compact/>;
}
export function CheckPreferences({state,compact,inline=false}:{state:State;compact:boolean;inline?:boolean}){
 const {policy:p,save}=state;
 const [open,set]=useState(false),[enabled,toggle]=useState(false);
 const [values,edit]=useState({first:p?.checks?.first??true,follow:p?.checks?.follow??true,draft:p?.checks?.draft??false,requests:0});
 if(!p)return null;
 function show(on:boolean){
  const c=p?.checks;
  edit({first:c?.first??true,follow:c?.follow??true,draft:c?.draft??false,requests:c?.requests??0});
  toggle(on);set(true);
 }
 const close=()=>set(false);
 if(inline)return <div className="sx-form">
 <small>{uiText("处理方　")}{p.model||uiText('尚未配置模型')}</small>
 <p>{uiText("只核对开启后收到的合资格正文，不读附件，也不会自动验收。一次核对可能使用多次请求。")}</p>
 {p.auto&&<p>{uiText("剩余 ")}{p.checks?.requests??0}{uiText(" 次 ")}<button className="text-link" onClick={()=>void save({type:'auto',value:false})}>{uiText("关闭自动核对")}</button></p>}
 <label>{uiText("模型请求上限")}<input type="number" min={2} max={1000} value={values.requests||''} onChange={e=>edit({...values,requests:Number(e.target.value)})}/></label>
 <small>{uiText("总次数，替换原额度。剩余不足 2 次不启动。")}</small>
 <details><summary>{uiText("核对范围")}</summary>
 {([['first','首交核对'],['follow','补交复核'],['draft','准备补充意见']] as const).map(([key,label])=>
  <label key={key}><input type="checkbox" checked={values[key]} onChange={()=>edit({...values,[key]:!values[key]})}/>{uiLabel(label)}</label>)}</details>
 {(!p.valid||!p.grant?.future||!p.grant.business||p.state!=='active')&&<p>{uiText("需要包含新增业务资料的有效授权。可继续手工验收。")}</p>}
 {state.error&&<p role="alert">{uiLabel(state.error)}</p>}
 <div className="sx-end"><button className="sx-main" disabled={!p.valid||!p.grant?.future||!p.grant.business||p.state!=='active'||!p.model||!Number.isSafeInteger(values.requests)||values.requests<2||values.requests>1000||!values.first&&!values.follow}
 onClick={()=>void save({type:'checks',...values}).then(ok=>{if(ok)edit({...values,requests:0})})}>{p.auto?uiText('替换限额'):uiText('同意并开启')}</button></div>
 </div>;
 const summary=p.auto&&p.checks?uiText('剩余 ')+p.checks.requests+uiText(' 次自动请求'):uiText('自动核对未启用');
 return <>{compact?<button type="button" className="text-link small" onClick={()=>show(!!p.auto)}>{uiText("办理偏好")}</button>:
 <section className="card aw-settings aw-form"><h2>{uiText("自动辅助")}</h2>
 <label><input type="checkbox" checked={p.tips} onChange={()=>void save({type:'tips',value:!p.tips})}/>{uiText("知识本地提示")}</label>
 <label><input type="checkbox" checked={p.auto} onChange={()=>p.auto?void save({type:'auto',value:false}):show(true)}/>{uiText("收到交付后自动核对")}</label>
 <small>{summary}{uiText(" · 不授予执行、接收或验收权限")}</small>
 <button className="text-link" onClick={()=>show(p.auto)}>{uiText("办理偏好")}</button></section>}
 {open&&<Dialog title={uiText("办理偏好")} onClose={close}><div className="dialog-body aw-form">
 <strong>{uiText("交付核对 · 可能消耗额度")}</strong>
 <label><input type="checkbox" checked={enabled} onChange={e=>toggle(e.target.checked)}/>{uiText("自动核对新交付和补交成果")}</label>
 <small>{p.model||uiText('尚未配置模型')}{uiText(" · 仅处理明确采用且已授权的新接收正文，关闭不补跑。附件请另核。")}</small>
 {enabled&&<><div>{([['first','首交核对'],['draft','准备补充意见'],['follow','补交复核']] as const).map(([key,label])=>
 <label key={key}><input type="checkbox" checked={values[key]} onChange={()=>edit({...values,[key]:!values[key]})}/>{uiLabel(label)}</label>)}</div>
 <label className="field">{uiText("自动模型请求上限")}<input type="number" min="2" max="1000" aria-label={uiText("自动模型请求上限")} value={values.requests||''} onChange={e=>edit({...values,requests:Number(e.target.value)})}/></label>
 <small>{uiText("填写本次可用总次数，替换剩余额度。剩余不足 2 次不启动。读取资料后的继续请求也计入，一次核对可能多次请求。实际费用由服务方计算。用完后可手动核对。")}</small>
 {(!p.valid||!p.grant?.future||!p.grant.business||p.state!=='active')&&<p>{uiText("需有包含新增业务资料的有效授权才能自动执行。")}</p>}</>}
 {state.error&&<p role="alert">{uiLabel(state.error)}</p>}</div>
 <footer className="dialog-footer"><button className="btn secondary" onClick={close}>{uiText("取消")}</button>
 <button className="btn primary" disabled={enabled&&(!p.model||!Number.isSafeInteger(values.requests)||values.requests<2||values.requests>1000||!values.first&&!values.follow)}
 onClick={()=>void save(enabled?{type:'checks',...values}:{type:'auto',value:false}).then(v=>{if(v)close();})}>{uiText("保存偏好")}</button></footer></Dialog>}</>;
}
