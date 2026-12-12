import {createHash} from 'node:crypto';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {MaterialRef,MaterialCandidate} from '../shared/material-contracts.ts';
import type {CaseRoot,TaskRoot} from '../shared/root-contracts.ts';
import type {CaseStrategyCommands} from '../shared/case-strategy-contracts.ts';
import type {CaseRecordCommands} from '../shared/case-record-contracts.ts';
import type {CasePlanningCommands} from '../shared/case-planning-contracts.ts';
import type {BriefCommands} from '../shared/brief-contracts.ts';
import type {RootErrorCode} from './root-commands.ts';
import type {ResolvedMaterialSource} from './material-source-types.ts';

export type CaseMaterialRef=Extract<MaterialRef,{kind:'case_strategy'|'case_record'|'case_planning'|'task_brief'}>;
export interface CaseMaterialPort {
 workspaceId:string;fail(code:RootErrorCode):never;
 cases():CaseRoot[];tasks():TaskRoot[];
 strategies():CaseStrategyCommands;records():CaseRecordCommands;planning():CasePlanningCommands;briefs():BriefCommands;
}
const fingerprint=(record:unknown)=>createHash('sha256').update(canonicalJson(record)).digest('hex');
export function readCaseMaterial(ref:CaseMaterialRef,p:CaseMaterialPort):ResolvedMaterialSource {
 const w=p.workspaceId;
 if(ref.kind==='case_strategy'){
  const history=p.strategies().history(w,ref.caseId,ref.strategyId),r=history.find(r=>r.version===ref.version);if(!r)p.fail('NOT_FOUND');const current=history[0]!;
  return {body:`# ${r.name}\n\n${r.body}\n\n策略归属Case；这里只提供所选策略正文，不提供或改变任何Task组织关系。`,base:{representation:ref.kind,title:r.name,versionLabel:`Case策略 ${r.code} · v${r.version}`,sourceFingerprint:fingerprint(r),actor:r.actor,recordedAt:r.recordedAt,factAt:null,externalConfirmation:{by:null,at:null}},currentVersion:current.version,currentState:current.state,warnings:current.version!==r.version||current.state!=='active'?['原策略已有新版或已停用；仍提供所选准确旧版。']:[]};
 }
 if(ref.kind==='case_record'){
  const history=p.records().history(w,ref.caseId,ref.recordId).versions,r=history.find(r=>r.version===ref.version);if(!r)p.fail('NOT_FOUND');const current=history[0]!,label=r.kind==='decision'?'决定':'反馈';
  return {body:`# Case${label} ${r.code}\n\n${r.content}\n\n## 理由或来源说明\n${r.detail||'未记录'}\n\n${r.kind==='decision'?'## 原决定人与决定时间\n'+(r.person||'未记录')+'\n'+r.factAt:'## 原观察时间\n'+r.factAt}`,base:{representation:ref.kind,title:`Case${label} ${r.code}`,versionLabel:`${label} v${r.version}`,sourceFingerprint:fingerprint(r),actor:r.actor,recordedAt:r.recordedAt,factAt:r.factAt,externalConfirmation:{by:null,at:null}},currentVersion:current.version,currentState:current.state,warnings:current.version!==r.version||current.state!=='active'?['原记录已有更正、替代或撤回；没有换用其他记录。']:[]};
 }
 if(ref.kind==='case_planning'){
  const history=p.planning().history(w,ref.caseId,ref.recordId).versions,r=history.find(r=>r.version===ref.version);if(!r)p.fail('NOT_FOUND');const current=history[0]!,title=r.kind==='agreement'?'Case共同约定':r.name;
  const warnings:string[]=[];
  if(current.version!==r.version)warnings.push('原记录已有新版；继续保留所选准确版。');
  if(r.kind==='milestone'){
   const states={pending:'待处理',done:'已完成',cancelled:'已取消'},actions:Record<string,string>={create_node:'创建节点',edit_node:'编辑节点',correct_node:'留痕更正节点',complete_node:'标记节点完成',uncomplete_node:'退回待处理',cancel_node:'取消节点',restore_node:'恢复节点'};
   if(r.state!=='pending'||current.version!==r.version)warnings.push(`所选准确节点版的原状态：${r.state===null?'未记录':states[r.state]}；原动作：${actions[r.action]??r.action}。${r.reason?'原说明：'+r.reason:''}`);
   if(current.state==='cancelled')warnings.push('原节点当前已取消；所选准确版保留，不表示该计划仍在执行。');
   else if(current.state==='done')warnings.push('原节点当前标记为已完成；不据此推定Task、交付或Case完成。');
   else if(current.action==='restore_node')warnings.push('原节点当前已恢复为待处理；历史准确版及其理由仍独立保留。');
   else if(current.action==='uncomplete_node')warnings.push('原节点当前已退回待处理；历史准确版仍独立保留。');
  }
  return {body:`# ${title}\n\n${r.content}\n\n## 原节点或约定信息\n${r.dueDate??'日期未记录'}${r.origin?'\n原Project来源：'+r.origin.projectId+' · v'+r.origin.version:''}\n\n这里只提供所选内容；Task或交付依据的正文未自动随附。`,base:{representation:ref.kind,title,versionLabel:`${r.kind==='agreement'?'共同约定':'节点'} v${r.version}`,sourceFingerprint:fingerprint(r),actor:r.actor,recordedAt:r.recordedAt,factAt:null,externalConfirmation:{by:null,at:null}},currentVersion:current.version,currentState:current.state,warnings};
 }
 const read=p.briefs().version(w,ref.taskId,ref.version),r=read.version;
 return {body:`# ${read.item.code} · 说明书正文 v${r.version}\n\n${r.body}\n\n这里只提供原说明书正文；原引用材料与文件没有自动随附。`,base:{representation:ref.kind,title:`${read.item.code} · 原说明书正文`,versionLabel:`说明书 v${r.version}`,sourceFingerprint:fingerprint(r),actor:r.actor,recordedAt:r.savedAt,factAt:null,externalConfirmation:{by:null,at:null}},currentVersion:p.briefs().view(w,ref.taskId).current?.version??null,currentState:read.item.status,warnings:r.references.length?['原说明书的参考资料未自动展开或附带。']:[]};
}
export function caseMaterialCandidates(kind:CaseMaterialRef['kind'],p:CaseMaterialPort):MaterialCandidate[]{
 const w=p.workspaceId,items:MaterialCandidate[]=[],cases=p.cases(),caseNames=new Map(cases.map(c=>[c.id,c.name]));
 if(kind==='task_brief'){
  for(const task of p.tasks()){const brief=p.briefs().view(w,task.id).current;if(brief)items.push({reference:{kind,workspaceId:w,taskId:task.id,version:brief.version},title:`${task.code} · 原说明书正文`,versionLabel:`说明书 v${brief.version}`,currentState:task.status,sourceContext:{caseId:task.caseId,caseName:task.caseId?caseNames.get(task.caseId)??null:null,taskName:task.name}});}return items;
 }
 for(const c of cases){
  if(kind==='case_strategy')for(const r of p.strategies().view(w,c.id).strategies)items.push({reference:{kind,workspaceId:w,caseId:c.id,strategyId:r.id,version:r.version},title:r.name,versionLabel:`Case策略 ${r.code} · v${r.version}`,currentState:r.state,sourceContext:{caseId:c.id,caseName:c.name}});
  else if(kind==='case_record')for(const r of p.records().view(w,c.id).records)items.push({reference:{kind,workspaceId:w,caseId:c.id,recordId:r.id,version:r.version},title:`Case${r.kind==='decision'?'决定':'反馈'} ${r.code}`,versionLabel:`记录 v${r.version}`,currentState:r.state,sourceContext:{caseId:c.id,caseName:c.name}});
  else{const view=p.planning().view(w,c.id),records=[...view.milestones,...(view.agreement?[view.agreement]:[]),...view.agreementSources];for(const r of records)items.push({reference:{kind,workspaceId:w,caseId:c.id,recordId:r.id,version:r.version},title:r.kind==='agreement'?'Case共同约定':r.name,versionLabel:`${r.kind==='agreement'?'共同约定':'节点'} v${r.version}`,currentState:r.state,sourceContext:{caseId:c.id,caseName:c.name}});}
 }
 return items;
}
