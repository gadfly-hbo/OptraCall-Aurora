import {confirmedGoalFields} from './goal-fixture.mjs';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import assert from 'node:assert/strict';

// One synthetic workspace through the same HTTP commands as the installed Host.
export async function releaseScenario(origin){
 const workspaceId=(await fetch(origin+'/api/workspace').then(r=>r.json())).workspace.id;
 async function post(path,fields){
  const r=await fetch(origin+path,{method:'POST',headers:{Origin:origin,'X-Aurora-Request':'1','Content-Type':'application/json'},
   body:JSON.stringify({workspaceId,operationId:crypto.randomUUID(),...fields})});
  assert(r.ok,path+' '+r.status);
  return r.json();
 }
 const goal=confirmedGoalFields({action:'create',name:'提升新客首次体验',criterion:'回访记录可核对',scope:'新客',period:'本季度'});
 const g=(await post('/api/goals',goal)).definition;
 const c=(await post('/api/cases',{name:'新客体验回访',expectedOutcome:'明确首周使用障碍'})).item;
 const linked=await post('/api/cases/'+c.id+'/goal',{goalId:g.id,version:1,expectedRevision:c.revision});
 const s=await post('/api/cases/'+c.id+'/strategies',{action:'create',expectedCaseRevision:linked.item.revision,name:'首周分组回访',body:'按首次体验阶段核对。'});
 const id=crypto.randomUUID(),path='/api/knowledge/'+id+'/confirm';
 const snapshot={...emptyKnowledgeSnapshot(),name:'首次体验口径',body:'以首次完成登记为准。',source:'隔离合成样例'};
 const original=await post(path,{snapshot,expectedRevision:0,expectedVersion:0,baseVersion:0,reason:''});
 const reference={kind:'knowledge',workspaceId,id,version:1,fingerprint:original.version.fingerprint};
 const task=(await post('/api/tasks',{caseId:c.id,strategyId:s.strategy.id,expectedCaseRevision:s.item.revision,expectedStrategyRevision:1,
  name:'核对首周回访记录',initialBrief:{body:'仅核对已登记反馈',references:[],providedBy:'',materials:[{reference,range:{kind:'metadata'}}]}})).item;
 const solo=(await post('/api/tasks',{name:'独立整理体验建议'})).item;
 await post(path,{snapshot:{...snapshot,body:'改为以首次使用为准。'},expectedRevision:1,expectedVersion:1,baseVersion:1,reason:'后续口径'});
 await post('/api/goals',confirmedGoalFields({...goal,action:'revise',expectedRevision:1,goalId:g.id,name:'提升体验与留存'}));
 return {workspaceId,reference,task,solo,c,body:snapshot.body,time:original.version.recordedAt};
}
