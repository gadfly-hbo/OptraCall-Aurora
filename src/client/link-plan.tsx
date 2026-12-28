import {useEffect,useState} from 'react';
import {uiText} from './language.ts';
import {Sheet} from './six-layer.tsx';
import {request,LinkManager} from './personal-link.tsx';

type Receipt={digest:string;confirmed:boolean;stale:boolean;expires:number;goal:null|{name:string;version:number;criterion:string};
 lines:{line:string;name:string;body:string;date:string;strategyName?:string;duplicate:boolean;taskId?:string;code?:string;
 state:string;methodUnavailable:boolean;method?:{name:string;version:number}}[]};
function planKey(){return /^#buddy-plan\/([a-f0-9-]{36})$/.exec(location.hash)?.[1]??''}
export function CaseLink({id,name,changed,go}:{id:string;name:string;changed():void;go(path:string):void}){
 const [guide,guideTo]=useState(false),[manage,show]=useState(false),[operation,open]=useState(planKey);
 useEffect(()=>{
  const sync=()=>open(planKey());
  window.addEventListener('hashchange',sync);
  return ()=>window.removeEventListener('hashchange',sync);
 },[]);
 function close(){
  if(planKey()===operation)history.replaceState(history.state,'',location.pathname+location.search);
  open('');changed();
 }
 return <>
  <button className="text-link" onClick={()=>show(true)}>{uiText('管理联用')}</button>
  <button className="text-link" onClick={()=>guideTo(!guide)}>{uiText('在 Buddy 规划')}</button>
  {guide&&<Sheet title={uiText('在 Buddy 规划')} close={()=>guideTo(false)}>
   <div className="link-box"><h3>{name}</h3>
    <p>{uiText('打开 WorkBuddy 中的 Aurora 面板，在「Case 总览」拆解本案。已有授权无需重新连接。')}</p>
    <p>{uiText('未见本案时，请选择当前 Case 并允许创建任务。')}</p>
    <button className="sx-main" onClick={()=>{guideTo(false);show(true)}}>{uiText('管理联用')}</button>
   </div>
  </Sheet>}
  {manage&&<Sheet title={uiText('本机 Agent')} close={()=>show(false)}><LinkManager caseId={id} close={()=>show(false)}/></Sheet>}
  {operation&&<Sheet title={uiText('确认任务计划')} close={close}>
   <Review key={id+operation} {...{id,name,operation,changed,go,close}}/>
  </Sheet>}
 </>;
}
function Review({id,name,operation,changed,go,close}:{id:string;name:string;operation:string;changed():void;go(path:string):void;close():void}){
 const [data,set]=useState<Receipt>(),[busy,lock]=useState(false),[error,tell]=useState('');
 const [rev,refresh]=useState(0);
 const failed=uiText('无法核对。请检查联用范围或回 Buddy 重新预览。');
 useEffect(()=>{
  let live=true;
  void request<Receipt>({op:'planStatus',id,operation}).then(v=>{if(live){set(v);tell('')}},()=>{if(live){set(undefined);tell(failed)}});
  return ()=>{live=false};
 },[rev,id,operation]);
 const read=()=>{set(undefined);refresh(n=>n+1)};
 async function confirm(){
  if(busy||!data||planKey()!==operation)return;
  lock(true);
  try{
   const v=await request<Receipt>({op:'confirmPlan',id,operation,digest:data.digest});
   if(planKey()===operation){set(v);changed()}
  }catch{set(undefined);tell(uiText('提交结果待核，请先查原计划。'))}
  finally{lock(false)}
 }
 const complete=data?.lines.every(l=>l.state==='committed');
 const unknown=data?.lines.some(l=>l.state==='unknown');
 return <div className="link-box">
  <h3>{name}</h3>
  {error&&<p role="alert">{error}</p>}
  {data&&<>
   {data.goal&&<div className="link-tip">{data.goal.name} · V{data.goal.version}<p>{data.goal.criterion}</p></div>}
   {data.lines.map((l,i)=><section key={l.line}>
    <b>{i+1}. {l.name}</b>　{l.date} {l.strategyName}
    <p>{l.body}</p>
    {l.method&&<small>{l.method.name} · V{l.method.version}</small>}
    {l.methodUnavailable&&<small>{uiText('方法不可用，请重新核对。')}</small>}
    {l.duplicate&&!l.taskId&&<p className="link-tip">{uiText('本案有同名项，继续将另建任务。')}</p>}
    {l.taskId&&<button className="text-link" onClick={()=>{close();go('/tasks/'+l.taskId)}}>{l.code} · {uiText('说明书')} V1</button>}
    {data.confirmed&&<small>{l.state==='committed'?uiText('已创建'):l.state==='unknown'?uiText('结果待核'):l.state==='reference'?uiText('已建单，引用待核'):uiText('未创建')}</small>}
   </section>)}
   <p role="status">{complete?uiText('已全部创建'):data.stale?uiText('本案已有变化，请回 Buddy 比较并重做未建项。'):data.confirmed?uiText('已保存的任务不会重复创建。'):uiText('所选项将写入本案，工作要求保存为正式说明书 V1。')}</p>
  </>}
  <div className="sx-end">
   <button onClick={close}>{complete?uiText('完成'):uiText('关闭')}</button>
   {error||unknown?<button disabled={busy} onClick={read}>{uiText('核对创建结果')}</button>:
    data&&!data.stale&&!complete&&<button disabled={busy||data.lines.some(l=>l.methodUnavailable)} className="sx-main" onClick={confirm}>{data.confirmed?uiText('仅续办未完成项'):uiText('创建所选项')}</button>}
  </div>
 </div>;
}
