import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync,readdirSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {createDomain} from './domain.ts';
import {contextTool,nativeManager,openRuntime,type BoundModel} from './sdk.ts';

interface Identity {conversation:string;kind:'case'|'task'|'knowledge'|'goal'|'workspace';object:string;version:number}
interface Scope {systemPrompt:string;readContext?():Promise<string>}
interface Binding {key:string;conversation:string;resume:boolean;scope:Scope}
function privateDirectory(path:string,create:boolean){
 if(create)mkdirSync(path,{mode:0o700,recursive:true});
 const stat=lstatSync(path);
 if(!stat.isDirectory()||stat.uid!==process.getuid?.()||(stat.mode&0o077)||realpathSync(path)!==path)throw Error('HISTORY');
}
export function createManagementSessions(dataDir:string,workspaceId:string,actorId:string,capture:()=>BoundModel){
 const domain=createDomain<Binding,BoundModel>({key:o=>o.key,capture,
  async open(owner,config,ctx){
   let manager;
   try{
    const root=join(realpathSync(dataDir),'pi-sessions');
    privateDirectory(root,!owner.resume);
    const dir=join(root,owner.key);
    if(!owner.resume)mkdirSync(dir,{mode:0o700});
    privateDirectory(dir,false);
    const files=readdirSync(dir).filter(x=>x.endsWith('.jsonl'));
    let file:string|undefined;
    if(owner.resume){
     if(files.length!==1||!files[0]!.endsWith('_'+owner.conversation+'.jsonl'))throw Error();
     file=join(dir,files[0]!);
     const stat=lstatSync(file);
     if(!stat.isFile()||stat.nlink!==1||!stat.size||stat.uid!==process.getuid?.()||stat.size>128*1024*1024)throw Error();
    }
    manager=await nativeManager(dir,owner.conversation,file);
    owner.resume=true;
   }catch{throw Error('HISTORY');}
   ctx.signal.throwIfAborted();
   const {systemPrompt,readContext}=owner.scope;
   manager.appendCustomEntry('aurora.request',{operation:ctx.requestId,provider:config.provider,
    model:config.model,revision:config.revision,route:config.connection.route});
   return openRuntime(config,ctx,{manager,systemPrompt,tools:readContext?[contextTool(readContext,ctx)]:[]});
  }});
 function bind(identity:Identity,resume:boolean,scope:Scope){
  const {kind,conversation,object,version}=identity;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(conversation)||
    !object||!Number.isSafeInteger(version)||version<1||!scope.systemPrompt.trim())throw Error('INVALID_INPUT');
  const key=createHash('sha256').update(JSON.stringify([workspaceId,actorId,kind,object,version,conversation])).digest('hex');
  return domain.ref({key,conversation,resume,scope:{...scope}});
 }
 return {port:domain.port,bind,close:domain.close};
}
