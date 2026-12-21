import {reminderKey,today} from './workbuddy-assist.ts';
import {assetLimited,type KnowledgeAccess} from './space-knowledge.ts';
import {randomUUID} from 'node:crypto';
import {mailFolders, queryMail, needsMail, inMailFolder} from '../shared/mail-contracts.ts';
import type {CoreCommands} from './root-commands.ts';

export type Target = {kind:'case'|'task'|'knowledge';id:string;version?:number};
export function target(value:unknown):Target {
  const t=value as Target;
  if (!t || !['case','task','knowledge'].includes(t.kind) || typeof t.id!=='string' ||
      ((t.kind==='knowledge'||t.version!==undefined) && (!Number.isSafeInteger(t.version)||Number(t.version)<1))) throw Error('Missing target');
  return t.version!==undefined?{kind:t.kind,id:t.id,version:Number(t.version)}:{kind:t.kind,id:t.id};
}

export function deskRecords(c:CoreCommands,w:string,access:KnowledgeAccess) {
  function detail(t:Target) {
    if(t.kind==='knowledge'){
      const {version}=c.knowledge.version(w,t.id,Number(t.version));
      const {name,category,body,summary,source,conditions}=version.snapshot;
      return {...t,name,category,body,summary,source,conditions};
    }
    if(t.kind==='case')return c.get('case',w,t.id);
    if(t.version){
      const {item,version}=c.briefs.version(w,t.id,t.version);
      return {...item,body:version.body,materials:version.materials,currentVersion:version.version,editable:false,exact:true};
    }
    const {item,current,draft}=c.briefs.view(w,t.id);
    const base=draft??current;
    return {...item,body:base?.body??'',currentVersion:current?.version??0,draftRevision:draft?.revision??0,
      editable:!base?.references.length&&!base?.materials?.length&&(!draft||
        draft.baseTaskRevision===item.revision&&draft.baseVersion===(current?.version??0))};
  }
  function checkAsset(t:Target) {
    const {state,item}=c.knowledge.management.view(w,t.id,t.version);
    if(state.archived||state.retired||item.currentVersion!==t.version)throw Error('Selection changed');
    return detail(t);
  }
  function overview(personal=false){
    const {threads}=c.mailbox(w);
    const attention=threads.flatMap(row=>row.attention?.visibleMineIds??row.attention?.mineIds??[]).sort();
    const tasks=queryMail(threads,{folder:'all',caseId:'',query:'',needs:false}).rows.map(row=>({
      ...row.task.item,
      ...(personal&&row.task.item.status==='review'&&row.deliveries?.state==='ready'&&
       c.deliveries.list(w,row.task.item.id).deliveries.find(d=>!d.supersededBy)?.review?.decision==='accepted'?{status:'running' as const}:{}),
      folders:mailFolders.filter(f=>inMailFolder(row,f)),needs:needsMail(row),
      reminders:row.attention?.state==='ready'?(row.attention.visibleMineIds??row.attention.mineIds).length:null,
      deliveries:row.deliveries?.state==='ready'?row.deliveries.count:null,
    }));
    const assets=[];
    const policy=access.policy(),scope={...access,policy:()=>policy};
    let offset:number|null=0;
    while(offset!==null){
      const page=c.knowledge.directory(w,{archive:'all',offset});
      for(const a of page.items)assets.push({kind:'knowledge',id:a.id,version:a.currentVersion,rev:a.revision,fingerprint:a.fingerprint,
        name:a.name,category:a.category,summary:a.summary,archived:a.management.archived,retired:a.management.retired,blocked:assetLimited(c,w,scope,
          {kind:'knowledge',workspaceId:w,id:a.id,version:a.currentVersion,fingerprint:a.fingerprint})});
      offset=page.nextOffset;
    }
    const due:{id:string;key:string;name:string;node:string;round:number;version:number}[]=[];
    const cases=c.list('case',w).map(item=>{
      const pending=c.casePlanning.view(w,item.id).milestones.filter(n=>n.state==='pending');
      for(const n of pending){
        if(item.status==='closed'||!n.dueDate||n.dueDate>today()||n.caseRound===null)continue;
        due.push({id:item.id,key:reminderKey(item.id,n.id,n.caseRound,n.version),name:n.name,node:n.id,round:n.caseRound,version:n.version});
      }
      const next=pending
       .sort((a,b)=>(a.dueDate??'9999').localeCompare(b.dueDate??'9999'))[0];
      return {...item,next:next?{name:next.name,date:next.dueDate}:null};
    });
    return {attention,tasks,cases,due,assets,complete:queryMail(threads,{folder:'inbox',caseId:'',query:'',needs:false}).complete};
  }
  function search(q:string){
    const hits=[];
    let offset:number|null=0;
    while(offset!==null){
      const page=c.workspaceSearch(w,{q,history:true,body:true,offset,limit:50});
      for(const item of page.items){
        if(!['task','case','knowledge'].includes(item.kind))continue;
        const root=item.variants.find(v=>v.version===null);
        const matches=root?[root,...item.variants.filter(v=>v!==root)]:item.variants;
        for(const v of matches)hits.push({kind:item.kind,id:item.id,name:v.title,code:v.code,version:v.version??undefined});
      }
      offset=page.nextOffset;
    }
    return hits;
  }
  function draft(id:string,revision:number,currentVersion:number,draftRevision:number,body:string){
    const view=c.briefs.view(w,id),base=view.draft??view.current;
    // A plain text editor must never strip material or reference bindings.
    if(view.item.revision!==revision||(view.current?.version??0)!==currentVersion||
        (view.draft?.revision??0)!==draftRevision||base?.references.length||base?.materials?.length||
        (view.draft&&(view.draft.baseVersion!==currentVersion||view.draft.baseTaskRevision!==revision)))throw Error('Changed');
    return c.briefs.saveDraft({workspaceId:w,id,operationId:randomUUID(),expectedDraftRevision:draftRevision,
      baseVersion:currentVersion,baseTaskRevision:revision,body,references:[],providedBy:base?.providedBy??'',reason:base?.reason??''}).draft?.revision;
  }
  function correct(id:string,expectedRevision:number,name:string,dueDate:string|null){
    return c.tasks.update({workspaceId:w,id,expectedRevision,name,dueDate,operationId:randomUUID()});
  }
  return {overview,detail,search,draft,correct,checkAsset};
}
