import {createHash,randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import {uuid} from '../shared/cloud-knowledge.ts';
import {realDate} from '../shared/calendar.ts';
import {workDay} from '../shared/daily.ts';
import type {SingleReceipt} from '../shared/gsa.ts';
import {createIndependentTask,RootCommandError,type RootErrorCode} from './root-commands.ts';
import {runTransaction} from './reliable-operations.ts';

export {GSA_DRAFT_SCHEMA} from './gsa-draft-schema.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import {runOperation} from './reliable-operations.ts';
import {object} from './gsa-content.ts';
import {applyOption,suggestion,validDecision} from './gsa-merge.ts';
import {complete,type Versions} from '../shared/gsa.ts';
import {type Content,type RevisionMeta,type Proposal,changes,validContent,patchContent,reviewChange,exact,strings} from './gsa-content.ts';

interface Owner {workspaceId:string;actorId:string;generation:string}
type Target=import('./gsa-content.ts').DraftTarget;
type DecisionMeta=Pick<RevisionMeta,'pending'|'resolved'|'copyOf'|'matches'>;
type Predecessor=RevisionMeta['predecessor'];

function fail(code:RootErrorCode):never{throw new RootCommandError(code);}
function positive(n:unknown):n is number{return typeof n==='number'&&Number.isSafeInteger(n)&&n>0;}
function validTarget(x:Target){
 return x===null||!!x&&Object.keys(x).sort().join(',')==='caseId,version'&&uuid(x.caseId)&&positive(x.version);
}
function parse<T>(raw:unknown,valid:(value:T)=>boolean):T{
 if(typeof raw==='string'){
  try{const value=JSON.parse(raw);if(valid(value))return value;}catch{/* Invalid persisted JSON. */}
 }
 return fail('INVALID_STATE');
}
function digest(id:string,n:number,raw:string){
 return createHash('sha256').update(JSON.stringify([id,n,raw])).digest('hex');
}

function binding(scope:string[],id:string,conversation:string,target:Target){
 return createHash('sha256').update(JSON.stringify([...scope,id,conversation,target])).digest('hex');
}
function sameTarget(a:Target,b:Target){return a?.caseId===b?.caseId&&a?.version===b?.version;}
function validMeta(m:RevisionMeta){
 const prior=m?.predecessor;
 if(prior!==undefined&&(!exact(prior,['conversation','target','next','destination'])||m.author!=='owner'||
    !uuid(prior.conversation)||!uuid(prior.next)||prior.conversation===prior.next||!validTarget(prior.target)||
    !validTarget(prior.destination)||sameTarget(prior.target,prior.destination)))return false;
 if(m?.generated!==undefined&&(m.generated!==true||prior||m.author!=='owner'))return false;
 if(m?.pending!==undefined&&(!object(m.pending)||m.author!=='agent')||
    m?.resolved!==undefined&&(!object(m.resolved)||m.author!=='owner'||prior||m.generated)||
    m?.copyOf!==undefined&&(!positive(m.copyOf)||m.author!=='owner'||prior||m.generated||m.resolved))return false;
 return exact(m,[...(m?.matches?['matches']:[]),...(m?.pending?['pending']:[]),...(m?.resolved?['resolved']:[]),...(m?.copyOf?['copyOf']:[]),...(m?.generated?['generated']:[]),'author','turn','range','sources','changed','manual',...(prior?['predecessor']:[])])&&strings(m.changed)&&strings(m.sources)&&strings(m.manual)&&
  (m.author==='owner'?m.turn===null&&m.range===null&&!m.sources.length:m.author==='agent'&&uuid(m.turn)&&typeof m.range==='string'&&!!m.range);
}
function unpack(id:string,n:number,row:Record<string,unknown>){
 const {content,metadata,restored_from:from,created_at:at}=row;
 if(typeof content!=='string'||typeof metadata!=='string'||typeof at!=='string'||!Number.isFinite(Date.parse(at))||
    from!==null&&(!positive(from)||from>=n)||digest(id,n,JSON.stringify([content,metadata,from,at]))!==row.digest)fail('INVALID_STATE');
 return {revision:n,parent:n-1||null,from,at,...parse(metadata,validMeta),content:parse(content,validContent)};
}
export function gsaDrafts(db:DatabaseSync,owner:Owner,currentGeneration:()=>string,actor?:LocalActor){
 const {workspaceId,actorId,generation}=owner;
 if(!uuid(workspaceId)||typeof actorId!=='string'||!actorId.trim()||generation!==''&&!uuid(generation))fail('INVALID_INPUT');
 const scope=[workspaceId,actorId,generation];
 // The standalone v37 migration reader also operates on pre-decision databases.
 const open=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='gsa_decisions'").get()
  ?' AND NOT EXISTS (SELECT 1 FROM gsa_decisions p WHERE p.draft_id=d.id)':'';
 function active(){if(currentGeneration()!==generation)fail('REVISION_CONFLICT');}
 // The command wrapper owns the single receipt transaction for HTTP mutations.
 let insideCommand=false;
 function write<T>(action:()=>T){
  if(insideCommand){active();return action();}
  return runTransaction(db,()=>{active();return action();},fail);
 }
 function create(conversation:string,target:Target,content:Content){
  return write(()=>{
   if(!uuid(conversation)||!validTarget(target)||!validContent(content))fail('INVALID_INPUT');
   const id=randomUUID();
   db.prepare('INSERT INTO gsa_drafts(id,workspace_id,actor_id,generation,conversation,target,binding,head) VALUES(?,?,?,?,?,?,?,1)')
    .run(id,...scope,conversation,JSON.stringify(target),binding(scope,id,conversation,target));
   insert(id,1,content,null);
   return id;
  });
 }
 function history(id:string){
  return db.prepare('SELECT * FROM gsa_revisions WHERE draft_id=? ORDER BY revision').all(id)
   .map(row=>unpack(id,Number(row.revision),row));
 }
 function insert(id:string,n:number,content:Content,from:number|null,proposal?:Proposal,predecessor?:Predecessor,generated=false,details?:DecisionMeta){
  const previous=n>1?unpack(id,n-1,db.prepare('SELECT * FROM gsa_revisions WHERE draft_id=? AND revision=?').get(id,n-1)!):undefined;
  const changed=changes(previous?.content,content);
  const protectedFields=new Set(previous?.manual);
  if(proposal&&previous?.content.constraints.some(c=>!content.constraints.includes(c)))fail('REVISION_CONFLICT');
  if(proposal&&changed.some(k=>protectedFields.has(k)))fail('REVISION_CONFLICT');
  if(!proposal&&n>1)for(const key of changed)protectedFields.add(key);
  const meta:RevisionMeta={...details,...(generated?{generated:true}:{}),...(predecessor?{predecessor}:{}),author:proposal?'agent':'owner',turn:proposal?.turn??null,range:proposal?.range??null,
   sources:proposal?.sources??[],changed,manual:[...protectedFields]};
  if(!validMeta(meta)||!validDecision(meta,content,previous))fail('INVALID_INPUT');
  const metadata=JSON.stringify(meta),at=new Date().toISOString();
  const raw=JSON.stringify(content);
  db.prepare('INSERT INTO gsa_revisions(draft_id,revision,restored_from,metadata,content,digest,created_at) VALUES(?,?,?,?,?,?,?)')
   .run(id,n,from,metadata,raw,digest(id,n,JSON.stringify([raw,metadata,from,at])),at);
 }
 function decode(id:string,n:number,raw:unknown,hash:unknown){
  if(typeof raw!=='string'||digest(id,n,raw)!==hash)fail('INVALID_STATE');
  return parse(raw,validContent);
 }
 function read(id:string,revision?:number){
  active();
  const row=db.prepare(`SELECT head,conversation,target,binding,
    (SELECT max(revision) FROM gsa_revisions WHERE draft_id=d.id) AS latest
    FROM gsa_drafts d WHERE id=? AND workspace_id=? AND actor_id=? AND generation=? AND discarded=0${open}`)
   .get(id,...scope);
  if(!row)fail('NOT_FOUND');
  const target=parse(row.target,validTarget);
  if(!positive(row.head)||row.head!==row.latest||!validChain(db,id,row.head)||!uuid(row.conversation)||
     row.binding!==binding(scope,id,row.conversation,target))fail('INVALID_STATE');
  const n=revision===undefined?row.head:revision;
  if(!positive(n)||n>row.head)fail('REVISION_CONFLICT');
  const saved=db.prepare('SELECT * FROM gsa_revisions WHERE draft_id=? AND revision=?').get(id,n);
  if(!saved)fail('INVALID_STATE');
  const prior=n<row.head?history(id).find(x=>x.revision>n&&x.predecessor)?.predecessor:undefined;
  return {conversation:prior?prior.conversation:row.conversation,target:prior?prior.target:target,revision:n,content:unpack(id,n,saved).content};
 }
 function writable(target:Target){
  if(actor&&target&&!db.prepare("SELECT 1 FROM cases WHERE workspace_id=? AND id=? AND revision=? AND status<>'closed'")
    .get(workspaceId,target.caseId,target.version))fail('REVISION_CONFLICT');
 }
 function advance(id:string,head:number,content:Content,from:number|null,proposal?:Proposal,predecessor?:Predecessor,generated=false,details?:DecisionMeta){
  if(!positive(head+1))fail('INVALID_STATE');
  insert(id,head+1,content,from,proposal,predecessor,generated,details);
  const update=db.prepare('UPDATE gsa_drafts SET head=head+1 WHERE id=? AND head=? AND discarded=0').run(id,head);
  if(update.changes!==1)fail('REVISION_CONFLICT');
  return head+1;
 }
 function save(id:string,expected:number,content:Content){
  return write(()=>{
   const {revision,target}=read(id);
   writable(target);
   if(!validContent(content))fail('INVALID_INPUT');
   if(expected!==revision){
    if(!positive(expected)||expected>revision)fail('REVISION_CONFLICT');
    read(id,expected);
    const raw=JSON.stringify(content);
    db.prepare('INSERT INTO gsa_conflicts(draft_id,base,content,digest,created_at) VALUES(?,?,?,?,?)')
     .run(id,expected,raw,digest(id,expected,raw),new Date().toISOString());
    return {status:'conflict' as const,revision};
   }
   return {status:'saved' as const,revision:advance(id,revision,content,null)};
  });
 }
 function conflicts(id:string){
  const {revision}=read(id);
  return db.prepare('SELECT base,content,digest FROM gsa_conflicts WHERE draft_id=? ORDER BY id').all(id).map(row=>{
   if(!positive(row.base)||row.base>=revision)fail('INVALID_STATE');
   return {base:row.base,content:decode(id,row.base,row.content,row.digest)};
  });
 }
 function restore(id:string,expected:number,from:number){
  return write(()=>{
   const item=read(id);writable(item.target);
   if(item.revision!==expected||!positive(from)||from>=expected)fail('REVISION_CONFLICT');
   const selected=read(id,from);
   if(item.conversation!==selected.conversation)fail('REVISION_CONFLICT');
   return advance(id,expected,selected.content,from);
  });
 }
 function discard(id:string,expected:number){
  write(()=>{
   const item=read(id);writable(item.target);
   if(item.revision!==expected)fail('REVISION_CONFLICT');
   db.prepare('UPDATE gsa_drafts SET discarded=1 WHERE id=? AND head=?').run(id,expected);
  });
 }
 function describe(id:string){
  const item=read(id);
  return {...item,draftId:id,history:history(id).map(({content:_,...entry})=>entry),conflicts:conflicts(id)};
 }
 function list(){
  active();
  return db.prepare('SELECT id FROM gsa_drafts d WHERE workspace_id=? AND actor_id=? AND generation=? AND discarded=0'+open+' ORDER BY rowid DESC')
   .all(...scope).map(({id})=>{
    const {conversation,target,revision,content}=read(String(id));
    return {draftId:id,conversation,target,revision,intent:content.intent};
   });
 }
 function bound(conversation:string){
  active();
  const row=db.prepare('SELECT id FROM gsa_drafts d WHERE workspace_id=? AND actor_id=? AND generation=? AND conversation=? AND discarded=0'+open)
   .get(...scope,conversation);
  if(!row||!uuid(row.id))fail('NOT_FOUND');
  const item=describe(row.id);
  // Preserve independently authored fields without resurfacing removed
  // constraints or treating a restored copy of a proposal as owner input.
  const first=read(row.id,1).content;
  function project(range:string){
   const hidden=new Set<string>();
   for(const h of item.history){
    if(h.author==='agent'&&h.range!==range)for(const k of h.changed)hidden.add(k);
   }
   if(!item.content.cases?.length)hidden.delete('cases');
   if(!hidden.size)return;
   const safe={...item.content};
   if(hidden.has('single'))delete safe.single;
   if(hidden.has('cases'))delete safe.cases;
   if(hidden.has('constraints'))safe.constraints=first.constraints.filter(x=>item.content.constraints.includes(x));
   if(hidden.has('questions'))safe.questions=first.questions.filter(x=>item.content.questions.includes(x));
   if([...hidden].some(k=>k.includes('.')))delete safe.nodes;
   return safe;
  }
  // An explicit restore of a complete snapshot reopens the review.
  const anchor=item.history.findLast(h=>h.copyOf||h.generated||h.author!=='owner'||h.predecessor||h.from!==null||
   h.changed.some(k=>!k.includes('.')&&!uuid(k)));
  return {...item,ownerBinding:binding(scope,item.draftId,conversation,item.target),project,reviewing:!!(anchor?.generated||anchor?.from||anchor?.copyOf)&&complete(item.content)};
 }
 function propose(conversation:string,id:string,expected:number,patch:unknown,proposal:Proposal,request?:{question:string;linked:boolean;base:Content}){
  // Assistant completion already owns BEGIN IMMEDIATE. A failed turn receipt
  // must also roll back the proposal. Direct callers still get their own lock.
  const commit=()=>{
   active();
   const current=read(id);writable(current.target);
   if(current.conversation!==conversation||current.revision!==expected)fail('REVISION_CONFLICT');
   if(request){
    const previous=history(id).at(-1)!;
    const {content,changed,options,matches}=suggestion(request.base,current.content,previous.manual,patch,request.linked);
    if(!changed.length&&!options.length&&!matches.length)return expected;
    return advance(id,expected,content,null,proposal,undefined,false,
     options.length?{pending:{options,question:request.question}}:matches.length?{matches}:undefined);
   }
   const content=patchContent(current.content,patch);
   if(!changes(current.content,content).length)fail('INVALID_INPUT');
   return advance(id,expected,content,null,proposal);
  };
  return db.isTransaction?commit():write(commit);
 }
 function generate(conversation:string,expected:number,range:string){
  return write(()=>{
   const item=bound(conversation);
   writable(item.target);
   if(item.revision!==expected||item.project(range)||item.reviewing||!complete(item.content))fail('REVISION_CONFLICT');
   return advance(item.draftId,expected,item.content,null,undefined,undefined,true);
  });
 }
 function versions(conversation:string,key:unknown):Versions{
  const item=bound(conversation),id=item.draftId;
  const first=item.history.findLast(x=>x.predecessor)?.revision??1;
  const rows=history(id),items:Versions['items']=[];
  let content:Content|undefined,previous:Content|undefined;
  for(const row of rows){
   if(row.revision<first)continue;
   const base=row.revision>first?row.parent:null;
   const reference='v'+row.revision;
   items.push({key:reference,base,at:row.at,source:row.from?'v'+row.from:row.copyOf?'c'+row.copyOf:
    row.resolved?'resolved':row.generated?'generated':row.pending?'pending':row.author});
   if(reference===key){content=row.content;if(base)previous=rows[base-1]!.content;}
  }
  for(const [i,copy] of item.conflicts.entries()){
   if(copy.base<first)continue;
   const reference='c'+(i+1);
   items.push({key:reference,base:copy.base,at:'',source:'conflict'});
   if(reference===key){content=copy.content;previous=rows[copy.base-1]!.content;}
  }
  if(key!==''&&!content)fail('REVISION_CONFLICT');
  return {items:items.reverse(),...(content?{content}:{}),...(previous?{previous}:{})};
 }
 function review(conversation:string,operationId:string,expected:number,range:string,change:unknown,verify:()=>boolean,turn?:string,allowed:ReadonlySet<string>=new Set()){
  active();
  if(!actor||actor.id!==actorId)fail('NOT_FOUND');
  return runOperation(db,workspaceId,actor,operationId,{action:'gsa-review',generation,conversation,expected,range,change},()=>{
   const item=bound(conversation),id=item.draftId;
   writable(item.target);
   if(item.project(range)||!positive(expected)||expected>item.revision)fail('REVISION_CONFLICT');
   const linked=verify();
   if(!object(change))fail('INVALID_INPUT');
   const receipt=(revision:number,savedCopy=false)=>({contract:'aurora.gsa-review/1',revision,savedCopy});
   if(change.type==='resolve'){
    const last=item.history.at(-1)!,index=change.index;
    if(!exact(change,['type','turn','index'])||expected!==item.revision||!last.pending||!turn||
       change.turn!==turn||turn!==last.turn||last.range!==range)fail('REVISION_CONFLICT');
    if(index!==null&&(typeof index!=='number'||!Number.isSafeInteger(index)||!last.pending.options[index]))fail('REVISION_CONFLICT');
    const choice=index===null?null:last.pending.options[index]!;
    if(choice&&linked&&item.content.nodes?.find(n=>n.nodeId===choice.nodeId)?.kind==='goal')fail('REVISION_CONFLICT');
    const content=choice?applyOption(item.content,choice):item.content;
    return receipt(advance(id,expected,content,null,undefined,undefined,false,{resolved:{turn,index}}));
   }
   if(change.type==='restore'){
    if(!exact(change,['type','key'])||expected!==item.revision||typeof change.key!=='string'||change.key==='v'+expected)fail('REVISION_CONFLICT');
    const content=versions(conversation,change.key).content;
    if(!content||!complete(content))fail('REVISION_CONFLICT');
    const source=Number(change.key.slice(1));
    return receipt(change.key.startsWith('c')?
     advance(id,expected,content,null,undefined,undefined,false,{copyOf:source}):
     advance(id,expected,content,source));
   }
   if(expected!==item.revision){
    const prior=read(id,expected);
    if(prior.conversation!==conversation)fail('REVISION_CONFLICT');
    const copy=reviewChange(prior.content,change,linked,allowed);
    if(!changes(item.content,copy).length||!changes(prior.content,copy).length)fail('REVISION_CONFLICT');
    const raw=JSON.stringify(copy);
    db.prepare('INSERT INTO gsa_conflicts(draft_id,base,content,digest,created_at) VALUES(?,?,?,?,?)')
     .run(id,expected,raw,digest(id,expected,raw),new Date().toISOString());
    return receipt(item.revision,true);
   }
   if(!item.reviewing)fail('REVISION_CONFLICT');
   const next=reviewChange(item.content,change,linked,allowed);
   return receipt(changes(item.content,next).length?advance(id,expected,next,null):expected);
  },fail);
 }
 function command(x:Record<string,unknown>,checkCase:(target:NonNullable<Target>)=>void){
  active();
  const {action,draftId:id,expectedRevision:expected,operationId}=x;
  if(action==='list'&&exact(x,['action']))return {drafts:list()};
  if(action==='locate'&&uuid(id)&&exact(x,['action','draftId'])){
   const {conversation,target,revision,content}=read(id);
   return {draftId:id,conversation,target,revision,intent:content.intent};
  }
  if(action==='read'&&uuid(id)&&exact(x,['action','draftId']))return describe(id);
  if(action==='revision'&&uuid(id)&&positive(x.revision)&&exact(x,['action','draftId','revision']))return read(id,x.revision);
  if(!actor||actor.id!==actorId||!uuid(operationId))fail('INVALID_INPUT');
  const mutate=()=>{
   active();
   insideCommand=true;
   try{
    if(action==='create'&&exact(x,['action','operationId','target','content'])){
     const target=x.target as Target,content=x.content as Content;
     if(!validTarget(target)||!validContent(content)||content.nodes!==undefined||content.single!==undefined||content.cases!==undefined)fail('INVALID_INPUT');
     if(target)checkCase(target);
     return {draftId:create(randomUUID(),target,content),revision:1};
    }
    if(!uuid(id)||!positive(expected))fail('INVALID_INPUT');
    const keys=['action','operationId','draftId','expectedRevision'];
    const draftId=id;
    if(action==='choose'&&exact(x,[...keys,'target'])){
     const old=read(id),target=x.target as Target;
     if(!validTarget(target)||old.target||!old.content.cases?.length||old.revision!==expected||
        target&&!old.content.cases.includes(target.caseId))fail('REVISION_CONFLICT');
     if(target)checkCase(target);
     const cleared=advance(id,expected,{...old.content,cases:[]},null);
     return {revision:target?retarget(old.conversation,null,target,cleared):cleared};
    }
    function retarget(conversation:string,prior:Target,target:Target,base:number){
     const next=randomUUID();
     const revision=advance(draftId,base,read(draftId).content,null,undefined,
      {conversation,target:prior,next,destination:target});
     db.prepare('UPDATE gsa_drafts SET conversation=?,target=?,binding=? WHERE id=?')
      .run(next,JSON.stringify(target),binding(scope,draftId,next,target),draftId);
     return revision;
    }
    if(action==='retarget'&&exact(x,[...keys,'target'])){
     const old=read(id),target=x.target as Target;
     if(!validTarget(target))fail('INVALID_INPUT');
     if(old.revision!==expected||sameTarget(old.target,target))fail('REVISION_CONFLICT');
     writable(old.target);
     if(target)checkCase(target);
     return {revision:retarget(old.conversation,old.target,target,expected)};
    }
    if(action==='save'&&exact(x,[...keys,'patch']))
     return save(id,expected,patchContent(read(id,expected).content,x.patch));
    if(action==='restore'&&exact(x,[...keys,'from'])&&positive(x.from))
     return {revision:restore(id,expected,x.from)};
    if(action==='discard'&&exact(x,'threadRevision' in x?[...keys,'threadRevision']:keys)){
     if('threadRevision' in x&&!positive(x.threadRevision))fail('INVALID_INPUT');
     discard(id,expected);return {discarded:true};
    }
    fail('INVALID_INPUT');
   }finally{insideCommand=false;}
  };
  return runOperation(db,workspaceId,actor,operationId,{action:'gsa-draft',generation,input:x},
   ()=>({contract:'aurora.gsa-draft/1',...mutate()}),fail);
 }
 function singleReceipt(draftId:string):SingleReceipt|undefined{
  active();
  const row=db.prepare('SELECT result_json FROM root_operations WHERE id=? AND workspace_id=? AND actor_id=?')
   .get(draftId,workspaceId,actorId);
  if(!row)return;
  const r=JSON.parse(String(row.result_json));
  // A legacy independent creation used the draft id directly for the task operation.
  if(r?.kind==='task'&&uuid(r.id)&&!r.caseId)return {contract:'aurora.single/1',draftId,taskId:r.id,day:'',due:r.dueDate??'',revision:0,origin:''};
  if(r?.contract!=='aurora.single/1'||r.draftId!==draftId||!uuid(r.taskId)||!uuid(r.origin))fail('OPERATION_CONFLICT');
  return r;
 }
 function confirmSingle(conversation:string,revision:number,input:{draftId:string;origin:string;day:string;due:string;today:string},verify:()=>void){
  const {draftId,origin,day,due,today}=input;
  if(!actor||actor.id!==actorId||!uuid(draftId)||!uuid(origin)||!positive(revision)||
   ![due,day].every(date=>typeof date==='string'&&(!date||realDate(date))))fail('INVALID_INPUT');
  active();
  let created=false;
  const receipt=runOperation<SingleReceipt>(db,workspaceId,actor,draftId,
   {action:'independent',generation,conversation,revision,...input},()=>{
    verify();
    const item=read(draftId),single=item.content.single;
    if(!single||item.target||item.conversation!==conversation||item.revision!==revision||
       today!==workDay()||day&&day<today||due&&due<today)fail('REVISION_CONFLICT');
    const task=createIndependentTask(db,workspaceId,actor,single.title.trim(),due);
    created=true;
    return {contract:'aurora.single/1',draftId,revision,taskId:task.id,day,due,origin};
   },fail);
  return {created,receipt};
 }
 return {singleReceipt,confirmSingle,create,read,save,conflicts,restore,discard,command,bound,propose,generate,review,versions};
}

export type DraftStore=ReturnType<typeof gsaDrafts>;

function validChain(db:DatabaseSync,id:string,head:number){
 const entries=db.prepare('SELECT * FROM gsa_revisions WHERE draft_id=? ORDER BY revision').all(id);
 if(entries.length!==head)return false;
 let previous:Content|undefined,meta:RevisionMeta|undefined;
 const manual=new Set<string>(),seen=new Set<string>();
 let last:Predecessor;
 for(const [i,r] of entries.entries()){
  if(r.revision!==i+1)return false;
  const entry=unpack(id,i+1,r);
  if(!validDecision(entry,entry.content,meta)||entry.resolved&&entry.from!==null)return false;
  if(entry.copyOf){
   const row=db.prepare('SELECT content FROM gsa_conflicts WHERE draft_id=? AND base<? ORDER BY id LIMIT 1 OFFSET ?')
    .get(id,i+1,entry.copyOf-1);
   if(!row||row.content!==r.content||entry.from!==null)return false;
  }
  meta=entry;
  if(entry.generated&&(!i||entry.from!==null||entry.changed.length||!complete(entry.content)))return false;
  if(entry.predecessor){
   const p=entry.predecessor;
   if(!i||entry.from!==null||entry.changed.length||seen.has(p.next)||
      last&&(last.next!==p.conversation||!sameTarget(last.destination,p.target)))return false;
   seen.add(p.conversation);last=p;
  }
  if(i===0&&(entry.author!=='owner'||entry.from!==null))return false;
  if(entry.from!==null&&(entry.author!=='owner'||entries[entry.from-1]?.content!==r.content))return false;
  if(JSON.stringify(entry.changed)!==JSON.stringify(changes(previous,entry.content)))return false;
  if(entry.author==='agent'&&previous?.constraints.some(c=>!entry.content.constraints.includes(c)))return false;
  if(entry.author==='agent'&&entry.changed.some(k=>manual.has(k)))return false;
  if(i&&entry.author==='owner')for(const k of entry.changed)manual.add(k);
  if(JSON.stringify([...manual])!==JSON.stringify(entry.manual))return false;
  previous=entry.content;
 }
 if(last){
  const row=db.prepare('SELECT conversation,target FROM gsa_drafts WHERE id=?').get(id);
  if(row?.conversation!==last.next||!sameTarget(last.destination,parse(row.target,validTarget)))return false;
 }
 for(const conflict of db.prepare('SELECT * FROM gsa_conflicts WHERE draft_id=?').iterate(id)){
  if(!positive(conflict.base)||conflict.base>=head||typeof conflict.content!=='string'||
   conflict.digest!==digest(id,conflict.base,conflict.content))return false;
  parse(conflict.content,validContent);
 }
 return true;
}

// Validate the full chain, including discarded drafts, before accepting a database or archive.
export function validDraftStore(db:DatabaseSync,w:string){
 try{
  let epoch:unknown;
  for(const row of db.prepare('SELECT * FROM gsa_drafts').iterate()){
   const {id,actor_id:actor,conversation,generation,head}=row;
   if(!uuid(id)||!uuid(conversation)||row.workspace_id!==w||typeof actor!=='string'||!actor.trim()||
    !positive(head)||generation!==''&&!uuid(generation)||epoch!==undefined&&epoch!==generation)return false;
   epoch=generation;
   const target=parse(row.target,validTarget);
   if(row.binding!==binding([w,actor,generation],id,conversation,target))return false;
   if(target&&!db.prepare('SELECT 1 FROM cases WHERE workspace_id=? AND id=? AND revision>=?').get(w,target.caseId,target.version))return false;
   if(!validChain(db,id,head))return false;
  }
  return true;
 }catch{return false;}
}

// Only called on a verified, private staging copy before switching the active pointer.
export function rebindDrafts(db:DatabaseSync,w:string,actor:string,token:string){
 if(!uuid(token)||!validDraftStore(db,w))fail('INVALID_STATE');
 runTransaction(db,()=>{
  for(const row of db.prepare('SELECT * FROM gsa_drafts').all()){
   if(row.actor_id!==actor)fail('FORBIDDEN');
   const hash=binding([w,actor,token],String(row.id),String(row.conversation),parse(row.target,validTarget));
   db.prepare('UPDATE gsa_drafts SET generation=?,binding=? WHERE id=?').run(token,hash,row.id!);
  }
  if(!validDraftStore(db,w))fail('INVALID_STATE');
 },fail);
}
