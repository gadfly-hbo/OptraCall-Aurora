import {createHash} from 'node:crypto';
import {canonicalJson} from '../shared/canonical-json.ts';
import type {GoalCommands,GoalDefinition} from '../shared/goal-contracts.ts';
import type {MaterialCommands,MaterialRef,MaterialRange,MaterialPreview,MaterialQuery} from '../shared/material-contracts.ts';
import type {RootErrorCode} from './root-commands.ts';

interface Port {
 workspaceId:string;scope(value:unknown):void;uuid(value:unknown):string;
 text(value:unknown,max?:number,empty?:boolean):string;
 fail(code:RootErrorCode):never;goals():GoalCommands;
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
  object(value,['kind','workspaceId','goalId','version']);p.scope(value.workspaceId);
  if(value.kind!=='goal_definition')p.fail('INVALID_INPUT');
  return {kind:value.kind,workspaceId:w,goalId:p.uuid(value.goalId),version:integer(value.version,1)};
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
 async function qualify(space:string,value:MaterialRef,selected?:MaterialRange,signal?:AbortSignal){
  p.scope(space);signal?.throwIfAborted();const ref=reference(structuredClone(value)),provided=range(structuredClone(selected));
  const definition=p.goals().version(w,ref.goalId,ref.version),sourceFingerprint=digest(canonicalJson(definition)),body=text(definition),points=provided.kind==='excerpt'?[...body]:null;
  if(provided.kind==='excerpt'&&provided.end>points!.length)p.fail('INVALID_INPUT');
  const selectedBody=provided.kind==='metadata'?null:provided.kind==='summary'?provided.text:provided.kind==='excerpt'?points!.slice(provided.start,provided.end).join(''):body;
  const state=p.goals().state(w,ref.goalId),preview:MaterialPreview={contract:'aurora.material-source/1',workspaceId:w,state:'ready',snapshot:{reference:ref,range:provided,title:definition.name,versionLabel:`目标准确定义 v${ref.version}`,representation:'goal_definition',sourceFingerprint,sourceBodySha256:digest(body),body:selectedBody,bodySha256:selectedBody===null?null:digest(selectedBody),actor:definition.actor,recordedAt:definition.recordedAt,externalConfirmation:{by:definition.details?.confirmedBy||null,at:definition.details?.confirmedAt??null}},currentVersion:state.currentVersion,currentState:state.tracking,warnings:[...(state.currentVersion>ref.version?['原来源已有新定义；继续使用所选准确旧版。']:[]),...(state.archived?['原目标已归档，仅收起；准确来源未被替换。']:[]),...(provided.kind==='summary'?['用户提供的摘要，非原来源完整正文。']:[])]};
  function verify(){signal?.throwIfAborted();p.scope(space);if(digest(canonicalJson(p.goals().version(w,ref.goalId,ref.version)))!==sourceFingerprint)p.fail('REVISION_CONFLICT');}
  verify();return {preview,verify};
 }
 return {
  qualify,
  async read(space,ref,selected,signal){const qualified=await qualify(space,ref,selected,signal);qualified.verify();return qualified.preview;},
  directory(space,query={}){
   p.scope(space);object(query,['kind','q','archived','offset','limit']);const q:MaterialQuery={kind:query.kind??'goal_definition',q:query.q??'',archived:query.archived??'hidden',offset:query.offset??0,limit:query.limit??20};
   if(q.kind!=='goal_definition'||!['hidden','only','all'].includes(q.archived))p.fail('INVALID_INPUT');p.text(q.q,500,true);integer(q.offset,0);integer(q.limit,1);if(q.limit>50)p.fail('INVALID_INPUT');
   const all=p.goals().list(w),needle=q.q.toLocaleLowerCase(),matching=all.filter(g=>{const state=p.goals().state(w,g.id);return (q.archived==='all'||(q.archived==='only')===state.archived)&&(!needle||[g.name,g.purpose].some(s=>s.toLocaleLowerCase().includes(needle)));}),page=matching.slice(q.offset,q.offset+q.limit);
   return {contract:'aurora.materials/1',workspaceId:w,query:q,totalReadable:all.length,matched:matching.length,items:page.map(g=>({reference:{kind:'goal_definition',workspaceId:w,goalId:g.id,version:g.version},title:g.name,versionLabel:`目标准确定义 v${g.version}`})),nextOffset:q.offset+page.length<matching.length?q.offset+page.length:null};
  },
 };
}
