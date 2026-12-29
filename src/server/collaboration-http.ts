import type {DispatchCommands,PacketInput,RegisterPacket} from '../shared/dispatch.ts';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {CollaborationCommands,PrepareHandoffInput,ManualFactInput,CollaborationRequestInput,CollaborationRequestUpdate} from '../shared/collaboration-contracts.ts';
import type {WorkspaceInfo} from '../shared/contracts.ts';
import {RootCommandError} from './root-commands.ts';
import {ContentError} from './content-errors.ts';
import {CollaborationError} from './collaboration-errors.ts';
import {parseStrictJson} from './json-input.ts';
export class RequestError extends Error {readonly code:string;readonly status:number;constructor(status:number,code:string){super(code);this.status=status;this.code=code;}}
export const json=(r:ServerResponse,status:number,value:unknown)=>{r.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(JSON.stringify(value));};
function count(r:IncomingMessage,key:string){let n=0;for(let i=0;i<r.rawHeaders.length;i+=2)if(r.rawHeaders[i]?.toLowerCase()===key)n++;return n;}
export async function body(r:IncomingMessage,limit=128*1024):Promise<Record<string,unknown>> {
 if(r.headers.origin!==`http://${r.headers.host}`||count(r,'x-aurora-request')!==1||r.headers['x-aurora-request']!=='1'||r.headers['sec-fetch-site']!==undefined&&r.headers['sec-fetch-site']!=='same-origin')throw new RequestError(403,'INVALID_ORIGIN');
 if(count(r,'content-type')!==1||!/^application\/json(?:;\s*charset=utf-8)?$/iu.test(r.headers['content-type']??''))throw new RequestError(415,'INVALID_MEDIA_TYPE');
 const chunks:Buffer[]=[];let size=0;for await(const chunk of r.iterator({destroyOnReturn:false})){size+=(chunk as Buffer).length;if(size>limit)throw new RequestError(413,'BODY_TOO_LARGE');chunks.push(chunk as Buffer);}
 let input:unknown;try{input=parseStrictJson(Buffer.concat(chunks));}catch{throw new RequestError(400,'INVALID_INPUT');}
 if(!input||typeof input!=='object'||Array.isArray(input)||['id','taskId','requestId'].some(k=>Object.hasOwn(input,k)))throw new RequestError(400,'INVALID_INPUT');return input as Record<string,unknown>;
}
export async function handleCollaborationRequest(r:IncomingMessage,response:ServerResponse,{collaboration:c,workspace,dispatch}:{collaboration:CollaborationCommands;workspace:WorkspaceInfo;dispatch?:DispatchCommands}):Promise<boolean>{
 const pathname=r.url?.split('?')[0]??'',match=/^\/api\/tasks\/([a-f0-9-]{36})\/collaboration(?:\/(preview|prepare|facts|requests|handoffs|document|mail-document|entrusted|packets|register)(?:\/([a-f0-9-]{36})(?:\/(export|materials))?)?)?$/u.exec(pathname);
 const importing=dispatch&&pathname==='/api/dispatch/import';
 if(!match&&!importing)return false;
 const abort=new AbortController(),cancel=()=>abort.abort(),close=()=>{if(!response.writableFinished)cancel();};r.once('aborted',cancel);response.once('close',close);
 try {
  if(r.url?.includes('?'))throw new RequestError(400,'INVALID_INPUT');
  if(importing&&dispatch){
   if(r.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
   const input=await body(r,29*1024**2);
   json(response,200,await dispatch.importPacket(input as unknown as import('../shared/dispatch.ts').ImportPacket,abort.signal));return true;
  }
  if(!match)return false;
  const id=match[1]!,action=match[2],recordId=match[3],part=match[4];
  if(r.method==='GET'&&!action)json(response,200,c.view(workspace.id,id));
  else if(r.method==='GET'&&dispatch&&action==='packets'&&!recordId)json(response,200,{taskId:id,items:dispatch.list(workspace.id,id),source:dispatch.source(workspace.id,id)});
  else if(r.method==='GET'&&action==='handoffs'&&recordId){
   if(part==='materials')json(response,200,{contract:'aurora.handoff-materials/1',items:await c.inspect(workspace.id,id,recordId,{signal:abort.signal})});
   else if(part==='export'){
    const h=c.handoff(workspace.id,id,recordId),text=c.markdown(workspace.id,id,recordId),bytes=Buffer.from(text,'utf8');response.writeHead(200,{'Content-Type':'text/markdown; charset=utf-8','Content-Length':bytes.length,'Content-Disposition':`attachment; filename="${h.handoff.snapshot.task.code}-handoff-${h.handoff.sequence}.md"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"});response.end(bytes);
   }else json(response,200,c.handoff(workspace.id,id,recordId));
  }else if(r.method==='POST'&&!part){
   const data=await body(r),input={...data,id};
   if(dispatch&&action==='entrusted'&&!recordId){
    if(data.workspaceId!==workspace.id||Object.keys(data).some(k=>!['step','operation','checked','body','gap','from','revision','workspaceId'].includes(k)))throw new RequestError(400,'INVALID_INPUT');
    c.view(workspace.id,id);
    json(response,200,dispatch.entrusted(workspace.id,id,data));
   }else if(dispatch&&action==='packets'&&!recordId)json(response,201,await dispatch.prepare(input as unknown as PacketInput,abort.signal));
   else if(dispatch&&action==='mail-document'&&!recordId){
    const {record,warnings}=await dispatch.emailPacket(input as unknown as PacketInput,abort.signal);
    json(response,200,{operationId:record.operationId,text:record.text,warnings});
   }
   else if(dispatch&&action==='document'&&!recordId)json(response,200,await dispatch.document(input as unknown as PacketInput,abort.signal));
   else if(dispatch&&action==='register'&&!recordId)json(response,201,await dispatch.register(input as unknown as RegisterPacket,abort.signal));
   else if(action==='preview'&&!recordId)json(response,200,await c.preview(input as unknown as PrepareHandoffInput,{signal:abort.signal}));
   else if(action==='prepare'&&!recordId)json(response,201,await c.prepare(input as unknown as PrepareHandoffInput,{signal:abort.signal}));
   else if(action==='facts'&&!recordId)json(response,201,await c.fact(input as unknown as ManualFactInput,{signal:abort.signal}));
   else if(action==='requests'&&!recordId)json(response,201,c.request(input as unknown as CollaborationRequestInput));
   else if(action==='requests'&&recordId)json(response,200,c.updateRequest({...input,requestId:recordId} as unknown as CollaborationRequestUpdate));
   else throw new RequestError(405,'METHOD_NOT_ALLOWED');
  }else throw new RequestError(405,'METHOD_NOT_ALLOWED');
 }catch(e){
  const code=e instanceof RequestError||e instanceof RootCommandError||e instanceof ContentError||e instanceof CollaborationError?e.code:'INTERNAL_ERROR';
  const status=e instanceof RequestError?e.status:e instanceof CollaborationError?409:e instanceof RootCommandError?({INVALID_INPUT:400,FORBIDDEN:403,NOT_FOUND:404,STORAGE_UNKNOWN:503} as Record<string,number>)[e.code]??409:e instanceof ContentError?e.code==='ABORTED'?409:503:500;
  if(!response.headersSent&&!response.destroyed)json(response,status,{contract:'aurora.error/1',error:{code,message:'The collaboration request could not be completed.'},...(e instanceof RootCommandError&&e.current?{current:e.current}:{})});r.resume();
 }finally{r.off('aborted',cancel);response.off('close',close);}
 return true;
}
