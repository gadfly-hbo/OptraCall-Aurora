import {canonicalJson} from '../shared/canonical-json.ts';
import {useEffect,useRef,useState} from 'react';
import {createManagementClient,ManagementClientError} from './management-api.ts';
import {announceLocalChange} from './local-change.ts';
import {isAck,isCatalogue,record,uuid,instant,digest,validPlan,type ProvisionView,type Selection,type ProvisionOperation} from '../shared/cloud-knowledge.ts';

const endpoint='/api/workspace/provision',api=createManagementClient();
export const scopeLabel={full:'完整确认正文',metadata:'仅元数据',excerpt:'获准节选'};
export const phaseLabel={queued:'待发送',retry:'可核对原请求并重试',unknown:'结果待核对',confirmed:'服务已确认',cancelled:'已取消',blocked:'暂被阻止',failed:'未成功'};
export const pending=(op:ProvisionOperation)=>!['confirmed','cancelled','failed'].includes(op.phase);
function valid(x:unknown,w:string):x is ProvisionView{
 return record(x)&&x.contract==='aurora.provision/1'&&x.workspaceId===w&&typeof x.actorId==='string'&&
  (x.route===null||digest(x.route))&&typeof x.verified==='boolean'&&typeof x.stale==='boolean'&&
  (x.catalogue===null||isCatalogue(x.catalogue)&&x.catalogue.workspaceId===w)&&Array.isArray(x.inFlight)&&x.inFlight.every(uuid)&&
  Array.isArray(x.operations)&&x.operations.every(o=>record(o)&&record(o.selection)&&o.workspaceId===w&&o.actorId===x.actorId&&
   o.contract==='aurora.provision-intent/1'&&digest(o.digest)&&instant(o.updatedAt)&&instant(o.queuedAt)&&typeof o.reason==='string'&&
   typeof o.phase==='string'&&Object.hasOwn(phaseLabel,o.phase)&&o.action===o.selection.action&&typeof o.destination==='string'&&typeof o.name==='string'&&
   validPlan({...o.selection,assetId:o.assetId,workspaceId:w,actorId:x.actorId,operationId:o.operationId,route:o.route})&&
   (o.phase==='confirmed'?isAck(o.receipt)&&o.receipt.digest===o.digest&&o.receipt.operationId===o.operationId:o.receipt===null));
}
export function useProvision(w:string,refresh=0){
 const [view,setView]=useState<ProvisionView>(),[busy,setBusy]=useState(false),[error,fail]=useState(''),[readError,readFailed]=useState(''),[notice,tell]=useState('');
 const generation=useRef(0),sending=useRef(false);
 const checked=(x:unknown):x is ProvisionView=>valid(x,w);
 async function load(){
  const id=++generation.current;
  try{const r=await api.request(endpoint,checked);if(id===generation.current){setView(r);readFailed('');}return r;}
  catch{if(id===generation.current)readFailed('暂时读不到提供与同步记录，未将上次结果视为当前授权。');}
 }
 useEffect(()=>{
  if(!w)return;
  function update(){if(!sending.current)void load();}
  function other(e:StorageEvent){if(e.key==='aurora.local-change:'+w||e.key?.startsWith('aurora.cloud.pending.'+w+'.'))update();}
  update();window.addEventListener('aurora:provision',update);window.addEventListener('storage',other);
  return ()=>{generation.current++;window.removeEventListener('aurora:provision',update);window.removeEventListener('storage',other);};
 },[w,refresh]);
 useEffect(()=>{
  const next=Math.min(...(view?.catalogue?.publications??[]).flatMap(p=>p.active.length&&p.access.expiresAt?[Date.parse(p.access.expiresAt)]:[]));
  if(!Number.isFinite(next)||view?.stale)return;
  const timer=setTimeout(()=>void load(),Math.max(0,Math.min(2147483647,next-Date.now())));
  return ()=>clearTimeout(timer);
 },[view]);
 async function run(actions:object[],message=''){
  if(!view||sending.current)return;
  sending.current=true;setBusy(true);fail('');tell('');generation.current++;
  let problem='',result:ProvisionView|undefined;
  try{
   for(const action of actions){
    try{
     result=await api.request(endpoint,checked,{workspaceId:w,actorId:view.actorId,route:view.route,...action});
     setView(result);readFailed('');
    }catch(e){
     problem=e instanceof ManagementClientError&&e.status===403?'没有对应范围的提供权限，请核对来源、主体和交接。':
      e instanceof ManagementClientError&&e.status===409?'原连接、授权顺序或操作已变化，请重读后核对。':
      e instanceof ManagementClientError&&e.status===400?'所选内容或范围无效，请核对原版。':'结果尚未核实。请先查看原操作，避免重复提供。';
     result=await load();
     if(actions.length===1)break;
    }
   }
   if(problem)fail(problem);else tell(message);
   const changed=result&&(result.route!==view.route||result.verified!==view.verified||
    result.catalogue?.checkedAt!==view.catalogue?.checkedAt||result.operations.length!==view.operations.length||
    result.operations.some((o,i)=>o.phase!==view.operations[i]?.phase));
   // Re-reading a rejected request is not a local mutation. Keep the mounted form and its original choices.
   if(changed){
    window.dispatchEvent(new Event('aurora:provision'));
    announceLocalChange(w);
   }
   return result;
  }finally{sending.current=false;setBusy(false);}
 }
 async function submit(assetId:string,selection:Selection,operationId:string,send:boolean){
  const next=await run([{assetId,operationId,...selection}]);
  const op=next?.operations.find(x=>x.operationId===operationId);
  if(!op||op.assetId!==assetId||op.route!==view?.route||canonicalJson(op.selection)!==canonicalJson(selection))return false;
  const state=send&&op.phase==='queued'?await run([{action:'continue',operationId}]):next;
  const current=state?.operations.find(x=>x.operationId===operationId);
  if(current?.phase==='confirmed'&&!state?.stale){
   const active=state?.catalogue?.publications.some(p=>p.id===operationId&&p.active.length);
   tell(current.action==='publish'?active?'云端已提供':'已核对原发布回执，请查看当前授权。':'撤回已确认');
  }
  else tell('本地已记录，请到提供与同步记录核对结果。');
  return true;
 }
 return {view,busy,error:readError||error,readError,notice,clearFeedback:()=>{fail('');tell('');},load,submit,run,sync:()=>run([{action:'sync'}],'已核对云端记录')};
}
export type ProvisionController=ReturnType<typeof useProvision>;
export function cloudSummary(c:ProvisionController,id:string,version?:number){
 const v=c.view;
 if(!v||c.error)return '云端待核对';
 const local=v.operations.filter(o=>o.assetId===id&&(!version||o.selection.action==='withdraw'||o.selection.version===version));
 if(local.some(o=>v.inFlight.includes(o.operationId)))return '处理中';
 const outstanding=local.find(pending);
 if(outstanding)return phaseLabel[outstanding.phase];
 if(local[0]?.phase==='failed')return '上次操作未成功';
 const rows=v.catalogue?.publications.filter(p=>p.assetId===id&&(!version||p.version===version))??[];
 const active=rows.filter(p=>p.active.length);
 if(active.some(p=>p.access.expiresAt&&Date.parse(p.access.expiresAt)<=Date.now()))return '授权到期待核对';
 if(!v.catalogue||v.stale)return v.route||v.operations.some(o=>o.assetId===id)?'云端待核对':'仅本地';
 if(!active.length)return rows.length?rows.every(x=>x.withdrawn.length===x.access.subjects.length)?'已撤回':'无有效授权':'仅本地';
 return active.some(x=>x.withdrawn.length||x.scope!=='full')?'部分提供':'云端已提供';
}
