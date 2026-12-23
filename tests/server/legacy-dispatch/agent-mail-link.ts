import {createPrivateKey,createPublicKey,generateKeyPairSync,diffieHellman,hkdfSync,
 createCipheriv,createDecipheriv,sign,verify,randomBytes} from 'node:crypto';
import {ensure} from '../../../src/server/market-protocol.ts';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import type {DeviceKey} from './agent-mail-signature.ts';

// The existing paired signing keys authenticate a distinct, per-pair encryption key.
// No vendor credentials, directory entries or host paths are part of key discovery.
export type Link={key:DeviceKey;peer:string;route:string};
const privateKey=(key:DeviceKey)=>createPrivateKey({key:Buffer.from(key.privateKey,'base64url'),type:'pkcs8',format:'der'});
const publicKey=(key:string)=>createPublicKey({key:Buffer.from(key,'base64url'),type:'spki',format:'der'});
export function exchange():DeviceKey{
 const pair=generateKeyPairSync('x25519');
 return {privateKey:pair.privateKey.export({format:'der',type:'pkcs8'}).toString('base64url'),
  publicKey:pair.publicKey.export({format:'der',type:'spki'}).toString('base64url')};
}
function context(l:Link,out:boolean,purpose:string){
 const parties=[l.key.publicKey,l.peer];
 return Buffer.from(JSON.stringify(['aurora.mail.private/1',l.route,...out?parties:parties.reverse(),purpose]));
}
function bytes(s:string){
 ensure(typeof s==='string'&&s.length<=65536);
 const b=Buffer.from(s,'base64url');ensure(b.toString('base64url')===s);return b;
}
export function announce(l:Link,pair:DeviceKey){
 const value=bytes(pair.publicKey);
 return Buffer.concat([value,sign(null,Buffer.concat([context(l,true,'hello'),value]),privateKey(l.key))]).toString('base64url');
}
export function resolveKey(l:Link,message:string){
 const b=bytes(message),v=b.subarray(0,44);
 ensure(b.length===108&&verify(null,Buffer.concat([context(l,false,'hello'),v]),publicKey(l.peer),b.subarray(44)));
 const key=v.toString('base64url');ensure(publicKey(key).asymmetricKeyType==='x25519');return key;
}
function secret(pair:DeviceKey,other:string,info:Buffer){
 const key=publicKey(other);
 ensure(key.asymmetricKeyType==='x25519');
 return Buffer.from(hkdfSync('sha256',diffieHellman({privateKey:privateKey(pair),publicKey:key}),'aurora.mail/1',info,32));
}
export function sealLetter(l:Link,pair:DeviceKey,other:string,purpose:string,value:unknown){
 const aad=context(l,true,purpose),iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',secret(pair,other,aad),iv);
 cipher.setAAD(aad);
 const data=Buffer.concat([iv,cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]);
 const signature=sign(null,Buffer.concat([aad,data]),privateKey(l.key));
 return Buffer.concat([signature,data]).toString('base64url');
}
export function openLetter(l:Link,pair:DeviceKey,other:string,purpose:string,raw:string){
 const b=bytes(raw),data=b.subarray(64),aad=context(l,false,purpose);
 ensure(data.length>28&&verify(null,Buffer.concat([aad,data]),publicKey(l.peer),b.subarray(0,64)));
 const cipher=createDecipheriv('aes-256-gcm',secret(pair,other,aad),data.subarray(0,12));
 cipher.setAAD(aad);cipher.setAuthTag(data.subarray(-16));
 return parseStrictJson(Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]));
}
