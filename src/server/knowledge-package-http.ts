import {parseKnowledgeReception} from '../shared/knowledge-reception-input.ts';
import type {KnowledgeReceptionInput} from '../shared/knowledge-reception-contracts.ts';
import type {KnowledgeReceptionCommands} from './knowledge-reception.ts';
import busboy from 'busboy';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {once} from 'node:events';
import {finished} from 'node:stream/promises';
import {parseStrictJson} from './json-input.ts';
import {RootCommandError} from './root-commands.ts';
import {ContentError} from './content-errors.ts';
import {PackageReaderError} from './knowledge-package-errors.ts';
import {KnowledgeInputError} from '../shared/knowledge-input.ts';
import {parsePackagePreflight,parsePackageMaterialInput,parsePackageKnowledgeDraft} from '../shared/knowledge-package-input.ts';
import type {PackagePreflightInput,PackageMaterialInput,PackageKnowledgeDraftInput} from '../shared/knowledge-package-contracts.ts';
import {KNOWLEDGE_DELIVERY_LIMITS as limits} from '../shared/knowledge-delivery-contracts.ts';
import type {PackageMaterialCommands,PackageMaterialBytes} from './knowledge-package-materials.ts';
class RequestError extends Error{readonly status:number;readonly code:string;constructor(status:number,code:string){super(code);this.status=status;this.code=code;}}
const json=(r:ServerResponse,status:number,value:unknown)=>{r.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(JSON.stringify(value));};
function count(r:IncomingMessage,key:string){let n=0;for(let i=0;i<r.rawHeaders.length;i+=2)if(r.rawHeaders[i]?.toLowerCase()===key)n++;return n;}
function guard(r:IncomingMessage){if(count(r,'origin')!==1||r.headers.origin!==`http://${r.headers.host}`||count(r,'x-aurora-request')!==1||r.headers['x-aurora-request']!=='1'||r.headers['sec-fetch-site']!==undefined&&r.headers['sec-fetch-site']!=='same-origin')throw new RequestError(403,'INVALID_ORIGIN');}
/** Mature multipart parser, raw metadata file instead of charset-decoded fields.
 * Parts are held only inside this bounded inspection request, never extracted
 * to a client path or registered as saved material before explicit save. */
async function multipart(r:IncomingMessage,mode:'preflight'|'materials'|'receive'|'draft',signal:AbortSignal):Promise<{input:PackagePreflightInput|PackageMaterialInput|KnowledgeReceptionInput|PackageKnowledgeDraftInput;bytes:PackageMaterialBytes}>{
 if(count(r,'content-type')!==1||!r.headers['content-type']?.startsWith('multipart/form-data;'))throw new RequestError(415,'INVALID_MEDIA_TYPE');
 const parts=new Map<string,Buffer>();let total=0,error:unknown=null,files=0;
 // Busboy marks a file truncated at equality. Allow one sentinel byte so our
 // strict actual-byte check accepts exactly50MiB and rejects every larger file.
 const parser=busboy({headers:r.headers,defParamCharset:'utf8',limits:{files:limits.files+2,fields:0,parts:limits.files+2,fileSize:limits.zipBytes+1,fieldNameSize:100,headerPairs:30}});
 const fault=(e:unknown)=>{error??=e;parser.destroy(e instanceof Error?e:Error('Invalid multipart'));};
 parser.on('file',(name,stream)=>{
  const chunks:Buffer[]=[];let size=0;
  if(name!=='request'&&!/^file(?:0|[1-9]\d{0,3})$/u.test(name)||parts.has(name)||++files>limits.files+2){stream.resume();fault(new RequestError(400,'INVALID_INPUT'));return;}
  // Reserve before consuming; duplicate parts cannot overwrite a prior payload.
  parts.set(name,Buffer.alloc(0));stream.on('error',e=>{error??=e;});stream.on('limit',()=>fault(new RequestError(413,'LIMIT_EXCEEDED')));
  stream.on('data',(b:Buffer)=>{size+=b.length;if(size>(name==='request'?limits.manifestBytes:limits.zipBytes)){fault(new RequestError(413,'LIMIT_EXCEEDED'));return;}chunks.push(b);});
  stream.on('end',()=>{if(stream.truncated){fault(new RequestError(413,'LIMIT_EXCEEDED'));return;}parts.set(name,Buffer.concat(chunks,size));});
 });
 for(const event of ['filesLimit','fieldsLimit','partsLimit'])parser.on(event,()=>fault(new RequestError(413,'LIMIT_EXCEEDED')));
 const done=finished(parser).catch(e=>{error??=e;});const cancel=()=>fault(new PackageReaderError('ABORTED'));signal.addEventListener('abort',cancel,{once:true});
 try{
  for await(const chunk of r.iterator({destroyOnReturn:false})){signal.throwIfAborted();total+=(chunk as Buffer).length;if(total>limits.expandedBytes+2*limits.manifestBytes)throw new RequestError(413,'LIMIT_EXCEEDED');if(error)throw error;if(!parser.write(chunk))await once(parser,'drain');}
  parser.end();await done;if(error)throw error;
 }catch(e){fault(e);await done;throw error;}finally{signal.removeEventListener('abort',cancel);}
 const raw=parts.get('request');if(!raw)throw new RequestError(400,'INVALID_INPUT');let input:PackagePreflightInput|PackageMaterialInput|KnowledgeReceptionInput|PackageKnowledgeDraftInput;try{const parsed=parseStrictJson(raw);input=mode==='draft'?parsePackageKnowledgeDraft(parsed):mode==='receive'?parseKnowledgeReception(parsed):mode==='materials'?parsePackageMaterialInput(parsed):parsePackagePreflight(parsed);}catch{throw new RequestError(400,'INVALID_INPUT');}
 const source='material'in input?input.material.source:input.source,expected=source.kind==='zip'?1:source.kind==='directory'?source.files.length:0;if(parts.size!==expected+1)throw new RequestError(400,'INVALID_INPUT');
 let bytes:PackageMaterialBytes=null;
 if(source.kind==='zip'){const b=parts.get('file0');if(!b)throw new RequestError(400,'INVALID_INPUT');bytes={kind:'zip',bytes:b};}
 else if(source.kind==='directory')bytes={kind:'directory',files:source.files.map((f,index)=>{const b=parts.get(`file${index}`);if(!b)throw new RequestError(400,'INVALID_INPUT');return {path:f.path,bytes:b};})};
 return {input,bytes};
}
export function createKnowledgePackageHttp(packages:PackageMaterialCommands,workspaceId:string,reception?:KnowledgeReceptionCommands){
 let active=false;
 return async function handle(request:IncomingMessage,response:ServerResponse):Promise<boolean>{
  const url=new URL(request.url??'/',`http://${request.headers.host}`);if(!url.pathname.startsWith('/api/knowledge-packages'))return false;
  const abort=new AbortController(),cancel=()=>abort.abort(),timeout=setTimeout(cancel,60000),close=()=>{if(!response.writableFinished)cancel();};request.once('aborted',cancel);response.once('close',close);let owned=false;
  try{
   const receiving=/^\/api\/knowledge-packages\/receptions\/([a-f0-9-]{36})(?:\/(resume))?$/u.exec(url.pathname);
   const op=/^\/api\/knowledge-packages\/operations\/([a-f0-9-]{36})(?:\/(resume)|\/materials\/(0|[1-9]\d{0,4}))?$/u.exec(url.pathname);
   if(request.method==='POST'){
    guard(request);if(url.search)throw new RequestError(400,'INVALID_INPUT');if(active)throw new RequestError(429,'INTAKE_BUSY');active=true;owned=true;
    if(url.pathname==='/api/knowledge-packages/receptions'&&reception){
     if(request.headers['content-type']?.startsWith('multipart/form-data;')){const {input,bytes}=await multipart(request,'receive',abort.signal);json(response,201,await reception.receive(input as KnowledgeReceptionInput,bytes,abort.signal));}
     else{if(count(request,'content-type')!==1||!/^application\/json(?:;\s*charset=utf-8)?$/iu.test(request.headers['content-type']??''))throw new RequestError(415,'INVALID_MEDIA_TYPE');const chunks:Buffer[]=[];let size=0;for await(const b of request.iterator({destroyOnReturn:false})){size+=(b as Buffer).length;if(size>limits.manifestBytes)throw new RequestError(413,'BODY_TOO_LARGE');chunks.push(b as Buffer);}const input=parseKnowledgeReception(parseStrictJson(Buffer.concat(chunks)));json(response,201,await reception.receive(input,null,abort.signal));}
    }else if(url.pathname==='/api/knowledge-packages/draft'){const {input,bytes}=await multipart(request,'draft',abort.signal);json(response,200,await packages.draft(input as PackageKnowledgeDraftInput,bytes,abort.signal));
    }else if(url.pathname==='/api/knowledge-packages/preflight'||url.pathname==='/api/knowledge-packages/materials'){
     const save=url.pathname.endsWith('/materials'),{input,bytes}=await multipart(request,save?'materials':'preflight',abort.signal);json(response,save?201:200,save?await packages.save(input as PackageMaterialInput,bytes,abort.signal):await packages.inspect(input as PackagePreflightInput,bytes,abort.signal));
    }else if(op?.[2]||receiving?.[2]&&reception){
     if(count(request,'content-type')!==1||!/^application\/json(?:;\s*charset=utf-8)?$/iu.test(request.headers['content-type']??''))throw new RequestError(415,'INVALID_MEDIA_TYPE');
     const chunks:Buffer[]=[];let n=0;for await(const b of request.iterator({destroyOnReturn:false})){n+=(b as Buffer).length;if(n>1024)throw new RequestError(413,'BODY_TOO_LARGE');chunks.push(b as Buffer);}const input=parseStrictJson(Buffer.concat(chunks));if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).join(',')!=='workspaceId'||!('workspaceId'in input)||input.workspaceId!==workspaceId)throw new RequestError(400,'INVALID_INPUT');json(response,200,receiving?await reception!.resume(workspaceId,receiving[1]!,abort.signal):await packages.resume(workspaceId,op![1]!,abort.signal));
    }else throw new RequestError(404,'NOT_FOUND');
   }else if(request.method==='GET'){
    if(url.pathname==='/api/knowledge-packages/receptions'&&reception){if([...url.searchParams.keys()].some(k=>k!=='offset')||url.searchParams.getAll('offset').length>1||url.searchParams.has('offset')&&!/^(?:0|[1-9]\d{0,6})$/u.test(url.searchParams.get('offset')!))throw new RequestError(400,'INVALID_INPUT');json(response,200,reception.directory(workspaceId,Number(url.searchParams.get('offset')??0)));}
    else if(receiving&&!receiving[2]&&!url.search&&reception){const result=reception.operation(workspaceId,receiving[1]!);if(!result)throw new RequestError(404,'NOT_FOUND');json(response,200,result);}
    else if(url.pathname==='/api/knowledge-packages'){if([...url.searchParams.keys()].some(k=>k!=='offset')||url.searchParams.getAll('offset').length>1||url.searchParams.has('offset')&&!/^(?:0|[1-9]\d{0,6})$/u.test(url.searchParams.get('offset')!))throw new RequestError(400,'INVALID_INPUT');json(response,200,packages.directory(workspaceId,Number(url.searchParams.get('offset')??0)));}
    else if(op&&!url.search&&!op[2]){
     if(op[3]!==undefined){if(active)throw new RequestError(429,'INTAKE_BUSY');active=true;owned=true;const {content,bytes}=await packages.readMaterial(workspaceId,op[1]!,Number(op[3]),abort.signal);response.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':bytes.byteLength,'Content-Disposition':`attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(content.name).replace(/[!'()*]/gu,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}`,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",'Cache-Control':'no-store','ETag':`"${content.sha256}"`});response.end(bytes);}
     else{const result=packages.operation(workspaceId,op[1]!);if(!result)throw new RequestError(404,'NOT_FOUND');json(response,200,result);}
    }else throw new RequestError(404,'NOT_FOUND');
   }else{response.setHeader('Allow','GET, POST');throw new RequestError(405,'METHOD_NOT_ALLOWED');}
  }catch(e){
   const code=e instanceof RequestError||e instanceof RootCommandError||e instanceof ContentError||e instanceof PackageReaderError?e.code:e instanceof KnowledgeInputError?'INVALID_INPUT':'OUTCOME_UNKNOWN';
   const status=e instanceof RequestError?e.status:e instanceof PackageReaderError?(e.code==='LIMIT_EXCEEDED'?413:e.code==='ABORTED'?409:422):e instanceof RootCommandError?({INVALID_INPUT:400,FORBIDDEN:403,NOT_FOUND:404,OPERATION_CONFLICT:409,REVISION_CONFLICT:409,INVALID_STATE:409,STORAGE_UNKNOWN:503} as Record<string,number>)[e.code]??409:e instanceof ContentError?({CONTENT_TOO_LARGE:413,CONTENT_MISMATCH:400,INVALID_CONTENT:400,CONTENT_NOT_READY:409,CONTENT_CHANGED:409,CONTENT_MISSING:503,UNSAFE_CONTENT_STORAGE:503,ABORTED:409})[e.code]:e instanceof KnowledgeInputError?400:503;
   if(!response.headersSent&&!response.destroyed)json(response,status,{contract:'aurora.error/1',error:{code,message:'知识包材料请求尚不能完成；已保存材料和原操作保持，请核对原结果。'}});request.resume();
  }finally{if(owned)active=false;clearTimeout(timeout);request.off('aborted',cancel);response.off('close',close);}
  return true;
 };
}
