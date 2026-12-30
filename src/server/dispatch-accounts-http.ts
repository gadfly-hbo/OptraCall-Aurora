import {localBusiness} from './business.ts';
import {compareReply,feedback} from './dispatch-feedback.ts';
import type {ReplyDecision,ReplyFeedback} from '../shared/dispatch.ts';
import {replies} from './dispatch-replies.ts';
import {submission} from './dispatch-submission.ts';
import {mailHttp} from './dispatch-mail-http.ts';
import {deviceFile} from './agent-mail-private.ts';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {execFile} from 'node:child_process';
import type {RootCommands} from './root-commands.ts';
import {body,json,RequestError} from './collaboration-http.ts';
import {mailVault} from './dispatch-vault.ts';
import {address,hash} from './dispatch-files.ts';
import {accounts} from './dispatch-accounts.ts';
import {checkQQ} from './dispatch-qq.ts';
import {authorizeGoogle} from './dispatch-gmail.ts';
import {uuid} from '../shared/cloud-knowledge.ts';

const issues=new Set(['CONTACT_EXISTS','SELF','INVALID_INPUT','ACCOUNT_UNKNOWN','IDENTITY_MISMATCH','ACCOUNT_EXISTS','VAULT_UNAVAILABLE','REVISION_CONFLICT','REAUTHORIZE','SEND_DENIED','CANCELLED','NETWORK','NOT_CONFIGURED','credentials','disabled','network','unverified','CLEANUP_REQUIRED']);
export function accountHttp(root:RootCommands,workspace:string,actor:string,dir:string,env:NodeJS.ProcessEnv,base:string,allowsMail?:(id:string,to:string,epoch:string)=>boolean){
 const directory=root.dispatchDirectory;
 const generation=hash(dir);
 const book=accounts(directory,generation,mailVault({workspace,actor,generation}));
 const client={clientId:env.AURORA_GOOGLE_DESKTOP_ID??'',clientSecret:env.AURORA_GOOGLE_DESKTOP_SECRET??''};
 const inbox=replies(root,book,client);
 const dispatch=submission(root,book,client,to=>{
  for(const path of new Set([base,dir])){
   const old=deviceFile<{pair?:{peer:{email:string}}}>(path,'devices').get();
   if(old?.pair&&old.pair.peer.email.toLowerCase()===to)return true;
  }
  return false;
 },undefined,allowsMail);
 const mail=mailHttp(dispatch,workspace);
 const handle=async(req:IncomingMessage,res:ServerResponse)=>{
  if(await mail(req,res))return true;
  const check=/^\/api\/dispatch\/replies(?:\/([a-f0-9-]{36})(\/(?:original|review|save|saved|stored|part|compare|feedback))?)?$/u.exec(req.url??'');
  const contacts=req.url==='/api/dispatch/contacts';
  if(!check&&!contacts&&req.url!=='/api/dispatch/accounts')return false;
  const cancel=new AbortController();
  res.once('close',()=>{if(!res.writableFinished)cancel.abort();});
  try{
   if(check){
    if(check[2]==='/saved'&&uuid(check[1])&&req.method==='GET'){
     root.collaboration.view(workspace,check[1]);
     json(res,200,{items:inbox.saved(workspace,check[1])});return true;
    }
    if(req.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
    const data=await body(req,check[2]==='/feedback'?65536:2048);
    if(check[2]==='/compare'){
     const {key,digest,roundId,confirm}=data;
     if(!uuid(check[1])||data.workspaceId!==workspace||!uuid(roundId)||typeof key!=='string'||typeof digest!=='string'||
      ![key,digest].every(x=>/^[a-f0-9]{64}$/u.test(x))||Object.keys(data).filter(k=>k!=='confirm').sort().join()!=='digest,key,roundId,workspaceId'||
      confirm!==undefined&&(typeof confirm!=='string'||!/^[a-f0-9]{64}$/u.test(confirm)))throw Error('INVALID_INPUT');
     json(res,200,await compareReply(root,check[1],{workspaceId:workspace,key,digest,roundId,...(confirm?{confirm}:{})}));return true;
    }
    if(check[2]==='/feedback'){
     if(!uuid(check[1])||data.workspaceId!==workspace||
      Object.keys(data).filter(k=>k!=='external'&&k!=='response').sort().join()!=='action,body,digest,key,roundId,verified,workspaceId')throw Error('INVALID_INPUT');
     json(res,200,await feedback(root,check[1],data as unknown as ReplyFeedback));return true;
    }
    if(check[2]==='/review'){
     if(!uuid(check[1])||data.workspaceId!==workspace||!uuid(data.operationId)||!uuid(data.roundId)||
      typeof data.key!=='string'||!/^[a-f0-9]{64}$/u.test(data.key)||
      Object.keys(data).sort().join()!=='action,expectedRevision,key,operationId,reason,roundId,verified,workspaceId')throw Error('INVALID_INPUT');
     const hint=inbox.review(check[1],data as unknown as ReplyDecision);await inbox.collect(workspace,hint);json(res,200,hint);return true;
    }
    if(check[2]&&['/save','/stored','/part'].includes(check[2])){
     const {key,digest,roundId,part}=data;
     if(!uuid(check[1])||data.workspaceId!==workspace||typeof key!=='string'||!/^[a-f0-9]{64}$/u.test(key))throw Error('INVALID_INPUT');
     root.collaboration.view(workspace,check[1]);
     const fields=Object.keys(data).sort().join();
     if(check[2]==='/stored'&&fields==='key,workspaceId'){
      json(res,200,await inbox.stored(workspace,check[1],key));return true;
     }
     if(typeof digest!=='string'||!/^[a-f0-9]{64}$/u.test(digest))throw Error('INVALID_INPUT');
     if(check[2]==='/part'&&fields==='digest,key,part,workspaceId'&&typeof part==='number'){
      const result=await inbox.part(workspace,check[1],key,part,digest);
      await localBusiness.get(root.assistant.policy)?.download(check[1],key,digest);
      json(res,200,result);return true;
     }
     if(check[2]==='/save'&&fields==='digest,key,roundId,workspaceId'&&uuid(roundId)){
      const result=await inbox.save(workspace,check[1],roundId,key,digest);
      const area=localBusiness.get(root.assistant.policy);
      if(area&&result.files.length)await area.download(check[1],key,digest);
      json(res,200,area?await inbox.stored(workspace,check[1],key):result);return true;
     }
     throw Error('INVALID_INPUT');
    }
    if(check[2]==='/original'){
     const {operationId,key}=data;
     if(!uuid(check[1])||!uuid(operationId)||data.workspaceId!==workspace||Object.keys(data).length!==3||
      typeof key!=='string'||!/^([a-f0-9]{64})$/u.test(key))throw Error('INVALID_INPUT');
     json(res,200,await inbox.original(workspace,check[1],operationId,key));return true;
    }
    const sent=data.includeSent===true&&!!check[1];
    if(data.workspaceId!==workspace||Object.keys(data).length!==(sent?2:1)||check[1]&&!uuid(check[1]))throw Error('INVALID_INPUT');
    json(res,200,await inbox.check(workspace,check[1],cancel.signal,sent));return true;
   }
   if(req.method==='GET'){json(res,200,contacts?{items:directory.contacts()}:book.read());return true;}
   if(req.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
   const data=await body(req,4096);
   if(contacts){
    if(Object.keys(data).sort().join()!=='operationId,value,workspaceId')throw Error('INVALID_INPUT');
    const value=directory.saveContact(data as unknown as Parameters<typeof directory.saveContact>[0]);
    json(res,200,{value});return true;
   }
   const {workspaceId,expectedRevision,operationId,action,account,provider,read,email,code}=data;
   if(workspaceId!==workspace||!uuid(operationId)||typeof expectedRevision!=='number'||!Number.isSafeInteger(expectedRevision)||
    (account!==null&&!uuid(account))||Object.keys(data).some(k=>!['workspaceId','expectedRevision','operationId','account','action','provider','read','email','code'].includes(k)))throw Error('INVALID_INPUT');
   const edit={workspaceId,expectedRevision,operationId};
   cancel.signal.throwIfAborted();
   if(action==='primary'&&account)json(res,200,book.primary(edit,account));
   else if(action==='disconnect'&&account)json(res,200,await book.disconnect(edit,account));
   else if(action==='verify'&&account){
    const {entry,secret,google,restrict}=await book.credential(edit,account);
    if(entry.provider==='qq'){
     const check=await checkQQ(entry.email,secret,entry.read);
     directory.check(edit);
     if(check.send==='credentials'||check.send==='disabled')restrict('all');
     else if(check.read==='credentials'||check.read==='disabled')restrict('read');
     json(res,200,{...book.read(),check});
    }else{
     const grant=await google(client,entry.read);
     json(res,200,{...book.read(),check:{send:'verified',read:grant.read?'verified':entry.read?'unverified':'off'}});
    }
   }else if(action==='connect'&&typeof read==='boolean'&&(provider==='qq'||provider==='gmail')){
    if(provider==='gmail'&&(!client.clientId||!client.clientSecret))throw Error('NOT_CONFIGURED');
    let readIssue:string|undefined;
    const view=await book.connect(edit,provider,account,async()=>{
     if(provider==='qq'){
      if(typeof email!=='string'||typeof code!=='string')throw Error('INVALID_INPUT');
      const check=await checkQQ(email,code,read);
      if(check.send!=='verified')throw Error(check.send);
      const identity=address(email).toLowerCase();
      if(read&&check.read!=='verified')readIssue=check.read;
      return {email:identity,identity,read:check.read==='verified',secret:code};
     }
     const grant=await authorizeGoogle(client,read,cancel.signal,url=>{
      execFile('/usr/bin/open',[url],{env:{PATH:'/usr/bin:/bin'}},err=>{if(err)cancel.abort();});
     });
     if(read&&!grant.read)readIssue='unverified';
     return {email:grant.email,identity:grant.subject,read:grant.read,secret:grant.refreshToken};
    },cancel.signal);
    json(res,200,{...view,readIssue});
   }else throw Error('INVALID_INPUT');
  }catch(e){
   if(e instanceof RequestError){json(res,e.status,{error:{code:e.code}});req.resume();}
   else if(!res.destroyed){
    const reason=e instanceof Error?e.message:'';
    json(res,200,{problem:issues.has(reason)?reason:'CHECK_RESULT'});
   }
  }
  return true;
 };
 return Object.assign(handle,{allowed:dispatch.allowed,senders:book.read,preview:dispatch.preview});
}
