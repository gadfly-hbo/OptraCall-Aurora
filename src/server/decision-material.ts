import {readSelectedParts} from './knowledge-package-transport.ts';

const chinese=['一','二','三','四','五','六','七','八','九','十'];
function versions(text:string){
 return [...text.matchAll(/(?<![a-z0-9])v([1-9]\d{0,5})(?![a-z0-9])|第\s*([1-9]\d{0,5}|[一二三四五六七八九十])\s*版/giu)]
  .map(m=>Number(m[1]??m[2])||chinese.indexOf(m[2]!)+1);
}

// Resolve a single explicit selector. Never widen a qualified or ambiguous
// selection to a whole file. Other uses keep their independent history.
export function selection(text:string){
 const names=text.split(/[\s，。；、：！？“”‘’《》【】（）,;:!?()"'<>]+/u)
  .filter(s=>/\.[\p{L}\p{N}]+$/u.test(s));
 if(names.length>1)return;
 const filename=names[0]??null;
 const selector=filename?text.replace(filename,'@file'):text;
 if(/(?:不再|暂不|取消|停止|不|未|拒绝)\s*(?:采用|使用|选用|改用)|除外|排除|仅含|只取|不含/u.test(selector))return;
 const page=/第\s*([1-9]\d{0,3}(?:\s*[、,，和及]\s*[1-9]\d{0,3})*)\s*页/gu;
 const matches=[...selector.matchAll(page)];
 if(matches.length>1||/页|幻灯片|节选|片段|标题|摘要|部分内容/u.test(selector.replace(page,'')))return;
 const pages=matches[0]?.[1]?.split(/\s*[、,，和及]\s*/u).map(Number);
 if(pages&&(pages.length>64||new Set(pages).size!==pages.length))return;
 const clause=pages?selector.split(/[。；;\n]|，(?!\s*\d)/u).find(x=>x.includes('页')):selector.split(/[。；;，,\n]/u).find(x=>filename?x.includes('@file'):versions(x).length);
 if(!clause)return;
 const labels=versions(clause);
 if(/(?:仅|只)(?:限|供|看|摘|用|保留)|第[^，。；、\s]{1,8}(?:章|段|行|列|节)|表\s*\d/u.test(selector))return;
 // Interpret only an entire version/file or a complete page selection.
 // Unknown trailing qualifiers cannot be read as an unrestricted grant.
 const tail=clause.split(filename?/@file[》”】]?/u:/(?:v[1-9]\d*|第\s*(?:[1-9]\d*|[一二三四五六七八九十])\s*版)/iu).at(-1)!.trim();
 const purpose=pages?tail.replace(page,'').trim():tail;
 if(!/^(?:作(?:为)?|用于|供|$)/u.test(purpose))return;
 const use=purpose.replace(/^(?:作为|作|供|用于)/u,'').trim();
 if(filename){
  if(!clause.includes('@file')||labels.length)return;
  const owner=clause.split('@file')[0]!.replace(/[《“【]$/u,'').trim()
   .replace(/^(?:本次|只采用)/u,'').replace(/(?:采用|选用|改用)$/u,'').trim();
  if(!owner)return;
  return {filename,pages,owner,use};
 }
 if(labels.length!==1||/[《》“”]|v\d+\./iu.test(clause))return;
 // The complete owner before the selection must match a business object.
 const retained=selector.match(/^([^，。；,;\n]+?)保留\s*(?:v[1-9]\d*|第[一二三四五六七八九十\d]+版)[^，。；,;\n]*，\s*(采用|选用|改用)/iu);
 const owner=clause.match(/^(?:本次|只)?(.+?)(?:采用|改用|选用)\s*(?=第|v\d)/iu)?.[1]?.trim()
  ??(retained&&clause.trimStart().startsWith(retained[2]!)?retained[1]?.trim():undefined);
 if(!owner)return;
 return {filename,owner,use,label:labels[0],pages};
}

export function matchesVersion(name:string,delivery:number,version:number){
 const tags=versions(name);
 if(/v\d+\.\d/iu.test(name))return false;
 return tags.length===1?tags[0]===version:!tags.length&&delivery===version;
}

// Read only the ordered slide list, its local relationships and slide text.
// Notes, charts, embedded files and links never become text evidence.
export async function slideText(bytes:Uint8Array,pages:readonly number[]){
 try{
  const input={kind:'zip' as const,bytes};
  let parts=await readSelectedParts(input,new Set(['ppt/presentation.xml','ppt/_rels/presentation.xml.rels']));
  function xml(name:string){
   const raw=parts.get(name);
   if(!raw||raw.length>2*1024*1024)throw Error('missing or oversized part');
   const text=new TextDecoder('utf-8',{fatal:true}).decode(raw);
   if(text.includes('<!')||text.includes('\0'))throw Error('unsupported markup');
   return text;
  }
  const list=xml('ppt/presentation.xml').match(/<p:sldIdLst\b[^>]*>([\s\S]*?)<\/p:sldIdLst>/u)?.[1];
  if(!list)return;
  const order=[...list.matchAll(/<p:sldId\b[^>]*>/gu)].map(m=>attr(m[0],'r:id'));
  const targets=new Map<string,string>();
  for(const m of xml('ppt/_rels/presentation.xml.rels').matchAll(/<Relationship\b[^>]*>/gu)){
   const id=attr(m[0],'Id');
   if(!id||targets.has(id))return;
   targets.set(id,attr(m[0],'Type')?.endsWith('/slide')&&!attr(m[0],'TargetMode')?attr(m[0],'Target')??'':'');
  }
  const paths:string[]=[];
  for(const page of pages){
   const id=order[page-1],target=id&&targets.get(id);
   if(!target||!/^slides\/slide[1-9]\d*\.xml$/u.test(target))return;
   paths.push('ppt/'+target);
  }
  if(new Set(paths).size!==paths.length)return;
  parts=await readSelectedParts(input,new Set(paths));
  const result=[];
  for(const [index,path] of paths.entries()){
   const page=pages[index]!,slide=xml(path);
   const runs=[...slide.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/gu)].map(m=>m[1]!.replace(/&(lt|gt|amp|quot|apos);/gu,(_,entity:string)=>entities[entity]!));
   const text=runs.join(' ').trim();
   if(!text||text.length>32000)return;
   result.push({page,text});
  }
  return result;
 }catch{return;}
}
const entities:Record<string,string>={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"};
function attr(tag:string,key:string){
 return new RegExp('\\s'+key+'\\s*=\\s*"([^"]*)"','u').exec(tag)?.[1];
}
