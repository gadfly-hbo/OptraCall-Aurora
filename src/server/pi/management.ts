import type {ManagementTool} from './port.ts';
import type {Exchange} from '../../shared/assistant.ts';
import {createHash} from 'node:crypto';
import {lstatSync,existsSync,unlinkSync,mkdirSync,readdirSync,realpathSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {createDomain} from './domain.ts';
import {contextTool,managementTool,volatileManager,nativeManager,openRuntime,type BoundModel} from './sdk.ts';

interface Identity {conversation:string;kind:'case'|'task'|'knowledge'|'goal'|'workspace';object:string;version:number}
interface Scope {interaction?:import('../gsa-budget.ts').InteractionBudget;volatile?:boolean;before?(payload:unknown,bound?:number):void;meter?(usage:import('../../shared/assistant.ts').TokenParts):void;after?(status:number):void;restart?:boolean;verify?():void;systemPrompt:string;range?:string;tools?:ManagementTool[];readContext?():Promise<string>}
interface Binding {key:string;conversation:string;resume:boolean;scope:Scope}
function privateDirectory(path:string,create:boolean){
 if(create)mkdirSync(path,{mode:0o700,recursive:true});
 const stat=lstatSync(path);
 if(!stat.isDirectory()||stat.uid!==process.getuid?.()||(stat.mode&0o077)||realpathSync(path)!==path)throw Error('HISTORY');
}
export function sessionKey(workspaceId:string,actorId:string,{conversation,kind,object,version}:Identity){
 return createHash('sha256').update(JSON.stringify([workspaceId,actorId,kind,object,version,conversation])).digest('hex');
}
export function createManagementSessions(dataDir:string,workspaceId:string,actorId:string,capture:()=>BoundModel){
 const keyOf=(identity:Identity)=>sessionKey(workspaceId,actorId,identity);
 function locate(key:string,conversation:string){
  const root=join(realpathSync(dataDir),'pi-sessions');
  const dir=join(root,key);
  if(!existsSync(root))return;
  privateDirectory(root,false);
  if(!existsSync(dir))return;
  privateDirectory(dir,false);
  const files=readdirSync(dir);
  if(files.length!==1||!files[0]!.endsWith('_'+conversation+'.jsonl'))throw Error('HISTORY');
  const file=join(dir,files[0]!);
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.nlink!==1||!stat.size||stat.uid!==process.getuid?.()||stat.size>128*1024*1024)throw Error('HISTORY');
  return {dir,file};
 }
 async function history(identity:Identity,outcomes?:Map<string,string>,pending?:{op:string;inferences:string[]}){
  const found=locate(keyOf(identity),identity.conversation);
  const exchanges:Exchange[]=[];
  if(!found)return exchanges;
  const manager=await nativeManager(found.dir,identity.conversation,found.file);
  let current:Exchange|undefined;
  for(const e of manager.getEntries()){
   if(e.type==='custom'&&e.customType==='aurora.request'){
    const data=e.data as {operation?:unknown};
    if(typeof data?.operation!=='string')throw Error('HISTORY');
    current={operationId:data.operation,question:'',answer:''};
    exchanges.push(current);
   }
   if(!current||e.type!=='message')continue;
   const m=e.message;
   if(m.role==='user')current.question+=typeof m.content==='string'?m.content:m.content.flatMap(x=>x.type==='text'?[x.text]:[]).join('');
   if(m.role==='assistant'){
    current.answer+=m.content.flatMap(x=>x.type==='text'?[x.text]:[]).join('');
    outcomes?.set(current.operationId,m.stopReason);
    if(pending?.op===current.operationId)for(const part of m.content){
     if(part.type!=='toolCall')continue;
     if(part.name==='aurora_derive_method'||part.name==='aurora_qualify_method'){
      const {method,boundary,counter,revisit}=part.arguments;
      if(typeof method==='string'&&typeof boundary==='string'&&method.length<=600&&boundary.length<=600)
       pending.inferences.push(JSON.stringify({method,boundary,...(counter?{counter}:{}),...(revisit?{revisit}:{})}));
     }
     if(part.name!=='aurora_case_insight')continue;
     const {kind,condition}=part.arguments;
     if(kind==='derive'&&typeof condition==='string'&&condition.length<=3000)pending.inferences.push(condition);
    }
   }
  }
  return exchanges;
 }
 function forget(identity:Identity){
  if(domain.port.busy(bind(identity,true,{systemPrompt:'history'})))throw Error('BUSY');
  const found=locate(keyOf(identity),identity.conversation);
  if(found){unlinkSync(found.file);rmdirSync(found.dir);}
 }
 const domain=createDomain<Binding,BoundModel>({key:o=>o.key,capture,
  async open(owner,config,ctx){
   let manager,created:{dir:string;ino:number;dev:number}|undefined;
   function releaseEmpty(){
    if(!created)return;
    const {dir,ino,dev}=created;
    const stat=lstatSync(dir);
    if(!stat.isDirectory()||stat.ino!==ino||stat.dev!==dev||realpathSync(dir)!==dir)throw Error('HISTORY');
    if(!readdirSync(dir).length){
     // Only release the empty directory created by this opening. Never replace missing history.
     rmdirSync(dir);owner.resume=false;
    }
    created=undefined;
   }
   try{
    if(owner.scope.volatile)manager=await volatileManager(dataDir);
    else {
    const root=join(realpathSync(dataDir),'pi-sessions');
    privateDirectory(root,!owner.resume);
    const dir=join(root,owner.key);
    if(!owner.resume){
     mkdirSync(dir,{mode:0o700});
     const {ino,dev}=lstatSync(dir);created={dir,ino,dev};
    }
    privateDirectory(dir,false);
    const file=owner.resume?locate(owner.key,owner.conversation)?.file:undefined;
    if(owner.resume&&!file)throw Error('HISTORY');
    manager=await nativeManager(dir,owner.conversation,file);
    owner.resume=true;
    }
   }catch{releaseEmpty();throw Error('HISTORY');}
   try{
    ctx.signal.throwIfAborted();
    const {systemPrompt,readContext,range}=owner.scope;
    if(range){
     const prior=manager.getEntries().findLast(e=>e.type==='custom'&&e.customType==='aurora.request');
     // Preserve the complete local history. Previous messages, summaries and tool results
     // cannot cross a change in authorized source scope or provider.
     if(owner.scope.restart||prior?.type==='custom'&&(prior.data as {range?:string})?.range!==range)manager.resetLeaf();
    }
    manager.appendCustomEntry('aurora.request',{operation:ctx.requestId,range,provider:config.provider,
     model:config.model,revision:config.revision,route:config.connection.route});
    const tools=(owner.scope.tools??[]).map(tool=>managementTool(tool,ctx));
    if(readContext)tools.push(contextTool(readContext,ctx));
    const runtime=await openRuntime(config,ctx,{manager,systemPrompt,tools,...(owner.scope.interaction?{interaction:owner.scope.interaction}:{}),...(owner.scope.meter?{meter:owner.scope.meter}:{}),...(owner.scope.before?{before:owner.scope.before}:{}),...(owner.scope.after?{after:owner.scope.after}:{}),...(owner.scope.verify?{verify:owner.scope.verify}:{})});
    return {turn:runtime.turn,async close(){await runtime.close();releaseEmpty();}};
   }catch(error){releaseEmpty();throw error;}
  }});
 function bind(identity:Identity,resume:boolean,scope:Scope){
  const {conversation,object,version}=identity;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(conversation)||
    !object||!Number.isSafeInteger(version)||version<1||!scope.systemPrompt.trim())throw Error('INVALID_INPUT');
  const key=keyOf(identity);
  return domain.ref({key,conversation,resume,scope:{...scope}});
 }
 return {port:domain.port,bind,history,forget,active:domain.active,close:domain.close};
}
