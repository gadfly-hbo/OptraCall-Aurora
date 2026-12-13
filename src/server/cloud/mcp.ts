import {setImmediate as yieldTurn} from 'node:timers/promises';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {parseStrictJson} from '../json-input.ts';
import {isQuery,type ReadPage,type ReadQuery} from '../../shared/cloud-read.ts';
import {record,uuid} from '../../shared/cloud-knowledge.ts';
import {identifier,type CloudIdentity} from '../../shared/cloud.ts';
import type {readers,Audience} from './reader.ts';

const versions=['2025-11-25','2025-06-18','2025-03-26'];
const guid={type:'string',format:'uuid'},flag={type:'boolean'},cursor={type:'string',description:'Opaque continuation. Preserve all other arguments.'};
const ref={publicationId:guid,assetId:guid,version:{type:'integer',minimum:1}};
function tool(action:ReadQuery['action'],description:string,properties:object,required:string[]){
 return {name:'knowledge_'+action,description,inputSchema:{type:'object',properties:{...properties,taskId:guid,handoffId:guid},required,additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}};
}
const tools=[
 tool('search','List or search authorized snapshots. Semantic uses indexed concepts. Include both taskId and handoffId for task-specific grants.',
  {query:{type:'string',maxLength:256},body:flag,semantic:flag,history:flag,cursor},[]),
 tool('resolve','Resolve the highest authorized version now. Pin the returned publication for subsequent reads.',{assetId:guid},['assetId']),
 tool('read','Read a pinned snapshot page with source, conditions, scope and UTF-16 offsets. Only this publication is returned.',{...ref,cursor},Object.keys(ref)),
 tool('relations','Read the authorized semantic links from this publication to its indexed terms, with source and conditions.',{...ref,cursor},Object.keys(ref))
];
export function readTransport(reads:ReturnType<typeof readers>){
 const pending=new Map<string,()=>void>();
 return async function handle(req:IncomingMessage,res:ServerResponse,hash:string,authorize:()=>CloudIdentity|undefined){
  const rpc=req.url==='/mcp',preview=req.url==='/v1/preview';
  function send(status:number,data?:object){res.writeHead(status);res.end(data?JSON.stringify(data):undefined);}
  const caller=()=>reads.identify(hash);
  if(preview?!authorize():!caller())return send(401,{error:'UNAUTHORIZED'});
  if(req.headers.origin!==undefined)return send(403,{error:'ORIGIN'});
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(405,{error:'METHOD'});}
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'INVALID'});
  const protocol=req.headers['mcp-protocol-version'];
  if(rpc&&protocol!==undefined&&(typeof protocol!=='string'||!versions.includes(protocol)))return send(400,{error:'UNSUPPORTED_VERSION'});
  const chunks:Buffer[]=[];let size=0;
  for await(const data of req){size+=data.length;if(size>32768)return send(413,{error:'LIMIT'});chunks.push(data);}
  let x:unknown;
  try{x=parseStrictJson(Buffer.concat(chunks));}catch{return send(400,rpc?{jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}}:{error:'INVALID'});}
  const audience=():Audience|undefined=>{
   if(!preview)return caller();
   const owner=authorize();
   if(owner&&record(x)&&uuid(x.workspaceId)&&(x.subject===null||identifier(x.subject)))
    return {account:owner.account,space:owner.space,workspaceId:x.workspaceId,subject:x.subject};
  };
  const who=audience();
  if(!who)return send(401,{error:'UNAUTHORIZED'});
  let query=preview&&record(x)?x.query:x;
  const id=record(x)&&(typeof x.id==='string'||Number.isSafeInteger(x.id))?x.id:null;
  const error=(code:number,message:string)=>send(200,{jsonrpc:'2.0',id,error:{code,message}});
  const result=(value:object)=>send(200,{jsonrpc:'2.0',id,result:value});
  const key=(value:unknown)=>JSON.stringify([hash,value]);
  if(rpc){
   if(!record(x)||x.jsonrpc!=='2.0'||typeof x.method!=='string')return error(-32600,'Invalid request');
   const params=x.params??{};
   if(!record(params))return error(-32602,'Invalid arguments');
   if(x.id===undefined&&x.method.startsWith('notifications/')){
    if(x.method==='notifications/cancelled')pending.get(key(params.requestId))?.();
    return send(202);
   }
   if(id===null)return error(-32600,'Missing id');
   if(x.method==='initialize'){
    if(typeof params.protocolVersion!=='string'||!record(params.capabilities)||!record(params.clientInfo))return error(-32602,'Invalid initialization');
    return result({protocolVersion:versions.includes(params.protocolVersion)?params.protocolVersion:versions[0],
     capabilities:{tools:{listChanged:false}},serverInfo:{name:'aurora-knowledge',version:'0.1.0'}});
   }
   if(x.method==='ping')return result({});
   if(x.method==='tools/list')return result({tools});
   if(x.method!=='tools/call')return error(-32601,'Unknown method');
   const tool=tools.find(t=>t.name===params.name),args=params.arguments??{};
   if(!tool||!record(args)||'action'in args)return error(-32602,'Unknown tool or invalid arguments');
   query={...args,action:tool.name.slice('knowledge_'.length)};
  }
  if(!isQuery(query))return rpc?error(-32602,'Invalid arguments'):send(400,{error:'INVALID'});
  let cancelled=false;
  const pendingKey=key(id);
  if(rpc){
   if(pending.has(pendingKey))return error(-32600,'Request in progress');
   pending.set(pendingKey,()=>{cancelled=true;});
  }
  try{
   await yieldTurn();
   if(!audience())return send(401,{error:'UNAUTHORIZED'});
   if(res.destroyed)return;
   const delivery=reads.prepare(who,query,preview);
   await yieldTurn();
   if(!audience())return send(401,{error:'UNAUTHORIZED'});
   const page:ReadPage=delivery(cancelled||res.destroyed);
   if(res.destroyed)return;
   const isError=!['ok','empty','partial'].includes(page.state);
   if(rpc)return result({isError,content:[{type:'text',text:JSON.stringify(page)}],structuredContent:page});
   return send(200,preview?{page,identity:authorize(),tools:tools.map(t=>t.name)}:page);
  }finally{if(rpc)pending.delete(pendingKey);}
 };
}
