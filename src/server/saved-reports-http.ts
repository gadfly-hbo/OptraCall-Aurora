import type {IncomingMessage,ServerResponse} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {uuid} from '../shared/cloud-knowledge.ts';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {LocalActor} from '../shared/root-contracts.ts';
import {body,json,RequestError} from './collaboration-http.ts';
import {knowledgeNotebook} from './knowledge-notebook.ts';
import {knowledgeReview} from './space-knowledge.ts';
import {reports} from './space-reports.ts';
import type {CoreCommands} from './root-commands.ts';
import {outcomeFact} from './knowledge-impact.ts';
import {readPolicy} from './assistant-policy.ts';

function requireInput(value:unknown):asserts value{
 if(!value)throw new RequestError(400,'INVALID_INPUT');
}
function positive(value:unknown):asserts value is number{
 requireInput(Number.isSafeInteger(value)&&Number(value)>0);
}

// Only the independent Host supplies the mounted store and local actor.
// A comparison may confirm its exact saved revision, never an uploaded body.
export async function savedReportsHttp(req:IncomingMessage,res:ServerResponse,c:CoreCommands,
 contents:ContentCommands,w:string,actor:LocalActor,dir:string){
 const match=/^\/api\/tasks\/([a-f0-9-]{36})\/saved-reports$/.exec(req.url??'');
 if(!match)return false;
 try{
  const taskId=match[1]!;
  requireInput(req.method==='POST'&&uuid(taskId));
  const a=await body(req,4096),action=a.action;
  requireInput(a.workspaceId===w);
  const task=c.get('task',w,taskId);
  const ledger=reports(contents,w,actor.id),notes=knowledgeNotebook(c,contents,w,actor.id);
  const scope={workspaceId:w,taskId};
  if(action==='list'){
   requireInput(Object.keys(a).length===2);
   const rows=await ledger.list(taskId),items=rows.map(({reportId,title,version,briefVersion})=>({reportId,title,version,briefVersion}));
   const drafts=[];
   if(items.length){
    for(const item of (await notes.list()).drafts){
     const {from}=await notes.read(item.draftId,item.revision);
     if(from.kind==='report'&&from.taskId===taskId&&items.some(r=>r.reportId===from.reportId&&r.version===from.version))
      drafts.push({draftId:item.draftId,revision:item.revision,name:item.name,reportId:from.reportId});
    }
   }
   json(res,200,{...scope,items,drafts});return true;
  }
  requireInput(uuid(a.reportId));positive(a.version);
  const report=await ledger.get(taskId,a.version,a.reportId);
  const identity={...scope,reportId:a.reportId,version:a.version};
  if(action==='read'){
   requireInput(Object.keys(a).length===4);
   json(res,200,{...identity,text:report.text,source:report.source,files:report.originals.filter(f=>f.kind==='file')});
   return true;
  }
  requireInput(uuid(a.draftId));positive(a.revision);
  requireInput(action==='compare'&&Object.keys(a).length===6||action==='confirm'&&Object.keys(a).length===8&&
   typeof a.stamp==='string'&&/^[a-f0-9]{64}$/.test(a.stamp)&&a.taskRevision===task.revision);
  const d=await notes.read(a.draftId,a.revision),from=d.from;
  requireInput(from.kind==='report'&&from.taskId===taskId&&from.reportId===report.reportId&&from.version===report.version);
  const db=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
  try{
   const service=knowledgeReview(c,contents,w,actor,{
    policy:()=>readPolicy(db,w,actor.id),
    basis:o=>outcomeFact(db,w,actor.id,o),
   });
   const result=await service.review(d,action==='compare'?'kCompare':'kConfirm',a.stamp);
   const target={...identity,draftId:d.draftId,revision:d.revision};
   if('version' in result){
    json(res,200,{...target,confirmed:result.version,changed:result.changed});
   }else if('stamp' in result){
    const {snapshot,old,base,stamp,limited,matches,usage}=result;
    const fields=[
     ['名称',old?.name,snapshot.name],['分类',old?.category,snapshot.category],
     ['适用范围',old?.scope,snapshot.scope],['适用条件',old?.conditions,snapshot.conditions],
     ['摘要',old?.summary,snapshot.summary],['别名',old?.semantics.aliases,snapshot.semantics.aliases],
     ['来源',old?.source,snapshot.source],
    ].flatMap(([label,before='',after=''])=>before!==after||label==='适用范围'||label==='适用条件'&&after
     ?[{label,before,after}]:[]);
    const originals=result.originals.map(({id,name,sizeBytes})=>({
     name,sizeBytes,added:!old?.originals.some(f=>f.id===id),
    }));
    const references=usage?.items.map(item=>({
     title:item.kind==='task'?item.title+' · '+c.get('task',w,item.id).code:item.title,
     uses:item.uses.map(u=>(u.current?'现行':'历史')+(u.version?' V'+u.version:'')),
    }))??[];
    json(res,200,{...target,taskRevision:task.revision,base,stamp,limited,matches,
     name:snapshot.name,previous:old?.body??'',body:snapshot.body,fields,originals,references});
   }else throw Error('INVALID_STATE');
  }finally{db.close();}
 }catch(e){
  req.resume();
  if(!res.headersSent)json(res,e instanceof RequestError?e.status:409,{error:{code:e instanceof RequestError?e.code:'RECHECK_SAVED_DRAFT'}});
 }
 return true;
}
