import type {KnowledgeCommands} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeSourceRef,KnowledgeInputError} from '../shared/knowledge-input.ts';
import {knowledgeMaterialDirectory,readKnowledgeMaterial} from './material-knowledge-sources.ts';
import {readCaseMaterial,caseMaterialCandidates} from './material-case-sources.ts';
import type {CaseMaterialPort,CaseMaterialRef} from './material-case-sources.ts';
import type {ResolvedMaterialSource} from './material-source-types.ts';
import {createHash} from 'node:crypto';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {GoalCommands,GoalDefinition} from '../shared/goal-contracts.ts';
import type {GoalRecord,GoalObservation} from '../shared/goal-management-contracts.ts';
import type {MaterialSnapshot,MaterialCandidate} from '../shared/material-contracts.ts';
import type {MaterialCommands,MaterialRef,MaterialRange,MaterialPreview,MaterialQuery} from '../shared/material-contracts.ts';
import type {RootErrorCode} from './root-commands.ts';

interface Port extends CaseMaterialPort {
 workspaceId:string;scope(value:unknown):void;uuid(value:unknown):string;
 text(value:unknown,max?:number,empty?:boolean):string;
 fail(code:RootErrorCode):never;goals():GoalCommands;knowledge():KnowledgeCommands;
}
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export function createMaterialSources(p:Port):MaterialCommands&{
 qualify(workspaceId:string,reference:MaterialRef,range?:MaterialRange,signal?:AbortSignal):Promise<{preview:MaterialPreview;verify():void}>;
} {
 const w=p.workspaceId;
 function object(value:unknown,allowed:string[]):asserts value is Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))p.fail('INVALID_INPUT');
 }
 function integer(v:unknown,min:number){if(!Number.isSafeInteger(v)||Number(v)<min)p.fail('INVALID_INPUT');return Number(v);}
 function reference(value:unknown):MaterialRef {
  if(value&&typeof value==='object'&&'kind'in value&&(value.kind==='knowledge'||value.kind==='delivery')){try{const ref=parseKnowledgeSourceRef(value);p.scope(ref.workspaceId);if(ref.kind==='knowledge'||ref.kind==='delivery')return ref;}catch(e){if(e instanceof KnowledgeInputError)p.fail('INVALID_INPUT');throw e;}p.fail('INVALID_INPUT');}
  const fields:Record<string,string[]>={goal_definition:['goalId','version'],goal_observation:['goalId','goalVersion','recordId'],case_strategy:['caseId','strategyId','version'],case_record:['caseId','recordId','version'],case_planning:['caseId','recordId','version'],task_brief:['taskId','version']};
  if(!value||typeof value!=='object'||!('kind'in value)||typeof value.kind!=='string'||!Object.hasOwn(fields,value.kind))p.fail('INVALID_INPUT');
  const input=value as Record<string,unknown>;object(input,['kind','workspaceId',...fields[value.kind as string]!]);p.scope(input.workspaceId);
  if(input.kind==='goal_definition')return {kind:input.kind,workspaceId:w,goalId:p.uuid(input.goalId),version:integer(input.version,1)};
  if(input.kind==='goal_observation')return {kind:input.kind,workspaceId:w,goalId:p.uuid(input.goalId),goalVersion:integer(input.goalVersion,1),recordId:p.uuid(input.recordId)};
  if(input.kind==='case_strategy')return {kind:input.kind,workspaceId:w,caseId:p.uuid(input.caseId),strategyId:p.uuid(input.strategyId),version:integer(input.version,1)};
  if(input.kind==='case_record'||input.kind==='case_planning')return {kind:input.kind,workspaceId:w,caseId:p.uuid(input.caseId),recordId:p.uuid(input.recordId),version:integer(input.version,1)};
  if(input.kind==='task_brief')return {kind:input.kind,workspaceId:w,taskId:p.uuid(input.taskId),version:integer(input.version,1)};
  return p.fail('INVALID_INPUT');
 }
 function range(value:unknown):MaterialRange {
  if(value===undefined)return {kind:'full'};object(value,['kind',...(value&&typeof value==='object'&&'kind'in value&&value.kind==='excerpt'?['start','end']:value&&typeof value==='object'&&'kind'in value&&value.kind==='summary'?['text']:[])]);
  if(value.kind==='full'||value.kind==='metadata')return {kind:value.kind};
  if(value.kind==='excerpt'){const start=integer(value.start,0),end=integer(value.end,1);if(start>=end)p.fail('INVALID_INPUT');return {kind:value.kind,start,end};}
  if(value.kind==='summary')return {kind:value.kind,text:p.text(value.text,200000)};
  return p.fail('INVALID_INPUT');
 }
 function text(definition:GoalDefinition){
  // A deterministic readable representation of the immutable record. Referenced
  // knowledge bodies and current business facts are deliberately not expanded.
  const d=definition.details,measure=!d?'原版本未记录目标类型或数值条件':d.kind==='qualitative'?'定性目标，以原判断标准为准':`${d.direction==='gte'?'至少':'不超过'} ${d.target} ${d.unit}`;
  return `# ${definition.name}\n\n## 清晰定义\n${definition.purpose}\n\n## 衡量条件\n${measure}\n\n## 判断标准\n${definition.criterion}\n\n## 适用期间\n${definition.period||'未记录'}\n\n## 适用范围\n${definition.scope||'未记录'}\n\n## 口径\n${d?.caliber||'未记录'}\n\n## 负责人\n${d?.owner||'未记录'}\n\n## 定义来源说明\n${d?.source||'未记录'}${definition.reason?'\n\n## 本次定义修订说明\n'+definition.reason:''}\n\n所引资料与原件未自动随附；这里不包含实绩、管理判断或其他版本。`;
 }
 function observationTitle(d:GoalDefinition,r:GoalRecord){return `${d.name} · ${[...(r.data as GoalObservation).text].slice(0,80).join('')}`;}
 function originalRecord(r:GoalRecord){const {effective:_effective,sourceState:_sourceState,...original}=r;return original;}
 function goalResolved(ref:Extract<MaterialRef,{kind:'goal_definition'|'goal_observation'}>):ResolvedMaterialSource{
  const observation=ref.kind==='goal_observation'?p.goals().recordData(w,ref.goalId,ref.recordId):null;
  if(observation&&(observation.kind!=='observation'||observation.action==='withdraw'||ref.kind!=='goal_observation'||observation.goalVersion!==ref.goalVersion))p.fail('INVALID_INPUT');
  const parent=p.goals().state(w,ref.goalId),version=ref.kind==='goal_definition'?ref.version:ref.goalVersion,definition=p.goals().version(w,ref.goalId,version),warnings=[...(parent.currentVersion>version?['原目标已有新定义；所选准确版与原观察均未改用新版。']:[]),...(parent.archived?['原目标已归档，仅收起；准确来源未被替换。']:[])];
  let body:string,base:Omit<MaterialSnapshot,'reference'|'range'|'body'|'bodySha256'|'sourceBodySha256'>,currentState:string=parent.tracking;
  if(ref.kind==='goal_definition'){
   body=text(definition);base={title:definition.name,versionLabel:`目标准确定义 v${ref.version}`,representation:'goal_definition',sourceFingerprint:digest(canonicalJson(definition)),actor:definition.actor,recordedAt:definition.recordedAt,factAt:null,externalConfirmation:{by:definition.details?.confirmedBy||null,at:definition.details?.confirmedAt??null}};
  }else{
   const record=observation!,o=record.data as GoalObservation;
   const comparable={confirmed:'已声明可比',unknown:'未核定',not_comparable:'不可比'},maturity={confirmed:'已声明成熟',unknown:'未核定',immature:'未成熟'};
   body=`# ${definition.name} · 原实绩观察\n\n目标准确定义 v${record.goalVersion}\n\n## 观察到的事实\n${o.text}\n\n## 观察原值\n${o.value===null?'原记录未填写数值':String(o.value)+(o.unit?' '+o.unit:'')}\n\n## 事实观察日期\n${o.observedAt??'未记录'}\n\n## 事实来源说明\n${o.source||'未记录'}\n\n## 观察口径\n${o.caliber||'未记录'}\n\n## 适用期间\n${o.period||'未记录'}\n\n## 适用范围\n${o.scope||'未记录'}\n\n## 样本与限制\n${o.sample||'样本未记录'}\n${o.limits||'限制未记录'}\n\n## 原可比性与成熟度声明\n${comparable[o.comparability]} · ${maturity[o.maturity]}\n\n这里只提供所选原观察；更正记录、管理判断与所引资料全文未自动随附。`;
   currentState=record.effective?'effective':'corrected_or_withdrawn';if(!record.effective)warnings.push('原观察已被更正或撤销；这里仍保留所选原记录，没有改用更正版。');
   base={title:observationTitle(definition,record),versionLabel:`目标 v${record.goalVersion} · 原观察 ${record.id.slice(0,8)}`,representation:'goal_observation',sourceFingerprint:digest(canonicalJson({definition,record:originalRecord(record)})),actor:record.actor,recordedAt:record.recordedAt,factAt:o.observedAt,externalConfirmation:{by:null,at:null}};
  }
  return {body,base,currentVersion:parent.currentVersion,currentState,warnings};
 }
 function resolved(ref:Exclude<MaterialRef,{kind:'knowledge'|'delivery'}>):ResolvedMaterialSource{return ref.kind==='goal_definition'||ref.kind==='goal_observation'?goalResolved(ref):readCaseMaterial(ref,p);}
 async function qualify(space:string,value:MaterialRef,selected?:MaterialRange,signal?:AbortSignal){
  p.scope(space);signal?.throwIfAborted();const ref=reference(structuredClone(value)),provided=range(structuredClone(selected)),qualified=(ref.kind==='knowledge'||ref.kind==='delivery')?await readKnowledgeMaterial(ref,p):{read:resolved(ref),verify(){const current=resolved(ref);if(current.base.sourceFingerprint!==this.read.base.sourceFingerprint)p.fail('REVISION_CONFLICT');}},read=qualified.read,points=provided.kind==='excerpt'?(read.body===null?null:[...read.body]):null;
  if(provided.kind==='excerpt'&&(points===null||provided.end>points.length))p.fail('INVALID_INPUT');
  const selectedBody=provided.kind==='metadata'?null:provided.kind==='summary'?provided.text:provided.kind==='excerpt'?points!.slice(provided.start,provided.end).join(''):read.body;
  const preview:MaterialPreview={contract:'aurora.material-source/1',workspaceId:w,state:read.body===null&&provided.kind==='full'?'body_missing':'ready',snapshot:{...read.base,reference:ref,range:provided,sourceBodySha256:read.body===null?null:digest(read.body),body:selectedBody,bodySha256:selectedBody===null?null:digest(selectedBody)},currentVersion:read.currentVersion,currentState:read.currentState,warnings:[...read.warnings,...(provided.kind==='summary'?['用户提供的摘要，非原来源完整正文。']:[])]};
  function verify(){signal?.throwIfAborted();p.scope(space);qualified.verify();}
  verify();return {preview,verify};
 }
 return {
  qualify,
  async read(space,ref,selected,signal){const qualified=await qualify(space,ref,selected,signal);qualified.verify();return qualified.preview;},
  directory(space,query={}){
   p.scope(space);object(query,['kind','q','archived','offset','limit','caseId']);const q:MaterialQuery={kind:query.kind??'goal_definition',q:query.q??'',archived:query.archived??'hidden',offset:query.offset??0,limit:query.limit??20,...(query.caseId===undefined?{}:{caseId:p.uuid(query.caseId)})};
   if(!['goal_definition','goal_observation','case_strategy','case_record','case_planning','task_brief','knowledge','delivery'].includes(q.kind)||!['hidden','only','all'].includes(q.archived))p.fail('INVALID_INPUT');p.text(q.q,500,true);integer(q.offset,0);integer(q.limit,1);if(q.limit>50)p.fail('INVALID_INPUT');
   if(!['knowledge','goal_definition','goal_observation'].includes(q.kind)&&q.archived!=='hidden')p.fail('INVALID_INPUT');
   if(q.kind==='knowledge'||q.kind==='delivery')return knowledgeMaterialDirectory(q,p);
   if(q.kind!=='goal_definition'&&q.kind!=='goal_observation'){
    if(q.caseId&&!p.cases().some(c=>c.id===q.caseId))p.fail('NOT_FOUND');
    const referenced=q.caseId&&q.kind==='task_brief'?new Set(p.strategies().view(w,q.caseId).references.filter(r=>r.task.state==='ready').map(r=>r.reference.taskId)):new Set<string>();
    const all=caseMaterialCandidates(q.kind as CaseMaterialRef['kind'],p),needle=q.q.toLocaleLowerCase(),matching=all.filter(item=>(!q.caseId||item.sourceContext?.caseId===q.caseId||item.reference.kind==='task_brief'&&referenced.has(item.reference.taskId))&&(!needle||[item.title,item.sourceContext?.caseName??'',item.sourceContext?.taskName??''].some(text=>text.toLocaleLowerCase().includes(needle)))),items=matching.slice(q.offset,q.offset+q.limit);
    return {contract:'aurora.materials/1',workspaceId:w,query:q,totalReadable:all.length,matched:matching.length,items,nextOffset:q.offset+items.length<matching.length?q.offset+items.length:null};
   }
   if(q.caseId)p.fail('INVALID_INPUT');
   const all:MaterialCandidate[]=[],hidden=new Set<string>();
   for(const g of p.goals().list(w)){
    const state=p.goals().state(w,g.id);if(q.archived!=='all'&&(q.archived==='only')!==state.archived)hidden.add(g.id);
    if(q.kind==='goal_definition')all.push({reference:{kind:'goal_definition',workspaceId:w,goalId:g.id,version:g.version},title:g.name,versionLabel:`目标准确定义 v${g.version}`,currentState:state.tracking});
    else{let before:number|undefined;do{const page=p.goals().records(w,g.id,before);for(const r of page.items)if(r.kind==='observation'&&r.action!=='withdraw'){const d=p.goals().version(w,g.id,r.goalVersion);all.push({reference:{kind:'goal_observation',workspaceId:w,goalId:g.id,goalVersion:r.goalVersion,recordId:r.id},title:observationTitle(d,r),versionLabel:`目标 v${r.goalVersion} · 原观察 ${r.id.slice(0,8)}`,currentState:r.effective?'effective':'corrected_or_withdrawn'});}before=page.next??undefined;}while(before!==undefined);}
   }
   const needle=q.q.toLocaleLowerCase(),matching=all.filter(item=>(!('goalId'in item.reference)||!hidden.has(item.reference.goalId))&&(!needle||item.title.toLocaleLowerCase().includes(needle))),page=matching.slice(q.offset,q.offset+q.limit);
   return {contract:'aurora.materials/1',workspaceId:w,query:q,totalReadable:all.length,matched:matching.length,items:page,nextOffset:q.offset+page.length<matching.length?q.offset+page.length:null};
  },
 };
}
