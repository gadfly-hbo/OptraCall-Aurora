import type {ImapFlow} from 'imapflow';
import {hash} from './dispatch-files.ts';
import {readDispatch} from './dispatch-mime.ts';

export type Round={serviceId?:string;closed?:boolean;account:string;task:string;operation:string;from:string;to:string;at:string;subject:string;messageId:string;thread:string};
type Source={kind:'gmail';id:string}|{kind:'qq';uid:number;validity:string;folder?:string};
export type Header={sent?:boolean;source?:Source;key:string;at:string;from:string;to:string[];subject:string;messageId:string;references:string[];thread:string;junk:boolean;automatic:boolean};
export type Scan={scope?:string;items:Header[];partial:boolean};
const fields=['From','To','Subject','Message-ID','References','In-Reply-To','Auto-Submitted','Precedence','Return-Path','Resent-From'];
const limit=24;
const code=(r:Round)=>r.operation.slice(0,8).toUpperCase();
const since=(rounds:Round[])=>new Date(Math.min(...rounds.map(r=>Date.parse(r.at)))-60000);
async function parse(raw:Buffer,key:string,date:Date,junk:boolean,thread=''):Promise<Header>{
 if(!raw.length||raw.length>65536)throw Error('HEADERS');
 const mail=await readDispatch(raw);
 const headers=(name:string)=>mail.headers.filter(h=>h.key===name);
 if(headers('from').length!==1||headers('subject').length>1||headers('message-id').length>1||!mail.from?.address)throw Error('HEADERS');
 const refs=[mail.inReplyTo,mail.references].join(' ').match(/<[^<>\s]+>/gu)??[];
 return {key,at:date.toISOString(),from:mail.from.address.toLowerCase(),to:(mail.to??[]).map(t=>t.address?.toLowerCase()??''),
  subject:mail.subject??'',messageId:mail.messageId??'',references:refs,thread,junk,
  automatic:headers('auto-submitted').some(h=>!/^no$/iu.test(h.value.trim()))||
   headers('precedence').some(h=>/bulk|list|junk/iu.test(h.value))||headers('return-path').some(h=>h.value.trim()==='<>')||
   headers('resent-from').length>0||/^(?:mailer-daemon|postmaster)@/iu.test(mail.from.address)};
}

// Fixed endpoint, bounded searches and an explicit header allowlist. No raw,
// body, snippets, attachment IDs or writable mailbox operations in this path.
export async function gmailHints(token:string,rounds:Round[],request:typeof fetch=fetch,valid=()=>{},signal?:AbortSignal):Promise<Scan>{
 const base='https://gmail.googleapis.com/gmail/v1/users/me/messages';
 async function get(path:string,params:URLSearchParams){
  valid();
  const res=await request(base+path+'?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)});
  valid();
  if(res.status===429){
   const after=res.headers.get('Retry-After')?.trim()??'';
   const at=/^\d{1,8}$/u.test(after)?Date.now()+Number(after)*1000:after.endsWith(' GMT')?Date.parse(after):NaN;
   if(Number.isFinite(at)&&at>=Date.now())throw Object.assign(Error('RATE_LIMIT'),{retryAt:new Date(at).toISOString()});
   throw Error('RATE_LIMIT');
  }
  if(!res.ok)throw Error(res.status===401||res.status===403?'REAUTHORIZE':'NETWORK');
  const data:unknown=await res.json().catch(()=>null);
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('NETWORK');
  return data as Record<string,unknown>;
 }
 const terms=new Set<string>();
 for(const r of rounds){
  terms.add('subject:'+code(r));
  if(/^[a-z0-9_+.%-]+@[a-z0-9.-]+$/iu.test(r.to))terms.add('from:'+r.to);
 }
 if(!terms.size)throw Error('EMPTY');
 const q='after:'+Math.floor(since(rounds).getTime()/1000)+' -in:trash {'+[...terms].join(' ')+'}';
 const items:Header[]=[];
 const seen=new Set<string>(),cursors=new Set<string>();
 let partial=false,cursor='';
 const params=new URLSearchParams({format:'metadata',fields:'id,threadId,internalDate,labelIds,payload(headers)'});
 for(const h of fields)params.append('metadataHeaders',h);
 // Continuations share the original per-batch header budget. A truncated
 // listing never advances a watermark or schedules another mailbox read.
 for(let n=0;n<3;n++){
  const query=new URLSearchParams({q,includeSpamTrash:'true',maxResults:String(limit-seen.size),fields:'messages(id),nextPageToken,resultSizeEstimate'});
  if(cursor)query.set('pageToken',cursor);
  let page;
  try{page=await get('',query);}
  catch(error){
   if(n>0&&error instanceof Error&&error.message==='NETWORK')return {items,partial:true};
   throw error;
  }
  if(!Array.isArray(page.messages)&&page.resultSizeEstimate!==0){
   if(n>0)return {items,partial:true};
   throw Error('NETWORK');
  }
  const rows=Array.isArray(page.messages)?page.messages:[];
  const available=limit-seen.size;
  if(rows.length>available)partial=true;
  for(const row of rows.slice(0,available)){
   if(!row||typeof row.id!=='string'||!/^[-\w]{1,128}$/u.test(row.id)||seen.has(row.id)){partial=true;continue;}
   seen.add(row.id);
   let data;
   try{data=await get('/'+row.id,params);}
   catch(error){
    if(error instanceof Error&&error.message==='NETWORK'){return {items,partial:true};}
    throw error;
   }
   try{
    const headers=(data.payload as {headers:unknown}).headers;
    if(data.id!==row.id||typeof data.internalDate!=='string'||!/^\d+$/u.test(data.internalDate)||typeof data.threadId!=='string'||!data.threadId||!Array.isArray(headers)||!Array.isArray(data.labelIds)||data.labelIds.includes('TRASH'))throw Error('CHANGED');
    const lines=headers.map(h=>{
     if(typeof h.name!=='string'||!fields.some(f=>f.toLowerCase()===h.name.toLowerCase())||typeof h.value!=='string'||/[\r\n]/u.test(h.value))throw Error('HEADERS');
     return h.name+': '+h.value;
    });
    items.push({...(data.labelIds.includes('SENT')?{sent:true}:{}),source:{kind:'gmail',id:row.id},...await parse(Buffer.from(lines.join('\r\n')+'\r\n\r\n'),hash('gmail:'+row.id),new Date(Number(data.internalDate)),data.labelIds.includes('SPAM'),data.threadId)});
   }catch{partial=true;}
  }
  if(!page.nextPageToken)break;
  if(n===2||seen.size>=limit||typeof page.nextPageToken!=='string'||page.nextPageToken.length>2048||cursors.has(page.nextPageToken)){
   partial=true;break;
  }
  cursor=page.nextPageToken;cursors.add(cursor);
 }
 return {items,partial};
}
type Reader={
 connect():Promise<unknown>;close():void;
 list():Promise<{path:string;specialUse?:string|undefined}[]>;
 mailboxOpen(path:string,options:{readOnly:true}):Promise<{readOnly?:boolean|undefined;uidValidity:bigint}>;
 search(q:{since:Date;or:({from:string}|{subject:string})[]},o:{uid:true}):Promise<number[]|false|undefined>;
 fetchOne:ImapFlow['fetchOne'];
};
export async function qqHints(client:Reader,rounds:Round[],valid=()=>{},includeSent=false):Promise<Scan>{
 const items:Header[]=[];
 if(!rounds.length)throw Error('EMPTY');
 try{
  valid();await client.connect();valid();
  const folders=await client.list().catch(()=>[]);
  const spam=folders.filter(f=>f.specialUse==='\\Junk'||!f.specialUse&&/^(?:垃圾邮件|junk|spam)$/iu.test(f.path));
  const sent=folders.filter(f=>f.specialUse==='\\Sent'||!f.specialUse&&/^(?:已发送|已发邮件|sent|sent items)$/iu.test(f.path));
  const coverage:string[]=[];
  let partial=false;
  const or=rounds.flatMap(r=>[{from:r.to},{subject:code(r)}]);
  const locations=[['收件箱','INBOX'],['垃圾邮件',spam.length===1?spam[0]?.path:undefined],['已发',sent.length===1?sent[0]?.path:undefined]] as const;
  for(const [label,path] of locations){
   const out=label==='已发';
   if(out&&!includeSent){coverage.push('已发未查');continue;}
   if(!path||locations.filter(x=>x[1]===path).length!==1){
    coverage.push(label+'未查');partial||=!out;continue;
   }
   const previous:boolean=partial;
   partial=false;
   try{
    valid();
    const box=await client.mailboxOpen(path,{readOnly:true});
    if(!box.readOnly||!box.uidValidity)throw Error('UNVERIFIED');
    valid();
    const ids=await client.search({since:since(rounds),or:out?rounds.map(r=>({subject:code(r)})):or},{uid:true});
    if(!Array.isArray(ids))throw Error('UNVERIFIED');
    if(ids.length>limit)partial=true;
    for(const uid of ids.slice(-limit)){
     if(!Number.isSafeInteger(uid)||uid<=0){partial=true;continue;}
     valid();
     const msg=await client.fetchOne(String(uid),{uid:true,internalDate:true,headers:fields},{uid:true});
     if(!msg||msg.uid!==uid||!msg.headers||!msg.internalDate){partial=true;continue;}
     const key=hash(JSON.stringify(['qq',path,String(box.uidValidity),uid]));
     try{const header=await parse(msg.headers,key,new Date(msg.internalDate),label==='垃圾邮件');
      if(out)header.sent=true;
      header.source={kind:'qq',uid,validity:String(box.uidValidity),folder:path};
      items.push(header);}catch{partial=true;}
    }
   }catch(error){if(path==='INBOX')throw error;partial=true;}
   coverage.push(label+(partial?'未查完':'已查'));
   partial||=previous;
  }
  return {items,partial,scope:coverage.join("、")};
 }finally{client.close();}
}
