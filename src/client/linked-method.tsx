import {useEffect,useState} from 'react';
import {generation} from './workspace-generation.ts';
import {uiText} from './language.ts';
import {usePolicy} from './assistant-policy.tsx';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import type {LinkDetail,LinkManagement,Method,LinkedAgent,MethodKey} from '../shared/personal-link.ts';
import {MethodUsage,request,useRead} from './personal-link.tsx';
import {Sheet} from './six-layer.tsx';

type Source={w:string;actor:string;name:string;id:string;deliveryId:string;reviewId:string;version:number;text:string};
const keys=(m:Method)=>({method:m.id,version:m.version,fingerprint:m.fingerprint});
function targets(space:LinkManagement|undefined,id:string){
 return space?.agents.filter(g=>!g.paused&&g.scope.kind==='case'&&g.scope.id===id)??[];
}
function Permission({agents,pick,grant,m}:{agents:LinkedAgent[];pick(g:LinkedAgent|undefined):void;grant:LinkedAgent|undefined;m?:Method}){
 if(!agents.length)return null;
 return <>{agents.map(g=>{
  const has=m&&g.scope.methods.some(x=>x.id===m.id&&x.version===m.version);
  return <label key={g.agent}><input type="checkbox" disabled={!!has} checked={!!has||grant?.epoch===g.epoch} onChange={e=>pick(e.target.checked?g:undefined)}/>
   {uiText('允许本案 Buddy 使用此版摘要')} · {g.agent.slice(0,6)}</label>;
 })}</>;
}
async function share(g:LinkedAgent,m:Method){
 await request({op:'shareMethod',caseId:g.scope.id,agent:g.agent,epoch:g.epoch,...keys(m)});
}
const changed=()=>uiText('请重新核对来源、版本和权限后再试。');
const reuseLabel=()=>uiText('在新任务复用');
const cancel=()=>uiText('取消');
function Card({m}:{m:Method}){
 return <div className="sx-rule"><strong>{m.name} · V{m.version}</strong><p>{m.summary}</p>{m.scope&&<small>{uiText('适用范围')} · {m.scope}</small>}</div>;
}
export function Reuse({id,version,initial='',method,onReturn}:{id:string;version:number;initial?:string;method?:Method;onReturn?:()=>void}){
 const [open,show]=useState(false);
 const {state,failed,refresh}=useRead<LinkManagement>('manage');
 const m=state?.methods.find(x=>x.id===id&&x.version===version&&(!method||x.fingerprint===method.fingerprint));
 const [chosen,select]=useState<Method>();
 if(!state&&!open)return null;
 return <><button className="text-link" disabled={!m} onClick={()=>{select(m);show(true);refresh()}}>{reuseLabel()}</button>
 {!m&&state&&<small>{uiText('此版本已停用或受限，不能新建引用。')}</small>}
 {open&&(state&&chosen?<Create space={state} initial={initial} m={chosen} allowed={m?.fingerprint===chosen.fingerprint} close={()=>{show(false);onReturn?.()}}/>:
 <Sheet title={reuseLabel()} style="panel" close={()=>show(false)}>{failed||state?changed():uiText('核对中…')}</Sheet>)}</>;
}
function Create({space,initial,m,close,allowed}:{allowed:boolean;space:LinkManagement;initial:string;m:Method;close():void}){
 const [id,choose]=useState(initial),[name,title]=useState(''),[body,edit]=useState(''),[error,tell]=useState(''),[busy,lock]=useState(false);
 type Receipt={id:string;state:'reference'|'committed';caseId?:string;name?:string};
 const [grant,pick]=useState<LinkedAgent>(),[result,set]=useState<Receipt>();
 const key=['linked-method',generation,m.fingerprint].join('.');
 const [pending,remember]=useState(()=>localStorage.getItem(key)??'');
 const [sharing,needsShare]=useState(false);
 const outdated=!!grant&&!targets(space,id).some(g=>g.agent===grant.agent&&g.epoch===grant.epoch);
 const c=space.cases.find(x=>x.id===id);
 function clear(){
  if(localStorage.getItem(key)===pending)localStorage.removeItem(key);
  remember('');
 }
 async function authorize(g:LinkedAgent){
  try{await share(g,m);needsShare(false)}catch{needsShare(true);tell(uiText('任务已引用，授权待核对。'))}
 }
 async function verify(operation:string,finish=false){
  lock(true);tell('');
  try{
   const task=await request<Receipt|{state:'absent'}>({op:finish?'finishReference':'reuseStatus',operation,...keys(m)});
   if(task.state==='absent'){clear();tell(uiText('未创建任务，请重新核对。'));return}
   set(task);if(task.caseId)choose(task.caseId);
   if(task.name)title(task.name);
   if(grant&&task.state==='committed')await authorize(grant);
  }catch{tell(changed())}finally{lock(false)}
 }
 useEffect(()=>{if(pending)void verify(pending)},[]);
 async function create(){
  if(!c||pending||!allowed||outdated)return;
  const existing=localStorage.getItem(key);
  if(existing){remember(existing);await verify(existing);return}
  const operation=crypto.randomUUID();
  lock(true);tell('');
  try{
   localStorage.setItem(key,operation);remember(operation);
   const task=await request<Receipt>({op:'reuseMethod',operation,attach:crypto.randomUUID(),name,body,caseId:id,revision:c.revision,...keys(m)});
   set(task);
   if(task.state==='committed'&&grant)await authorize(grant);
  }catch(e){
   if(e instanceof Error&&e.message==='METHOD_UNAVAILABLE'){
    if(localStorage.getItem(key)===operation)localStorage.removeItem(key);
    remember('');tell(changed());
   }else tell(uiText('建单结果待核，请查询原操作。'));
  }finally{lock(false)}
 }
 const done=result?.state==='committed';
 function leave(){if(!busy){if(done&&!sharing)clear();close()}}
 return <Sheet style="panel" title={reuseLabel()} close={leave}>
 <div className="link-box sx-refine">{allowed?<Card m={m}/>:<p role="alert">{uiText('此版本已停用或受限，不能新建引用。')}</p>}
 {outdated&&!pending&&<button onClick={()=>pick(undefined)}>{uiText('授权已变化，清除旧选择')}</button>}
 {!pending?<fieldset disabled={busy||!allowed}>
 <label>Case<select value={id} onChange={e=>{choose(e.target.value);pick(undefined)}}><option value="">—</option>{space.cases.map(x=><option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}</select></label>
 <label>{uiText('任务名称')}<input data-focus type="text" value={name} onChange={e=>title(e.target.value)}/></label>
 <label>{uiText('新任务要求与验收标准')}<textarea rows={4} value={body} onChange={e=>edit(e.target.value)}/></label>
 <Permission agents={targets(space,id)} grant={grant} pick={pick} m={m}/>
 </fieldset>:<p>{name} · {c?.name} · {pending.slice(0,8)}</p>}
 {result&&<p role="status">{done?uiText('任务已创建并引用'):uiText('已建任务，引用待补')} · V{m.version}　<a className="text-link" onClick={()=>{if(done&&!sharing)clear()}} href={'/tasks/'+result.id}>{uiText('打开任务')}</a></p>}
 {error&&<p role="alert">{error}</p>}
 <footer><button onClick={leave} disabled={busy}>{done?uiText('完成'):cancel()}</button>
 {!pending?<button className="sx-main" disabled={busy||!allowed||outdated||!c||!name.trim()||!body.trim()} onClick={()=>void create()}>{uiText('创建并引用')}</button>:
 !done?<button className="sx-main" disabled={busy||!!result&&!allowed} onClick={()=>void verify(pending,!!result)}>{result?uiText('只补引用'):uiText('查询原操作')}</button>:
 sharing&&grant&&<button disabled={busy||!allowed||outdated} onClick={()=>void authorize(grant)}>{uiText('重试授权')}</button>}</footer>
 </div></Sheet>;
}
export function Refine(p:Source){
 const [open,show]=useState(location.hash==='#linked-task/'+p.deliveryId+'/'+p.version+'/'+p.reviewId);
 return <><button className="text-link" onClick={()=>show(true)}>{uiText('从成果提炼')}</button>
 {open&&<Extract {...p} close={()=>show(false)}/>}</>;
}
function Extract({w,actor,id,name,deliveryId,version,reviewId,text,close}:Source&{close():void}){
 const o={kind:'delivery' as const,taskId:id,record:deliveryId,version};
 const {api,save,policy}=usePolicy(w,actor);
 const space=useRead<LinkManagement>('manage'),task=useRead<LinkDetail>('read',id);
 const [revision,refresh]=useState(0);
 const [known,set]=useState<MethodKey|null>(),[receipt,keep]=useState<Method>();
 const [selected,choose]=useState<string>(),[title,rename]=useState(''),[draft,edit]=useState<string>(),[scope,limit]=useState('');
 const [grant,pick]=useState<LinkedAgent>(),[retry,again]=useState(false),[checked,check]=useState(false);
 const [busy,lock]=useState(false),[error,tell]=useState(''),[saved,note]=useState(false);
 const [ids]=useState(()=>({operation:crypto.randomUUID(),method:crypto.randomUUID()}));
 const body=draft??policy?.experiences?.[outcomeKey(o)]?.text??'';
 const cid=task.state?.caseId??'',agents=targets(space.state,cid);
 const refs=task.state?.refs.filter(x=>space.state?.methods.some(m=>x.fingerprint===m.fingerprint))??[];
 const first=refs[0]?.fingerprint??'';
 useEffect(()=>{
  if(selected===undefined&&space.state&&task.state)choose(first);
 },[selected,space.state,task.state,first]);
 const prior=refs.find(x=>x.fingerprint===selected);
 const ref=known??receipt;
 const published=space.state?.methods.find(x=>x.id===ref?.id&&x.version===ref.version);
 useEffect(()=>{let live=true;void api.confirmed(o).then(x=>{if(live)set(x.item)},()=>{if(live)tell(changed())});return()=>{live=false}},[api,id,deliveryId,version]);
 async function authorize(g:LinkedAgent,m:Method){
  try{await share(g,m);space.refresh();again(false);tell('')}
  catch{again(true);space.refresh();tell(uiText('已发布，授权未完成。核对后只重试授权。'))}
 }
 async function submit(only:boolean){
  lock(true);tell('');note(false);
  try{
   if(only){
    if(!await save({type:'experience',origin:o,text:body,ignored:true}))throw Error();
    note(true);return;
   }
   const label=prior?.name??title;
   const result=await request<Method>({op:'publishMethod',...ids,id,deliveryId,version,reviewId,name:label,body,scope,checked,
    ...(prior?{method:prior.id,prior:prior.fingerprint}:{})});
   const m={...result,name:label,summary:body,scope};
   keep(m);space.refresh();
   if(grant)await authorize(grant,m);
  }catch{tell(changed())}finally{lock(false)}
 }
 const active=receipt??published;
 const target=agents.find(g=>g.agent===grant?.agent);
 const invalidPrior=!!selected&&!prior;
 useEffect(()=>{
  if(!active&&!known&&!busy&&(invalidPrior||grant&&grant.epoch!==target?.epoch)){check(false);pick(undefined)}
 },[active,known,busy,invalidPrior,grant,target?.epoch]);
 const nowShared=!!published&&target?.scope.methods.some(x=>x.id===published.id&&x.version===published.version);
 useEffect(()=>{
  if(revision&&retry&&nowShared){again(false);tell('')}
 },[revision,retry,nowShared]);
 return <Sheet style="panel" title={uiText('从成果提炼')} close={()=>{if(!busy)close()}}>
 <div className="link-box sx-refine"><strong>{name} · {uiText('已验收交付')} V{version}</strong>
 <details><summary>{uiText('核对原文')}</summary><p>{text}</p></details>
 {active||known?<><p role="status">{uiText('已发布')} V{(active??known)?.version} · {uiText('原任务保留原引用')}{task.state?.refs.map(x=>' · V'+x.version)}</p>
 {published?<Card m={published}/>:changed()}
 {published&&!retry&&<p>{agents.filter(g=>g.scope.methods.some(m=>m.id===published.id&&m.version===published.version)).length?uiText('本案 Buddy 已获准使用此版摘要'):uiText('本案尚未共享此版摘要')}</p>}
 {retry&&target&&published&&<button disabled={busy} onClick={async()=>{lock(true);await authorize(target,published);lock(false)}}>{uiText('重试授权')} · {target.agent.slice(0,6)}</button>}
 {published&&[...task.state?.refs??[],published].map(v=><MethodUsage key={v.fingerprint+revision} id={v.id} version={v.version} go={path=>location.assign(path)}/>)}
 {ref&&<Reuse {...ref} {...(receipt?{method:receipt}:{})} initial={cid} onReturn={()=>{space.refresh();refresh(n=>n+1)}}/>}
 </>:<>
 <fieldset disabled={busy||known===undefined||selected===undefined}>
 {(refs.length>0||invalidPrior)&&<label>{uiText('提炼到')}<select value={invalidPrior?'expired':selected??''} onChange={e=>{choose(e.target.value);check(false);pick(undefined)}}>
 {invalidPrior&&<option value="expired" disabled>{uiText('原版本已受限，重新选择')}</option>}
 {refs.map(x=><option key={x.fingerprint} value={x.fingerprint}>{x.name} · V{x.version}</option>)}
 <option value="">{uiText('新方法')}</option></select></label>}
 {invalidPrior?null:prior?<Card m={prior}/>:<label>{uiText('方法名称')}<input type="text" value={title} onChange={e=>rename(e.target.value)}/></label>}
 <label>{uiText('本次改进 · 可复用摘要')}<textarea data-focus rows={3} value={body} onChange={e=>{edit(e.target.value);note(false);check(false)}}/></label>
 <label>{uiText('适用范围（仅独立端）')}<input type="text" value={scope} onChange={e=>{limit(e.target.value);check(false)}}/></label>
 <fieldset disabled={invalidPrior}>
 <label><input type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/>{uiText('已核对原文，移除报价和私人信息')}</label>
 <Permission agents={agents} grant={grant} pick={pick}/>
 </fieldset>
 </fieldset>
 {saved&&!busy&&<p role="status">{uiText('仅保留本次经验，未发布。')}</p>}
 <footer><button disabled={busy} onClick={close}>{cancel()}</button><button disabled={busy||!policy||!body.trim()} onClick={()=>void submit(true)}>{uiText('仅留经验')}</button>
 <button className="sx-main" disabled={busy||selected===undefined||invalidPrior||known!==null||!checked||!scope.trim()||!body.trim()||!text||!(prior||title.trim())||prior?.summary.trim()===body.trim()||!space.state||!task.state||!!grant&&grant.epoch!==target?.epoch} onClick={()=>void submit(false)}>{uiText('确认发布')}{!invalidPrior&&' V'+((prior?.version??0)+1)}</button></footer></>}
 {(error||task.failed||space.failed)&&<p role="alert">{error||changed()}</p>}</div></Sheet>;
}
