import type {KnowledgeReceptionInput,KnowledgeReceptionSelection} from './knowledge-reception-contracts.ts';
import {knowledgeObject as obj,knowledgeId as id,knowledgeInteger as integer,KnowledgeInputError,parseKnowledgeSnapshot} from './knowledge-input.ts';
import {parsePackageMaterialInput} from './knowledge-package-input.ts';
const bad=():never=>{
throw new KnowledgeInputError();
};
const hash=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x);
function keys(x:unknown,names:string[]):asserts x is Record<string,unknown>{
if(!obj(x)||Object.keys(x).length!==names.length||Object.keys(x).some(k=>!names.includes(k)))bad();
}
export function parseKnowledgeReception(value:unknown):KnowledgeReceptionInput{
 keys(value,['workspaceId','operationId','intent','material','originOperationId','items']);
if(!id(value.workspaceId)||!id(value.operationId)||value.intent!=='receive_knowledge'||value.originOperationId!==null&&!id(value.originOperationId)||!Array.isArray(value.items)||!value.items.length||value.items.length>2000)bad();
const material=parsePackageMaterialInput(value.material);
if(material.workspaceId!==value.workspaceId||material.operationId===value.operationId)bad();
 const items=(value.items as unknown[]).map(x=>{
keys(x,['index','external','action','id','baseline','scope','relation','snapshot','reason']);
if(!integer(x.index)||x.index>=2000||!['new','revise','derive'].includes(String(x.action))||!id(x.id)||!['body','body_declarations'].includes(String(x.scope))||!['original','adapted','derived'].includes(String(x.relation))||typeof x.reason!=='string'||x.reason.length>5000||/[\uD800-\uDFFF]/u.test(x.reason))bad();
if(x.external!==null){
keys(x.external,['namespace','item_id','item_version','fingerprint']);
if(typeof x.external.namespace!=='string'||!x.external.namespace||x.external.namespace.length>200||typeof x.external.item_id!=='string'||!/^([a-z0-9][a-z0-9._-]{0,127})$/u.test(x.external.item_id)||!integer(x.external.item_version,1)||!hash(x.external.fingerprint))bad();
}if(x.action==='revise'){
keys(x.baseline,['revision','version','fingerprint']);
if(!integer(x.baseline.revision,1)||!integer(x.baseline.version,1)||!hash(x.baseline.fingerprint))bad();
}else if(x.baseline!==null)bad();
if(x.action==='derive'&&x.relation!=='derived'||x.action!=='derive'&&x.relation==='derived')bad();
return {...x,
snapshot:x.snapshot===null?null:parseKnowledgeSnapshot(x.snapshot)} as unknown as KnowledgeReceptionSelection;
});
if(new Set(items.map(x=>x.index)).size!==items.length||new Set(items.map(x=>x.id)).size!==items.length)bad();
return structuredClone({...value,
material,
items}) as unknown as KnowledgeReceptionInput;
}
