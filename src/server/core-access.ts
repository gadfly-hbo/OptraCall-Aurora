import {isDeepStrictEqual} from 'node:util';
import type {AcceptanceInput} from '../shared/acceptance-contracts.ts';
import type {RootCommands} from './root-commands.ts';
import {RootCommandError} from './root-commands.ts';

// Host-owned facts, never a request body. No provider or model can issue an approval.
type Identity={workspaceId:string;actorId:string;generation:string};
type Asset={id:string;revision:number;version:number;fingerprint:string;operationId:string};
type Binding=Identity & {product:'synthetic';account:string;delegate:string;expiresAt:number};
export type ReadGrant=Binding & {purpose:'read';objects:{kind:'case'|'task';id:string;revision:number}[];knowledge:Asset[]};
export type DecisionGrant=Binding & {purpose:'acceptance';source:'person';input:AcceptanceInput};
export type Grant=ReadGrant|DecisionGrant;
export type Active=Identity & {commands:RootCommands};

function requireAccess(ok:unknown):asserts ok{
 if(!ok)throw new RootCommandError('FORBIDDEN');
}
function failure(error:unknown,check:()=>RootCommands){
 try{check();}catch{return {ok:false as const,code:'FORBIDDEN' as const};}
 // Never serialize command errors (including .current), file details or native exception text.
 const code=error instanceof RootCommandError&&
  ['OPERATION_CONFLICT','REVISION_CONFLICT','STORAGE_UNKNOWN','INVALID_STATE'].includes(error.code)?error.code:'FORBIDDEN';
 return {ok:false as const,code};
}
function success<T>(value:T){return {ok:true as const,value};}

// The Host holds this slot. Every assignment is a new issuance, even if a switch
// away and back occurs entirely between two checks of an asynchronous operation.
export class HostGrant<T extends Grant>{
 #issued:{grant:T}|null=null;
 constructor(grant:T){this.replace(grant);}
 replace(grant:T|null){this.#issued=grant&&{grant};}
 get issued(){return this.#issued;}
}

export function restrictedAccess(active:()=>Active|null,authority:HostGrant<Grant>){
 const issued=authority.issued;
 requireAccess(issued);
 const grant=structuredClone(issued.grant);
 const initial=active();
 function check(){
  const live=active();
  requireAccess(initial&&live&&live.commands===initial.commands&&live.actorId===grant.actorId&&
   live.workspaceId===grant.workspaceId&&live.generation===grant.generation&&grant.product==='synthetic'&&
   grant.delegate?.trim()&&grant.account?.trim()&&Number.isFinite(grant.expiresAt)&&Date.now()<grant.expiresAt&&
   issued&&issued===authority.issued&&isDeepStrictEqual(grant,issued.grant));
  return live.commands;
 }
 if(grant.purpose==='acceptance')return decisionAccess(grant,check);
 const w=grant.workspaceId;
 function read(){
  const commands=check();
  requireAccess(grant.purpose==='read'&&w);
  return {commands,scope:grant,workspace:w};
 }
 function visible(asset:Asset){
  const {commands,workspace}=read();
  const {state,item,restricted}=commands.knowledge.management.view(workspace,asset.id);
  if(restricted||state.retired||state.archived||state.outboundBlocked||item.currentVersion!==asset.version||item.revision!==asset.revision)return;
  const {version}=commands.knowledge.version(workspace,asset.id,asset.version);
  if(version.fingerprint!==asset.fingerprint)return;
  return {id:asset.id,version:asset.version,title:version.snapshot.name};
 }
 return Object.freeze({
  object(kind:'case'|'task',id:string){
   try{
    const {scope,commands,workspace}=read();
    const ref=scope.objects.find(x=>x.kind===kind&&x.id===id);
    requireAccess(ref&&(kind==='case'||kind==='task'));
    const item=commands.get(kind,workspace,id);
    requireAccess(ref.revision===item.revision);
    check();
    return success({kind,id,name:item.name,revision:item.revision});
   }catch(error){return failure(error,check);}
  },
  search(query:string){
   try{
    const {scope}=read();
    requireAccess(typeof query==='string');
    // Never query the full directory and redact a page after pagination.
    const items=[];
    for(const asset of scope.knowledge){
     const item=visible(asset);
     if(item&&item.title.includes(query))items.push(item);
    }
    check();
    return success({count:items.length,items});
   }catch(error){return failure(error,check);}
  },
  async material(id:string){
   try{
    const {scope,commands,workspace}=read();
    const asset=scope.knowledge.find(x=>x.id===id);
    requireAccess(asset&&visible(asset));
    const ref={kind:'knowledge' as const,workspaceId:workspace,id,version:asset.version,fingerprint:asset.fingerprint};
    const result=await commands.materials.read(workspace,ref,{kind:'metadata'});
    const item=visible(asset);
    requireAccess(item&&result.snapshot.sourceFingerprint===asset.fingerprint);
    check();
    return success(item);
   }catch(error){return failure(error,check);}
  },
  receipt(operationId:string){
   try{
    const {scope,commands,workspace}=read();
    const asset=scope.knowledge.find(x=>x.operationId===operationId);
    requireAccess(asset&&visible(asset));
    const receipt=commands.operationResult(workspace,operationId);
    requireAccess(receipt&&'contract' in receipt&&receipt.contract==='aurora.knowledge-receipt/1'&&
     receipt.id===asset.id&&receipt.version.version===asset.version&&receipt.version.fingerprint===asset.fingerprint);
    check();
    return success({state:'committed' as const,id:asset.id,version:asset.version});
   }catch(error){return failure(error,check);}
  },
 });
}

function decisionAccess(grant:DecisionGrant,check:()=>RootCommands){
 const {input}=grant;
 const {taskId,deliveryId,version,workspaceId:w,operationId}=input;
 function authorized(){
  const commands=check();
  requireAccess(grant.source==='person'&&w===grant.workspaceId&&!input.supplementAndSend);
  const current=commands.deliveries.list(w,taskId).deliveries.find(d=>d.id===deliveryId&&d.version===version);
  requireAccess(current&&!current.supersededBy);
  return commands;
 }
 function receipt(id:string){
  try{
   requireAccess(id===operationId);
   const commands=authorized();
   const item=commands.operationResult(w,id,{action:'delivery-acceptance',input});
   check();
   if(!item)return success({state:'unconfirmed' as const});
   requireAccess('contract' in item&&item.contract==='aurora.acceptance-mutation/1'&&item.taskId===taskId&&
    item.record.deliveryId===deliveryId&&item.record.version===version);
   return success({state:'committed' as const,taskId,deliveryId,version,decision:item.record.decision});
  }catch(error){return failure(error,check);}
 }
 return Object.freeze({
  receipt,
  async decide(request:AcceptanceInput){
   try{
    const commands=authorized();
    requireAccess(request?.operationId===operationId);
    if(!isDeepStrictEqual(request,input))throw new RootCommandError('OPERATION_CONFLICT');
    await commands.acceptance.write(input,{beforeCommit:authorized});
    return receipt(operationId);
   }catch(error){return failure(error,check);}
  },
 });
}
