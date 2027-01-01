import {authorized,nextWindow,watermark,type Work} from './memory-work.ts';
import {materialSourceKey} from './assistant-source-key.ts';
import {commitInsights} from './business-memory.ts';
import {originOf,outcomeRight,outcomeKeys} from './memory-outcomes.ts';
import {annualScope,restorable,readInsights,selectInsight} from './case-insights.ts';
import {caseChanges,memoryImpact,memoryChanges,independentText} from './memory-impact.ts';
import {restrictedOutcome} from './memory-schema.ts';
import {recordAsOf,namedDelivery,canRetell,dependenciesCurrent,currentCaseMemory,exploreMemory,relatedDecisions,recalledRecord} from './case-memory.ts';
import {savedExperience} from './legacy-experience.ts';
import {confirmedMethod,availableOutcomes,methodImpact,outcomeFact} from './knowledge-impact.ts';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import {queryKnowledgeDirectory} from './knowledge-query.ts';
import {parseKnowledgeQuery} from '../shared/knowledge-input.ts';
import {isDeepStrictEqual} from 'node:util';
import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy,PolicyChange,Usage} from '../shared/assistant.ts';
import {RootCommandError} from './root-commands.ts';
import {runTransaction} from './reliable-operations.ts';

// Bind an omitted selection to its exact source even after switching tasks.
// Store the binding privately. The owner still edits a single exclusion.
type StoredPolicy=Policy&{alerts?:Record<string,{evidence:string;permission:string;state:'open'|'known'|'later'|'resolved'}>;once?:Record<string,string[]>;materialRecords?:Record<string,string>};
function bindRecords(db:DatabaseSync,w:string,actor:string,p:StoredPolicy){
 const grant=p.grant;
 const remaining=new Set(grant?.excluded?.filter(k=>k.startsWith('material:')&&!/^material:[a-f0-9-]{36}:/u.test(k)));
 const bound:Record<string,string>={};
 for(const [key,value] of Object.entries(p.materialRecords??{}))if(remaining.delete(key))bound[key]=value;
 if(remaining.size&&grant?.object.startsWith('task:')){
  const task=grant.object.slice(5);
  const rows=db.prepare(`SELECT m.reference_json FROM brief_version_materials m JOIN brief_documents b
   ON b.workspace_id=m.workspace_id AND b.id=m.document_id WHERE m.workspace_id=? AND b.task_id=?
   UNION ALL SELECT reference_json FROM brief_draft_materials WHERE workspace_id=? AND task_id=? AND actor_id=?`);
  for(const row of rows.iterate(w,task,w,task,actor)){
   const m=JSON.parse(String(row.reference_json)) as import('../shared/material-contracts.ts').MaterialReference;
   const r=m.reference;
   if(r.kind!=='case_record'||r.workspaceId!==w)continue;
   for(const key of [materialSourceKey(m),'material:'+m.key])if(remaining.delete(key))bound[key]='memory:'+r.caseId+':'+r.recordId+':'+r.version;
   if(!remaining.size)break;
  }
 }
 if(Object.keys(bound).length)p.materialRecords=bound;
 else delete p.materialRecords;
}
function storedPolicy(db:DatabaseSync,w:string,actor:string):StoredPolicy{
 const row=db.prepare('SELECT settings FROM assistant_preferences WHERE workspace_id=? AND actor_id=?').get(w,actor);
 const p:StoredPolicy=row?JSON.parse(String(row.settings)):{revision:0,epoch:0,state:'off',tips:true,auto:false,discovery:true,notes:{},limits:{}};
 if(!p.materialRecords)bindRecords(db,w,actor,p);
 return p;
}
function preferences(p:StoredPolicy):Policy{
 const {materialRecords:_private,once:_once,alerts:_alerts,...visible}=p;
 return visible;
}
export function readPolicy(db:DatabaseSync,w:string,actor:string):Policy{
 const p=storedPolicy(db,w,actor);
 if(p.grant&&p.materialRecords)p.grant.excluded=[...new Set([...p.grant.excluded??[],...Object.values(p.materialRecords)])];
 return preferences(p);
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
 function ownerMemories(includeStopped=false,details=false):import('../shared/assistant.ts').OwnerMemory[]{
  const p=read();
  if(!p.grant)return [];
  return readInsights(db,w,actor,{...p,state:'active',discovery:true},'','',[],undefined,false,undefined,Infinity,includeStopped?'all':'active').map(hit=>{
   const item=JSON.parse(hit.text);
   const limited=item.kind==='agreement'&&!annualScope(item.quote);
   const outcome=originOf(String(item.source));
   const source=String(item.source).split('@')[0]!.split(':');
   const direct=source.length===4&&source[0]==='memory'&&source[1]!=='insight';
   const link=outcome?hit.link+(outcome.kind==='self'?'?completion='+outcome.record:
    '?tab=delivery&delivery='+outcome.record+'&version='+outcome.version):
    direct?hit.link+'?caseRecord='+source[2]+'&version='+source[3]:hit.link;
   const uses=details&&!hit.stopped?memoryImpact(db,w,actor,p,hit.key,[]).flatMap(r=>{
    if(!r.version||p.limits['brief:'+r.id+':'+r.version]||p.grant?.excluded?.includes('brief:'+r.id+':'+r.version))return [];
    const task=db.prepare('SELECT name FROM tasks WHERE workspace_id=? AND creator_id=? AND id=?').get(w,actor,r.id);
    return task?[{title:task.name+' · 说明书 v'+r.version,link:'/tasks/'+r.id+'?tab=brief&version='+r.version}]:[];
   }):[];
   const detail=details?{title:hit.title,text:item.inference?.method??item.quote,quote:item.quote,
    boundary:item.inference?.boundary??item.condition??'',kind:item.inference?'inference':item.kind,at:hit.recorded!,link,
    ...(direct?{version:Number(source[3])}:outcome?{version:outcome.version}:{}),uses}:undefined;
   return {key:hit.key,...(limited?{limited:true}:{}),...(detail?{detail}:{}),...(hit.stopped?{stopped:true}:{}),name:(hit.stopped?'已停用 · ':'')+hit.title+' · '+(item.inference?.method??item.quote),qualification:item.ownerCorrection??''};
  });
 }
 function save(revision:number,x:PolicyChange,processor:string,object='',keys:string[]=[],previousTurn?:string){
  return runTransaction(db,()=>{
   scope(w);
   const p=storedPolicy(db,w,actor),at=new Date().toISOString();
   let sameScope=false;
   if(revision!==p.revision)throw new RootCommandError('REVISION_CONFLICT');
   switch(x.type){
    case 'riskResponse':{
     if(!['known','later','resolved'].includes(x.state)||!processor||p.grant?.processor!==processor)invalid();
     const alert=p.alerts?.[x.stamp];
     if(!alert||!openRisks(db,w,actor,x.task).some(r=>r.stamp===x.stamp))invalid();
     alert.state=x.state;
     break;
    }
    case 'omitOnce':{
     if(typeof x.omit!=='boolean'||!processor||p.grant?.processor!==processor||p.state!=='active'||!p.grant.memory||
      !ownerMemories().some(r=>r.key===x.key))invalid();
     const queued=new Set(p.once?.[x.task]??[]);
     if(x.omit)queued.add(x.key);else queued.delete(x.key);
     (p.once??={})[x.task]=[...queued];
     break;
    }
    case 'memory':{
     const {action,key,qualification}=x;
     if(action==='delete'?!['block','allow'].includes(x.relearn??''):x.relearn!==undefined)invalid();
     if(!['correct','stop','restore','delete'].includes(action)||typeof qualification!=='string'||qualification.length>800||
        (action!=='correct'?qualification!=='':!qualification.trim()))invalid();
     const old=ownerMemories(true).find(item=>item.key===key);
     if(!old||action!=='delete'&&(old.limited||!!old.stopped!==(action==='restore'))||action==='correct'&&qualification.trim()===old.qualification)throw new RootCommandError('REVISION_CONFLICT');
     const id=randomUUID();
     commitInsights(db,w,owner,id,{epoch:p.epoch,items:new Map(),changes:new Map([[key,{key,action,qualification:qualification.trim(),...(x.relearn==='allow'?{relearn:'allow' as const}:{})}]])},
      [],code=>{throw new RootCommandError(code)},true);
     if(action==='delete'){
      const [,,entry,version]=key.split(':');
      if(!db.prepare(`SELECT 1 FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=? AND version=? AND json_extract(data,'$.blocked')='delete'`).get(w,actor,entry!,Number(version)+1))throw new RootCommandError('REVISION_CONFLICT');
     }else if(!controlReceipt(id))throw new RootCommandError('REVISION_CONFLICT');
     // An owner edit advances the same insight. It does not cancel a pending omission.
     if(action==='correct'&&p.once){
      const [,,entry,version]=key.split(':');
      const next='memory:insight:'+entry+':'+(Number(version)+1);
      for(const pending of Object.values(p.once)){
       const at=pending.indexOf(key);
       if(at!==-1)pending[at]=next;
      }
     }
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
    case 'endContinuity':delete p.continuity;break;
    case 'learningPause':{
     if(!p.continuity?.monthly||typeof x.value!=='boolean'||!x.value&&!authorized(p,processor))invalid();
     p.continuity.paused=x.value;break;
    }
    case 'continuity':{
     if(x.monthly!==undefined&&(!Number.isSafeInteger(x.monthly)||x.monthly<1||!x.workspace||x.requests!==0||x.keepBudget))invalid();
     if(!processor||x.risk!==undefined&&typeof x.risk!=='boolean'||x.review!==undefined&&typeof x.review!=='boolean'||typeof x.assist!=='boolean'||typeof x.workspace!=='boolean'||!Number.isSafeInteger(x.requests)||
        x.requests<0||x.requests>1000||!x.monthly&&!x.requests&&!x.assist&&!x.review||!Number.isSafeInteger(x.modelRevision))invalid();
     // The first opt-in explicitly covers future workspace business and private memory.
     // Never replace a narrower, paused or processor-bound grant.
     if(!p.grant&&x.workspace&&p.state==='off'){
      p.grant={mode:'workspace',business:true,knowledge:false,memory:true,future:true,keys:[],object:'workspace:'+w,
       operation:randomUUID(),at,processor,excluded:[],source:'attached'};
      p.state='active';
     }
     const g=p.grant;
     if(p.state!=='active'||!p.discovery||!g?.memory||g.mode!=='workspace'||!g.business||!g.future||g.processor!==processor)invalid();
     const old=authorized(p,processor);
     if(x.keepBudget!==undefined&&(typeof x.keepBudget!=='boolean'||x.keepBudget&&!old))invalid();
     // An unanswered request stays charged. Do not replay its window on a new limit.
     p.continuity={processor,...(x.monthly?{monthly:x.monthly,paused:!!old?.paused}:{}),...(x.risk?{risk:true}:{}),...(x.review?{review:true}:{}),requests:x.keepBudget?old!.requests:x.requests,assist:x.assist,id:randomUUID(),grant:g.operation,
      position:{...watermark(db,w,actor),...(old?.pendingTo??old?.position)}};
     break;
    }
    case 'grant':{
     delete p.continuity;
     const prior=p.grant,records=p.materialRecords;
     const g=x.grant;
     if(!processor||!g||!['case','work','workspace','custom','once'].includes(g.mode)||
       ![g.future,g.knowledge,g.business].every(b=>typeof b==='boolean')||
       typeof x.operation!=='string'||!/^[-a-f0-9]{36}$/u.test(x.operation)||!object)invalid();
     if(g.source!==undefined&&!['attached','space'].includes(g.source)||g.excluded!==undefined&&
      (!Array.isArray(g.excluded)||g.excluded.length>256||g.excluded.some(k=>typeof k!=='string'||k.length>2000)))invalid();
     p.grant={...(g.memory===true&&g.mode==='workspace'&&g.future&&g.business?{memory:true}:{}),mode:g.mode,source:g.source??'attached',excluded:g.excluded??[],
      ...(g.mode==='case'?{caseId:g.caseId!,excerpt:g.excerpt!}:{}),future:!['once','case'].includes(g.mode)&&g.future,knowledge:g.knowledge,business:g.business,
      object,processor,at,operation:x.operation,keys:g.future&&!['once','case'].includes(g.mode)?[]:keys};
     bindRecords(db,w,actor,p);
     // Only the receipt of a completed turn may be rotated. The Host
     // already rechecked the live range, revisions, model and conversation.
     sameScope=!!previousTurn&&object.startsWith('gsa:')&&prior?.mode==='once'&&p.state==='active'&&
      previousTurn===prior.operation&&previousTurn!==x.operation&&isDeepStrictEqual(records,p.materialRecords)&&
      isDeepStrictEqual({...prior,at,operation:x.operation},p.grant);
     p.state='active';break;
    }
    case 'pause':if(p.state!=='active')invalid();p.state='paused';break;
    case 'resume':if(p.state!=='paused'||!processor||p.grant?.processor!==processor)invalid();p.state='active';break;
    case 'revoke':delete p.alerts;delete p.once;delete p.continuity;delete p.grant;delete p.materialRecords;p.state='revoked';p.auto=false;break;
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
    // A local receipt or a future turn's omission must not revoke other work.
    if(!sameScope&&x.type!=='omitOnce'&&x.type!=='riskResponse')p.epoch++;
    record({at,object:x.type==='limit'?x.key:object,operation:x.type==='grant'?x.operation:'',recipient:'本机',purpose:x.type,
     state:'权限变更',passages:x.type==='memory'?[x.key,x.action]:[JSON.stringify(x)]});
   }
   p.revision++;
   db.prepare('INSERT INTO assistant_preferences VALUES(?,?,?) ON CONFLICT(workspace_id,actor_id) DO UPDATE SET settings=excluded.settings').run(w,actor,JSON.stringify(p));
   return preferences(p);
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
   const p=storedPolicy(db,w,actor),checks=p.checks;
   if(!p.auto||!checks||checks.id!==id||checks.processor!==processor||!processor||
      p.state!=='active'||p.grant?.processor!==processor||!Number.isSafeInteger(checks.requests)||checks.requests<=0)
    throw new RootCommandError('FORBIDDEN');
   checks.requests--;
   db.prepare('UPDATE assistant_preferences SET settings=? WHERE workspace_id=? AND actor_id=?').run(JSON.stringify(p),w,actor);
  },code=>{throw new RootCommandError(code);});
 }
 // Never call nextWork here: it can advance over empty receipt windows.
 // A later successful window can supersede the live pending pointer. Count
 // unresolved request receipts independently of the UI's recent history.
 function learningStatus(processor:string):import('../shared/assistant.ts').LearningStatus{
  const p=read(),c=p.continuity,live=authorized(p,processor);
  const state=!c?'disabled':c.paused||p.state==='paused'?'paused':!live?'changed':
   c.pending&&!c.pendingTo?'blocked':!c.monthly&&!c.requests?'exhausted':'ready';
  const status:import('../shared/assistant.ts').LearningStatus={state,sent:0,pending:0,failed:0,revised:0,processed:false,backlog:'unknown'};
  if(!c)return status;
  status.requests=c.requests;
  status.processed=!!c.last;
  const rows=db.prepare(`WITH events AS (
    SELECT json_extract(payload,'$.requestId') id,json_extract(payload,'$.state') state,json_extract(payload,'$.at') at,
     row_number() OVER (PARTITION BY json_extract(payload,'$.requestId') ORDER BY rowid DESC) n
    FROM assistant_usage WHERE workspace_id=? AND actor_id=? AND json_extract(payload,'$.purpose')='后台学习'
     AND json_extract(payload,'$.grantId')=? AND json_extract(payload,'$.processor')=?)
    SELECT count(*) sent,sum(state='提交待核对') pending,sum(state='服务返回错误') failed,max(at) latest
    FROM events WHERE n=1 AND id IS NOT NULL`).get(w,actor,c.grant,c.processor)!;
  status.sent=Number(rows.sent);status.pending=Math.max(Number(rows.pending),c.pending?1:0);status.failed=Number(rows.failed);
  if(rows.latest)status.lastDispatch=String(rows.latest);
  if(!live||state==='blocked')return status;
  const visible=new Set(ownerMemories().map(x=>x.key));
  const revisions=db.prepare(`SELECT v.id,v.version,v.recorded FROM memory_versions v
    WHERE v.workspace_id=? AND v.actor_id=? AND json_extract(v.data,'$.insight.changedBy') IS NULL
     AND json_extract(v.data,'$.insight.turn') IN (
      SELECT json_extract(payload,'$.operation') FROM assistant_usage WHERE workspace_id=? AND actor_id=?
       AND json_extract(payload,'$.purpose')='后台学习' AND json_extract(payload,'$.grantId')=? AND json_extract(payload,'$.processor')=?)
    ORDER BY v.recorded DESC`).iterate(w,actor,w,actor,c.grant,c.processor);
  for(const row of revisions)if(visible.has('memory:insight:'+row.id+':'+row.version)){
   status.revised++;status.lastRevision??=String(row.recorded);
  }
  if(Object.keys(p.limits).length||p.grant?.excluded?.length)return status;
  const head=watermark(db,w,actor,true),from=c.pendingTo??c.position;
  const newer=Object.entries(from).some(([k,v])=>Number(head[k as keyof typeof head])>v);
  status.backlog=newer?'unprocessed':'caughtUp';
  return status;
 }
 function nextWork(processor:string){
  for(;;){
   const work=nextWindow(db,w,actor,read(),processor);
   if(!work||work.keys.length)return work;
   // An unrelated file receipt advances the local cursor without dispatch.
   handleWork(work,processor,'finish');
  }
 }
 function handleWork(work:Work,processor:string,action:'start'|'reply'|'finish',learning?:import('./case-insights.ts').Learning,status=200,learningSources?:readonly string[]){
  return runTransaction(db,()=>{
   scope(w);
   const p=storedPolicy(db,w,actor);
   // A late transport receipt may settle its own reservation after pause.
   // It does not authorize content, another dispatch or a business commit.
   const c=action==='reply'?p.continuity:authorized(p,processor);
   if(!c||c.id!==work.permission||action!=='reply'&&p.epoch!==work.epoch)invalid();
   if(action==='reply'){
    const prior=db.prepare(`SELECT payload FROM assistant_usage WHERE workspace_id=? AND actor_id=?
     AND json_extract(payload,'$.operation')=? AND json_extract(payload,'$.purpose')='后台学习'
     ORDER BY rowid DESC LIMIT 1`).get(w,actor,work.id);
    const original:Usage|undefined=prior&&JSON.parse(String(prior.payload));
    if(!original||original.state!=='提交待核对'||original.processor!==processor||original.grantId!==c.grant||
       original.epoch!==work.epoch||JSON.stringify(original.sources)!==JSON.stringify(work.keys))invalid();
    record({...original,at:new Date().toISOString(),state:status>=200&&status<300?'确认接收':'服务返回错误'});
    if(c.pending!==work.id)return;
    delete c.pending;delete c.pendingTo;
    db.prepare('UPDATE assistant_preferences SET settings=? WHERE workspace_id=? AND actor_id=?').run(JSON.stringify(p),w,actor);
    return;
   }
   if(c.pending){
    if(c.pending===work.id||!c.pendingTo)invalid();
    // The durable usage entry keeps the unknown outcome. New independent
    // receipts can proceed without claiming that the old request succeeded.
    c.position=c.pendingTo;
    delete c.pending;delete c.pendingTo;
   }
   const check={...c,requests:1};
   delete check.pending;
   const expected=nextWindow(db,w,actor,{...p,continuity:check},processor,work.to);
   if(!expected||work.receipt!==expected.receipt||expected.id!==work.id||JSON.stringify(expected.keys)!==JSON.stringify(work.keys))invalid();
   if(action==='start'){
    if(c.pending||c.paused||!c.monthly&&c.requests<=0||learningSources?.some(k=>!work.keys.includes(k)))invalid();
    c.pending=work.id;c.pendingTo=expected.to;if(!c.monthly)c.requests--;
    record({at:new Date().toISOString(),object:'workspace:'+w,operation:work.id,requestId:randomUUID(),recipient:processor,
     purpose:'后台学习',state:'提交待核对',passages:[],sources:work.keys,...(learningSources?{learningSources}:{}),epoch:p.epoch,grantId:c.grant,processor});
   }else{
    if(c.pending)invalid();
    if(learning){
     if(learning.epoch!==p.epoch||learning.changes.size||[...learning.items.values()].some(x=>!expected.keys.includes(x.source)||x.statement||x.agreement||!!x.review!==!!expected.receipt))invalid();
     commitInsights(db,w,owner,work.id,learning,[],invalid);
     if(learning.risks?.size){
      const live=riskCandidates(db,w,actor,p,work.keys);
      for(const [stamp,evidence] of learning.risks){
       if(!live.some(r=>r.stamp===stamp&&r.reason.includes(evidence))||!evidence.trim()||evidence.length>240)invalid();
       (p.alerts??={})[stamp]={state:'open',evidence,permission:c.grant};
      }
     }
    }
    c.position=expected.to;if(work.keys.length)c.last=work.id;
   }
   db.prepare('UPDATE assistant_preferences SET settings=? WHERE workspace_id=? AND actor_id=?').run(JSON.stringify(p),w,actor);
  },code=>{throw new RootCommandError(code)});
 }
 function storedExperience(origin:Outcome){
  return savedExperience(read(),origin,o=>!!outcomeFact(db,w,actor,o)&&!restrictedOutcome(db,w,actor,o));
 }
 function recall(query:string,skip:string,exclude:string[],task?:string,workingSet=false){return relatedDecisions(db,w,actor,read(),query,skip,exclude,task,workingSet)}
 function currentMemory(key:string,exclude:string[]=[]){return currentCaseMemory(db,w,actor,read(),key,exclude)}
 function discoverable(conversation:string,exclude:readonly string[],offset:number,limit:number){
  const p=read();
  if(!p.grant?.memory||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1)return [];
  return readInsights(db,w,actor,p,'',conversation,exclude,undefined,false,undefined,Math.min(limit,65),false,false,offset);
 }
 function insights(query:string,conversation:string,exclude:readonly string[],directory=false,results=false){
  return readInsights(db,w,actor,read(),query,conversation,exclude,undefined,false,undefined,directory?Number.MAX_SAFE_INTEGER:6,false,results);
 }
 function select(source:string,kind:string,quote:string,condition:string,exclude:readonly string[],body?:string,pending=false){
  return selectInsight(db,w,actor,read(),source,kind,quote,condition,exclude,body,pending);
 }
 function insight(key:string,exclude:readonly string[],results=false,activeOnly=false){
  return readInsights(db,w,actor,read(),'','',exclude,key,false,undefined,1,false,results,activeOnly?0:undefined)[0];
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
 function recalled(key:string,exclude:readonly string[],paged=false){return recalledRecord(db,w,actor,read(),key,exclude,paged)}
 return {
  reviewed(source:string,hash:string){
   // Only commissioned checks that read the whole document and committed an
   // extract can cover this receipt. Acceptance is a separate business fact.
   return !!db.prepare(`SELECT 1 FROM memory_versions WHERE workspace_id=? AND actor_id=?
    AND json_extract(data,'$.insight.commission') IS NOT NULL AND json_extract(data,'$.insight.source')=?
    AND json_extract(data,'$.insight.delivery.hash')=? LIMIT 1`).get(w,actor,source,hash);
  },
  methods(sources:string[],caseId?:string|null){
   const policy=read();
   const hits=[];
   const rows=db.prepare(`SELECT id,version FROM memory_versions WHERE workspace_id=? AND actor_id=?
    AND json_type(data,'$.insight.inference')='object'
    AND (((json_type(data,'$.origin')='object' OR json_extract(data,'$.caseId')=?)
       AND EXISTS (SELECT 1 FROM json_each(data,'$.insight.handoff') h WHERE h.value IN (SELECT value FROM json_each(?))))
     OR json_extract(data,'$.insight.source') IN (SELECT value FROM json_each(?))
     OR (json_extract(data,'$.caseId')=? AND EXISTS(SELECT 1 FROM json_each(data,'$.insight.inference.origins') o
      WHERE o.value IN (SELECT value FROM json_each(?)))))
    ORDER BY rowid DESC`);
   const refs=JSON.stringify(sources);
   const superseded=new Set<string>();
   for(const r of rows.iterate(w,actor,caseId??null,refs,refs,caseId??null,refs)){
    const key='memory:insight:'+r.id+':'+r.version;
    const hit=readInsights(db,w,actor,policy,'','',[],key,false,undefined,1,'all')[0];
    if(!hit?.reusable)continue;
    if(hit.stopped||superseded.has(key)){
     // Stopping an update must not resurface an earlier provisional answer
     // from its own evidence chain. Independent sources stay eligible.
     for(const prior of JSON.parse(hit.text).inference?.bases??[])superseded.add(prior);
     continue;
    }
    hits.push(hit);
    if(hits.length>=6)break;
   }
   return hits;
  },
  learningStatus,nextWork,charge:(work:Work,processor:string,keys?:readonly string[])=>handleWork(work,processor,'start',undefined,200,keys),
  reply:(work:Work,processor:string,status?:number)=>handleWork(work,processor,'reply',undefined,status),
  complete:(work:Work,processor:string,learning?:import('./case-insights.ts').Learning)=>handleWork(work,processor,'finish',learning),
  preferences(){scope(w);return preferences(storedPolicy(db,w,actor));},
  outcomeKeys:(q:string,exclude:readonly string[])=>outcomeKeys(db,w,actor,read(),q,exclude),
  outcomeRight:(key:string,exclude:readonly string[],pending=false)=>outcomeRight(db,w,actor,read(),key,exclude,pending),
  explore:(exclude:readonly string[],start:number)=>exploreMemory(db,w,actor,read(),exclude,start),
  dependenciesCurrent:(key:string,exclude:string[])=>dependenciesCurrent(db,w,actor,key,read(),exclude),
  canRetell:(key:string,origin:string,exclude:readonly string[])=>canRetell(db,w,actor,read(),key,origin,exclude),
  named(key:string){scope(w);return namedDelivery(db,w,actor,read(),key);},
  risks(work:Work){scope(w);return riskCandidates(db,w,actor,storedPolicy(db,w,actor),work.keys);},
  alerts(task:string){scope(w);return openRisks(db,w,actor,task);},
  omissions(id:string){scope(w);return storedPolicy(db,w,actor).once?.[id]??[];},
  claim(id:string,keys:string[]){
   const p=storedPolicy(db,w,actor);
   if(!db.isTransaction||JSON.stringify(p.once?.[id]??[])!==JSON.stringify(keys))invalid();
   if(keys.length&&p.once){
    delete p.once[id];
    db.prepare('UPDATE assistant_preferences SET settings=? WHERE workspace_id=? AND actor_id=?').run(JSON.stringify(p),w,actor);
   }
  },
  caseChanges:(id:string,exclude:readonly string[])=>caseChanges(db,w,actor,read(),id,exclude),
  ownerMemories,changes:(exclude:readonly string[]=[],task?:string)=>memoryChanges(db,w,actor,read(),exclude,task).map(({origin,...c})=>c),insight,insights,discoverable,select,recall,recalled,
  asOf:(key:string,at:string,exclude:readonly string[])=>recordAsOf(db,w,actor,read(),key,at,exclude),focus,restoreKey,uniqueSubject,controlReceipt,currentMemory,storedExperience,memoryImpact:(source:string,exclude:string[]=[])=>memoryImpact(db,w,actor,read(),source,exclude),confirmed(o:Outcome){scope(w);return confirmedMethod(db,w,actor,o);},outcomes(){scope(w);return availableOutcomes(db,w,actor);},fact(o:Outcome){scope(w);return outcomeFact(db,w,actor,o);},
  impact(ids:string[]){return methodImpact(db,w,actor,ids,read().limits);},read,save,record,history,assets,dependencies,consume};
}

// A withdrawal is protected synchronously. A personal notice is a separate,
// optional projection, never a permission to resend the withdrawn content.
function riskCandidates(db:DatabaseSync,w:string,actor:string,p:StoredPolicy,keys?:string[],task?:string){
 const c=p.continuity;
 if(!c?.risk||!p.tips||!authorized(p,c.processor))return [];
 const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
 const due=tomorrow.toLocaleDateString('sv-SE');
 return memoryChanges(db,w,actor,p,[],task,true).flatMap(change=>{
  if(!change.origin||change.state==='replaced'||keys&&p.alerts?.[change.stamp])return [];
  let source=change.origin;
  if(source.startsWith('memory:insight:')){
   const [,,id,n]=source.split(':');
   source=String(db.prepare("SELECT json_extract(data,'$.insight.source') k FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=? AND version=?").get(w,actor,id!,n!)?.k??'');
  }
  const [,parent,id]=source.split(':');
  if(!parent||!id)return [];
  const row=db.prepare(`SELECT version,change_reason FROM case_record_versions WHERE workspace_id=? AND actor_id=?
   AND case_id=? AND record_id=? AND recorded_at=? ORDER BY version DESC LIMIT 1`).get(w,actor,parent,id,change.at);
  if(!row?.change_reason||keys&&!keys.includes(['memory',parent,id,row.version].join(':')))return [];
  const t=db.prepare(`SELECT name,due_date FROM tasks WHERE workspace_id=? AND creator_id=? AND id=? AND status NOT IN ('done','terminated')
   AND due_date<=? AND (owner_json IS NULL OR (json_extract(owner_json,'$.kind')='local' AND json_extract(owner_json,'$.id')=?))`).get(w,actor,change.id,due,actor);
  if(!t)return [];
  return [{stamp:change.stamp,id:change.id,at:change.at,task:String(t.name),due:String(t.due_date),reason:String(row.change_reason).slice(0,600)}];
 });
}
export function openRisks(db:DatabaseSync,w:string,actor:string,task?:string){
 const p=storedPolicy(db,w,actor);
 if(!p.alerts)return [];
 return riskCandidates(db,w,actor,p,undefined,task).flatMap(({id,stamp,at,reason})=>{
  const alert=p.alerts?.[stamp];
  return alert?.state==='open'&&alert.permission===p.grant?.operation&&reason.includes(alert.evidence)?
   [{id,stamp,at,evidence:alert.evidence}]:[];
 });
}
