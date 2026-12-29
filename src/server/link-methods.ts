import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import {emptyKnowledgeSnapshot,knowledgeDraft} from '../shared/knowledge-contracts.ts';
import type {RootCommands} from './root-commands.ts';
import {requestDigest,runOperation,runOperationInTransaction} from './reliable-operations.ts';
import {fields,requireLink,uid,type Input} from './link-work.ts';
import type {Method} from '../shared/personal-link.ts';
import {confirmedMethod,outcomeFact} from './knowledge-impact.ts';
import {readPolicy} from './assistant-policy.ts';

const contract='aurora.link-method/1';
export function linkedMethods(db:DatabaseSync,w:string,actor:LocalActor,r:RootCommands,
 method:(id:string,version:number)=>Method|undefined,read:(id:string)=>Method[],attach:(a:Input,check:()=>void)=>void){
 function current(a:Input,reason='STALE'){
  uid(a.method);requireLink(typeof a.version==='number');
  const m=method(a.method,a.version);
  requireLink(m&&m.fingerprint===a.fingerprint,reason);
  return m;
 }
 function stored(key:string){
  const row=db.prepare('SELECT result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,key);
  return row&&JSON.parse(String(row.result_json));
 }
 function recover(a:Input,check:()=>void){
  fields(a,'op operation method version fingerprint');
  uid(a.operation);check();
  const record=stored(a.operation);
  if(!record)return {state:'absent'};
  requireLink(record.contract==='aurora.method-reuse/1'&&record.fingerprint===a.fingerprint);
  const task=stored(record.create);
  if(!task)return {state:'absent'};
  const live=r.get('task',w,task.id);
  requireLink(live.caseId===record.caseId);
  if(a.op==='finishReference'){
   const m=current(a);
   if(!read(task.id).some(x=>x.fingerprint===m.fingerprint)){
    requireLink(live.revision===task.revision,'STALE');
    attach({op:'attach',operation:record.ref,id:task.id,revision:0,method:m.id,version:m.version},check);
   }
  }
  const committed=read(task.id).some(x=>x.fingerprint===record.fingerprint);
  return {id:task.id,name:live.name,caseId:live.caseId,state:committed?'committed':'reference'};
 }
 function reuse(a:Input,check:()=>void){
  fields(a,'op caseId revision name body operation attach method version fingerprint');
  const {caseId,revision,name,body,operation,attach:ref}=a;
  uid(caseId);uid(operation);uid(ref);
  requireLink(typeof revision==='number'&&typeof name==='string'&&!!name.trim()&&typeof body==='string'&&!!body.trim()&&operation!==ref);
  check();
  const m=current(a,stored(operation)?'STALE':'METHOD_UNAVAILABLE');
  const keys=runOperation(db,w,actor,operation,{action:'method-reuse',input:a},()=>({contract:'aurora.method-reuse/1',create:randomUUID(),ref,caseId,fingerprint:m.fingerprint}),code=>{throw Error(code)});
  const task=r.createTask({workspaceId:w,operationId:keys.create,caseId,expectedCaseRevision:revision,name,initialBrief:{body,references:[],providedBy:''}});
  const live=r.get('task',w,task.id);
  requireLink(live.caseId===caseId);
  try{
   if(!read(task.id).some(x=>x.fingerprint===m.fingerprint)){
    requireLink(live.revision===task.revision,'STALE');
    attach({op:'attach',operation:ref,id:task.id,revision:0,method:m.id,version:m.version},check);
   }
   return {id:task.id,state:'committed'};
  }catch{return {id:task.id,state:'reference'}}
 }
 function validBasis(id:string,d:Awaited<ReturnType<typeof r.deliveries.detail>>){
  if(d.delivery.basis.kind==='local-assessment')return true;
  if(!d.linkedSubmission)return false;
  const v=r.collaboration.view(w,id),round=d.delivery.basis.handoffId;
  return v.currentHandoffId===round&&v.adoptedHandoffId===round&&r.briefs.view(w,id).current?.version===d.delivery.basis.brief.version;
 }
 async function eligible(id:string,delivery:string,version:number,review:string){
  const d=await r.deliveries.detail(w,id,delivery,version);
  return !!d.body&&!d.body.noticeOnly&&d.completeOriginal&&!d.supersededBy&&
   validBasis(id,d)&&r.acceptance.view(w,id,delivery,version).current?.id===review;
 }
 async function publish(a:Input,check:()=>void){
  fields(a,'op id deliveryId version reviewId method operation name body scope prior checked');
  const {id,deliveryId,version,reviewId,method:asset,operation,name,body,scope,prior}=a;
  uid(id);uid(deliveryId);uid(reviewId);uid(asset);uid(operation);
  requireLink(a.checked===true&&typeof version==='number'&&typeof name==='string'&&typeof body==='string'&&body.trim()&&typeof scope==='string'&&scope.trim());
  const request={contract,input:a};
  const old=db.prepare('SELECT request_digest,result_json FROM root_operations WHERE workspace_id=? AND actor_id=? AND id=?').get(w,actor.id,operation);
  if(old){
   requireLink(old.request_digest===requestDigest(w,actor,request),'OPERATION_CONFLICT');
   return JSON.parse(String(old.result_json));
  }
  const origin={kind:'delivery' as const,taskId:id,record:deliveryId,version};
  const previous=prior===undefined?undefined:read(id).find(x=>x.id===asset&&x.fingerprint===prior);
  requireLink(prior===undefined||previous,'STALE');
  const n=previous?.version??0;
  const baseline=previous?r.knowledge.version(w,asset,n):null;
  const snapshot=baseline?knowledgeDraft(baseline.version.snapshot):emptyKnowledgeSnapshot();
  requireLink(!previous||previous.name===name&&previous.summary.trim()!==body.trim(),'INVALID_INPUT');
  const d=await r.deliveries.detail(w,id,deliveryId,version);
  requireLink(d.body&&!d.body.noticeOnly&&d.completeOriginal&&!d.supersededBy&&validBasis(id,d),'MATERIAL_UNAVAILABLE');
  requireLink(body.trim()!==d.body.text?.trim(),'INVALID_INPUT');
  const sources=snapshot.sources??[];
  sources.push({kind:'delivery',workspaceId:w,taskId:id,deliveryId,version,materialId:d.body.materialId,contentId:d.body.contentId,receiptId:null});
  const verify=()=>{
   check();
   const fact=outcomeFact(db,w,actor.id,origin),limits=readPolicy(db,w,actor.id).limits;
   requireLink(fact&&validBasis(id,d)&&!confirmedMethod(db,w,actor.id,origin)&&r.acceptance.view(w,id,deliveryId,version).current?.id===reviewId,'STALE');
   const blocked=(key:string)=>limits[key]?.outbound||limits[key]?.mode==='local';
   requireLink(!blocked('task:'+id)&&!blocked(fact.parent));
   if(previous)requireLink(method(asset,n)?.fingerprint===prior,'STALE');
  };
  verify();
  const result=await r.knowledge.confirm({workspaceId:w,id:asset,expectedRevision:baseline?.item.revision??0,baseVersion:n,expectedVersion:n,
   operationId:randomUUID(),reason:'从已验收成果提炼',snapshot:{...snapshot,name,category:'方法知识',body,summary:body,scope,
    outcomes:[...snapshot.outcomes??[],origin],sources}},undefined,receipt=>{
     verify();
     runOperationInTransaction(db,w,actor,operation,request,()=>({contract,id:asset,version:n+1,fingerprint:receipt,reviewId}),code=>{throw Error(code)});
    });
  return {contract,id:asset,version:result.version.version,fingerprint:result.version.fingerprint,reviewId};
 }
 return {publish,reuse,current,recover,eligible};
}
