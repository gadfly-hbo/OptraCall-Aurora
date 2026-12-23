import type {ImapFlow} from 'imapflow';
import type {ReplyOriginal} from '../shared/dispatch.ts';
import type {Header} from './dispatch-inbox.ts';
import {hash} from './dispatch-files.ts';
import {readDispatch} from './dispatch-mime.ts';

export type SelectedHeader=Header&{independentlyVerified?:true};
const limit=20*1024**2;
function requireMatch(ok:unknown):asserts ok{if(!ok)throw Error('CHECK_ORIGINAL');}

// Download just the selected original under a hard byte ceiling. Never return
// provider locators, HTML or attachment content to the metadata view.
export async function gmailOriginal(h:SelectedHeader,token:string,request:typeof fetch=fetch){
 const source=h.source;
 requireMatch(source?.kind==='gmail'&&(!h.junk||h.independentlyVerified)&&/^[-\w]{1,128}$/u.test(source.id));
 const id=source.id;
 const url='https://gmail.googleapis.com/gmail/v1/users/me/messages/'+source.id;
 const options={headers:{Authorization:'Bearer '+token},redirect:'error' as const,cache:'no-store' as const,signal:AbortSignal.timeout(30000)};
 async function get(raw:boolean){
  const res=await request(url+'?format='+(raw?'raw':'minimal')+'&fields=id,threadId,labelIds'+(raw?',internalDate,raw':''),options);
  requireMatch(res.ok&&res.body);
  const reader=res.body.getReader(),parts:Buffer[]=[];
  let size=0;
  try{
   while(true){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    requireMatch(size<=(raw?Math.ceil(limit*4/3)+65536:65536));
    parts.push(Buffer.from(value));
   }
  }finally{await reader.cancel().catch(()=>{});}
  const obj=JSON.parse(Buffer.concat(parts).toString()) as Record<string,unknown>;
  requireMatch(obj.id===id&&obj.threadId===h.thread&&Array.isArray(obj.labelIds)&&
   !obj.labelIds.includes('TRASH')&&obj.labelIds.includes('SPAM')===h.junk);
  return obj;
 }
 await get(false);
 const data=await get(true);
 requireMatch(Number(data.internalDate)===Date.parse(h.at)&&typeof data.raw==='string'&&/^[\w-]+={0,2}$/u.test(data.raw));
 return Buffer.from(data.raw,'base64url');
}
type Reader=Pick<ImapFlow,'connect'|'close'|'fetchOne'> & {
 mailboxOpen(path:string,options:{readOnly:true}):Promise<{readOnly?:boolean|undefined;uidValidity:bigint}>;
};
export async function qqOriginal(h:SelectedHeader,client:Reader){
 const source=h.source;
 requireMatch(source?.kind==='qq'&&(!h.junk||h.independentlyVerified&&source.folder&&source.folder!=='INBOX')&&Number.isSafeInteger(source.uid)&&source.uid>0);
 try{
  await client.connect();
  const box=await client.mailboxOpen(h.junk?source.folder!:'INBOX',{readOnly:true});
  requireMatch(box.readOnly&&String(box.uidValidity)===source.validity);
  const fetch=()=>client.fetchOne(String(source.uid),{uid:true,source:{start:0,maxLength:limit+1},size:true,internalDate:true},{uid:true});
  const msg=await fetch();
  requireMatch(msg&&msg.uid===source.uid&&msg.internalDate&&new Date(msg.internalDate).getTime()===Date.parse(h.at)&&
   msg.source&&typeof msg.size==='number'&&Number.isSafeInteger(msg.size)&&msg.size>0&&msg.source.length>=msg.size&&msg.source.length<=limit);
  // QQ can underreport RFC822.SIZE. Accept the extra bytes only when an
  // independent bounded PEEK of the same UID returns identical content.
  // A short read remains incomplete, even when repeated.
  if(msg.source.length!==msg.size){
   const again=await fetch();
   requireMatch(again&&again.uid===msg.uid&&again.internalDate&&new Date(again.internalDate).getTime()===Date.parse(h.at)&&
    again.size===msg.size&&again.source?.equals(msg.source));
  }
  return msg.source;
 }finally{client.close();}
}
export async function decodeOriginal(h:SelectedHeader,raw:Buffer):Promise<ReplyOriginal>{
 requireMatch((!h.junk||h.independentlyVerified)&&!h.automatic&&h.messageId&&h.to.length===1);
 const m=await readDispatch(raw);
 requireMatch(m.messageId===h.messageId&&m.from?.address?.toLowerCase()===h.from&&m.to?.length===1&&
  m.to[0]?.address?.toLowerCase()===h.to[0]&&m.subject===h.subject&&m.attachments.length<=50);
 const refs=[m.inReplyTo,m.references].join(' ').match(/<[^<>\s]+>/gu)??[];
 requireMatch(JSON.stringify(refs)===JSON.stringify(h.references));
 const files=m.attachments.map((a,index)=>{
  requireMatch(a.content instanceof ArrayBuffer);
  return {part:index+1,name:a.filename||'未命名附件',size:a.content.byteLength,sha256:hash(Buffer.from(a.content))};
 });
 return {digest:hash(raw),from:h.from,to:h.to[0]!,at:h.at,subject:h.subject,text:m.text??'',files};
}
