import type {Insight} from './case-insights.ts';
import {createHash} from 'node:crypto';
import type {MaterialSnapshot} from '../shared/material-contracts.ts';
import type {AssistantAccess} from './assistant-tools.ts';

export type Document={effective?:string;known?:string;wrappedContext?:true;attachment?:Insight['attachment'];handoff?:{key:string;data:unknown}[];key:string;name:string;body:string;detail:string;kind:string};
export async function memoryDocument(api:AssistantAccess,w:string,key:string,pending=false):Promise<Document|undefined>{
 const policy=api.assistant.policy;
 async function selected(materials:readonly Pick<MaterialSnapshot,'reference'|'range'|'sourceFingerprint'|'bodySha256'>[]){
  const selections=[];
  for(const m of materials){
   const {snapshot,state}=await api.materials.read(w,m.reference,m.range);
   if(state!=='ready'||!snapshot.body||snapshot.sourceFingerprint!==m.sourceFingerprint||snapshot.bodySha256!==m.bodySha256)return;
   selections.push({version:'version' in m.reference?m.reference.version:undefined,range:m.range,body:snapshot.body});
  }
  return selections;
 }
 if(!key.startsWith('memory:outcome:')){
  const item=policy.recalled(key,[],true);
  if(!item)return;
  const data=JSON.parse(item.text);
  const selections=await selected('selections' in item&&item.selections?item.selections:[]);
  if(!selections)return;
  const timing='known' in item&&item.known?{known:item.known,effective:data.at}:{};
  const named=data.kind==='decision'&&!selections.length&&policy.named(key);
  if(named){
   const material=await api.deliveries.decisionMaterial?.(w,key);
   if(!material)return;
   const {attachment,...content}=material;
   const detail=JSON.stringify({context:data.context,referencedFile:named.name,version:named.reference.version,...content});
   return {key,...timing,name:item.title,body:data.observation,detail,kind:data.kind,attachment,wrappedContext:true};
  }
  const detail=selections.length?JSON.stringify({context:data.context,decisionVersion:Number(key.split(':').at(-1)),referencedSelections:selections}):data.context;
  return {key,...timing,name:item.title,body:data.observation,detail,kind:data.kind,...(selections.length?{wrappedContext:true as const}:{})};
 }
 const row=policy.outcomeRight(key,[],pending);
 if(!row)return;
 if(pending&&row.hash&&policy.reviewed(key,row.hash))return;
 const {taskId,record,version,kind}=row.origin;
 const handoff=[];
 // Only use the immutable brief for this exact outcome. A later draft,
 // private notes and an unverified adopted dependency cannot supply it.
 const requirements=row.requirements;
 const dependencies=api.assistant.policy.dependencies(taskId,requirements);
 if(dependencies.some(k=>!k.startsWith('memory:')||!policy.currentMemory(k)))return;
 const selections=await selected(row.selections);
 if(!selections)return;
 const context={briefVersion:row.brief,review:row.review,requirements,...(row.inputs.length?{inputs:row.inputs}:{}),...(selections.length?{selections}:{})};
 for(const k of row.basisKeys){
  const item=policy.recalled(k,[]);
  if(!item)return;
  handoff.push({key:k,data:JSON.parse(item.text)});
 }
 if(kind==='self')return {key,name:row.name,handoff,body:row.text,detail:JSON.stringify(context),kind};
 const evidence=await api.deliveries.evidence?.(w,taskId,record,version);
 const doc=evidence?.detail;
 const returned=row.review?.decision==='supplement';
 if(returned&&evidence?.currentId!==row.review!.id)return;
 if(!doc?.completeOriginal||doc.supersededBy&&!returned||!doc.text||evidence?.basisState!=='ready')return;
 if(!row.hash||createHash('sha256').update(doc.text).digest('hex')!==row.hash)return;
 // Link a response only through its exact gap, original version and
 // still-valid review. A replacement by itself proves no such relation.
 const response=doc.response;
 if(response&&!returned){
  const prev=await api.deliveries.evidence?.(w,taskId,response.deliveryId,response.version);
  const gap=prev?.gaps.find(g=>g.id===response.gapId&&g.reviewId===prev.currentId);
  if(gap&&gap.basis.brief.version===row.brief&&gap.basis.handoffId===doc.delivery.basis.handoffId){
   const k=['memory','outcome','delivery',taskId,response.deliveryId,response.version,'supplement',gap.reviewId].join(':');
   const prior=await memoryDocument(api,w,k);
   if(prior)handoff.push({key:k,data:{review:gap.note,communication:prev!.communication,previous:prior.body.slice(0,800),length:prior.body.length}});
  }
 }
 return {key,name:row.name,handoff,body:doc.text,detail:(returned?'退回补充，非验收终版':pending?'已收到，未验收的交付正文':'已验收的交付正文')+'\n'+
  JSON.stringify({basis:doc.delivery.basis.kind,...(returned?{communication:evidence.communication,superseded:!!doc.supersededBy}:{}),...context}),kind};
}
