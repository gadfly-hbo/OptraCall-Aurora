import {createHash} from 'node:crypto';
import {restrictedOutcome} from './memory-schema.ts';
import {outcomeFact} from './knowledge-impact.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy} from '../shared/assistant.ts';

// A recorded choice is evidence about that case, never a standing instruction.
// Project the original revision directly. No second copy, generation or implicit
// permission for its attachments. The same check is used at handoff.
const cases=`SELECT v.case_id,v.record_id,v.version,v.fact_at,v.content,v.detail,r.kind,c.name
 FROM case_record_versions v JOIN case_records r ON r.id=v.record_id
 JOIN cases c ON c.id=v.case_id AND c.workspace_id=v.workspace_id
 WHERE v.workspace_id=? AND v.actor_id=? AND v.state='active'
 AND NOT EXISTS(SELECT 1 FROM case_record_versions n WHERE n.workspace_id=v.workspace_id AND n.case_id=v.case_id AND n.record_id=v.record_id AND n.version>v.version)
 AND NOT EXISTS(SELECT 1 FROM case_record_materials m WHERE m.workspace_id=v.workspace_id AND m.case_id=v.case_id AND m.record_id=v.record_id AND m.version=v.version)`;

export function mayRecall(p:Policy){
 return p.state==='active'&&p.discovery&&p.grant?.mode==='workspace'&&p.grant.business&&p.grant.future;
}
function permitted(p:Policy,exclude:readonly string[],id:string,ref:string){
 return mayRecall(p)&&['case:'+id,'focus:'+id,'record:'+ref,'memory:'+id+':'+ref]
  .every(key=>!p.limits[key]&&!p.grant?.excluded?.includes(key)&&!exclude.includes(key));
}
function personal(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,exclude:readonly string[]){
 const [kind,taskId,record,v]=source.split(':');
 const text=p.experiences?.[source]?.text;
 if(!mayRecall(p)||!p.grant?.knowledge||(kind!=='self'&&kind!=='delivery')||!taskId||!record||
    !text?.trim()||text.length>3000)return;
 const fact=outcomeFact(db,w,actor,{kind,taskId,record,version:Number(v)});
 // A composite legacy note cannot safely express the rights of its attachments.
 if(!fact||fact.inputs.length||restrictedOutcome(db,w,actor,{kind,taskId,record,version:Number(v)}))return;
 const fingerprint=createHash('sha256').update(JSON.stringify([source,text])).digest('hex');
 const key='memory:personal:'+source+':'+fingerprint;
 if([key,kind+':'+record+':'+v,'task:'+taskId,fact.parent,fact.parent.replace('case:','focus:')]
   .some(x=>x&&(exclude.includes(x)||p.grant?.excluded?.includes(x)||p.limits[x])))return;
 return {key,text,title:'本人经验 · 成果 v'+v,link:'/tasks/'+taskId};
}
export function currentCaseMemory(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]=[]){
 if(key.startsWith('memory:personal:'))return personal(db,w,actor,p,key.split(':').slice(2,-1).join(':'),exclude)?.key===key;
 const [prefix,id,record,version,...extra]=key.split(':');
 return prefix==='memory'&&!!id&&!!record&&!!version&&!extra.length&&permitted(p,exclude,id,record+':'+version)&&
  !!db.prepare(cases+' AND v.case_id=? AND v.record_id=? AND v.version=?').get(w,actor,id,record,version);
}
export function relatedDecisions(db:DatabaseSync,w:string,actor:string,p:Policy,query:string,skip:string,exclude:readonly string[]){
 const results:{key:string;title:string;link:string;text:string;score:number}[]=[];
 if(!mayRecall(p))return results;
 const terms=new Set([...query.toLowerCase().matchAll(/(?=(\p{Script=Han}{2}))|[a-z0-9]{3,}/gu)].map(m=>m[1]??m[0]));
 if(!terms.size)return results;
 for(const [source,x] of Object.entries(p.experiences??{})){
  const score=[...terms].filter(term=>x.text.toLowerCase().includes(term)).length;
  if(!score)continue;
  const saved=personal(db,w,actor,p,source,exclude);
  if(saved)results.push({...saved,score});
 }
 results.sort((a,b)=>b.score-a.score);
 results.splice(3);
 for(const row of db.prepare(cases+' AND v.case_id<>? ORDER BY v.recorded_at DESC').iterate(w,actor,skip)){
  const id=String(row.case_id),ref=row.record_id+':'+row.version;
  if(!permitted(p,exclude,id,ref))continue;
  const body=String(row.content);
  if(body.length+String(row.detail).length>3000)continue;
  const hay=(row.name+' '+body).toLowerCase();
  const score=[...terms].filter(x=>hay.includes(x)).length;
  if(!score)continue;
  results.push({key:'memory:'+id+':'+ref,title:'历史个案 · '+row.name+' · v'+row.version,score,
   link:'/cases/'+id+'?caseRecord='+row.record_id+'&version='+row.version,
   text:JSON.stringify({kind:row.kind,at:row.fact_at,observation:body,context:row.detail})});
  results.sort((a,b)=>b.score-a.score);
  if(results.length>3)results.pop();
 }
 return results;
}
