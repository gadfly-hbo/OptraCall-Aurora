import {createPrivateKey,createPublicKey,generateKeyPairSync,sign,verify} from 'node:crypto';
import {budget,type Plan,type Schedule} from '../../../src/server/agent-mail-schedule.ts';
import type {MiniAuthorization} from './agent-mail-runner.ts';
import type {MarketConnection} from './market-github.ts';
import {digest,ensure,replayMarket,uuid,validateEvent,type MarketEvent,type SignedEvent} from '../../../src/server/market-protocol.ts';
import {validateMarketSeal,type MarketMail} from '../../../src/server/market-store.ts';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import {canonical} from '../../../src/server/reliable-operations.ts';

export type DeviceKey={privateKey:string;publicKey:string};
export function deviceKey():DeviceKey{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 return {privateKey:privateKey.export({type:'pkcs8',format:'der'}).toString('base64url'),
  publicKey:publicKey.export({type:'spki',format:'der'}).toString('base64url')};
}
function decode(s:string,length:number){
 ensure(typeof s==='string'&&s.length===Math.ceil(length*4/3));
 const bytes=Buffer.from(s,'base64url');
 ensure(bytes.length===length&&bytes.toString('base64url')===s);
 return bytes;
}
export function publicPart(value:string){
 const key=createPublicKey({key:decode(value,44),format:'der',type:'spki'});
 ensure(key.asymmetricKeyType==='ed25519'&&key.export({format:'der',type:'spki'}).toString('base64url')===value);
 return key;
}
export function fingerprint(publicKey:string){
 publicPart(publicKey);
 return digest(Buffer.from(publicKey,'base64url'));
}

export type VerifiedGrant=MiniAuthorization&Readonly<{
 head:string;handoff:string;digest:string;device:string;publisher:number;root:string;
}>;
type RecordData=Record<string,unknown>;
function proof(domain:'grant'|'result',fields:object){
 return Buffer.from('aurora.agent-mail/'+domain+'/1\n'+canonical(fields));
}
export function signed(key:DeviceKey,bytes:Buffer){
 const part=createPrivateKey({key:decode(key.privateKey,48),type:'pkcs8',format:'der'});
 ensure(part.asymmetricKeyType==='ed25519'&&part.export({type:'pkcs8',format:'der'}).toString('base64url')===key.privateKey&&
  createPublicKey(part).export({type:'spki',format:'der'}).toString('base64url')===key.publicKey);
 return sign(null,bytes,part).toString('base64url');
}
function packet(raw:string){
 ensure(typeof raw==='string'&&Buffer.byteLength(raw)<980000);
 const obj=parseStrictJson(Buffer.from(raw)) as RecordData;
 ensure(obj&&typeof obj==='object'&&!Array.isArray(obj)&&JSON.stringify(obj)===raw);
 return obj;
}
function fileList(items:unknown){
 ensure(Array.isArray(items)&&items.length<=64);
 let total=0;
 return items.map(f=>{
  ensure(f&&Object.keys(f).sort().join(',')==='base64,name,sha256,sizeBytes'&&typeof f.name==='string'&&f.name.trim()&&
   !/[\\/\0\p{Cs}]/u.test(f.name)&&typeof f.base64==='string');
  const bytes=Buffer.from(f.base64,'base64');
  total+=bytes.length;
  ensure(total<=700000&&bytes.toString('base64')===f.base64&&bytes.length===f.sizeBytes&&digest(bytes)===f.sha256);
  return {name:f.name,sha256:f.sha256,sizeBytes:f.sizeBytes};
 });
}
const sha=(s:unknown)=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
function checkBase(p:RecordData,e:MarketEvent,parent:string,route:MarketConnection){
 ensure(validateEvent(e)&&['publish','replace'].includes(e.kind)&&e.target===route.publisher&&
  sha(parent)&&sha(route.anchor)&&/^[\w-]+$/.test(route.repositoryId));
 ensure(Object.keys(p).sort().join(',')==='body,files,materials,references,title,version'&&
  typeof p.title==='string'&&p.title.slice(0,200)===e.message&&typeof p.body==='string'&&p.body.trim()&&
  Number.isSafeInteger(p.version)&&Number(p.version)>0&&Array.isArray(p.references)&&Array.isArray(p.materials));
 for(const m of p.materials)ensure(m&&(m.body===null?m.bodySha256===null:typeof m.body==='string'&&digest(m.body)===m.bodySha256));
 return fileList(p.files);
}
export function sealGrant(key:DeviceKey,receiver:string,route:MarketConnection,tool:MiniAuthorization['tool'],
 confirmedAt:number,authorizationId:string,schedule?:Schedule):MarketMail{
 const issuer=fingerprint(key.publicKey),device=fingerprint(receiver);
 ensure(issuer!==device);
 return {seal(h,base,event,parent){
  const data=packet(base),files=checkBase(data,event,parent,route),s=h.snapshot;
  ensure(h.visibility==='restricted'&&h.id===event.handoff&&h.taskId===event.job&&s.task.id===event.job&&
   h.recipient.toLowerCase()===route.login.toLowerCase()&&event.digest===digest(base));
  const expected={title:s.task.name,version:s.brief.version,body:s.brief.body,references:s.references,
   materials:(s.materials??[]).map(({title,versionLabel,range,sourceFingerprint,body,bodySha256})=>({title,versionLabel,range,sourceFingerprint,body,bodySha256})),
   files:s.contents.map(({name,sha256,sizeBytes})=>({name,sha256,sizeBytes}))};
  ensure(canonical({...data,files})===canonical(expected));
  const grant={v:schedule?.plan.access?3:schedule?2:1,...(schedule?{plan:schedule.plan}:{}),root:route.anchor,repositoryId:route.repositoryId,publisher:route.publisher,target:event.target,
   job:event.job,handoff:h.id,operation:event.operation,parent,digest:event.digest,authorizationId,device,issuer,tool,
   confirmedAt,expiresAt:schedule?schedule.expiresAt:confirmedAt+7_200_000};
  const mailAuthorization={...grant,signature:signed(key,proof('grant',{grant,event}))};
  validateMarketSeal({key:event.operation,task:event.job,mailAuthorization},event,parent,route);
  const result=JSON.stringify({...data,mailAuthorization});
  ensure(Buffer.byteLength(result)<980000);
  return result;
 }};
}

export function verifyGrant(data:string,row:SignedEvent,route:MarketConnection,issuer:string,receiver:string):VerifiedGrant{
 const {event,parent}=row;
 ensure(row.verified===true&&row.actor===route.publisher&&sha(row.sha)&&row.sha!==parent&&Number.isFinite(Date.parse(row.at))&&
  event.digest===digest(data));
 const {mailAuthorization,...base}=packet(data);
 checkBase(base,event,parent,route);
 const checked=validateMarketSeal({key:event.operation,task:event.job,mailAuthorization},event,parent,route);
 const {signature,...grant}=checked.mailAuthorization;
 const device=fingerprint(receiver),source=fingerprint(issuer),hash=digest(JSON.stringify(base));
 ensure(source!==device&&grant.issuer===source&&grant.device===device&&grant.digest===hash&&
  typeof signature==='string'&&verify(null,proof('grant',{grant,event:{...event,digest:hash}}),publicPart(issuer),decode(signature,64)));
 ensure((grant.tool==='codex'||grant.tool==='qoder')&&uuid(grant.authorizationId));
 return Object.freeze({job:event.job,tool:grant.tool,authorizationId:grant.authorizationId,confirmedAt:checked.confirmedAt,
  expiresAt:checked.expiresAt,...(checked.plan?{plan:checked.plan}:{}),head:row.sha,handoff:event.handoff,digest:event.digest,device,publisher:row.actor,root:route.anchor});
}

function checkDelivery(d:RecordData){
 ensure(Object.keys(d).sort().join(',')==='body,files,kind,summary,title'&&(d.kind==='stage'||d.kind==='final'));
 ensure(typeof d.title==='string'&&d.title.trim()&&d.title.length<=200&&typeof d.summary==='string'&&d.summary.length<=20000&&
  typeof d.body==='string'&&d.body.trim()&&!d.body.startsWith('\uFEFF')&&
  [d.title,d.summary,d.body].every(s=>!/[\0\p{Cs}]/u.test(s)));
 fileList(d.files);
}
function interval(startedAt:number,endedAt:number,plan?:Plan){
 ensure(Number.isSafeInteger(startedAt)&&Number.isSafeInteger(endedAt)&&startedAt>0&&
  endedAt>=startedAt&&endedAt-startedAt<=budget(plan));
}

export function sealResult(key:DeviceKey,authorizationId:string,handoff:string,raw:string,claim:string,
 startedAt:number,endedAt:number,plan?:Plan):string{
 const data=packet(raw);
 checkDelivery(data);interval(startedAt,endedAt,plan);
 ensure(uuid(authorizationId)&&uuid(handoff)&&sha(claim));
 const result={v:1,authorizationId,handoff,claim,startedAt,endedAt,digest:digest(raw),device:fingerprint(key.publicKey)};
 const mailResult={...result,signature:signed(key,proof('result',result))};
 const bytes=JSON.stringify({...data,mailResult});
 ensure(Buffer.byteLength(bytes)<980000);
 return bytes;
}

// GitHub timestamps may omit milliseconds. The device clock stays at full precision.
function latest(row:SignedEvent){
 const n=Date.parse(row.at);
 return n%1000===0?n+999:n;
}

export function verifyResult(data:string,row:SignedEvent,rows:SignedEvent[],grant:VerifiedGrant,receiver:string):void{
 const {mailResult,...body}=packet(data);
 checkDelivery(body);
 const {signature,...result}=mailResult as RecordData;
 const {startedAt,endedAt}=result;
 ensure(Object.keys(result).sort().join(',')==='authorizationId,claim,device,digest,endedAt,handoff,startedAt,v'&&
  typeof startedAt==='number'&&typeof endedAt==='number'&&typeof signature==='string');
 interval(startedAt,endedAt,grant.plan);
 ensure(result.v===1&&result.authorizationId===grant.authorizationId&&result.handoff===grant.handoff&&
  result.digest===digest(JSON.stringify(body))&&result.device===grant.device&&grant.device===fingerprint(receiver));
 ensure(verify(null,proof('result',result),publicPart(receiver),decode(signature,64)));

 const state=replayMarket(grant.job,grant.publisher,grant.root,rows);
 ensure(state.active===grant.handoff&&state.worker===grant.publisher&&state.started&&!state.stopping&&!state.offer&&
  state.target===grant.publisher&&new Set(rows.map(r=>r.sha)).size===rows.length);
 const i=rows.findIndex(r=>r.sha===grant.head),source=rows[i],claim=rows[i+1],start=rows[i+2];
 const j=rows.findIndex(r=>r.sha===row.sha);
 ensure(source&&claim&&start&&j>i+2&&canonical(rows[j])===canonical(row)&&row.event.digest===digest(data));
 ensure(['publish','replace'].includes(source.event.kind)&&source.event.digest===grant.digest&&
  source.event.handoff===grant.handoff&&source.event.target===grant.publisher&&source.actor===grant.publisher);
 for(const [record,kind] of [[claim,'claim'],[start,'start'],[row,'deliver']] as const){
  ensure(record.event.kind===kind&&record.event.handoff===grant.handoff&&record.actor===grant.publisher&&
   record.event.message===grant.tool+' · '+kind);
 }
 ensure(result.claim===claim.sha&&state.attempt===claim.event.attempt&&
  rows.filter(r=>r.event.kind==='deliver'&&r.event.handoff===grant.handoff&&r.event.digest===row.event.digest).length===1);
 ensure(latest(claim)>=grant.confirmedAt&&startedAt>=Date.parse(start.at)&&
  startedAt>=grant.confirmedAt&&startedAt<grant.expiresAt&&endedAt<=latest(row));
}
