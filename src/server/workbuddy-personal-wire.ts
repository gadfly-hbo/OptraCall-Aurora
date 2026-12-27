import {randomUUID} from 'node:crypto';
import {personalSession} from './workbuddy-personal-space.ts';
import {uuid} from '../shared/cloud-knowledge.ts';
import {cardEpoch} from './workbuddy-install.ts';

type Input=Record<string,unknown>;
export function launch(args:Input){
 if(!Object.keys(args).length)return {};
 const {kind,id,version}=args;
 if(!Object.keys(args).every(k=>['kind','id','version'].includes(k))||!uuid(id)||
   typeof kind!=='string'||!['task','knowledge','case'].includes(kind)||
   version!==undefined&&(kind==='case'||!Number.isSafeInteger(version)||Number(version)<1))return;
 return {target:{kind,id,version}};
}

// Segment large text separately from the selected file. Each frame owns
// its cursors. No decoded message can select another frame or MCP method.
export function personalWire(base:string,host?:Parameters<typeof personalSession>[1],decision?:Parameters<typeof personalSession>[2]){
 const run=personalSession(base,host,decision),epoch=cardEpoch(base);
 const streams=new Map<string,{value:string;timer:NodeJS.Timeout}>();
 function take(key:string){
  const part=streams.get(key);
  if(!part)return;
  clearTimeout(part.timer);streams.delete(key);
  return part.value;
 }
 function remember(key:string,value:string){
  // A 25 MiB UTF-8 text attachment can double when JSON-escaped. Keep
  // the total outstanding fragments bounded, not four maximum-size replies.
  const outstanding=Array.from(streams.values()).reduce((n,s)=>n+s.value.length,value.length);
  if(outstanding>64*1024*1024||streams.size>=4)throw Error('BUSY');
  const timer=setTimeout(()=>streams.delete(key),60000);
  timer.unref();streams.set(key,{value,timer});
 }
 function read(key:string,str:string){
  const body=str.slice(0,9000);
  if(body.length===str.length)return {body};
  remember(key,str.slice(body.length));
  return {body,next:key};
 }
 return async(input:Input)=>{
  if(cardEpoch(base)!==epoch)throw Error('STALE_VIEW');
  const {action,key,body}=input;
  if(action==='next'&&uuid(key)){
   const str=take(key);
   if(!str)throw Error('STALE_VIEW');
   return read(key,str);
  }
  if(action==='piece'&&uuid(key)&&typeof body==='string'){
   const ref='in:'+key,prev=take(ref)??'';
   if(input.revision!==prev.length||prev.length+body.length>1500000)throw Error('INVALID_INPUT');
   remember(ref,prev+body);return {echo:body};
  }
  if(action==='finish'&&uuid(key)){
   const ref='in:'+key,str=take(ref);
   if(!str||str.length!==input.revision)throw Error('INVALID_INPUT');
   input=JSON.parse(str);
  }else if(action==='request'&&typeof body==='string')input=JSON.parse(body);
  const result=await run(input);
  const text=JSON.stringify(result);
  if(text.length<=16000||action==='chunk')return result;
  if(text.length>8000000&&input.action!=='preflight'&&input.action!=='packet')throw Error('BUSY');
  return {segmented:true,...read(randomUUID(),text)};
 };
}
