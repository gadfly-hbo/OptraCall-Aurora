import {verify} from 'node:crypto';
import {canonical} from '../../../src/shared/reliable-request-json.ts';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import {signed,publicPart,fingerprint,type DeviceKey} from './agent-mail-signature.ts';
import {ensure,digest} from '../../../src/server/market-protocol.ts';
import {attachments,type Event,type Card} from './mail-native-wire.ts';
import {checkedFiles,deviceResult,type Packet} from './device-transfer.ts';
import type {MailTransport,MailMessage} from './agent-mail-transport.ts';
import type {Agent,DeviceFile} from '../../../src/shared/devices.ts';
import {outputs} from '../../../src/shared/mail-native.ts';
import {cleanText} from './mail-native-tools.ts';

const protocol='aurora.open-task/1',control='aurora-ot1.json';
const kindMap={order:'order',claimed:'claimed',start:'started',progress:'progress',question:'question',blocked:'blocked',
 stop:'stop',stopped:'stopped',delivery:'delivery',unknown:'unknown',settled:'settled',received:'received'} as const;
const party=(c:Card)=>({email:c.email,fingerprint:fingerprint(c.key)});
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const hash=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const proof=(body:object)=>Buffer.from(protocol+'\n'+canonical(body));
const fields=(v:object,list:string)=>ensure(!!v&&Object.keys(v).sort().join(' ' )===list.split(' ').sort().join(' '));
export type OpenRef={capabilityRevision:string;round:number;orderHash:string};
export type OpenEvent=OpenRef&{eventId:string;createdAt:number};
export type Parent={orderId:string;orderHash:string;eventId:string;note:string};
type Order={packet:Packet;output:string;answer?:string;parent?:Parent};
function manifest(files:DeviceFile[]){
 return files.map(({name,sizeBytes,sha256})=>{
  ensure(name===name.normalize()&&sizeBytes<=100000);
  return {name,sizeBytes,sha256,mediaType:/\.csv$/i.test(name)?'text/csv':/\.md$/i.test(name)?'text/markdown':'text/plain'};
 });
}
function payload(e:Event){
 if(e.kind==='order'){
  const {packet:p,output,parent}=JSON.parse(e.data) as Order;
  return {taskRef:p.job,briefVersion:p.version,title:p.title,brief:p.body,attachments:manifest(p.files),
   return:output?{mode:'file',name:output}:{mode:'text'},startBefore:p.expiresAt,runMinutes:p.plan.runMinutes,priority:p.plan.priority,...(parent?{parent}:{})};
 }
 if(e.kind==='delivery'){
  const {files,...out}=deviceResult(e.data);
  return {...out,attachments:manifest(files)};
 }
 return {text:e.data};
}
function unsigned(a:Card,b:Card,e:Event){
 const {capabilityRevision,round,eventId,createdAt}=e.open!;
 ensure(e.kind!=='hello'&&e.kind!=='availability'&&e.route&&uuid(e.route.source)&&uuid(e.route.target));
 return {protocol,type:kindMap[e.kind],eventId,from:party(a),to:party(b),relation:e.route.source,epoch:e.route.target,seq:e.seq+1,createdAt,
  orderId:e.id,round,capabilityRevision,payload:payload(e)};
}
export function orderHash(a:Card,b:Card,e:Event){return digest(canonical(unsigned(a,b,e)));}
export const openSubject=(id:string)=>'Aurora OT1 '+id;
export function openMail(key:DeviceKey,a:Card,b:Card,e:Event){
 ensure(key.publicKey===a.key&&a.key!==b.key);
 const body={...unsigned(a,b,e),orderHash:e.open!.orderHash};
 const bytes=Buffer.from(canonical({body,signature:signed(key,proof(body))}));
 ensure(bytes.length<=262144);
 return {subject:openSubject(body.eventId),files:[{name:control,bytes},...attachments(e)]};
}

export function verifyOpen(raw:Uint8Array,a:Card,b:Card){
 ensure(raw.length<=262144&&a.key!==b.key&&a.email!==b.email);
 const value=parseStrictJson(Buffer.from(raw)) as {body:ReturnType<typeof unsigned>&{orderHash:string};signature:string};
 fields(value,'body signature');
 const {body,signature}=value;
 // The OT1 profile requires canonical wire bytes too, so duplicate keys and alternate encodings never alias.
 ensure(Buffer.from(raw).equals(Buffer.from(canonical(value))));
 JSON.stringify(value,(name,v)=>{
  ensure(!/\p{Cs}/u.test(name)&&(typeof v!=='string'||!/\p{Cs}/u.test(v)));
  return v;
 });
 fields(body,'protocol type eventId from to relation epoch seq createdAt orderId round orderHash capabilityRevision payload');
 ensure(body.protocol===protocol&&canonical(body.from)===canonical(party(a))&&canonical(body.to)===canonical(party(b)));
 ensure(typeof signature==='string'&&Buffer.from(signature,'base64url').toString('base64url')===signature&&signature.length===86&&
  verify(null,proof(body),publicPart(a.key),Buffer.from(signature,'base64url')));
 ensure([body.relation,body.epoch,body.orderId,body.eventId,body.capabilityRevision].every(uuid)&&hash(body.orderHash));
 ensure(Number.isSafeInteger(body.createdAt)&&body.createdAt>0&&Number.isSafeInteger(body.round)&&body.round>0&&
  Number.isSafeInteger(body.seq)&&body.seq>0&&body.seq<=64);
 const {orderHash,...rest}=body;
 if(body.type==='order')ensure(body.seq===1&&digest(canonical(rest))===orderHash);
 return body;
}

export async function readOpen(t:MailTransport,m:MailMessage,a:Card,b:Card,tool:Agent){
 if(m.from!==a.email||m.to.length!==1||m.to[0]!==b.email||m.copied)return;
 const f=m.attachments.find(x=>x.name===control&&x.size<=262144);
 if(!f)return;
 const raw=await t.download(m.id,f.id);
 let body;
 try{body=verifyOpen(raw,a,b);}catch{return;}
 const {eventId,createdAt,orderHash,capabilityRevision,round,orderId:id,seq,relation:source,epoch:target,type,payload:p}=body;
 const kind=Object.entries(kindMap).find(([,v])=>v===type)?.[0] as Event['kind']|undefined;
 if(!kind||m.subject!==openSubject(eventId))return;
 const descriptors='attachments' in p?p.attachments:[];
 if(!Array.isArray(descriptors)||descriptors.length>20||m.attachments.length!==1+descriptors.length)return;
 const files:DeviceFile[]=[];
 for(const v of descriptors){
  if(!v||!Number.isInteger(v.sizeBytes)||v.sizeBytes<=0||v.sizeBytes>100000||typeof v.name!=='string')return;
  const att=m.attachments.find(y=>y.name.normalize()===v.name&&y.size===v.sizeBytes);
  if(!att)return;
  const bytes=Buffer.from(await t.download(m.id,att.id));
  if(digest(bytes)!==v.sha256||bytes.length!==v.sizeBytes)return;
  files.push({name:v.name,sizeBytes:v.sizeBytes,sha256:v.sha256,base64:bytes.toString('base64')});
 }
 try{
  checkedFiles(files,type==='delivery');
  let data:string;
  if(type==='order'&&'brief' in p){
   const output=p.return.mode==='text'?'':p.return.name;
   ensure(uuid(p.taskRef)&&outputs.some(x=>x===output)&&typeof output==='string');
   const parent=p.parent;
   if(parent){
    fields(parent,'orderId orderHash eventId note');
    ensure(uuid(parent.orderId)&&uuid(parent.eventId)&&hash(parent.orderHash)&&cleanText(parent.note).length<=20000);
   }
   ensure(!!parent===(round>1));
   // Internal opaque references are scoped to this order. No sender-side workspace or handoff IDs travel.
   const packet:Packet={workspace:source,handoff:target,authorizationId:id,job:p.taskRef,tool,version:p.briefVersion,
    title:cleanText(p.title),body:cleanText(p.brief),confirmedAt:createdAt,expiresAt:p.startBefore,plan:{priority:p.priority,runMinutes:p.runMinutes},files};
   data=JSON.stringify({settle:true,packet,output,...(parent?{parent,answer:parent.note}:{})});
  }else if(type==='delivery'&&'body' in p){
   data=JSON.stringify({contract:'aurora.delivery/1',title:p.title,summary:p.summary,body:p.body,kind:p.kind,files});
   deviceResult(data);
  }else{
   ensure('text' in p&&typeof p.text==='string'&&p.text.length<=1000);
   data=p.text;
  }
  const event:Event={id,seq:seq-1,kind,data,route:{source,target},hash:orderHash,open:{eventId,createdAt,orderHash,capabilityRevision,round}};
  ensure(canonical(p)===canonical(payload(event)));
  return event;
 }catch{return;}
}
