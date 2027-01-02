import {privateScope,type discretion} from './gsa-discretion.ts';
import {localBusiness} from './business.ts';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import {memoryDocument} from './memory-document.ts';
import {discoverMemory,discoveryLimit} from './memory-projection.ts';
import type {Learning} from './case-insights.ts';
import {handoffBody} from '../shared/handoff-body.ts';
import type {AssistantAccess} from './assistant-tools.ts';
import {createHash} from 'node:crypto';
import type {Thread,Topic,Source} from '../shared/assistant.ts';
import type {BriefVersion} from '../shared/brief-contracts.ts';
import type {MaterialSnapshot} from '../shared/material-contracts.ts';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {productGuides} from '../shared/product-guides.ts';
import {RootCommandError} from './root-commands.ts';
import {canonical} from './reliable-operations.ts';

import {digest,materialSourceKey} from './assistant-source-key.ts';
export {digest,materialSourceKey};
const idPattern=/^[a-f0-9-]{36}$/u;
function invalid():never{throw new RootCommandError('INVALID_INPUT');}
function positive(n:unknown){return typeof n==='number'&&Number.isSafeInteger(n)&&n>0;}
function validate(t:Topic,w:string){
 if(!t||Object.keys(t).some(k=>!['kind','object','version','part','record','revision'].includes(k))||
    !['workspace','case','task','goal','knowledge'].includes(t.kind)||!positive(t.version)||
    typeof t.object!=='string'||!idPattern.test(t.object)||t.kind==='workspace'&&(t.object!==w||t.version!==1))invalid();
 const allowed=t.kind==='task'?['extract','reflection','check','delivery','handoff','brief','draft','writing']:t.kind==='case'?['strategy','plan','gsa']:t.kind==='workspace'?['personal','goalDraft','compose','portfolio','library','daily','gsa']:t.kind==='knowledge'?['interpret']:[];
 if(t.part!==undefined&&!allowed.includes(t.part))invalid();
 if(['strategy','extract','reflection','check','delivery','handoff','personal','compose','daily'].includes(t.part??'')?typeof t.record!=='string'||!idPattern.test(t.record):t.record!==undefined)invalid();
 if(t.part==='draft'?!positive(t.revision):t.revision!==undefined)invalid();
}
export type ReadSource=Source&{text:string};
// Only the initial optional projection can be absent. Preserve command and
// access failures; verification after a successful read must still fail closed.
export function optionalProgress(read:()=>ReturnType<AssistantAccess['collaboration']['view']>){
 try{return read();}
 catch(error){
  if(error instanceof RootCommandError)throw error;
  return undefined;
 }
}
export function metadata({text:_text,...source}:ReadSource){return source;}
export async function collectSources(api:AssistantAccess,w:string,thread:Thread,turnOmissions?:string[],
 sealed?:{draftId:string;conversation:string;content:{intent:string};keys:ReadonlySet<string>}){
 const {target:t}=thread;
 let {scope}=thread;
 validate(t,w);
 const {object:id,version:v}=t;
 function bind(){
  if(!api.drafts||scope.temporary)invalid();
  let draft;
  try{draft=api.drafts.bound(thread.conversation);}catch{invalid();}
  if(draft.target?t.kind!=='case'||id!==draft.target.caseId||v!==draft.target.version:t.kind!=='workspace')invalid();
  return {...draft,privacy:undefined as ReturnType<typeof discretion>|undefined,read:new Set<string>(),proposal:undefined as {patch:unknown;sources:string[]}|undefined};
 }
 // A sealed discussion is read-only. Never expose it as an editable draft.
 const draft=t.part==='gsa'&&!sealed?bind():undefined;
 if(sealed&&(t.part!=='gsa'||thread.conversation!==sealed.conversation))invalid();
 const gsa=draft??sealed;
 const {workspace}=api.workspaceSettings.read(w);
 const policy=api.assistant.policy.read(),grant=policy.grant;
 const omitted=t.kind==='task'&&t.part!=='check'?turnOmissions??api.assistant.policy.omissions(id):undefined;
 if(omitted?.length)scope={...scope,exclude:[...scope.exclude,...omitted]};
 const temporaryExclusion=/^(?:请|麻烦你?)?(?:帮我)?(?:这次|本次|本轮)(?:先)?(?:别用|不用|不要使用|不要用|排除|不参考|不要参考)/u.test(thread.input.trim());
 // Narrow a unique reference only. Ambiguous requests retain the broad
 // protection. Do not persist the derived exclusion in the owner's grant.
 const instruction=thread.input.trim().replace(/^(?:请|麻烦你?)?(?:帮我)?/u,'');
 const prior=()=>api.assistant.turns(thread.conversation).filter(x=>x.state!=='unknown').at(-1);
 const skip=temporaryExclusion&&/^(?:这次|本次|本轮)(?:先)?(?:别用|不用|不要使用|不要用|排除|不参考|不要参考)这条(?:经验|记忆)(?:[。！!]?|[，,]继续(?:(?!别|不|仅|除)[\p{Script=Han}]){0,12})$/u.test(instruction)?
  api.assistant.policy.focus(prior(),scope.exclude):undefined;
 const skipSource=skip&&JSON.parse(skip.text).source as string|undefined;
 const precise=skip&&skipSource&&/^memory:[a-f0-9-]{36}:[a-f0-9-]{36}:[1-9]\d*$/u.test(skipSource);
 if(precise)scope={...scope,exclude:[...scope.exclude,skip.key,skipSource,'record:'+skipSource.split(':')[2]]};
 const privateTurn=temporaryExclusion||/(?:不要|不许|禁止|严禁|勿|不得|别|不必|不用|无需|不再)[^。！？；\n]*(?:记|保存|保留|学习|留存|存储|存档|记录|入库|沉淀|提炼)|不(?:留|记|存储|存档|保存|学习|保留)|(?:仅|只)(?:供|限|用于|在)?(?:本次|这次|本轮|当前对话)(?:使用|可见|有效)?/u.test(thread.input);
 const writing=t.part==='writing',owner=t.kind+':'+id;
 const extracting=t.part==='extract'||t.part==='reflection',library=t.part==='library';
 if(t.part==='interpret'&&(scope.include.length||scope.temporary)||
    (extracting||library)&&(scope.temporary||scope.include.some(k=>!/^knowledge:[0-9a-f-]{36}:[1-9][0-9]*$/u.test(k))))invalid();
 const origins=new Map<string,import('../shared/knowledge-contracts.ts').Outcome>();
 const checks:Promise<boolean>[]=[];
 const memories:string[]=[],directRecords:string[]=[];
 const linkedMethods=new Set<string>(),selectedRecords=new Set<string>();
 let parentKey='',parentRevision:number|undefined;
 let checkRevision:number|undefined,acceptedResponseKey:string|undefined;
 let writingVersion:string|undefined,impactText:string|undefined;
 const checkInputs=new Set<string>();
 const local=(key:string)=>policy.limits[key]?.mode==='local';
 const allowed:ReadSource[]=[],catalog:Source[]=[];
 let title=workspace.name,stale=false,baseline:unknown=null;
 let reviewedBaseline:string|undefined,mirrorsSaved=false;
 const discoveryTasks=new Set<string>();
 const seen=new Set<string>();
 const decisionReferences=new Map<string,string>();
 function restrictedCaseRef(r:{caseId:string;recordId?:string;version:number}){
  const keys=['case:'+r.caseId,'focus:'+r.caseId];
  if(r.recordId){
   const ref=r.recordId+':'+r.version;
   keys.push('record:'+ref,'memory:'+r.caseId+':'+ref);
  }
  return keys.some(k=>scope.exclude.includes(k)||grant?.excluded?.includes(k)||local(k)||policy.limits[k]?.mode==='current'&&r.caseId!==id);
 }
 function add(key:string,title:string,link:string,level:Source['level'],data:unknown,optional=false){
  if(seen.has(key))return;
  seen.add(key);
  const text=typeof data==='string'?data:JSON.stringify(data);
  const source={key,title,link,level,digest:digest([level,text])};
  catalog.push(source);
  if(!scope.exclude.includes(key)&&(!optional||scope.include.includes(key)))allowed.push({...source,text});
 }
 function unavailable(key:string,label:string,e:unknown){
  const level=e instanceof RootCommandError&&e.code==='FORBIDDEN'?'denied':e instanceof RootCommandError&&e.code==='NOT_FOUND'?'missing':'unavailable';
  add(key,label,'',level,'资料不可用，保留准确引用。');
 }
 function attention(caseId?:string){
  if(Object.keys(policy.limits).length||!policy.discovery)return;
  try{
   const h=api.workspaceHub(w);
   // Activity titles and aggregate counts can reveal a restricted asset. Hub rows
   // have no exact grant for that version. Require direct selection instead.
   const omitted=new Set(scope.exclude.map(k=>k.split(':')[1]));
   const pending=h.attention.filter(a=>a.mine&&(!caseId||a.caseId===caseId)&&a.objectKind!=='knowledge'&&
    a.type!=='knowledge'&&!a.source.reference&&!omitted.has(a.objectId)&&!scope.exclude.includes('attention:'+a.id));
   const activity=h.activity.filter(a=>a.objectKind!=='knowledge'&&!omitted.has(a.objectId)&&
    (!caseId||a.objectId===caseId||h.tasks.some(x=>x.caseId===caseId&&x.id===a.objectId)));
   add('summary','本人待处理与近期记录','/mail','summary',{scope:'仅列本轮可用记录',remote:h.remote,
    pending:pending.length,shown:Math.min(pending.length,30)});
   for(const a of pending.slice(0,30))add('attention:'+a.id,a.title,a.path,'metadata',
    {object:a.objectName,reason:a.reason,next:a.nextStep,urgent:a.urgent,at:a.recordedAt});
   for(const a of activity.slice(0,15))add('activity:'+a.id,a.title,a.path,'metadata',{action:a.action,at:a.recordedAt});
  }catch(e){unavailable('summary','本人待处理与近期记录',e);}
 }
 const limited=new Set<string>();
 // A date without a time includes the entire local day. The policy epoch
 // and knowledge revision need not change when the clock crosses midnight.
 function day(){
  const now=new Date();
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 }
 let from='',until='';
 const rights=new Map<string,boolean>(),provided=new Map<string,number>();
 const processor=api.processor?.();
 // An exclusion follows the original across tasks, versions and later deselection.
 // Never resolve it solely through the editor's current material list.
 const excluded=new Set<string>();
 for(const key of [...scope.exclude,...grant?.excluded??[]]){
  const [kind,object]=key.split(':');
  if((kind==='knowledge'||kind==='material')&&object&&idPattern.test(object))excluded.add(object);
 }
 const attachedOnly=grant?.mode==='custom'&&grant.source==='attached';
 // Material and goal resolution can yield. Recheck transitive restrictions
 // synchronously at the point of use, including inside the draft transaction.
 // A returned precedent may depend on a witness outside the result page.
 const discoveryProof=new Map<string,string>();
 const historicalReads=new Map<string,{key:string;at:string;hash:string}>();
 const verifySources:(()=>boolean)[]=[];
 function verifyAccess(){
  if(sealed&&thread.revision!==api.assistant.read(thread.conversation).revision)throw new RootCommandError('REVISION_CONFLICT');
  if(draft){
   const live=api.drafts!.bound(thread.conversation);
   if(live.draftId!==draft.draftId||live.revision!==draft.revision||thread.revision!==api.assistant.read(thread.conversation).revision||
      !verifySources.every(check=>check()))throw new RootCommandError('REVISION_CONFLICT');
  }
  for(const [key,hash] of discoveryProof){
   const live=api.assistant.policy.insight(key,scope.exclude,false,true);
   if(!live||digest(live.text)!==hash)throw new RootCommandError('REVISION_CONFLICT');
  }
  for(const {key,at,hash} of historicalReads.values()){
   if(digest(api.assistant.policy.asOf(key,at,scope.exclude)??null)!==hash)throw new RootCommandError('REVISION_CONFLICT');
  }
  const current=day();
  if(current<from||until&&current>until)throw new RootCommandError('REVISION_CONFLICT');
  if(checkRevision!==undefined&&api.get('task',w,id).revision!==checkRevision)throw new RootCommandError('REVISION_CONFLICT');
  if(writingVersion){
   const current=api.briefs.view(w,id);
   if(writingVersion!==canonical([current.item.revision,current.current?.version??0,current.draft?.revision??0]))throw new RootCommandError('REVISION_CONFLICT');
  }
  if(canonical(api.assistant.read(thread.conversation).scope)!==canonical(thread.scope))throw new RootCommandError('REVISION_CONFLICT');
  if(api.assistant.policy.read().epoch!==policy.epoch||api.processor?.()!==processor)throw new RootCommandError('REVISION_CONFLICT');
  if(impactText!==undefined&&impactText!==changes())throw new RootCommandError('REVISION_CONFLICT');
  if(parentRevision!==undefined&&api.get('case',w,parentKey.slice(5)).revision!==parentRevision)throw new RootCommandError('REVISION_CONFLICT');
  for(const key of directRecords)if(!api.assistant.policy.dependenciesCurrent(key,scope.exclude))throw new RootCommandError('REVISION_CONFLICT');
  for(const key of memories){
   // A question can keep its identity while an answer is withdrawn.
   if(key.startsWith('memory:insight:')){
    const fresh=api.assistant.policy.insight(key,scope.exclude);
    if(!fresh||!eligible.some(s=>s.key===key&&s.text===fresh.text))throw new RootCommandError('REVISION_CONFLICT');
   }else if(!api.assistant.policy.currentMemory(key,scope.exclude))throw new RootCommandError('REVISION_CONFLICT');
  }
  for(const o of origins.values())if(!api.assistant.policy.fact(o))throw new RootCommandError('REVISION_CONFLICT');
  for(const [object,revision] of provided){
   const {item,state}=api.knowledge.management.view(w,object);
   if(state.retired||state.outboundBlocked||item.revision!==revision)throw new RootCommandError('REVISION_CONFLICT');
  }
 }
 function localOnly(object:string,version:number):boolean{
  const key=object+':'+version;
  if(rights.has(key))return rights.get(key)!;
  if(rights.size>=256)return false;
  rights.set(key,false);
  const {item,state}=api.knowledge.management.view(w,object);
  if(t.part==='plan'&&grant&&!grant.business)return false;
  if(grant?.mode==='case'&&(!grant.excerpt?.startsWith('material:'+object+':'+version+':')||parentKey!=='case:'+grant.caseId))return false;
  if(grant&&!grant.future&&!grant.keys.some(k=>k==='knowledge:'+object+':'+version||k.startsWith('material:'+object+':'+version+':')))return false;
  if(local('knowledge:'+object)||policy.limits['knowledge:'+object]?.mode==='current'&&owner!=='knowledge:'+object||grant&&!grant.knowledge||state.retired||state.outboundBlocked||excluded.has(object))return false;
  const s=api.knowledge.version(w,object,version).version.snapshot;
  const current=day();
  if(s.validFrom&&s.validFrom>current||s.validUntil&&s.validUntil<current)return false;
  for(const o of s.outcomes??[]){
   const f=api.assistant.policy.fact(o),task='task:'+o.taskId,source=(o.kind==='self'?'self':'delivery')+':'+o.record+':'+o.version;
   if(!f||grant&&!grant.business||gsa&&f.parent?.startsWith('case:')&&restrictedCaseRef({caseId:f.parent.slice(5),version:1})||[task,f.parent,source].some(k=>k&&(local(k)||policy.limits[k]?.mode==='current'&&k!==owner&&k!==parentKey||scope.exclude.includes(k)||grant?.excluded?.includes(k))))return false;
   if(f.inputs.some(({reference:r})=>r.kind!=='knowledge'||!localOnly(r.id,r.version)))return false;
   if(!origins.has(source)&&o.kind==='delivery'){
    if(!api.deliveries.evidence)return false;
    checks.push(api.deliveries.evidence(w,o.taskId,o.record,o.version).then(c=>c.basisState==='ready'&&c.detail.completeOriginal).catch(()=>false));
   }
   origins.set(source,o);
  }
  const ok=(s.sources??[]).every(x=>{
   const r=x.reference;
   if(r.kind==='delivery')return s.outcomes?.some(o=>o.kind==='delivery'&&o.taskId===r.taskId&&o.record===r.deliveryId&&o.version===r.version);
   return r.kind==='knowledge'&&x.origin.kind==='knowledge'&&localOnly(r.id,r.version);
  })&&
    (s.materials??[]).every(x=>x.origin?.kind!=='package'&&x.reference.kind!=='delivery'&&
      (!('caseId' in x.reference)||!local('case:'+x.reference.caseId)&&
       (!gsa||!restrictedCaseRef({caseId:x.reference.caseId,version:1})))&&x.reference.kind!=='task_brief'&&
      (x.reference.kind!=='knowledge'||!limited.has(x.reference.id)&&localOnly(x.reference.id,x.reference.version)));
  if(ok){
   if(!provided.has(object))provided.set(object,item.revision);
   if(s.validFrom&&s.validFrom>from)from=s.validFrom;
   if(s.validUntil&&(!until||s.validUntil<until))until=s.validUntil;
  }
  rights.set(key,ok);return ok;
 }
 function knowledge(object:string,version:number){
  const key='knowledge:'+object+':'+version;
  try{
   if(limited.has(object)){add(key,'仅允许原选段','','denied','');return;}
   const d=api.knowledge.version(w,object,version),s=d.version.snapshot;
   const link='/knowledge?asset='+object+'&version='+version;
   // Imported rights and retention grant no implicit permission to send the material to a model.
   const denied=!localOnly(object,version);
   if(denied)add(key,'知识 v'+version,link,'denied','材料提供权待核对，未提供正文。');
   else add(key,s.name+' · v'+version+' · '+knowledgeCode(object)+' · '+s.category,link,'full',{name:s.name,body:s.body,scope:s.scope,conditions:s.conditions,
    version,currentVersion:d.item.currentVersion,fingerprint:d.version.fingerprint});
   return d;
  }catch(e){unavailable(key,'准确知识 v'+version,e);}
 }
 // A brief and its precise source selections travel together. If a source is
 // denied or ambiguous, the derived body cannot be exposed as an independent hit.
 function readableBody(materials:readonly Pick<MaterialSnapshot,'reference'|'origin'>[]=[],body?:string){
  try{return api.assistant.policy.dependencies(id,body).every(key=>{
   const [kind,asset,version]=key.split(':');
   if(kind==='memory')return api.assistant.policy.currentMemory(key,scope.exclude);
   if(kind==='task'&&asset){
    const task=api.get('task',w,asset);
    return !local(key)&&!grant?.excluded?.includes(key)&&policy.limits[key]?.mode!=='current'&&(!task.caseId||!local('case:'+task.caseId))&&policy.discovery&&!!grant?.business;
   }
   return !!asset&&localOnly(asset,Number(version));
  })&&materials.every(({reference:r,origin})=>origin?.kind!=='package'&&r.kind!=='delivery'&&r.kind!=='task_brief'&&
   (!('caseId' in r)||!restrictedCaseRef(r))&&
   (r.kind!=='knowledge'||localOnly(r.id,r.version)));}
  catch{return false;}
 }
 // Handoffs and deliveries can omit attachments. Resolve the immutable source
 // version, including its full material list and origins, never the current brief.
 function readableSnapshot(snapshot:BriefVersion){
  try{
   const original=api.briefs.version(w,id,snapshot.version).version;
   return snapshot.workspaceId===w&&snapshot.taskId===id&&original.id===snapshot.id&&
    original.version===snapshot.version&&(original.body===snapshot.body||handoffBody(original.body).body===snapshot.body)&&
    !scope.exclude.includes('brief:'+id+':'+snapshot.version)&&readableBody(original.materials,original.body);
  }catch{return false;}
 }
 function brief(body:string,version:number,revision?:number){
  const name=revision?'编辑稿 r'+revision+' · 基于 v'+version:'保存版 v'+version;
  add('brief:'+id+':'+version+(revision?':'+revision:''),name,'/tasks/'+id+'?tab=brief'+(revision?'':'&version='+version),'full',body);
 }
 if(t.kind==='workspace'){
  if(t.part==='personal'||t.part==='compose')title='本人未建档稿';
  else if(t.part==='goalDraft')title='新建目标草稿';
  else if(gsa)title='本人意图规划';
  else if(t.part==='daily')title='梳理工作';
  else if(t.part==='portfolio')title='所选 Case';
  else if(library)title='知识资产';
  else attention();
 }else if(t.kind==='case'){
  const item=api.get('case',w,id),link='/cases/'+id;
  title=item.name;baseline=item.revision;
  if(gsa)verifySources.push(()=>api.get('case',w,id).revision===item.revision);
  if(t.part==='strategy'){
   const s=api.strategies.history(w,id,t.record!).find(x=>x.version===v);
   if(!s)throw new RootCommandError('NOT_FOUND');
   title=s.name;baseline=[item.revision,s.revision];
   add('strategy:'+s.id+':'+v,title+' v'+v,link+'?strategyId='+s.id+'&strategyVersion='+v,'full',{name:s.name,body:s.body,state:s.state,version:v});
  }else{
   stale=v!==item.revision||(t.part==='plan'||!!gsa)&&item.status==='closed';
   add('case:'+id,item.name+' · r'+item.revision,link,'summary',{name:item.name,code:item.code,background:item.background,
    expectedOutcome:item.expectedOutcome,priority:item.priority,status:item.status,round:item.round});
   try{
    const view=api.strategies.view(w,id);
    for(const current of view.strategies){
     const prefix='strategy:'+current.id+':';
     // Only a sealed read may resolve prior versions actually used in this Case.
     const old=sealed&&[...sealed.keys].some(k=>k.startsWith(prefix)&&k!==prefix+current.version)
      ?api.strategies.history(w,id,current.id).filter(s=>s.version!==current.version&&sealed.keys.has(prefix+s.version)):[];
     for(const s of [current,...old])add(prefix+s.version,s.name+' v'+s.version,link+'?strategyId='+s.id+'&strategyVersion='+s.version,'full',
      {version:s.version,body:s.body,state:s.state});
    }
    for(const {item:x} of view.tasks){
     const key='task:'+x.id;
     if(t.part!=='plan'&&!gsa){
      add(key,x.name,'/tasks/'+x.id,'metadata',{name:x.name,code:x.code,status:x.status,dueDate:x.dueDate,revision:x.revision});
      continue;
     }
     if(gsa)verifySources.push(()=>api.get('task',w,x.id).revision===x.revision);
     if(policy.limits[key]?.mode==='local'||policy.limits[key]?.mode==='current')continue;
     // Offer version locators only, never a delivery body, path, title or attachment.
     const results=grant?.business&&(grant.future||grant.keys.includes(key))&&!grant.excluded?.includes(key)&&
       !scope.exclude.includes(key)&&!local(owner)?api.deliveries.list(w,x.id).deliveries.map(d=>({
        id:d.id,version:d.version,kind:d.kind,briefVersion:d.briefVersion,decision:d.review?.decision,
        superseded:!!d.supersededBy,recordedAt:d.recordedAt
       })):[];
     add(key,x.name,'/tasks/'+x.id,'summary',{name:x.name,code:x.code,status:x.status,dueDate:x.dueDate,revision:x.revision,
      summary:x.summary,purpose:x.purpose,owner:gsa&&x.owner?.kind==='local'?'本人':x.owner?.name,results});
    }
   }catch(e){unavailable('case-actions','策略与行动',e);}
   try{
    for(const r of api.caseRecords.view(w,id).records)add('record:'+r.id+':'+r.version,r.code+' · v'+r.version,link+'?caseRecord='+r.id+'&version='+r.version,'full',
     {kind:r.kind,state:r.state,...(r.state==='active'?{content:r.content,detail:r.detail}:{}),factAt:r.factAt,recordedAt:r.recordedAt});
   }catch(e){unavailable('case-records','决定与反馈',e);}
   try{
    const {definition:g}=api.goals.caseView(w,id);
    if(g)add('goal:'+g.id+':'+g.version,'主目标 · '+g.name+' v'+g.version,'/goals?goal='+g.id+'&version='+g.version,'summary',
     {version:g.version,name:g.name,purpose:g.purpose,criterion:g.criterion,scope:g.scope,period:g.period,target:g.details?.target,unit:g.details?.unit});
   }catch(e){unavailable('case-goal','主目标准确版',e);}
   try{
    const {agreement,milestones}=api.casePlanning.view(w,id);
    for(const r of [...(agreement?[agreement]:[]),...milestones])add('plan:'+r.id+':'+r.version,
     (r.kind==='agreement'?'工作约定':'节点')+' · '+r.name+' v'+r.version,link+'?casePlanRecord='+r.id+'&version='+r.version,'full',
     {kind:r.kind,name:r.name,content:r.content,version:r.version,due:r.dueDate,at:r.recordedAt,state:r.state});
   }catch(e){unavailable('case-planning','工作约定与节点',e);}
   if(t.part!=='plan'&&!gsa)attention(id);
   else if(!gsa&&grant?.knowledge&&policy.discovery&&!policy.limits[owner]&&
    (grant.mode==='workspace'||grant.mode==='custom'&&grant.source==='space')){
    // Planning recommends source versions. Reading the actual original belongs to the editor.
    let offset:number|null=0;
    do{
     const page=api.assistant.policy.assets(offset);
     for(const asset of page.items){
      const version=asset.currentVersion;
      if(!asset.management.archived&&!asset.management.retired&&localOnly(asset.id,version)){
       const name=api.knowledge.version(w,asset.id,version).version.snapshot.name;
       add('knowledge:'+asset.id+':'+version,name+' v'+version,'/knowledge?asset='+asset.id+'&version='+version,'metadata',{name,version});
      }
     }
     offset=page.nextOffset;
    }while(offset!==null);
   }
  }
 }else if(t.kind==='task'){
  const x=api.get('task',w,id),link='/tasks/'+id;
  title=x.name;
  const parent=x.caseId?api.get('case',w,x.caseId):null;
  if(parent)parentKey='case:'+parent.id;
  const b=api.briefs.view(w,id),current=b.current?.version??0;
  baseline=[x.revision,current,b.draft?.revision??0,parent?.revision??0];
  // A saved mirror can outlive a change to the task alone. Allow only the
  // next explicitly reviewed revision of that same unchanged mirror.
  const d=b.draft,saved=b.current;
  if(!t.part&&d&&saved&&d.baseVersion===current&&d.body===saved.body&&!d.reason&&
     d.providedBy===saved.providedBy&&canonical(d.references)===canonical(saved.references)&&
     canonical(d.materials??[])===canonical(saved.materials??[])){
   mirrorsSaved=true;
   if(d.baseTaskRevision<x.revision)reviewedBaseline=digest([t,[x.revision,current,d.revision+1,parent?.revision??0]]);
  }
  const impact=!scope.include.length&&!scope.temporary&&!stale&&!t.record&&
    !scope.exclude.includes(owner)&&!scope.exclude.includes(parentKey)&&
    api.assistant.policy.changes(scope.exclude,id)[0];
  const update=impact&&impact.state!=='replaced'?{notice:'依据已变化。'+
   (impact.state==='replacementDraft'?'目前仅有替代稿，尚未正式采用。':'受影响部分缺少有效依据，不沿用旧结论。')+
   (impact.history?'原交接保留，未对外补发。':'')}:{};
  add('task:'+id,title+' · r'+x.revision,link,'metadata',
   {...update,name:title,code:x.code,priority:x.priority,status:x.status,dueDate:x.dueDate,summary:x.summary,purpose:x.purpose,currentSaved:current});
  try{
   const facts=api.collaboration.view(w,id);
   const handoff=facts.handoffs.find(h=>h.id===(t.part==='handoff'?t.record:facts.currentHandoffId));
   add('progress:'+id,'本地交接进展 · 未请求外部服务',link+'?tab=dispatch'+(handoff?'&handoff='+handoff.id:''),'metadata',
    {remote:'未请求外部服务',priorHistoryUnknown:facts.priorHistoryUnknown,
     current:handoff?{sequence:handoff.sequence,briefVersion:handoff.briefVersion,...handoff.state}:null});
  }catch(e){unavailable('progress:'+id,'本地交接进展',e);}
  if(extracting){
   allowed.length=0;catalog.length=0;checkRevision=x.revision;
   const o={kind:t.part==='extract'?'delivery' as const:'self' as const,taskId:id,record:t.record!,version:v};
   const fact=api.assistant.policy.fact(o),key=o.kind+':'+o.record+':'+v;
   let text=fact&&readableBody(fact.inputs)?fact.text:undefined;
   if(text!==undefined&&o.kind==='delivery'&&api.deliveries.evidence){
    const c=await api.deliveries.evidence(w,id,o.record,v);
    if(c.detail.completeOriginal&&c.basisState==='ready'&&c.revision===x.revision)text=c.detail.text??'';
   }
   baseline=[x.revision,key];stale=!text?.trim();
   if(!stale&&text)add(key,(o.kind==='self'?'自办成果':'已验收交付')+' · v'+v,link,'full',text);
  }else if(t.part==='check'){
   // This scope does not inherit the current draft, the task summary or another handoff.
   allowed.length=0;catalog.length=0;
   checkRevision=x.revision;
   const key='delivery:'+t.record+':'+v;
   if(!api.deliveries.evidence)invalid();
   const c=await api.deliveries.evidence(w,id,t.record!,v);
   const current=c.detail,d=current.delivery,basis=d.basis;
   // The combined report is usable only if each original remains in scope.
   const requireInput=(key:string,label:string)=>{
    checkInputs.add(key);
    add(key,label,'','metadata','',true);
   };
   requireInput('brief:'+id+':'+basis.brief.version,'本轮说明书 v'+basis.brief.version);
   if(basis.handoffId)requireInput('handoff:'+basis.handoffId,'本轮采用交接');
   const hasReceipt=basis.kind==='handoff'&&!!basis.adoptionFactId;
   const original=(detail:typeof current)=>{
    const b=detail.delivery.basis;
    if(!detail.completeOriginal||!detail.text?.trim()||!readableSnapshot(b.brief))return;
    if(b.kind==='handoff'){
     const h=api.collaboration.handoff(w,id,b.handoffId!).handoff;
     if(!b.adoptionFactId||h.snapshot.brief.body!==b.brief.body||h.snapshot.brief.id!==b.brief.id||
        !readableBody(h.snapshot.materials))return;
    }
    return {version:detail.delivery.version,body:detail.text,unexamined:detail.other};
   };
   const report=original(current);
   const response=current.response;
   let prior;
   if(response){
    requireInput('delivery:'+response.deliveryId+':'+response.version,'原交付 v'+response.version+' 与缺口');
    const prev=await api.deliveries.evidence(w,id,response.deliveryId,response.version);
    const gap=prev.gaps.find(g=>g.id===response.gapId);
    const previous=original(prev.detail);
    if(prev.basisState==='ready'&&gap&&previous&&gap.basis.brief.body===basis.brief.body&&gap.basis.handoffId===basis.handoffId)
     prior={gap:gap.note,previous};
   }
   baseline=[x.revision,d.id,v,basis.handoffId,basis.adoptionFactId,c.currentId];
   stale=!!current.supersededBy||c.revision!==x.revision||current.relation==='historical';
   if(!stale&&c.basisState==='ready'&&report&&(!response||prior)){
    // Only the selections actually sent with this adopted handoff. The
    // manifest also lists unsent material and cannot itself authorize use.
    const adopted=[];
    if(hasReceipt&&policy.state==='active'&&policy.discovery&&grant?.mode==='workspace'&&grant.business&&grant.future){
     const {snapshot}=api.collaboration.handoff(w,id,basis.handoffId!).handoff;
     for(const m of snapshot.materials??[]){
      const r=m.reference;
      if(r.kind!=='case_record'||r.workspaceId!==w||m.origin?.kind==='package'||
         (m.range.kind!=='full'&&m.range.kind!=='excerpt')||restrictedCaseRef(r))continue;
      const manifest=snapshot.brief.materialManifest?.find(x=>canonical(x.reference)===canonical(r)&&
       canonical(x.range)===canonical(m.range)&&x.sourceFingerprint===m.sourceFingerprint&&x.bodySha256===m.bodySha256);
      if(!manifest)continue;
      const source='memory:'+r.caseId+':'+r.recordId+':'+r.version;
      if([materialSourceKey(manifest),'material:'+manifest.key,source,'record:'+r.recordId].some(k=>
       policy.limits[k]||scope.exclude.includes(k)||grant.excluded?.includes(k))||
       !api.assistant.policy.currentMemory(source,scope.exclude))continue;
      const exact=await api.materials.read(w,r,m.range);
      if(exact.state!=='ready'||exact.currentState!=='active'||exact.currentVersion!==r.version||
         exact.snapshot.sourceFingerprint!==m.sourceFingerprint||exact.snapshot.bodySha256!==m.bodySha256||!exact.snapshot.body)continue;
      memories.push(source);
      adopted.push({version:r.version,range:m.range,body:exact.snapshot.body});
     }
    }
    add(key,(response?'补交':'交付')+' v'+v+' · '+(hasReceipt?'实际采用':'仅本地核对')+'说明书 v'+basis.brief.version,
     link+'?tab=delivery&delivery='+d.id+'&version='+v,'full',
     {basis:hasReceipt?'本轮实际采用':'仅本地核对，无采用事实',requirements:basis.brief.body,
      briefVersion:basis.brief.version,kind:d.kind,prior,report,...(adopted.length?{handoffMaterials:adopted}:{})});
   }else add(key,'原件、采用依据或补交关系待核对','','unavailable','');
  }else if(t.part==='delivery'){
   const d=api.deliveries.metadata(w,id,t.record!,v);
   if(readableSnapshot(d.basis.brief)){
    add('delivery:'+d.id+':'+v,d.title+' v'+v,link+'?tab=delivery&delivery='+d.id+'&version='+v,'summary',
     {summary:d.summary,done:d.done,notDone:d.notDone,limits:d.limits,basis:d.basis.kind,briefVersion:d.basis.brief.version,kind:d.kind,at:d.recordedAt,files:'未提供附件'});
    brief(d.basis.brief.body,d.basis.brief.version);
   }else add('delivery:'+d.id+':'+v,'交付依据待核对','','denied','');
  }else if(t.part==='handoff'){
   const h=api.collaboration.handoff(w,id,t.record!).handoff;
   if(h.sequence!==v)invalid();
   const {body,version}=h.snapshot.brief;
   if(readableSnapshot(h.snapshot.brief)&&readableBody(h.snapshot.materials))add('handoff:'+h.id,'交接 #'+h.sequence+' · 说明书 v'+version,link+'?tab=dispatch&handoff='+h.id,'full',body);
  }else{
   if(writing&&(current||1)!==v)stale=true;
   if(writing)writingVersion=canonical([b.item.revision,b.current?.version??0,b.draft?.revision??0]);
   const selected=writing?b.draft??b.current:t.part==='draft'?b.draft:t.part==='brief'?api.briefs.version(w,id,v).version:b.current;
   if(t.part==='draft'&&(!b.draft||b.draft.baseVersion!==v||b.draft.revision!==t.revision))stale=true;
   if(!t.part&&x.revision!==v)stale=true;
   // Excluding this selection must also suppress the very same record
   // in parent context, recall, prior-turn rehydration and evidence links.
   const denied:string[]=[];
   for(const m of selected?.materials??[]){
    const r=m.reference;
    if(r.kind==='case_record'&&['material:'+m.key,materialSourceKey(m)].some(k=>
       scope.exclude.includes(k)||grant?.excluded?.includes(k)||policy.limits[k])){
     denied.push('memory:'+r.caseId+':'+r.recordId+':'+r.version);
    }
    if(m.reference.kind!=='knowledge')continue;
    if(scope.exclude.includes('material:'+m.key)||scope.exclude.includes(materialSourceKey(m))||grant?.excluded?.includes(materialSourceKey(m)))excluded.add(m.reference.id);
    // A metadata link is not itself an excerpt grant. The previous assistant
    // may still request that exact original through an explicit, separate choice.
    const explicit=!writing&&m.range.kind==='metadata'&&scope.include.includes('knowledge:'+m.reference.id+':'+m.reference.version);
    if(m.range.kind!=='full'&&!explicit)limited.add(m.reference.id);
   }
   if(denied.length)scope={...scope,exclude:[...scope.exclude,...denied]};
   if(writing&&grant?.business&&policy.discovery&&parent&&!local(parentKey)&&!policy.limits[parentKey]&&
     !policy.limits[owner]&&(grant.mode==='workspace'||grant.mode==='custom'&&grant.source==='space')){
    for(const other of api.workspaceHub(w).tasks){
     const k='task:'+other.id;
     if(other.id===id||other.caseId!==parent.id||policy.limits[k]?.mode==='local'||policy.limits[k]?.mode==='current'||
       !grant.future&&!grant.keys.includes(k))continue;
     add(k,other.name+' · 同 Case · '+other.code,'/tasks/'+other.id,'summary',
      {name:other.name,revision:other.revision,summary:other.summary,purpose:other.purpose});
    }
   }
   if(writing&&grant?.knowledge&&policy.discovery&&(grant.mode==='workspace'||grant.mode==='custom'&&grant.source==='space')&&
    policy.limits[owner]?.mode!=='current'&&policy.limits[parentKey]?.mode!=='current'){
    let offset:number|null=0;
    do{
     const page=api.assistant.policy.assets(offset);
     offset=page.nextOffset;
     for(const asset of page.items){
     const key='knowledge:'+asset.id+':'+asset.currentVersion;
     if(!asset.management.archived&&!asset.management.retired&&!asset.management.outboundBlocked&&
      !limited.has(asset.id)&&!excluded.has(asset.id)&&(grant.future||grant.keys.includes(key))&&localOnly(asset.id,asset.currentVersion))
      knowledge(asset.id,asset.currentVersion);
     }
    }while(offset!==null&&rights.size<256);
   }
   // Every task entry uses current evidence. The original historical snapshot remains
   // available in the record viewer, not as a substitute for a withdrawn fact.
   function referenceActive(r:{caseId:string;recordId:string;version:number},state:string|null,version:number|null){
    const key='memory:'+r.caseId+':'+r.recordId+':'+r.version;
    if(state!=='active'||r.version!==version||!api.assistant.policy.dependenciesCurrent(key,scope.exclude))return false;
    directRecords.push(key);
    return true;
   }
   if(selected&&!(t.part==='draft'&&stale)){
    const outsideExcerpt=grant?.mode==='case'&&selected.materials?.some(m=>materialSourceKey(m)!==grant.excerpt);
    // Discovery governs recommendations. Revocation holds even with discovery off.
    const obsolete=[...selected.references,...(selected.materials??[]).map(m=>m.reference)].some(r=>
     (r.kind==='decision'||r.kind==='case_record')&&!api.assistant.policy.dependenciesCurrent(
      'memory:'+r.caseId+':'+r.recordId+':'+r.version,scope.exclude));
    if(obsolete||outsideExcerpt||impact&&impact.referenceOnly||!readableBody(selected.materials,selected.body))add('brief:'+id+':'+v,'说明书依据待核对','','denied','');
    else if('baseVersion' in selected)brief(selected.body,selected.baseVersion,selected.revision);
    else brief(selected.body,selected.version);
    for(const m of selected.materials??[]){
     const key=materialSourceKey(m);
     if(scope.exclude.includes('material:'+m.key))continue;
     try{
      if(m.reference.kind==='delivery'||m.reference.kind==='task_brief'||m.origin?.kind==='package'||m.reference.kind==='knowledge'&&m.range.kind!=='full'&&!localOnly(m.reference.id,m.reference.version)){add(key,m.versionLabel,'','denied','资料提供权待核对');continue;}
      if('caseId' in m.reference&&restrictedCaseRef(m.reference))continue;
      const p=await api.materials.read(w,m.reference,m.range);
      if(p.snapshot.sourceFingerprint!==m.sourceFingerprint||p.state!=='ready')throw Error();
      const r=m.reference;
      if(r.kind==='case_record'&&!referenceActive(r,p.currentState,p.currentVersion))throw Error();
      if(writing&&r.kind==='case_record'&&m.range.kind==='full')selectedRecords.add('memory:'+r.caseId+':'+r.recordId+':'+r.version);
      if(r.kind==='knowledge'&&m.range.kind==='full'){knowledge(r.id,r.version);continue;}
      add(key,m.title+' · '+m.versionLabel,link,m.range.kind,p.snapshot.body??'仅元数据');
     }catch(e){unavailable(key,m.title,e);}
    }
    for(const r of selected.references){
     if(r.kind==='input'){add('input:'+r.id,r.title,link,'metadata',{title:r.title,note:r.note});continue;}
     if(restrictedCaseRef(r))continue;
     const key='record:'+r.recordId+':'+r.version;
     try{
      const ref={workspaceId:w,caseId:r.caseId,version:r.version,recordId:r.recordId};
      if(r.kind==='agreement'){add(key,'历史项目约定 v'+r.version,link,'metadata','历史准确版，仅供原入口核对。');continue;}
      const p=await api.materials.read(w,{...ref,kind:r.kind==='decision'?'case_record':'case_planning'});
      if(p.state!=='ready'||r.kind==='decision'&&!referenceActive(r,p.currentState,p.currentVersion))throw Error();
      if(r.kind==='decision'){
       const source='memory:'+r.caseId+':'+r.recordId+':'+r.version;
       decisionReferences.set(key,source);
       if(writing)selectedRecords.add(source);
      }
      add(key,p.snapshot.title+' v'+r.version,'/cases/'+r.caseId+'?'+(r.kind==='decision'?'caseRecord':'casePlanRecord')+'='+r.recordId+'&version='+r.version,'full',p.snapshot.body);
     }catch(e){unavailable(key,'原准确引用',e);}
    }
   }else if(t.part==='draft')add('draft:'+id,'原稿已变化',link,'missing','请重新选择准确编辑稿。');
  }
 }else if(t.kind==='goal'){
  const {item,definition:g,summary}=await api.goals.detail(w,id,v);
  title=g.name;baseline=[item.revision,item.currentVersion];
  add('goal:'+id+':'+v,title+' · v'+v,'/goals?goal='+id+'&version='+v,'summary',
   {name:title,version:v,current:item.currentVersion,purpose:g.purpose,criterion:g.criterion,period:g.period,scope:g.scope,
    target:g.details?.target,unit:g.details?.unit,direction:g.details?.direction,summary:{state:summary.state,reason:summary.reason,observation:summary.record?.data}});
 }else{
  const k=knowledge(id,v);
  if(!k)throw new RootCommandError('NOT_FOUND');
  title=k.version.snapshot.name;baseline=[k.item.revision,k.item.currentVersion];
 }
 const parents=new Map<string,string>();
 const daily=t.part==='daily';
 if(daily&&(scope.temporary||scope.include.some(k=>!/^task:[a-f0-9-]{36}$/u.test(k))))invalid();
 const progress=t.part==='portfolio'&&scope.include.some(k=>k.startsWith('task:'));
 const work=(daily||progress)&&scope.include.length?new Map(api.mailbox(w).threads.map(row=>[row.task.item.id,row])):null;
 for(const key of scope.include){
  if(seen.has(key))continue;
  const [,object,version]=key.split(':');
  if(gsa&&key.startsWith('business:')){
   const area=localBusiness.get(api.assistant.policy);
   const excluded=[...scope.exclude,...grant?.excluded??[]];
   const title='工作空间材料 · 第 '+version+' 部分';
   const selected=area&&processor&&object&&version&&/^business:[a-f0-9]{64}:[1-9]\d{0,6}$/u.test(key)&&
    !temporaryExclusion&&!excluded.includes(key)&&!policy.limits[owner]&&
    await area.materials.planningPage(object,Number(version),digest(processor),excluded).catch(()=>undefined);
   if(!selected){add(key,'原指定材料不可用','','unavailable','');continue;}
   verifySources.push(selected.current);
   add(key,title,'','excerpt',selected.text);
  }else if((daily||progress)&&key.startsWith('task:')&&object){
   const row=work?.get(object),x=row?.task.item;
   if(!row?.daily||!x||progress&&(!x.caseId||!scope.include.includes('focus:'+x.caseId))){add(key,'待复核任务','','unavailable','');continue;}
   if(x.caseId)parents.set(key,'case:'+x.caseId);
   const actions=progress?[]:row.daily.choices.filter(k=>{
    if(!k.startsWith('adopt:'))return true;
    const [,asset,v]=k.split(':'),source='knowledge:'+asset+':'+v;
    return grant?.knowledge&&!policy.limits['knowledge:'+asset]&&!grant.excluded?.includes(source)&&
     !grant.excluded?.includes('knowledge:'+asset)&&(grant.future||grant.keys.includes(source));
   });
   add(key,x.name+' · '+x.code+' r'+x.revision,'/tasks/'+object,'summary',{
    name:x.name,code:x.code,status:x.status,revision:x.revision,owner:x.owner?.name,recipient:row.recipient,
    priority:x.priority,dueDate:x.dueDate,summary:x.summary,blocked:row.blocked,waiting:row.waitingLocal,
    next:actions.length===row.daily.choices.length||progress&&!row.daily.choices.some(k=>k.startsWith('adopt:'))?row.daily.next:'核对原任务',actions});
  }else if(t.kind==='workspace'&&t.part!=='personal'&&object&&idPattern.test(object)&&key==='focus:'+object){
   try{
    const x=api.get('case',w,object);
    if(gsa)verifySources.push(()=>api.get('case',w,object).revision===x.revision);
    add(key,'指定 Case · '+x.name+' r'+x.revision,'/cases/'+x.id,'summary',
      {name:x.name,revision:x.revision,status:x.status,priority:x.priority,outcome:x.expectedOutcome,updatedAt:x.updatedAt});
   }catch(e){unavailable(key,'指定的 Case',e);}
  }else if(key.startsWith('knowledge:')&&object&&idPattern.test(object)&&positive(Number(version))&&key==='knowledge:'+object+':'+Number(version))knowledge(object,Number(version));
  else if(key.startsWith('goal:')&&object&&idPattern.test(object)&&positive(Number(version))&&key==='goal:'+object+':'+Number(version)){
   try{
    const {definition:g}=await api.goals.detail(w,object,Number(version));
    if(g.version!==Number(version))throw new RootCommandError('NOT_FOUND');
    add(key,g.name+' · v'+g.version+' · '+g.code,'/goals?goal='+object+'&version='+g.version,'summary',
     {version:g.version,name:g.name,purpose:g.purpose,criterion:g.criterion,scope:g.scope,period:g.period,
      target:g.details?.target,unit:g.details?.unit,direction:g.details?.direction});
   }catch(e){unavailable(key,'指定目标准确版',e);}
  }
  else add(key,'原指定资料不可用','','missing','未获得准确资料');
 }
 if(t.part==='check'&&(scope.temporary||scope.include.length))invalid();
 if(scope.temporary)add('temporary','本对话补充材料','','full',scope.temporary);
 for(const g of productGuides)add('guide:'+g.id,g.title+' · '+g.version,'/help?guide='+g.id+'&version='+g.version,'full',{title:g.title,summary:g.summary,steps:g.steps});
 // Local placeholders explain unavailable references. Never expose them as search hits.
 const parentExcluded=(t.kind==='case'||t.kind==='task')&&scope.exclude.includes(t.kind+':'+id);
 const locked=t.kind==='case'&&(grant?.excluded?.includes('focus:'+id)||grant?.excluded?.includes('case:'+id))||grant?.mode==='case'&&parentKey!=='case:'+grant.caseId||local(owner)||local(parentKey)||['paused','revoked'].includes(policy.state)||
  (!!grant&&(grant.processor!==digest(processor??'')||(attachedOnly||['work','once'].includes(grant.mode))&&grant.object!==(gsa?'gsa:'+thread.conversation:owner)));
 // Excluding a record in a different entry point excludes its aliases too.
 const withheldRecords=new Set<string>();
 for(const raw of [...scope.exclude,...grant?.excluded??[],...Object.keys(policy.limits).filter(k=>policy.limits[k])]){
  const match=/^memory:[a-f0-9-]{36}:([a-f0-9-]{36}:[0-9]+)(?:@.*)?$/u.exec(raw);
  if(match)withheldRecords.add('record:'+match[1]);
 }
 function permitted(key:string){
  if(gsa){
   if(temporaryExclusion&&/^(?:knowledge|business|memory|record|focus|goal|task|strategy|plan):/u.test(key))return false;
   if(key.startsWith('guide:')||!grant?.business||policy.state!=='active'||key.startsWith('knowledge:')&&!grant.knowledge)return false;
   if(key.startsWith('focus:')&&restrictedCaseRef({caseId:key.slice(6),version:1}))return false;
   if(t.kind==='case'&&restrictedCaseRef({caseId:id,version:v}))return false;
  }
  if(omitted?.includes(key)||withheldRecords.has(key))return false;
  if(t.kind==='case'&&key.startsWith('record:')){
   const source='memory:'+id+':'+key.slice(7);
   if(!api.assistant.policy.dependenciesCurrent(source,scope.exclude))return false;
   directRecords.push(source);
  }
  if(precise&&(scope.exclude.includes(key)||key.startsWith('record:'+skipSource.split(':')[2]+':')||key.startsWith(skipSource+'@')))return false;
  if(temporaryExclusion&&!precise&&/^(?:record|memory|material|self|delivery|knowledge):/.test(key))return false;
  if(locked||grant?.excluded?.includes(key))return false;
  if(extracting&&!key.startsWith('knowledge:')&&(!key.startsWith('delivery:')&&!key.startsWith('self:')||[owner,parentKey].some(k=>scope.exclude.includes(k)||grant?.excluded?.includes(k))))return false;
  if((library||t.part==='interpret')&&!key.startsWith('knowledge:'))return false;
  if(t.part==='check'){
   if(key!=='delivery:'+t.record+':'+v)return false;
   for(const k of [owner,parentKey,...checkInputs]){
    if(!k)continue;
    if(scope.exclude.includes(k)||grant?.excluded?.includes(k)||local(k))return false;
    if(checkInputs.has(k)&&grant&&!grant.future&&!grant.keys.includes(k))return false;
   }
  }
  if(daily||progress&&key.startsWith('task:')){
   const parent=parents.get(key);
   if(!key.startsWith('task:')||grant?.mode==='work'||attachedOnly||grant?.mode==='case'||parent&&
    (policy.limits[parent]&&policy.limits[parent]?.mode!=='inherit'||scope.exclude.includes(parent)||scope.exclude.includes(parent.replace('case:','focus:'))||
     grant?.excluded?.includes(parent)||grant?.excluded?.includes(parent.replace('case:','focus:'))))return false;
  }
  if(grant?.mode==='case')return key.startsWith('brief:'+id+':')||key==='task:'+id||key===grant.excerpt;
  const [kind,object]=key.split(':');
  if(kind==='guide')return !['compose','portfolio'].includes(t.part??'');
  if(t.part==='compose')return false;
  if(t.part==='portfolio'&&(kind!=='focus'&&kind!=='task'||grant?.mode==='work'||attachedOnly))return false;
  if((kind==='focus'||kind==='case')&&(grant?.excluded?.includes('case:'+object)||grant?.excluded?.includes('focus:'+object)))return false;
  if(kind==='material'&&grant&&!grant.knowledge)return false;
  const rule=policy.limits[(kind==='focus'?'case':kind)+':'+object];
  if(rule&&(rule.mode==='local'||rule.mode==='current'&&object!==id))return false;
  if(grant&&!grant.future&&!grant.keys.includes(key)&&!(kind==='brief'&&writing&&grant.keys.some(k=>k.startsWith('brief:'+id+':'))))return false;
  if(grant&&!grant.business&&kind!=='knowledge'&&kind!=='brief')return false;
  if(attachedOnly&&(scope.include.includes(key)||key==='temporary'))return false;
  if(!daily&&!library&&t.part!=='portfolio'&&scope.include.includes(key)&&(writing||!policy.discovery||grant?.mode==='work'||policy.limits[owner]?.mode==='current'||policy.limits[parentKey]?.mode==='current'))return false;
  return true;
 }
 const verifyChecks=async()=>{if(!(await Promise.all(checks)).every(Boolean))throw new RootCommandError('REVISION_CONFLICT');};
 if(!gsa)await verifyChecks();
 let learning:Learning|undefined;
 let subject=title;
 if((!temporaryExclusion||precise)&&!locked&&processor&&!parentExcluded&&!scope.temporary&&!scope.include.length&&!policy.limits[owner]&&!policy.limits[parentKey]&&
    !scope.exclude.includes(parentKey)&&(t.kind==='case'||t.kind==='task'||t.kind==='workspace'&&grant?.memory===true&&!t.part)&&(!t.part||writing||t.part==='plan')){
  if(policy.state==='active'&&policy.discovery&&grant?.mode==='workspace'&&grant.business&&grant.future&&
     !scope.exclude.includes(owner)&&!grant.excluded?.includes(owner)){
   learning={epoch:policy.epoch,items:new Map(),changes:new Map()};
   // Direct parent evidence is deliberately skipped by cross-case recall.
   // Resolve it under the same current-record checks as any exact memory read.
   if(writing&&parentKey&&permitted(parentKey)&&!scope.exclude.includes('focus:'+parentKey.slice(5))&&
      !scope.exclude.includes(parentKey)&&!grant.excluded?.includes(parentKey)&&!grant.excluded?.includes('focus:'+parentKey.slice(5))){
    const parent=api.get('case',w,parentKey.slice(5));
    parentRevision=parent.revision;
    add(parentKey,parent.name+' · r'+parent.revision,'/cases/'+parent.id,'summary',
     {name:parent.name,expectedOutcome:parent.expectedOutcome,status:parent.status});
    let count=0;
    for(const r of api.caseRecords.view(w,parent.id).records){
     const key='memory:'+parent.id+':'+r.id+':'+r.version;
     if(!permitted(key)||scope.exclude.includes(key))continue;
     const hit=api.assistant.policy.recalled(key,scope.exclude);
     if(!hit)continue;
     memories.push(key);
     add(key,'关联本案 · '+r.code+' · v'+r.version,hit.link,'full',hit.text);
     if(++count>=6)break;
    }
   }
   // Title hits are available for authorized lookup, not automatically
   // supplied as business evidence. Filter the initial packet below.
   const parent=allowed.find(x=>x.key===parentKey&&permitted(x.key));
   if(parent&&writing)subject+=' '+JSON.parse(parent.text).name;
   if(t.kind==='task'&&grant.memory&&!privateTurn&&!stale&&!t.record&&!scope.exclude.length&&
      !thread.scope.exclude.length&&permitted(owner)&&(!writing||allowed.some(s=>s.key.startsWith('brief:'+id+':')&&permitted(s.key)&&s.level==='full'))){
    const deliveries=api.deliveries.list(w,id).deliveries;
    const returned=deliveries.find(d=>!d.supersededBy&&d.review?.decision==='supplement');
    if(returned?.review){
     const key=['memory','outcome','delivery',id,returned.id,returned.version,'supplement',returned.review.id].join(':');
     const doc=permitted(key)&&await memoryDocument(api,w,key);
     if(doc){
      memories.push(key);
      add(key,'退回补充 · v'+returned.version,'/tasks/'+id,'full',{detail:doc.detail,body:doc.body,handoff:doc.handoff});
     }
    }
    // A reviewed response is a task fact even if background learning skipped it.
    // Only the current body belongs here, never the earlier handoff or private brief.
    const response=deliveries.find(d=>!d.supersededBy&&d.response&&d.review?.decision==='accepted');
    if(response){
     const key=['memory','outcome','delivery',id,response.id,response.version].join(':');
     const doc=permitted(key)&&await memoryDocument(api,w,key);
     if(doc){
      acceptedResponseKey=key;
      memories.push(key);
      add(key,'已验收补交 · v'+response.version,'/tasks/'+id,'full',doc.body);
     }
    }
   }
   const notes=api.assistant.policy.insights(subject,thread.conversation,scope.exclude);
   // A task may be named differently from the delivery that established
   // a method. Resolve the actual selection before using title matches.
   if(writing&&directRecords.length&&grant.memory&&!privateTurn&&!stale&&!thread.scope.exclude.length&&
      allowed.some(s=>s.key.startsWith('brief:'+id+':')&&s.level==='full'&&permitted(s.key))){
    for(const key of selectedRecords){
     if(!permitted(key)||seen.has(key))continue;
     const original=api.assistant.policy.recalled(key,scope.exclude);
     if(!original)continue;
     memories.push(key);
     add(key,original.title,original.link,'full',original.text);
    }
    for(const hit of api.assistant.policy.methods([...selectedRecords],parentKey.slice(5))){
     if(!permitted(hit.key))continue;
     const current=api.assistant.policy.insight(hit.key,scope.exclude);
     if(!current)continue;
     linkedMethods.add(hit.key);
     if(!notes.some(x=>x.key===hit.key))notes.push(current);
    }
   }
   // A late result can have a different title. Only use complete, current
   // feedback already eligible for this turn. A match is never an answer.
   if(t.kind==='case'&&!t.part&&!t.record&&grant.memory&&!privateTurn&&!stale&&
      !scope.exclude.length&&permitted(owner)){
    const reports=allowed.filter(x=>x.key.startsWith('record:')&&x.level==='full'&&
     JSON.parse(x.text).state==='active'&&permitted(x.key)).slice(0,3);
    for(const report of reports){
     const data=JSON.parse(report.text);
     if(data.kind!=='feedback'||report.text.length>720)continue;
     const match=api.assistant.policy.insights(data.content,thread.conversation,scope.exclude)
      .find(x=>x.score>1&&['question','hypothesis'].includes(JSON.parse(x.text).kind)&&permitted(x.key));
     if(match){if(!notes.some(x=>x.key===match.key))notes.push(match);break;}
    }
   }
   for(const item of notes){
    if(!permitted(item.key))continue;
    memories.push(item.key);
    add(item.key,item.title,item.link,'full',item.text);
   }
  }
  for(const item of api.assistant.policy.recall(subject,t.kind==='case'?id:parentKey.slice(5),scope.exclude,t.kind==='task'?id:undefined,!!learning&&(writing||t.kind==='case'&&!t.part))){
   if(!permitted(item.key))continue;
   memories.push(item.key);
   add(item.key,item.title,item.link,'full',item.text);
  }
 }
 if(gsa&&policy.discovery&&policy.state==='active'&&!locked&&grant?.business&&!temporaryExclusion&&
    (grant.mode==='workspace'||grant.mode==='custom'&&grant.source==='space')&&!policy.limits[owner]){
  const hub=api.workspaceHub(w);
  for(const x of t.kind==='workspace'?hub.cases:[]){
   const key='focus:'+x.id;
   if(restrictedCaseRef({caseId:x.id,version:x.revision})||!permitted(key))continue;
   add(key,x.name+' r'+x.revision,'/cases/'+x.id,'summary',
    {name:x.name,revision:x.revision,status:x.status,priority:x.priority,outcome:x.expectedOutcome,updatedAt:x.updatedAt});
   verifySources.push(()=>api.get('case',w,x.id).revision===x.revision);
  }
  for(const x of hub.tasks){
   const key='task:'+x.id;
   if(t.kind==='case'&&x.caseId===id||!permitted(key)||scope.exclude.includes(key)||x.caseId&&restrictedCaseRef({caseId:x.caseId,version:1}))continue;
   if(t.kind==='case'&&!seen.has(key))discoveryTasks.add(key);
   add(key,x.name+' r'+x.revision,'/tasks/'+x.id,'summary',
    {name:x.name,revision:x.revision,status:x.status,summary:x.summary,purpose:x.purpose});
   verifySources.push(()=>api.get('task',w,x.id).revision===x.revision);
  }
  if(grant.knowledge){
   let offset:number|null=0;
   do{
    const page=api.assistant.policy.assets(offset);
    for(const asset of page.items){
     const key='knowledge:'+asset.id+':'+asset.currentVersion;
     if(!asset.management.archived&&!asset.management.retired&&!scope.exclude.includes(key)&&permitted(key))
      knowledge(asset.id,asset.currentVersion);
    }
    offset=page.nextOffset;
   }while(offset!==null);
  }
  if(grant.memory&&grant.future&&grant.mode==='workspace'){
   // Stable framing survives the turn clearing the editor. No learning writes.
   const query=privateScope(gsa.content.intent).visible.trim().toLowerCase();
   for(const hit of api.assistant.policy.recall(query,id,scope.exclude)){
    if(!permitted(hit.key))continue;
    memories.push(hit.key);add(hit.key,hit.title,hit.link,'full',hit.text);
   }
   for(const key of api.assistant.policy.outcomeKeys(query,scope.exclude)){
    if(!permitted(key))continue;
    const current=()=>api.assistant.policy.outcomeRight(key,scope.exclude);
    const row=current();
    if(!row||row.review?.decision==='supplement')continue;
    const {kind,taskId,record,version}=row.origin;
    let text=row.text;
    if(kind==='delivery'){
     const result=await api.deliveries.evidence?.(w,taskId,record,version);
     if(!result||result.basisState!=='ready'||!result.detail.completeOriginal||result.detail.supersededBy)continue;
     text=result.detail.text??'';
     if(createHash('sha256').update(text).digest('hex')!==row.hash)continue;
    }
    if(!text.trim())continue;
    verifySources.push(()=>digest(current()??null)===digest(row));
    add(key,row.name+' · '+(kind==='self'?'自办成果':'已验收正文')+' v'+version,'/tasks/'+taskId,'full',text);
   }
  }
 }
 if(gsa)await verifyChecks();
 const eligible=allowed.filter(s=>permitted(s.key)).filter(s=>!['denied','unavailable','missing'].includes(s.level)&&
  (!parentExcluded||s.key==='temporary'||s.key.startsWith('guide:')));
 // The review may use its own read original only, never a broader directory.
 if(t.part==='check'&&grant?.memory&&grant.business&&grant.future&&grant.mode==='workspace'&&policy.discovery&&
    policy.state==='active'&&processor&&!privateTurn&&!locked&&!stale&&!scope.exclude.length&&eligible.some(x=>x.level==='full'))
  learning={epoch:policy.epoch,items:new Map(),changes:new Map()};
 // Current commands cannot persist a new knowledge dependency without silently
 // changing the user's selected references. Keep these suggestions read-only.
 const manualOnly=extracting||library||t.part==='interpret'?true:writing?scope.include.length>0||!!scope.temporary:provided.size>0;
 const dependencyKeys=[...provided.keys()].map(x=>'knowledge:'+x);
 const referBack=learning&&/^(?:重新启用这条|恢复这条|把这条|将这条|恢复使用这条|确认删除这条|我没说|我没有说|我并没有说|只适用|仅适用|仅限|不适用|以后停用这条|停用这条|先不看)/u.test(instruction);
 const last=referBack?prior():undefined;
 const restore=last&&/^(?:重新启用|恢复使用|恢复)这条/.test(instruction)?api.assistant.policy.restoreKey(last,scope.exclude):undefined;
 const focus=last?api.assistant.policy.focus(last,scope.exclude):undefined;
 // Review only the uncovered part. This hint never grants access: dispatch
 // still resolves the live range, processor, epoch and sources again.
 const coveredCase=t.kind==='case'&&!t.part&&!!processor&&!locked&&!stale&&policy.state==='active'&&
  grant?.mode==='workspace'&&grant.future&&grant.business&&!scope.temporary&&!scope.include.length&&
  !scope.exclude.length&&!policy.limits[owner]&&eligible.some(s=>s.key===owner);
 function changes(){
  return api.assistant.policy.caseChanges(id,scope.exclude).join('\n');
 }
 // A status view, never a source for adoption. Bind its visible content to
 // the original range for history, paging and each provider continuation.
 if(coveredCase&&learning&&!privateTurn&&!t.record){
  impactText=changes();
  if(impactText&&permitted('impact:'+id))eligible.push({key:'impact:'+id,title:'本案依据变化与影响（可核记录）',
   link:'/cases/'+id,level:'summary',text:impactText,digest:digest(impactText)});
 }
 // Discovery can finish between preview and send. A title hit is not a
 // selected reference. Keep linked methods bound and validate actual reads
 // by key and digest, including when continuing a previous turn.
 const bound=writing&&learning?eligible.filter(x=>!x.key.startsWith('memory:insight:')||linkedMethods.has(x.key)):eligible;
 // Cross-case discovery is optional. Bind all task locators actually returned
 // to Pi (including title-only hits), not unrelated directory churn.
 const changedTasks=new Map<string,string>();
 if(gsa&&t.kind==='case'&&thread.revision>1){
  const live=new Map(eligible.map(x=>[x.key,x.digest]));
  for(const turn of api.assistant.turns(thread.conversation))if(turn.state==='done'){
   for(const source of turn.sources)if(source.key.startsWith('task:')&&live.get(source.key)!==source.digest)
    changedTasks.set(source.key,live.get(source.key)??'unavailable');
  }
 }
 const range=digest([t,scope,processor,policy.epoch,...(gsa?[gsa.draftId,gsa.conversation,api.modelSettings.read()?.revision]:[]),...(t.part==='check'?[baseline]:[]),[...provided],...(changedTasks.size?[[...changedTasks]]:[]),bound.filter(x=>!discoveryTasks.has(x.key)).map(x=>[x.key,x.digest,x.title])]);
 // On-demand reads keep the original authorization boundary. Rehydrate
 // only prior locators from the same range, checking the live original.
 function attach(hit:Pick<ReadSource,'key'|'title'|'link'|'text'>|undefined){
  if(!learning||!hit||!permitted(hit.key)||seen.has(hit.key))return;
  const {key,title,link,text}=hit;
  memories.push(key);seen.add(key);
  eligible.push({key,title,link,text,level:'full',digest:digest(['full',text])});
 }
 async function attachOutcome(key:string){
  if(seen.has(key)||!learning||!permitted(key))return;
  const row=api.assistant.policy.outcomeRight(key,scope.exclude);
  if(!row||row.review?.decision==='supplement')return;
  let text=row.text;
  const {taskId,record,version,kind}=row.origin;
  if(kind==='delivery'){
   const result=await api.deliveries.evidence?.(w,taskId,record,version);
   if(!result||result.basisState!=='ready'||!result.detail.completeOriginal||result.detail.supersededBy)return;
   text=result.detail.text??'';
   if(createHash('sha256').update(text).digest('hex')!==row.hash)return;
  }
  if(text.trim())attach({key,title:row.name+' · '+(kind==='self'?'自办成果':'已验收正文')+' v'+version+(policy.experiences?.[outcomeKey(row.origin)]?.declinedFormal?' · 本人已拒绝此版正式化，不再建议':''),link:'/tasks/'+taskId,text});
 }
 let staleHistory=temporaryExclusion;
 if(learning){
  attach(focus);
  for(const turn of temporaryExclusion?[]:api.assistant.contextTurns(thread.conversation)){
   if(turn.range!==range)continue;
   for(const source of turn.sources){
    if(!source.key.startsWith('memory:'))continue;
    if(source.key.startsWith('memory:outcome:'))await attachOutcome(source.key);
    if(!seen.has(source.key))attach(source.key.startsWith('memory:insight:')?
     api.assistant.policy.insight(source.key,scope.exclude):api.assistant.policy.recalled(source.key,scope.exclude));
    if(!eligible.some(x=>x.key===source.key&&x.digest===source.digest))staleHistory=true;
   }
  }
 }
 async function expand(query:string,start:number,signal?:AbortSignal,sourceStart=0){
  if(!learning||t.part==='check'||query.length<2||query.includes(':'))return;
  if(query==='@experience'){
   const candidates=api.assistant.policy.explore(scope.exclude,start);
   const page:ReadSource[]=[];
   for(const hit of candidates.slice(0,8)){
    attach(hit);
    const item=eligible.find(s=>s.key===hit.key&&s.text===hit.text);
    if(item)page.push(item);
   }
   return {page,total:start+page.length,discovery:undefined,basis:undefined,more:candidates.length>8};
  }
  // Keep the initial range stable, but an explicit lookup can also
  // resolve records committed by a previous turn in this conversation.
  const hits=api.assistant.policy.insights(query,'',scope.exclude,true);
  let discovery:{state:string;complete:boolean;next?:number}|undefined;
  const additions:typeof hits=[];
  const witnesses=new Map<string,string>();
  if(!privateTurn&&process.env.AURORA_SEMANTICA_PYTHON){
   verifyAccess();
   // Reserve part of the same 64-row budget for exact endpoints. Otherwise a
   // page boundary alone would break a declared evidence edge. Never recurse.
   const window=()=>{
    const size=discoveryLimit-16;
    const initial=api.assistant.policy.discoverable('',scope.exclude,sourceStart,size+1).filter(x=>permitted(x.key));
    const seeds=initial.slice(0,size),rows=new Map(seeds.map(x=>[x.key,x]));
    for(const seed of seeds){
     if(rows.size===discoveryLimit)break;
     for(const key of references(seed.text)){
      if(rows.has(key)||!permitted(key))continue;
      const endpoint=api.assistant.policy.insight(key,scope.exclude,false,true);
      if(endpoint)rows.set(key,endpoint);
      if(rows.size===discoveryLimit)break;
     }
    }
    return {pool:[...rows.values()],next:initial.length>size?sourceStart+size:undefined};
   };
   function references(text:string){
    const d=JSON.parse(text);
    return [d.target,d.revises,...(d.inference?.bases??[])].filter((k):k is string=>typeof k==='string'&&k.startsWith('memory:insight:'));
   }
   const initial=window(),{pool,next}=initial;
   const before=digest(initial);
   if(pool.length){
    const subset=pool.map(x=>{
     const d=JSON.parse(x.text),m=d.inference;
     return {id:x.key,version:Number(x.key.split(':')[3]),
      terms:[d.ownerCorrection,m?.method,m?.boundary,m?.counter,m?.revisit,d.quote,d.condition,d.detail].filter(Boolean),
      sources:references(x.text)};
    });
    const ranked=await discoverMemory(subset,query,()=>digest(window())===before,signal);
    if(ranked.state==='stale')throw new RootCommandError('REVISION_CONFLICT');
    discovery={state:ranked.state,complete:sourceStart===0&&ranked.complete&&next===undefined,
     ...(next===undefined?{}:{next})};
    const exact=new Set(ranked.matches.map(m=>m.id));
    hits.sort((a,b)=>Number(b.priority)-Number(a.priority)||Number(exact.has(b.key))-Number(exact.has(a.key)));
    const known=new Set(hits.map(x=>x.key));
    for(const link of ranked.links)witnesses.set(link.id,link.from);
    for(const {id} of [...ranked.matches,...ranked.related,...ranked.links]){
     if(known.has(id))continue;
     const item=pool.find(x=>x.key===id);
     if(item){additions.push(item);known.add(id);}
    }
   }
  }
  signal?.throwIfAborted();
  verifyAccess();
  const related=api.assistant.policy.recall(query,t.kind==='case'?id:parentKey.slice(5),scope.exclude,t.kind==='task'?id:undefined);
  const relatedKeys=new Set<string>();
  const originals=api.assistant.policy.outcomeKeys(query,scope.exclude).filter(permitted);
  for(const item of related){
   // Treat goal and past-use relationships as discovery only. Their
   // locators are rechecked independently of the underlying evidence.
   attach(item);
   // A Core hit may match several separate words across fields. Only
   // accept the very same authorized version, without a substring re-test.
   if(eligible.some(s=>s.key===item.key&&s.text===item.text))relatedKeys.add(item.key);
  }
  // Only materialize this directory page in the live session. Prior pages
  // stay readable by key. Rebuild ordering independently of previous reads.
  const matched=new Set([...originals,...hits.map(x=>x.key),...additions.map(x=>x.key)]);
  const base=eligible.filter(x=>!matched.has(x.key)&&(relatedKeys.has(x.key)||x.title.toLowerCase().includes(query)||x.text.toLowerCase().includes(query)));
  const ordered=[...base,...hits.filter(x=>permitted(x.key)),...originals.map(key=>({key,text:''}))];
  // Reserve space within the existing page, without outranking the first Core result.
  ordered.splice(1,0,...additions.slice(0,1));
  ordered.push(...additions.slice(1));
  const page=ordered.slice(start,start+16);
  for(const item of page){
   if(!matched.has(item.key))continue;
   if(item.key.startsWith('memory:outcome:')){
    signal?.throwIfAborted();
    await attachOutcome(item.key);
    continue;
   }
   const added=additions.some(x=>x.key===item.key);
   if(added){
    discoveryProof.set(item.key,digest(item.text));
    const from=witnesses.get(item.key);
    if(from){
     const witness=hits.find(x=>x.key===from)??additions.find(x=>x.key===from);
     if(!witness)throw new RootCommandError('REVISION_CONFLICT');
     discoveryProof.set(from,digest(witness.text));
    }
   }
   const fresh=api.assistant.policy.insight(item.key,scope.exclude,false,added);
   if(!fresh||fresh.text!==item.text)throw new RootCommandError('REVISION_CONFLICT');
   attach(fresh);
  }
  verifyAccess();
  const basis=new Map(additions.map(x=>[x.key,witnesses.has(x.key)?'来自匹配条目的有向依据，需核适用性':'获准条件或原文片段匹配，需核反例']));
  return {total:ordered.length,discovery,basis,page:page.flatMap(y=>eligible.filter(x=>x.key===y.key))};

 }
 // Supply only the current object and a small, verifiable working set.
 const caseId=t.kind==='case'?id:parentKey.slice(5);
 function choiceCase(x:ReadSource):string|undefined{
  if(x.key.startsWith('memory:insight:'))return JSON.parse(x.text).caseOnly;
  if(/^memory:[a-f0-9-]{36}:/.test(x.key)&&JSON.parse(x.text).kind==='decision')return x.key.split(':')[1];
 }
 // The task view already exposes progress:<task> as separate business
 // metadata. A grant for today's task summary alone does not cover that key.
 // Resolve on exact read only. A collaboration change revises the task and
 // therefore its existing fingerprint and any dependent preview.
 function localProgress(x:ReadSource){
  const unknown='当前资料不能核实交接';
  if(!draft||t.kind!=='case'||stale||privateTurn||!eligible.includes(x)||x.level!=='summary'||
    !x.key.startsWith('task:')||discoveryTasks.has(x.key)||grant?.mode!=='workspace'||!grant.future)return unknown;
  const task=x.key.slice(5),key='progress:'+task;
  if(!permitted(key)||scope.exclude.includes(key)||api.assistant.policy.omissions(task).length)return unknown;
  const facts=optionalProgress(()=>api.collaboration.view(w,task));
  if(!facts)return unknown;
  if(facts.item.caseId!==id||facts.item.revision!==JSON.parse(x.text).revision)throw new RootCommandError('REVISION_CONFLICT');
  const h=facts.handoffs.find(row=>row.id===facts.currentHandoffId);
  if(!h||!permitted('handoff:'+h.id)||!permitted('brief:'+task+':'+h.briefVersion)||
    scope.exclude.includes('handoff:'+h.id)||scope.exclude.includes('brief:'+task+':'+h.briefVersion))return unknown;
  verifySources.push(()=>!api.assistant.policy.omissions(task).length&&api.collaboration.view(w,task).revision===facts.revision);
  return {scope:'本机交接记录',stage:h.state.external,version:facts.revision,briefVersion:h.briefVersion,
   blocked:h.state.blocked,paused:h.state.paused};
 }
 function use(x:ReadSource){
  if(gsa&&t.kind==='case'&&x.key.startsWith('task:')&&x.level==='summary')
   return discoveryTasks.has(x.key)?'非本案任务，仅参考，主归属不变':'本案任务，是否沿用由本人选择';
  if(x.key.startsWith('impact:'))return '旧依据不可新用。仅列有记录的去向，未列出不代表无影响';
  if(x.key.includes(':supplement:'))return '退回事实与当时要求，未验收';
  if(linkedMethods.has(x.key))return '源自当前引用资料的既有方法及适用条件';
  const origin=choiceCase(x);
  if(origin){
   if(origin!==caseId)return (selectedRecords.has(x.key)?'当前引用 · ':'')+'他案当时的记录，仅核对适用条件，不作本案决定或本人偏好';
   if(x.key.startsWith('memory:insight:'))
    return JSON.parse(x.text).statedAt?'本人在本案的直接表态，按表态时间核对':'本案决定的原文摘录';
   return '本案记录的决定 · 当前有效版本，按所载期限与条件执行';
  }
  if(selectedRecords.has(x.key))return '当前说明书引用的准确版本';
  if(x.key.startsWith('memory:insight:')){
   const note=JSON.parse(x.text);
   if(note.review==='supplement')return '源自退回记录，不代表通过验收';
   if(note.kind==='agreement')return '本人约定，按原期限及范围使用';
   if(note.kind==='question')return '待核问题，相关反馈仅按实际覆盖范围提供证据';
   if(note.inference)return '有适用边界的归纳，原件为当时事实';
   if(note.kind==='method')return '可复用方法，核对适用条件';
   return '已有经验，核对条件与例外，不重复保存';
  }
  if(writing&&x.key.startsWith('brief:'))return '本次工作依据 · 当前说明书正文';
  if(x.key.startsWith('record:')){
   if(t.kind!=='case')return '当前工作引用的准确版本';
   const record=JSON.parse(x.text);
   const key='memory:'+caseId+':'+x.key.slice(7);
   let overlap=false;
   for(const prior of background){
    if(!prior.key.startsWith('memory:'))continue;
    const note=JSON.parse(prior.text),quote=note.quote??note.observation,source=note.source??prior.key;
    if(source===key||!quote||!record.content?.includes(quote))continue;
    overlap=true;
    if(api.assistant.policy.canRetell(key,source,scope.exclude))return '本案记录 · '+record.kind+'，引文重合，已核同源';
   }
   if(overlap)return '本案记录 · '+record.kind+'，引文重合，来源关系未核实';
   if(record.state!=='active')return '本案历史版本 · '+record.state;
   if(record.kind==='feedback')return '本案反馈，内容为所述经过，非系统操作回执';
   return record.kind==='decision'?'本案记录的决定 · 当前有效版本及理由':'本案原始记录 · '+record.kind;
  }
  if(x.key===owner||x.key===parentKey)return '本案资料';
 }
 // Discover from this request even if the new Case title has no shared
 // vocabulary. Keep these reads out of the durable range, as with expand().
 const requested=new Set<string>();
 const contextHits=new Set<string>();
 let discoveryText=thread.input;
 if(coveredCase&&learning&&!privateTurn&&!t.record&&thread.input.trim()){
  const current=eligible.find(x=>x.key===owner)!;
  const {expectedOutcome,background}=JSON.parse(current.text);
  // The title and an inferred method alone cannot establish relevance.
  // Match against the authorized facts separately so a long background
  // cannot push a direct user request out of the working set.
  const facts=[expectedOutcome,background].filter(Boolean).join(' ').toLowerCase().slice(0,2400);
  const terms=new Set([...facts.matchAll(/(?=(\p{Script=Han}{2}))|[a-z0-9]{3,}/gu)].map(m=>m[1]??m[0]));
  // Background can disambiguate a reference to the current work. It must
  // not by itself attach another case to an independent request. The Agent
  // still has the same authorized search port for either kind of request.
  const request=instruction.slice(0,360).toLowerCase();
  // A reference can stand in for the topic only if the rest of the
  // utterance supplies no independent subject. Otherwise require a
  // common anchor in the request, current facts and the actual source.
  const reference=instruction.match(/^(?:在|就|对|关于|针对)?(?:这次|本次|本案|此事|这个|这件事|当前事项|当前案例|此案|本事项)(?:上|中)?/u);
  const remainder=request.slice(reference?.[0].length??0).trim();
  const words=[...new Intl.Segmenter('zh',{granularity:'word'}).segment(remainder)].filter(x=>x.isWordLike);
  const elliptical=reference&&words.length<=10&&words.every(x=>/^(?:我|你|我们|该|应该|要|能|可以|可|否|如何|怎么|怎样|哪|一个|一|种|个|方案|选择|选|做|处理|决定|建议|比较|好|更|办|吗|呢|合适)$/u.test(x.segment));
  // Shared interrogative predicates do not establish a shared subject.
  // Use the object of the question, or a preceding subject if omitted.
  // Explicit lookup retains the unmodified text.
  let object=remainder;
  for(let i=words.length-2;i>=0;i--){
   const word=words[i]!,verb=words[i+1]!;
   if(!/^(如何|怎么|怎样)$/u.test(word.segment)||verb.index!==word.index+word.segment.length)continue;
   const prefix=remainder.slice(0,word.index);
   object=words[i+2]?(/[,，。；;]\s*$/u.test(prefix)?prefix:'')+remainder.slice(verb.index+verb.segment.length):prefix;
   break;
  }
  object=object.trim();
  const shared=[...terms].filter(term=>object.includes(term));
  discoveryText=elliptical?'':object;
  const contextual=elliptical||shared.length>0;
  for(const query of [...(discoveryText?[discoveryText]:[]),...(contextual&&terms.size>1?[facts]:[])]){
   const hits=[...api.assistant.policy.insights(query,thread.conversation,scope.exclude),
    ...api.assistant.policy.recall(query,id,scope.exclude,undefined,true)];
   for(const hit of hits){
    if(hit.score<2||!permitted(hit.key))continue;
    if(query===facts){
     // Personal drafts are plain text, available through authorized search.
     // They cannot attest structured Case facts, even if their text looks like JSON.
     if(hit.key.startsWith('memory:personal:'))continue;
     const data=JSON.parse(hit.text);
     const source=[data.observation,data.context,data.quote,data.condition,data.detail].join(' ').toLowerCase();
     let matches=0;
     for(const term of terms)if(source.includes(term)&&++matches===2)break;
     if(matches<2||!elliptical&&!shared.some(term=>source.includes(term)))continue;
     contextHits.add(hit.key);
    }
    attach(hit);
    requested.add(hit.key);
   }
  }
 }
 const background:ReadSource[]=[];
 if(learning&&!privateTurn&&!stale&&!thread.scope.exclude.length&&!t.record&&(!t.part||writing)){
  const current=eligible.find(x=>x.key===owner);
  if(current){
   background.push(current);
   const impact=eligible.find(x=>x.key.startsWith('impact:'));
   if(impact)background.push(impact);
   const brief=writing&&eligible.find(x=>x.key.startsWith('brief:'+id+':')&&x.level==='full');
   if(brief)background.push(brief);
   const parent=eligible.find(x=>x.key===parentKey);
   if(parent&&parent!==current)background.push(parent);
   for(const item of eligible)if(item.key===acceptedResponseKey||
     item.key.startsWith('memory:outcome:delivery:'+id+':')&&item.key.includes(':supplement:'))background.push(item);
   const direct=eligible.filter(x=>t.kind==='case'?x.key.startsWith('record:')&&x.level==='full'&&JSON.parse(x.text).state==='active':
     !!parentKey&&x.key.startsWith('memory:'+parentKey.slice(5)+':'));
   const references=eligible.filter(x=>selectedRecords.has(x.key));
   const primary=[...references,...direct.filter(x=>!selectedRecords.has(x.key))].slice(0,3);
   background.push(...primary);
   // Show distinct evidence first. Preserve the complete authorized list for lookup.
   const workText=[brief?brief.text:'',...primary.map(x=>{
    const data=JSON.parse(x.text);
    return data.observation??data.content??'';
   })].join(' ').toLowerCase();
   const anchors=new Set<string>();
   function addTerms(value:string){
    for(const m of value.toLowerCase().matchAll(/(?=(\p{Script=Han}{2}))|[a-z0-9]{3,}/gu))anchors.add(m[1]??m[0]);
   }
   addTerms(workText);
   // A brief-edit request often shares just the editing action with an old
   // record. Support short terms within a longer attested phrase, without
   // expanding to any other words in that record or narrowing active search.
   if(!brief)addTerms(discoveryText);
   else{
    const phrases=new Set([...thread.input.toLowerCase().matchAll(/(?=(\p{Script=Han}{3}))|[a-z0-9]{3,}/gu)].map(m=>m[1]??m[0]));
    for(const x of eligible){
     if(!/^memory:[a-f0-9-]{36}:/.test(x.key))continue;
     const text=String(JSON.parse(x.text).observation??'').toLowerCase();
     for(const m of text.matchAll(/(?=(\p{Script=Han}{3}))/gu))if(phrases.has(m[1]!))addTerms(m[1]!);
    }
    for(const phrase of phrases)anchors.add(phrase);
   }
   const topic=t.kind==='case'||t.kind==='task'?
    [...title.toLowerCase().matchAll(/(?=(\p{Script=Han}{2}))|[a-z0-9]{3,}/gu)].map(m=>m[1]??m[0]):[];
   function relevant(x:ReadSource){
    if(linkedMethods.has(x.key)||selectedRecords.has(x.key)||contextHits.has(x.key))return true;
    if(!x.key.startsWith('memory:insight:')&&!/^memory:[a-f0-9-]{36}:/.test(x.key))return false;
    const note=JSON.parse(x.text),source=note.source??x.key;
    if(note.kind==='agreement'||note.caseOnly===caseId||caseId&&source.startsWith('memory:'+caseId+':')||
       source.startsWith('memory:outcome:delivery:'+id+':')||source.startsWith('memory:outcome:self:'+id+':'))return true;
    // The wording of a suggested method cannot establish its own relevance.
    const text=[note.observation,note.quote].join(' ').toLowerCase();
    // A Case name plus one incidental bigram is too weak for an unsolicited
    // cross-Case suggestion. Keep the original accessible through search.
    let matched=0;
    for(const term of anchors)if(text.includes(term)&&
     (brief||term.length>=3||workText.includes(term)||++matched===2||
      topic.some(a=>x.title.toLowerCase().includes(a))||
      [note.inference?.method,note.inference?.boundary,note.context,note.condition].some(s=>s?.toLowerCase().includes(term))))return true;
    return false;
   }
   const origins=new Set(primary.map(x=>x.key.startsWith('record:')?'memory:'+id+':'+x.key.slice(7):x.key));
   const priority:ReadSource[]=[],methods:ReadSource[]=[],other:ReadSource[]=[],decisions:ReadSource[]=[];
   for(const x of eligible){
    if(!x.key.startsWith('memory:')||(!requested.has(x.key)&&!catalog.some(row=>row.key===x.key))||!relevant(x))continue;
    const origin=choiceCase(x);
    if(!x.key.startsWith('memory:insight:')){
     if(origin&&origin!==caseId&&!x.key.includes('@'))decisions.push(x);
     continue;
    }
    if(origin&&origin!==caseId)continue;
    const note=JSON.parse(x.text);
    // An exact copy of a decision already supplied in full is not a
    // second choice. Preserve new statements, qualifications and corrections.
    if(note.kind==='choice'&&!note.statedAt&&!note.ownerCorrection&&!note.revises&&
     !note.inference&&!note.target&&primary.some(r=>{
      const key=r.key.startsWith('record:')?'memory:'+id+':'+r.key.slice(7):r.key;
      if(key!==note.source||r.text.length>720||r.level!=='full')return false;
      const data=JSON.parse(r.text);
      return note.quote===(data.content??data.observation)&&(!note.condition||note.condition===(data.detail??data.context));
     }))continue;
    if(note.statedAt||note.revises||note.ownerCorrection||note.kind==='counter'||note.inference?.counter||note.kind==='agreement')priority.push(x);
    else if(note.inference)methods.push(x);
    else other.push(x);
   }
   // An inference carries its original excerpt. Prefer it to a second
   // rendering of that source, without equating separate identical records.
   const linked=methods.filter(x=>linkedMethods.has(x.key));
   const selected=[...priority,...linked].slice(0,3),notes=[...methods.filter(x=>!linkedMethods.has(x.key)),...other];
   const shownMethods=new Set(selected.filter(x=>JSON.parse(x.text).inference).map(x=>JSON.parse(x.text).source));
   for(const x of selected)origins.add(JSON.parse(x.text).source);
   function take(list:ReadSource[]){
    while(list.length&&selected.length<3){
     const item=list.shift()!;
     const note=item.key.startsWith('memory:insight:')?JSON.parse(item.text):undefined;
     const source=note?.retells??note?.source??item.key;
     // Only a *selected* method can cover the original. An unshown
     // whole-record quote cannot compensate for a prioritized excerpt.
     if(!note){
      const body=JSON.parse(item.text).observation;
      const covers=(x:ReadSource)=>{
       const data=JSON.parse(x.text);
       return data.inference&&data.source===source&&data.quote===body;
      };
      if(selected.some(covers))continue;
      if(!shownMethods.has(source)){
       const full=notes.findIndex(covers);
       if(full>=0){
        selected.push(notes.splice(full,1)[0]!);
        shownMethods.add(source);
        origins.add(source);
        break;
       }
      }
     }
     if(note?.inference){
      if(shownMethods.has(source))continue;
      shownMethods.add(source);
     }else if(origins.has(source)&&(note?note.kind==='method'||note.kind==='observation':!shownMethods.has(source)))continue;
     origins.add(source);
     selected.push(item);
     break;
    }
   }
   while((decisions.length||notes.length)&&selected.length<3){
    take(decisions);take(notes);
   }
   // Keep the same eligible set and size. Group a directly supported
   // method with the draft it qualifies, without changing tool availability.
   const adjacent=brief?selected.filter(x=>linkedMethods.has(x.key)):[];
   if(brief&&adjacent.length)background.splice(background.indexOf(brief)+1,0,...adjacent);
   background.push(...selected.filter(x=>!adjacent.includes(x)));
  }
 }
 return {maySelectGoal:(key:string)=>!!gsa&&!scope.exclude.includes(key)&&permitted(key),gsa:draft,historicalReads,omitted,use,localProgress,background,decisionReferences,coveredCase,privateTurn,restore,focus:focus?.key,expand,staleHistory,learning,associations:new Map<string,'background'|'conflict'>(),carried:new Set<string>(),dependencyKeys,passages:[] as string[],locked,title,stale,catalog,allowed,eligible,manualOnly,verifyAccess,reviewedBaseline,mirrorsSaved,baseline:digest([t,baseline]),digest:range};
}
