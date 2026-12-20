import type {HandoffSnapshot} from '../shared/collaboration-contracts.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import {digest,ensure,uuid,type MarketEvent} from './market-protocol.ts';
import {parseStrictJson} from './json-input.ts';
import {validWindow,validPlan} from './agent-mail-schedule.ts';
export type Seal={key:string;task:string;mailAuthorization:Record<string,unknown>};

export interface MarketConnection{repo:string;publisher:number;login:string;repositoryId:string;anchor:string}

export function parseMarketConnection(raw:string|undefined):MarketConnection|null{
 if(!raw)return null;
 const value=parseStrictJson(Buffer.from(raw)) as MarketConnection;
 ensure(Object.keys(value).sort().join(',')==='anchor,login,publisher,repo,repositoryId');
 const {repo,publisher,login,repositoryId,anchor}=value;
 ensure(typeof repo==='string'&&typeof login==='string'&&typeof repositoryId==='string'&&typeof anchor==='string');
 ensure(/^[\w.-]+\/[\w.-]+$/.test(repo)&&!repo.split('/').some(x=>/^\.+$/.test(x))&&/^[a-z\d-]+$/i.test(login));
 ensure(Number.isSafeInteger(publisher)&&publisher>0&&/^[\w-]+$/.test(repositoryId)&&/^[a-f\d]{40}$/.test(anchor));
 return {repo,publisher,login,repositoryId,anchor};
}

// Storage checks the exact signed envelope. The paired recipient verifies the device signature.
export function validateMarketSeal(value:unknown,event:MarketEvent,parent:string,route:MarketConnection){
 const seal=value as Seal;
 ensure(seal&&Object.keys(seal).sort().join(',')==='key,mailAuthorization,task'&&
  seal.key===event.operation&&seal.task===event.job&&['publish','replace'].includes(event.kind)&&event.target!==null);
 const a=seal.mailAuthorization;
 const keys='authorizationId,confirmedAt,device,digest,expiresAt,handoff,issuer,job,operation,parent,publisher,repositoryId,root,signature,target,tool,v';
 ensure(a&&(a.v===1||validPlan(a.plan)&&a.v===(a.plan.access?3:2))&&Object.keys(a).sort().join(',')===(a.v===1?keys:keys.replace('parent,','parent,plan,')));
 const plan=a.v!==1&&validPlan(a.plan)?Object.freeze({...a.plan}):undefined;
 ensure(a.root===route.anchor&&a.repositoryId===route.repositoryId&&a.publisher===route.publisher&&
  a.target===event.target&&a.job===event.job&&a.handoff===event.handoff&&a.operation===event.operation&&a.parent===parent);
 ensure(uuid(a.authorizationId)&&(a.tool==='codex'||a.tool==='qoder')&&
  [a.digest,a.device,a.issuer].every(s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)));
 ensure(typeof a.signature==='string'&&/^[\w-]{86}$/.test(a.signature)&&Buffer.from(a.signature,'base64url').toString('base64url')===a.signature);
 ensure(typeof a.confirmedAt==='number'&&Number.isSafeInteger(a.confirmedAt)&&a.confirmedAt>0&&
  validWindow(a.confirmedAt,a.expiresAt,plan));
 return {mailAuthorization:a,confirmedAt:a.confirmedAt,expiresAt:a.expiresAt,...(plan?{plan}:{})};
}

export async function marketPackageData(w:string,contents:ContentCommands|undefined,snapshot:HandoffSnapshot){
 const files=[];
 let total=0;
 for(const item of snapshot.contents){
  total+=item.sizeBytes;ensure(total<=700000&&contents);
  const {bytes}=await contents.read(w,item.id);ensure(digest(bytes)===item.sha256);
  files.push({name:item.name,sha256:item.sha256,sizeBytes:item.sizeBytes,base64:Buffer.from(bytes).toString('base64')});
 }
 const data=JSON.stringify({title:snapshot.task.name,version:snapshot.brief.version,body:snapshot.brief.body,
  references:snapshot.references,materials:(snapshot.materials??[]).map(({title,versionLabel,range,sourceFingerprint,body,bodySha256})=>({title,versionLabel,range,sourceFingerprint,body,bodySha256})),files});
 ensure(Buffer.byteLength(data)<980000);return data;
}
