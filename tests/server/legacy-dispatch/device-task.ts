import {randomUUID} from 'node:crypto';
import type {RootCommands} from '../../../src/server/root-commands.ts';
import type {ContentCommands} from '../../../src/shared/content-contracts.ts';
import type {DeliveryMaterialInput} from '../../../src/shared/delivery-contracts.ts';
import type {ManualFactKind,PrepareHandoffInput} from '../../../src/shared/collaboration-contracts.ts';
import {agentNames,type Agent,type DeviceFile} from '../../../src/shared/devices.ts';
import {digest,ensure} from '../../../src/server/market-protocol.ts';
import {parseDelivery} from './agent-mail-execute.ts';
import {schedule} from '../../../src/server/agent-mail-schedule.ts';
import {checkedFiles,deviceResult,packet,type Packet} from './device-transfer.ts';

import type {Access} from '../../../src/shared/agent-mail-access.ts';
import type {Permit} from './device-access.ts';
export type Order={route?:'local'|'delegate';access?:Access;omitBackground?:boolean;task:string;revision:number;collaboration:number;version:number;tool:Agent;files:DeviceFile[];materials:string[];schedule:unknown;confirmed:boolean};
export function deviceTask(w:string,r:RootCommands,contents:ContentCommands,mail=false){
 const c=r.collaboration;
 async function save(name:string,b:Buffer,operationId:string,body=false){
  return (await contents.save({workspaceId:w,operationId,name,sizeBytes:b.length,sha256:digest(b),
   mediaType:body?'text/plain':'application/octet-stream',representation:body?{kind:'text',coverage:'full'}:{kind:'original_bytes'}},b)).content.id;
 }
 async function send(o:Order,name:string,commit:(data:Packet)=>void,permit?:Permit){
  ensure(o.confirmed===true&&Array.isArray(o.materials)&&o.materials.every(k=>typeof k==='string'&&k.startsWith('material:')));
  const v=c.view(w,o.task),prior=v.handoffs.at(-1);
  ensure(!v.currentHandoffId&&!v.priorHistoryUnknown);
  const confirmedAt=Date.now(),plan=schedule(o.schedule,confirmedAt,v.item.priority);
  if(!Array.isArray(o.files))throw Error('请检查随单材料。');
  const bytes=checkedFiles(o.files);
  const contentIds=[];
  for(const [i,b] of bytes.entries())contentIds.push(await save(o.files[i]!.name,b,randomUUID()));
  const input:PrepareHandoffInput={workspaceId:w,operationId:randomUUID(),id:o.task,expectedRevision:o.revision,
   expectedCollaborationRevision:o.collaboration,expectedBriefVersion:o.version,kind:prior?'reassign':'initial',predecessorId:prior?.id??null,
   ...(o.omitBackground?{omitBackground:true}:{}),recipient:name+' · '+(mail&&o.route==='delegate'?'交给对方':agentNames[o.tool]),visibility:'restricted',publicSummary:'',referenceKeys:o.materials,contentIds,
   requirementsConfirmed:true,note:mail&&o.route==='local'?'本机 Agent · 仅回原任务':mail?'邮件自主接单 · 仅回原发单邮箱':permit?'我的设备 · 本次授权 · '+(permit.choice.share?'核准范围回到原任务':'内容留在接单端'):'我的设备 · 仅随单材料与隔离计算 · 只回原任务'};
  await r.mailCollaboration.prepareDirect(input,h=>{
   const files=o.files.slice();
   for(const m of h.snapshot.materials??[]){
    if(!m.body?.trim())throw Error('所选材料没有可外发的文字正文：'+m.title);
    const b=Buffer.from(m.body);
    files.push({name:m.title+'.txt',sizeBytes:b.length,base64:b.toString('base64'),sha256:digest(b)});
   }
   commit(packet({workspace:w,handoff:h.id,...(permit?{permit,task:o.task}:{}),job:permit?.job??randomUUID(),authorizationId:randomUUID(),confirmedAt,...plan,
    title:h.snapshot.task.name,version:h.snapshot.brief.version,body:h.snapshot.brief.body,tool:o.tool,files},Date.now()));
  });
 }
 function base(id:string){
  const v=c.view(w,id);
  return {workspaceId:w,id,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
 }
 async function fact(id:string,p:Packet,kind:ManualFactKind,evidence:string){
  const follow=p.follow;
  if(follow){
   evidence='补交 · '+p.authorizationId.slice(0,12)+' · '+evidence;
   kind='progress';
  }
  if(c.view(w,id).facts.some(f=>f.handoffId===p.handoff&&f.kind===kind&&f.applied&&(!follow&&kind!=='progress'||f.evidence===evidence)))return;
  await r.mailCollaboration.directFact({...base(id),handoffId:p.handoff,kind,evidence,occurredAt:null,
   materialsProvided:kind==='sent',rightsDisposition:kind==='stopped'?'本轮不再执行':'',priorStateBasis:''});
 }
 function gap(id:string,p:Packet,source?:string){
  const v=c.view(w,id);
  if(v.currentHandoffId!==p.handoff||v.adoptedHandoffId!==p.handoff||['done','terminated'].includes(v.item.status))return;
  for(const d of r.deliveries.list(w,id).deliveries){
   if(d.handoffId!==p.handoff||d.supersededBy||d.review?.decision!=='supplement')continue;
   if(source!==undefined&&r.deliveries.metadata(w,id,d.id,d.version).operationId!==source)continue;
   const a=r.acceptance.view(w,id,d.id,d.version);
   const g=a.gaps.find(x=>x.reviewId===a.current?.id&&!a.responses.some(y=>y.gapId===x.id));
   if(g)return {gap:g.id,note:g.note,deliveryId:d.id,version:d.version};
  }
 }
 function follow(id:string,p:Packet,key:string,source:string,choice?:Pick<Order,'materials'|'schedule'|'files'>,permit?:Permit){
  ensure(source);
  const g=gap(id,p,source);
  ensure(g&&g.gap===key);
  const now=Date.now();
  const files=choice?[...choice.materials.map(k=>{const file=p.files.find(f=>f.name===k);ensure(file);return file;}),...choice.files]:[];
  const timing=schedule(choice?.schedule??{hours:24,runMinutes:120},now,c.view(w,id).item.priority);
  const {permit:previous,task:previousTask,...basePacket}=p;
  return packet({...basePacket,...timing,files,...(permit?{permit,task:id}:{}),job:permit?.job??randomUUID(),authorizationId:randomUUID(),follow:g,confirmedAt:now},now);
 }
 async function verify(id:string,p:Packet){
  if(p.follow)ensure(gap(id,p)?.gap===p.follow.gap);
  const h=c.handoff(w,id,p.handoff).handoff;
  ensure(h.snapshot.brief.version===p.version&&h.snapshot.brief.body===p.body&&p.workspace===w);
  return r.mailCollaboration.verifyMarket(h);
 }
 async function deliver(id:string,p:Packet,result:string,ops:string[],local=false){
  const out=p.permit?.choice.compute&&!p.permit.choice.share?parseDelivery(result):deviceResult(result);
  const author=c.handoff(w,id,p.handoff).handoff.recipient;
  const d=r.deliveries;
  if(d.list(w,id).deliveries.some(x=>x.handoffId===p.handoff&&d.metadata(w,id,x.id,x.version).operationId===ops[0]))return;
  const materials:DeliveryMaterialInput[]=[{kind:'body',contentId:await save('交付正文.txt',Buffer.from(out.body),ops[1]!,true),required:true}];
  for(const [i,f] of out.files.entries())materials.push({kind:'file',contentId:await save(f.name,Buffer.from(f.base64,'base64'),ops[i+2]!),required:true});
  const b=base(id);
  await d.receive({workspaceId:w,taskId:id,expectedRevision:b.expectedRevision,expectedCollaborationRevision:b.expectedCollaborationRevision,
    operationId:ops[0]!,title:out.title,kind:out.kind,summary:out.summary,done:'',notDone:'',limits:'',source:{author,occurredAt:null},
    evidence:(local?'本机 Agent · '+agentNames[p.tool]:mail?'邮件自主接单':'我的设备')+' · 已核对本轮回传正文与原件',basis:{kind:'handoff',handoffId:p.handoff},materials,...(p.follow?{respondsTo:p.follow.gap,replaces:{deliveryId:p.follow.deliveryId,version:p.follow.version}}:{replaces:null})},{channelReceipt:true});
 }
 return {send,verify,fact,deliver,gap,follow};
}
