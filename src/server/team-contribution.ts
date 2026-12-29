import {uuid} from '../shared/cloud-knowledge.ts';
import {randomUUID} from 'node:crypto';
import type {TeamGrant,TeamAuthority,Journal,Item,Right,Entry} from './team.ts';
import {denied,fingerprint} from './team.ts';

export type Contribution={
 op:string;record:string;version:number;text:string;condition:string;
 mode:'license'|'snapshot';basis:string;audience:string;purpose:string;
 recipients:string[]|'team';until:number;rights:Right[];
 // Each alternative must support the entire selected part on its own.
 supports?:string[][];
 // End of local retention. No off-device copy, exact offline destruction
 // deadline, automatic onward distribution or fallback to a private draft.
 retention?:{scope:'local-online';until:number};
};
type Shared={kind:'share';ref:string;terms:Omit<Contribution,'text'>;digest:string;proof:string;snapshot?:string};
type Copy={kind:'copy';ref:string;end:number;digest:string;proof:string;
 terms:Pick<Contribution,'mode'|'op'|'version'|'rights'|'recipients'|'until'|'supports'>};
export type Change=Shared|Copy|{kind:'withdraw';ref:string};

export function copyBody(j:Journal,event:Copy){
 if(event.terms.until<=Date.now()||event.end<=Date.now())return;
 const raw=j.copies?.read(event.ref,event.end);
 if(!raw||fingerprint(raw)!==event.digest)return;
 const [text,condition]=JSON.parse(raw) as [string,string];
 return {text,condition};
}

export function contributions(j:Journal,g:TeamGrant,authority:TeamAuthority,key:object,check:()=>void){
 function scope(){
  check();
  if(g.excluded||!g.rights.includes('contribute'))denied();
 }
 function history(){return j.entries().filter(x=>x.audience===g.audience&&x.purpose===g.purpose);}
 function gone(events:Entry[],ref:string){
  return events.some(x=>x.event.kind==='withdraw'&&x.event.ref===ref);
 }
 function contribute(value:Contribution){
  const c=structuredClone(value);
  function verify(){
   scope();
   if(!g.consent||fingerprint(g.consent)!==fingerprint(c)||!c.basis.trim()||!c.condition.trim()||
    !['license','snapshot'].includes(c.mode)||c.audience!==g.audience||c.purpose!==g.purpose||
    !Number.isFinite(c.until)||c.until<=Date.now()||!c.text.trim()||c.text.length>1800||
    !(c.recipients==='team'||Array.isArray(c.recipients)&&c.recipients.length>0&&c.recipients.every(Boolean))||
    c.rights.some(x=>!['read','discover','use','process','formal'].includes(x))||
    c.supports?.some(group=>!group.length)||!authority.clear?.(key,c.op,'submit',{owner:g.actor,terms:fingerprint(c),visible:[]}))denied();
  }
  const agreement=c.retention;
  const body=JSON.stringify([c.text,c.condition]);
  if(c.mode==='snapshot'){
   if(!j.copies||!agreement||Object.keys(agreement).some(k=>k!=='scope'&&k!=='until')||agreement.scope!=='local-online'||!Number.isSafeInteger(agreement.until)||
    !Number.isSafeInteger(c.until)||agreement.until<c.until||!uuid(c.op)||Buffer.byteLength(body)>32768||
    c.supports?.some(group=>group.some(ref=>!uuid(ref)&&!/^[0-9a-f]{64}$/.test(ref))))denied();
  }else if(agreement)denied();
  let created:string|undefined;
  let row:Entry;
  try{
   row=j.write(g,c.op,{share:c},verify,()=>{
    if(j.method(c.record,c.version,g.actor)!==c.text)denied();
    const ref=randomUUID(),proof=fingerprint(c);
    if(c.mode==='snapshot'){
     const end=agreement!.until;
     const {mode,op,version,rights,until,supports}=c;
     const recipients=c.recipients==='team'?'team':c.recipients.map(id=>fingerprint([ref,id]));
     j.copies!.put(ref,end,body);
     created=ref;
     return {kind:'copy',ref,proof,end,digest:fingerprint(body),
      terms:{mode,op,version,rights,recipients,until,...(supports&&{supports})}};
    }
    const {text,...terms}=c;
    return {kind:'share',ref,terms,proof,digest:fingerprint(text)};
   });
  }catch{
   // Resolve uncertain commits before removing a newly written file.
   if(created&&!j.entries().some(e=>e.event.kind==='copy'&&e.event.ref===created))j.copies!.discard(created,agreement!.until);
   denied();
  }
  if(row.event.kind!=='share'&&row.event.kind!=='copy')denied();
  if(row.event.kind==='copy'&&!copyBody(j,row.event))denied();
  return {op:row.op,at:row.at,ref:row.event.ref,mode:c.mode};
 }
 function manage(action:'view'|'withdraw'){
  check();
  const scope=g.management?.[action];
  if(g.excluded||scope!=='own'&&!Array.isArray(scope))denied();
  return (ref:string)=>scope==='own'||scope.includes(ref);
 }
 function withdraw(op:string,ref:string){
  function verify(){
   if(!manage('withdraw')(ref))denied();
  }
  const row=j.write(g,op,{withdraw:ref},verify,()=>{
   const events=history();
   const target=events.find(x=>x.by===g.actor&&x.event.kind==='share'&&x.event.ref===ref)?.event;
   if(target?.kind!=='share'||target.terms.mode!=='license'||target.terms.until<=Date.now()||gone(events,ref))denied();
   return {kind:'withdraw',ref};
  });
  const view=g.management?.view;
  if(view!=='own'&&!view?.includes(ref))return {op,ref,newUse:'blocked'};
  return {op,at:row.at,ref,newUse:'blocked',projection:'ephemeral',receipt:'retained',external:'unknown'};
 }
 function outbox(){
  const allowed=manage('view');
  const events=history();
  const rows=events.flatMap(({by,event,at})=>{
   if(by!==g.actor||(event.kind!=='share'&&event.kind!=='copy')||!allowed(event.ref))return [];
   const {version,mode,rights,until}=event.terms;
   const {audience,purpose}=g;
   const retention=event.kind==='copy'?{until:event.end,local:j.copies?.status(event.ref,event.end)??'unknown'}:
    mode==='snapshot'?{local:'legacy-inline'}:undefined;
   const revoked=events.find(x=>x.event.kind==='withdraw'&&x.event.ref===event.ref);
   return [{ref:event.ref,at,version,mode,audience,purpose,rights,until,retention,expired:until<=Date.now(),
    withdrawn:!!revoked,withdrawal:revoked&&{op:revoked.op,at:revoked.at}}];
  });
  check();
  return rows;
 }
 function collect(events:Entry[],result:Map<string,Item>,needs:Right[]){
  // Append order prevents cycles and forward references. Re-evaluate the
  // approved delivery, every upstream and the current combination at use.
  for(const {event,by} of events){
   if((event.kind!=='share'&&event.kind!=='copy')||gone(events,event.ref))continue;
   const c=event.terms;
   if(c.until<=Date.now()||c.recipients!=='team'&&!c.recipients.includes(event.kind==='copy'?fingerprint([event.ref,g.actor]):g.actor)||
    !needs.every(r=>c.rights.includes(r))||!authority.clear?.(key,c.op,c.mode,{owner:by,terms:event.proof,visible:[...result.keys()]}))continue;
   if(c.supports&&!c.supports.some(group=>group.length&&group.every(ref=>result.has(ref))))continue;
   if(event.kind==='copy'){
    const body=copyBody(j,event);
    if(body)result.set(event.ref,{ref:event.ref,...body,kind:'method',version:c.version});
    continue;
   }
   if(c.mode==='snapshot'&&!authority.legacyArchive?.(key,c.op,event.proof))continue;
   const text=c.mode==='snapshot'?event.snapshot:j.method(event.terms.record,c.version,by);
   if(!text||fingerprint(text)!==event.digest)continue;
   result.set(event.ref,{ref:event.ref,text,kind:'method',condition:event.terms.condition,version:c.version});
  }
 }
 return {actions:{contribute,withdraw,outbox},collect};
}
