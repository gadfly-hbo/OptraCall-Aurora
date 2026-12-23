import {createTransport} from 'nodemailer';
import PostalMime from 'postal-mime';
import {uuid} from '../shared/cloud-knowledge.ts';
import {address,file,hash,requireMail} from './dispatch-files.ts';
import {nameKey} from './dispatch-package.ts';

const maxBytes=20*1024**2;
type MailInput={
 from:string;to:string;subject:string;text:string;operationId:string;
 files:{name:string;data:Buffer}[];
 reply?:{parent:string;references:string[]};
};
// Parse only an explicitly fetched message. HTML, links and nested messages
// are untrusted data. No file access or remote content loading.
export async function readDispatch(raw:Buffer){
 requireMail(raw.length>0&&raw.length<=maxBytes);
 return PostalMime.parse(raw,{forceRfc822Attachments:true,attachmentEncoding:'arraybuffer',
  maxNestingDepth:20,maxHeadersSize:256*1024,maxPartCount:128});
}
export async function composeDispatch(input:MailInput){
 const {operationId,subject,text,reply}=input;
 const from=address(input.from),to=address(input.to);
 requireMail(uuid(operationId)&&from.toLowerCase()!==to.toLowerCase()&&!!subject.trim()&&subject.length<=500&&!/[\p{C}\u2028\u2029]/u.test(subject));
 requireMail(text.trim()&&Buffer.byteLength(text)<=1024**2&&input.files.length<=50);
 const messageId='<'+operationId+'@'+from.split('@')[1]+'>';
 const chain=reply?[...new Set([...reply.references,reply.parent])]:[];
 requireMail(chain.length<=64&&chain.every(id=>/^<[^\s<>@\p{C}]{1,250}@[^\s<>@\p{C}]{1,250}>$/u.test(id)&&id!==messageId));
 const names=new Set<string>();
 let minimum=0;
 const attachments=input.files.map(({name,data})=>{
  const key=nameKey(name);
  minimum+=4*Math.ceil(data.length/3);
  requireMail(minimum<=maxBytes&&!names.has(key));names.add(key);
  file(name,data,null);
  return {filename:name,content:Buffer.from(data)};
 });
 // Stream transport is local only. Retain the actual encoded bytes for submission.
 const builder=createTransport({streamTransport:true,buffer:true,newline:'windows',disableFileAccess:true,disableUrlAccess:true});
 const result=await builder.sendMail({from,to,messageId,subject,text,attachments,
  ...(reply?{inReplyTo:reply.parent,references:chain}:{})});
 requireMail(Buffer.isBuffer(result.message)&&result.message.length<=maxBytes);
 const raw=result.message;
 const decoded=await readDispatch(raw);
 const normalize=(s:string)=>s.replaceAll('\r\n','\n').replace(/\n$/u,'');
 requireMail(decoded.messageId===messageId&&decoded.subject===subject&&decoded.from?.address===from&&
  decoded.to?.length===1&&decoded.to[0]?.address===to&&decoded.inReplyTo===reply?.parent&&
  normalize(decoded.text??'')===normalize(text)&&decoded.attachments.length===attachments.length);
 decoded.attachments.forEach((part,n)=>{
  const original=attachments[n]!;
  requireMail(part.filename===original.filename&&part.content instanceof ArrayBuffer&&Buffer.from(part.content).equals(original.content));
 });
 return {raw,messageId,sha256:hash(raw)};
}
