import type {IncomingMessage,ServerResponse} from 'node:http';
import {ensureIssue} from './market-issue.ts';
import {connectionFrom,githubChannel,MarketNetworkError} from './market-github.ts';
import {body,json,RequestError} from './collaboration-http.ts';
import {ensure,uuid} from './market-protocol.ts';
import type {RootCommands} from './root-commands.ts';
import type {PrepareHandoffInput} from '../shared/collaboration-contracts.ts';
import type {agentMailHost} from './agent-mail-http.ts';
import type {MarketAction} from './market-store.ts';

export function marketHost(m:RootCommands['market'],workspace:string,actor:string,env:NodeJS.ProcessEnv,dataDir:string,mail?:ReturnType<typeof agentMailHost>){
 let invalid=false;
 const route=(()=>{try{return connectionFrom(env);}catch{invalid=true;return null;}})();
 const channel=route?githubChannel(route):null;
 const busy=new Set<string>();
 return async function handle(r:IncomingMessage,res:ServerResponse){
  const match=/^\/api\/market(?:\/([a-f0-9-]{36}))?$/.exec(r.url??'');
  if(!match)return false;
  const id=match[1];
  try{
   if(r.method==='GET'){
    json(res,200,id?m.view(id):{contract:'aurora.market-connection/1',route,state:invalid?'invalid':route?'configured':'absent'});return true;
   }
   if(r.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');
   const x=await body(r);
   ensure(x.workspaceId===workspace&&x.actorId===actor);
   if(!id&&x.action==='check'){
    let state=invalid?'invalid':'absent';
    if(channel)try{await channel.verify();state='verified';}catch{state='unavailable';}
    json(res,200,{contract:'aurora.market-connection/1',route,state});return true;
   }
   ensure(id&&uuid(id)&&!busy.has(id));
   busy.add(id);
   try{
    const op=x.operationId;
    if(x.action==='cancel'&&uuid(op)){json(res,200,m.cancel(id,op));return true;}
    ensure(route&&channel&&x.repositoryId===route.repositoryId&&x.publisher===route.publisher&&x.anchor===route.anchor);
    if(x.action==='refresh')json(res,200,await m.refresh(channel,id));
    else if(x.action==='issue'){
     const v=await m.refresh(channel,id);
     if(x.prompt===true&&(v.intent||!v.current?.active||v.current.worker||v.current.stopping||v.current.head!==x.head)){
      json(res,200,v);return true;
     }
     ensure(!v.intent&&v.current?.active&&v.current.head===x.head&&Date.parse(v.events[0]!.at)>=await channel.activation());
     const issueNumber=await ensureIssue(channel,route,v.events,v.current.head,dataDir);
     const latest=x.prompt===true?await m.refresh(channel,id):v;
     json(res,200,latest.current?.head===x.head?{...latest,issueNumber}:latest);
    }else if(x.action==='collect')json(res,200,await m.collect(channel,id));
    else if(x.action==='publish'){
     const input=x.input as PrepareHandoffInput;
     ensure(input?.id===id&&input.operationId===op&&input.workspaceId===workspace);
     if(x.mail!==undefined){
      ensure(mail&&x.mode==='directed');
      json(res,200,await mail.publish(input,'directed',x.mail as Parameters<typeof mail.publish>[2]));
     }else json(res,200,await m.publish(channel,input,x.mode as 'open'|'directed'));
    }else if(x.action==='abandon'&&uuid(op))json(res,200,await m.abandon(channel,id,op));
    else if(x.action==='send'&&uuid(op))json(res,200,await m.send(channel,id,op,mail?.authorizeSeal));
    else if(x.action==='receive'&&uuid(op))json(res,200,await m.receive(channel,id,op));
    else if(uuid(op))json(res,200,await m.action(channel,id,op,String(x.head),x.action as MarketAction,x.message as string,x.replyTo));
    else throw new RequestError(400,'INVALID_INPUT');
   }finally{busy.delete(id);}
  }catch(err){
   const known=err instanceof RequestError;
   json(res,known?err.status:409,{error:{code:known?err.code:err instanceof MarketNetworkError?'MARKET_NETWORK':'MARKET_CONFLICT',message:'未确认市场结果，请保留原请求并核对。'}});
  }
  return true;
 };
}
