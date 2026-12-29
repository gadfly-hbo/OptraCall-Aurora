import {validExternal} from '../shared/delivery-verification.ts';
import {substantiveBody} from './delivery-body.ts';
import {randomUUID} from 'node:crypto';
import {dispatchText} from './dispatch-package.ts';
import {hash} from './dispatch-files.ts';
import type {ReplyComparison,EmailIntent,ReplyOriginal,ReplyFeedback} from '../shared/dispatch.ts';
import type {ManualFactKind} from '../shared/collaboration-contracts.ts';
import type {DeliveryMaterialInput} from '../shared/delivery-contracts.ts';
import type {RootCommands} from './root-commands.ts';
import {uuid} from '../shared/cloud-knowledge.ts';

function ensure(ok:unknown):asserts ok{if(!ok)throw Error('CHECK_FEEDBACK');}
// Keep the complete MIME archive. Only correlate the exact local body when
// Agent Mail appended the known quoted request and its entire service footer.
function receiptBody(sent:EmailIntent,msg:ReplyOriginal){
 const marker='\n\n\n---------- Original ----------\nFrom: '+sent.from+'\nSubject: '+sent.subject+'\n\n';
 const at=msg.text.indexOf(marker);
 if(at<=0||msg.from!==sent.to.toLowerCase()||!msg.from.endsWith('@agent.qq.com')||msg.subject!=='Re: '+sent.subject)return msg.text;
 const quote=msg.text.slice(at+marker.length);
 const layout=(s:string)=>s.replace(/[ \u00a0\n]+/gu,' ');
 const expected=dispatchText(sent.packet)+'\n此邮件由'+msg.from+'通过Agent Mail自动发送。举报退订';
 if(layout(quote)!==layout(expected))return msg.text;
 // The local submit may arrive before OR after the MIME registration.
 // Compare the same bytes in both orders; the full raw archive is untouched.
 return msg.text.slice(0,at);
}
const actions=['accepted','declined','started','progress','question','awaiting_reply','blocked','paused','stage','final'];
export async function feedback(root:RootCommands,task:string,value:ReplyFeedback){
 const input=structuredClone(value);
 const {workspaceId:w,key,roundId,action,digest}=input;
 ensure(uuid(task)&&uuid(w)&&uuid(roundId)&&typeof key==='string'&&/^[a-f0-9]{64}$/u.test(key)&&
  typeof digest==='string'&&/^[a-f0-9]{64}$/u.test(digest)&&input.verified===true&&typeof input.body==='boolean'&&actions.includes(action));
 const records=root.dispatchDirectory;
 const delivery=action==='final'||action==='stage';
 const response=input.response;
 if(response!==undefined)ensure(delivery&&response&&Object.keys(response).sort().join()==='deliveryId,gapId,version'&&
  uuid(response.deliveryId)&&uuid(response.gapId)&&Number.isSafeInteger(response.version)&&response.version>0);
 const msg=await records.archive.stored(w,task,key);
 const sent=records.sends(w,task,roundId)[0];
 ensure(sent?.registered&&sent.outcome?.state==='accepted'&&msg.digest===digest&&msg.to===sent.intent.from.toLowerCase()&&msg.from.length<=200);
 const body=input.body&&action==='final'?receiptBody(sent.intent,msg):msg.text;
 const review=records.latestReview(w,key);
 function valid(){
  const latest=records.latestReview(w,key);
  ensure(latest?.revision===review?.revision&&(!latest||latest.roundId===roundId&&latest.action==='link'&&latest.task===task));
 }
 valid();
 const materials:DeliveryMaterialInput[]=[];
 if(input.external!==undefined){
  ensure(delivery&&validExternal(input.external));
  materials.push({kind:'link',name:'外部成果',url:input.external.url,required:false});
 }
 if(delivery){
  for(const f of msg.files){
   ensure(f.contentId);
   materials.push({kind:'file',contentId:f.contentId,required:true});
  }
  if(input.body){
   ensure(substantiveBody(body));
  }else ensure(materials.length>0);
 }else ensure(!input.body);
 const plan=records.archive.plan(task,input,()=>{
  const view=root.collaboration.view(w,task),h=view.handoffs.find(row=>row.id===roundId);
  // The current pointer still names the previous requirements until adoption.
  const previous=view.handoffs.find(row=>row.id===view.currentHandoffId);
  const proposed=h?.kind==='update'&&previous&&h.predecessorId===previous.id&&previous.recipient===h.recipient&&
   (delivery||action==='accepted'||action==='declined');
  ensure(h&&(view.currentHandoffId===roundId||proposed)&&h.state.send==='sent'&&!['done','terminated'].includes(view.item.status)&&
   !['declined','expired','stopped','withdrawn','superseded'].includes(h.state.external));
  if(response){
   const {deliveryId,version,gapId}=response;
   const prev=root.deliveries.list(w,task).deliveries.find(d=>d.id===deliveryId&&d.version===version);
   ensure(prev&&prev.handoffId===roundId&&prev.review?.decision==='supplement'&&view.adoptedHandoffId===roundId);
   const original=root.acceptance.view(w,task,deliveryId,version);
   ensure(original.gaps.some(g=>g.id===gapId&&g.reviewId===original.current?.id));
   // A linked submission may already have answered this gap. The delivery
   // transaction still requires the same current version, response and bytes.
   if(prev.supersededBy){
    const next=root.deliveries.list(w,task).deliveries.find(d=>d.id===deliveryId&&d.version===version+1);
    ensure(action==='final'&&next&&!next.supersededBy&&next.response?.gapId===gapId&&next.handoffId===roundId);
   }else ensure(!original.responses.some(r=>r.gapId===gapId));
  }
  if(action==='started')ensure(h.state.accepted&&!h.state.started);
  if(action==='declined')ensure(!h.state.accepted);
  if(action==='accepted')ensure(!h.state.accepted);
  const accepting=delivery||action==='accepted';
  return {revision:view.item.revision,collaboration:view.revision,
   accept:accepting&&!h.state.accepted&&h.kind!=='update'?randomUUID():null,
   adopt:accepting&&view.adoptedHandoffId!==h.id?randomUUID():null};
 });
 if(input.body)materials.unshift({kind:'body',contentId:await records.archive.body(plan.body,body),required:true});
 const evidence='回信 '+msg.from+' · '+msg.at+' · '+msg.subject.slice(0,200)+' · SHA-256 '+digest;
 let expectedRevision=plan.revision,expectedCollaborationRevision=plan.collaboration;
 async function record(kind:ManualFactKind,operationId:string){
  valid();
  const receipt=await root.mailCollaboration.dispatch.feedbackFact({workspaceId:w,id:task,operationId,expectedRevision,expectedCollaborationRevision,
   kind,handoffId:roundId,evidence:kind+' · '+evidence,occurredAt:null,materialsProvided:false,rightsDisposition:'',priorStateBasis:''});
  expectedRevision=receipt.item.revision;expectedCollaborationRevision=receipt.revision;
 }
 if(plan.accept)await record('accepted',plan.accept);
 if(plan.adopt)await record('adopted',plan.adopt);
 if(action==='stage'||action==='final'){
  valid();
  const result=await root.deliveries.receive({workspaceId:w,taskId:task,operationId:plan.delivery,expectedRevision,expectedCollaborationRevision,
   basis:{kind:'handoff',handoffId:roundId},kind:action,title:(action==='stage'?'阶段成果':'邮件交付')+' · '+msg.subject.slice(0,160),
   ...(input.external?{external:input.external}:{}),source:{author:msg.from,occurredAt:null},summary:msg.text.slice(0,1000),done:'',notDone:'',limits:'',evidence,materials,
   ...(response?{respondsTo:response.gapId,replaces:{deliveryId:response.deliveryId,version:response.version}}:{replaces:null})},
   {beforeCommit:valid,channelReceipt:true});
  return {action,delivery:result.delivery.id,taskRevisions:{from:plan.revision,to:result.item.revision}};
 }
 if(action!=='accepted')await record(action,plan.fact);
 return {action,delivery:null,taskRevisions:{from:plan.revision,to:expectedRevision}};
}

// Never normalize either original. A difference is eligible for owner review
// only when every non-empty line (including its whitespace) stays identical.
export function bodyDifference(original:string,reply:string){
 if(original===reply)return 'exact';
 const structured=/[\t|`,\r]|^(?: |>|~~~|[-+*#] |\d+[.)] |---|[{}])|<\/?(?:pre|code|table)\b/imu;
 const lines=(s:string)=>s.split('\n').filter(Boolean).join('\n');
 if(!original.trim()||structured.test(original)||structured.test(reply)||lines(original)!==lines(reply))return 'conflict';
 return 'spacing';
}

type ComparisonInput={workspaceId:string;key:string;digest:string;roundId:string;confirm?:string};
export async function compareReply(root:RootCommands,task:string,input:ComparisonInput):Promise<ReplyComparison>{
 const {workspaceId:w,key,digest,roundId,confirm}=input;
 const records=root.dispatchDirectory,archive=records.archive;
 const mail=await archive.stored(w,task,key);
 const sent=records.sends(w,task,roundId)[0];
 ensure(sent?.registered&&sent.outcome?.state==='accepted'&&!mail.identityConflict&&mail.digest===digest&&
  archive.saved(w,task).some(x=>x.key===key&&x.operation===roundId&&x.digest===digest));
 const current=()=>root.deliveries.list(w,task).deliveries.filter(d=>d.kind==='final'&&d.handoffId===roundId&&!d.supersededBy);
 const rows=current(),row=rows[0];
 if(!row||mail.registered){ensure(!confirm);return {kind:'none'};}
 const {id,version}=row;
 const delivery=root.deliveries.metadata(w,task,id,version);
 const review=records.latestReview(w,key);
 const validate=()=>{
  const now=records.latestReview(w,key),list=current();
  ensure(list.length===1&&list[0]?.id===id&&list[0].version===version&&now?.revision===review?.revision&&
   (!now||now.action==='link'&&now.roundId===roundId&&now.task===task));
 };
 validate();
 const incomplete=():ReplyComparison=>{ensure(!confirm);return {kind:'incomplete',version};};
 const conflict=(issue:'files'|'body'|'round'):ReplyComparison=>{ensure(!confirm);return {kind:'conflict',version,issue};};
 if(delivery.basis.brief.version!==mail.briefVersion||mail.from!==sent.intent.to.toLowerCase()||
  mail.to!==sent.intent.from.toLowerCase()||mail.subject!=='Re: '+sent.intent.subject)return conflict('round');
 const [body,...files]=delivery.materials;
 if(!body||body.kind!=='body'||!body.originalContentId||!body.expected||body.expected.sizeBytes>262144)return incomplete();
 if(files.length!==mail.files.length)return conflict('files');
 for(const [i,m] of files.entries()){
  const f=mail.files[i]!;
  if(!f.contentId||!m.originalContentId||!m.expected)return incomplete();
  if(m.kind!=='file'||m.name!==f.name||m.expected.sha256!==f.sha256||m.expected.sizeBytes!==f.size)return conflict('files');
  await archive.checkBytes(w,m.originalContentId,f.sha256);
  await archive.checkBytes(w,f.contentId,f.sha256);
 }
 const data=await archive.checkBytes(w,body.originalContentId,body.expected.sha256);
 validate();
 const original=data.toString('utf8'),reply=receiptBody(sent.intent,mail);
 if(!Buffer.from(original).equals(data))return incomplete();
 const kind=bodyDifference(original,reply);
 if(kind==='conflict')return conflict('body');
 const stamp=hash(JSON.stringify([w,task,roundId,key,digest,id,version,delivery.operationId,review?.revision,kind]));
 if(confirm!==undefined)ensure(confirm===stamp);
 const attached=archive.evidence(w,task,key,{stamp,roundId,digest,id,version,kind},confirm!==undefined,validate);
 return {kind,version,difference:original.length-reply.length,original,stamp,attached};
}
