import type {IncomingMessage,ServerResponse} from 'node:http';
import type {RootCommands} from './root-commands.ts';
import type {AcceptanceInput,GapCommunicationInput} from '../shared/acceptance-contracts.ts';
import {RootCommandError} from './root-commands.ts';import {ContentError} from './content-errors.ts';
import {body,json,RequestError} from './collaboration-http.ts';
export async function handleAcceptanceRequest(r:IncomingMessage,res:ServerResponse,c:Pick<RootCommands['acceptance'],'view'|'prepareReview'|'context'|'write'|'communicate'>,w:string):Promise<boolean>{
 const path=r.url?.split('?')[0]??'',m=/^\/api\/tasks\/([a-f0-9-]{36})\/deliveries\/([a-f0-9-]{36})\/([1-9][0-9]*)\/(reviews|review-context|review-draft)$/u.exec(path),g=/^\/api\/tasks\/([a-f0-9-]{36})\/gaps\/([a-f0-9-]{36})\/communications$/u.exec(path);if(!m&&!g)return false;
 const controller=new AbortController(),abort=()=>controller.abort(),close=()=>{if(!res.writableFinished)abort();};r.once('aborted',abort);res.once('close',close);
 try{if(r.url?.includes('?'))throw new RequestError(400,'INVALID_INPUT');if(m){const taskId=m[1]!,deliveryId=m[2]!,version=Number(m[3]);if(r.method==='GET'){
   json(res,200,m[4]==='reviews'?c.view(w,taskId,deliveryId,version):m[4]==='review-draft'?c.prepareReview(w,{taskId,deliveryId,version}):await c.context(w,taskId,deliveryId,version,{signal:controller.signal}));
  }else if(r.method==='POST'&&m[4]==='reviews'){const input=await body(r);if(['taskId','deliveryId','version'].some(k=>k in input))throw new RequestError(400,'INVALID_INPUT');json(res,201,await c.write({...input,taskId,deliveryId,version} as unknown as AcceptanceInput,{signal:controller.signal}));}else throw new RequestError(405,'METHOD_NOT_ALLOWED');
 }else if(g&&r.method==='POST'){const input=await body(r);if('taskId'in input||'gapId'in input)throw new RequestError(400,'INVALID_INPUT');json(res,201,c.communicate({...input,taskId:g[1],gapId:g[2]} as unknown as GapCommunicationInput));}else throw new RequestError(405,'METHOD_NOT_ALLOWED');
 }catch(e){const code=e instanceof RequestError||e instanceof RootCommandError||e instanceof ContentError?e.code:'INTERNAL_ERROR',status=e instanceof RequestError?e.status:e instanceof RootCommandError?({INVALID_INPUT:400,FORBIDDEN:403,NOT_FOUND:404,STORAGE_UNKNOWN:503} as Record<string,number>)[e.code]??409:e instanceof ContentError?503:500;if(!res.headersSent&&!res.destroyed)json(res,status,{contract:'aurora.error/1',error:{code,message:'Acceptance request could not be completed.'}});r.resume();}finally{r.off('aborted',abort);res.off('close',close);}return true;
}
