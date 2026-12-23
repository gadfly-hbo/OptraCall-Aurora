import {connect} from 'node:tls';
import type {SMTPTransportGetSocket} from 'nodemailer/lib/smtp-transport';
import {createTransport} from 'nodemailer';
import {ImapFlow} from 'imapflow';
import {address} from './dispatch-files.ts';

export type MailCapability='verified'|'credentials'|'disabled'|'network'|'unverified';
export type MailCheck={send:MailCapability;read:MailCapability|'off'};

// Use the operating system's address ordering and Node's family selection.
// The library's separate DNS pool can choose a route whose TLS handshake
// resets. Hand over only a fully authenticated, hostname-checked TLS socket.
const smtpSocket:SMTPTransportGetSocket=(_options,callback)=>{
 const socket=connect({host:'smtp.qq.com',port:465,servername:'smtp.qq.com',
  rejectUnauthorized:true,minVersion:'TLSv1.2'});
 const timeout=setTimeout(()=>socket.destroy(Object.assign(Error('SMTP connection timeout'),{code:'ETIMEDOUT'})),12000);
 const failed=(error:Error)=>{clearTimeout(timeout);callback(Object.assign(error,{beforeSmtp:true}));};
 socket.once('error',failed);
 socket.once('secureConnect',()=>{
  if(!socket.authorized){socket.destroy(Object.assign(Error('SMTP TLS'),{code:'ETLS'}));return;}
  clearTimeout(timeout);socket.off('error',failed);
  callback(null,{connection:socket,secured:true});
 });
};
export function qqOptions(user:string,pass:string){
 const common={secure:true,logger:false as const,auth:{user,pass},tls:{rejectUnauthorized:true,minVersion:'TLSv1.2' as const},
  connectionTimeout:12000,greetingTimeout:12000,socketTimeout:20000};
 return {
  smtp:{...common,getSocket:smtpSocket,host:'smtp.qq.com',port:465,forceAuth:true,disableUrlAccess:true,disableFileAccess:true,debug:false},
  imap:{...common,host:'imap.qq.com',port:993,disableAutoIdle:true,disableCompression:true,logRaw:false},
 };
}
export interface QQConnections{
 smtp(config:ReturnType<typeof qqOptions>['smtp']):{verify():Promise<boolean>;close():void};
 imap(config:ReturnType<typeof qqOptions>['imap']):{
  connect():Promise<void>;mailboxOpen(name:string,options:{readOnly:true}):Promise<{readOnly?:boolean|undefined}>;close():void;
 };
}
const connections:QQConnections={
 smtp:config=>createTransport(config),
 imap(config){
  const client=new ImapFlow(config);
  // The pending command reports failure. Do not log provider responses.
  client.on('error',()=>{client.close();});
  return client;
 },
};
function failure(error:unknown):MailCapability{
 if(!error||typeof error!=='object')return 'unverified';
 const e=error as Record<string,unknown>;
 const detail=[e.response,e.responseText,e.message].filter(x=>typeof x==='string').join(' ');
 if(/(?:IMAP|SMTP|service).{0,32}(?:disabled|not enabled|未开启|已关闭)|请先开启(?:IMAP|SMTP)/iu.test(detail))return 'disabled';
 if(e.code==='EAUTH'||e.authenticationFailed===true||e.responseCode===535)return 'credentials';
 if(['ETIMEDOUT','ESOCKET','ECONNECTION','ECONNRESET','ECONNREFUSED','ENOTFOUND','EAI_AGAIN','EDNS','ETLS'].includes(String(e.code)))return 'network';
 return 'unverified';
}
export async function checkQQ(email:string,code:string,read:boolean,clients:QQConnections=connections):Promise<MailCheck>{
 let user:string;
 try{user=address(email);}catch{throw Error('INVALID_INPUT');}
 if(!user.endsWith('@qq.com')||typeof code!=='string'||!/^[a-z0-9]{16}$/iu.test(code)||typeof read!=='boolean')throw Error('INVALID_INPUT');
 const config=qqOptions(user,code);
 let send:MailCapability='unverified';
 try{
  const smtp=clients.smtp(config.smtp);
  try{if(await smtp.verify())send='verified';}finally{smtp.close();}
 }catch(error){send=failure(error);}
 if(!read)return {send,read:'off'};
 try{
  const imap=clients.imap(config.imap);
  try{
   await imap.connect();
   const inbox=await imap.mailboxOpen('INBOX',{readOnly:true});
   return {send,read:inbox.readOnly===true?'verified':'unverified'};
  }finally{imap.close();}
 }catch(error){return {send,read:failure(error)};}
}
