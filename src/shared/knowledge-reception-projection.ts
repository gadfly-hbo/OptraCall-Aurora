import {knowledgeTextLength} from './knowledge-input.ts';
import {emptyKnowledgeSnapshot} from './knowledge-contracts.ts';
import type {KnowledgeDraftSnapshot} from './knowledge-contracts.ts';
import type {KnowledgeDeliveryItem} from './knowledge-delivery-contracts.ts';
import type {KnowledgeReceptionSelection} from './knowledge-reception-contracts.ts';

export function receptionScope(scope:KnowledgeReceptionSelection['scope'],semantics:boolean,verification:boolean){
 return scope==='body'?['body','exact_source']:['body','declared_metadata','exact_source',
  ...(semantics?['declared_semantics']:[]),...(verification?['declared_verification']:[])];
}
const category:Record<string,KnowledgeDraftSnapshot['category']>={business_context:'业务背景',
metric_definition:'指标口径',
business_rule:'业务规则',
strategy:'战略方案',
experience:'历史经验',
data_description:'数据说明',
method:'方法知识'};
export function projectKnowledgeDelivery(item:KnowledgeDeliveryItem,body:string):KnowledgeDraftSnapshot{
const x=item.snapshot,s=emptyKnowledgeSnapshot();
return {...s,
name:x.name,
body,
category:Object.hasOwn(category,x.category??'')?category[x.category??'']!:'未分类',
summary:x.summary??'',
tags:[...new Set((x.tags??[]).map(t=>t.trim()))],
scope:x.applicability?.scope??'',
conditions:knowledgeTextLength((x.applicability?.conditions??[]).join('\n'))<=20000?(x.applicability?.conditions??[]).join('\n'):'',
validFrom:x.applicability?.validity?.start?.precision==='date'?x.applicability.validity.start.value:null,
validUntil:x.applicability?.validity?.end?.precision==='date'?x.applicability.validity.end.value:null,
externalConfirmation:{by:x.external_confirmation?.by??null,
at:x.external_confirmation?.at?.value??null}};
}
