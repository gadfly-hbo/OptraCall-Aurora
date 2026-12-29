import {copyBody} from './team-contribution.ts';
import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {restrictedMethod} from './knowledge-impact.ts';
import {readPolicy} from './assistant-policy.ts';
import {denied,fingerprint,type Entry,type Item,type Journal,type TeamGrant,type TeamAuthority} from './team.ts';

export type Approval={
 op:string;rule:string;id:string;version:number;revision:number;fingerprint:string;
 audience:string;purpose:string;basis:string;from:number;until:number;replaces:string|null;
 // Optional retained dependencies. Never treat a revocable grant as a transfer.
 requires?:string[];
};
export type Publication={kind:'published';terms:Approval;ref:string};
export type Application={rule:string;day:number;knownAt?:number};

// Reuse asset versions and their existing restrictions. No title, metadata,
// author, attachments or upstream identifiers go into the team response.
export function standardSource(db:DatabaseSync,w:string){
 return (c:Approval,publish:boolean)=>{
  const row=db.prepare(`SELECT a.revision,a.current_version,v.actor_id,CAST(v.body AS BLOB) body
   FROM knowledge_assets a JOIN knowledge_versions v ON v.workspace_id=a.workspace_id AND v.knowledge_id=a.id
   WHERE a.workspace_id=? AND a.id=? AND v.version=? AND v.fingerprint=?`)
   .get(w,c.id,c.version,c.fingerprint);
  if(!row||publish&&(row.revision!==c.revision||row.current_version!==c.version))return;
  const actor=String(row.actor_id);
  if(restrictedMethod(db,w,actor,c.id,c.version,readPolicy(db,w,actor).limits))return;
  // Archive affects the catalogue only. Reinstating personal availability
  // must not silently reinstate a stopped enterprise publication.
  if(db.prepare(`SELECT 1 FROM knowledge_management_events WHERE workspace_id=? AND knowledge_id=?
    AND retired=1 AND (asset_revision>? OR asset_revision=(
     SELECT max(asset_revision) FROM knowledge_management_events WHERE workspace_id=? AND knowledge_id=?))`)
     .get(w,c.id,c.revision,w,c.id))return;
  const body=Buffer.from(row.body as Uint8Array).toString('utf8');
  if(!body.trim()||body.length>6000)return;
  return body;
 };
}
export function standards(j:Journal,g:TeamGrant,authority:TeamAuthority,key:object,check:()=>void){
 function scope(c:Approval){
  return c.audience===g.audience&&c.purpose===g.purpose;
 }
 function authorized(c:Approval,action:'publish'|'apply',owner=g.actor,visible:string[]=[]){
  return authority.clear?.(key,c.op,action,{owner,terms:fingerprint(c),visible})===true;
 }
 function dependencies(c:Approval,events:Entry[],process:boolean){
  return (c.requires??[]).every(ref=>{
   const row=events.find(e=>(e.event.kind==='share'||e.event.kind==='copy')&&e.event.ref===ref);
   if(!row||row.event.kind!=='share'&&row.event.kind!=='copy')return false;
   const s=row.event.terms;
   return s.mode==='snapshot'&&s.recipients==='team'&&!s.supports&&s.rights.includes('formal')&&
    (!process||s.rights.includes('process'))&&s.until>=c.until&&s.until>Date.now()&&
    authority.clear?.(key,s.op,'snapshot',{owner:row.by,terms:row.event.proof,visible:[ref]})===true&&
    (row.event.kind==='copy'?!!copyBody(j,row.event):authority.legacyArchive?.(key,s.op,row.event.proof)===true);
  });
 }
 function publish(value:Approval){
  const c=structuredClone(value);
  const verify=()=>{
   check();
   if(g.excluded||!g.rights.includes('publish')||!g.approval||fingerprint(c)!==fingerprint(g.approval)||
    !scope(c)||!c.rule.trim()||!c.basis.trim()||!Number.isSafeInteger(c.from)||!Number.isSafeInteger(c.until)||
    c.from>=c.until||!authorized(c,'publish'))denied();
  };
  const row=j.write(g,c.op,{publish:c},verify,()=>{
   const events=j.entries().filter(e=>e.audience===g.audience&&e.purpose===g.purpose);
   const last=events.findLast(e=>e.event.kind==='published'&&e.event.terms.rule===c.rule)?.event;
   if(last?.kind==='published'?(last.ref!==c.replaces||last.terms.from>=c.from):c.replaces!==null)denied();
   if(c.until<=Date.now()||!j.standard(c,true)||!dependencies(c,events,false))denied();
   return {kind:'published',terms:c,ref:randomUUID()};
  });
  if(row.event.kind!=='published')denied();
  return {ref:row.event.ref,op:row.op,at:row.at,version:c.version};
 }
 function collect(events:Entry[],result:Map<string,Item>,process:boolean){
  const use=g.standard;
  if(!use||!Number.isSafeInteger(use.day))return;
  const known=use.knownAt??Date.now();
  if(!Number.isSafeInteger(known)||known>Date.now())return;
  // Pick by explicit replacement chain first. A subsequent eligibility
  // failure must not revive any predecessor.
  const row=events.findLast(e=>e.event.kind==='published'&&e.event.terms.rule===use.rule&&
   e.event.terms.from<=use.day&&e.at<=known);
  if(!row||row.event.kind!=='published')return;
  const {terms:c,ref}=row.event;
  if(c.until<=use.day||!authorized(c,'apply',row.by,[...result.keys()])||!dependencies(c,events,process))return;
  const text=j.standard(c,false);
  if(text)result.set(ref,{ref,kind:'standard',text,version:c.version,
   applicability:{rule:c.rule,from:c.from,until:c.until,known:row.at,day:use.day}});
 }
 return {publish,collect};
}
