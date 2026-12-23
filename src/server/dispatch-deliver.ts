import {createTransport} from 'nodemailer';
import {qqOptions} from './dispatch-qq.ts';
import {address,hash} from './dispatch-files.ts';

interface Submission {
 provider:'qq'|'gmail';from:string;to:string;raw:Buffer;sha256:string;secret:string;thread?:string;
}
export interface Outcome{
 state:'accepted'|'unknown'|'rejected';reference?:string;thread?:string;retrySeconds?:number;
}
type SMTP=(config:ReturnType<typeof qqOptions>['smtp'])=>{
 sendMail(message:{raw:Buffer;envelope:{from:string;to:string[]}}):Promise<{accepted:unknown[];response:string}>;
 close():void;
};
// Submission uses one previously validated, immutable MIME envelope. Do not
// retry on transport errors, including loss of the provider's final response.
export async function deliverDispatch(i:Submission,ports:{request?:typeof fetch;smtp?:SMTP}={}):Promise<Outcome>{
 const raw=Buffer.from(i.raw),from=address(i.from),to=address(i.to);
 if(!i.secret||from.toLowerCase()===to.toLowerCase()||hash(raw)!==i.sha256||!raw.length||raw.length>20*1024**2)return {state:'rejected'};
 if(i.provider==='gmail'){
  try{
   const response=await (ports.request??fetch)('https://gmail.googleapis.com/gmail/v1/users/me/messages/send?fields=id,threadId',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
    headers:{Authorization:'Bearer '+i.secret,'Content-Type':'application/json'},
    body:JSON.stringify({raw:raw.toString('base64url'),...(i.thread?{threadId:i.thread}:{})}),
   });
   if(response.status===429){
    const retry=response.headers.get('Retry-After');
    return {state:'rejected',...(retry&&/^\d{1,8}$/u.test(retry)?{retrySeconds:Number(retry)}:{})};
   }
   if([400,401,403,404,413].includes(response.status))return {state:'rejected'};
   if(!response.ok)return {state:'unknown'};
   const item=await response.json() as {id?:string;threadId?:string};
   const valid=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,256}$/u.test(x);
   return valid(item.id)&&valid(item.threadId)?{state:'accepted',reference:item.id,thread:item.threadId}:{state:'unknown'};
  }catch{return {state:'unknown'};}
 }
 if(i.provider!=='qq'||!from.endsWith('@qq.com'))return {state:'rejected'};
 const smtp=(ports.smtp??(config=>createTransport(config)))(qqOptions(from,i.secret).smtp);
 try{
  const result=await smtp.sendMail({raw,envelope:{from,to:[to]}});
  return result.accepted.length===1&&result.accepted[0]===to&&/^250(?:\s|$)/.test(result.response)?{state:'accepted'}:{state:'unknown'};
 }catch(e){
  // A generic CONN socket error can occur after DATA. Only an explicit
  // pre-handoff failure or a definite protocol rejection permits a new preview.
  const error=e&&typeof e==='object'?e as Record<string,unknown>:{};
  const code=error.responseCode;
  const before=error.beforeSmtp===true||error.command==='CONN'&&['ENOTFOUND','EAI_AGAIN','EDNS','ECONNREFUSED','ETLS'].includes(String(error.code))||
   error.code==='EAUTH'&&/^AUTH\b/u.test(String(error.command));
  return {state:before||typeof code==='number'&&code>=400&&code<600?'rejected':'unknown'};
 }finally{smtp.close();}
}
