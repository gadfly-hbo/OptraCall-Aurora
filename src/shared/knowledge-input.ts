import {KNOWLEDGE_CATEGORIES,KNOWLEDGE_BODY_BYTES} from './knowledge-contracts.ts';
import type {KnowledgeDraftSnapshot,KnowledgeWriteInput,KnowledgeQuery} from './knowledge-contracts.ts';
import {canonicalJson} from './canonical-json.ts';
import {parseStrictJson} from './json-input.ts';
export class KnowledgeInputError extends Error {constructor(){super('Invalid knowledge input');}}
const bad=():never=>{throw new KnowledgeInputError();};
export function knowledgeObject(x:unknown):x is Record<string,unknown>{return x!==null&&typeof x==='object'&&!Array.isArray(x);}
function keys(x:unknown,allowed:readonly string[]):asserts x is Record<string,unknown>{if(!knowledgeObject(x)||Object.keys(x).length!==allowed.length||Object.keys(x).some(k=>!allowed.includes(k)))bad();}
export function knowledgeId(x:unknown):x is string{return typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(x);}
export function knowledgeInteger(x:unknown,min=0):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=min;}
function string(x:unknown,max:number,required=false):string{if(typeof x!=='string'||x.length>max||/[\uD800-\uDFFF]/u.test(x)||required&&!x.trim())bad();return x as string;}
function nullable(x:unknown,max:number):string|null{return x===null?null:string(x,max,true);}
export function parseKnowledgeName(value:unknown):string{return string(value,200,true).trim();}
function date(x:unknown):string|null{if(x===null)return null;const s=string(x,10,true);if(!/^\d{4}-\d{2}-\d{2}$/u.test(s)||!Number.isFinite(Date.parse(s+'T00:00:00Z'))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)bad();return s;}
export function parseKnowledgeSnapshot(value:unknown):KnowledgeDraftSnapshot{
 keys(value,['name','body','category','summary','owner','tags','scope','conditions','validFrom','validUntil','source','externalConfirmation','semantics','originals']);
 const name=parseKnowledgeName(value.name),body=string(value.body,KNOWLEDGE_BODY_BYTES,true);if(new TextEncoder().encode(body).byteLength>KNOWLEDGE_BODY_BYTES)bad();
 if(!KNOWLEDGE_CATEGORIES.includes(value.category as never))bad();
 if(!Array.isArray(value.tags)||value.tags.length>64)bad();const tags=(value.tags as unknown[]).map(x=>string(x,100,true).trim());if(new Set(tags).size!==tags.length)bad();
 if(!Array.isArray(value.originals)||value.originals.length>64||!value.originals.every(knowledgeId)||new Set(value.originals).size!==value.originals.length)bad();
 keys(value.externalConfirmation,['by','at']);keys(value.semantics,['concepts','aliases','entities','mappings','relations','note','rawJson']);
 const semantic=value.semantics,rawJson=nullable(semantic.rawJson,262144);if(rawJson!==null){try{canonicalJson(parseStrictJson(new TextEncoder().encode(rawJson)));}catch{bad();}}
 const validFrom=date(value.validFrom),validUntil=date(value.validUntil);if(validFrom&&validUntil&&validFrom>validUntil)bad();
 return {name,body,category:value.category as KnowledgeDraftSnapshot['category'],summary:string(value.summary,20000),owner:nullable(value.owner,200),tags,scope:string(value.scope,20000),conditions:string(value.conditions,20000),validFrom,validUntil,source:string(value.source,20000),externalConfirmation:{by:nullable(value.externalConfirmation.by,200),at:nullable(value.externalConfirmation.at,200)},semantics:{concepts:string(semantic.concepts,20000),aliases:string(semantic.aliases,20000),entities:string(semantic.entities,20000),mappings:string(semantic.mappings,20000),relations:string(semantic.relations,20000),note:string(semantic.note,20000),rawJson},originals:[...value.originals as string[]]};
}
export function parseKnowledgeWrite(value:unknown):KnowledgeWriteInput{
 keys(value,['workspaceId','operationId','id','expectedRevision','expectedVersion','baseVersion','snapshot','reason']);
 if(!knowledgeId(value.workspaceId)||!knowledgeId(value.operationId)||!knowledgeId(value.id)||!knowledgeInteger(value.expectedRevision)||!knowledgeInteger(value.expectedVersion)||!knowledgeInteger(value.baseVersion)||value.expectedRevision===Number.MAX_SAFE_INTEGER||value.expectedVersion===Number.MAX_SAFE_INTEGER)bad();
 const expectedRevision=value.expectedRevision as number,expectedVersion=value.expectedVersion as number,baseVersion=value.baseVersion as number;
 if(expectedVersion===0?(expectedRevision!==0||baseVersion!==0):(expectedRevision<1||baseVersion<1||baseVersion>expectedVersion))bad();
 return {workspaceId:value.workspaceId as string,operationId:value.operationId as string,id:value.id as string,expectedRevision:value.expectedRevision as number,expectedVersion:value.expectedVersion as number,baseVersion:value.baseVersion as number,snapshot:parseKnowledgeSnapshot(value.snapshot),reason:string(value.reason,5000)};
}
export function parseKnowledgeQuery(value:Partial<KnowledgeQuery>={}):KnowledgeQuery{
 if(!knowledgeObject(value)||Object.keys(value).some(k=>!['q','category','tag','owner','body','offset','limit'].includes(k)))bad();
 const q=string(value.q??'',200).trim(),category=string(value.category??'',100),tag=string(value.tag??'',100).trim(),owner=string(value.owner??'',200).trim(),body=value.body??false,offset=value.offset??0,limit=value.limit??50;
 if(category&&!KNOWLEDGE_CATEGORIES.includes(category as never)||typeof body!=='boolean'||!knowledgeInteger(offset)||!knowledgeInteger(limit,1)||limit>100||offset>1000000)bad();
 return {q,category,tag,owner,body,offset,limit};
}
