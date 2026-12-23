import {digest,ensure} from '../../../src/server/market-protocol.ts';
import {parseDelivery} from './agent-mail-execute.ts';
import {validWindow,type Plan} from '../../../src/server/agent-mail-schedule.ts';
import type {DeviceFile,Agent} from '../../../src/shared/devices.ts';

import type {Permit} from './device-access.ts';
export type Packet={permit?:Permit;task?:string;
 follow?:{gap:string;note:string;deliveryId:string;version:number};workspace:string;handoff:string;authorizationId:string;job:string;tool:Agent;confirmedAt:number;expiresAt:number;
 plan:Plan;files:DeviceFile[];title:string;version:number;body:string;
};
export const uuid=(s:string)=>typeof s==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s);
export function checkedFiles(files:DeviceFile[],output=false){
 if(!Array.isArray(files)||files.length>20)throw Error('随单材料最多 20 件。');
 let total=0;
 const names=new Set<string>();
 for(const f of files){
  if(typeof f?.name!=='string')throw Error('请检查文件名。');
  const name=f.name.normalize('NFC').toLowerCase();
  if(names.has(name))throw Error('文件重名，请移除重复材料：'+f.name.slice(0,200));
  if(!output&&(!f.sizeBytes||f.sizeBytes>100000))throw Error('材料须在 1 至 100000 字节之间：'+f.name.slice(0,200));
  if(!output&&(total+=f.sizeBytes)>400000)throw Error('随单材料合计不能超过 400000 字节。');
  names.add(name);
 }
 try{return decode(files,output);}catch{throw Error('请核对文件名、UTF-8 编码及材料内容。');}
}
function decode(files:DeviceFile[],output:boolean){
 ensure(Array.isArray(files)&&files.length<=20);
 let total=0;
 return files.map(f=>{
  const {name,base64,sha256,sizeBytes}=f;
  ensure(typeof name==='string'&&name.trim()===name&&name.length<=200&&!/^[.]|[\\/:]|\p{C}/u.test(name)&&
    (output?/\.(csv|md)$/i:/\.(txt|md|csv)$/i).test(name));
  ensure(typeof base64==='string'&&Object.keys(f).length===4);
  const b=Buffer.from(base64,'base64');
  total+=b.length;
  ensure(b.length>0&&b.length<=(output?500000:100000)&&total<=(output?700000:400000)&&b.length===sizeBytes&&
    b.toString('base64')===base64&&digest(b)===sha256);
  ensure(!/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(new TextDecoder('utf8',{fatal:true}).decode(b)));
  return b;
 });
}
// An old reader rejects extra schedule fields even if it ignores unknown top-level fields.
export function encodePacket(p:Packet){
 const raw=JSON.stringify(p.permit?{...p,plan:{...p.plan,direct:1}}:p);
 ensure(Buffer.byteLength(raw)<900000);return raw;
}
export function decodePacket(raw:string){
 const p=JSON.parse(raw);
 if(p.permit){ensure(p.plan.direct===1);delete p.plan.direct;}
 return p as Packet;
}
export function packet(p:Packet,now:number){
 ensure([p.job,p.workspace,p.handoff,p.authorizationId].every(uuid)&&p.job!==p.authorizationId);
 ensure((p.tool==='codex'||p.tool==='qoder')&&p.plan&&!Object.hasOwn(p.plan,'access')&&
   validWindow(p.confirmedAt,p.expiresAt,p.plan)&&[2,12,24].includes((p.expiresAt-p.confirmedAt)/3600000)&&p.confirmedAt<=now&&now<p.expiresAt);
 ensure(Number.isSafeInteger(p.version)&&p.version>0&&[p.title,p.body].every(x=>typeof x==='string'&&x.trim()&&!/[\0\p{Cs}]/u.test(x)));
 if(p.follow)ensure(uuid(p.follow.gap)&&uuid(p.follow.deliveryId)&&Number.isInteger(p.follow.version)&&typeof p.follow.note==='string'&&p.follow.note.trim());
 if(p.permit)ensure(uuid(p.task??'')&&p.permit.job===p.job&&p.permit.tool===p.tool&&p.permit.choice.confirmed===true);
 checkedFiles(p.files);
 ensure(Buffer.byteLength(JSON.stringify(p))<900000);
 return p;
}
export function deviceResult(text:string){
 const {raw,...out}=parseDelivery(text);
 checkedFiles(out.files,true);
 return out;
}

export const width=48000;
export function part(raw:string,index:number){
 const bytes=raw.slice(index*width,(index+1)*width);
 return {index,bytes,hash:digest(JSON.stringify(bytes)),size:raw.length,sum:digest(raw)};
}
export function receive(prefix:string,p:ReturnType<typeof part>){
 const {index,bytes,hash,size,sum}=p,start=index*width;
 ensure(Number.isInteger(index)&&start>=0&&start<=prefix.length&&typeof bytes==='string'&&
   Number.isSafeInteger(size)&&size<=900000&&size>start&&bytes.length===Math.min(width,size-start)&&digest(JSON.stringify(bytes))===hash);
 if(start<prefix.length)ensure(prefix.slice(start,start+width)===bytes);
 const raw=start===prefix.length?prefix+bytes:prefix,done=raw.length===size;
 ensure(raw.length<=size&&(!done||digest(raw)===sum));
 return {raw,done};
}

export function sameRound(previous:Packet,current:Packet,status:string){
 if(previous.authorizationId===current.authorizationId)return true;
 if(previous.workspace!==current.workspace||previous.handoff!==current.handoff||previous.follow?.gap!==current.follow?.gap)return false;
 return !current.follow||status!=='stopped';
}
