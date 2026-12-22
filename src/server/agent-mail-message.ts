import {createHash} from 'node:crypto';
import {requiredMailItems,type MailContact,type MailFile} from '../shared/agent-mail.ts';
import type {HandoffSnapshot} from '../shared/collaboration-contracts.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {MailMessage} from './agent-mail-transport.ts';

export class MailError extends Error {}
export function requireMail(test:unknown,reason='请核对邮箱、当前任务及操作范围。'):asserts test{
 if(!test)throw new MailError(reason);
}
export const hash=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex');
export const now=()=>new Date().toISOString();
export const same=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
export function address(raw:string){
 requireMail(typeof raw==='string'&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(raw));
 const trimmed=raw.trim(),[user,domain]=trimmed.split('@');
 requireMail(trimmed.length<=254&&user&&domain&&/^[\w.!#$%&'*+/=?^_|~-]{1,64}@[a-z0-9.-]+$/i.test(trimmed)
  &&!/^\.|\.\.|\.$/.test(user)&&domain.includes('.')&&domain.split('.').every(x=>x&&x.length<=63&&!/^-|-$/.test(x)),'请输入一个有效邮箱地址。');
 return user+'@'+domain.toLowerCase();
}
export function temporaryRecipient(raw:string):MailContact{
 const email=address(raw);
 return {key:'once-'+hash(email),rev:0,name:'本次收件人',email,github:'',type:'person',enabled:true,preferred:false};
}
export function contact(v:MailContact){
 requireMail(v&&typeof v.name==='string'&&v.name.trim()&&v.name.length<=80&&!/[\p{C}\u2028\u2029]/u.test(v.name)
  &&typeof v.github==='string'&&(!v.github||/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(v.github))
  &&['person','agent'].includes(v.type)&&typeof v.enabled==='boolean'&&typeof v.preferred==='boolean','请核对名称、身份与 GitHub 登录名。');
 return {name:v.name.trim(),email:address(v.email),enabled:v.enabled,preferred:v.enabled&&v.preferred,type:v.type,github:v.github};
}
export function invitation(line:string,legacyCode?:string){
 requireMail(typeof line==='string'&&Array.from(line).length<=80&&!/[\p{C}\u2028\u2029]|(?:[a-z][\w+-]*:|www\.|[\w-]+\.[a-z]{2,}\b)|(?:^|\s)(?:git|ssh|bash|sh|curl|wget|sudo|python3?|npm|npx|rm|cd|ls|node\s+-)\s*[\s-]|[|;&`$<>]/iu.test(line),'邀请可留空，或填写 80 字以内、不含链接和命令的单行短句。');
 if(legacyCode)return ['您好，邀请您参与协作。',line.trim(),'请直接回复本邮件联系发件人。此信仅为邀请，未委托任务。','通知号 '+legacyCode].filter(Boolean).join('\n\n');
 return ['你好，我想邀请你参与一项协作。',line,'如有意向，请回复本邮件并保留邀请编号。具体材料另行确认。'].filter(Boolean).join('\n');
}
// A locator or upload notice is not an artifact. Keep the original message
// for inspection, but don't let confirmation alone make it a delivery.
export function containsResult(body:string,direct=false){
 return body.split(/\r?\n/u).some(raw=>{
  const line=raw.trim().replace(/^[。！!，,、；;：:\s]+/u,'');
  if(!line||/^(?:\[[^\]]*\]\([^)]+\)|[^\s/\\]+\.[a-z][a-z0-9]{0,7}[。！!，,、；;：:\s]*)$/iu.test(line))return false;
  if(/^(?:请|结果|具体|详见|查看|见|文件|附件|成果|在|链接|地址|下载|已上传|保存于|位于|报告|路径|参见|[：:\s])*(?:[a-z]+:\/\/|www\.|\.{0,2}\/|~\/|[a-z]:\\|\\\\)/iu.test(line))return false;
  const rest=line.replace(/^(?:请|详见|参见|查看|结果|成果|具体|全部|见|附上|已|发送|发出|上传|交付|提交|完成|附件|文件|查收|报告|如|在|中|[。！!，,、；;：:\s])+/u,'');
  if(direct){
   // Apply to both marked and ordinary direct replies. A locator with
   // handover instructions is not an artifact. Keep the original untouched.
   const withoutLinks=line
    .replace(/\[[^\]\n]{0,500}\]\([^)\n]{1,4096}\)/gu,' ')
    .replace(/(?:https?:\/\/|ftp:\/\/|www\.|(?<=^|[\s：:\u4e00-\u9fff])(?:\.{0,2}\/|~\/|[a-z]:\\|\\\\))[^\s，。！？；]+/giu,' ')
    .replace(/[^\s/\\，。！？；:：]{1,240}\.(?:csv|txt|md|pdf|xlsx?|docx?|pptx?|zip|png|jpg|json)\b/giu,' ');
   const substantive=withoutLinks.replace(/(?:这是|本次|以下|通知|报告|工作|文档|材料|明细|文件|见|附件|请|查看|查阅|查收|接收|验收|结果|成果|交付|我们|我|这项|任务|已经|已|都|全部|做|完成|完|好|处理|搞定|提交|上传|发送|了|啦|参见|详见|路径|地址|网址|链接|下载|保存|在|于|如下|这里|点击|打开|位于|[：:，,。！!；;、\\/\s])/gu,'');
   if(!substantive||!withoutLinks.replace(/\b(?:please|see|check|download|find|attached|the|file|report|link|results?|delivery|uploaded|submitted|done|completed|at|here)\b|[\s:,.!]/gi,''))return false;
  }
  if(!rest||/^[^\s/\\]+\.[a-z][a-z0-9]{0,7}[。！!，,、；;：:\s]*$/iu.test(rest))return false;
  return !/^(?:(?:please )?(?:see|find) (?:the )?|(?:delivery|results?|files?) )?(?:attached|attachment|sent|submitted|completed|delivered|done)\.?$/iu.test(line);
 });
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
export function withinLimit(body:string,files:MailFile[]){
 const size=files.reduce((n,f)=>n+4*Math.ceil(f.size/3)+2*Math.ceil(f.size/57)+4096,65536+4*Math.ceil(Buffer.byteLength(body)/3));
 requireMail(files.length<=50&&size<=20*1024**2&&Buffer.byteLength(body)<=1024**2,'附件数量或含编码的邮件大小超过安全上限，请减少选材。');
}
export function mailSubject(subject:string,original:string){
 if(subject.replace(/^(?:(?:re|回复)\s*[:：]\s*)+/iu,'')===original)return 'reply';
 const bounce=/^(?:退信|退件|投递失败|undeliverable|delivery status notification \(failure\)|returned mail)\s*[:：]\s*/iu;
 return bounce.test(subject)&&subject.replace(bounce,'')===original?'bounce':null;
}
export async function bundle(w:string,contents:ContentCommands,s:HandoffSnapshot,code:string,archived=false,previousBody?:string){
 if(!archived){
  for(const item of requiredMailItems(s.brief.body)){
   const names=s.contents.map(f=>f.name);
   if(!item.file)names.push(...(s.materials??[]).map(m=>m.title));
   requireMail(item.name&&names.filter(n=>n.normalize('NFC')===item.name).length===1,
    '请勾选说明书中每项必需材料的唯一原件或准确正文，每行声明一项。缺失或重名的项目：'+(item.name||'名称为空'));
  }
 }
 const files:MailFile[]=[],data:{name:string;bytes:Buffer}[]=[];
 function add(name:string,bytes:Buffer,id:string|null=null){
  files.push(file(name,bytes,id));data.push({name,bytes});
 }
 add(`任务说明书-v${s.brief.version}.md`,Buffer.from(s.brief.body));
 for(const item of s.contents){
  requireMail(!item.purpose);
  const bytes=Buffer.from((await contents.read(w,item.id)).bytes);
  requireMail(hash(bytes)===item.sha256&&bytes.length===item.sizeBytes,'原件核对失败，请重新选材。');
  add(item.name,bytes,item.id);
 }
 for(const m of s.materials??[]){
  requireMail(m.body&&m.bodySha256===hash(m.body),'无法取得选定范围的正文，请改选可核对原件。');
  add(`选材-${files.length}.md`,Buffer.from(m.body));
 }
 // References can contain unrelated record metadata. Never serialise their internal objects into mail.
 requireMail(!s.references.length,'来源指针不能作为邮件附件，请改选原件或经授权的原文范围。');
 const legacy='请直接回复此邮件，保留原主题。首行以【承接】【婉拒】【进展】【提问】【阶段交付】【交付】或【补交】之一开头。开工请写「【进展】已开始」。交付请附正文或成果原件。无需 GitHub 账号。';
 const body=[`任务委托 · ${code} · 说明书 v${s.brief.version}`,s.brief.body,
  previousBody?.endsWith(legacy)?legacy:'请直接回复这封邮件，保留原主题。告诉我能否承接、预计完成时间或需要澄清的问题。后续进展和成果也请回复原邮件，附上实际内容或原件。无需特定格式或账号。'].join('\n\n');
 withinLimit(body,files);
 return {body,data,files};
}
// Tencent wraps even plain text in an HTML envelope with signed footer URLs.
// Extract the text node only. No HTML rendering, resource loads or quoted history.
export function messageText(m:MailMessage){
 let s=m.body;
 if(m.bodyFormat?.toUpperCase()==='HTML'){
  const box=/<div class="agentbox"[^>]*>\s*<div [^>]*white-space:\s*pre-wrap[^>]*>([\s\S]*?)<\/div>/i.exec(s);
  if(!box)return null;
  s=box[1]!.replace(/<br\s*\/?>/gi,'\n');if(/[<>]/.test(s))return null;
  s=s.replace(/&(amp|lt|gt|quot|#39|#34|#x27|nbsp);/g,(_,x:string)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'",'#34':'"','#x27':"'",nbsp:' '}[x]!));
 }
 return s.replace(/\r\n?/g,'\n');
}
// Only for the direct inbox. Never relax exact outgoing receipt comparison.
export function directText(m:MailMessage){
 if(m.bodyFormat?.toUpperCase()!=='HTML')return messageText(m);
 if(m.body.length>200000||/<(?:script|style|iframe|svg|object|embed|form|input|meta|link|audio|video)\b|\son\w+\s*=/i.test(m.body))return null;
 // A nested provider envelope often belongs to the quoted sender. Preserve
 // the entire conversation here; only exact sent-copy verification unwraps it.
 const text=m.body.replace(/<(?:div|span)\b[^>]*class=["'][^"']*(?:gmail_signature|qqmail_signature|moz-signature)[^"']*["'][^>]*>/ig,'\n-- \n')
  .replace(/<(?:blockquote\b|div\b[^>]*class=["'](?:gmail_quote|qqmail_quote))[^>]*>/ig,'\n&gt; ')
  .replace(/<(?:br\b|\/(?:p|div|li)\b)[^>]*>/ig,'\n')
  .replace(/<\/?(?:html|body|div|span|p|b|i|u|em|strong|ul|ol|li|a|img|blockquote|table|tbody|tr|td|font)\b[^>]*>/ig,'');
 if(/[<>]/.test(text))return null;
 return text.replace(/&(amp|lt|gt|quot|#39|#34|#x27|nbsp);/g,(_,x:string)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'",'#34':'"','#x27':"'",nbsp:' '}[x]!)).replace(/\r\n?/g,'\n').trim();
}
export function newReplyText(body:string){
 const lines=body.split('\n');
 const index=lines.findIndex(line=>/^\s*(?:>|--\s*$|On .+wrote:|发件人[：:]|.+写道[：:]|[- ]{2,}(?:Original Message|原始邮件|原邮件)|Sent from my |发自我的|来自我的)/iu.test(line));
 return (index<0?body:lines.slice(0,index).join('\n')).trim();
}
export function classify(text:string){
 const marks=text.match(/【(?:承接|婉拒|进展|提问|阶段交付|交付|补交)】/gu);
 return marks?.length===1&&text.startsWith(marks[0]!)?marks[0]!.slice(1,-1):'未分类';
}
