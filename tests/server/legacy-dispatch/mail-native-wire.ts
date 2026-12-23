import {verify} from 'node:crypto';
import {address,type MailTransport} from './agent-mail-transport.ts';
import {signed,publicPart,fingerprint,type DeviceKey} from './agent-mail-signature.ts';
import {digest,ensure} from '../../../src/server/market-protocol.ts';
import {packet,deviceResult,uuid,type Packet} from './device-transfer.ts';
import {requiredMailItems} from '../../../src/shared/agent-mail.ts';

export type Card={key:string;email:string};
export function card(key:string,email:string):Card{
 fingerprint(key);
 return {key,email:address(email)};
}
export const kinds=['received','hello','availability','order','stop','settled','claimed','start','progress','question','blocked','stopped','delivery','unknown'] as const;
export type Event={open?:import('./open-task.ts').OpenEvent;route?:{source:string;target:string};id:string;kind:typeof kinds[number];seq:number;hash:string;data:string};
const domain='aurora.native-mail/1';
const proof=(a:Card,b:Card,e:Event)=>Buffer.from(JSON.stringify([e.route?'aurora.native-mail/2':domain,a.key,a.email,b.key,b.email,e]));
export function seal(key:DeviceKey,a:Card,b:Card,e:Event){
 ensure(key.publicKey===a.key&&a.key!==b.key&&a.email!==b.email);
 return JSON.stringify({event:e,signature:signed(key,proof(a,b,e))});
}
export function unseal(raw:string,a:Card,b:Card):Event{
 ensure(Buffer.byteLength(raw)<1600000);
 const {event:e,signature}=JSON.parse(raw);
 ensure(a.key!==b.key&&a.email!==b.email&&JSON.stringify({event:e,signature})===raw&&typeof signature==='string'&&
  /^[\w-]{86}$/.test(signature)&&verify(null,proof(a,b,e),publicPart(a.key),Buffer.from(signature,'base64url')));
 if(e.route!==undefined)ensure(e.route&&uuid(e.route.source)&&(uuid(e.route.target)||e.kind==='hello'&&e.route.target===''));
 ensure(!('open' in e)&&e.kind!=='received'&&uuid(e.id)&&kinds.includes(e.kind)&&Number.isSafeInteger(e.seq)&&e.seq>=0&&e.seq<64&&
  /^[a-f0-9]{64}$/.test(e.hash)&&typeof e.data==='string');
 return e;
}
export function validateOrder(value:unknown,since:number,now:number){
 const p=packet(value as Packet,now);
 ensure(p.confirmedAt>=since&&!('permit' in p)&&!('task' in p));
 for(const item of requiredMailItems(p.body))
  ensure(item.name&&p.files.some(f=>f.name.normalize()===item.name+(item.file?'':'.txt')));
 return p;
}
export const subject=(e:Event)=>'Aurora AM1 '+e.id+' '+e.seq+' '+e.kind;
export function attachments(e:Event){
 const files=e.kind==='order'?(JSON.parse(e.data) as {packet:Packet}).packet.files:e.kind==='delivery'?deviceResult(e.data).files:[];
 ensure(!files.some(f=>f.name.toLowerCase()==='aurora-am1.txt'));
 return files.map(f=>({name:f.name,bytes:Buffer.from(f.base64,'base64')}));
}
export async function receive(t:MailTransport,id:string,a:Card,b:Card,m?:Awaited<ReturnType<MailTransport['read']>>){
 m??=await t.read(id);
 if(m.from!==a.email||m.to.length!==1||m.to[0]!==b.email)return;
 const f=m.attachments.find(x=>x.name==='aurora-am1.txt'&&x.size<1600000);
 if(!f)return;
 const raw=Buffer.from(await t.download(id,f.id)).toString('utf8');
 let e:Event,files;
 try{e=unseal(raw,a,b);files=attachments(e);}catch{return;}
 if(m.subject!==subject(e)||m.attachments.length!==files.length+1)return;
 for(const x of files){
  const att=m.attachments.find(y=>y.name.normalize()===x.name.normalize()&&y.size===x.bytes.length);
  if(!att||digest(Buffer.from(await t.download(id,att.id)))!==digest(x.bytes))return;
 }
 return e;
}
