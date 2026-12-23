import type {DeliveryDetail,DeliveryVersion,ExternalVerification} from './delivery-contracts.ts';

// Only strip location and notification syntax. Do not use a minimum length
// or rewrite stored originals: the result may be a number or a short decision.
const locationToken=/^(?:[a-z][a-z\d+.-]*:\/\/|www\.|mailto:|[^@]+@[^@]+$|[a-z]:[\\/]|~?\/|\.{1,2}\/|\\\\|(?:[\p{L}\d-]+\.)+[a-z]{2,}(?:[/:?#]|$)|(?:\d{1,3}\.){3}\d{1,3}(?:[/:?#]|$))/iu;
const completion=/^(?:(?:本次)?(?:任务|工作|开发工作|开发|报告)?(?:已经|已)?(?:做完|做好|完成|提交|交付|发送|搞定|处理完)(?:了|啦)?(?:全部|所有|本次|该)?(?:任务|工作|开发|成果|报告|附件|交付物|本次交付)?|请查收|请验收|谢谢您|谢谢|thankyou|done|completed|thanks|regards)/iu;
const pointer=/^(?:(?:交付物|交付|结果|成果|代码|项目|仓库|正文|报告|文件|下载|访问|详情|具体|PR)?(?:请)?(?:参见|详见|见|查看)?(?:附件|链接|地址|网址|路径|如下)|(?:结果|成果|详情)?(?:请)?(?:参见|详见|见|查看)|交付物|PR\d*)/iu;

function noticeLine(line:string){
 const plain=line
  .replace(/(?:https?|ftp|file):\/\/[^\s<>，。；！]+/giu,' ')
  .split(/[\s<>〈〉“”「」【】,，、;；]+/u)
  .filter(token=>!locationToken.test(token.replace(/^(?:网址|路径|地址|链接|PR):/iu,'')))
  .join('').replace(/[\p{P}\p{Cf}\p{Extended_Pictographic}\uFE0F]/gu,'');
 // Bounded repetitions cover "已完成，请查收" and a location label.
 let rest=plain;
 for(let n=0;n<6&&rest;n++){
  const next=rest.replace(pointer,'').replace(completion,'');
  if(rest===next)break;
  rest=next;
 }
 return !rest;
}

// Marked stays in the Host and the existing browser Markdown leaf. Only
// visible text outside links, images, HTML and block quotes counts here.
interface BodyToken{
 type:string;text?:string|undefined;tokens?:BodyToken[]|undefined;items?:BodyToken[]|undefined;
 header?:{tokens:BodyToken[]}[];rows?:{tokens:BodyToken[]}[][];
}
function visible(tokens:BodyToken[]):string{
 const parts:string[]=[];
 for(const token of tokens){
  if(['link','image','blockquote','html','def','space','hr'].includes(token.type))continue;
  if(token.type==='table'){
   for(const cell of [...(token.header??[]),...(token.rows?.flat()??[])])parts.push(visible(cell.tokens),'\n');
  }else if(token.items)parts.push(visible(token.items));
  else if(token.tokens)parts.push(visible(token.tokens));
  else if(token.type==='br')parts.push('\n');
  else if(token.text)parts.push(token.text);
  if(['paragraph','list_item','heading','code'].includes(token.type))parts.push('\n');
 }
 return parts.join('');
}

export function bodyHasResult(value:string,lex:(input:string)=>BodyToken[]){
 const lines=[];
 for(const raw of value.split(/\r?\n/u)){
  const line=raw.trim();
  if(/^(?:--$|On .+ wrote:|[- ]*(?:原始邮件|Original Message)|此致$|敬礼$|发自我的|Sent from my )/iu.test(line))break;
  lines.push(raw.replace(/[，。；！]/gu,' '));
 }
 try{
  const text=visible(lex(lines.join('\n')));
  return text.split(/\r?\n/u).some(line=>!noticeLine(line.normalize('NFKC').trim()));
 }catch{return false;}
}
function text(x:unknown,max:number):x is string{
 return typeof x==='string'&&!!x.trim()&&x.length<=max&&!/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(x);
}
// An attestation is a local human observation. No remote lookups are performed.
export function validExternal(value:unknown):value is ExternalVerification{
 if(!value||typeof value!=='object'||Array.isArray(value)||
  Object.keys(value).sort().join()!=='accessible,description,evidence,permitted,revision,url')return false;
 const x=value as Record<string,unknown>;
 if(x.permitted!==true||x.accessible!==true||!text(x.description,2000)||!text(x.evidence,4000)||
  !text(x.revision,300)||!text(x.url,2000)||x.revision.trim()!==x.revision||/\s/u.test(x.url))return false;
 try{
  const url=new URL(x.url);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash)return false;
  if(/^(?:www\.)?github\.com\.?$/iu.test(url.hostname)){
   if(!/^[a-f\d]{40}$/iu.test(x.revision)||/^0+$/u.test(x.revision))return false;
   const commit=url.pathname.match(/\/(?:commit|commits|tree|blob)\/([^/]+)/iu);
   return !commit||commit[1]!.toLowerCase()===x.revision.toLowerCase();
  }
  return !/^(?:main|master|head|latest|最新版?|当前版本)$/iu.test(x.revision)&&x.revision!==x.url;
 }catch{return false;}
}
export function boundExternal(d:DeliveryVersion){
 const proof=d.basis.external;
 if(proof===undefined)return true;
 if(!proof||typeof proof!=='object')return false;
 const {verifiedAt,verifiedBy,...fields}=proof;
 return d.basis.kind==='handoff'&&!!d.basis.adoptionFactId&&verifiedAt===d.recordedAt&&
  verifiedBy?.kind==='local'&&verifiedBy.id===d.actor.id&&verifiedBy.name===d.actor.name&&validExternal(fields)&&
  d.materials.filter(m=>m.kind==='link'&&m.url===fields.url).length===1;
}
export function acceptableEvidence(detail:DeliveryDetail){
 return detail.completeOriginal||detail.acceptanceBasis==='external'||detail.acceptanceBasis==='mixed';
}
