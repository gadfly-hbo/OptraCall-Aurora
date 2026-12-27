import {createHash,randomUUID} from 'node:crypto';
import type {CoreCommands} from './root-commands.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {MaterialSelection} from '../shared/material-contracts.ts';
import type {DeliveryIdentity,DeliveryMaterialInput} from '../shared/delivery-contracts.ts';
import {knowledgeWork,sourceRules,selectable,type KnowledgeAccess} from './space-knowledge.ts';
import {reports} from './space-reports.ts';
import type {ManualFactKind,PrepareHandoffInput} from '../shared/collaboration-contracts.ts';
import type {LocalActor} from '../shared/root-contracts.ts';

type Input=Record<string,unknown>;
// Never accepted from transport input. Only the local confirmation handler can supply this.
export const ownerDecision=Symbol('ownerDecision');
type PlanRow={line:string;name:string;body:string;date?:string;strategy?:string;strategyRev?:number;materials?:MaterialSelection[]};
type Plan={id:string;rev:number;formal:boolean;rows:PlanRow[];items:{line:string;id:string;code:string;version:number;done:boolean}[]};
type Entry={memo?:{task:string;text:string};experience?:{taskId:string;deliveryId:string;version:number;reviewId:string};plan?:Plan;digest:string;steps:string[];result?:object;local?:{id:string;op:string;rev:number;version:number;stage?:boolean;previous?:DeliveryIdentity;gap?:string}};
export type WorkLog=Record<string,Entry>;
const digest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
function expect(ok:unknown,message='INVALID_INPUT'):asserts ok {
 if(!ok)throw Error(message);
}
function string(value:unknown,max=200){
 expect(typeof value==='string'&&value.length<=max&&!/[\uD800-\uDFFF]/u.test(value));
 return value;
}
function required(value:unknown,max=200){
 const s=string(value,max).trim();expect(s);return s;
}
function integer(value:unknown){
 expect(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0);return value;
}
function date(value:unknown){
 if(!value)return null;
 const d=string(value,10);
 expect(/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d);
 return d;
}
function personal(owner:{kind:string;id?:string}|null,actor:LocalActor){
 return owner===null||owner.kind==='local'&&owner.id===actor.id;
}

// Private browser commands only. No request can supply an actor, root or Core operation id.
export async function caseWork(c:CoreCommands,contents:ContentCommands,w:string,actor:LocalActor,
 a:Input,log:WorkLog,save:()=>void,access:KnowledgeAccess&{native?:(id:string,round:string)=>boolean}){
 const stages=reports(contents,w,actor.id);
 const op=string(a.op),id=string(a.id??''),key=string(a.key);
 expect(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key));
 const version=()=>integer(a.version);
 const delivery=()=>({deliveryId:string(a.deliveryId),version:version()});
 const localReceipt=(request:string)=>{
  const step=log[request]?.steps[0];
  if(!step)return null;
  const r=c.operationResult(w,step);
  if(!r||!('contract' in r))return null;
  if(r.contract==='aurora.delivery-mutation/1'&&r.taskId===id)
   return {deliveryId:r.delivery.id,version:r.delivery.version};
  if(r.contract==='aurora.acceptance-mutation/1'&&r.taskId===id)
   return {reviewId:r.record.id};
  return null;
 };
 const savedParts=(entry?:Entry)=>entry?.local?.id===id?entry.steps.slice(1).flatMap(step=>{
  const info=step&&contents.operation(w,step)?.receipt?.content;
  return info?[{name:info.name,sha256:info.sha256,sizeBytes:info.sizeBytes,part:entry.steps.indexOf(step)}]:[];
 }):[];
 const pendingLocal=()=>c.deliveries.list(w,id).deliveries.some(d=>d.basisKind==='local-assessment'&&
  !d.supersededBy&&(!d.review||d.review.decision==='supplement'));
 const chat=()=>c.collaboration.view(w,id);
 const brief=()=>c.briefs.view(w,id);
 const caseTasks=()=>c.strategies.view(w,id);
 switch(op){
  case 'goals':return c.goals.list(w).flatMap(g=>c.goals.history(w,g.id));
  case 'caseView':{
   const records=c.caseRecords.view(w,id),plan=c.casePlanning.view(w,id);
   const group=caseTasks(),reports=[];
   for(const t of group.tasks)reports.push(...await stages.list(t.item.id));
   const standards=group.tasks.flatMap(({item})=>{
    if(item.caseId!==id)return [];
    const b=c.briefs.view(w,item.id).current;
    return b?.materials?.filter(m=>m.reference.kind==='knowledge').map(m=>({
     taskId:item.id,code:item.code,version:b.version,key:m.key,title:m.title,versionLabel:m.versionLabel,
    }))??[];
   });
   const goal=c.goals.caseView(w,id).definition;
   const status=goal&&a.personal?await c.goals.detail(w,goal.id,goal.version):null;
   const plans=Object.entries(log).flatMap(([key,e])=>e.plan?.id===id?[{key,items:e.plan.items,count:e.plan.rows.length,complete:!!e.result}]:[]);
   return {...(a.personal?{plans,goalRev:status?.item.revision,judgements:status?.judgements??[]}:{}),...group,standards,agreement:plan.agreement,agreementSources:plan.agreementSources,reports,records:records.records,goal:c.goals.caseView(w,id).definition,
    nodes:plan.milestones,closures:c.closures('case',w,id),deliveries:c.deliveries.caseFacts(w,id).items};
  }
  case 'runInput':{
   const b=brief(),h=chat(),v=b.current;
   expect(a.personal&&v&&v.body.trim()&&personal(b.item.owner,actor)&&!['done','terminated'].includes(b.item.status)&&
    !h.adoptedHandoffId&&(!b.item.caseId||c.get('case',w,b.item.caseId).status!=='closed')&&b.item.revision===a.rev&&
    h.revision===a.collab&&v.version===version(),'REVISION_CONFLICT');
   const rules=sourceRules(c,w,access,(v.materials??[]).map(m=>m.reference));
   expect(!rules.limited&&!rules.blocked('task:'+id)&&!rules.blocked('case:'+b.item.caseId),'FORBIDDEN');
   const materials=[];
   for(const m of v.materials??[]){
    const {snapshot:s}=await c.materials.read(w,m.reference,m.range);
    expect(s.sourceFingerprint===m.sourceFingerprint&&s.bodySha256===m.bodySha256,'REVISION_CONFLICT');
    materials.push({key:m.key,title:m.title,version:m.versionLabel,body:s.body,reference:m.reference});
   }
   let gap='';
   if(a.previous){
    const prior=a.previous as DeliveryIdentity;
    const ctx=await c.acceptance.context(w,id,prior.deliveryId,prior.version);
    expect(!ctx.detail.supersededBy&&ctx.current?.decision==='supplement'&&ctx.detail.delivery.basis.kind==='local-assessment'&&
     ctx.detail.delivery.basis.brief.version===v.version&&ctx.gaps[0]?.id===a.gap,'REVISION_CONFLICT');
    gap=ctx.current.note;
   }
   return {body:v.body,materials,gap,policy:rules.policyRevision};
  }
  case 'briefProof':{
   const v=brief(),b=v.draft??v.current,h=chat();
   const rules=sourceRules(c,w,access,(b?.materials??[]).map(m=>m.reference));
   const meta={id,rev:v.item.revision,collab:h.revision,version:v.current?.version??0,draft:v.draft?.revision??0};
   return {...meta,caseId:v.item.caseId,materialsHash:digest(JSON.stringify((b?.materials??[]).map(({reference,range})=>({reference,range})))),
    stamp:digest(JSON.stringify([w,actor.id,meta,v.item.caseId,b,h.currentHandoffId,h.adoptedHandoffId,
     c.deliveries.list(w,id).deliveries.map(d=>[d.id,d.version]),rules.policyRevision,rules.limited,rules.limits]))};
  }
  case 'briefVersion':return c.briefs.version(w,id,version()).version;
  case 'taskView':{
   const v=brief(),self=c.selfCompletions.view(w,id);
   const deliveries=c.deliveries.list(w,id).deliveries;
   const local=deliveries.filter(d=>d.basisKind==='local-assessment');
   const used=new Set(local.flatMap(d=>c.deliveries.metadata(w,id,d.id,d.version).materials.map(m=>m.originalContentId)));
   const reports=(await stages.list(id)).map(r=>({...r,submitted:r.originals.some(x=>used.has(x.id))}));
   const collaboration=chat();
   const localEligible=!!v.current?.body.trim()&&!collaboration.adoptedHandoffId&&personal(v.item.owner,actor)&&
    !['done','terminated'].includes(v.item.status)&&(!v.item.caseId||c.get('case',w,v.item.caseId).status!=='closed');
   const unfinished=Object.entries(log).flatMap(([request,e])=>{
    if(e.local?.id!==id)return [];
    const result=e.result??localReceipt(request),saved=result?[]:savedParts(e);
    return result||saved.length?[{key:request,...e.local,result,saved}]:[];
   });
   const last=collaboration.handoffs.at(-1);
   return {...v,...(last&&access.native?.(id,last.id)?{native:last.id}:{}),reports,localEligible,unfinished:unfinished.filter(e=>!e.result),recent:unfinished.filter(e=>e.result).at(-1),chat:collaboration,self:{...self,canComplete:self.canComplete&&personal(v.item.owner,actor)&&!pendingLocal()},
    deliveries,history:c.briefs.history(w,id).versions};
  }
  case 'localReceipt':{
   c.get('task',w,id);
   const request=string(a.request),entry=log[request],result=localReceipt(request);
   const saved=savedParts(entry);
   const opId=entry?.local?.id===id&&entry.local.op==='submitLocal'&&!result&&entry.steps[1];
   const body=opId&&contents.operation(w,opId)?.receipt?.content;
   const text=body?Buffer.from((await contents.read(w,body.id)).bytes).toString('utf8'):'';
   return {result,saved,text};
  }
  case 'findReport':{
   c.get('task',w,id);
   const r=(await stages.list(id)).find(x=>x.request===a.request);
   if(!r)return null;
   await stages.get(id,r.version,r.reportId);
   return {reportId:r.reportId,version:r.version};
  }
  case 'reportView':{
   c.get('task',w,id);
   const r=await stages.get(id,version(),string(a.reportId));
   if(!a.fileId)return r;
   const file=r.originals.find(f=>f.kind==='file'&&f.id===a.fileId);
   expect(file);
   return {name:file.name,bytes:Buffer.from((await contents.read(w,file.id)).bytes).toString('base64')};
  }
  case 'delivery':return c.acceptance.context(w,id,delivery().deliveryId,version());
  case 'original':{
   const {selection,bytes}=await c.deliveries.readSelectedMaterial(w,id,delivery().deliveryId,version(),string(a.material));
   return {name:selection.content.name,bytes:Buffer.from(bytes).toString('base64')};
  }
  case 'sources':return c.materials.directory(w,{kind:a.kind==='case_planning'?'case_planning':'knowledge',q:string(a.q??''),offset:integer(a.offset??0),limit:50,archived:'hidden'});
  case 'material':return c.materials.read(w,a.reference as MaterialSelection['reference'],a.range as MaterialSelection['range']);
  case 'snapshot':return c.collaboration.handoff(w,id,string(a.handoff)).handoff;
 }
 const rev=()=>integer(a.rev);
 const task=()=>{
  const t=c.get('task',w,id);
  expect(t.revision===rev()&&chat().revision===integer(a.collab),'REVISION_CONFLICT');
  return t;
 };
 const currentCase=()=>{
  const t=c.get('case',w,id);expect(t.revision===rev(),'REVISION_CONFLICT');return t;
 };
 // Persist only a request fingerprint, Core ids and a compact receipt under the existing lease.
 // Partial writes replay each individual Core operation with its original id.
 const resumed=log[key];
 if(op==='submitLocal'&&resumed?.local?.id===id&&resumed.local.op===op&&!a.file&&!resumed.result){
  const part=resumed.steps[2],file=part&&contents.operation(w,part)?.receipt?.content;
  if(file)a={...a,file:{name:file.name,bytes:Buffer.from((await contents.read(w,file.id)).bytes).toString('base64')}};
 }
 const tracked=['submitLocal','repairLocal','localReview'].includes(op);
 const hash=digest(JSON.stringify(tracked?Object.fromEntries(Object.entries(a).sort(([l],[r])=>l.localeCompare(r))):a));
 const entry:Entry=log[key]??{digest:hash,steps:[]};
 expect(entry.digest===hash,'OPERATION_CONFLICT');
 if(entry.result)return entry.result;
 function step(n=0){
  if(!entry.steps[n]){
   entry.steps[n]=randomUUID();log[key]=entry;save();
  }
  return {workspaceId:w,operationId:entry.steps[n]!};
 }
 const done=(result:object={id},receipt?:import('../shared/brief-contracts.ts').BriefReceipt)=>{
  if(a.personal&&a.lessons&&['kSave','kConfirm'].includes(op))result={...result,lessons:a.lessons};
  if(a.personal&&a.selection&&['publish','editDraft','kTask'].includes(op)){
   const taskId=string((result as Input).id);
   const v=receipt??c.briefs.view(w,taskId);
   const use={id:taskId,selection:a.selection as import('./business-memory.ts').LessonUse['selection'],
    published:op==='publish',version:v.current?.version??0,draft:v.draft?.revision??0};
   result=use;
  }
  entry.result=result;log[key]=entry;save();return result;
 };
 // Bind each Core operation before file qualification. The receipt and exact
 // background are committed or rolled back with the task/draft/version itself.
 function linked<T>(n:number,published:boolean,work:()=>Promise<T>){
  const selection=a.selection as import('./business-memory.ts').LessonUse['selection']|undefined;
  if(!a.personal||!selection?.background)return work();
  return c.memory.withBackground(w,step(n).operationId,selection,published,work);
 }
 if(tracked){
  entry.local={id,op,rev:rev(),version:version(),...(op==='submitLocal'?{stage:a.stage===true}:{}),
   ...(a.previous?{previous:a.previous as DeliveryIdentity,gap:string(a.gap)}:{})};
  const receipt=localReceipt(key);
  if(receipt)return done(receipt);
 }
 if(op==='kTask')return linked(0,false,()=>knowledgeWork(c,contents,w,actor,access,a,step,done));
 if(op.startsWith('k'))return knowledgeWork(c,contents,w,actor,access,a,step,done);
 if(a.personal&&op==='setGoal'){
  currentCase();
  const prior=c.goals.caseView(w,id).definition;
  if(a.goalId)expect(prior&&prior.id===a.goalId&&(prior.version===c.goals.state(w,prior.id).currentVersion||entry.steps[0]&&c.operationResult(w,entry.steps[0])),'REVISION_CONFLICT');
  const name=required(a.name);
  const {definition:g}=c.goals.write({...step(),...(a.goalId?{action:'revise',goalId:string(a.goalId),expectedRevision:integer(a.goalRev)}:{action:'create'}),
   name,purpose:required(a.purpose||name),criterion:required(a.criterion),scope:string(a.scope??''),period:string(a.period??'')});
  c.goals.link({...step(1),caseId:id,expectedRevision:rev(),goalId:g.id,version:g.version});
  return done({goalId:g.id,version:g.version});
 }
 if(a.personal&&op==='judgeGoal'){
  currentCase();
  const g=c.goals.caseView(w,id).definition;
  expect(g&&g.id===a.goalId&&g.version===version()&&a.proof===ownerDecision,'NOT_BOUND');
  const conclusion=a.conclusion;
  expect(conclusion==='achieved'||conclusion==='not_achieved'||conclusion==='undetermined');
  const {record}=await c.goals.manage({...step(),goalId:g.id,goalVersion:g.version,expectedRevision:integer(a.goalRev),
   kind:'judgement',action:'record',sources:[],data:{conclusion,judgedBy:actor.name,judgedAt:null,text:required(a.text,20000),source:'本人核对 Case '+g.code,evidence:[]}});
  return done({record:record?.id});
 }
 if(a.personal&&op==='commitPlan'){
  const rows=a.rows as PlanRow[];
  expect(Array.isArray(rows)&&rows.length&&rows.length<=12&&new Set(rows.map(r=>required(r.line))).size===rows.length);
  const parent=currentCase();
  expect(parent.status!=='closed','PARENT_CLOSED');
  for(const row of rows){
   required(row.name);required(row.body,12000);date(row.date);
   expect(Array.isArray(row.materials??[]));
  }
  const p:Plan=entry.plan??={id,rev:rev(),rows,formal:a.formal===true,items:[]};
  for(const [n,row] of rows.entries()){
   if(p.items[n]?.done)continue;
   const materials=row.materials??[];
   try{
    for(const m of materials)selectable(c,w,m.reference,true);
    const strategy=row.strategy?{strategyId:string(row.strategy),expectedCaseRevision:p.rev,expectedStrategyRevision:integer(row.strategyRev)}:{};
    const task=await c.createTaskWithMaterials({...step(n*2),caseId:id,name:row.name,dueDate:date(row.date),owner:actor,...strategy,
     initialBrief:{body:row.body,draftOnly:true,providedBy:'',references:[],materials}});
    const item=p.items[n]??={line:row.line,id:task.id,code:task.code,version:0,done:false};
    if(p.formal){
     const saved=await c.briefs.saveMaterialVersion({...step(n*2+1),id:task.id,expectedRevision:task.revision,expectedVersion:1,draftRevision:1});
     item.version=saved.current!.version;
    }
    item.done=true;
   }catch(e){
    if(!entry.plan||!log[key])throw e;
    save();
    return {items:p.items,failed:n+1};
   }
   save();
  }
  return done({items:p.items});
 }
 if(op==='group'){
  const name=required(a.name);
  expect(Array.isArray(a.rows)&&a.rows.length<=50);
  const rows=a.rows.map((r:Input)=>({name:required(r.name),dueDate:date(r.date),linked:r.linked===true,
   owner:r.owner?{kind:'person' as const,name:required(r.owner)}:actor}));
  const mainGoal=a.goal as {goalId:string;version:number}|undefined;
  const parent=c.createCase({...step(),name,background:string(a.background??'',20000),expectedOutcome:string(a.outcome??'',20000),
   ...(mainGoal?{mainGoal}:{})});
  const tasks=rows.map(({linked,...r},i)=>c.createTask({...step(i+1),...r,caseId:linked?parent.id:null}).id);
  return done({id:parent.id,tasks});
 }
 if(op==='goal'){
  const {definition:g}=c.goals.write({...step(),action:'create',name:required(a.name),purpose:required(a.purpose),
   criterion:required(a.criterion),scope:required(a.scope),period:required(a.period)});
  return done({goalId:g.id,version:g.version});
 }
 if(op==='rename'){
  task();
  c.tasks.update({...step(),id,expectedRevision:rev(),name:required(a.name),dueDate:date(a.date)});
  return done();
 }
 if(op==='associate'){
  if(a.personal)expect(!task().caseId&&!chat().handoffs.length,'INVALID_STATE');
  c.tasks.associate({...step(),id,expectedRevision:rev(),caseId:string(a.parent),expectedCaseRevision:integer(a.parentRev)});
  return done();
 }
 if(['linkGoal','agreement','strategy','addTask','reference','decision','feedback','node','nodeDone','observe','resumeCase','closeCase','reopen'].includes(op)){
  const current=currentCase();
  const base={...step(),caseId:id,expectedRevision:rev()};
  const root={...step(),id,expectedRevision:rev()};
  if(a.personal&&current.status==='closed')expect(['decision','feedback','reopen'].includes(op),'PARENT_CLOSED');
  if(op==='linkGoal')c.goals.link({...base,goalId:string(a.goalId),version:version()});
  if(op==='agreement')c.casePlanning.write({...base,expectedRound:integer(a.round),action:'save_agreement',
   expectedVersion:version(),content:required(a.text,20000)});
  if(op==='strategy')c.strategies.write({...step(),caseId:id,expectedCaseRevision:rev(),action:'create',name:required(a.name),body:string(a.text??'',20000)});
  if(op==='addTask'){
   expect(current.status!=='closed','PARENT_CLOSED');
   const strategy=a.strategy?{strategyId:string(a.strategy),expectedCaseRevision:rev(),expectedStrategyRevision:integer(a.strategyRev)}:{};
   const added=c.createTask({...step(),name:required(a.name),caseId:id,dueDate:date(a.date),...strategy,
    priority:a.priority==='high'?'high':'normal',owner:a.owner?{kind:'person',name:required(a.owner)}:actor});
   return done({id:added.id});
  }
  if(op==='reference')c.strategies.reference({...step(),caseId:id,expectedCaseRevision:rev(),taskId:string(a.task),action:'add'});
  if(op==='decision'||op==='feedback'){
   const materials:MaterialSelection[]=[];
   let citation='';
   if(a.basis&&typeof a.basis==='object'&&'reportId' in a.basis){
    const b=a.basis as Input,taskId=string(b.taskId);
    expect(c.get('task',w,taskId).caseId===id,'FORBIDDEN');
    const r=await stages.get(taskId,integer(b.version),string(b.reportId));
    citation='\n依据 · '+r.title+' · V'+r.version+' · '+r.reportId;
   }else if(a.basis){
    const b=a.basis as DeliveryIdentity&{taskId:string};
    const d=await c.deliveries.detail(w,b.taskId,b.deliveryId,b.version);
    const m=d.materials.find(x=>x.state==='ready'&&x.content);
    expect(d.item.caseId===id&&d.completeOriginal&&m?.content,'MATERIAL_UNAVAILABLE');
    const s=c.deliveries.selectedMaterial(w,b.taskId,b.deliveryId,b.version,m.material.id);
    materials.push({reference:{kind:'delivery',workspaceId:w,taskId:b.taskId,deliveryId:b.deliveryId,version:b.version,
     materialId:m.material.id,contentId:m.content.id,receiptId:s.receipt?.id??null},range:{kind:'metadata'}});
   }
   if(a.standard){
    const s=a.standard as Input,taskId=string(s.taskId);
    expect(op==='decision'&&c.get('task',w,taskId).caseId===id,'FORBIDDEN');
    const b=c.briefs.view(w,taskId).current;
    const m=b?.materials?.find(x=>x.key===s.key);
    expect(b?.version===s.version&&m?.reference.kind==='knowledge','REVISION_CONFLICT');
    selectable(c,w,m.reference,a.personal===true);
    materials.push({reference:m.reference,range:{kind:'metadata'}});
   }
   await c.caseRecords.writeWithMaterials({...base,action:'create',kind:op,content:required(a.text,20000),
    ...(op==='decision'?{person:actor.name}:{}),detail:string(a.detail??'',20000)+citation,factAt:new Date().toISOString(),materials});
  }
  if(op==='node'||op==='nodeDone'){
   c.casePlanning.write({...base,expectedRound:integer(a.round),...(op==='node'?
    {action:'create_node' as const,name:required(a.text),dueDate:date(a.date)}:
    {action:'complete_node' as const,recordId:string(a.node),expectedVersion:version()})});
  }
  if(op==='observe'||op==='resumeCase')c.setCaseStatus({...root,status:op==='observe'?'observing':'active'});
  if(op==='closeCase'){
   const open=caseTasks().tasks.filter(t=>!['done','terminated'].includes(t.item.status)).map(t=>t.item.id).sort();
   expect(Array.isArray(a.pending)&&JSON.stringify([...a.pending].sort())===JSON.stringify(open),'REVISION_CONFLICT');
   const nodes=c.casePlanning.view(w,id).milestones.filter(n=>n.state==='pending').map(n=>n.id+'@'+n.version).sort();
   expect(Array.isArray(a.nodes)&&JSON.stringify([...a.nodes].sort())===JSON.stringify(nodes),'REVISION_CONFLICT');
   expect(a.outcome==='completed'||a.outcome==='terminated');
   c.closeRoot('case',{...root,outcome:a.outcome,reason:required(a.reason,5000)});
  }
  if(op==='reopen')c.reopenRoot('case',{...root,reason:required(a.reason,5000)});
  return done();
 }
 if(op==='publish'||op==='editDraft'){
  // A persisted step id proves only an attempt. Check the owner-scoped
  // receipt before moving the expected draft forward, and replay through
  // the original Core command so its request digest is checked as well.
  const v=brief(),prior=v.draft??v.current;
  const previous=entry.steps[1]&&c.operationResult(w,entry.steps[1]);
  const committed=op==='publish'?entry.steps[0]&&c.operationResult(w,entry.steps[0]):previous;
  if(previous)expect('contract' in previous&&previous.contract==='aurora.brief-draft-mutation/1'&&
   previous.taskId===id&&previous.draft,'OPERATION_CONFLICT');
  if(committed&&op==='publish')expect(previous&&'contract' in committed&&
   committed.contract==='aurora.brief-mutation/1'&&committed.taskId===id,'OPERATION_CONFLICT');
  if(!committed){
   task();
   const expected=previous?previous.draft!.revision:integer(a.draft);
   expect((v.current?.version??0)===version()&&(v.draft?.revision??0)===expected,'REVISION_CONFLICT');
   expect(!v.draft||v.draft.baseVersion===version(),'REVISION_CONFLICT');
   expect(!prior?.references.length,'INVALID_REFERENCE');
  }
  expect(Array.isArray(a.materials));
  for(const m of a.materials)selectable(c,w,m.reference,a.personal===true);
  const providedBy=previous?previous.draft!.providedBy:prior?.providedBy??'';
  const saved=await linked(1,false,()=>c.briefs.saveMaterialDraft({...step(1),id,expectedDraftRevision:integer(a.draft),baseVersion:version(),
    baseTaskRevision:rev(),body:string(a.body,200000),references:[],materials:a.materials as MaterialSelection[],
    providedBy,reason:string(a.reason??'',5000)}));
  const receipt=op==='publish'?await linked(0,true,()=>c.briefs.saveMaterialVersion({...step(),id,expectedRevision:rev(),
   expectedVersion:version(),draftRevision:saved.draft!.revision})):saved;
  if(a.personal&&typeof a.memo==='string')entry.memo={task:id,text:a.memo};
  return done({id},receipt);
 }
 const t=task(),taskBase={taskId:id,expectedRevision:rev()},external={...taskBase,expectedCollaborationRevision:integer(a.collab)};
 if(op==='self'||op==='undoSelf'){
  if(op==='self')expect(!pendingLocal()&&personal(t.owner,actor),'FORBIDDEN');
  c.selfCompletions.write({...step(),...taskBase,...(op==='self'?{action:'complete' as const,note:string(a.note,20000)}:
   {action:'correct' as const,completionId:string(a.completion),reason:required(a.reason,5000)})});
  return done();
 }
 const v=chat();
 const adopted=v.handoffs.find(h=>h.id===v.adoptedHandoffId);
 function checkSources(n:number){
  const rules=sourceRules(c,w,access,[{kind:'task_brief',workspaceId:w,taskId:id,version:n}]);
  expect(!rules.limited,'OUTBOUND_BLOCKED');
 }
 const checkOutbound=(text:string)=>{
  expect(!/(?:禁止|不得|不可|不允许|不)(?:外发|外供|对外提供)|内部标记[\s－-]*不外发|【内部背景】|仅限内部/.test(text.normalize('NFKC').replace(/[\s\p{Cf}]/gu,'')),'OUTBOUND_BLOCKED');
 };
 function inspectFile(name:string,bytes:Uint8Array){
  expect(/\.(?:txt|md|csv)$/i.test(name)&&bytes.length>0&&bytes.length<=25*1024*1024,'OUTBOUND_BLOCKED');
  let body:string;
  try{body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('OUTBOUND_BLOCKED');}
  expect(body.trim()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(body),'OUTBOUND_BLOCKED');
  checkOutbound(name);checkOutbound(body);
  return body;
 }
 if(op==='preview'||op==='prepare'){
  const prior=v.handoffs.find(h=>h.id===v.currentHandoffId)??v.handoffs.at(-1);
  checkSources(version());
  const recipient=required(a.recipient),due=date(a.date);
  expect(Array.isArray(a.keys)&&a.keys.every(x=>typeof x==='string'));
  const files:string[]=[],fileTexts:string[]=[];
  if(a.file){
   const file=a.file as Input;
   const bytes=Buffer.from(string(file.bytes,36000000),'base64');
   expect(bytes.length>0&&bytes.length<=25*1024*1024);
   const fileName=required(file.name),sha=digest(bytes);

   fileTexts.push(inspectFile(fileName,bytes));
   const fileKey=digest(JSON.stringify([w,actor.id,id,fileName,sha]));
   const fileLog=log[fileKey]??={digest:fileKey,steps:[randomUUID()]};
   save();
   const saved=await contents.save({workspaceId:w,operationId:fileLog.steps[0]!,name:fileName,sizeBytes:bytes.length,mediaType:'application/octet-stream',
    sha256:digest(bytes),representation:{kind:'original_bytes'}},bytes);
   files.push(saved.content.id);
  }
  if(prior&&prior.recipient!==recipient&&prior.state.send==='sent'){
   expect(['stopped','declined','withdrawn','expired'].includes(prior.state.external),'ACTIVE_EXECUTOR');
  }
  const input:PrepareHandoffInput={workspaceId:w,id,operationId:op==='preview'?randomUUID():step().operationId,
   expectedRevision:rev(),expectedCollaborationRevision:v.revision,expectedBriefVersion:version(),
   kind:!prior?'initial':prior.recipient!==recipient||['withdrawn','declined','expired','stopped'].includes(prior.state.external)?'reassign':'update',
   predecessorId:prior?.id??null,recipient,visibility:'restricted',publicSummary:'',referenceKeys:a.keys,contentIds:files,
   requirementsConfirmed:true,note:due?'截止日期 '+due:'未设期限',omitBackground:a.omit===true};
  const preview=await c.collaboration.preview(input);
  const s=preview.snapshot;
  checkOutbound([t.name,recipient,s.brief.body,...(s.materials??[]).flatMap(m=>[m.title,m.body]),...s.contents.map(f=>f.name),JSON.stringify(s.references),...(s.materials??[]).map(m=>m.versionLabel)].join('\n'));
  const stamp=digest(JSON.stringify([input.recipient,input.note,input.kind,input.predecessorId,s.task,s.brief.version,s.brief.body,
   s.references,s.materials?.map(m=>[m.title,m.versionLabel,m.sourceFingerprint,m.bodySha256,m.range]),s.contents.map(f=>[f.name,f.sha256]),preview.warnings]));
  if(op==='preview')return {stamp,snapshot:s,fileTexts,warnings:preview.warnings,recipient,note:input.note,kind:input.kind};
  expect(stamp===a.stamp,'REVISION_CONFLICT');
  const result=await c.collaboration.prepare(input);
  return done({handoff:result.handoff!.id});
 }
 if(op==='export'||op==='fact'){
  const handoff=string(a.handoff),h=v.handoffs.find(row=>row.id===handoff);
  expect(h,'NOT_FOUND');
  let attachments='';
  if(op==='export'||a.kind==='sent'||a.kind==='exported'){
   checkSources(h.briefVersion);
   const {snapshot}=c.collaboration.handoff(w,id,handoff).handoff;
   for(const f of snapshot.contents){
    const saved=await contents.read(w,f.id);
    expect(f.sha256===saved.content.sha256&&f.name===saved.content.name,'MATERIAL_UNAVAILABLE');
    const body=inspectFile(f.name,saved.bytes);
    if(a.personal)attachments+='\n\n## 附件原文 · '+f.name+'\n\n'+body;
   }
   checkOutbound(c.collaboration.markdown(w,id,handoff)+'\n'+h.note);
  }
  if(op==='export'){
   const text=c.collaboration.markdown(w,id,handoff)+'\n'+h.note+attachments;
   return {text};
  }
  const kind=string(a.kind) as ManualFactKind;
  expect(['exported','sent','received','accepted','adopted','started','stopped','withdrawn','declined','progress','blocked','unblocked'].includes(kind));
  const evidence=required(a.evidence,5000);
  await c.collaboration.fact({...step(),id,expectedRevision:rev(),expectedCollaborationRevision:v.revision,
   handoffId:handoff,kind,evidence,occurredAt:a.occurredAt?string(a.occurredAt):null,materialsProvided:kind==='sent',
   rightsDisposition:['stopped','withdrawn'].includes(kind)?evidence:'',priorStateBasis:''});
  return done();
 }
 const native=adopted&&access.native?.(id,adopted.id);
 if(native&&['review','receive','report'].includes(op))throw Error('FORBIDDEN');
 const isLocal=op==='submitLocal';
 if(isLocal||op==='repairLocal'||op==='localContext'||op==='localReview'){
  expect(a.personal===true&&(!v.adoptedHandoffId||native&&!isLocal)&&personal(t.owner,actor)&&!['done','terminated'].includes(t.status),'INVALID_STATE');
  if(t.caseId)expect(c.get('case',w,t.caseId).status!=='closed','PARENT_CLOSED');
  const b=brief().current;
  expect(b&&b.body.trim(),'INVALID_STATE');
  if(isLocal){
   expect(b.version===version(),'REVISION_CONFLICT');
   const pending=c.deliveries.list(w,id).deliveries.filter(d=>d.basisKind==='local-assessment'&&
    !d.supersededBy&&d.briefVersion===version()&&(!d.review||d.review.decision==='supplement'));
   if(a.previous){
    const prev=a.previous as DeliveryIdentity;
    const target=pending.find(d=>d.id===prev.deliveryId&&d.version===prev.version);
    expect(target?.review?.decision==='supplement'&&a.gap&&a.stage===(target.kind==='stage'),'REVISION_CONFLICT');
   }else expect(!a.gap&&!pending.length,'PENDING_REVIEW');
  }else{
   const {deliveryId,version:n}=delivery();
   const ctx=await c.acceptance.context(w,id,deliveryId,n);
   const d=ctx.detail.delivery;
   expect(!ctx.current&&!ctx.detail.supersededBy&&(native?
    d.basis.kind==='handoff'&&d.basis.handoffId===adopted.id:
    d.basis.kind==='local-assessment'&&d.basis.brief.version===b.version),'REVISION_CONFLICT');
   if(op==='repairLocal'){
    const m=ctx.detail.materials.find(x=>x.material.id===a.material);
    expect(m&&m.state!=='ready'&&m.state!=='forbidden'&&m.material.kind!=='link');
    const f=a.file as Input,name=required(f.name),bytes=Buffer.from(string(f.bytes,36000000),'base64');
    expect(bytes.length&&bytes.length<=25*1024*1024&&name===(m.content?.name||m.material.name));
    const expected=m.material.expected;
    expect(expected&&expected.sizeBytes===bytes.length&&expected.sha256===digest(bytes),'MATERIAL_UNAVAILABLE');
    const original=m.material.originalContentId?contents.get(w,m.material.originalContentId):null;
    const r=await contents.save({...step(1),name,sizeBytes:bytes.length,sha256:digest(bytes),
     mediaType:original?.mediaType??'application/octet-stream',representation:original?.representation??{kind:'original_bytes'}},bytes);
    await c.deliveries.repair({...step(),...taskBase,deliveryId,version:n,materialId:m.material.id,
     contentId:r.content.id,reason:'本人核对并补齐原件'});
    return done({deliveryId,version:n});
   }
   const decision=a.decision;
   expect(decision==='accepted'||decision==='supplement'||decision==='rejected');
   expect(typeof a.complete==='boolean'&&(!a.complete||decision==='accepted'&&ctx.canComplete),'INVALID_STATE');
   if(decision==='accepted')expect(ctx.canAccept&&ctx.detail.completeOriginal,'INVALID_STATE');
   const stamp=digest(JSON.stringify([w,actor.id,id,t.revision,v.revision,d,ctx.detail.materials,decision,a.complete]));
   if(op==='localContext')return {stamp,task:t.name,title:d.title,version:n,briefVersion:d.basis.brief.version,
    ...(native?{sender:d.source.author}:{}),brief:d.basis.brief.body,body:ctx.detail.body?.text??'',limits:d.limits,decision,complete:a.complete,
    files:ctx.detail.materials.filter(x=>x.material.kind!=='body').map(m=>({name:m.content?.name||m.material.name,state:m.state}))};
   expect(a.proof===ownerDecision&&a.stamp===stamp,'FORBIDDEN');
   const note=string(a.note,20000).trim();
   expect(decision==='accepted'||note.length);
   const r=await c.acceptance.write({...step(),...external,deliveryId,version:n,decision,note,completeTask:a.complete,
    previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
   return done({reviewId:r.record.id});
  }
 }
 if(isLocal||op==='report'||op==='receive'){
  const own=op==='report';
  if(own){
   expect(c.selfCompletions.view(w,id).canComplete&&personal(t.owner,actor),'FORBIDDEN');
   expect((brief().current?.version??0)===version(),'REVISION_CONFLICT');
  }else if(!isLocal)expect(adopted&&adopted.id===a.handoff,'REVISION_CONFLICT');
  const previous=(a.previous??null) as DeliveryIdentity|null;
  if(own){
   const saved=await stages.list(id);
   const prior=saved.find(r=>r.request===key);
   if(prior)return done({reportId:prior.reportId,version:prior.version});
   expect(saved.length===integer(a.reportVersion??0)&&!previous,'REVISION_CONFLICT');
  }
  if(previous&&!isLocal){
   const d=await c.deliveries.detail(w,id,previous.deliveryId,previous.version);
   expect(!d.supersededBy&&d.delivery.basis.kind==='handoff'&&
    d.delivery.basis.handoffId===adopted?.id,'REVISION_CONFLICT');
  }
  const report=isLocal&&a.reportId?await stages.get(id,integer(a.reportVersion),string(a.reportId)):null;
  if(report){
   expect(report.briefVersion===version()&&!a.text&&!a.file&&!a.title&&!a.missing,'REVISION_CONFLICT');
   const retry=log['attachment:'+report.request]?.steps[0];
   expect(!retry||(await stages.list(id)).some(x=>x.request===retry),'MATERIAL_UNAVAILABLE');
   for(const prior of c.deliveries.list(w,id).deliveries){
    if(prior.basisKind!=='local-assessment')continue;
    const archived=c.deliveries.metadata(w,id,prior.id,prior.version);
    expect(!archived.materials.some(m=>report.originals.some(o=>o.id===m.originalContentId)),'OPERATION_CONFLICT');
   }
  }
  const title=report?.title??required(a.title),author=isLocal?'本人':required(a.source),text=string(a.text??'',200000);
  expect(report||text.trim()||a.file,'MATERIAL_UNAVAILABLE');
  const materials:DeliveryMaterialInput[]=[],originals:{kind:'body'|'file';id:string;sha256:string;name:string}[]=[];
  async function store(kind:'body'|'file',name:string,bytes:Buffer){
   expect(bytes.length>0&&bytes.length<=25*1024*1024,'MATERIAL_UNAVAILABLE');
   const r=await contents.save({...step(kind==='body'?1:2),name,sizeBytes:bytes.length,sha256:digest(bytes),
    mediaType:kind==='body'?'text/plain':'application/octet-stream',
    representation:kind==='body'?{kind:'text',coverage:'full'}:{kind:'original_bytes'}},bytes);
   originals.push({kind,id:r.content.id,name,sha256:r.content.sha256});
   materials.push({kind,contentId:r.content.id,required:true});
  }
  if(report)for(const o of report.originals)materials.push({kind:o.kind,contentId:o.id,required:true});
  if(text.trim())await store('body','正文.txt',Buffer.from(text));
  if(a.file){
   const file=a.file as Input;
   await store('file',required(file.name),Buffer.from(string(file.bytes,36000000),'base64'));
  }
  if(own)return done(await stages.register({taskId:id,taskRevision:rev(),briefVersion:version(),version:integer(a.reportVersion??0)+1,
   title,source:author,request:key,originals}));
  if(a.missing)materials.push({kind:'missing',name:required(a.missing),required:true,expected:null});
  const result=await c.deliveries.receive({...step(),...external,title,kind:a.stage?'stage':'final',
   summary:'',done:'',notDone:'',evidence:a.candidate?'WorkBuddy 候选 '+string(a.candidate):report?'本人报告 '+report.reportId+' V'+report.version:'',limits:isLocal?string(a.limits??'',20000):'',source:{author,occurredAt:a.personal&&a.occurredAt?string(a.occurredAt):null},
   basis:isLocal?{kind:'local-assessment',briefVersion:version()}:{kind:'handoff',handoffId:adopted!.id},
   materials,replaces:previous,...(a.gap?{respondsTo:string(a.gap)}:{})});
  return done({deliveryId:result.delivery.id,version:result.delivery.version});
 }
 if(op==='review'){
  const {deliveryId,version:n}=delivery();
  const ctx=await c.acceptance.context(w,id,deliveryId,n);
  const decision=a.decision;
  expect(decision==='accepted'||decision==='supplement'||decision==='rejected');
  expect(!ctx.current&&!ctx.detail.supersededBy&&ctx.detail.delivery.basis.kind==='handoff'&&
   ctx.detail.delivery.basis.handoffId===adopted?.id,'REVISION_CONFLICT');
  if(decision==='accepted')expect(ctx.canAccept&&ctx.detail.completeOriginal&&(!a.complete||ctx.canComplete),'INVALID_STATE');
  await c.acceptance.write({...step(),...external,deliveryId,version:n,decision,note:string(a.note,20000),completeTask:a.complete===true,
    previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
  return done();
 }
 throw Error('INVALID_INPUT');
}
