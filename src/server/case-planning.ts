import {readBusinessMaterials,saveBusinessMaterials,materialField} from './business-material-relations.ts';
import {qualifyMaterialSelections} from './material-consumers.ts';
import type {MaterialWritePort} from './material-source-types.ts';
import type {MaterialReference} from '../shared/material-contracts.ts';
import {sqlText} from './sql-text.ts';
import type {DeliveryVersion} from '../shared/delivery-contracts.ts';
import {deliveryTableExists} from './delivery-schema.ts';
import {randomUUID} from 'node:crypto';import type {DatabaseSync} from 'node:sqlite';
import type {CaseRoot,LocalActor,ProjectRoot,TaskRoot} from '../shared/root-contracts.ts';
import type {CasePlanningCommands,CasePlanningRecord,CasePlanningInput,CaseTaskBasis,CasePlanningReceipt} from '../shared/case-planning-contracts.ts';
import type {RootErrorCode,RootStoredResult} from './root-commands.ts';
interface Port {materialSources():MaterialWritePort;delivery(taskId:string,id:string,n:number):DeliveryVersion;workspaceId:string;actor:LocalActor;scope(w:unknown):void;uuid(v:unknown):string;text(v:unknown,max?:number,empty?:boolean):string;date(v:unknown):string|null;canonical(v:unknown):string;getCase(id:string):CaseRoot;getTask(id:string):TaskRoot;projects():ProjectRoot[];baseline(id:string,revision:number):CaseRoot;changed(root:CaseRoot):CaseRoot;fail(code:RootErrorCode):never;operation<T extends RootStoredResult>(id:string,input:object,action:()=>T):T}
export function createCasePlanningCommands(db:DatabaseSync,p:Port):CasePlanningCommands {
 const w=p.workspaceId;
 function integer(v:unknown,min=1){if(!Number.isSafeInteger(v)||Number(v)<min)p.fail('INVALID_INPUT');return Number(v);}
 function keys(v:unknown,allowed:string[]):asserts v is Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))p.fail('INVALID_INPUT');}
 function versions(caseId:string,id?:string):CasePlanningRecord[]{return db.prepare(`SELECT v.*,CAST(v.name AS BLOB) name_bytes,CAST(v.content AS BLOB) content_bytes,CAST(v.reason AS BLOB) reason_bytes,CAST(v.actor_name AS BLOB) actor_name_bytes,r.kind,r.source_project_id FROM case_plan_versions v JOIN case_plan_records r ON r.workspace_id=v.workspace_id AND r.case_id=v.case_id AND r.id=v.record_id WHERE v.workspace_id=? AND v.case_id=? ${id?'AND v.record_id=?':''} ORDER BY v.recorded_at DESC,v.record_id,v.version DESC`).all(w,caseId,...(id?[id]:[])).map(v=>({id:String(v.record_id),workspaceId:w,caseId,kind:v.kind as CasePlanningRecord['kind'],version:Number(v.version),caseRound:v.case_round as number|null,name:sqlText(v.name_bytes),dueDate:v.due_date as string|null,content:sqlText(v.content_bytes),state:v.state as CasePlanningRecord['state'],action:v.action as CasePlanningRecord['action'],actor:{kind:'local',id:String(v.actor_id),name:sqlText(v.actor_name_bytes)},recordedAt:String(v.recorded_at),reason:v.reason_bytes===null?null:sqlText(v.reason_bytes),refs:JSON.parse(String(v.refs_json)),...materialField(readBusinessMaterials(db,'case_plan_materials',[w,caseId,String(v.record_id),Number(v.version)])),sourceProjectId:v.source_project_id as string|null,origin:v.source_version===null?null:{projectId:String(v.source_project_id),recordId:String(v.record_id),version:Number(v.source_version),round:Number(v.source_round)}}));}
 function latest(caseId:string){const result=new Map<string,CasePlanningRecord>();for(const v of versions(caseId))if(!result.has(v.id)||result.get(v.id)!.version<v.version)result.set(v.id,v);return [...result.values()];}
 function head(caseId:string){return db.prepare('SELECT record_id FROM case_plan_agreements WHERE workspace_id=? AND case_id=?').get(w,caseId)?.record_id as string|undefined;}
 function ref(r:CasePlanningRecord){return {workspaceId:w,caseId:r.caseId,recordId:r.id,kind:r.kind,version:r.version};}
 return {
  view(workspace,caseId){p.scope(workspace);const item=p.getCase(p.uuid(caseId)),all=latest(item.id),current=head(item.id);return {contract:'aurora.case-planning/1',item,milestones:all.filter(r=>r.kind==='milestone'),agreement:all.find(r=>r.id===current)??null,agreementSources:all.filter(r=>r.kind==='agreement'&&r.id!==current),legacyProjects:p.projects().filter(r=>r.caseId===item.id),outcomes:deliveryTableExists(db)?{state:'available',path:`/api/cases/${item.id}/deliveries`}:{state:'not_implemented'}};},
  history(workspace,caseId,id){p.scope(workspace);const item=p.getCase(p.uuid(caseId)),all=versions(item.id,p.uuid(id)).sort((a,b)=>b.version-a.version);if(!all.length)p.fail('NOT_FOUND');return {contract:'aurora.case-planning-history/1',item,versions:all};},
  write(input){return writeCore(input);},
  async writeWithMaterials(value,options={}){const input=structuredClone(value);p.scope(input.workspaceId);p.uuid(input.operationId);p.uuid(input.caseId);
   if(db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId))return p.operation(input.operationId,{action:'case-planning',input},()=>p.fail('INVALID_STATE'));
   const contentAction=['create_node','edit_node','correct_node','save_agreement'].includes(input.action);if(Object.hasOwn(input,'materials')&&!contentAction)p.fail('INVALID_INPUT');if(!contentAction)return writeCore(input);
   const id=input.action==='create_node'?undefined:input.action==='save_agreement'?head(input.caseId):p.uuid(input.recordId),prior=id?versions(input.caseId,id).sort((a,b)=>b.version-a.version)[0]?.materials??[]:[],selected=input.materials??prior.map(m=>({reference:m.reference,range:m.range})),q=await qualifyMaterialSelections(w,selected,prior,p.materialSources(),p.fail,options.signal);return writeCore(input,q);
  },
 };
 function writeCore(input:CasePlanningInput,prepared?:{materials:MaterialReference[];verify():void}):CasePlanningReceipt {
   keys(input,['workspaceId','caseId','operationId','expectedRevision','expectedRound','action','recordId','expectedVersion','name','dueDate','note','content','reason','taskBasis','deliveryBasis','materials']);p.scope(input.workspaceId);p.uuid(input.caseId);p.uuid(input.operationId);integer(input.expectedRevision);integer(input.expectedRound);
   const action=input.action;if(!['create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node','save_agreement'].includes(action))p.fail('INVALID_INPUT');
   const agreement=action==='save_agreement',fields=action==='create_node'?['name','dueDate','note','taskBasis','deliveryBasis']:action==='edit_node'||action==='correct_node'?['recordId','expectedVersion','name','dueDate','note','taskBasis','deliveryBasis']:agreement?['expectedVersion','content']:['recordId','expectedVersion','taskBasis','deliveryBasis'];
   keys(input,['workspaceId','caseId','operationId','expectedRevision','expectedRound','action','reason',...fields,...(['create_node','edit_node','correct_node','save_agreement'].includes(action)?['materials']:[])]);
   return p.operation(input.operationId,{action:'case-planning',input},()=>{
    if(Object.hasOwn(input,'materials')&&!prepared)p.fail('INVALID_INPUT');prepared?.verify();
    const before=p.baseline(input.caseId,input.expectedRevision);if(before.round!==input.expectedRound)p.fail('REVISION_CONFLICT');
    if(before.status==='closed'&&['create_node','edit_node','restore_node','save_agreement'].includes(action))p.fail('PARENT_CLOSED');
    const id=action==='create_node'?undefined:agreement?head(before.id):p.uuid(input.recordId),old=id?versions(before.id,id).sort((a,b)=>b.version-a.version)[0]:undefined;
    if(!agreement&&action!=='create_node'&&!old)p.fail('NOT_FOUND');if(action!=='create_node'&&(old?.version??0)!==integer(input.expectedVersion,agreement?0:1))p.fail('REVISION_CONFLICT');
    if(old&&old.kind!==(agreement?'agreement':'milestone'))p.fail('INVALID_INPUT');
    const reason=input.reason===undefined?null:p.text(input.reason,5000,true).trim()||null;if(['correct_node','cancel_node','restore_node'].includes(action)&&!reason)p.fail('INVALID_INPUT');
    if(action==='edit_node'&&old?.state!=='pending'||action==='complete_node'&&old?.state!=='pending'||action==='uncomplete_node'&&old?.state!=='done'||action==='cancel_node'&&old?.state==='cancelled'||action==='restore_node'&&old?.state!=='cancelled')p.fail('INVALID_STATE');
    let refs:CasePlanningRecord['refs']=old?.refs??[];if(Object.hasOwn(input,'taskBasis')&&Object.hasOwn(input,'deliveryBasis'))p.fail('INVALID_INPUT');
    if(Object.hasOwn(input,'taskBasis')){if(input.taskBasis===null)refs=[];else{keys(input.taskBasis,['taskId','revision']);const t=p.getTask(p.uuid(input.taskBasis.taskId));if(t.caseId!==before.id)p.fail('FORBIDDEN');if(t.revision!==integer(input.taskBasis.revision))p.fail('REVISION_CONFLICT');refs=[{kind:'task',workspaceId:w,taskId:t.id,revision:t.revision,snapshot:t}];}}
    if(Object.hasOwn(input,'deliveryBasis')){if(input.deliveryBasis===null)refs=[];else{keys(input.deliveryBasis,['taskId','deliveryId','version']);const t=p.getTask(p.uuid(input.deliveryBasis.taskId));if(t.caseId!==before.id)p.fail('FORBIDDEN');const d=p.delivery(t.id,p.uuid(input.deliveryBasis.deliveryId),integer(input.deliveryBasis.version));refs=[{kind:'delivery',workspaceId:w,taskId:t.id,deliveryId:d.id,version:d.version,snapshot:d}];}}
    const body=agreement?{name:'',dueDate:null,content:p.text(input.content,20000,true),state:null}:['create_node','edit_node','correct_node'].includes(action)?{name:p.text(input.name,200).trim(),dueDate:p.date(input.dueDate),content:p.text(input.note??'',20000,true),state:old?.state??'pending'}:{name:old!.name,dueDate:old!.dueDate,content:old!.content,state:action==='complete_node'?'done':action==='cancel_node'?'cancelled':'pending'};
    const materials=prepared?.materials??old?.materials??[];
    const receipt=(item:CaseRoot,record:CasePlanningRecord):CasePlanningReceipt=>({contract:'aurora.case-planning-mutation/1',workspaceId:w,caseId:item.id,operationId:input.operationId,item,record});
    if(old&&p.canonical(old.materials??[])===p.canonical(materials)&&old.name===body.name&&old.dueDate===body.dueDate&&old.content===body.content&&old.state===body.state&&p.canonical(old.refs)===p.canonical(refs))return receipt(before,old);
    const after=p.changed(before),recordId=old?.id??randomUUID();if(!old){db.prepare('INSERT INTO case_plan_records VALUES(?,?,?,?,NULL)').run(recordId,w,before.id,agreement?'agreement':'milestone');if(agreement)db.prepare('INSERT INTO case_plan_agreements VALUES(?,?,?)').run(w,before.id,recordId);}
    const record:CasePlanningRecord={id:recordId,workspaceId:w,caseId:before.id,kind:agreement?'agreement':'milestone',version:(old?.version??0)+1,caseRound:before.round,...body,state:body.state as CasePlanningRecord['state'],action,actor:p.actor,recordedAt:after.updatedAt,reason,refs,...materialField(materials),sourceProjectId:old?.sourceProjectId??null,origin:null};
    db.prepare('INSERT INTO case_plan_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(w,before.id,recordId,record.version,record.caseRound,record.name,record.dueDate,record.content,record.state,action,p.actor.id,p.actor.name,record.recordedAt,reason,JSON.stringify(refs),null,null);
    saveBusinessMaterials(db,'case_plan_materials',[w,before.id,recordId,record.version],materials);
    db.prepare('INSERT INTO case_plan_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),w,'case',before.id,before.id,null,after.revision,agreement?'agreement_saved':old?'milestone_changed':'milestone_created',p.actor.id,p.actor.name,input.operationId,JSON.stringify({casePlan:{before:old?ref(old):null,after:ref(record)}}),after.updatedAt,reason,recordId);
    return receipt(after,record);
   });

 }
}
