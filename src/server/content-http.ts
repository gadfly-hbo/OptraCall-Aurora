import type {IncomingMessage,ServerResponse} from 'node:http';
import type {ContentCommands,StoreContentInput} from '../shared/content-contracts.ts';
import {CONTENT_MAX_BYTES} from '../shared/content-contracts.ts';
import type {WorkspaceInfo} from '../shared/contracts.ts';
import {RootCommandError} from './root-commands.ts';
import {ContentError} from './content-errors.ts';
class RequestError extends Error{readonly status:number;readonly code:string;constructor(status:number,code:string){super(code);this.status=status;this.code=code;}}
const json=(r:ServerResponse,status:number,value:unknown)=>{r.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(JSON.stringify(value));};
function count(r:IncomingMessage,key:string){let n=0;for(let i=0;i<r.rawHeaders.length;i+=2)if(r.rawHeaders[i]?.toLowerCase()===key)n++;return n;}
function writeGuard(r:IncomingMessage){if(r.headers.origin!==`http://${r.headers.host}`||count(r,'x-aurora-request')!==1||r.headers['x-aurora-request']!=='1'||r.headers['sec-fetch-site']!==undefined&&r.headers['sec-fetch-site']!=='same-origin')throw new RequestError(403,'INVALID_ORIGIN');}
/** JSON.parse owns grammar; this bounded lexical pass rejects duplicate decoded members. */
function parseContentJson(bytes:Uint8Array):unknown {
 if(bytes[0]===239&&bytes[1]===187&&bytes[2]===191)throw new SyntaxError('UTF8 BOM');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),value:unknown=JSON.parse(text);
 const stack:({kind:'object';keys:Set<string>;expectKey:boolean}|{kind:'array'})[]=[];
 for(const match of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],]/gu)){
  const token=match[0];
  if(token==='{')stack.push({kind:'object',keys:new Set(),expectKey:true});
  else if(token==='[')stack.push({kind:'array'});
  else if(token==='}'||token===']')stack.pop();
  else {const frame=stack.at(-1);if(frame?.kind==='object'){
   if(token===',')frame.expectKey=true;
   else if(frame.expectKey){const key=JSON.parse(token) as string;if(frame.keys.has(key))throw new SyntaxError('Duplicate JSON member');frame.keys.add(key);frame.expectKey=false;}
  }}
 }
 return value;
}
function decodeMetadata(r:IncomingMessage):StoreContentInput {
 if(count(r,'content-type')!==1||r.headers['content-type']!=='application/octet-stream')throw new RequestError(415,'INVALID_MEDIA_TYPE');
 const raw=r.headers['x-aurora-content'];if(count(r,'x-aurora-content')!==1||typeof raw!=='string'||raw.length>8192||!/^[a-zA-Z0-9_-]+$/u.test(raw))throw new RequestError(400,'INVALID_INPUT');
 const bytes=Buffer.from(raw,'base64url');if(bytes.toString('base64url')!==raw)throw new RequestError(400,'INVALID_INPUT');try{return parseContentJson(bytes) as StoreContentInput;}catch{throw new RequestError(400,'INVALID_INPUT');}
}
export async function handleContentRequest(request:IncomingMessage,response:ServerResponse,{contents,workspace}:{contents:ContentCommands;workspace:WorkspaceInfo}):Promise<boolean>{
 const pathname=request.url?.split('?',1)[0]??'';if(!pathname.startsWith('/api/contents'))return false;
 const abort=new AbortController(),cancel=()=>abort.abort();request.once('aborted',cancel);const close=()=>{if(!response.writableFinished)cancel();};response.once('close',close);
 try{
  if(request.url?.includes('?'))throw new RequestError(400,'INVALID_INPUT');
  const op=/^\/api\/contents\/operations\/([a-f0-9-]{36})(\/resume)?$/u.exec(pathname),item=/^\/api\/contents\/([a-f0-9-]{36})(\/bytes)?$/u.exec(pathname);
  if(request.method==='POST'&&pathname==='/api/contents'){
   writeGuard(request);const input=decodeMetadata(request);if(Number(request.headers['content-length'])>CONTENT_MAX_BYTES)throw new RequestError(413,'CONTENT_TOO_LARGE');
   const result=await contents.save(input,request.iterator({destroyOnReturn:false}) as AsyncIterable<Uint8Array>,{signal:abort.signal});json(response,201,result);
  }else if(request.method==='GET'&&op&&!op[2]){const result=contents.operation(workspace.id,op[1]!);if(!result)throw new RequestError(404,'NOT_FOUND');json(response,200,result);}
  else if(request.method==='POST'&&op&&op[2]){
   writeGuard(request);if(count(request,'content-type')!==1||!/^application\/json(?:;\s*charset=utf-8)?$/iu.test(request.headers['content-type']??''))throw new RequestError(415,'INVALID_MEDIA_TYPE');
   const chunks:Buffer[]=[];let size=0;for await(const chunk of request.iterator({destroyOnReturn:false})){size+=(chunk as Buffer).length;if(size>1024)throw new RequestError(413,'BODY_TOO_LARGE');chunks.push(chunk as Buffer);}let body:unknown;try{body=parseContentJson(Buffer.concat(chunks));}catch{throw new RequestError(400,'INVALID_INPUT');}if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!('workspaceId'in body)||body.workspaceId!==workspace.id)throw new RequestError(400,'INVALID_INPUT');
   json(response,200,await contents.resume(workspace.id,op[1]!,{signal:abort.signal}));
  }else if(request.method==='GET'&&item){
   if(!item[2])json(response,200,{contract:'aurora.content/1',content:contents.get(workspace.id,item[1]!)});
   else{const {content,bytes}=await contents.read(workspace.id,item[1]!,{signal:abort.signal});response.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':bytes.byteLength,'Content-Disposition':`attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(content.name).replace(/[!'()*]/gu,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}`,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",'Cache-Control':'no-store','ETag':`"${content.sha256}"`});response.end(bytes);}
  }else if(pathname==='/api/contents'||op||item){response.setHeader('Allow',op?.[2]?'POST':pathname==='/api/contents'?'POST':'GET');throw new RequestError(405,'METHOD_NOT_ALLOWED');}
  else throw new RequestError(404,'NOT_FOUND');
 }catch(e){
  const code=e instanceof RequestError||e instanceof RootCommandError||e instanceof ContentError?e.code:'INTERNAL_ERROR';
  const status=e instanceof RequestError?e.status:e instanceof RootCommandError?({INVALID_INPUT:400,FORBIDDEN:403,NOT_FOUND:404,OPERATION_CONFLICT:409,STORAGE_UNKNOWN:503} as Record<string,number>)[e.code]??409:e instanceof ContentError?({CONTENT_TOO_LARGE:413,CONTENT_MISMATCH:400,INVALID_CONTENT:400,CONTENT_NOT_READY:409,CONTENT_CHANGED:409,CONTENT_MISSING:503,UNSAFE_CONTENT_STORAGE:503,ABORTED:409})[e.code]:500;
  if(!response.headersSent&&!response.destroyed)json(response,status,{contract:'aurora.error/1',error:{code,message:'The content request could not be completed.'}});request.resume();
 }finally{request.off('aborted',cancel);response.off('close',close);}
 return true;
}
