import {draftAllowed} from './memory-impact.ts';
import {readPolicy} from './assistant-policy.ts';
import {sqlText} from './sql-text.ts';
import {qualifyMaterialSelections} from './material-consumers.ts';
import type {MaterialWritePort} from './material-source-types.ts';
import type {MaterialReference} from '../shared/material-contracts.ts';
import {randomUUID} from 'node:crypto';
import type {DatabaseSync,SQLInputValue,SQLOutputValue} from 'node:sqlite';
import type {BriefCommands,BriefReceipt,BriefDraft,BriefDraftInput,BriefSaveInput,BriefVersion,BriefReference,BriefSelection} from '../shared/brief-contracts.ts';
import type {CreateTaskInput,LocalActor,TaskRoot} from '../shared/root-contracts.ts';
import type {TaskReference,TaskSourceRecord} from '../shared/task-contracts.ts';
import type {CaseRecordCommands} from '../shared/case-record-contracts.ts';
import type {ProjectRecordCommands} from '../shared/project-record-contracts.ts';
import type {RootErrorCode,RootStoredResult} from './root-commands.ts';

type Row=Record<string,SQLOutputValue>;
interface Port {
 materialSources():MaterialWritePort;
 sourceHistory(ref:TaskReference):TaskSourceRecord[];
 workspaceId:string;actor:LocalActor;scope(value:unknown):void;uuid(value:unknown):string;
 text(value:unknown,max?:number,empty?:boolean):string;canonical(value:unknown):string;fail(code:RootErrorCode,current?:TaskRoot):never;
 getTask(id:string):TaskRoot;projectCase(id:string):string;creationReferences(id:string):TaskReference[];
 qualifyCorrection(task:TaskRoot,reason?:string):void;updateTask(task:TaskRoot,fields:Record<string,SQLInputValue>):TaskRoot;
 operation<T extends RootStoredResult>(id:string,input:object,action:()=>T):T;
 caseRecords:CaseRecordCommands;projectRecords:ProjectRecordCommands;
}
export function createBriefCommands(db:DatabaseSync,p:Port):BriefCommands & {created(task:TaskRoot,operationId:string,initial?:CreateTaskInput['initialBrief'],materials?:MaterialReference[]):void} {
 const w=p.workspaceId;
 function keys(input:unknown,allowed:string[]):asserts input is Record<string,unknown>{
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!allowed.includes(k)))p.fail('INVALID_INPUT');
 }
 function integer(value:unknown,min=0){if(!Number.isSafeInteger(value)||Number(value)<min)p.fail('INVALID_INPUT');return Number(value);}
 function task(workspace:unknown,id:unknown){p.scope(workspace);return p.getTask(p.uuid(id));}
 function document(taskId:string){return db.prepare('SELECT * FROM brief_documents WHERE workspace_id=? AND task_id=?').get(w,taskId);}
 function versionValue(t:TaskRoot,doc:Row,row:Row):BriefVersion{return {
  id:String(doc.id),workspaceId:w,taskId:t.id,caseId:doc.case_id as string|null,version:Number(row.version),body:sqlText(row.body_bytes),references:JSON.parse(String(row.references_json)),
  ...materialField(versionMaterials(String(doc.id),Number(row.version))),reason:sqlText(row.reason_bytes),providedBy:sqlText(row.provided_by_bytes),savedAt:String(row.saved_at),actor:{kind:'local',id:String(row.actor_id),name:sqlText(row.actor_name_bytes)},
 };}
 function readVersion(t:TaskRoot,number:number):BriefVersion {
  const doc=document(t.id);if(!doc)p.fail('NOT_FOUND');
  const row=db.prepare('SELECT *,CAST(body AS BLOB) body_bytes,CAST(reason AS BLOB) reason_bytes,CAST(provided_by AS BLOB) provided_by_bytes,CAST(actor_name AS BLOB) actor_name_bytes FROM brief_versions WHERE workspace_id=? AND document_id=? AND version=?').get(w,String(doc.id),number);
  if(!row)p.fail('NOT_FOUND');return versionValue(t,doc,row);
 }
 function current(t:TaskRoot){const doc=document(t.id);return doc?readVersion(t,Number(doc.current_version)):null;}
 function draft(t:TaskRoot):BriefDraft|null {
  const r=db.prepare('SELECT *,CAST(body AS BLOB) body_bytes,CAST(reason AS BLOB) reason_bytes,CAST(provided_by AS BLOB) provided_by_bytes,CAST(actor_name AS BLOB) actor_name_bytes FROM brief_drafts WHERE workspace_id=? AND task_id=? AND actor_id=?').get(w,t.id,p.actor.id);
  return r?{id:String(r.id),workspaceId:w,taskId:t.id,actor:{kind:'local',id:p.actor.id,name:sqlText(r.actor_name_bytes)},revision:Number(r.revision),baseVersion:Number(r.base_version),baseTaskRevision:Number(r.base_task_revision),body:sqlText(r.body_bytes),references:JSON.parse(String(r.references_json)),reason:sqlText(r.reason_bytes),providedBy:sqlText(r.provided_by_bytes),updatedAt:String(r.updated_at),...materialField(draftMaterials(t.id))}:null;
 }
 function materialSchema(){return Number(db.prepare('PRAGMA user_version').get()?.user_version)>=23||!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='brief_version_materials' AND type='table'").get();}
 function materialField(items:MaterialReference[]){return items.length?{materials:items}:{};}
 function versionMaterials(id:string,n:number):MaterialReference[]{if(!materialSchema())return [];return db.prepare('SELECT reference_json FROM brief_version_materials WHERE workspace_id=? AND document_id=? AND version=? ORDER BY ordinal').all(w,id,n).map(r=>JSON.parse(String(r.reference_json)));}
 function draftMaterials(id:string):MaterialReference[]{if(!materialSchema())return [];return db.prepare('SELECT reference_json FROM brief_draft_materials WHERE workspace_id=? AND task_id=? AND actor_id=? ORDER BY ordinal').all(w,id,p.actor.id).map(r=>JSON.parse(String(r.reference_json)));}
 function knownMaterials(t:TaskRoot){if(!materialSchema())return [];const doc=document(t.id);return [...draftMaterials(t.id),...(doc?db.prepare('SELECT reference_json FROM brief_version_materials WHERE workspace_id=? AND document_id=? ORDER BY version DESC,ordinal').all(w,String(doc.id)).map(r=>JSON.parse(String(r.reference_json)) as MaterialReference):[])];}
 function writeDraftMaterials(id:string,items:MaterialReference[]){if(!materialSchema()){if(items.length)p.fail('INVALID_STATE');return;}db.prepare('DELETE FROM brief_draft_materials WHERE workspace_id=? AND task_id=? AND actor_id=?').run(w,id,p.actor.id);items.forEach((m,i)=>db.prepare('INSERT INTO brief_draft_materials VALUES (?,?,?,?,?,?)').run(w,id,p.actor.id,i,m.key,JSON.stringify(m)));}
 function replay(input:BriefDraftInput|BriefSaveInput,action:string){p.scope(input.workspaceId);p.uuid(input.operationId);return db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId)?p.operation(input.operationId,{action,input},()=>p.fail('INVALID_STATE')) as BriefReceipt:null;}
 function refKey(r:BriefSelection|BriefReference){return r.kind==='input'?`input:${r.id}`:`${r.kind}:${r.caseId}:${r.kind==='agreement'?r.projectId:''}:${r.recordId}:${r.version}`;}
 function knownReferences(t:TaskRoot):BriefReference[]{
  const doc=document(t.id),rows=doc?db.prepare('SELECT references_json FROM brief_versions WHERE workspace_id=? AND document_id=? ORDER BY version DESC').all(w,String(doc.id)):[];
  return [...(draft(t)?.references??[]),...rows.flatMap(r=>JSON.parse(String(r.references_json)) as BriefReference[])];
 }
 function references(t:TaskRoot,input:unknown):BriefReference[]{
  if(!Array.isArray(input)||input.length>64)p.fail('INVALID_INPUT');const seen=new Set<string>(),known=knownReferences(t);
  const selected=input.map((value:unknown):BriefReference=>{
   if(!value||typeof value!=='object'||Array.isArray(value))p.fail('INVALID_INPUT');const ref=value as Record<string,unknown>;
   if(ref.workspaceId!==w)p.fail('FORBIDDEN');
   if(ref.kind==='input'){
    keys(ref,['kind','workspaceId','id','title','note','url']);const id=p.uuid(ref.id),title=p.text(ref.title,200).trim(),note=p.text(ref.note,20000,true),url=p.text(ref.url,2048,true).trim();
    if(url){let parsed:URL;try{parsed=new URL(url);}catch{p.fail('INVALID_INPUT');}if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)p.fail('INVALID_INPUT');}
    return {kind:'input',workspaceId:w,id,title,note,url,role:'input',coverage:url&&!note?'link':'metadata'};
   }
   if(ref.kind!=='decision'&&ref.kind!=='agreement'&&ref.kind!=='case_agreement')p.fail('INVALID_INPUT');
   keys(ref,['kind','workspaceId','caseId','recordId','version',...(ref.kind==='agreement'?['projectId']:[])]);
   if(!t.caseId||ref.caseId!==t.caseId)p.fail('FORBIDDEN');const recordId=p.uuid(ref.recordId),v=integer(ref.version,1);
   const identity:TaskReference=ref.kind==='agreement'?{kind:'agreement',workspaceId:w,caseId:t.caseId,projectId:p.uuid(ref.projectId),recordId,version:v}:{kind:ref.kind,workspaceId:w,caseId:t.caseId,recordId,version:v};
   const previous=known.find(r=>refKey(r)===refKey(identity));
   if(identity.kind==='agreement'&&!previous)p.fail('PROJECT_RETIRED');
   try{
    if(identity.kind==='agreement'&&p.projectCase(identity.projectId)!==t.caseId)p.fail('FORBIDDEN');
    const history=p.sourceHistory(identity);
    const exact=history.find(r=>r.id===recordId&&r.version===v&&r.kind===(identity.kind==='case_agreement'?'agreement':identity.kind));if(!exact)p.fail('NOT_FOUND');
    if(previous&&previous.kind!=='input')return previous;
    return {...identity,role:identity.kind==='decision'?'basis':'constraint',coverage:'full',metadata:{label:identity.kind==='decision'&&'code' in exact?`Case 决定 ${exact.code}`:`${identity.kind==='case_agreement'?'Case共同约定':'原Project约定'} ${recordId.slice(0,8)}`,recordedAt:exact.recordedAt,recordedBy:exact.actor.name}};
   }catch(error){
    if(error&&typeof error==='object'&&'code' in error&&error.code==='FORBIDDEN')throw error;
    if(previous&&previous.kind!=='input')return previous;throw error;
   }
  });
  for(const ref of selected){const key=refKey(ref);if(seen.has(key))p.fail('INVALID_INPUT');seen.add(key);}
  return selected;
 }
 // Display projection only. Do not rewrite frozen material labels, fingerprints or handoffs.
 function currentDisplay(t:TaskRoot){
  const version=current(t),knowledgeCategories:Record<string,string>={};
  const items=version?.materials?.filter(m=>m.reference.kind==='knowledge');
  if(items?.length){
   const category=db.prepare("SELECT json_extract(metadata_json,'$.category') category FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? AND version=? AND fingerprint=?");
   for(const {key,reference:ref} of items){
    if(ref.kind!=='knowledge'||ref.workspaceId!==w)continue;
    const label=category.get(w,ref.id,ref.version,ref.fingerprint)?.category;
    if(typeof label==='string')knowledgeCategories[key]=label;
   }
  }
  return {current:version,...(items?.length?{knowledgeCategories}:{})};
 }
 function receipt(contract:BriefReceipt['contract'],t:TaskRoot,operationId:string,changed:boolean):BriefReceipt{return {contract,workspaceId:w,taskId:t.id,operationId,item:t,...currentDisplay(t),draft:draft(t),changed};}
 function event(t:TaskRoot,operationId:string,before:number,after:number,documentId:string,reason:string,previousTask?:TaskRoot){
  db.prepare('INSERT INTO brief_events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'task',t.id,t.caseId,t.projectId,t.id,t.revision,'brief_saved',p.actor.id,p.actor.name,operationId,JSON.stringify({brief:{before:before?{id:documentId,version:before}:null,after:{id:documentId,version:after}},...(previousTask&&previousTask.status!==t.status?{status:{before:previousTask.status,after:t.status}}:{})}),t.updatedAt,reason||null);
 }
 function append(t:TaskRoot,operationId:string,body:string,refs:BriefReference[],reason:string,providedBy:string,previousTask?:TaskRoot,materials:MaterialReference[]=[]){
  let doc=document(t.id);const before=doc?Number(doc.current_version):0,after=before+1;
  if(!doc){const id=randomUUID();db.prepare('INSERT INTO brief_documents VALUES (?,?,?,?,?)').run(id,w,t.id,t.caseId,after);doc=document(t.id)!;}
  db.prepare('INSERT INTO brief_versions VALUES (?,?,?,?,?,?,?,?,?,?)').run(w,String(doc.id),after,body,JSON.stringify(refs),reason,providedBy,t.updatedAt,p.actor.id,p.actor.name);
  materials.forEach((m,i)=>db.prepare('INSERT INTO brief_version_materials VALUES (?,?,?,?,?,?)').run(w,String(doc!.id),after,i,m.key,JSON.stringify(m)));
  if(before)db.prepare('UPDATE brief_documents SET current_version=? WHERE workspace_id=? AND id=? AND current_version=?').run(after,w,String(doc.id),before);
  event(t,operationId,before,after,String(doc.id),reason,previousTask);return after;
 }
 function storeDraft(t:TaskRoot,input:Omit<BriefDraftInput,'operationId'|'workspaceId'|'id'>,refs:BriefReference[],materials:MaterialReference[]=[]){
  const old=draft(t);if((old?.revision??0)!==input.expectedDraftRevision)p.fail('REVISION_CONFLICT',t);
  if(old&&old.baseVersion===input.baseVersion&&old.baseTaskRevision===input.baseTaskRevision&&old.body===input.body&&p.canonical(old.references)===p.canonical(refs)&&old.reason===input.reason&&old.providedBy===input.providedBy&&p.canonical(old.materials??[])===p.canonical(materials))return false;
  const at=new Date().toISOString();
  if(!old)db.prepare('INSERT INTO brief_drafts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,t.id,t.caseId,p.actor.id,p.actor.name,1,input.baseVersion,input.baseTaskRevision,input.body,JSON.stringify(refs),input.reason,input.providedBy,at);
  else db.prepare('UPDATE brief_drafts SET actor_name=?,revision=revision+1,base_version=?,base_task_revision=?,body=?,references_json=?,reason=?,provided_by=?,updated_at=? WHERE workspace_id=? AND task_id=? AND actor_id=? AND revision=?').run(p.actor.name,input.baseVersion,input.baseTaskRevision,input.body,JSON.stringify(refs),input.reason,input.providedBy,at,w,t.id,p.actor.id,old.revision);
  writeDraftMaterials(t.id,materials);return true;
 }
 function saveDraftCore(input:BriefDraftInput,materials:MaterialReference[]=[],verify:()=>void=()=>{}){
   keys(input,['workspaceId','operationId','id','expectedDraftRevision','baseVersion','baseTaskRevision','body','references','materials','reason','providedBy']);p.scope(input.workspaceId);p.uuid(input.id);integer(input.expectedDraftRevision);integer(input.baseVersion);integer(input.baseTaskRevision,1);
   const content=p.text(input.body,200000,true),reason=p.text(input.reason,5000,true),providedBy=p.text(input.providedBy,200,true);
   return p.operation(input.operationId,{action:'brief-draft',input},()=>{
    verify();const t=task(input.workspaceId,input.id);if(input.baseTaskRevision>t.revision||input.baseVersion>(current(t)?.version??0))p.fail('INVALID_INPUT');
    const refs=references(t,input.references),changed=storeDraft(t,{...input,body:content,reason,providedBy},refs,materials);return receipt('aurora.brief-draft-mutation/1',t,input.operationId,changed);
   });

 }
 function saveCore(input:BriefSaveInput,verify:()=>void=()=>{}){
   keys(input,['workspaceId','operationId','id','expectedRevision','expectedVersion','draftRevision']);p.scope(input.workspaceId);integer(input.expectedRevision,1);integer(input.expectedVersion);integer(input.draftRevision,1);p.uuid(input.id);
   return p.operation(input.operationId,{action:'brief-save',input},()=>{
    verify();const before=task(input.workspaceId,input.id),saved=current(before),d=draft(before);
    if(before.revision!==input.expectedRevision||(saved?.version??0)!==input.expectedVersion||!d||d.revision!==input.draftRevision||d.baseVersion!==input.expectedVersion||d.baseTaskRevision!==input.expectedRevision)p.fail('REVISION_CONFLICT',before);
    if(saved&&saved.body===d.body&&p.canonical(saved.references)===p.canonical(d.references)&&p.canonical(saved.materials??[])===p.canonical(d.materials??[]))return receipt('aurora.brief-mutation/1',before,input.operationId,false);
    if(!draftAllowed(db,w,p.actor.id,readPolicy(db,w,p.actor.id),before.id,d.id,d.revision,d.body))p.fail('REVISION_CONFLICT',before);
    p.qualifyCorrection(before,d.reason);
    const after=p.updateTask(before,{status:['draft','ready'].includes(before.status)?d.body.trim()?'ready':'draft':before.status});
    const version=append(after,input.operationId,d.body,d.references,d.reason,d.providedBy,before,d.materials??[]);
    storeDraft(after,{expectedDraftRevision:d.revision,baseVersion:version,baseTaskRevision:after.revision,body:d.body,references:[],reason:'',providedBy:d.providedBy},d.references,d.materials??[]);
    return receipt('aurora.brief-mutation/1',after,input.operationId,true);
   });
 }
 return {
  created(t,operationId,initial,materials=[]){
   if(initial!==undefined)keys(initial,['body','references','providedBy','materials','draftOnly']);
   if(initial?.draftOnly!==undefined&&typeof initial.draftOnly!=='boolean')p.fail('INVALID_INPUT');
   const body=p.text(initial?.body??'',200000,true),providedBy=p.text(initial?.providedBy??'',200,true);
   const refs=references(t,initial?.references??p.creationReferences(t.id));
   if(!initial?.draftOnly){append(t,operationId,body,refs,'',providedBy,undefined,materials);return;}
   // The empty original and private editing copy share the task transaction and receipt.
   append(t,operationId,'',[],'','',undefined,[]);
   storeDraft(t,{expectedDraftRevision:0,baseVersion:1,baseTaskRevision:t.revision,body,reason:'',providedBy,references:initial.references},refs,materials);
  },
  view(workspace,id){const t=task(workspace,id);return {contract:'aurora.brief/1',item:t,actor:p.actor,...currentDisplay(t),draft:draft(t)};},
  version(workspace,id,number){const t=task(workspace,id);return {contract:'aurora.brief-version/1',item:t,version:readVersion(t,integer(number,1))};},
  history(workspace,id,before){
   const t=task(workspace,id),doc=document(t.id);if(before!==undefined)integer(before,1);
   const rows=doc?db.prepare('SELECT *,CAST(body AS BLOB) body_bytes,CAST(reason AS BLOB) reason_bytes,CAST(provided_by AS BLOB) provided_by_bytes,CAST(actor_name AS BLOB) actor_name_bytes FROM brief_versions WHERE workspace_id=? AND document_id=? AND version<? ORDER BY version DESC LIMIT 21').all(w,String(doc.id),before??Number.MAX_SAFE_INTEGER):[];
   const versions=rows.slice(0,20).map(row=>{const {body,references,materials,...metadata}=versionValue(t,doc!,row);return {...metadata,hasBody:!!body.trim(),referenceCount:references.length+(materials?.length??0)};});
   return {contract:'aurora.brief-history/1',item:t,versions,next:rows.length>20?versions.at(-1)!.version:null};
  },
  caseAgreementUsage(workspace,caseId,recordId,number){
   p.scope(workspace);p.uuid(caseId);p.uuid(recordId);integer(number,1);
   const exact=p.sourceHistory({kind:'case_agreement',workspaceId:w,caseId,recordId,version:number}).find(r=>r.kind==='agreement'&&r.version===number);if(!exact)p.fail('NOT_FOUND');
   const rows=db.prepare(`SELECT d.task_id,v.version FROM brief_documents d JOIN brief_versions v ON v.workspace_id=d.workspace_id AND v.document_id=d.id JOIN tasks t ON t.workspace_id=d.workspace_id AND t.id=d.task_id,json_each(v.references_json) r
    WHERE d.workspace_id=? AND t.case_id=? AND json_extract(r.value,'$.workspaceId')=? AND json_extract(r.value,'$.caseId')=? AND json_extract(r.value,'$.kind')='case_agreement' AND json_extract(r.value,'$.recordId')=? AND json_extract(r.value,'$.version')=? ORDER BY d.task_id,v.version DESC`).all(w,caseId,w,caseId,recordId,number);
   const used=new Map<string,{task:TaskRoot;versions:number[]}>();for(const row of rows){const id=String(row.task_id);if(!used.has(id))used.set(id,{task:p.getTask(id),versions:[]});used.get(id)!.versions.push(Number(row.version));}
   return {contract:'aurora.brief-case-agreement-usage/1',workspaceId:w,caseId,recordId,version:number,tasks:[...used.values()]};
  },
  agreementUsage(workspace,projectId,recordId,number){
   p.scope(workspace);p.uuid(projectId);p.uuid(recordId);integer(number,1);const caseId=p.projectCase(projectId);
   const exact=p.projectRecords.history(w,projectId,recordId).versions.find(r=>r.kind==='agreement'&&r.version===number);if(!exact)p.fail('NOT_FOUND');
   const rows=db.prepare(`SELECT d.task_id,v.version FROM brief_documents d JOIN brief_versions v ON v.workspace_id=d.workspace_id AND v.document_id=d.id JOIN tasks t ON t.workspace_id=d.workspace_id AND t.id=d.task_id,
     json_each(v.references_json) r WHERE d.workspace_id=? AND t.case_id=? AND json_extract(r.value,'$.workspaceId')=?
     AND json_extract(r.value,'$.caseId')=? AND json_extract(r.value,'$.kind')='agreement' AND json_extract(r.value,'$.projectId')=?
     AND json_extract(r.value,'$.recordId')=? AND json_extract(r.value,'$.version')=? ORDER BY d.task_id,v.version DESC`).all(w,caseId,w,caseId,projectId,recordId,number);
   const used=new Map<string,{task:TaskRoot;versions:number[]}>();for(const row of rows){const id=String(row.task_id);if(!used.has(id))used.set(id,{task:p.getTask(id),versions:[]});used.get(id)!.versions.push(Number(row.version));}
   return {contract:'aurora.brief-agreement-usage/1',workspaceId:w,projectId,recordId,version:number,tasks:[...used.values()]};
  },
  saveDraft(input){const previous=replay(input,'brief-draft');if(previous)return previous;if(input.materials?.length||draft(task(input.workspaceId,input.id))?.materials?.length)p.fail('INVALID_INPUT');return saveDraftCore(input);},
  save(input){const previous=replay(input,'brief-save');if(previous)return previous;if(draft(task(input.workspaceId,input.id))?.materials?.length)p.fail('INVALID_INPUT');return saveCore(input);},
  async saveMaterialDraft(value,options={}){const input=structuredClone(value),previous=replay(input,'brief-draft');if(previous)return previous;const t=task(input.workspaceId,input.id),selected=input.materials??(draft(t)?.materials??current(t)?.materials??[]).map(m=>({reference:m.reference,range:m.range})),qualified=await qualifyMaterialSelections(w,selected,knownMaterials(t),p.materialSources(),p.fail,options.signal);return saveDraftCore(input,qualified.materials,()=>{
   qualified.verify();
   options.verify?.();
   if(options.checkCurrent){
    const latest=task(input.workspaceId,input.id);
    if(latest.revision!==input.baseTaskRevision||(current(latest)?.version??0)!==input.baseVersion)p.fail('REVISION_CONFLICT');
   }
  });},
  async saveMaterialVersion(value,options={}){const input=structuredClone(value),previous=replay(input,'brief-save');if(previous)return previous;const t=task(input.workspaceId,input.id),d=draft(t),selected=(d?.materials??[]).map(m=>({reference:m.reference,range:m.range})),qualified=await qualifyMaterialSelections(w,selected,knownMaterials(t),p.materialSources(),p.fail,options.signal);return saveCore(input,()=>{qualified.verify();if(p.canonical(draft(task(input.workspaceId,input.id)))!==p.canonical(d))p.fail('REVISION_CONFLICT');});},
 };
}
