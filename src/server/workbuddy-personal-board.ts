import {library} from './workbuddy-personal-knowledge.ts';
import {ContentError} from './content-errors.ts';
import {createHash,randomUUID} from 'node:crypto';
import {closeSync,fstatSync,fsyncSync,lstatSync,openSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import {dirname,join,parse} from 'node:path';
import {uuid} from '../shared/cloud-knowledge.ts';
import {identity,readBoard} from './workbuddy-personal-root.ts';
import {syncPath} from './workspace-generation.ts';
import type {openWorkBuddy} from './workbuddy-runtime.ts';
import {ownerDecision,type WorkLog} from './workbuddy-cases.ts';

type Input=Record<string,unknown>;
function valid(condition:unknown):asserts condition {
 if(!condition)throw Error('INVALID_INPUT');
}
function number(x:unknown){return Number.isSafeInteger(x)&&Number(x)>=0}
function filename(x:unknown):asserts x is string{
 valid(typeof x==='string'&&x===x.trim()&&x.length&&Buffer.byteLength(x)<=220&&!/^[.]|[\/\\:\x00-\x1f\x7f]/.test(x));
}

// Only the selected bytes are kept, never a client path. Bound incomplete
// transfers across views and release them even if a frame disappears.
const max=25*1024*1024;
let reserved=0;
export function attachment(){
 let key:unknown,parts:Buffer[]=[],size=0,timer:NodeJS.Timeout|undefined;
 function reset(){
  clearTimeout(timer);reserved-=size;size=0;parts=[];key=undefined;
 }
 return {
  receive(a:Input){
   if(a.action==='cancel'){if(a.key===key)reset();return {}}
   try{
    if(a.revision===0){reset();key=a.key}
    valid(uuid(a.key)&&key===a.key&&a.revision===parts.length&&typeof a.body==='string'&&a.body.length>0&&a.body.length<=48000);
    const b=Buffer.from(a.body,'base64');
    valid(b.toString('base64')===a.body&&b.length+size<=max&&parts.length<1024&&reserved+b.length<=4*max);
    parts.push(b);size+=b.length;reserved+=b.length;
    clearTimeout(timer);timer=setTimeout(reset,120000);timer.unref();
    return {echo:b.toString('base64')};
   }catch(e){reset();throw e}
  },
  take(a:Input){
   const f=a.file as Input;
   try{
    valid(a.key===key&&size>0&&f.size===size);
    filename(f.name);
    return {name:f.name,bytes:Buffer.concat(parts).toString('base64')};
   }finally{reset()}
  }
 };
}

export function download(base:string,file:{name:string;bytes:string}){
 filename(file.name);
 const dir=join(dirname(base),'Downloads');
 valid(realpathSync(dir)===dir&&lstatSync(dir).isDirectory());
 const bytes=Buffer.from(file.bytes,'base64'),{name,ext}=parse(file.name);
 for(let n=0;n<1000;n++){
  const leaf=n?name+' ('+n+')'+ext:file.name,path=join(dir,leaf);
  let fd;
  try{fd=openSync(path,'wx+',0o600)}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')continue;throw e}
  const opened=fstatSync(fd);
  const own=()=>{const st=lstatSync(path,{throwIfNoEntry:false});return st?.ino===opened.ino&&st.dev===opened.dev};
  try{
   writeFileSync(fd,bytes);fsyncSync(fd);syncPath(dir);
   valid(own()&&readFileSync(path).equals(bytes)&&own());
   return {name:leaf};
  }catch(e){if(own())unlinkSync(path);throw e}
  finally{closeSync(fd)}
 }
 throw Error('NO_SPACE');
}

type Settings={marks?:Record<string,Record<string,boolean>>;theme?:string;position?:Input;recent?:Input[]};
function preferences(dir:string,id:string){
 const path=join(dir,'board.json');
 const state:Settings=readBoard(dir,id);
 function save(){
  const tmp=path+'-'+randomUUID();
  const text=JSON.stringify({format:'aurora.workbuddy.board/1',owner:identity(dir,id),state});
  valid(Buffer.byteLength(text)<=32768);
  writeFileSync(tmp,text,{flag:'wx',mode:0o600,flush:true});
  renameSync(tmp,path);syncPath(dir);
  return {};
 }
 return {state,save};
}

export async function board(a:Input,base:string,dir:string,space:ReturnType<typeof openWorkBuddy>,
 log:WorkLog,save:()=>void,upload:ReturnType<typeof attachment>,proof?:symbol){
 const {action,id,version,key}=a;
 const knowledge=library(space,log,save);
 function allow(fields:string){
  valid(Object.keys(a).every(k=>k==='action'||fields.split(' ').includes(k)));
 }
 const work=async(op:string,data:Input)=>{
  try{return await space.work({op,key:randomUUID(),...data,personal:true},log,save)}
  catch(e){
   if((op==='reportView'||op==='findReport')&&e instanceof ContentError&&
    ['CONTENT_MISSING','CONTENT_CHANGED','CONTENT_MISMATCH','CONTENT_NOT_READY'].includes(e.code))throw Error('MATERIAL_UNAVAILABLE');
   throw e;
  }
 };
 if(action==='position'||action==='theme'){
  const {state,save:store}=preferences(dir,space.workspace.id);
  if(action==='theme'){
   allow('name');valid(typeof a.name==='string'&&['light','dark','system'].includes(a.name));
   state.theme=a.name;
  }else{
   allow('kind id version folder report tab scroll caret offset filter parent list');
   valid(typeof a.kind==='string'&&['task','case','knowledge'].includes(a.kind)&&(id===undefined||uuid(id))&&
    typeof a.folder==='string'&&/^[a-z]{1,16}$/.test(a.folder)&&
    (a.report===undefined||uuid(a.report))&&(a.parent===undefined||uuid(a.parent))&&(a.filter===undefined||a.filter==='needs'||a.filter==='due'||a.filter==='star'||a.filter==='review')&&
    (a.list===undefined||typeof a.list==='boolean')&&[version,a.tab,a.scroll,a.caret,a.offset].every(v=>v===undefined||number(v)));
   const {action:_,...p}=a;
   state.position=p;
   if(id)state.recent=[p,...(state.recent??[]).filter(x=>x.id!==id||x.kind!==p.kind)].slice(0,12);
  }
  return store();
 }
 if(action==='board'||action==='search'){
  allow(action==='search'?'name':'');
  const desk=space.desk(),{tasks,cases,assets,complete}=desk.overview(true);
  const notes=await work('kList',{}) as {drafts:{draftId:string;name:string;revision:number}[]};
  const drafts=notes.drafts.map(d=>({id:d.draftId,name:d.name,revision:d.revision}));
  if(action==='board'){
   const {marks,...state}=preferences(dir,space.workspace.id).state;
   return {...state,complete,tasks:tasks.map(t=>{
    const m=marks?.[t.id];
    const folders=new Set(t.folders);
    if(t.status==='running'&&!t.needs)folders.delete('inbox');
    if(m?.archive){folders.add('archive');folders.delete('inbox')}
    if(['review','changes','running'].includes(t.status))folders.add('sent');
    return {...t,star:m?.star,read:m?.read,archive:m?.archive,folders:[...folders]};
   }),cases,knowledge:[...drafts,...knowledge.list(),...assets],welcome:!lstatSync(join(base,'welcome'),{throwIfNoEntry:false})};
  }
  valid(typeof a.name==='string'&&a.name.trim()&&a.name.length<=100);
  const q=a.name.trim().toLowerCase(),hits:Input[]=desk.search(q);
  for(const x of knowledge.history)if([x.name,x.conditions,x.observation,x.hypothesis,x.counter,x.advice,x.sample,x.unknown].some(s=>s.toLowerCase().includes(q)))
   hits.push({kind:'knowledge',id:x.id,name:x.name,version:x.version});
  for(const task of tasks){
   const t={kind:'task' as const,id:task.id};
   const latest=desk.detail(t);
   if('draftRevision' in latest&&latest.draftRevision&&latest.body.toLowerCase().includes(q)&&
    !hits.some(h=>h.id===task.id&&!h.version))hits.push({...t,name:task.name,code:task.code});
  }
  for(const d of drafts){
   const {snapshot}=await work('kDraft',{draftId:d.id,revision:d.revision}) as {snapshot:Input};
   if([d.name,snapshot.body,snapshot.source].some(x=>String(x??'').toLowerCase().includes(q)))hits.push({kind:'knowledge',...d});
  }
  for(const x of assets){
   for(let n=x.version;n>0;n--){
    const t={kind:'knowledge' as const,id:x.id,version:n};
    const r=desk.detail(t);
    if('source' in r&&String(r.source??'').toLowerCase().includes(q)&&!hits.some(h=>h.id===t.id&&h.version===n))
     hits.push({...t,name:r.name});
   }
  }
  return hits;
 }
 const {action:_,...args}=a;
 if(action==='experienceFromReview'){
  allow('id key deliveryId version reviewId body');
  valid(uuid(id)&&uuid(key)&&uuid(a.reviewId)&&uuid(a.deliveryId)&&number(version));
  const ctx=await work('delivery',{id,deliveryId:a.deliveryId,version}) as {current?:{id:string;decision:string};detail:{completeOriginal:boolean;supersededBy:unknown;delivery:{title:string}}};
  valid(ctx.current?.id===a.reviewId&&ctx.current?.decision==='accepted'&&ctx.detail.completeOriginal&&!ctx.detail.supersededBy);
  const ref={taskId:id,deliveryId:a.deliveryId,version:Number(version),reviewId:a.reviewId};
  const old=Object.values(log).find(e=>e.experience?.reviewId===ref.reviewId);
  if(old?.result)return old.result;
  valid(typeof a.body==='string'&&a.body.trim()&&a.body.length<=12000);
  const result=await work('kSave',{key,name:('经验 · '+ctx.detail.delivery.title).slice(0,200),body:a.body,
   from:{kind:'delivery',...ref},scope:'本机经验'});
  log[key]!.experience=ref;save();
  return result;
 }
 if(action==='kSave'){
  allow('key draftId revision fork target from experience name body conditions scope file source');
  valid(uuid(key)&&typeof a.name==='string'&&a.name.trim()&&a.name.length<=200);
  const from=a.from as Input|undefined;
  valid(!from||['manual','report','file','dialog','knowledge','delivery'].includes(String(from.kind)));
  if(from?.kind==='delivery')valid(uuid(from.reviewId)&&typeof a.body==='string'&&a.body.trim()&&typeof a.conditions==='string'&&a.conditions.trim());
  const target=a.target as Input|undefined;
  const lessons=a.draftId?knowledge.lineage(a.draftId):target?knowledge.lineage(target.id,target.version):[];
  const support=[];
  if(a.experience){
   const x=await knowledge.effective(a.experience as {id:string;version:number});
   valid(x.sources.every(s=>s.taskId)&&!a.draftId&&from?.kind==='report'&&x.sources.some(s=>s.id===from.reportId&&s.taskId===from.taskId&&s.version===from.version));
   for(const s of x.sources)if(s.id!==from.reportId)support.push({kind:'report',taskId:s.taskId,reportId:s.id,version:s.version});
   const index=lessons.findIndex(l=>l.id===x.id);
   lessons.splice(index<0?lessons.length:index,index<0?0:1,{id:x.id,version:x.version});
  }
  return work('kSave',{...args,...(from?.kind==='delivery'?{scope:a.conditions}:{}),...(lessons.length?{lessons,support}:{}),...(a.file?{file:upload.take(a)}:{})});
 }
 if(action==='goals'){allow('');return work(action,{})}
 if(action==='sources'){
  allow('kind q offset');
  const page=await work(action,args) as import('../shared/material-contracts.ts').MaterialDirectory;
  const items=[];
  for(const m of page.items){
   if(m.reference.kind==='knowledge'){
    try{await knowledge.asset(m.reference,false)}catch{continue}
   }
   items.push(m);
  }
  return {...page,items};
 }
 if(action==='material'){
  allow('reference range');
  const r=a.reference as {kind:string;id:string;version:number};
  if(r.kind==='knowledge')await knowledge.asset(r,false);
  return work(action,args);
 }
 if(action==='goal'){
  allow('key name purpose criterion scope period');valid(uuid(key));return work(action,args);
 }
 valid(uuid(id));
 if(action==='commitPlan'||action==='resumePlan'){
  valid(uuid(key));
  allow(action==='commitPlan'?'id key rev rows formal':'id key');
  const rows=(action==='commitPlan'?a.rows:log[key]?.plan?.rows) as {materials?:Parameters<typeof knowledge.select>[0]}[];
  valid(Array.isArray(rows)&&rows.length<=12);
  for(const row of rows)await knowledge.select(row.materials??[]);
  if(action==='commitPlan')return work(action,{key,id,rev:a.rev,rows:a.rows,formal:a.formal===true});
  const plan=log[key]?.plan;
  valid(plan?.id===id);
  return work('commitPlan',{key,id,rev:plan.rev,rows:plan.rows,formal:plan.formal});
 }
 if(action==='judgeGoal'){
  allow('key id rev goalId version goalRev conclusion text');
  valid(uuid(key)&&proof===ownerDecision);
  return work('judgeGoal',{...args,proof});
 }
 if(action==='experience'){
  allow(a.change==='delete'?'id version key change relearn':'id version key change name conditions sample observation hypothesis counter advice unknown');
  valid(uuid(key));return knowledge.manage(a);
 }
 if(action==='kOriginal'){
  allow('id version contentId');
  return download(base,await work(action,args) as {name:string;bytes:string});
 }
 if(action==='kTask'){
  allow('id version rev key name range purpose body background');valid(uuid(key));return knowledge.create(a);
 }
 if(action==='kManage'){
  allow('id key rev version change note');valid(uuid(key));
  if(a.change==='restore'){
   const v=await work('kView',{id,version}) as {snapshot:{originals:{id:string}[]}};
   for(const {id:contentId} of v.snapshot.originals)await work('kOriginal',{id,version,contentId});
  }
  return work(action,args);
 }
 if(action==='mark'){
  allow('id mark set');
  valid(typeof a.mark==='string'&&['star','read','archive'].includes(a.mark)&&typeof a.set==='boolean');
  valid(space.desk().overview().tasks.some(t=>t.id===id));
  const {state,save:store}=preferences(dir,space.workspace.id);
  const marks=state.marks??={},m=marks[id]??={};
  if(a.set)m[a.mark]=true;else delete m[a.mark];
  if(!Object.keys(m).length)delete marks[id];
  return store();
 }
 if(action==='snapshot'){allow('id handoff');return work(action,args)}
 if(action==='original'){
  allow('id deliveryId version material');
  return download(base,await work(action,args) as {name:string;bytes:string});
 }
 switch(action){
  case 'taskView':{
   allow('id');
   const view=await work(action,{id}) as {reports:{request:string}[];draft?:{revision:number;version:number};current?:{revision:number;version:number}};
   const current=knowledge.decorate(id,view.current);
   const draft=knowledge.decorate(id,view.draft,true,current?.version);
   for(const b of [current,draft])for(const m of b?.materials??[]){
    if(m.reference.kind==='knowledge'){
     try{await knowledge.asset(m.reference,false)}catch{Object.assign(m,{body:null,unavailable:true})}
    }
   }
   return {...view,memo:Object.values(log).findLast(e=>e.result&&e.memo?.task===id)?.memo?.text??'',current,draft,reports:view.reports.map(r=>{
    const retry=log['attachment:'+r.request]?.steps[0];
    return retry&&!view.reports.some(x=>x.request===retry)?{...r,retry}:r;
   })};
  }
  case 'briefVersion':{
   allow('id version');
   const b=knowledge.decorate(id,await work(action,{id,version}) as {revision:number;version:number});
   for(const m of b?.materials??[])if(m.reference.kind==='knowledge'){
    try{await knowledge.asset(m.reference,false)}catch{m.body=null}
   }
   return b;
  }
  case 'caseView':allow('id');return work(action,{id});
  case 'localReceipt':
   allow('id key');valid(uuid(key));return work(action,{id,request:key});
  case 'reportReceipt':{
   allow('id key');valid(uuid(key));
   return {result:await work('findReport',{id,request:key})};
  }
  case 'kView':{
   allow('id version');
   if(knowledge.list().some(x=>x.id===id))return knowledge.view(id,version);
   const v=await work(action,{id,version}) as {id:string;version:number};
   const refs=(v as {snapshot?:{sources?:{reference:Input}[]}}).snapshot?.sources??[];
   const supportCount=new Set(refs.filter(s=>s.reference.kind==='delivery').map(s=>s.reference.taskId)).size;
   const runCount=Object.values(log).filter(e=>{
    const r=(e.result as {provided?:{methods?:{id:string;version:number}[]}})?.provided;
    return r?.methods?.some(m=>m.id===id&&m.version===version);
   }).length;
   let blocked=false;
   if(refs.some(s=>s.reference.kind==='delivery')){
    try{await knowledge.asset(v,false)}catch{blocked=true}
   }
   if(blocked)return {id,version,limited:true,blocked:true,links:[],history:{versions:[]},snapshot:{body:'',name:'来源已失效'}};
   return {...v,supportCount,runCount,...knowledge.usage(v),lessons:knowledge.lineage(id,version)};
  }
  case 'kDraft':case 'kCompare':case 'kConfirm':{
   allow(action==='kConfirm'?'id revision key stamp':'id revision');
   if(action==='kConfirm'){
    const note=await work('kDraft',{draftId:id,revision:a.revision}) as {from:{kind:string};snapshot:{sources?:{kind:string}[]}};
    if(note.from.kind==='delivery'||note.snapshot.sources?.some(x=>x.kind==='delivery')){
     if(proof!==ownerDecision)throw Error('NOT_BOUND');
    }
   }
   const lessons=knowledge.lineage(id);
   if(action!=='kDraft')for(const ref of lessons)await knowledge.effective(ref);
   const d={draftId:id,revision:a.revision,...(lessons.length?{lessons}:{})};
   if(action==='kConfirm'){valid(uuid(key));return work(action,{...d,key,stamp:a.stamp})}
   return work(action,d);
  }
  case 'reportView':case 'download':{
   allow(action==='download'?'id version reportId fileId':'id version reportId');
   const ref={id,version,reportId:a.reportId};
   if(action==='reportView')return work(action,ref);
   valid(uuid(a.fileId));
   return download(base,await work('reportView',{...ref,fileId:a.fileId}) as {name:string;bytes:string});
  }
  case 'delivery':allow('id deliveryId version');return work(action,{id,deliveryId:a.deliveryId,version});
 }
 valid(uuid(key));
 const t={id,key,version,rev:a.rev,collab:a.collab};
 const fields:Record<string,string>={
  setGoal:'name purpose scope period criterion goalId goalRev',strategy:'name text',addTask:'name date strategy strategyRev',reference:'task',linkGoal:'goalId version',
  agreement:'round version text',node:'round text date',nodeDone:'round version node',decision:'text detail basis standard',
  feedback:'text detail basis',observe:'',resumeCase:'',closeCase:'pending nodes outcome reason',reopen:'reason',
 };
 if(typeof action==='string'&&Object.hasOwn(fields,action)){
  allow('id key rev '+fields[action]);return work(action,{...args,personal:true});
 }
 const taskFields:Record<string,string>={
  rename:'name date',associate:'parent parentRev',self:'note',undoSelf:'completion reason',
  fact:'handoff kind evidence',preflight:'recipient date keys omit file',prepare:'recipient date keys omit file stamp',
  receive:'handoff source occurredAt title text missing stage file previous gap',packet:'handoff',exportPacket:'handoff stamp',
 };
 if(typeof action==='string'&&Object.hasOwn(taskFields,action)){
  allow('id key rev collab version draft '+taskFields[action]);
  const data={...args,personal:true,...(a.file?{file:upload.take(a)}:{})};
  if(['preflight','prepare','packet','exportPacket'].includes(action)||action==='fact'&&a.kind==='sent'){
   const brief=await work('briefVersion',{id,version}) as {materials?:{reference:{id:string;version:number;kind:string}}[]};
   for(const m of brief.materials??[])if(m.reference.kind==='knowledge')await knowledge.asset(m.reference,false);
  }
  if(action==='preflight'||action==='prepare')await knowledge.outbound(id,Number(version));
  if(action==='packet'||action==='exportPacket'||action==='fact'&&a.kind==='sent'){
   const h=await work('snapshot',{id,handoff:a.handoff}) as {briefVersion:number};
   await knowledge.outbound(id,h.briefVersion);
  }
  if(action==='packet'||action==='exportPacket'){
   const {text}=await work('export',data) as {text:string};
   const stamp=createHash('sha256').update(text).digest('hex');
   if(action==='packet')return {text,stamp};
   valid(stamp===a.stamp);
   const file=download(base,{name:'交接-'+stamp.slice(0,10)+'.md',bytes:Buffer.from(text).toString('base64')});
   try{
    await work('fact',{...t,handoff:a.handoff,personal:true,kind:'exported',evidence:'已核对下载文件 · '+file.name});
    return file;
   }catch{return {...file,pending:true}}
  }
  if(action==='fact')valid(a.kind!=='exported');
  return work(action==='preflight'?'preview':action,data);
 }
 switch(action){
  case 'publish':case 'editDraft':{
   allow('id key version rev collab draft body materials background memo');
   valid(a.memo===undefined||typeof a.memo==='string'&&a.memo.length<=5000);
   const v=await work('taskView',{id}) as {draft?:{revision:number;version:number};current?:{revision:number;version:number}};
   const prior=knowledge.decorate(id,v.draft??v.current,!!v.draft,v.current?.version);
   const materials=(a.materials??prior?.materials??[]) as Parameters<typeof knowledge.select>[0];
   const selection=await knowledge.select(materials,(a.background===null?undefined:a.background??prior?.background) as Parameters<typeof knowledge.select>[1],prior?.backgrounds?.slice(1));
   const positions=knowledge.carry(id,v.draft??v.current,!!v.draft,v.current?.version??0,a.body,selection.backgrounds??[]);
   return work(action,{...t,draft:a.draft,body:a.body,memo:a.memo,selection:{...selection,...positions},materials:materials.map(({reference,range})=>({reference,range}))});

  }
  case 'partialReport':{
   allow('id key version rev collab reportVersion title text');
   valid(typeof a.text==='string'&&a.text.trim());
   const prior=await work('findReport',{id,request:key});
   if(prior)return prior;
   // Persist the supplement operation before writing the text. The immutable
   // report and its file-only supplement can each be recovered by request.
   log['attachment:'+key]??={digest:key,steps:[randomUUID()]};save();
   return work('report',{...t,reportVersion:a.reportVersion,source:'本人',title:a.title,text:a.text});
  }
  case 'report':{
   allow('id key version rev collab reportVersion title text file');
   return work(action,{...t,reportVersion:a.reportVersion,source:'本人',title:a.title,text:a.text,
    ...(a.file?{file:upload.take(a)}:{})});
  }
  case 'submitLocal':
   allow('id key version rev collab reportId reportVersion title text file stage missing limits previous gap candidate');
   if(a.candidate){
    valid(uuid(a.candidate));
    const receipt=log[a.candidate]?.result as {candidate?:Input};
    const r=receipt?.candidate,input=r?.input as Input;
    const prior=Object.values(log).findLast(e=>{
     const s=(e.result as {started?:Input})?.started;
     return !!s&&s.id===id&&s.identity===r?.identity;
    });
    valid(prior===log[a.candidate]);
    valid(r&&r.id===id&&r.body===a.text&&input.rev===a.rev&&input.version===a.version&&input.collab===a.collab&&input.gap===a.gap);
    const file=typeof r.file==='string'&&r.file?{name:'办理明细.csv',bytes:Buffer.from(r.file).toString('base64')}:undefined;
    valid(!a.file===!file);
    if(file){
     const actual=upload.take(a);
     valid(actual.name===file.name&&actual.bytes===file.bytes);
    }
    return work(action,{...args,stage:a.stage===true,...(file?{file}:{})});
   }
   valid(a.stage===undefined||typeof a.stage==='boolean');
   return work(action,{...args,stage:a.stage===true,...(a.file?{file:upload.take(a)}:{})});
  case 'repairLocal':
   allow('id key version rev collab deliveryId material file');
   return work(action,{...args,file:upload.take(a)});
  case 'prepareDecision':
   allow('id key version rev collab deliveryId decision complete');
   return work('localContext',args);
  case 'localReview':
   valid(proof===ownerDecision);
   allow('id key version rev collab deliveryId decision complete stamp note');
   return work(action,{...args,proof});
  case 'review':
   allow('id key version rev collab deliveryId decision note complete');
   return work(action,{...t,deliveryId:a.deliveryId,decision:a.decision,note:a.note,complete:a.complete===true});
  default:throw Error('INVALID_INPUT');
 }
}
