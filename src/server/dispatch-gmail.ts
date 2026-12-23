import {createHash,randomBytes} from 'node:crypto';
import {address} from './dispatch-files.ts';

export interface GoogleDesktop {clientId:string;clientSecret:string}
// Host-only. No operation receipt or client response can contain a grant.
export interface GoogleGrant {subject:string;email:string;read:boolean;refreshToken:string;accessToken:string}
const sendScope='https://www.googleapis.com/auth/gmail.send',readScope='https://www.googleapis.com/auth/gmail.readonly';
const tokenEndpoint='https://oauth2.googleapis.com/token',identityEndpoint='https://openidconnect.googleapis.com/v1/userinfo';
function required(value:unknown,code:string):asserts value{
 if(!value)throw Error(code);
}
async function google(request:typeof fetch,url:string,options:RequestInit){
 let response:Response;
 try{response=await request(url,{...options,signal:AbortSignal.timeout(15000),redirect:'error',cache:'no-store'});}
 catch{throw Error('NETWORK');}
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  // A broken client or a transient provider response does not revoke a user's grant.
  if(url===tokenEndpoint){
   const code=data&&typeof data==='object'&&'error' in data?data.error:null;
   if(response.status===400&&code==='invalid_grant')throw Error('REAUTHORIZE');
   if(code==='invalid_client'||code==='unauthorized_client')throw Error('NOT_CONFIGURED');
   throw Error('NETWORK');
  }
  throw Error(response.status===401||response.status===403?'REAUTHORIZE':'NETWORK');
 }
 required(data&&typeof data==='object'&&!Array.isArray(data),'NETWORK');
 return data as Record<string,unknown>;
}
async function exchange(client:GoogleDesktop,params:Record<string,string>,allowRead:boolean,request:typeof fetch,previous?:GoogleGrant):Promise<GoogleGrant>{
 const body=new URLSearchParams({...params,client_id:client.clientId,client_secret:client.clientSecret});
 const result=await google(request,tokenEndpoint,{method:'POST',body});
 const accessToken=result.access_token,refreshToken=result.refresh_token??previous?.refreshToken;
 required(typeof accessToken==='string'&&accessToken&&typeof refreshToken==='string'&&refreshToken&&typeof result.scope==='string','REAUTHORIZE');
 const granted=new Set(result.scope.split(/\s+/));
 required(granted.has(sendScope),'SEND_DENIED');
 // gmail.send alone does not authorize Gmail getProfile. Identify both modes
 // through the same verified OIDC subject without reading the inbox.
 const headers={Authorization:'Bearer '+accessToken};
 const user=await google(request,identityEndpoint,{headers});
 required(user.email_verified===true&&typeof user.email==='string'&&typeof user.sub==='string'&&user.sub,'IDENTITY_MISMATCH');
 let email:string;
 try{email=address(user.email);}catch{throw Error('IDENTITY_MISMATCH');}
 required(!previous||previous.subject===user.sub&&previous.email.toLowerCase()===email.toLowerCase(),'IDENTITY_MISMATCH');
 let read=allowRead&&granted.has(readScope);
 if(read){
  let profile:Record<string,unknown>|undefined;
  try{profile=await google(request,'https://gmail.googleapis.com/gmail/v1/users/me/profile?fields=emailAddress',{headers});}
  catch(e){
   if(previous&&e instanceof Error&&e.message==='NETWORK')throw e;
   read=false;
  }
  if(profile)required(typeof profile.emailAddress==='string'&&email.toLowerCase()===profile.emailAddress.toLowerCase(),'IDENTITY_MISMATCH');
 }
 return {subject:user.sub,email,read,accessToken,refreshToken};
}
export function refreshGoogle(client:GoogleDesktop,previous:GoogleGrant,request:typeof fetch=fetch){
 return exchange(client,{grant_type:'refresh_token',refresh_token:previous.refreshToken},previous.read,request,previous);
}
export function googleAuthorization(client:GoogleDesktop,port:number,read:boolean,request:typeof fetch=fetch){
 required(client.clientId&&client.clientSecret&&Number.isInteger(port)&&port>0&&port<=65535,'NOT_CONFIGURED');
 const verifier=randomBytes(32).toString('base64url'),state=randomBytes(32).toString('base64url');
 const redirect_uri='http://127.0.0.1:'+port+'/oauth/complete';
 const query=new URLSearchParams({client_id:client.clientId,response_type:'code',redirect_uri,state,access_type:'offline',
  prompt:'consent select_account',scope:['openid','email',sendScope,...(read?[readScope]:[])].join(' '),
  code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
 const expires=Date.now()+5*60_000;
 let consumed=false;
 return {
  url:'https://accounts.google.com/o/oauth2/v2/auth?'+query.toString(),
  cancel(){consumed=true;},
  async finish(params:URLSearchParams){
   required(!consumed&&Date.now()<expires&&params.getAll('state').length===1&&params.get('state')===state,'INVALID_CALLBACK');
   consumed=true;
   required(!params.has('error'),'CANCELLED');
   const code=params.get('code');
   required(code&&params.getAll('code').length===1,'INVALID_CALLBACK');
   return exchange(client,{grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri},read,request);
  },
 };
}

// A short-lived loopback listener owns the callback. The browser opens a
// local start URL, so credentials and authorization parameters stay off argv.
export async function authorizeGoogle(client:GoogleDesktop,read:boolean,signal:AbortSignal,launch:(url:string)=>void,request:typeof fetch=fetch){
 const {createServer}=await import('node:http');
 signal.throwIfAborted();
 const server=createServer();
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(300000)]);
 try{
  await new Promise<void>((resolve,reject)=>{
   server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve());
  });
  const bound=server.address();required(bound&&typeof bound!=='string','NOT_CONFIGURED');
  const host='127.0.0.1:'+bound.port,origin='http://'+host,session=googleAuthorization(client,bound.port,read,request);
  return await new Promise<GoogleGrant>((resolve,reject)=>{
   const stop=()=>{session.cancel();reject(Error('CANCELLED'));};
   if(deadline.aborted){stop();return;}
   deadline.addEventListener('abort',stop,{once:true});
   let started=false;
   server.on('request',(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
    res.setHeader('Content-Type','text/plain; charset=utf-8');
    if(req.method!=='GET'||req.headers.host!==host){res.writeHead(403).end();return;}
    if(req.url==='/start'&&!started){
     started=true;res.writeHead(302,{Location:session.url}).end();return;
    }
    if(!started||!req.url?.startsWith('/oauth/complete?')){res.writeHead(404).end();return;}
    const params=new URL(req.url,origin).searchParams;
    void session.finish(params).then(grant=>{
     res.end('已完成 Google 授权。请回到 Aurora 核对绑定结果。');resolve(grant);
    },error=>{
     res.writeHead(400).end('授权未完成。请回到 Aurora 核对。');
     if(error?.message!=='INVALID_CALLBACK')reject(error);
    });
   });
   launch(origin+'/start');
  });
 }finally{server.close();server.closeIdleConnections();}
}
