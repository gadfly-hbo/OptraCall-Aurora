import type {IncomingMessage,ServerResponse} from 'node:http';
import type {EmailSelection,GapSend,NoticeSend,RequestSend} from '../shared/dispatch.ts';
import type {submission} from './dispatch-submission.ts';
import {body,json,RequestError} from './collaboration-http.ts';
import {uuid} from '../shared/cloud-knowledge.ts';

const problems=new Set(['RATE_LIMIT','INVALID_INPUT','PREVIEW_EXPIRED','RECIPIENT','MAIL_IN_FLIGHT','NETWORK','OUTBOUND_BLOCKED','MATERIAL_UNAVAILABLE','ACTIVE_EXECUTOR','REAUTHORIZE','REVISION_CONFLICT','HANDOFF_CONFLICT','VAULT_UNAVAILABLE','IDENTITY_MISMATCH','PARENT_CLOSED','SEND_DENIED']);
export function mailHttp(mail:ReturnType<typeof submission>,workspaceId:string){
 return async(req:IncomingMessage,res:ServerResponse)=>{
  const channel=/^\/api\/dispatch\/mail\/([\da-f-]{36})\/(target|gap|request|notice)\/([\da-f-]{36})$/u.exec(req.url??'');
  const match=/^\/api\/dispatch\/mail\/([\da-f-]{36})(?:\/(preview|confirm|cancel|recover|received|not-submitted))?$/u.exec(req.url??'');
  if(!match&&!channel)return false;
  const [,id,action]=channel??match!;
  const cancel=new AbortController();
  res.once('close',()=>{if(!res.writableFinished)cancel.abort();});
  try{
   if(!uuid(id))throw Error('INVALID_INPUT');
   if(channel){
    const key=channel[3];
    if(!uuid(key))throw Error('INVALID_INPUT');
    if(req.method==='GET'){
     const value=action==='notice'?mail.gap.decision(workspaceId,id,key):action==='request'?mail.gap.requestTarget(workspaceId,id,key):action==='target'?mail.gap.target(workspaceId,id,key):mail.gap.status(workspaceId,id,key);
     json(res,200,{value});return true;
    }
    if(req.method==='POST'&&action==='notice'){
     const input=await body(req,32768) as unknown as Omit<NoticeSend,'id'|'reviewId'>;
     if(Object.keys(input).sort().join()!=='message,note,operationId,previous,target,workspaceId'||input.workspaceId!==workspaceId)throw Error('INVALID_INPUT');
     json(res,200,await mail.gap.send({...input,id,reviewId:key},cancel.signal));return true;
    }
    if(req.method==='POST'&&action==='request'){
     const input=await body(req,32768) as unknown as Omit<RequestSend,'id'|'requestId'>;
     if(Object.keys(input).sort().join()!=='note,operationId,previous,target,workspaceId'||
      input.workspaceId!==workspaceId)throw Error('INVALID_INPUT');
     json(res,200,await mail.gap.send({...input,id,requestId:key},cancel.signal));return true;
    }
    if(req.method!=='POST'||action!=='gap')throw new RequestError(405,'METHOD_NOT_ALLOWED');
    const input=await body(req,32768) as unknown as Omit<GapSend,'id'|'gapId'>;
    if(!['deliveryId,note,operationId,previous,target,version,workspaceId',
        'deliveryId,message,note,operationId,previous,target,version,workspaceId'].includes(Object.keys(input).sort().join())||
     input.workspaceId!==workspaceId)throw Error('INVALID_INPUT');
    json(res,200,await mail.gap.send({...input,id,gapId:key},cancel.signal));return true;
   }
   if(!action&&req.method==='GET'){json(res,200,{items:mail.states(workspaceId,id)});return true;}
   if(req.method!=='POST'||!action)throw new RequestError(405,'METHOD_NOT_ALLOWED');
   const input=await body(req);
   if(action==='preview'){
    const selection=input as unknown as EmailSelection;
    const local='localEpoch' in selection;
    if((local&&!uuid(selection.localEpoch))||Object.keys(selection).sort().join()!==(local?'account,accountRevision,localEpoch,packet,to':'account,accountRevision,packet,to')||selection.packet?.id!==id||
     selection.packet.workspaceId!==workspaceId||typeof selection.to!=='string')throw Error('INVALID_INPUT');
    json(res,200,await mail.preview(selection,cancel.signal));return true;
   }
   const {operationId,token}=input;
   if(input.workspaceId!==workspaceId||!uuid(operationId))throw Error('INVALID_INPUT');
   if(action==='not-submitted'){
    if(Object.keys(input).sort().join()!=='evidence,operationId,verified,workspaceId'||typeof input.evidence!=='string')throw Error('INVALID_INPUT');
    json(res,200,mail.notSubmitted(workspaceId,id,operationId,input.verified===true,input.evidence));return true;
   }
   if(action==='received'){if(Object.keys(input).sort().join()!=='operationId,verified,workspaceId')throw Error('INVALID_INPUT');json(res,200,mail.received(workspaceId,id,operationId,input.verified===true));return true;}
   if(action==='recover'){json(res,200,mail.recover(workspaceId,id,operationId));return true;}
   if(!uuid(token))throw Error('INVALID_INPUT');
   const receipt={id,workspaceId,operationId,token};
   if(action==='cancel'){mail.cancel(receipt);json(res,200,{cancelled:true});}
   else json(res,200,await mail.confirm(receipt,cancel.signal));
  }catch(e){
   if(res.destroyed)return true;
   if(e instanceof RequestError){json(res,e.status,{error:{code:e.code}});req.resume();}
   else{
    const code=e&&typeof e==='object'&&'code' in e?String(e.code):e instanceof Error?e.message:'';
    json(res,200,{problem:problems.has(code)?code:action==='preview'?'CHECK_SELECTION':'CHECK_RESULT'});
   }
  }
  return true;
 };
}
