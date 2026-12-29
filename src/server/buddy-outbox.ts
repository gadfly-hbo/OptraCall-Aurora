import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {CoreCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {DeliveryMaterialInput} from '../shared/delivery-contracts.ts';
import type {PrepareHandoffInput} from '../shared/collaboration-contracts.ts';
import {missingMailItems} from '../shared/agent-mail.ts';
import {address,file,hash} from './dispatch-files.ts';
import {noticeHeader} from './decision-notice.ts';
import {linkedOwner} from './linked-round.ts';
import {runOperation,runOperationInTransaction} from './reliable-operations.ts';
import {assertOutboundText} from './dispatch-package.ts';
import {substantiveBody} from './delivery-body.ts';

type Input=Record<string,unknown>;
type Round={round:string;agent:string;from:string;to:string;subject:string;resolution:string;version:number;body?:string;attachment?:string};
function need(value:unknown,reason='INVALID_INPUT'):asserts value{
 if(!value)throw Error(reason);
}
function mailbox(v:unknown){need(typeof v==='string');return address(v).toLowerCase();}
function attachment(input:unknown){
 if(input===undefined)return;
 const f=input as Input;
 need(f&&typeof f.name==='string'&&typeof f.data==='string'&&f.data.length<=350000);
 const bytes=Buffer.from(f.data,'base64');
 need(bytes.length&&bytes.length<=262144&&bytes.toString('base64')===f.data);
 file(f.name,bytes,null);
 return {name:f.name,bytes};
}
function releasable(text:string){
 assertOutboundText(text);
 need(!/(?:禁止|不得|不可|不允许|不)(?:外发|外供|对外提供)|内部标记[－-]*不外发|【内部背景】|仅限内部|\/(?:Users|home|private|Volumes)\/|file:\/\//iu.test(text.normalize('NFKC').replace(/[\s\p{Cf}]/gu,'')),'OUTBOUND_BLOCKED');
}
export function nativeRound(db:DatabaseSync,w:string,id:string,round:string){
 return !!db.prepare("SELECT 1 FROM root_operations WHERE workspace_id=? AND json_extract(result_json,'$.contract')='aurora.buddy-dispatch/1' AND json_extract(result_json,'$.task')=? AND json_extract(result_json,'$.round')=?").get(w,id,round);
}
// Only the panel can record a manual observation. Neither the handoff nor an
// instruction copied into a host conversation proves that a message was sent.
export function buddyOutbox(db:DatabaseSync,w:string,actor:LocalActor,r:CoreCommands,contents:ContentCommands){
 return async(a:Input,agent:string,check:()=>void,bound?:string)=>{
  const {id,step}=a;
  need(typeof id==='string');
  function inspect(task:string){
   check();
   const v=r.collaboration.view(w,task),b=r.briefs.view(w,task).current;
   const row=db.prepare(`SELECT i.result_json original,json_extract(o.result_json,'$.state') result
    FROM root_operations i LEFT JOIN root_operations o ON o.id=json_extract(i.result_json,'$.resolution')
    AND o.workspace_id=i.workspace_id AND o.actor_id=i.actor_id
    WHERE i.workspace_id=? AND i.actor_id=? AND json_extract(i.result_json,'$.contract')='aurora.buddy-dispatch/1'
    AND json_extract(i.result_json,'$.task')=? ORDER BY i.rowid DESC LIMIT 1`).get(w,actor.id,task);
   const record=row?JSON.parse(String(row.original)) as Round:undefined;
   const own=record?.agent===agent&&(!bound||record.from===bound)?record:undefined;
   const deliveries=r.deliveries.list(w,task).deliveries;
   const d=own&&deliveries.find(x=>x.handoffId===own.round&&!x.supersededBy);
   const pendingLocal=deliveries.some(x=>!x.supersededBy&&x.basisKind==='local-assessment'&&(!x.review||x.review.decision==='supplement'));
   const view=d&&r.acceptance.view(w,task,d.id,d.version),review=view?.current;
   const gap=view?.gaps.find(g=>g.reviewId===review?.id&&!view.responses.some(z=>z.gapId===g.id));
   const prior=v.handoffs.at(-1);
   const eligible=b&&!pendingLocal&&!['terminated','done'].includes(v.item.status)&&!v.adoptedHandoffId&&!v.currentHandoffId&&!v.priorHistoryUnknown&&
    (!prior||['withdrawn','declined','expired','stopped'].includes(prior.state.external));
   const state=record&&!row?.result?own?'pending':'blocked':own&&v.currentHandoffId===own.round?
    d?gap?'supplement':review?.decision==='accepted'?(v.item.status==='done'?'done':d.kind==='stage'?'sent':'accepted'):review?.decision??'review':'sent':eligible?'ready':'blocked';
   const notice=own&&review&&review.basis.handoffId===own.round&&v.currentHandoffId===own.round&&
    v.adoptedHandoffId===own.round&&v.item.status!=='terminated'&&!linkedOwner(db,w,task,own.round)&&
    !review.correctsId&&!deliveries.some(x=>x.handoffId===own.round&&x.id!==d?.id&&x.version===d?.version)&&noticeHeader(own.subject,review);
   const proof=notice&&db.prepare(`SELECT json_extract(result_json,'$.body') body FROM root_operations WHERE workspace_id=? AND actor_id=?
    AND json_extract(result_json,'$.contract')='aurora.native-notice/1'
    AND json_extract(result_json,'$.review')=?`).get(w,actor.id,review!.id);
   const notified=!!proof;
   const guard=hash(JSON.stringify([w,task,agent,bound,v.item.revision,v.revision,b?.version,record?.round,d?.id,d?.version,review?.id,gap?.id,state,notified]));
   const feedback=a.lookup&&own?v.facts.findLast(f=>f.handoffId===own.round&&['accepted','declined','question','progress'].includes(f.kind)&&f.evidence.startsWith('本人核对 WorkBuddy ')):undefined;
   const info={state,guard,...(feedback?{feedback:feedback.evidence}:{}),version:b?.version,from:bound??own?.from,
    ...(own&&state!=='ready'?{from:own.from,to:own.to,subject:own.subject,version:own.version}:{}),
    ...(state==='pending'&&own?{body:own.body,attachment:own.attachment}:{}),
    ...(notice?{notice:proof?String(proof.body):notice,notified}:{}),...(d?{deliveryId:d.id,delivery:d.version,stage:d.kind==='stage'}:{}),...(gap?{note:gap.note,
     notified:view?.communications.some(c=>c.gapId===gap.id&&c.kind==='sent')}:{}),
    ...(own&&v.adoptedHandoffId===own.round?{adopted:true}:{})};
   return {info,own,v,b,d,gap,prior,review};
  }
  const now=()=>inspect(id);
  const {info,own,v,b,d,gap,prior,review}=now();
  if(step==='state')return info;
  function current(){need(now().info.guard===a.guard,'REVISION_CONFLICT');}
  current();
  const common={workspaceId:w,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
  function write(key:string,value:object){
   check();
   runOperationInTransaction(db,w,actor,key,value,()=>value,code=>{throw Error(code)});
  }
  async function save(p:{name:string;bytes:Buffer},body=false){
   check();
   const {content}=await contents.save({workspaceId:w,operationId:randomUUID(),name:p.name,sizeBytes:p.bytes.length,
    sha256:hash(p.bytes),mediaType:body?'text/plain':'application/octet-stream',
    representation:body?{kind:'text',coverage:'full'}:{kind:'original_bytes'}},p.bytes);
   return content.id;
  }
  if(step==='preview'||step==='freeze'||step==='relay'){
   need(info.state==='ready'&&b,'INVALID_STATE');
   const from=mailbox(a.from),to=mailbox(a.to);
   need(from!==to&&typeof a.note==='string'&&a.note.length<=500&&typeof a.due==='string'&&
    (!a.due||new Date(a.due).toISOString()===a.due));
   const note=[a.due?'截止 '+a.due:'',a.note.trim()].filter(Boolean).join('\n');
   const part=attachment(a.file);
   if(part){
    need(/\.(txt|md|csv)$/i.test(part.name));
    releasable(part.name+'\n'+new TextDecoder('utf-8',{fatal:true}).decode(part.bytes));
   }
   const input:PrepareHandoffInput={...common,id,expectedBriefVersion:b.version,kind:prior?'reassign':'initial',
    predecessorId:prior?.id??null,recipient:to,visibility:'restricted',publicSummary:'',referenceKeys:[],
    contentIds:part?[await save(part)]:[],requirementsConfirmed:true,note,omitBackground:true};
   const {snapshot:s}=await r.collaboration.preview(input);
   current();
   releasable([s.task.name,s.brief.body,note].join('\n'));
   need(!missingMailItems(s.brief.body,part?[part.name]:[],[]).length,'MATERIAL_UNAVAILABLE');
   if(step==='relay')return {input,from,to};
   need((!bound||bound===from)&&from.endsWith('@agent.qq.com'));
   const body=[s.task.name+' · 说明书 v'+b.version,s.brief.body,note,'请保留主题回复，说明是否承接。交付请附准确成果及遗留问题。'].filter(Boolean).join('\n\n');
   need(body.length<=9000);
   const stamp=hash(JSON.stringify([info.guard,from,to,body,part?.name,part&&hash(part.bytes)]));
   const subject='〔协作 '+stamp.slice(0,8).toUpperCase()+'〕'+s.task.name+' · v'+b.version;
   if(step==='preview')return {from,to,subject,body,stamp,attachment:part?.name};
   need(a.stamp===stamp,'REVISION_CONFLICT');
   await r.collaboration.prepare(input,{beforeCommit:h=>write(randomUUID(),{
    contract:'aurora.buddy-dispatch/1',task:id,agent,round:h.id,resolution:randomUUID(),from,to,subject,version:b.version,body,...(part?{attachment:part.name+' · SHA-256 '+hash(part.bytes)}:{})
   })});
   return now().info;
  }
  need(own&&a.checked===true);
  const fact={...common,id,handoffId:own.round,occurredAt:null,priorStateBasis:''};
  if(step==='sent'||step==='unsent'){
   const sent=step==='sent';
   need(info.state==='pending'&&a.from===own.from&&a.to===own.to&&a.subject===own.subject);
   need(sent||typeof a.evidence==='string'&&a.evidence.trim()&&a.evidence.length<=500);
   await r.collaboration.fact({...fact,kind:sent?'sent':'withdrawn',materialsProvided:sent,
    evidence:sent?'本人核对 WorkBuddy 已发原件 · '+own.from+' → '+own.to+' · '+own.subject:'本人核实未提交 · '+a.evidence,
    rightsDisposition:sent?'':'未提交，不再使用该草稿'},{
    beforeCommit:()=>write(own.resolution,{contract:'aurora.buddy-proof/1',round:own.round,state:step})});
   return now().info;
  }
  if(step==='proof'){
   need(review&&info.notice&&!gap&&!info.notified&&a.from===own.from&&a.to===own.to&&a.subject===own.subject);
   need(typeof a.body==='string'&&(a.body===info.notice||a.body.startsWith(info.notice+'\n'))&&
    a.body.length<=info.notice.length+2001&&!/\n协作 .* · 要求 V/u.test(a.body));
   releasable(a.body);
   const proof={contract:'aurora.native-notice/1',review:review.id,round:own.round,body:a.body,at:new Date().toISOString()};
   runOperation(db,w,actor,common.operationId,proof,()=>{check();current();return proof},code=>{throw Error(code)});
   return now().info;
  }
  if(step==='notified'){
   need(gap&&info.notice&&typeof a.body==='string'&&a.body.trim()&&a.body.length<=2000&&!/协作 .* · 要求 V/u.test(a.body));
   releasable(a.body);
   need(info.state==='supplement'&&!info.notified&&a.from===own.from&&a.to===own.to&&a.subject===own.subject);
   r.acceptance.communicate({workspaceId:w,taskId:id,operationId:common.operationId,expectedRevision:v.item.revision,
    gapId:gap.id,kind:'sent',occurredAt:null,evidence:'本人核对 WorkBuddy 原线程已传达本次补交意见 · '+own.subject+'\n'+a.body.trim()});
   return now().info;
  }
  need(step==='receive'&&(info.state==='sent'||info.state==='supplement')&&
   mailbox(a.from)===own.to&&mailbox(a.to)===own.from&&typeof a.subject==='string'&&
   a.subject.replace(/^(?:(?:re|回复|答复)[:：]\s*)+/iu,'')===own.subject&&
   (a.folder==='inbox'||a.folder==='spam'&&a.verified===true));
  const part=attachment(a.file),body=a.body;
  need(typeof body==='string'&&body.length<=12000&&(body.trim()?substantiveBody(body):part));
  const meaning=a.meaning??'final';
  if(meaning==='accepted'||meaning==='declined'||meaning==='question'||meaning==='progress'){
   need(!part&&!a.missing&&body.trim()&&body.length<=3900&&
    (!info.adopted||meaning!=='accepted'&&meaning!=='declined'));
   const evidence='本人核对 WorkBuddy '+(a.folder==='spam'?'垃圾邮件':'收件箱')+' · '+own.subject+'\n'+body;
   need(!v.facts.some(f=>f.handoffId===own.round&&f.kind===meaning&&f.evidence===evidence),'REVISION_CONFLICT');
   await r.collaboration.fact({...fact,kind:meaning,materialsProvided:false,rightsDisposition:'',evidence},{beforeCommit:check});
   return now().info;
  }
  need((meaning==='final'||meaning==='stage')&&(!gap||d?.kind===meaning));
  const materials:DeliveryMaterialInput[]=[];
  if(a.missing){
   need(typeof a.missing==='string'&&a.missing.trim()&&a.missing.length<=160);
   const sha=a.sha256,size=a.sizeBytes;
   if(sha||size)need(typeof sha==='string'&&/^[0-9a-f]{64}$/i.test(sha)&&Number.isSafeInteger(size)&&Number(size)>0&&Number(size)<=25*1024*1024);
   materials.push({kind:'missing',name:a.missing,required:true,expected:sha?{sha256:String(sha).toLowerCase(),sizeBytes:Number(size)}:null});
  }
  if(body.trim())materials.push({kind:'body',contentId:await save({name:'成果正文.txt',bytes:Buffer.from(body)},true),required:true});
  if(part)materials.push({kind:'file',contentId:await save(part),required:true});
  current();
  const evidence='本人核对 WorkBuddy '+(a.folder==='spam'?'垃圾邮件':'收件箱')+'原件 · '+own.to+' → '+own.from+' · '+a.subject;
  const fingerprint=hash(JSON.stringify([own.round,body.trim(),part&&hash(part.bytes)]));
  const seen=()=>db.prepare("SELECT 1 FROM root_operations WHERE workspace_id=? AND json_extract(result_json,'$.contract')='aurora.buddy-reply/1' AND json_extract(result_json,'$.fingerprint')=?").get(w,fingerprint);
  need(!seen(),'REVISION_CONFLICT');
  if(v.adoptedHandoffId!==own.round){
   const ack=await r.collaboration.fact({...fact,kind:'accepted',evidence,materialsProvided:false,rightsDisposition:''},{beforeCommit:check});
   common.expectedRevision=ack.item.revision;common.expectedCollaborationRevision=ack.revision;
   common.operationId=randomUUID();
  }
  check();
  await r.deliveries.receive({...common,taskId:id,basis:{kind:'handoff',handoffId:own.round},kind:meaning,
   title:'邮件 · '+(gap?'补交成果':meaning==='stage'?'阶段成果':'交付成果'),source:{author:own.to,occurredAt:null},
   summary:body.slice(0,1000),done:'',notDone:'',limits:'',evidence,materials,
   ...(gap&&d?{respondsTo:gap.id,replaces:{deliveryId:d.id,version:d.version}}:{replaces:null})},{
   beforeCommit:()=>{need(!seen(),'REVISION_CONFLICT');write(randomUUID(),{contract:'aurora.buddy-reply/1',round:own.round,fingerprint});}});
  return now().info;
 };
}
