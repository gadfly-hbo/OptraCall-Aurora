import {outcomeKey} from '../shared/knowledge-impact.ts';
import {rankMemory} from './memory-projection.ts';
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

export const digest=(data:unknown)=>createHash('sha256').update(canonical(data)).digest('hex');
// Keep exact selection identity without putting an entire serialized reference in the tool key.
export function materialSourceKey(m:Pick<import('../shared/material-contracts.ts').MaterialReference,'key'|'reference'>){
 const r=m.reference;
 return 'material:'+(r.kind==='knowledge'?r.id+':'+r.version+':':'')+digest(m.key);
}
const idPattern=/^[a-f0-9-]{36}$/u;
function invalid():never{throw new RootCommandError('INVALID_INPUT');}
function positive(n:unknown){return typeof n==='number'&&Number.isSafeInteger(n)&&n>0;}
function validate(t:Topic,w:string){
 if(!t||Object.keys(t).some(k=>!['kind','object','version','part','record','revision'].includes(k))||
    !['workspace','case','task','goal','knowledge'].includes(t.kind)||!positive(t.version)||
    typeof t.object!=='string'||!idPattern.test(t.object)||t.kind==='workspace'&&(t.object!==w||t.version!==1))invalid();
 const allowed=t.kind==='task'?['extract','reflection','check','delivery','handoff','brief','draft','writing']:t.kind==='case'?['strategy','plan']:t.kind==='workspace'?['personal','goalDraft','compose','portfolio','library','daily']:t.kind==='knowledge'?['interpret']:[];
 if(t.part!==undefined&&!allowed.includes(t.part))invalid();
 if(['strategy','extract','reflection','check','delivery','handoff','personal','compose','daily'].includes(t.part??'')?typeof t.record!=='string'||!idPattern.test(t.record):t.record!==undefined)invalid();
 if(t.part==='draft'?!positive(t.revision):t.revision!==undefined)invalid();
}
export type ReadSource=Source&{text:string};
export function metadata({text:_text,...source}:ReadSource){return source;}
export async function collectSources(api:AssistantAccess,w:string,thread:Thread){
 const {target:t}=thread;
 let {scope}=thread;
 validate(t,w);
 const {object:id,version:v}=t;
 const {workspace}=api.workspaceSettings.read(w);
 const policy=api.assistant.policy.read(),grant=policy.grant;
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
 const privateTurn=temporaryExclusion||/(?:不要|不许|禁止|不得|别|不必|不用|无需|不再)[^。！？；\n]*(?:记|保存|保留|学习|留存|沉淀|提炼)|不(?:留|记|保存|学习|保留)/u.test(thread.input);
 const writing=t.part==='writing',owner=t.kind+':'+id;
 const extracting=t.part==='extract'||t.part==='reflection',library=t.part==='library';
 if(t.part==='interpret'&&(scope.include.length||scope.temporary)||
    (extracting||library)&&(scope.temporary||scope.include.some(k=>!/^knowledge:[0-9a-f-]{36}:[1-9][0-9]*$/u.test(k))))invalid();
 const origins=new Map<string,import('../shared/knowledge-contracts.ts').Outcome>();
 const checks:Promise<boolean>[]=[];
 const memories:string[]=[];
 let parentKey='';
 let checkRevision:number|undefined;
 const checkInputs=new Set<string>();
 const local=(key:string)=>policy.limits[key]?.mode==='local';
 const allowed:ReadSource[]=[],catalog:Source[]=[];
 let title=workspace.name,stale=false,baseline:unknown=null;
 let reviewedBaseline:string|undefined,mirrorsSaved=false;
 const seen=new Set<string>();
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
 function verifyAccess(){
  const current=day();
  if(current<from||until&&current>until)throw new RootCommandError('REVISION_CONFLICT');
  if(checkRevision!==undefined&&api.get('task',w,id).revision!==checkRevision)throw new RootCommandError('REVISION_CONFLICT');
  if(canonical(api.assistant.read(thread.conversation).scope)!==canonical(thread.scope))throw new RootCommandError('REVISION_CONFLICT');
  if(api.assistant.policy.read().epoch!==policy.epoch||api.processor?.()!==processor)throw new RootCommandError('REVISION_CONFLICT');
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
   if(!f||grant&&!grant.business||[task,f.parent,source].some(k=>k&&(local(k)||policy.limits[k]?.mode==='current'&&k!==owner&&k!==parentKey||scope.exclude.includes(k)||grant?.excluded?.includes(k))))return false;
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
      (!('caseId' in x.reference)||!local('case:'+x.reference.caseId))&&x.reference.kind!=='task_brief'&&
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
   (!('caseId' in r)||!local('case:'+r.caseId))&&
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
  else if(t.part==='daily')title='梳理工作';
  else if(t.part==='portfolio')title='所选 Case';
  else if(library)title='知识资产';
  else attention();
 }else if(t.kind==='case'){
  const item=api.get('case',w,id),link='/cases/'+id;
  title=item.name;baseline=item.revision;
  if(t.part==='strategy'){
   const s=api.strategies.history(w,id,t.record!).find(x=>x.version===v);
   if(!s)throw new RootCommandError('NOT_FOUND');
   title=s.name;baseline=[item.revision,s.revision];
   add('strategy:'+s.id+':'+v,title+' v'+v,link+'?strategyId='+s.id+'&strategyVersion='+v,'full',{name:s.name,body:s.body,state:s.state,version:v});
  }else{
   stale=v!==item.revision||t.part==='plan'&&item.status==='closed';
   add('case:'+id,item.name+' · r'+item.revision,link,'summary',{name:item.name,code:item.code,background:item.background,
    expectedOutcome:item.expectedOutcome,priority:item.priority,status:item.status,round:item.round});
   try{
    const view=api.strategies.view(w,id);
    for(const s of view.strategies)add('strategy:'+s.id+':'+s.version,s.name+' v'+s.version,link+'?strategyId='+s.id+'&strategyVersion='+s.version,'full',{version:s.version,body:s.body,state:s.state});
    for(const {item:x} of view.tasks){
     const key='task:'+x.id;
     if(t.part!=='plan'){
      add(key,x.name,'/tasks/'+x.id,'metadata',{name:x.name,code:x.code,status:x.status,dueDate:x.dueDate,revision:x.revision});
      continue;
     }
     if(policy.limits[key]?.mode==='local'||policy.limits[key]?.mode==='current')continue;
     // Offer version locators only, never a delivery body, path, title or attachment.
     const results=grant?.business&&(grant.future||grant.keys.includes(key))&&!grant.excluded?.includes(key)&&
       !scope.exclude.includes(key)&&!local(owner)?api.deliveries.list(w,x.id).deliveries.map(d=>({
        id:d.id,version:d.version,kind:d.kind,briefVersion:d.briefVersion,decision:d.review?.decision,
        superseded:!!d.supersededBy,recordedAt:d.recordedAt
       })):[];
     add(key,x.name,'/tasks/'+x.id,'summary',{name:x.name,code:x.code,status:x.status,dueDate:x.dueDate,revision:x.revision,
      summary:x.summary,purpose:x.purpose,owner:x.owner?.name,results});
    }
   }catch(e){unavailable('case-actions','策略与行动',e);}
   try{
    for(const r of api.caseRecords.view(w,id).records)add('record:'+r.id+':'+r.version,r.code+' · v'+r.version,link+'?caseRecord='+r.id+'&version='+r.version,'full',
     {kind:r.kind,state:r.state,content:r.content,detail:r.detail,factAt:r.factAt,recordedAt:r.recordedAt});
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
   if(t.part!=='plan')attention(id);
   else if(grant?.knowledge&&policy.discovery&&!policy.limits[owner]&&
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
    add(key,(response?'补交':'交付')+' v'+v+' · '+(hasReceipt?'实际采用':'仅本地核对')+'说明书 v'+basis.brief.version,
     link+'?tab=delivery&delivery='+d.id+'&version='+v,'full',
     {basis:hasReceipt?'本轮实际采用':'仅本地核对，无采用事实',requirements:basis.brief.body,
      briefVersion:basis.brief.version,kind:d.kind,prior,report});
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
   const selected=writing?b.draft??b.current:t.part==='draft'?b.draft:t.part==='brief'?api.briefs.version(w,id,v).version:b.current;
   if(t.part==='draft'&&(!b.draft||b.draft.baseVersion!==v||b.draft.revision!==t.revision))stale=true;
   if(!t.part&&x.revision!==v)stale=true;
   for(const m of selected?.materials??[]){
    if(m.reference.kind!=='knowledge')continue;
    if(scope.exclude.includes('material:'+m.key)||scope.exclude.includes(materialSourceKey(m))||grant?.excluded?.includes(materialSourceKey(m)))excluded.add(m.reference.id);
    // A metadata link is not itself an excerpt grant. The previous assistant
    // may still request that exact original through an explicit, separate choice.
    const explicit=!writing&&m.range.kind==='metadata'&&scope.include.includes('knowledge:'+m.reference.id+':'+m.reference.version);
    if(m.range.kind!=='full'&&!explicit)limited.add(m.reference.id);
   }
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
   if(selected&&!(t.part==='draft'&&stale)){
    const outsideExcerpt=grant?.mode==='case'&&selected.materials?.some(m=>materialSourceKey(m)!==grant.excerpt);
    if(outsideExcerpt||!readableBody(selected.materials,selected.body))add('brief:'+id+':'+v,'说明书依据待核对','','denied','');
    else if('baseVersion' in selected)brief(selected.body,selected.baseVersion,selected.revision);
    else brief(selected.body,selected.version);
    for(const m of selected.materials??[]){
     const key=materialSourceKey(m);
     if(scope.exclude.includes('material:'+m.key))continue;
     try{
      if(m.reference.kind==='delivery'||m.reference.kind==='task_brief'||m.origin?.kind==='package'||m.reference.kind==='knowledge'&&m.range.kind!=='full'&&!localOnly(m.reference.id,m.reference.version)){add(key,m.versionLabel,'','denied','资料提供权待核对');continue;}
      if('caseId' in m.reference&&local('case:'+m.reference.caseId))continue;
      const p=await api.materials.read(w,m.reference,m.range);
      if(p.snapshot.sourceFingerprint!==m.sourceFingerprint||p.state!=='ready')throw Error();
      const r=m.reference;
      if(r.kind==='knowledge'&&m.range.kind==='full'){knowledge(r.id,r.version);continue;}
      add(key,m.title+' · '+m.versionLabel,link,m.range.kind,p.snapshot.body??'仅元数据');
     }catch(e){unavailable(key,m.title,e);}
    }
    for(const r of selected.references){
     if(r.kind==='input'){add('input:'+r.id,r.title,link,'metadata',{title:r.title,note:r.note});continue;}
     if(local('case:'+r.caseId))continue;
     const key='record:'+r.recordId+':'+r.version;
     try{
      const ref={workspaceId:w,caseId:r.caseId,version:r.version,recordId:r.recordId};
      if(r.kind==='agreement'){add(key,'历史项目约定 v'+r.version,link,'metadata','历史准确版，仅供原入口核对。');continue;}
      const p=await api.materials.read(w,{...ref,kind:r.kind==='decision'?'case_record':'case_planning'});
      if(p.state!=='ready')throw Error();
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
  if((daily||progress)&&key.startsWith('task:')&&object){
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
  (!!grant&&(grant.processor!==digest(processor??'')||(attachedOnly||['work','once'].includes(grant.mode))&&grant.object!==owner));
 function permitted(key:string){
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
 if(!(await Promise.all(checks)).every(Boolean))throw new RootCommandError('REVISION_CONFLICT');
 let learning:Learning|undefined;
 if((!temporaryExclusion||precise)&&!locked&&processor&&!parentExcluded&&!scope.temporary&&!scope.include.length&&!policy.limits[owner]&&!policy.limits[parentKey]&&
    !scope.exclude.includes(parentKey)&&(t.kind==='case'||t.kind==='task'||t.kind==='workspace'&&grant?.memory===true&&!t.part)&&(!t.part||writing||t.part==='plan')){
  if(policy.state==='active'&&policy.discovery&&grant?.mode==='workspace'&&grant.business&&grant.future&&
     !scope.exclude.includes(owner)&&!grant.excluded?.includes(owner)){
   learning={epoch:policy.epoch,items:new Map(),changes:new Map()};
   for(const item of api.assistant.policy.insights(title,thread.conversation,scope.exclude)){
    if(!permitted(item.key))continue;
    memories.push(item.key);
    add(item.key,item.title,item.link,'full',item.text);
   }
  }
  for(const item of api.assistant.policy.recall(title,t.kind==='case'?id:parentKey.slice(5),scope.exclude,t.kind==='task'?id:undefined)){
   if(!permitted(item.key))continue;
   memories.push(item.key);
   add(item.key,item.title,item.link,'full',item.text);
  }
 }
 const eligible=allowed.filter(s=>permitted(s.key)).filter(s=>!['denied','unavailable','missing'].includes(s.level)&&
  (!parentExcluded||s.key==='temporary'||s.key.startsWith('guide:')));
 // Current commands cannot persist a new knowledge dependency without silently
 // changing the user's selected references. Keep these suggestions read-only.
 const manualOnly=extracting||library||t.part==='interpret'?true:writing?scope.include.length>0||!!scope.temporary:provided.size>0;
 const dependencyKeys=[...provided.keys()].map(x=>'knowledge:'+x);
 const referBack=learning&&/^(?:重新启用这条|恢复这条|把这条|将这条|恢复使用这条|确认删除这条|我没说|我没有说|我并没有说|只适用|仅适用|仅限|不适用|以后停用这条|停用这条|先不看)/u.test(instruction);
 const last=referBack?prior():undefined;
 const restore=last&&/^(?:重新启用|恢复使用|恢复)这条/.test(instruction)?api.assistant.policy.restoreKey(last,scope.exclude):undefined;
 const focus=last?api.assistant.policy.focus(last,scope.exclude):undefined;
 const range=digest([t,scope,processor,policy.epoch,...(t.part==='check'?[baseline]:[]),[...provided],eligible.map(x=>[x.key,x.digest,x.title])]);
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
  if(!row)return;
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
 async function expand(query:string,start:number,signal?:AbortSignal){
  if(!learning||query.length<2||query.includes(':'))return;
  if(query==='@experience'){
   const candidates=api.assistant.policy.explore(scope.exclude,start);
   const page:ReadSource[]=[];
   for(const hit of candidates.slice(0,8)){
    attach(hit);
    const item=eligible.find(s=>s.key===hit.key&&s.text===hit.text);
    if(item)page.push(item);
   }
   return {page,total:start+page.length,more:candidates.length>8};
  }
  // Keep the initial range stable, but an explicit lookup can also
  // resolve records committed by a previous turn in this conversation.
  const hits=api.assistant.policy.insights(query,'',scope.exclude,true);
  if(hits.length>1&&process.env.AURORA_SEMANTICA_PYTHON){
   const subset=hits.slice(0,32).map(x=>{
    const data=JSON.parse(x.text);
    return {id:x.key,version:Number(x.key.split(':')[3]),terms:[data.ownerCorrection,data.inference?.method,data.inference?.boundary,data.inference?.counter,data.inference?.revisit,data.quote,data.condition].filter(Boolean)};
   });
   const ranked=await rankMemory(subset,query,r=>api.assistant.policy.currentMemory(r.id,scope.exclude),undefined,signal);
   if(ranked.state==='stale')throw new RootCommandError('REVISION_CONFLICT');
   const exact=new Set(ranked.matches.map(m=>m.id));
   hits.sort((a,b)=>Number(b.priority)-Number(a.priority)||Number(exact.has(b.key))-Number(exact.has(a.key)));
  }
  signal?.throwIfAborted();
  verifyAccess();
  const related=api.assistant.policy.recall(query,t.kind==='case'?id:parentKey.slice(5),scope.exclude,t.kind==='task'?id:undefined);
  const aliases=new Set<string>();
  const originals=api.assistant.policy.outcomeKeys(query,scope.exclude).filter(permitted);
  for(const item of related){
   // Treat goal and past-use relationships as discovery only. Their
   // locators are rechecked independently of the underlying evidence.
   if(item.key.includes('@'))aliases.add(item.key);
   attach(item);
  }
  // Only materialize this directory page in the live session. Prior pages
  // stay readable by key. Rebuild ordering independently of previous reads.
  const matched=new Set([...originals,...hits.map(x=>x.key)]);
  const base=eligible.filter(x=>!matched.has(x.key)&&(aliases.has(x.key)||x.title.toLowerCase().includes(query)||x.text.toLowerCase().includes(query)));
  const ordered=[...base,...hits.filter(x=>permitted(x.key)),...originals.map(key=>({key,text:''}))];
  const page=ordered.slice(start,start+16);
  for(const item of page){
   if(!matched.has(item.key))continue;
   if(item.key.startsWith('memory:outcome:')){
    signal?.throwIfAborted();
    await attachOutcome(item.key);
    continue;
   }
   const fresh=api.assistant.policy.insight(item.key,scope.exclude);
   if(!fresh||fresh.text!==item.text)throw new RootCommandError('REVISION_CONFLICT');
   attach(fresh);
  }
  return {total:ordered.length,page:page.flatMap(y=>eligible.filter(x=>x.key===y.key))};

 }
 return {privateTurn,restore,focus:focus?.key,expand,staleHistory,learning,associations:new Map<string,'background'|'conflict'>(),carried:new Set<string>(),dependencyKeys,passages:[] as string[],locked,title,stale,catalog,allowed,eligible,manualOnly,verifyAccess,reviewedBaseline,mirrorsSaved,baseline:digest([t,baseline]),digest:range};
}
