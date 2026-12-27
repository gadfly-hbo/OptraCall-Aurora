import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import type {RootCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {DeliveryMaterial,DeliveryMaterialInput} from '../shared/delivery-contracts.ts';
import {file,hash} from './dispatch-files.ts';
import {runOperation,requestDigest,runOperationInTransaction} from './reliable-operations.ts';
import {substantiveBody} from './delivery-body.ts';

const contract='aurora.link-round/1';
type RecordOfWork={contract:string;agent:string;recipient:string;task:string;round:string;kind:'take'|'submit'};
function requireWork(ok:unknown,code='FORBIDDEN'):asserts ok{
 if(!ok)throw Error(code);
}
export function linkedOwner(db:DatabaseSync,w:string,id:string,round:string){
 return db.prepare(`SELECT json_extract(result_json,'$.agent') owner FROM root_operations
 WHERE workspace_id=? AND json_extract(result_json,'$.contract')=? AND json_extract(result_json,'$.task')=?
 AND json_extract(result_json,'$.round')=? AND json_extract(result_json,'$.kind')='take' LIMIT 1`).get(w,contract,id,round)?.owner;
}
// A file hash alone is never a delivery identity. The caller first binds the exact round and version.
export function sameOriginal(a:DeliveryMaterial[],b:Pick<DeliveryMaterial,'name'|'kind'|'expected'>[]){
 return a.length===b.length&&a.some(m=>m.kind==='body')&&a.every((m,i)=>{
  const n=b[i];
  return n&&n.kind===m.kind&&(m.kind==='body'||m.kind==='file'&&m.name===n.name)&&m.expected&&
   m.expected.sha256===n.expected?.sha256&&m.expected.sizeBytes===n.expected.sizeBytes;
 });
}
export function linkedRound(db:DatabaseSync,w:string,actor:LocalActor,r:RootCommands,contents:ContentCommands){
 function inspect(id:string,agent:string,recipient:string){
  const v=r.collaboration.view(w,id),brief=r.briefs.view(w,id).current;
  const h=v.handoffs.findLast(x=>x.recipient.toLowerCase()===recipient&&x.state.send==='sent'&&
   (x.id===v.currentHandoffId||x.kind==='update'&&x.predecessorId===v.currentHandoffId)&&x.briefVersion===brief?.version);
  if(!h||!['sent','received','accepted','running'].includes(h.state.external)||h.state.paused||h.state.blocked||
    v.item.status==='terminated'||!v.facts.some(f=>f.handoffId===h.id&&f.applied&&f.kind==='sent'&&['manual','email'].includes(f.source)))return;
  const owner=linkedOwner(db,w,id,h.id);
  const base={sequence:h.sequence,recipient,guard:{round:h.id,revision:v.item.revision,collaboration:v.revision,version:h.briefVersion}};
  if(!owner){
   if(h.state.accepted||v.item.status==='done')return;
   return {...base,state:'offered',update:h.kind==='update'};
  }
  if(owner!==agent||!h.state.accepted||v.adoptedHandoffId!==h.id||v.currentHandoffId!==h.id)return;
  const ds=r.deliveries.list(w,id).deliveries.filter(d=>d.handoffId===h.id&&!d.supersededBy&&d.kind==='final');
  if(ds.length>1)return {...base,state:'conflict'};
  const d=ds[0];
  if(!d)return v.item.status==='done'?undefined:{...base,state:'working'};
  const view=r.acceptance.view(w,id,d.id,d.version),review=view.current;
  const gap=view.gaps.find(g=>g.reviewId===review?.id&&!view.responses.some(z=>z.gapId===g.id));
  if(v.item.status==='done'&&review?.decision!=='accepted')return;
  const state=v.item.status==='done'?'done':review?.decision==='supplement'&&gap?'supplement':review?.decision??'review';
  return {...base,state,delivery:d.version,record:d.id,...(state==='supplement'&&gap?{note:gap.note,
   guard:{...base.guard,gap:gap.id,deliveryId:d.id,deliveryVersion:d.version}}:{})};
 }
 function prior(operation:string,agent:string,id:string,recipient:string,input?:object){
  const row=db.prepare('SELECT result_json,request_digest FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,operation);
  if(!row)return;
  const data=JSON.parse(String(row.result_json)) as RecordOfWork;
  if(input)requireWork(row.request_digest===requestDigest(w,actor,input),'OPERATION_CONFLICT');
  if(data.contract===contract&&data.agent===agent&&data.task===id&&data.recipient===recipient)return {state:'committed',kind:data.kind};
  if(input)throw Error('OPERATION_CONFLICT');
 }
 async function write(a:Record<string,unknown>,id:string,agent:string,recipient:string,check:()=>void){
  const {op,operation,round}=a;
  requireWork((op==='take'||op==='submit')&&typeof operation==='string'&&typeof round==='string','INVALID_INPUT');
  const request={contract,agent,recipient,input:a};
  const old=prior(operation,agent,id,recipient,request);
  if(old)return old;
  function current(){
   check();
   const x=inspect(id,agent,recipient);
   requireWork(x&&x.guard.round===round&&Object.entries(x.guard).every(([k,v])=>v===a[k])&&
    ['gap','deliveryId','deliveryVersion'].every(k=>!(k in a)||k in x.guard),'REVISION_CONFLICT');
   requireWork(op==='take'?x.state==='offered':['working','supplement'].includes(x.state),'REVISION_CONFLICT');
   return x;
  }
  const x=op==='take'?current():inspect(id,agent,recipient);
  requireWork(x&&x.guard.round===round,'REVISION_CONFLICT');
  // The public operation and its owner are recorded inside the business transaction.
  const beforeCommit=()=>{
   current();
   runOperationInTransaction(db,w,actor,operation,request,()=>({contract,agent,recipient,task:id,round,kind:op}),code=>{throw Error(code)});
  };
  const common={workspaceId:w,operationId:randomUUID(),expectedRevision:x.guard.revision,expectedCollaborationRevision:x.guard.collaboration};
  if(op==='take'){
   await r.collaboration.fact({...common,id,handoffId:round,kind:'update' in x&&x.update?'adopted':'accepted',
    evidence:'本人通过联用 WorkBuddy 承接本轮',occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''},{beforeCommit});
  }else{
   const body=a.body;
   requireWork(typeof body==='string'&&body.length<=12000,'INVALID_INPUT');
   const parts:{kind:'body'|'file';name:string;bytes:Buffer}[]=[];
   if(body.trim()){
    requireWork(substantiveBody(body),'INVALID_INPUT');
    parts.push({kind:'body',name:'成果正文.txt',bytes:Buffer.from(body)});
   }
   if(a.file!==undefined){
    const f=a.file as Record<string,unknown>;
    requireWork(f&&Object.keys(f).sort().join()==='data,name'&&typeof f.name==='string'&&typeof f.data==='string','INVALID_INPUT');
    const bytes=Buffer.from(f.data,'base64');
    requireWork(bytes.length<=256*1024&&bytes.toString('base64')===f.data,'INVALID_INPUT');
    file(f.name,bytes,null);
    parts.push({kind:'file',name:f.name,bytes});
   }
   requireWork(parts.length,'INVALID_INPUT');
   // The reply may have won the race while the local form was open. Record its
   // second origin only for the immediately preceding request on this exact handoff.
   if(x.state==='review'){
    const record=()=>({contract,agent,recipient,task:id,round,kind:op});
    return runOperation(db,w,actor,operation,request,()=>{
     check();
     const latest=inspect(id,agent,recipient);
     requireWork(latest?.state==='review'&&latest.guard.round===round&&latest.guard.version===a.version&&
      latest.guard.collaboration===a.collaboration&&latest.guard.revision===Number(a.revision)+1,'REVISION_CONFLICT');
     const d=r.deliveries.list(w,id).deliveries.find(y=>y.handoffId===round&&!y.supersededBy&&y.kind==='final');
     requireWork(d&&d.response?.gapId===a.gap&&d.replaces?.deliveryId===a.deliveryId&&d.replaces?.version===a.deliveryVersion,'REVISION_CONFLICT');
     const prior=r.deliveries.metadata(w,id,d.id,d.version);
     requireWork(prior.taskRevision===latest.guard.revision&&db.prepare(`SELECT 1 FROM root_operations WHERE workspace_id=? AND actor_id=?
      AND json_extract(result_json,'$.contract')='aurora.dispatch-feedback/1' AND json_extract(result_json,'$.delivery')=?`).get(w,actor.id,prior.operationId)
      &&sameOriginal(prior.materials,parts.map(p=>({kind:p.kind,name:p.name,expected:{sha256:hash(p.bytes),sizeBytes:p.bytes.length}}))),'REVISION_CONFLICT');
     return {...record(),state:'committed',delivery:d.id,version:d.version};
    },code=>{throw Error(code)});
   }
   current();
   const materials:DeliveryMaterialInput[]=[];
   for(const p of parts){
    current();
    const {content}=await contents.save({workspaceId:w,operationId:randomUUID(),name:p.name,sizeBytes:p.bytes.length,
     sha256:hash(p.bytes),mediaType:p.kind==='body'?'text/plain':'application/octet-stream',
     representation:p.kind==='body'?{kind:'text',coverage:'full'}:{kind:'original_bytes'}},p.bytes);
    materials.push({kind:p.kind,contentId:content.id,required:true});
   }
   current();
   await r.deliveries.receive({...common,taskId:id,basis:{kind:'handoff',handoffId:round},kind:'final',
    title:'WorkBuddy · '+(a.gap?'补交成果':'本机成果'),source:{author:'WorkBuddy',occurredAt:null},
    summary:body.slice(0,1000),done:'',notDone:'',limits:'',evidence:'本人通过本机联用提交，邮件传达另计',materials,
    ...(a.gap?{respondsTo:a.gap as string,replaces:{deliveryId:a.deliveryId as string,version:Number(a.deliveryVersion)}}:{replaces:null})},{beforeCommit});
  }
  check();
  return {state:'committed',kind:op};
 }
 return {inspect,prior,write};
}
