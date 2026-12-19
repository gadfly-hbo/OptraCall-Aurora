import {digest,ensure} from './market-protocol.ts';
import {parseDelivery} from './agent-mail-execute.ts';
import {validWindow,type Plan} from './agent-mail-schedule.ts';
import type {DeviceFile,Agent} from '../shared/devices.ts';

export type Packet={
 follow?:{gap:string;note:string;deliveryId:string;version:number};workspace:string;handoff:string;authorizationId:string;job:string;tool:Agent;confirmedAt:number;expiresAt:number;
 plan:Plan;files:DeviceFile[];title:string;version:number;body:string;
};
export const uuid=(s:string)=>typeof s==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s);
export function checkedFiles(files:DeviceFile[],output=false){
 ensure(Array.isArray(files)&&files.length<=20);
 const names=new Set<string>();
 let total=0;
 return files.map(f=>{
  const {name,base64,sha256,sizeBytes}=f;
  ensure(typeof name==='string'&&name.trim()===name&&name.length<=200&&!/^[.]|[\\/:]|\p{C}/u.test(name)&&
    (output?/\.(csv|md)$/i:/\.(txt|md|csv)$/i).test(name));
  const key=name.normalize('NFC').toLowerCase();
  ensure(!names.has(key)&&typeof base64==='string'&&Object.keys(f).length===4);
  names.add(key);
  const b=Buffer.from(base64,'base64');
  total+=b.length;
  ensure(b.length>0&&b.length<=(output?500000:100000)&&total<=(output?700000:400000)&&b.length===sizeBytes&&
    b.toString('base64')===base64&&digest(b)===sha256);
  ensure(!/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(new TextDecoder('utf8',{fatal:true}).decode(b)));
  return b;
 });
}
export function packet(p:Packet,now:number){
 ensure([p.job,p.workspace,p.handoff,p.authorizationId].every(uuid)&&p.job!==p.authorizationId);
 ensure((p.tool==='codex'||p.tool==='qoder')&&p.plan&&!Object.hasOwn(p.plan,'access')&&
   validWindow(p.confirmedAt,p.expiresAt,p.plan)&&[2,12,24].includes((p.expiresAt-p.confirmedAt)/3600000)&&p.confirmedAt<=now&&now<p.expiresAt);
 ensure(Number.isSafeInteger(p.version)&&p.version>0&&[p.title,p.body].every(x=>typeof x==='string'&&x.trim()&&!/[\0\p{Cs}]/u.test(x)));
 if(p.follow)ensure(uuid(p.follow.gap)&&uuid(p.follow.deliveryId)&&Number.isInteger(p.follow.version)&&typeof p.follow.note==='string'&&p.follow.note.trim());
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
