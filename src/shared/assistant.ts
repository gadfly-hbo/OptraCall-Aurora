import type {ModelSelection} from './model-settings.ts';

export interface Topic {
 kind:'workspace'|'case'|'task'|'goal'|'knowledge';
 object:string;
 version:number;
 part?:'extract'|'reflection'|'library'|'interpret'|'check'|'writing'|'brief'|'draft'|'strategy'|'delivery'|'handoff'|'personal'|'plan'|'compose'|'goalDraft'|'portfolio'|'daily'|'gsa';
 record?:string;
 revision?:number;
}
// Unwrap local writing instructions before shortening history titles or matching queries.
export const compositionBoundary='。仅整理下列本人输入，保留原意，不增补事实，只返回建议文字。\n';
export function originalInput(t:Topic,question:string){
 if(t.kind!=='workspace'||t.part!=='compose')return question;
 const at=question.indexOf(compositionBoundary);
 if(at<0)return question;
 const instruction=question.slice(0,at),text=question.slice(at+compositionBoundary.length);
 return ['整理问题','整理快记','梳理要点','将本人输入按事项分条'].includes(instruction)?text:instruction+'\n'+text;
}
export interface Range {exclude:string[];include:string[];temporary:string}
export interface Thread {
 conversation:string;target:Topic;revision:number;input:string;scope:Range;updatedAt:string;
}
export interface Source {key:string;title:string;level:'metadata'|'full'|'excerpt'|'summary'|'missing'|'denied'|'unavailable';digest:string;link:string}
export interface Suggestion {
 background?:string[];
 method?:{summary:string;tags:string[];scope:string;conditions:string};
 conflict?:{key:string;quote:string;internal:boolean};citations?:string[];id:string;kind:'brief'|'selection'|'task'|'decision'|'feedback'|'agreement'|'milestone'|'strategy'|'goal'|'knowledge'|'review'|'reviewTask'|'case';
 title:string;text:string;state:'pending'|'prepared'|'discarded'|'applied'|'unknown';baseline:string;reviewedBaseline?:string;operationId?:string;selection?:TextSelection;appliedDigest?:string;
}
export interface Activity {
 read?:Usage['read'];
 label:string;state:string;field?:'name'|'priority'|'dueDate';operationId?:string;before?:string;after?:string;at:string;
}
export interface PlanChange {
 row:string;name?:string;summary?:string;purpose?:string;owner?:string;dueDate?:string;priority?:'normal'|'high'|'low';
 selected?:boolean;notes?:string;body?:string;
}
export interface Turn {
 localBudget?:true;
 draftEffect?:{state:'unchanged'}|{state:'saved'|'choice'|'matched';revision:number};
 daily?:{task:string;action:string;reason:string}[];
 plans?:PlanChange[];
 operationId:string;revision:number;model:ModelSelection&{revision:number};
 startedAt:string;finishedAt:string|null;state:'unknown'|'cancelled'|'failed'|'done';
 error:string;range:string;sources:Source[];suggestions:Suggestion[];activity:Activity[];
}
export interface Exchange {operationId:string;question:string;answer:string}


export interface TextSelection {start:number;end:number;text:string}
export interface AssistantView {
 draftRevision?:number;
 planning?:import('./gsa.ts').Planning;
 contract:'aurora.assistant/1';thread:Thread;title:string;stale:boolean;
 model:(ModelSelection&{revision:number})|null;
 coveredCase?:boolean;range:string;catalog:Source[];authorized:string[];turns:Turn[];exchanges:Exchange[];
 active:string|null;historyUnavailable:boolean;manualOnly?:boolean;
}
export type Limit={mode:'inherit'|'current'|'local';outbound:boolean};
export type Grant={memory?:boolean;excluded?:string[];source?:'attached'|'space';caseId?:string;excerpt?:string;mode:'case'|'workspace'|'work'|'custom'|'once';future:boolean;knowledge:boolean;business:boolean};
export interface CheckOptions {first:boolean;follow:boolean;draft:boolean;requests:number}
export interface Policy {
 continuity?:{monthly?:number;paused?:boolean;risk?:boolean;review?:boolean;id:string;grant:string;processor:string;requests:number;assist:boolean;
  position:{records:number;repairs?:number;arrivals?:number;receipts?:number;reviews:number;self:number};pending?:string;pendingTo?:{records:number;repairs?:number;arrivals?:number;receipts?:number;reviews:number;self:number};last?:string};
 experiences?:Record<string,{text:string;ignored:boolean;declinedFormal?:true}>;
 checks?:CheckOptions&{id:string;processor:string};
 revision:number;epoch:number;state:'off'|'active'|'paused'|'revoked';
 tips:boolean;auto:boolean;discovery:boolean;
 notes:Record<string,string>;limits:Record<string,Limit>;
 grant?:Grant&{object:string;operation:string;processor:string;at:string;keys:string[]};
}
export type OwnerMemory={key:string;name:string;qualification:string;stopped?:boolean;limited?:boolean;
 detail?:{title:string;text:string;quote:string;boundary:string;kind:string;at:string;link:string;version?:number;uses:{title:string;link:string}[]}};
export type MaterialLog={at?:{page:number;start:number;size:number};key:string;name:string;status:'history'|'pending'|'unknown'|'learned'|'skipped'|'unselected'|'read'|'corrected'|'unreadable'|'deferred'|'excluded';note:string;quote:string};
export type TokenParts={input:number;output:number;cacheRead:number;cacheWrite:number};
export type LearningBudget={calls:number;unbounded:boolean;required:number;zone:string;month:string;used:number;held:number;prior:number;device:{used:number;held:number};cap:number|null;available:number|null;last?:TokenParts;at?:string};
export type LearningStatus={
 budget?:LearningBudget;materials?:MaterialLog[];unreadable?:number;
 state:'disabled'|'paused'|'changed'|'blocked'|'exhausted'|'ready';
 requests?:number;sent:number;pending:number;failed:number;revised:number;lastRevision?:string;lastDispatch?:string;
 backlog:'unknown'|'unprocessed'|'caughtUp';processed:boolean;
};
export type PolicyChange=
 |{type:'omitOnce';task:string;key:string;omit:boolean;version:number}
 |{type:'riskResponse';task:string;stamp:string;state:'known'|'later'|'resolved'}
 |{type:'learningPause';value:boolean}
 |{type:'continuity';monthly?:number;risk?:boolean;keepBudget?:boolean;review?:boolean;requests:number;assist:boolean;workspace:boolean;modelRevision:number;processorKey?:string}
 |{type:'endContinuity'}
 |{type:'memory';key:string;action:'correct'|'stop'|'restore'|'delete';qualification:string;relearn?:'block'|'allow'}
 |({type:'checks'}&CheckOptions)
 |{type:'declineFormal';origin:import('./knowledge-contracts.ts').Outcome}
 |{type:'experience';origin:import('./knowledge-contracts.ts').Outcome;text:string;ignored:boolean}
 |{type:'note';task:string;text:string}
 |{type:'limit';key:string;limit:Limit}
 |{type:'tips'|'auto'|'discovery';value:boolean}
 |{type:'pause'|'resume'|'revoke'}
 |{type:'grant';grant:Grant;operation:string;range:string;modelRevision:number};
export interface Usage {
 read?:{key:string;digest:string;start:number;end:number;level:Source['level']};
 interaction?:{request:number;limit:number;reserved:number;tokens?:TokenParts;
  accounting?:'receipts-v1'|'gross';settled?:number;held?:number};
 requestId?:string;
 retained?:{start:number;end:number}[];priorCharacters?:number;background?:string[];adoption?:'unchanged'|'edited'|'preexisting';
 at:string;object:string;operation:string;recipient:string;purpose:string;
 grantId?:string;exception?:boolean;sources?:string[];epoch?:number;processor?:string;state:'正式引用保存'|'交接已登记发送'|'准备交接'|'本人稿采用'|'本机检索'|'提交待核对'|'确认接收'|'服务返回错误'|'权限变更';
 passages:string[];
}
export type DecisionHelp={omitted:boolean;impact:number;evidence:string;version:number;key:string;title:string;method:string;boundary:string};
export interface PolicyView extends Policy{
 localBusiness?:boolean;
 modelRevision?:number;processorKey?:string;
 valid:boolean;workspace:string;model:string;
 objects:{key:string;name:string;parent?:string;version?:number}[];
}
