import {standards,standardSource,type Approval,type Application,type Publication} from './team-standard.ts';
import {contributions,type Change,type Contribution} from './team-contribution.ts';
import {runTransaction} from './reliable-operations.ts';
import {createHash,randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';

// Only the trusted Host receives these types. Never deserialize a grant from
// a request. Rotation retires the old object even on later re-entry.
export type Right='publish'|'contribute'|'formal'|'read'|'discover'|'use'|'process'|'learn'|'retain';
type Selection={delivery:string;version:number;part:string;rights:Right[]};
export interface TeamGrant {
 workspace:string; generation:string; actor:string; issuer:string; epoch:string;
 audience:string; purpose:string; until:number; excluded?:boolean;
 // Host binds the original audience and purpose. 'own' never includes another actor.
 management?:{view?:string[]|'own';withdraw?:string[]|'own'};
 rights:Right[]; sources:Selection[]; consent?:Contribution; processor?:string; approval?:Approval; standard?:Application;
}
export interface TeamAuthority {
 // Only for pre-separation receipts with affirmative independent archival rights.
 legacyArchive?(handle:object,operation:string,proof:string):boolean;
 resolve(handle:object):TeamGrant|undefined;
 // Trusted proof covers disposition and combination with the recipient's
 // other visible data. A license also requires live membership of its owner.
 // An independently retained snapshot must have its own current basis.
 clear?(handle:object,operation:string,mode:'apply'|'publish'|'submit'|'license'|'snapshot',proof:{
  owner:string;terms:string;visible:string[];
 }):boolean;
 // Restored generations remain sealed until a trusted authority reconciles
 // the current restrictions outside the restored database.
 reconciled?(handle:object,generation:string):boolean;
 // Separate permission for the configured local computation process.
 project?(handle:object,ref:string):boolean;
 background():object[];
 reserve(handle:object,background:boolean):boolean;
}
export function fingerprint(value:unknown){return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
export function denied():never{throw Error('Team authority or version unavailable');}
type Event=Publication|Change|{kind:'started';ref:string;run:string}|{kind:'learn';ref:string;keep:boolean};
export type Entry={at:number;by:string;op:string;grant:string;audience:string;purpose:string;event:Event};
export type Item={ref:string;text:string;condition?:string;applicability?:{rule:string;from:number;until:number;known:number;day:number};kind:'standard'|'method'|'shared'|'experience';version:number};
const prefix='team/v1/';

// Root receipts already participate in backup and recovery. Disjoint keys
// are deliberately not UUIDs, so personal operation lookup cannot read them.
export function teamJournal(db:DatabaseSync,w:string){
 function entries():Entry[]{
  return db.prepare("SELECT result_json FROM root_operations WHERE workspace_id=? AND id GLOB 'team/v1/*' ORDER BY rowid")
    .all(w).map(x=>JSON.parse(String(x.result_json)));
 }
 function write(g:TeamGrant,op:string,input:unknown,verify:()=>void,make:()=>Event){
  if(!op||op.length>128)denied();
  const id=prefix+fingerprint([g.actor,op]);
  const hash=fingerprint([g.audience,g.purpose,input]);
  return runTransaction(db,()=>{
   verify();
   const old=db.prepare('SELECT request_digest,result_json FROM root_operations WHERE id=? AND workspace_id=?').get(id,w);
   if(old&&old.request_digest!==hash)denied();
   const row:Entry=old?JSON.parse(String(old.result_json)):{
    at:Date.now(),by:g.actor,op,grant:fingerprint(g),audience:g.audience,purpose:g.purpose,event:make()
   };
   verify();
   if(!old)db.prepare('INSERT INTO root_operations VALUES (?,?,?,?,?,?)')
    .run(id,w,prefix+g.actor,hash,JSON.stringify(row),new Date(row.at).toISOString());
   return row;
  },denied);
 }
 // Use the accepted version's authorized summary segment only. Never
 // bring in reviewer notes, attachments or the owner's assistant index.
 function accepted(s:Selection){
  if(!s.part.trim()||s.part.length>1800)return false;
  return !!db.prepare(`SELECT 1 FROM delivery_versions v
    WHERE v.workspace_id=? AND v.delivery_id=? AND v.version=? AND v.kind='final'
    AND instr(v.summary,?)>0 AND (SELECT decision FROM delivery_reviews r
     WHERE r.workspace_id=v.workspace_id AND r.delivery_id=v.delivery_id AND r.version=v.version
     ORDER BY r.task_revision DESC LIMIT 1)='accepted'
    AND NOT EXISTS(SELECT 1 FROM delivery_versions n WHERE n.workspace_id=v.workspace_id
     AND (n.delivery_id=v.delivery_id AND n.version>v.version
      OR n.replaces_id=v.delivery_id AND n.replaces_version=v.version))`).get(w,s.delivery,s.version,s.part);
 }
 function method(record:string,version:number,owner:string){
  const row=db.prepare(`SELECT detail FROM case_record_versions r WHERE r.workspace_id=? AND r.record_id=?
    AND r.version=? AND r.state='active' AND r.actor_id=? AND NOT EXISTS
    (SELECT 1 FROM case_record_versions n WHERE n.workspace_id=r.workspace_id AND n.record_id=r.record_id AND n.version>r.version)`)
    .get(w,record,version,owner);
  return typeof row?.detail==='string'?row.detail:undefined;
 }
 return {entries,write,accepted,method,standard:standardSource(db,w)};
}
export type Journal=ReturnType<typeof teamJournal>&{copies?:ReturnType<typeof import('./team-copies.ts').teamCopies>};
export function member(j:Journal,w:string,generation:()=>string|null,authority:TeamAuthority,key:object){
 const original=authority.resolve(key)??denied();
 const g=structuredClone(original);
 const stamp=fingerprint(g);
 function check(){
  if(g.workspace!==w||generation()!==g.generation||g.generation&&!authority.reconciled?.(key,g.generation)||!g.actor||!g.epoch||!g.issuer||!g.audience||!g.purpose||
   !Number.isFinite(g.until)||Date.now()>=g.until||authority.resolve(key)!==original||fingerprint(original)!==stamp)denied();
 }
 check();
 const rules=standards(j,g,authority,key,check);
 const shares=contributions(j,g,authority,key,check);
 const run=randomUUID();
 function items(action:'read'|'discover'|'process'|'learn',retry=true):Item[]{
  const started=Date.now();
  check();
  const needs:Right[]=action==='learn'?['discover','use','process','retain','learn']:
   action==='process'?['discover','use','process']:action==='read'?['read']:['discover','use'];
  if(g.excluded||!needs.every(x=>g.rights.includes(x)))return [];
  const result=new Map<string,Item>();
  const events=j.entries().filter(e=>e.audience===g.audience&&e.purpose===g.purpose);
  for(const s of g.sources){
   if(!needs.every(x=>s.rights.includes(x))||!j.accepted(s))continue;
   const ref=fingerprint([w,g.audience,g.purpose,s.delivery,s.version,s.part]);
   const learned=events.find(e=>e.event.kind==='learn'&&e.event.ref===ref);
   if(action==='learn'&&(learned||events.some(e=>e.event.kind==='started'&&e.event.ref===ref&&e.event.run!==run)))continue;
   result.set(ref,{ref,text:s.part,version:s.version,kind:learned?.event.kind==='learn'&&learned.event.keep&&action!=='read'?'experience':'shared'});
  }
  if(action!=='learn')shares.collect(events,result,needs);
  if(action!=='learn')rules.collect(events,result,action==='process');
  const rows=Array.from(result.values()).sort((a,b)=>Number(b.kind==='standard')-Number(a.kind==='standard')||a.ref.localeCompare(b.ref));
  check();
  // An earlier row or an upstream can expire while checking another row.
  // Rebuild once so independent alternatives survive. Never return a torn page.
  const now=Date.now();
  if(now<started)denied();
  if(events.some(({event:e})=>(e.kind==='copy'||e.kind==='share')&&e.terms.until>started&&e.terms.until<=now)){
   if(!retry)denied();
   return items(action,false);
  }
  return rows;
 }
 function begin(item:Item,verify:()=>void){
  const event={kind:'started' as const,ref:item.ref,run};
  j.write(g,'started/'+item.ref,event,verify,()=>event);
 }
 function learn(item:Item,keep:boolean,verify:()=>void){
  const event={kind:'learn' as const,ref:item.ref,keep};
  j.write(g,'learn/'+item.ref,event,verify,()=>event);
 }
 function projection(rows:Item[]){
  check();
  return rows.filter(r=>authority.project?.(key,r.ref)===true);
 }
 return {projection,actions:{...shares.actions,publish:rules.publish},items,begin,learn,check,processor:g.processor};
}
