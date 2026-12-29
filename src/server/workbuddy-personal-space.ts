import { randomUUID } from 'node:crypto';
import { lstatSync, renameSync, writeFileSync } from 'node:fs';
import {check,checkPersonalRoot,identity,privateText,product} from './workbuddy-personal-root.ts';
import { join } from 'node:path';
import { uuid } from '../shared/cloud-knowledge.ts';
import { cardEpoch, privateBase } from './workbuddy-install.ts';
import { inspectWorkBuddySpace } from './workbuddy-workspace.ts';
import { openWorkBuddy, reviewWorkBuddySpace } from './workbuddy-runtime.ts';
import { syncPath } from './workspace-generation.ts';
import { personalBackup } from './workbuddy-personal-backup.ts';
import {openCoreStore} from './core-storage.ts';
import {assist,checkAssociation,type Host} from './workbuddy-personal-agent.ts';
import {runOnce} from './workbuddy-run.ts';
import {attachment,board} from './workbuddy-personal-board.ts';
import {openDecision,type DecisionHost} from './workbuddy-confirm.ts';
import {ownerDecision, type WorkLog} from './workbuddy-cases.ts';

type Input = Record<string,unknown>;
const exists=(p:string)=>!!lstatSync(p,{throwIfNoEntry:false});

async function bootstrap(base:string){
 privateBase(base);
 const previous=checkPersonalRoot(base);
 if(previous)return previous;
 const root=join(base,'space');
 const initial=openWorkBuddy(root);
 const id=initial.workspace.id;
 await initial.close();
 const {dev,ino}=lstatSync(root);
 writeFileSync(join(base,'personal'),JSON.stringify({product,id,dev,ino,original:identity(root,id)}),
  {flag:'wx',mode:0o600,flush:true});
 syncPath(base);
 return checkPersonalRoot(base)!;
}

function fields(input:Input,allowed:string[]){
 if(Object.keys(input).some(k=>k!=='action'&&!allowed.includes(k)))throw Error('INVALID_INPUT');
}

export function personalSession(base:string,host?:Host,decision?:DecisionHost){
 const epoch=cardEpoch(base);
 const upload=attachment();
 const backups=personalBackup(base);
 const run=async (a:Input,proof?:symbol):Promise<unknown>=>{
  if(proof===ownerDecision)decision!.check();
  if(host?.model)a={...a,action:'assist'};
  if(epoch!==cardEpoch(base))throw Error('STALE_VIEW');
  if(a.action==='chunk'||a.action==='cancel'){
   fields(a,['key','revision','body']);
   return upload.receive(a);
  }
  const {root,id,dir,token}=await bootstrap(base);
  if(['backups','backup','preview','restore','unresolved','settle'].includes(String(a.action))){
   const held=inspectWorkBuddySpace(root);
   try{
    check(held.identity.id===id&&held.identity.token===token&&epoch===cardEpoch(base));
    fields(a,a.action==='preview'?['backup']:a.action==='restore'||a.action==='settle'?['confirm']:[]);
    // Upgrade under the same verified lease before checking incoming protections.
    const current=openCoreStore(root);
    try{check(current.workspace.id===id&&current.dataDir===dir)}finally{current.close()}
    return await backups(dir,id,a);
   }finally{held.lease.close()}
  }
  const preview=reviewWorkBuddySpace(root);
  check(id===preview.workspaceId&&(token||'original')===preview.generation);
  const space=preview.open();
  try{
   check(epoch===cardEpoch(base)&&checkPersonalRoot(base)?.dir===dir);
   const path=join(dir,'receipts.json');
   const log:WorkLog=exists(path)?JSON.parse(privateText(path,16*1024*1024)):{};
   function save(){
    const tmp=path+'-'+randomUUID();
    const bytes=JSON.stringify(log);
    if(Buffer.byteLength(bytes)>16*1024*1024)throw Error('RECEIPTS_FULL');
    writeFileSync(tmp,bytes,{flag:'wx',mode:0o600,flush:true});
    renameSync(tmp,path);syncPath(dir);
   }
   // Reopen the current ledger under its lease when the owner responds.
   if(a.action==='approveRun'&&proof!==ownerDecision)throw Error('NOT_BOUND');
   if(a.action==='approveRun'||a.action==='prepareRun'||a.action==='inspectRun'||a.action==='previewRun'||a.action==='authorizeRun'||a.action==='collectResult'||a.action==='cancelRun')
    return await runOnce(dir,host,space,log,save,decision,[],base).panel(a,async request=>{await run({action:'approveRun',request,id:a.id},ownerDecision)});
   if(a.action==='assist'&&host)return await assist(a,host,base,dir,space,log,save);
   if(a.action==='list'){
    fields(a,[]);
    const {tasks,cases,assets}=space.desk().overview();
    const notes=await space.work({op:'kList',key:randomUUID()},log,save) as {drafts:{draftId:string;name:string;revision:number}[]};
    return {
     welcome:!exists(join(base,'welcome')),
     tasks:tasks.map(({id,name})=>({id,name})), cases:cases.map(({id,name})=>({id,name})),
     knowledge:[...notes.drafts.map(d=>({id:d.draftId,name:d.name,revision:d.revision})),
      ...assets.map(({id,name,version})=>({id,name,version}))],
    };
   }
   if(a.action==='welcome'){
    fields(a,[]);
    if(!exists(join(base,'welcome')))writeFileSync(join(base,'welcome'),'seen',{flag:'wx',mode:0o600});
    return {};
   }
   if(a.action==='read'){
    fields(a,['id','revision']);
    if(!uuid(a.id)||!Number.isSafeInteger(a.revision))throw Error('INVALID_INPUT');
    const note=await space.work({op:'kDraft',key:randomUUID(),draftId:a.id,revision:a.revision},log,save) as {snapshot:{body:string}};
    return {body:note.snapshot.body};
   }
   if(a.action==='associate')checkAssociation(dir,id,a.id);
   if(a.action==='prepareGoal'||a.action==='prepareMethod'){
    if(!decision||!uuid(a.key)||!uuid(a.id))throw Error('NOT_BOUND');
    const request=structuredClone(a),goal=a.action==='prepareGoal';
    let ctx:Input;
    if(goal){
     const v=await board({action:'caseView',id:a.id},base,dir,space,log,save,upload) as {goal:{id:string;version:number;name:string;criterion:string};goalRev:number;item:{revision:number}};
     check(v.goal?.id===a.goalId&&v.goal.version===a.version&&v.item.revision===a.rev&&v.goalRev===a.goalRev);
     check(typeof a.text==='string'&&a.text.trim());
     ctx={operation:'目标判断',title:v.goal.name,subtitle:'目标 V'+a.version,notice:'仅记录本次判断，任务进度保持不变。',
      body:v.goal.criterion+'\n'+a.text,button:a.conclusion==='achieved'?'确认已达成':a.conclusion==='not_achieved'?'确认未达成':'确认待判断'};
    }else{
     const v=await board({action:'kCompare',id:a.id,revision:a.revision},base,dir,space,log,save,upload) as
      {stamp:string;base:number;old?:{body:string;conditions:string};snapshot:{name:string;body:string;source:string;conditions:string};limited:boolean};
     check(v.stamp&&v.stamp===a.stamp&&!v.limited);
     const s=v.snapshot;
     ctx={operation:'确认正式知识',title:s.name,subtitle:s.source,notice:'历史任务继续使用原版。',button:'确认正式版',
      body:(v.old?'当前 V'+v.base+'\n'+v.old.body+'\n'+v.old.conditions+'\n\n':'')+'拟确认 V'+(v.base+1)+'\n'+s.body+'\n适用条件 · '+s.conditions};
    }
    return openDecision(decision,ctx,async()=>{
     await run({...request,action:goal?'judgeGoal':'kConfirm'},ownerDecision);
    });
   }
   if(a.action==='entrusted'){
    if(!decision||host?.model)throw Error('NOT_BOUND');
    fields(a,['step','operation','revision','checked','letter','key','body','gap','from','to']);
    return space.entrusted(a,decision.check);
   }
   if(a.action==='outbox'){
    if(!decision||host?.model)throw Error('NOT_BOUND');
    return await space.outbox(a,decision.check);
   }
   if(a.action==='prepareDecision'){
    if(!decision||host?.model)throw Error('NOT_BOUND');
    const request=structuredClone(a);
    const ctx=await board(request,base,dir,space,log,save,upload) as Input;
    return openDecision(decision,ctx,async note=>{
     await run({...request,action:'localReview',stamp:ctx.stamp,note},ownerDecision);
    });
   }
   if(!['knowledge','case','task'].includes(String(a.action))){
    if(proof===ownerDecision)decision!.check();
    return await board(a,base,dir,space,log,save,upload,proof);
   }
   fields(a,a.action==='knowledge'?['key','name','body']:['name','key']);
   if(!uuid(a.key)||typeof a.name!=='string'||!a.name.trim()||a.name.length>200)throw Error('INVALID_INPUT');
   const name=a.name.trim(),key=a.key;
   if(a.action==='task'){
    const item=space.createTask({workspaceId:id,operationId:key,name});
    return {id:item.id};
   }
   if(a.action==='case')return await space.work({op:'group',key,name,rows:[]},log,save);
   if(a.action==='knowledge'&&typeof a.body==='string'&&a.body.trim()&&a.body.length<=12000)
    return await space.work({op:'kSave',key,name,body:a.body},log,save);
   throw Error('INVALID_INPUT');
  }finally{await space.close()}
 };
 return (input:Input)=>run(input);
}
