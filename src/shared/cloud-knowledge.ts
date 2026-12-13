import {identifier,isIdentity,type CloudIdentity} from './cloud.ts';

export type Subject={id:string;name:string;kind:'person'|'application'};
export type Access={subjects:string[];expiresAt:string|null;note:string}&(
 {resource:'workspace'|'asset'}|{resource:'task';taskId:string;handoffId:string});
export type ReleasedItem={
 version:number;fingerprint:string;name:string;summary:string;scope:'full'|'excerpt'|'metadata';
 body:string;source:string;conditions:string;terms:string[];
};
export type Withdrawal={kind:'publication';publicationId:string}|{kind:'asset'}|{kind:'version';version:number}
 |{kind:'grant';publicationId:string;subjects:string[]};
type Revocation={action:'withdraw';target:Withdrawal;expected:{id:string;subjects:string[]}[]};
export function affected(rows:Publication[],asset:string,t:Withdrawal){
 return rows.filter(p=>p.assetId===asset&&affects(t,p)&&p.active.length)
  .map(p=>({id:p.id,subjects:t.kind==='grant'?t.subjects:p.active}));
}
function validWithdrawal(x:Record<string,unknown>){
 return isWithdrawal(x.target)&&Array.isArray(x.expected)&&x.expected.length>0&&
  x.expected.every(v=>record(v)&&exact(v,'id subjects')&&uuid(v.id)&&subjects(v.subjects));
}
export type CloudChange={identity:CloudIdentity;workspaceId:string;actorId:string;assetId:string;operationId:string}&(
 {action:'publish';barrier:number;item:ReleasedItem;access:Access}|Revocation);
export interface CloudAck {
 contract:'aurora.cloud-knowledge-receipt/1';operationId:string;action:CloudChange['action'];
 workspaceId:string;assetId:string;actorId:string;identity:CloudIdentity;digest:string;at:string;sequence:number;affected:string[];
}
export interface Publication {
 id:string;assetId:string;actorId:string;at:string;version:number;name:string;fingerprint:string;scope:ReleasedItem['scope'];
 digest:string;access:Access;active:string[];withdrawn:string[];index:'pending'|'ready'|'retired';
}
export interface CloudCatalogue {
 contract:'aurora.cloud-knowledge/1';identity:CloudIdentity;workspaceId:string;subjects:Subject[];
 publications:Publication[];barriers:Record<string,number>;sequence:number;checkedAt:string;
}
export const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(x);
export const digest=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x);
export const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export const exact=(x:object,fields:string)=>Object.keys(x).sort().join(' ')===fields.split(' ').sort().join(' ');
export const str=(x:unknown,max:number)=>typeof x==='string'&&x.length<=max;
export const positive=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>0;
export const instant=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const subjects=(a:unknown)=>Array.isArray(a)&&a.length>0&&a.length<=64&&a.every(identifier)&&new Set(a).size===a.length;
export function isAccess(a:unknown):a is Access{
 if(!record(a)||!subjects(a.subjects)||a.expiresAt!==null&&!instant(a.expiresAt)||!str(a.note,512))return false;
 const keys='subjects resource expiresAt note';
 return a.resource==='task'?exact(a,keys+' taskId handoffId')&&uuid(a.taskId)&&uuid(a.handoffId):
  (a.resource==='workspace'||a.resource==='asset')&&exact(a,keys);
}
export function isWithdrawal(t:unknown):t is Withdrawal{
 if(!record(t))return false;
 switch(t.kind){
  case 'asset':return exact(t,'kind');
  case 'version':return exact(t,'kind version')&&positive(t.version);
  case 'publication':return exact(t,'kind publicationId')&&uuid(t.publicationId);
  case 'grant':return exact(t,'kind publicationId subjects')&&uuid(t.publicationId)&&subjects(t.subjects);
  default:return false;
 }
}
export function affects(t:Withdrawal,p:Publication){
 return t.kind==='asset'||(t.kind==='version'?p.version===t.version:p.id===t.publicationId);
}
export function validChange(x:unknown):x is CloudChange{
 if(!record(x)||!isIdentity(x.identity)||!exact(x.identity,'account space grant')||
    ![x.operationId,x.assetId,x.workspaceId].every(uuid)||!(digest(x.actorId)||uuid(x.actorId)))return false;
 const base='identity assetId workspaceId actorId operationId action';
 if(x.action==='withdraw')return exact(x,base+' target expected')&&validWithdrawal(x);
 if(x.action!=='publish'||!exact(x,base+' barrier access item')||!isAccess(x.access)||
  !Number.isSafeInteger(x.barrier)||Number(x.barrier)<0||!record(x.item))return false;
 const i=x.item;
 return exact(i,'version fingerprint name summary scope body source conditions terms')&&positive(i.version)&&digest(i.fingerprint)&&
  typeof i.name==='string'&&!!i.name.trim()&&i.name.length<=500&&str(i.summary,40000)&&str(i.conditions,40000)&&str(i.source,2000)&&
  Array.isArray(i.terms)&&i.terms.length<=1024&&i.terms.every(t=>str(t,1000))&&(i.scope==='full'||i.terms.length===0)&&
  typeof i.body==='string'&&i.body.length<=200000&&(i.scope==='metadata'?i.body==='':(i.scope==='excerpt'||i.scope==='full')&&!!i.body.trim());
}


export type ProvisionPhase='queued'|'retry'|'unknown'|'blocked'|'failed'|'confirmed'|'cancelled';
export type Selection={action:'publish';version:number;fingerprint:string;scope:ReleasedItem['scope'];excerpt:string;access:Access}
 |Revocation;
export type Plan={workspaceId:string;actorId:string;route:string;operationId:string;assetId:string}&Selection;
export interface Enqueued {
 contract:'aurora.provision-intent/1';workspaceId:string;actorId:string;operationId:string;assetId:string;
 route:string;name:string;action:Selection['action'];queuedAt:string;dependency:string|null;digest:string;
}
export type ProvisionOperation=Enqueued&{
 phase:ProvisionPhase;reason:string;updatedAt:string;receipt:CloudAck|null;
 selection:Selection;destination:string;
};
export interface ProvisionView{
 contract:'aurora.provision/1';workspaceId:string;actorId:string;route:string|null;
 verified:boolean;stale:boolean;catalogue:CloudCatalogue|null;operations:ProvisionOperation[];inFlight:string[];
}
export function validPlan(x:unknown):x is Plan{
 if(!record(x)||!uuid(x.assetId)||!uuid(x.operationId)||!uuid(x.workspaceId)||!digest(x.route)||typeof x.actorId!=='string')return false;
 const base='workspaceId actorId operationId assetId route action';
 return x.action==='publish'?exact(x,base+' version fingerprint scope excerpt access')&&positive(x.version)&&digest(x.fingerprint)&&
  isAccess(x.access)&&typeof x.excerpt==='string'&&(x.scope==='excerpt'?!!x.excerpt.trim():(x.scope==='metadata'||x.scope==='full')&&!x.excerpt):
  x.action==='withdraw'&&exact(x,base+' target expected')&&validWithdrawal(x);
}

export function isAck(x:unknown):x is CloudAck{
 return record(x)&&x.contract==='aurora.cloud-knowledge-receipt/1'&&uuid(x.operationId)&&
  (x.action==='publish'||x.action==='withdraw')&&uuid(x.assetId)&&uuid(x.workspaceId)&&
  (digest(x.actorId)||uuid(x.actorId))&&isIdentity(x.identity)&&digest(x.digest)&&instant(x.at)&&positive(x.sequence)&&
  Array.isArray(x.affected)&&x.affected.length>0&&x.affected.every(uuid)&&new Set(x.affected).size===x.affected.length;
}
export function isCatalogue(x:unknown):x is CloudCatalogue{
 if(!record(x)||x.contract!=='aurora.cloud-knowledge/1'||!isIdentity(x.identity)||!uuid(x.workspaceId)||
  !Number.isSafeInteger(x.sequence)||Number(x.sequence)<0||!instant(x.checkedAt)||!record(x.barriers)||
  !Object.entries(x.barriers).every(([k,v])=>uuid(k)&&positive(v)&&Number(v)<=Number(x.sequence))||
  !Array.isArray(x.subjects)||!x.subjects.every(s=>record(s)&&identifier(s.id)&&str(s.name,120)&&
   (s.kind==='person'||s.kind==='application'))||!Array.isArray(x.publications))return false;
 const ids=new Set(x.subjects.map(s=>s.id));
 return ids.size===x.subjects.length&&x.publications.every(r=>{
  if(!record(r)||!uuid(r.id)||!uuid(r.assetId)||!(uuid(r.actorId)||digest(r.actorId))||!instant(r.at)||
   !positive(r.version)||!digest(r.fingerprint)||!digest(r.digest)||!str(r.name,500)||
   !['metadata','full','excerpt'].includes(String(r.scope))||!isAccess(r.access)||!Array.isArray(r.withdrawn)||!Array.isArray(r.active))return false;
  const a=r.access,removed=r.withdrawn;
  const expected=a.expiresAt&&a.expiresAt<=String(x.checkedAt)?[]:a.subjects.filter(s=>!removed.includes(s));
  return a.subjects.every(s=>ids.has(s))&&removed.every(s=>a.subjects.includes(s))&&
   JSON.stringify(expected)===JSON.stringify(r.active)&&(expected.length?r.index==='pending'||r.index==='ready':r.index==='retired');
 })&&new Set(x.publications.map(r=>r.id)).size===x.publications.length;
}
