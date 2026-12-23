import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {parseStrictJson} from '../../../src/server/json-input.ts';
import {ensure} from '../../../src/server/market-protocol.ts';

export type TaskTool={
 name:string;description:string;properties:Record<string,object>;required:string[];
 run:(input:Record<string,unknown>,signal:AbortSignal)=>Promise<string>;
};
type Trace=(event:'已连接'|'已取工具清单'|'请求未通过')=>void;
export type ToolSession={close?:()=>Promise<void>;tools:TaskTool[];guard:()=>void;trace?:Trace};
export type ToolEndpoint={url:string;token:string;close:()=>Promise<void>};

// One private, stateless MCP endpoint per execution. No dynamic registration or other APIs.
export async function toolServer(tools:TaskTool[],guard:()=>void,trace?:Trace):Promise<ToolEndpoint>{
 const token=randomBytes(32).toString('base64url'),abort=new AbortController();
 let authority='',inFlight=false;
 const server=createServer({maxHeaderSize:8192,requestTimeout:10000},async(req,res)=>{
  res.setHeader('cache-control','no-store');
  if(req.headers.host!==authority||req.headers.origin!==undefined||req.headers.authorization!=='Bearer '+token||
   req.url!=='/mcp'||abort.signal.aborted)return void res.writeHead(403).end();
  if(req.method!=='POST')return void res.writeHead(405).end();
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return void res.writeHead(415).end();
  let id:unknown=null;
  function reply(payload:object){
   res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id,...payload}));
  }
  try{
   const chunks:Buffer[]=[];
   let length=0;
   for await(const chunk of req){length+=chunk.length;ensure(length<131072);chunks.push(chunk);}
   const q=parseStrictJson(Buffer.concat(chunks)) as {jsonrpc:string;id?:number|string;method:string;params?:Record<string,unknown>};
   ensure(q.jsonrpc==='2.0'&&typeof q.method==='string');
   if(q.id===undefined&&q.method.startsWith('notifications/'))return void res.writeHead(202).end();
   ensure(typeof q.id==='string'||Number.isSafeInteger(q.id));id=q.id;
   guard();
   if(q.method==='initialize'){
    trace?.('已连接');
    const v=q.params?.protocolVersion;
    return reply({result:{protocolVersion:typeof v==='string'&&['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(v)?v:'2025-06-18',
     capabilities:{tools:{}},serverInfo:{name:'aurora',version:'1.0.0'}}});
   }
   if(q.method==='ping')return reply({result:{}});
   if(q.method==='tools/list')trace?.('已取工具清单');
   if(q.method==='tools/list')return reply({result:{tools:tools.map(({name,description,properties,required})=>({
    name,description,inputSchema:{type:'object',properties,required,additionalProperties:false}
   }))}});
   if(q.method!=='tools/call')return reply({error:{code:-32601,message:'Method not found'}});
   const tool=tools.find(x=>x.name===q.params?.name),input=q.params?.arguments??{};
   ensure(tool&&!inFlight&&typeof input==='object'&&!Array.isArray(input)&&
    Object.keys(input).every(k=>Object.hasOwn(tool.properties,k))&&tool.required.every(k=>Object.hasOwn(input,k)));
   inFlight=true;
   try{
    const text=await tool.run(input as Record<string,unknown>,abort.signal);
    guard();ensure(!abort.signal.aborted&&Buffer.byteLength(text)<=131072);
    return reply({result:{content:[{type:'text',text}]}});
   }finally{inFlight=false;}
  }catch{try{trace?.('请求未通过');}catch{/* closing */}reply({error:{code:-32602,message:'Tool unavailable or request outside this grant'}});}
 });
 server.maxConnections=10;
 await new Promise<void>((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',()=>ok());});
 const address=server.address();ensure(address&&typeof address!=='string');
 authority='127.0.0.1:'+address.port;
 return {url:'http://'+authority+'/mcp',token,async close(){
  if(abort.signal.aborted)return;
  abort.abort();server.closeAllConnections();await new Promise<void>(ok=>server.close(()=>ok()));
 }};
}
