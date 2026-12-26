import {commitInsights} from './business-memory.ts';
import {outcomeRight,outcomeKeys} from './memory-outcomes.ts';
import {restorable,readInsights,selectInsight} from './case-insights.ts';
import {memoryImpact,memoryChanges,independentText} from './memory-impact.ts';
import {restrictedOutcome} from './memory-schema.ts';
import {currentCaseMemory,exploreMemory,relatedDecisions,recalledRecord} from './case-memory.ts';
import {savedExperience} from './legacy-experience.ts';
import {confirmedMethod,availableOutcomes,methodImpact,outcomeFact} from './knowledge-impact.ts';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import {queryKnowledgeDirectory} from './knowledge-query.ts';
import {parseKnowledgeQuery} from '../shared/knowledge-input.ts';
import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy,PolicyChange,Usage} from '../shared/assistant.ts';
import {RootCommandError} from './root-commands.ts';
import {runTransaction} from './reliable-operations.ts';

export function readPolicy(db:DatabaseSync,w:string,actor:string):Policy{
 const row=db.prepare('SELECT settings FROM assistant_preferences WHERE workspace_id=? AND actor_id=?').get(w,actor);
 return row?JSON.parse(String(row.settings)):{revision:0,epoch:0,state:'off',tips:true,auto:false,discovery:true,notes:{},limits:{}};
}
export function adoptedSources(db:DatabaseSync,w:string,actor:string,id:string,body?:string){
 const rows=db.prepare(`SELECT k.value, CASE WHEN k.value LIKE 'memory:%' AND
   EXISTS(SELECT 1 FROM json_each(a.payload,'$.background') b WHERE b.value=k.value)
   THEN substr(json_extract(r.result_json,'$.draft.body'),1+coalesce(json_extract(a.payload,'$.priorCharacters'),0)) END original
  FROM assistant_usage a JOIN json_each(a.payload,'$.sources') k
  LEFT JOIN root_operations r ON r.workspace_id=a.workspace_id AND r.actor_id=a.actor_id
   AND r.id=json_extract(a.payload,'$.operation') AND json_extract(r.result_json,'$.taskId')=?
   AND json_extract(r.result_json,'$.contract')='aurora.brief-draft-mutation/1'
  WHERE a.workspace_id=? AND a.actor_id=? AND json_extract(a.payload,'$.state')='本人稿采用'
   AND json_extract(a.payload,'$.object')=?`).iterate(id,w,actor,'task:'+id);
 const result=new Set<string>();
 for(const row of rows)if(body===undefined||!independentText(row.original,body))result.add(String(row.value));
 return [...result];
}
export function internalDraft(db:DatabaseSync,w:string,actor:string,id:string){
 return !!db.prepare("SELECT 1 FROM assistant_usage WHERE workspace_id=? AND actor_id=? AND json_extract(payload,'$.object')=? AND json_extract(payload,'$.exception')=1 LIMIT 1").get(w,actor,'task:'+id);
}
function invalid():never{throw new RootCommandError('INVALID_INPUT');}
export function assistantPolicy(db:DatabaseSync,w:string,actor:string,scope:(w:string)=>void,owner:import('../shared/root-contracts.ts').LocalActor){
 function read(){scope(w);return readPolicy(db,w,actor);}
 function record(entry:Usage){
  scope(w);
  db.prepare('INSERT INTO assistant_usage VALUES(?,?,?,?)').run(randomUUID(),w,actor,JSON.stringify(entry));
 }
 function history():Usage[]{
  scope(w);
  return db.prepare('SELECT payload FROM assistant_usage WHERE workspace_id=? AND actor_id=? ORDER BY rowid DESC LIMIT 100').all(w,actor).map(x=>JSON.parse(String(x.payload)));
 }
 // Private settings only. No changed grant is stored or passed to tools.
 function ownerMemories(includeStopped=false):import('../shared/assistant.ts').OwnerMemory[]{
  const p=read();
  if(!p.grant)return [];
  return readInsights(db,w,actor,{...p,state:'active',discovery:true},'','',[],undefined,false,undefined,Infinity,includeStopped?'all':'active').map(hit=>{
   const item=JSON.parse(hit.text);
   return {key:hit.key,...(hit.stopped?{stopped:true}:{}),name:(hit.stopped?'已停用 · ':'')+hit.title+' · '+(item.inference?.method??item.quote),qualification:item.ownerCorrection??''};
  });
 }
 function save(revision:number,x:PolicyChange,processor:string,object='',keys:string[]=[]){
  return runTransaction(db,()=>{
   const p=read(),at=new Date().toISOString();
   if(revision!==p.revision)throw new RootCommandError('REVISION_CONFLICT');
   switch(x.type){
    case 'memory':{
     const {action,key,qualification}=x;
     if(!['correct','stop','restore'].includes(action)||typeof qualification!=='string'||qualification.length>800||
        (action!=='correct'?qualification!=='':!qualification.trim()))invalid();
     const old=ownerMemories(true).find(item=>item.key===key);
     if(!old||!!old.stopped!==(action==='restore')||action==='correct'&&qualification.trim()===old.qualification)throw new RootCommandError('REVISION_CONFLICT');
     const id=randomUUID();
     commitInsights(db,w,owner,id,{epoch:p.epoch,items:new Map(),changes:new Map([[key,{key,action,qualification:qualification.trim()}]])},
      [],code=>{throw new RootCommandError(code)},true);
     if(!controlReceipt(id))throw new RootCommandError('REVISION_CONFLICT');
     break;
    }
    case 'declineFormal':{
     if(!x.origin||!outcomeFact(db,w,actor,x.origin)||restrictedOutcome(db,w,actor,x.origin))invalid();
     const key=outcomeKey(x.origin),entries=p.experiences??={};
     entries[key]={...entries[key]??{text:'',ignored:false},declinedFormal:true};
     break;
    }
    case 'experience':
     if(!x.origin||typeof x.text!=='string'||x.text.length>100000||typeof x.ignored!=='boolean'||!outcomeFact(db,w,actor,x.origin)||restrictedOutcome(db,w,actor,x.origin))invalid();
     (p.experiences??={})[outcomeKey(x.origin)]={...p.experiences?.[outcomeKey(x.origin)],text:x.text,ignored:x.ignored};break;
    case 'note':
     if(typeof x.text!=='string'||x.text.length>5000)invalid();
     p.notes[x.task]=x.text;break;
    case 'limit':{
     const m=x.limit;
     if(!m||!['inherit','current','local'].includes(m.mode)||typeof m.outbound!=='boolean')invalid();
     if(m.mode==='inherit'&&!m.outbound)delete p.limits[x.key];
     else p.limits[x.key]={mode:m.mode,outbound:m.outbound};
     break;
    }
    case 'grant':{
     const g=x.grant;
     if(!processor||!g||!['case','work','workspace','custom','once'].includes(g.mode)||
       ![g.future,g.knowledge,g.business].every(b=>typeof b==='boolean')||
       typeof x.operation!=='string'||!/^[-a-f0-9]{36}$/u.test(x.operation)||!object)invalid();
     if(g.source!==undefined&&!['attached','space'].includes(g.source)||g.excluded!==undefined&&
      (!Array.isArray(g.excluded)||g.excluded.length>256||g.excluded.some(k=>typeof k!=='string'||k.length>2000)))invalid();
     p.grant={...(g.memory===true&&g.mode==='workspace'&&g.future&&g.business?{memory:true}:{}),mode:g.mode,source:g.source??'attached',excluded:g.excluded??[],
      ...(g.mode==='case'?{caseId:g.caseId!,excerpt:g.excerpt!}:{}),future:!['once','case'].includes(g.mode)&&g.future,knowledge:g.knowledge,business:g.business,
      object,processor,at,operation:x.operation,keys:g.future&&!['once','case'].includes(g.mode)?[]:keys};
     p.state='active';break;
    }
    case 'pause':if(p.state!=='active')invalid();p.state='paused';break;
    case 'resume':if(p.state!=='paused'||!processor||p.grant?.processor!==processor)invalid();p.state='active';break;
    case 'revoke':delete p.grant;p.state='revoked';p.auto=false;break;
    case 'checks':{
     if(![x.first,x.follow,x.draft].every(b=>typeof b==='boolean')||!x.first&&!x.follow||
       !Number.isSafeInteger(x.requests)||x.requests<1||x.requests>1000||!processor)invalid();
     p.checks={first:x.first,follow:x.follow,draft:x.draft,requests:x.requests,processor,id:randomUUID()};
     p.auto=true;
     break;
    }
    case 'auto':case 'tips':case 'discovery':
     if(typeof x.value!=='boolean')invalid();
     p[x.type]=x.value;break;
    default:invalid();
   }
   if(!p.auto)delete p.checks;
   if(!['experience','declineFormal','note','tips','auto','checks'].includes(x.type)){
    p.epoch++;
    record({at,object:x.type==='limit'?x.key:object,operation:x.type==='grant'?x.operation:'',recipient:'本机',purpose:x.type,
     state:'权限变更',passages:x.type==='memory'?[x.key,x.action]:[JSON.stringify(x)]});
   }
   p.revision++;
   db.prepare('INSERT INTO assistant_preferences VALUES(?,?,?) ON CONFLICT(workspace_id,actor_id) DO UPDATE SET settings=excluded.settings').run(w,actor,JSON.stringify(p));
   return p;
  },code=>{throw new RootCommandError(code);});
 }
 function assets(offset:number){
  scope(w);
  const page=queryKnowledgeDirectory(db,w,parseKnowledgeQuery({offset}),actor);
  return {nextOffset:page.nextOffset,items:page.items.map(({id,name,currentVersion,management})=>({id,name,currentVersion,management}))};
 }
 function dependencies(id:string,body?:string){scope(w);return adoptedSources(db,w,actor,id,body);}
 // Reserve each provider request, including tool continuations. Consumption changes
 // the balance only, so closing the switch does not race a settings revision bump.
 function consume(id:string,processor:string){
  runTransaction(db,()=>{
   const p=read(),checks=p.checks;
   if(!p.auto||!checks||checks.id!==id||checks.processor!==processor||!processor||
      p.state!=='active'||p.grant?.processor!==processor||!Number.isSafeInteger(checks.requests)||checks.requests<=0)
    throw new RootCommandError('FORBIDDEN');
   checks.requests--;
   db.prepare('UPDATE assistant_preferences SET settings=? WHERE workspace_id=? AND actor_id=?').run(JSON.stringify(p),w,actor);
  },code=>{throw new RootCommandError(code);});
 }
 function storedExperience(origin:Outcome){
  return savedExperience(read(),origin,o=>!!outcomeFact(db,w,actor,o)&&!restrictedOutcome(db,w,actor,o));
 }
 function recall(query:string,skip:string,exclude:string[],task?:string){return relatedDecisions(db,w,actor,read(),query,skip,exclude,task)}
 function currentMemory(key:string,exclude:string[]=[]){return currentCaseMemory(db,w,actor,read(),key,exclude)}
 function insights(query:string,conversation:string,exclude:readonly string[],directory=false){
  return readInsights(db,w,actor,read(),query,conversation,exclude,undefined,false,undefined,directory?Number.MAX_SAFE_INTEGER:6);
 }
 function select(source:string,kind:string,quote:string,condition:string,exclude:readonly string[],body?:string){
  return selectInsight(db,w,actor,read(),source,kind,quote,condition,exclude,body);
 }
 function insight(key:string,exclude:readonly string[]){
  return readInsights(db,w,actor,read(),'','',exclude,key)[0];
 }
 function uniqueSubject(key:string,kind:string,quote:string,exclude:readonly string[]){
  const matches=readInsights(db,w,actor,read(),'', '',exclude,undefined,false,{kind,quote});
  return matches.length===1&&matches[0]?.key===key;
 }
 function focusKey(turn:import('../shared/assistant.ts').Turn|undefined,exclude:readonly string[]){
  if(turn?.state!=='done')return;
  const keys=new Map<string,string>();
  for(const x of turn.sources)if(x.level==='full'&&x.key.startsWith('memory:insight:'))keys.set(x.key.split(':')[2]!,x.key);
  for(const entry of db.prepare(`SELECT id,version FROM memory_versions WHERE workspace_id=? AND actor_id=?
   AND (json_extract(data,'$.insight.turn')=? AND version=1 OR json_extract(data,'$.insight.changedBy')=?) LIMIT 2`)
   .all(w,actor,turn.operationId,turn.operationId))keys.set(String(entry.id),'memory:insight:'+entry.id+':'+entry.version);
  if(keys.size===1)return [...keys.values()][0];
 }
 function focus(turn:import('../shared/assistant.ts').Turn|undefined,exclude:readonly string[]){
  const key=focusKey(turn,exclude);
  return key?insight(key,exclude):undefined;
 }
 function restoreKey(turn:import('../shared/assistant.ts').Turn|undefined,exclude:readonly string[]){
  const key=focusKey(turn,exclude);
  if(key&&restorable(db,w,actor,read(),key,exclude))return key;
 }
 function controlReceipt(turn:string){
  return !!db.prepare("SELECT 1 FROM memory_versions WHERE workspace_id=? AND actor_id=? AND json_extract(data,'$.insight.changedBy')=?").get(w,actor,turn);
 }
 function recalled(key:string,exclude:readonly string[]){return recalledRecord(db,w,actor,read(),key,exclude)}
 return {
  outcomeKeys:(q:string,exclude:readonly string[])=>outcomeKeys(db,w,actor,read(),q,exclude),
  outcomeRight:(key:string,exclude:readonly string[])=>outcomeRight(db,w,actor,read(),key,exclude),
  explore:(exclude:readonly string[],start:number)=>exploreMemory(db,w,actor,read(),exclude,start),
  ownerMemories,changes:(exclude:readonly string[]=[],task?:string)=>memoryChanges(db,w,actor,read(),exclude,task),insight,insights,select,recall,recalled,focus,restoreKey,uniqueSubject,controlReceipt,currentMemory,storedExperience,memoryImpact:(source:string,exclude:string[]=[])=>memoryImpact(db,w,actor,read(),source,exclude),confirmed(o:Outcome){scope(w);return confirmedMethod(db,w,actor,o);},outcomes(){scope(w);return availableOutcomes(db,w,actor);},fact(o:Outcome){scope(w);return outcomeFact(db,w,actor,o);},
  impact(ids:string[]){return methodImpact(db,w,actor,ids,read().limits);},read,save,record,history,assets,dependencies,consume};
}
