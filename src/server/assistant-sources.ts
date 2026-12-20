import type {AssistantAccess} from './assistant-tools.ts';
import {createHash} from 'node:crypto';
import type {Thread,Topic,Source} from '../shared/assistant.ts';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {productGuides} from '../shared/product-guides.ts';
import {RootCommandError} from './root-commands.ts';
import {canonical} from './reliable-operations.ts';

export const digest=(data:unknown)=>createHash('sha256').update(canonical(data)).digest('hex');
const idPattern=/^[a-f0-9-]{36}$/u;
function invalid():never{throw new RootCommandError('INVALID_INPUT');}
function positive(n:unknown){return typeof n==='number'&&Number.isSafeInteger(n)&&n>0;}
function validate(t:Topic,w:string){
 if(!t||Object.keys(t).some(k=>!['kind','object','version','part','record','revision'].includes(k))||
    !['workspace','case','task','goal','knowledge'].includes(t.kind)||!positive(t.version)||
    typeof t.object!=='string'||!idPattern.test(t.object)||t.kind==='workspace'&&(t.object!==w||t.version!==1))invalid();
 const allowed=t.kind==='task'?['delivery','handoff','brief','draft']:t.kind==='case'?['strategy']:[];
 if(t.part!==undefined&&!allowed.includes(t.part))invalid();
 if(['strategy','delivery','handoff'].includes(t.part??'')?typeof t.record!=='string'||!idPattern.test(t.record):t.record!==undefined)invalid();
 if(t.part==='draft'?!positive(t.revision):t.revision!==undefined)invalid();
}
export type ReadSource=Source&{text:string};
export function metadata({text:_text,...source}:ReadSource){return source;}
export async function collectSources(api:AssistantAccess,w:string,thread:Thread){
 const {target:t,scope}=thread;
 validate(t,w);
 const {object:id,version:v}=t;
 const {workspace}=api.workspaceSettings.read(w);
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
  try{
   const h=api.workspaceHub(w);
   const pending=h.attention.filter(a=>a.mine&&(!caseId||a.caseId===caseId));
   const activity=h.activity.filter(a=>!caseId||a.objectId===caseId||h.tasks.some(x=>x.caseId===caseId&&x.id===a.objectId));
   add('summary','本人待处理与近期记录','/mail','summary',{complete:h.attentionComplete,remote:h.remote,
    pending:pending.length,shown:Math.min(pending.length,30),incomplete:h.incomplete.length});
   for(const a of pending.slice(0,30))add('attention:'+a.id,a.title,a.path,'metadata',
    {object:a.objectName,reason:a.reason,next:a.nextStep,urgent:a.urgent,at:a.recordedAt});
   for(const a of activity.slice(0,15))add('activity:'+a.id,a.title,a.path,'metadata',{action:a.action,at:a.recordedAt});
  }catch(e){unavailable('summary','本人待处理与近期记录',e);}
 }
 const rights=new Map<string,boolean>(),provided=new Set<string>();
 // Material and goal resolution can yield. Recheck transitive restrictions
 // synchronously at the point of use, including inside the draft transaction.
 function verifyAccess(){
  if(canonical(api.assistant.read(thread.conversation).scope)!==canonical(scope))throw new RootCommandError('REVISION_CONFLICT');
  for(const object of provided)if(api.knowledge.management.view(w,object).state.outboundBlocked)throw new RootCommandError('REVISION_CONFLICT');
 }
 function localOnly(object:string,version:number):boolean{
  const key=object+':'+version;
  if(rights.has(key))return rights.get(key)!;
  if(rights.size>=256)return false;
  rights.set(key,false);
  if(api.knowledge.management.view(w,object).state.outboundBlocked)return false;
  const s=api.knowledge.version(w,object,version).version.snapshot;
  const ok=(s.sources??[]).every(x=>x.reference.kind==='knowledge'&&x.origin.kind==='knowledge'&&localOnly(x.reference.id,x.reference.version))&&
    (s.materials??[]).every(x=>x.origin?.kind!=='package'&&x.reference.kind!=='delivery'&&
      (x.reference.kind!=='knowledge'||localOnly(x.reference.id,x.reference.version)));
  if(ok)provided.add(object);
  rights.set(key,ok);return ok;
 }
 function knowledge(object:string,version:number){
  const key='knowledge:'+object+':'+version;
  try{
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
 function brief(body:string,version:number,revision?:number){
  const name=revision?'编辑稿 r'+revision+' · 基于 v'+version:'保存版 v'+version;
  add('brief:'+id+':'+version+(revision?':'+revision:''),name,'/tasks/'+id+'?tab=brief'+(revision?'':'&version='+version),'full',body);
 }
 if(t.kind==='workspace'){
  attention();
 }else if(t.kind==='case'){
  const item=api.get('case',w,id),link='/cases/'+id;
  title=item.name;baseline=item.revision;
  if(t.part==='strategy'){
   const s=api.strategies.history(w,id,t.record!).find(x=>x.version===v);
   if(!s)throw new RootCommandError('NOT_FOUND');
   title=s.name;baseline=[item.revision,s.revision];
   add('strategy:'+s.id+':'+v,title+' v'+v,link+'?strategyId='+s.id+'&strategyVersion='+v,'full',{name:s.name,body:s.body,state:s.state,version:v});
  }else{
   stale=v!==item.revision;
   add('case:'+id,item.name+' · r'+item.revision,link,'summary',{name:item.name,code:item.code,background:item.background,
    expectedOutcome:item.expectedOutcome,priority:item.priority,status:item.status,round:item.round});
   try{
    const view=api.strategies.view(w,id);
    for(const s of view.strategies)add('strategy:'+s.id+':'+s.version,s.name+' v'+s.version,link+'?strategyId='+s.id+'&strategyVersion='+s.version,'full',{version:s.version,body:s.body,state:s.state});
    for(const {item:x} of view.tasks)add('task:'+x.id,x.name,'/tasks/'+x.id,'metadata',{name:x.name,code:x.code,status:x.status,dueDate:x.dueDate,revision:x.revision});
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
   attention(id);
  }
 }else if(t.kind==='task'){
  const x=api.get('task',w,id),link='/tasks/'+id;
  title=x.name;
  const parent=x.caseId?api.get('case',w,x.caseId):null;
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
  add('task:'+id,title+' · r'+x.revision,link,'metadata',
   {name:title,code:x.code,priority:x.priority,status:x.status,dueDate:x.dueDate,summary:x.summary,purpose:x.purpose,currentSaved:current});
  try{
   const facts=api.collaboration.view(w,id);
   const handoff=facts.handoffs.find(h=>h.id===(t.part==='handoff'?t.record:facts.currentHandoffId));
   add('progress:'+id,'本地交接进展 · 未请求外部服务',link+'?tab=dispatch'+(handoff?'&handoff='+handoff.id:''),'metadata',
    {remote:'未请求外部服务',priorHistoryUnknown:facts.priorHistoryUnknown,
     current:handoff?{sequence:handoff.sequence,briefVersion:handoff.briefVersion,...handoff.state}:null});
  }catch(e){unavailable('progress:'+id,'本地交接进展',e);}
  if(t.part==='delivery'){
   const d=api.deliveries.metadata(w,id,t.record!,v);
   add('delivery:'+d.id+':'+v,d.title+' v'+v,link+'?tab=delivery&delivery='+d.id+'&version='+v,'summary',
    {summary:d.summary,done:d.done,notDone:d.notDone,limits:d.limits,basis:d.basis.kind,briefVersion:d.basis.brief.version,kind:d.kind,at:d.recordedAt,files:'未提供附件'});
   brief(d.basis.brief.body,d.basis.brief.version);
  }else if(t.part==='handoff'){
   const h=api.collaboration.handoff(w,id,t.record!).handoff;
   if(h.sequence!==v)invalid();
   const {body,version}=h.snapshot.brief;
   add('handoff:'+h.id,'交接 #'+h.sequence+' · 说明书 v'+version,link+'?tab=dispatch&handoff='+h.id,'full',body);
  }else{
   const selected=t.part==='draft'?b.draft:t.part==='brief'?api.briefs.version(w,id,v).version:b.current;
   if(t.part==='draft'&&(!b.draft||b.draft.baseVersion!==v||b.draft.revision!==t.revision))stale=true;
   if(!t.part&&x.revision!==v)stale=true;
   if(selected&&!(t.part==='draft'&&stale)){
    if('baseVersion' in selected)brief(selected.body,selected.baseVersion,selected.revision);
    else brief(selected.body,selected.version);
    for(const m of selected.materials??[]){
     const key='material:'+m.key;
     try{
      if(m.reference.kind==='delivery'||m.origin?.kind==='package'||m.reference.kind==='knowledge'&&m.range.kind!=='full'&&!localOnly(m.reference.id,m.reference.version)){add(key,m.versionLabel,'','denied','资料提供权待核对');continue;}
      const p=await api.materials.read(w,m.reference,m.range);
      if(p.snapshot.sourceFingerprint!==m.sourceFingerprint||p.state!=='ready')throw Error();
      const r=m.reference;
      if(r.kind==='knowledge'&&m.range.kind==='full'){knowledge(r.id,r.version);continue;}
      add(key,m.title+' · '+m.versionLabel,link,m.range.kind,p.snapshot.body??'仅元数据');
     }catch(e){unavailable(key,m.title,e);}
    }
    for(const r of selected.references){
     if(r.kind==='input'){add('input:'+r.id,r.title,link,'metadata',{title:r.title,note:r.note});continue;}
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
 for(const key of scope.include){
  if(seen.has(key))continue;
  const [,object,version]=key.split(':');
  if(t.kind==='workspace'&&object&&idPattern.test(object)&&key==='focus:'+object){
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
 if(scope.temporary)add('temporary','本对话补充材料','','full',scope.temporary);
 for(const g of productGuides)add('guide:'+g.id,g.title+' · '+g.version,'/help?guide='+g.id+'&version='+g.version,'full',{title:g.title,summary:g.summary,steps:g.steps});
 return {title,stale,catalog,allowed,verifyAccess,reviewedBaseline,mirrorsSaved,baseline:digest([t,baseline]),digest:digest([t,scope,allowed.map(x=>[x.key,x.digest])])};
}
