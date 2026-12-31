import {createHash} from 'node:crypto';
import {hostCredential} from '../host-credential.ts';

export interface Route {
 provider:string;label:string;route:string;baseUrl:string;customModel?:string;enforcedWindow?:number;
 credential:ReturnType<typeof hostCredential>;
}
export function hostRoutes(env:NodeJS.ProcessEnv):Route[]{
 const openai='https://api.openai.com/v1';
 const routes:Route[]=[{provider:'openai',label:'OpenAI',route:'official',baseUrl:openai,
  credential:hostCredential(env.AURORA_OPENAI_CREDENTIAL_FILE,'openai',openai)}];
 const raw=env.AURORA_COMPATIBLE_BASE_URL,model=env.AURORA_COMPATIBLE_MODEL,path=env.AURORA_COMPATIBLE_CREDENTIAL_FILE;
 if(raw&&model&&/^[\w][\w.:+/-]{0,199}$/u.test(model)&&!model.includes('..')&&path&&path!==env.AURORA_OPENAI_CREDENTIAL_FILE){
  try{
   const url=new URL(raw);
   if(url.username||url.password||url.search||url.hash||!(url.protocol==='https:'||
    (url.protocol==='http:'&&url.hostname==='127.0.0.1')))return routes;
   const baseUrl=url.href.replace(/\/$/u,''),provider='aurora-compatible';
   // Optional, server-enforced context contract supplied by the trusted Host.
   // Never infer a billing bound from the SDK's compatibility defaults.
   const window=Number(env.AURORA_COMPATIBLE_CONTEXT_WINDOW);
   routes.push({provider,label:'兼容服务',baseUrl,customModel:model,
    ...(Number.isSafeInteger(window)&&window>1024?{enforcedWindow:window}:{}),
    route:'compatible-'+createHash('sha256').update(baseUrl).digest('hex'),
    credential:hostCredential(path,provider,baseUrl)});
  }catch{ /* Malformed optional integration must not prevent normal local work. */ }
 }
 return routes;
}
