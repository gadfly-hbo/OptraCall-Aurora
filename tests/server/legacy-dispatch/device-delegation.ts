import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import type {Activity,Agent} from '../../../src/shared/devices.ts';
import {ensure,digest} from '../../../src/server/market-protocol.ts';
import {recordDisclosure} from './agent-mail-access.ts';
import {advanceDirect,developmentTask,type DirectEngineering} from './agent-mail-engineering.ts';
import {taskTools} from './agent-mail-task-tools.ts';
import {artifactBytes,type Source} from './agent-mail-resources.ts';
import {resolveScope,checkSource,current,shared,type Sharing} from './device-access.ts';
import {receive,width,type part,type Packet} from './device-transfer.ts';
import type {Approval} from '../../../src/shared/agent-mail-development.ts';
import {decodeProduct} from './agent-mail-sandbox.ts';

export type DeviceJob={key:string;peer:string;name:string;task:string;sum:string;raw:string;updated:number;detail:string;
 status:'waiting'|'partial'|'queued'|'running'|'held'|'stopped'|'finished'|'unknown';
 tool?:Agent;received?:boolean;attempted?:boolean;stop?:boolean;result?:string;ops?:string[];imported?:boolean;acked?:boolean;started?:boolean;
 binding?:string;download?:{hash:string;raw:string};activity?:Activity;outputs?:Record<string,string>;acceptedExtras?:Record<string,string>;decisions?:Record<string,string>;stageOps?:Record<string,string[]>};
export async function downloadResult(j:DeviceJob,hash:unknown,load:(index:number)=>Promise<ReturnType<typeof part>>,save:()=>void,paused:()=>boolean){
 ensure(j.received&&typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash)&&!j.stop);
 if(j.download?.hash!==hash)j.download={hash,raw:''};
 while(digest(j.download.raw)!==hash){
  if(paused())return;
  const index=j.download.raw.length/width;
  const chunk=await load(index);
  ensure(chunk.index===index&&chunk.sum===hash&&!j.stop);
  j.download.raw=receive(j.download.raw,chunk).raw;save();
 }
 return j.download.raw;
}
export function activity(a:Activity):Activity{
 const hidden=a.choice.compute&&a.choice.compute.visibility!=='model';
 return {choice:a.choice,labels:a.labels,history:hidden?(a.history.length?['已请求隔离计算，详情在接单端核对。']:[]):a.history.map(line=>line.replace(/Aurora-[\da-f-]+\.md/g,'报告')),...(a.pending?{pending:a.pending}:{}),...(a.offer?{offer:a.offer}:{})};
}
export function newActivity(a:Sharing,items:Source[],p:Packet):Activity{
 const {choice,initial}=resolveScope(a,items,p.permit!,p.tool);
 return {choice,labels:initial.map(x=>x.label),history:[]};
}
function directGrant(j:DeviceJob,p:Packet):DirectEngineering{
 return {channel:'direct',job:p.job,handoff:p.handoff,tool:p.tool,authorizationId:p.authorizationId,
  confirmedAt:p.confirmedAt,expiresAt:p.expiresAt,plan:p.plan,proof:j.sum};
}
export async function checkPublication(root:string,j:DeviceJob,p:Packet,x:Record<string,unknown>,save:()=>void){
 ensure((x.phase==='push?'||x.phase==='pr?')&&j.activity?.projects&&p.authorizationId===x.selection&&j.sum===digest(j.raw));
 const rows=j.activity.projects;
 await advanceDirect(root,{grant:directGrant(j,p),projects:()=>({rows,save}),deliver:()=>{throw Error();}},
  p.authorizationId,String(x.proof),x.phase,x.approval as Approval);
}
export function delegation(root:string,j:DeviceJob,a:Sharing,p:Packet,items:()=>Source[],save:()=>void,policy:()=>void,history:()=>number[][]){
 const g=p.permit!,v=j.activity!;
 const scope=resolveScope(a,items(),g,p.tool);
 const epochs=new Map(scope.extra.map(x=>[x.id,a.shared![x.id]!.epoch]));
 const check=()=>{
  policy();ensure(!j.stop&&!j.acked);
  resolveScope(a,items(),g,p.tool);
  for(const [id,epoch] of Object.entries(j.acceptedExtras??{})){
   const x=items().find(x=>x.id===id);
   ensure(x&&shared(a,x)&&current(a,x)&&a.shared![id]!.epoch===epoch);checkSource(x);
  }
 };
 function log(message:string){
  v.history=[message,...v.history].slice(0,60);j.updated=Date.now();save();
 }
 const asked=new Set<string>();
 async function ask(resource:string,reason:string,signal:AbortSignal){
  check();signal.throwIfAborted();
  const src=scope.extra.find(x=>x.id===resource);
  ensure(src&&!asked.has(resource)&&!v.pending&&typeof reason==='string'&&reason.trim()&&reason.length<=160);
  asked.add(resource);
  const req=v.pending={resource,label:src.label,reason:g.choice.share?reason:'现有资料不足，请核对是否允许追加这一项。',sequence:asked.size,until:Date.now()+90000,request:randomUUID()};
  log('等待追加 · '+src.label);
  try{
   while(Date.now()<req.until&&v.pending.allow===undefined){
    await delay(500,undefined,{signal});check();
   }
   if(v.pending.allow===true&&Date.now()<req.until){
    const epoch=epochs.get(resource);
    ensure(epoch&&shared(a,src)&&a.shared![resource]?.epoch===epoch);
    (j.acceptedExtras??={})[resource]=epoch;check();
    log('已追加 · '+src.label);return true;
   }
   log((v.pending.allow===false?'已拒绝 · ':'已到期 · ')+src.label);return false;
  }finally{delete v.pending;save();}
 }
 function retain(name:string,body:string|Buffer,stage:boolean,target=''){
  check();const id=randomUUID();
  (j.outputs??={})[id]=target;
  (v.reports??=[]).push({id,name,stage:stage&&!Buffer.isBuffer(body),sha:digest(body),size:Buffer.byteLength(body),at:new Date().toISOString()});
  save();
 }
 const rights={...scope,check,ask,log,retain,disclose(counts:number[]){
  check();ensure(scope.choice.compute?.visibility==='aggregate');recordDisclosure(root,history(),counts);
 }};
 const grant=directGrant(j,p);
 const projects=()=>({rows:v.projects??=[],save});
 function tools(){
  check();
  return scope.choice.development?developmentTask(root,grant,rights,policy):taskTools(root,p.authorizationId,rights,policy);
 }
 async function advance(x:Record<string,unknown>){
  ensure(j.status==='held'&&scope.choice.development&&x.selection===p.authorizationId);
  await advanceDirect(root,{grant,rights,projects,deliver:raw=>{j.result=raw;j.status='finished';}},p.authorizationId,String(x.proof),String(x.phase),x.approval as Approval);
  const r=v.projects![0]!;
  j.detail=r.share?r.message:'工程候选留在接单端。';
  if(!j.result&&r.phase==='done')j.status='stopped';
  save();
 }
 function bytes(id:string){
  check();const row=v.reports?.find(x=>x.id===id),out=items().find(x=>x.id===j.outputs?.[id]);
  ensure(row&&out&&out.kind==='output'&&g.choice.resources.includes(out.id));
  const b=artifactBytes(out,row.name,row.sha);ensure(b.length===row.size);
  return {row,b};
 }
 async function release(x:Record<string,unknown>){
  ensure(j.status==='held'&&g.choice.compute&&!g.choice.share&&typeof x.selection==='string'&&x.confirmed===true);
  const {row,b}=bytes(x.selection);
  if(x.action==='offer'){
   ensure(typeof x.final==='boolean'&&(!x.final||!row.stage)&&(!v.offer||v.offer.until<=Date.now()||v.offer.allow===false));
   v.offer={request:randomUUID(),file:row,final:x.final,until:Date.now()+900000};
   log('申请单件放行');return;
  }
  const o=v.offer;
  ensure(x.action==='release'&&o&&(!o.final||!row.stage)&&o.file.id===row.id&&o.request===x.request&&o.allow===true&&o.until>Date.now());
  const base64=b.toString('base64'),name=productName(row.name);
  await decodeProduct(name,base64);
  check();ensure(v.offer===o&&Date.now()<o.until&&bytes(row.id).b.equals(b));
  j.result=JSON.stringify({contract:'aurora.delivery/1',kind:o.final?'final':'stage',title:'隔离计算成果',summary:'已核对批准的单件文件',
   body:'本次仅交回已独立核准的文件。请核对原件。',files:[{name,base64,sha256:row.sha,sizeBytes:b.length}]});
  j.status='finished';log('已放行，等待原任务取回');
 }
 return {tools,projects,advance,release,check};
}

function productName(name:string){
 const key=name.split('.').at(-1)!;
 ensure(['csv','md','xlsx','png'].includes(key));
 return key==='md'?'report.md':key==='png'?'chart.png':'result.'+key;
}
export function decisionKey(j:DeviceJob,allow:boolean){
 const o=j.activity?.offer;ensure(o);
 return digest(JSON.stringify([j.peer,j.sum,j.task,o.request,o.file.id,o.file.sha,o.file.size,o.file.name,o.final,o.until,allow]));
}
export async function verifyReleased(j:DeviceJob,result:string){
 const o=j.activity?.offer;
 ensure(o?.allow&&(!o.final||!o.file.stage)&&o.until>Date.now()&&j.decisions?.[o.request]===decisionKey(j,true));
 const d=JSON.parse(result),f=d.files?.[0];
 ensure(d.body==='本次仅交回已独立核准的文件。请核对原件。'&&d.title==='隔离计算成果'&&d.summary==='已核对批准的单件文件');
 ensure(d.files.length===1&&d.kind===(o.final?'final':'stage')&&f.name===productName(o.file.name)&&
  f.sha256===o.file.sha&&f.sizeBytes===o.file.size&&digest(await decodeProduct(f.name,f.base64))===o.file.sha);
}
