import {createHash} from 'node:crypto';
import type {MailFile} from '../shared/agent-mail.ts';
export class MailError extends Error {}
export function requireMail(test:unknown,reason='请核对邮箱、当前任务及操作范围。'):asserts test{
 if(!test)throw new MailError(reason);
}
export const hash=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex');
export function address(raw:string){
 requireMail(typeof raw==='string'&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(raw));
 const trimmed=raw.trim(),[user,domain]=trimmed.split('@');
 requireMail(trimmed.length<=254&&user&&domain&&/^[\w.!#$%&'*+/=?^_|~-]{1,64}@[a-z0-9.-]+$/i.test(trimmed)
  &&!/^\.|\.\.|\.$/.test(user)&&domain.includes('.')&&domain.split('.').every(x=>x&&x.length<=63&&!/^-|-$/.test(x)),'请输入一个有效邮箱地址。');
 return user+'@'+domain.toLowerCase();
}
export function safeName(name:string){
 return name===name.trim()&&Buffer.byteLength(name)<=240&&!/^[.-]|[\\/:*\p{C}]|\.\./u.test(name)&&
  /\.(?:md|txt|csv|tsv|json|pdf|png|jpe?g|webp|xlsx|docx|pptx)$/i.test(name);
}
export function file(name:string,bytes:Buffer,contentId:string|null):MailFile{
 requireMail(safeName(name)&&bytes.length>0&&bytes.length<=20*1024**2,'文件为空、过大或类型不受支持，请改用安全原件。');
 requireMail(!/^(?:MZ|\x7fELF|#!)|^.{0,24}<(?:html|script|!doctype html)\b/i.test(bytes.subarray(0,80).toString('latin1')),'文件可能包含可执行内容。');
 const text=/\.(?:txt|csv|tsv|json|md)$/i.test(name)&&bytes.length<=1024**2?bytes.toString('utf8'):null;
 return {name,size:bytes.length,sha256:hash(bytes),contentId,text:text!==null&&Buffer.from(text).equals(bytes)?text:null};
}
