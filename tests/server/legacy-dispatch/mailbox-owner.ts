import {randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,readFileSync,realpathSync,unlinkSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {digest,ensure} from '../../../src/server/market-protocol.ts';
import {regular} from '../../../src/server/workspace-generation.ts';
import {requireMail} from '../../../src/server/agent-mail-message.ts';

// One per macOS login, outside portable backups and either product's private store.
// Never infer safe takeover from elapsed time or a PID (a child may still be running).
export function mailboxOwner(owner:'完整端'|'接单助手',directory=join(homedir(),'Library/Application Support/Aurora-Mail-Owners')){
 const token=randomUUID(),record=JSON.stringify({owner,token});
 let held='';
 function release(){
  if(!held)return;
  ensure(regular(held).size===Buffer.byteLength(record)&&readFileSync(held,'utf8')===record);
  unlinkSync(held);held='';
 }
 function acquire(email:string){
  const path=join(directory,digest(email.toLowerCase())+'.owner');
  if(held===path){
   ensure(regular(path).size===Buffer.byteLength(record)&&readFileSync(path,'utf8')===record);return;
  }
  ensure(!held);
  mkdirSync(directory,{recursive:true,mode:0o700});
  const s=lstatSync(directory);
  ensure(s.isDirectory()&&realpathSync(directory)===directory&&s.uid===process.getuid?.()&&!(s.mode&0o077));
  try{writeFileSync(path,record,{flag:'wx',mode:0o600,flush:true});held=path;}
  catch{
   let label='另一接收端';
   try{
    if(regular(path).size<256){
     const source=JSON.parse(readFileSync(path,'utf8')).owner;
     if(source==='完整端'||source==='接单助手')label=source;
    }
   }catch{/* Concurrent creation or unknown exit. Never remove another owner's lock. */}
   requireMail(false,label+'正在使用该邮箱或尚未确认退出。请先在原端结清并退出，再重新核验。');
  }
 }
 return {acquire,release};
}

// A QR login mutates a CLI workspace before its primary address is known.
// Hold both keys for a receiver and only the workspace during interactive login.
export function receiverOwner(label:'完整端'|'接单助手',workspace:string){
 const account=mailboxOwner(label),slot=mailboxOwner(label);
 let active=false;
 return {
  acquire(email:string){
   slot.acquire('workspace:'+workspace);
   try{account.acquire(email);active=true;}
   catch(error){if(!active)slot.release();throw error;}
  },
  release(){account.release();slot.release();active=false;}
 };
}
