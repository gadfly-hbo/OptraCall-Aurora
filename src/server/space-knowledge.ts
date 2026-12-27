import {createHash} from 'node:crypto';
import type {CoreCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {KnowledgeReceptionCommands} from './knowledge-reception.ts';
import type {SemanticResult} from '../shared/semantic-contracts.ts';
import {knowledgeNotebook,noteInput,type Origin} from './knowledge-notebook.ts';
import {emptyKnowledgeSnapshot,knowledgeDraft,type KnowledgeDraftSnapshot,type KnowledgeVersion} from '../shared/knowledge-contracts.ts';
import {reports} from './space-reports.ts';
import type {MaterialSelection} from '../shared/material-contracts.ts';

type Input=Record<string,unknown>;
type Step=(n?:number)=>{workspaceId:string;operationId:string};
type ReviewAccess={
 basis: (o:import('../shared/knowledge-contracts.ts').Outcome)=>ReturnType<typeof import('./knowledge-impact.ts').outcomeFact>;
 policy:()=>ReturnType<typeof import('./assistant-policy.ts').readPolicy>;
};
export type KnowledgeAccess=ReviewAccess&{
 semantic:(q:string)=>Promise<Pick<SemanticResult,'state'|'items'>>;receptions:Pick<KnowledgeReceptionCommands,'directory'>};
const hash=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
function check(value:unknown,error='REVISION_CONFLICT'):asserts value{if(!value)throw Error(error);}
function text(value:unknown,max=200){
 check(typeof value==='string'&&value.length<=max,'INVALID_INPUT');return value;
}
function number(value:unknown){
 check(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0,'INVALID_INPUT');return value;
}
const reference=(v:KnowledgeVersion)=>({kind:'knowledge' as const,workspaceId:v.workspaceId,id:v.id,version:v.version,fingerprint:v.fingerprint});

// Expand historical business links by the recorded version, never by today's
// agreement. For extraction keep knowledge as a source, not a copy of its body.
type Ref=MaterialSelection['reference'];
export function businessInputs(c:CoreCommands,w:string,initial:Ref[],deep?:ReviewAccess){
 const refs=new Map<string,Ref>();
 function add(r:Ref){
  check(r.workspaceId===w,'INVALID_REFERENCE');
  const key=JSON.stringify(r);
  if(refs.has(key))return;
  check(refs.size<256,'MATERIAL_UNAVAILABLE');
  refs.set(key,r);
  if(r.kind==='case_planning'||r.kind==='case_record'){
   const service=r.kind==='case_planning'?c.casePlanning:c.caseRecords;
   const record=service.history(w,r.caseId,r.recordId).versions.find(x=>x.version===r.version);
   check(record,'MATERIAL_UNAVAILABLE');
   for(const m of record.materials??[])add(m.reference);
  }else if(r.kind==='task_brief'){
   for(const m of c.briefs.version(w,r.taskId,r.version).version.materials??[])add(m.reference);
  }else if(r.kind==='delivery'){
   const d=c.deliveries.selectedMaterial(w,r.taskId,r.deliveryId,r.version,r.materialId);
   check(d.content.id===r.contentId,'MATERIAL_UNAVAILABLE');
   add({kind:'task_brief',workspaceId:w,taskId:r.taskId,version:d.delivery.basis.brief.version});
  }else if(deep&&r.kind==='knowledge'){
   const v=c.knowledge.version(w,r.id,r.version).version;
   check(v.fingerprint===r.fingerprint,'MATERIAL_UNAVAILABLE');
   for(const o of v.snapshot.outcomes??[]){
    const fact=deep.basis(o);
    check(fact,'MATERIAL_UNAVAILABLE');
    add({kind:'task_brief',workspaceId:w,taskId:o.taskId,version:fact.brief});
   }
   for(const m of v.snapshot.materials??[])add(m.reference);
   for(const s of v.snapshot.sources??[])if(s.reference.kind!=='package')add(s.reference);
  }
 }
 for(const r of initial)add(r);
 return [...refs.values()];
}

export function sourceRules(c:CoreCommands,w:string,access:ReviewAccess,refs:Ref[]){
 const policy=access.policy();
 const blocked=(key:string)=>policy.limits[key]?.mode==='local'||!!policy.limits[key]?.outbound;
 let limited=false;
 const limits=[];
 for(const r of businessInputs(c,w,refs,access)){
  if(r.kind==='knowledge'){
   const view=c.knowledge.management.view(w,r.id,r.version);
   if(view.restricted||view.state.retired||view.state.outboundBlocked)limited=true;
   limits.push(view);
  }
  if('caseId' in r&&blocked('case:'+r.caseId))limited=true;
  if('taskId' in r&&(blocked('task:'+r.taskId)||blocked('case:'+c.get('task',w,r.taskId).caseId)))limited=true;
 }
 return {limited,limits,policyRevision:policy.revision,blocked};
}

// A legacy asset may point to an agreement without storing that agreement's
// sources separately. A missing chain blocks discovery but preserves local history.
export function assetLimited(c:CoreCommands,w:string,access:ReviewAccess,ref:Ref){
 try{return sourceRules(c,w,access,[ref]).limited;}
 catch{return true;}
}

export function selectable(c:CoreCommands,w:string,r:MaterialSelection['reference'],personal=false){
 if(r.kind!=='knowledge')return;
 const {state}=c.knowledge.management.view(w,r.id,r.version);
 check(!state.retired&&(personal||!state.archived),'INVALID_REFERENCE');
 check(r.workspaceId===w&&c.knowledge.version(w,r.id,r.version).version.fingerprint===r.fingerprint);
}
// Shared review of an immutable owner draft. Both Hosts supply their own
// readers. No model, connector or caller-selected business command is needed.
export function knowledgeReview(c:CoreCommands,contents:ContentCommands,w:string,actor:LocalActor,access:ReviewAccess,personal=false){
 const k=c.knowledge,notes=knowledgeNotebook(c,contents,w,actor.id);
 function exact(x:Input){
  const id=text(x.id),version=number(x.version);
  const state=k.management.view(w,id,version),doc=k.version(w,id,version).version;
  const ref=reference(doc);
  return {doc,...state,ref,restricted:!!state.restricted||assetLimited(c,w,access,ref)};
 }
 function current(x:Input){
  const result=exact(x);
  check(result.item.currentVersion===x.version&&result.item.revision===x.rev);
  selectable(c,w,result.ref,personal);
  return result;
 }
 function verifyInputs(s:KnowledgeDraftSnapshot){
  for(const r of s.sources??[])if(r.kind==='knowledge')selectable(c,w,r,personal);
  for(const m of s.materials??[])selectable(c,w,m.reference,personal);
 }
 async function seed(value:unknown){
  const x=(value??{kind:'manual'}) as Input;
  const snapshot:KnowledgeDraftSnapshot=emptyKnowledgeSnapshot();
  const kind=x.kind;
  let from:Origin;
  if(kind==='manual'||kind==='dialog'||kind==='file'){
   from={kind};
   snapshot.source=kind==='dialog'?'本人选定对话片段':kind==='file'?'本机文件 · 来源未核实':'来源未知';
  }else if(kind==='knowledge'){
   const {doc,ref}=exact(x);
   selectable(c,w,ref,personal);
   from={kind,id:ref.id,version:ref.version};
   snapshot.sources=[ref];
   snapshot.name=doc.snapshot.name;snapshot.body=doc.snapshot.body;snapshot.scope=doc.snapshot.scope;
   snapshot.conditions=doc.snapshot.conditions;snapshot.category=doc.snapshot.category;
   snapshot.source=doc.snapshot.name+' · V'+ref.version;
  }else{
   const taskId=text(x.taskId),version=number(x.version);
   const t=c.get('task',w,taskId);
   let briefVersion=0;
   if(kind==='report'){
    const reportId=text(x.reportId),r=await reports(contents,w,actor.id).get(taskId,version,reportId);
    from={kind,taskId,version,reportId};
    snapshot.name=r.title;snapshot.body=r.text;snapshot.source='阶段报告 · '+r.title+' V'+version+' · '+r.source;
    snapshot.originals=r.originals.map(f=>f.id);briefVersion=r.briefVersion;
   }else if(kind==='self'){
    const current=c.selfCompletions.view(w,taskId).current;
    check(current&&current.id===x.record&&current.taskRevision===version&&current.actor.id===actor.id);
    from={kind,taskId,version,record:current.id};
    snapshot.name=t.name;snapshot.source='有效自办完成 · '+t.code;snapshot.body=current.note??'';
    const fact=access.basis(from);
    check(fact,'MATERIAL_UNAVAILABLE');
    briefVersion=fact.brief;
    snapshot.outcomes=[from];
   }else{
    check(kind==='delivery','INVALID_INPUT');
    const deliveryId=text(x.deliveryId);
    const {detail:d,current}=await c.acceptance.context(w,taskId,deliveryId,version);
    check(current?.decision==='accepted'&&!d.supersededBy&&d.completeOriginal,'MATERIAL_UNAVAILABLE');
    if(personal)check(current.id===x.reviewId,'REVISION_CONFLICT');
    from={kind,taskId,deliveryId,version,...(personal?{reviewId:current.id}:{})};
    snapshot.name=d.delivery.title;snapshot.body=d.body?.text??'';
    snapshot.source='已验收交付 · '+d.delivery.title+' V'+version;
    snapshot.sources=d.materials.filter(m=>m.state==='ready'&&m.content).map(m=>{
     const s=c.deliveries.selectedMaterial(w,taskId,deliveryId,version,m.material.id);
     return {kind:'delivery',workspaceId:w,taskId,deliveryId,version,materialId:m.material.id,contentId:s.content.id,receiptId:s.receipt?.id??null};
    });
    check(snapshot.sources.length,'MATERIAL_UNAVAILABLE');
    if(d.body)snapshot.outcomes=[{kind,taskId,record:deliveryId,version}];
    briefVersion=d.delivery.basis.brief.version;
   }
   snapshot.scope=t.name;
   if(briefVersion){
    snapshot.materials=[];
    for(const r of businessInputs(c,w,[{kind:'task_brief',workspaceId:w,taskId,version:briefVersion}])){
     if(r.kind==='knowledge'){
      const links=snapshot.sources??=[];
      if(!links.some(x=>x.kind==='knowledge'&&x.id===r.id&&x.version===r.version))links.push(r);
     }else if(r.kind!=='delivery'||!snapshot.sources?.some(x=>x.kind==='delivery'&&x.materialId===r.materialId)){
      snapshot.materials.push({reference:r,range:{kind:'metadata'}});
     }
    }
   }
  }
  return {from,snapshot};
 }
 async function review(d:Awaited<ReturnType<typeof notes.read>>,op:string,expectedStamp?:unknown){
  const i=d.input;
  const pointer={id:i.id,version:i.expectedVersion,rev:i.expectedRevision};
  const result={draftId:d.draftId,revision:d.revision,from:d.from,snapshot:i.snapshot,base:i.expectedVersion,receipt:d.receipt,
   originals:i.snapshot.originals.map(id=>contents.get(w,id))};
  const receipt=notes.confirmed(i.operationId);
  if(personal&&d.from.kind==='delivery')await seed(d.from);
  if(op==='kDraft')return {...result,confirmed:!!receipt};
  check(op==='kCompare'||op==='kConfirm','INVALID_INPUT');
  if(receipt)return {id:receipt.id,version:receipt.version.version,rev:receipt.item.revision,changed:receipt.changed};
  check(i.snapshot.body.trim(),'ORIGINAL_ONLY');
  if(['report','delivery','self'].includes(d.from.kind))await seed(d.from);
  for(const id of i.snapshot.originals)await contents.read(w,id);
  check((await notes.read(d.draftId,d.revision)).receipt===d.receipt);
  const prior=i.expectedVersion?current(pointer):null;
  verifyInputs(i.snapshot);
  const usage=prior?c.materials.usage(w,prior.ref):null;
  const inputs:Ref[]=(i.snapshot.materials??[]).map(m=>m.reference);
  for(const r of i.snapshot.sources??[])if(r.kind!=='package')inputs.push(r);
  const parents=[];
  for(const o of i.snapshot.outcomes??[]){
   const fact=access.basis(o);
   check(fact,'MATERIAL_UNAVAILABLE');
   parents.push('task:'+o.taskId,fact.parent);
   for(const m of fact.inputs)inputs.push(m.reference);
  }
  const rules=sourceRules(c,w,access,inputs);
  const limited=!!prior?.restricted||rules.limited||parents.some(rules.blocked);
  const stamp=hash(JSON.stringify([d.receipt,i,usage,rules.limits,limited,rules.policyRevision]));
  if(personal&&d.from.kind==='delivery')check(!limited,'INVALID_REFERENCE');
  if(op==='kCompare')return {...result,stamp,usage,old:prior?.doc.snapshot,limited,
   matches:k.nameMatches(w,i.snapshot.name,i.id).matched};
  check(stamp===expectedStamp);
  const r=await k.confirm(i);
  return {id:r.id,version:r.version.version,rev:r.item.revision,changed:r.changed};
 }
 return {exact,current,seed,review};
}

export async function knowledgeWork(c:CoreCommands,contents:ContentCommands,w:string,actor:LocalActor,access:KnowledgeAccess,
 a:Input,step:Step,done:(value:object)=>object){
 const k=c.knowledge,notes=knowledgeNotebook(c,contents,w,actor.id),op=text(a.op);
 const {exact,current,seed,review}=knowledgeReview(c,contents,w,actor,access,a.personal===true);
 if(op==='kSeed')return (await seed(a.from)).snapshot;
 if(op==='kList')return notes.list();
 if(op==='kReportCount'){
  let count=0;
  const ledger=reports(contents,w,actor.id);
  for(const task of c.list('task',w))count+=(await ledger.list(task.id)).length;
  return count;
 }
 if(op==='kPackages')return access.receptions.directory(w,number(a.offset??0));
 if(op==='kSearch'){
  const q=text(a.q).trim(),query={q,body:true,archive:'active' as const};
  const found=k.search(w,{...query,offset:number(a.offset??0)});
  const semantic=a.semantic===true&&q?await access.semantic(q).catch(()=>({state:'failed' as const,items:[]})):null;
  const items=[...found.items.map(x=>({id:x.id,version:x.version,match:x.snippet?.text??x.summary,basis:'关键词'}))];
  for(const x of semantic?.items??[])if(!items.some(m=>m.id===x.id&&m.version===x.version))
   items.push({id:x.id,version:x.version,match:x.excerpt,basis:'语义 · '+x.term});
  return {semantic:semantic?.state,next:found.nextOffset,items:items.map(hit=>{
   const {doc,state,restricted}=exact(hit);
   return {...hit,name:doc.snapshot.name,category:doc.snapshot.category,source:doc.snapshot.source,limited:!!restricted,retired:state.retired};
  })};
 }
 if(op==='kView'){
  const {doc,state,item,restricted,ref}=exact(a);
  return {id:item.id,version:doc.version,current:item.currentVersion,rev:item.revision,reference:ref,
   snapshot:doc.snapshot,origin:await notes.origin(doc.operationId),limited:!!restricted,state,
   usage:c.materials.usage(w,ref),history:k.history(w,item.id,Number(a.before)||undefined),
   records:k.management.history(w,item.id),at:doc.recordedAt,reason:doc.reason};
 }
 if(op==='kVerify'&&a.personal){
  const {ref}=exact(a);
  const inputs=businessInputs(c,w,[ref],access);
  check(!sourceRules(c,w,access,[ref]).limited,'INVALID_REFERENCE');
  for(const r of inputs)if(r.kind==='knowledge'){
   const source=await notes.origin(k.version(w,r.id,r.version).version.operationId);
   if(source?.kind==='delivery')await seed(source);
   check(!Array.isArray(a.exclude)||!a.exclude.includes(r.id),'INVALID_REFERENCE');
   selectable(c,w,r,true);
   for(const file of k.version(w,r.id,r.version).version.snapshot.originals)
    await k.original(w,r.id,r.version,file.id);
  }
  return {};
 }
 if(op==='kOriginal'){
  const f=await k.original(w,text(a.id),number(a.version),text(a.contentId));
  return {name:f.content.name,bytes:Buffer.from(f.bytes).toString('base64')};
 }
 if(op==='kManage'){
  const {item,doc}=exact(a);
  check(item.currentVersion===doc.version&&item.revision===a.rev);
  const change=a.change;
  check(change==='archive'||change==='unarchive'||change==='retire'||change==='restore'||change==='restrict','INVALID_INPUT');
  const r=k.management.write({...step(),id:item.id,expectedRevision:item.revision,expectedVersion:item.currentVersion,
   baseVersion:doc.version,action:change,text:text(a.note??'',20000)});
  return done({id:item.id,rev:r.item.revision,version:item.currentVersion});
 }
 if(op==='kTask'){
  const m=a as unknown as MaterialSelection;
  const methodOnly=a.personal===true&&a.reference===undefined&&!!(a.selection as {background?:unknown})?.background;
  check(!a.external&&(methodOnly||m.reference?.kind==='knowledge'),'FORBIDDEN');
  if(!methodOnly)selectable(c,w,m.reference,a.personal===true);
  const task=await c.createTaskWithMaterials({...step(),caseId:null,name:text(a.name),owner:actor,
   initialBrief:{body:a.personal?text(a.body??'',200000):'',draftOnly:true,providedBy:'',references:[],materials:methodOnly?[]:[{reference:m.reference,range:m.range}]}});
  return done({id:task.id});
 }
 const draft=async()=>notes.read(text(a.draftId),number(a.revision));
 if(op==='kSave'){
  const existing=a.draftId?await (a.fork===true?notes.historical:notes.read)(text(a.draftId),number(a.revision)):null;
  const target=a.target&&!existing?current(a.target as Input):null;
  const base=target?knowledgeDraft(target.doc.snapshot):null;
  const source=existing?{from:existing.from,snapshot:existing.input.snapshot}:await seed(a.from);
  const prior=existing?.input;
  if(prior&&!a.fork)check(!notes.confirmed(prior.operationId));
  const from=target&&!a.from?await notes.origin(target.doc.operationId)??source.from:existing?existing.from:source.from;
  const s=base??source.snapshot;
  const origins=base&&a.from?[source.snapshot]:[];
  if(a.personal&&Array.isArray(a.support))for(const from of a.support)origins.push((await seed(from)).snapshot);
  for(const origin of origins){
   const combined=<T,>(old:T[]=[],added:T[]=[])=>[...new Map([...old,...added].map(x=>[JSON.stringify(x),x])).values()];
   const links=combined(s.sources,origin.sources),materials=combined(s.materials,origin.materials),outcomes=combined(s.outcomes,origin.outcomes);
   if(links.length)s.sources=links;
   if(materials.length)s.materials=materials;
   if(outcomes.length)s.outcomes=outcomes;
   s.originals=combined(s.originals,origin.originals);
   if(!a.personal||!s.source.includes(origin.source))s.source=[s.source,origin.source].filter(Boolean).join(' · ');
  }
  if(from.kind==='dialog'&&!existing&&a.from){
   const bytes=Buffer.from(text(a.body,200000));
   check(bytes.length,'INVALID_INPUT');
   const r=await contents.save({...step(4),name:'本人选定的片段.txt',sizeBytes:bytes.length,sha256:hash(bytes),
    mediaType:'text/plain',representation:{kind:'text',coverage:'excerpt'}},bytes);
   s.originals.push(r.content.id);
  }
  if(a.file){
   const file=a.file as Input,bytes=Buffer.from(text(file.bytes,36000000),'base64');
   check(bytes.length&&bytes.length<=25*1024*1024,'MATERIAL_UNAVAILABLE');
   const r=await contents.save({...step(1),name:text(file.name),sizeBytes:bytes.length,sha256:hash(bytes),
    mediaType:'application/octet-stream',representation:{kind:'original_bytes'}},bytes);
   s.originals.push(r.content.id);
  }
  if(from.kind==='file')check(s.originals.length,'MATERIAL_UNAVAILABLE');
  if(a.undoOrganize!==undefined){
   // Only the exact automatic write may be undone. Read both revisions
   // under the same lease and append a new one, never rewind history.
   check(existing&&existing.revision>1&&existing.request===a.undoOrganize&&!a.fork,'REVISION_CONFLICT');
   s.body=(await notes.historical(existing.draftId,existing.revision-1)).input.snapshot.body;
  }else{
   s.name=text(a.name);s.body=text(a.body??'',200000);
  }
  if(a.summary!==undefined)s.summary=text(a.summary,20000);
  if(a.category!==undefined)s.category=a.category as typeof s.category;
  if(a.scope!==undefined)s.scope=text(a.scope,20000);
  if(a.conditions!==undefined)s.conditions=text(a.conditions,20000);
  if(a.aliases!==undefined)s.semantics.aliases=text(a.aliases,20000);
  if(a.source!==undefined&&from.kind==='manual'&&!s.outcomes?.length&&!s.sources?.length&&!s.materials?.length)s.source=text(a.source,20000).trim()||'来源未知';
  const fork=a.fork===true&&existing;
  if(fork&&prior?.expectedVersion){
   const parent=k.version(w,prior.id,prior.expectedVersion).version;
   (s.sources??=[]).push(reference(parent));
  }
  const draftId=fork||!existing?step(2).operationId:existing.draftId,revision=fork||!existing?1:existing.revision+1;
  const version=fork?0:prior?.expectedVersion??target?.doc.version??0;
  const input=noteInput({...step(),id:fork?step(3).operationId:prior?.id??target?.doc.id??step(3).operationId,
   expectedRevision:fork?0:prior?.expectedRevision??target?.item.revision??0,expectedVersion:version,baseVersion:version,
   snapshot:s,reason:text(a.reason??prior?.reason??'本人确认修订',5000)});
  await notes.append({contract:'aurora.knowledge-note/1',draftId,revision,input,actorId:actor.id,request:text(a.key),from});
  return done({draftId,revision});
 }
 const note=await draft();
 if(op==='kDraft'&&a.personal&&Array.isArray(a.exclude)){
  // Model reads must also respect exclusions on the revision target and its sources.
  const {id,expectedVersion,snapshot}=note.input;
  const refs:Ref[]=(snapshot.materials??[]).map(m=>m.reference);
  for(const r of snapshot.sources??[])if(r.kind!=='package')refs.push(r);
  if(expectedVersion)refs.push(reference(k.version(w,id,expectedVersion).version));
  for(const r of businessInputs(c,w,refs,access))if(r.kind==='knowledge'){
   check(!a.exclude.includes(r.id),'INVALID_REFERENCE');
   selectable(c,w,r,true);
  }
 }
 const result=await review(note,op,a.stamp);
 return 'version' in result?done(result):result;
}
