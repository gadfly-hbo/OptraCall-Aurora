import type {IncomingMessage,ServerResponse} from 'node:http';
import type {RootCommands} from './root-commands.ts';
import type {DeliveryReceiveInput,DeliveryRepairInput} from '../shared/delivery-contracts.ts';
import {RootCommandError} from './root-commands.ts';
import {ContentError} from './content-errors.ts';
import {body,json,RequestError} from './collaboration-http.ts';
export async function handleDeliveryRequest(r:IncomingMessage,res:ServerResponse,c:Pick<RootCommands['deliveries'],'list'|'detail'|'caseFacts'|'receive'|'repair'>,w:string):Promise<boolean>{
 const path=r.url?.split('?')[0]??'',m=/^\/api\/tasks\/([a-f0-9-]{36})\/deliveries(?:\/([a-f0-9-]{36})\/([1-9][0-9]*)(?:\/(repair))?)?$/u.exec(path),aggregate=/^\/api\/cases\/([a-f0-9-]{36})\/deliveries$/u.exec(path);
 if(!m&&!aggregate)return false;
 const controller=new AbortController(),abort=()=>controller.abort(),close=()=>{if(!res.writableFinished)abort();};r.once('aborted',abort);res.once('close',close);
 try{
  if(r.url?.includes('?'))throw new RequestError(400,'INVALID_INPUT');
  if(aggregate){if(r.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');json(res,200,c.caseFacts(w,aggregate[1]!));}
  else if(m){const taskId=m[1]!,deliveryId=m[2],version=Number(m[3]);
   if(r.method==='GET'&&!deliveryId)json(res,200,c.list(w,taskId));
   else if(r.method==='GET'&&deliveryId&&!m[4])json(res,200,await c.detail(w,taskId,deliveryId,version,{signal:controller.signal}));
   else if(r.method==='POST'&&!deliveryId){
    const input={...await body(r),taskId} as unknown as DeliveryReceiveInput;
    // Only a manually recorded handoff can qualify. The command verifies adoption before notifying Pi.
    json(res,201,await c.receive(input,{signal:controller.signal,channelReceipt:input.basis?.kind==='handoff'}));
   }
   else if(r.method==='POST'&&deliveryId&&m[4]){const input=await body(r);if('deliveryId'in input||'version'in input)throw new RequestError(400,'INVALID_INPUT');json(res,200,await c.repair({...input,taskId,deliveryId,version} as unknown as DeliveryRepairInput,{signal:controller.signal}));}
   else throw new RequestError(405,'METHOD_NOT_ALLOWED');
  }
 }catch(e){const code=e instanceof RequestError||e instanceof RootCommandError||e instanceof ContentError?e.code:'INTERNAL_ERROR',status=e instanceof RequestError?e.status:e instanceof RootCommandError?({INVALID_INPUT:400,FORBIDDEN:403,NOT_FOUND:404,STORAGE_UNKNOWN:503} as Record<string,number>)[e.code]??409:e instanceof ContentError?503:500;if(!res.headersSent&&!res.destroyed)json(res,status,{contract:'aurora.error/1',error:{code,message:'Delivery request could not be completed.'}});r.resume();}
 finally{r.off('aborted',abort);res.off('close',close);}return true;
}
