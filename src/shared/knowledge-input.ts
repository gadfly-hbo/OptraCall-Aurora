import type {MaterialSelection} from './material-contracts.ts';
import {parseMaterialSelection} from './material-input.ts';
import {PROVISION_FILTERS,KNOWLEDGE_CATEGORIES,KNOWLEDGE_BODY_BYTES} from './knowledge-contracts.ts';
import type {KnowledgeDraftSnapshot,KnowledgeWriteInput,KnowledgeQuery} from './knowledge-contracts.ts';
import type {KnowledgeSourceRef,KnowledgeSourceQuery} from './knowledge-source-contracts.ts';
import {canonicalJson} from './canonical-json.ts';
import {parseStrictJson} from './json-input.ts';
export class KnowledgeInputError extends Error {constructor(){super('Invalid knowledge input');}}
function bad():never{throw new KnowledgeInputError();}
export function knowledgeObject(x:unknown):x is Record<string,unknown>{return x!==null&&typeof x==='object'&&!Array.isArray(x);}
function keys(x:unknown,allowed:readonly string[]):asserts x is Record<string,unknown>{if(!knowledgeObject(x)||Object.keys(x).length!==allowed.length||Object.keys(x).some(k=>!allowed.includes(k)))bad();}
export function knowledgeId(x:unknown):x is string{return typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(x);}
export function knowledgeInteger(x:unknown,min=0):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=min;}
function string(x:unknown,max:number,required=false):string{if(typeof x!=='string'||x.length>max||/[\uD800-\uDFFF]/u.test(x)||required&&!x.trim())bad();return x as string;}
function nullable(x:unknown,max:number):string|null{return x===null?null:string(x,max,true);}
/** JSON Schema and imported human text count Unicode scalar values, not UTF-16 units. */
export const knowledgeTextLength=(value:string)=>Array.from(value).length;
function scalarString(value:unknown,max:number,required=false):string{const text=string(value,max*2,required);if(knowledgeTextLength(text)>max)bad();return text;}
export function parseKnowledgeName(value:unknown):string{return scalarString(value,200,true).trim();}
function date(x:unknown):string|null{if(x===null)return null;const s=string(x,10,true);if(!/^\d{4}-\d{2}-\d{2}$/u.test(s)||!Number.isFinite(Date.parse(s+'T00:00:00Z'))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)bad();return s;}
export function parseKnowledgeSnapshot(value:unknown):KnowledgeDraftSnapshot{
 keys(value,[...(knowledgeObject(value)&&Object.hasOwn(value,'outcomes')?['outcomes']:[]),'name','body','category','summary','owner','tags','scope','conditions','validFrom','validUntil','source','externalConfirmation','semantics','originals',...(knowledgeObject(value)&&Object.hasOwn(value,'sources')?['sources']:[]),...(knowledgeObject(value)&&Object.hasOwn(value,'materials')?['materials']:[])]);
 const outcomes:NonNullable<KnowledgeDraftSnapshot['outcomes']>=[];
 if('outcomes' in value){
  if(!Array.isArray(value.outcomes)||!value.outcomes.length||value.outcomes.length>64)bad();
  for(const x of value.outcomes as unknown[]){
   keys(x,['kind','taskId','record','version']);
   if(x.kind!=='delivery'&&x.kind!=='self'||!knowledgeId(x.taskId)||!knowledgeId(x.record)||!knowledgeInteger(x.version,1))bad();
   outcomes.push({kind:x.kind,taskId:x.taskId,record:x.record,version:x.version});
  }
  if(new Set(outcomes.map(canonicalJson)).size!==outcomes.length)bad();
 }
 let materials:MaterialSelection[]|undefined;if(Object.hasOwn(value,'materials')){if(!Array.isArray(value.materials)||value.materials.length>64)bad();materials=(value.materials as unknown[]).map(parseMaterialSelection);if(new Set(materials.map(canonicalJson)).size!==materials.length)bad();}
 const sources=value.sources===undefined?undefined:parseKnowledgeSources(value.sources);
 const name=parseKnowledgeName(value.name),body=string(value.body,KNOWLEDGE_BODY_BYTES,true);if(new TextEncoder().encode(body).byteLength>KNOWLEDGE_BODY_BYTES)bad();
 if(!KNOWLEDGE_CATEGORIES.includes(value.category as never))bad();
 if(!Array.isArray(value.tags)||value.tags.length>64)bad();const tags=(value.tags as unknown[]).map(x=>scalarString(x,100,true).trim());if(new Set(tags).size!==tags.length)bad();
 if(!Array.isArray(value.originals)||value.originals.length>64||!value.originals.every(knowledgeId)||new Set(value.originals).size!==value.originals.length)bad();
 keys(value.externalConfirmation,['by','at']);keys(value.semantics,['concepts','aliases','entities','mappings','relations','note','rawJson']);
 const semantic=value.semantics,rawJson=nullable(semantic.rawJson,262144);if(rawJson!==null){try{canonicalJson(parseStrictJson(new TextEncoder().encode(rawJson)));}catch{bad();}}
 const validFrom=date(value.validFrom),validUntil=date(value.validUntil);if(validFrom&&validUntil&&validFrom>validUntil)bad();
 return {...(outcomes.length?{outcomes}:{}),name,body,category:value.category as KnowledgeDraftSnapshot['category'],summary:scalarString(value.summary,20000),owner:nullable(value.owner,200),tags,scope:scalarString(value.scope,20000),conditions:scalarString(value.conditions,20000),validFrom,validUntil,source:string(value.source,20000),externalConfirmation:{by:value.externalConfirmation.by===null?null:scalarString(value.externalConfirmation.by,2000,true),at:nullable(value.externalConfirmation.at,200)},semantics:{concepts:string(semantic.concepts,20000),aliases:string(semantic.aliases,20000),entities:string(semantic.entities,20000),mappings:string(semantic.mappings,20000),relations:string(semantic.relations,20000),note:string(semantic.note,20000),rawJson},originals:[...value.originals as string[]],...(sources?.length?{sources}:{}),...(materials!==undefined?{materials}:{})};
}
export function parseKnowledgeWrite(value:unknown):KnowledgeWriteInput{
 keys(value,['workspaceId','operationId','id','expectedRevision','expectedVersion','baseVersion','snapshot','reason']);
 if(!knowledgeId(value.workspaceId)||!knowledgeId(value.operationId)||!knowledgeId(value.id)||!knowledgeInteger(value.expectedRevision)||!knowledgeInteger(value.expectedVersion)||!knowledgeInteger(value.baseVersion)||value.expectedRevision===Number.MAX_SAFE_INTEGER||value.expectedVersion===Number.MAX_SAFE_INTEGER)bad();
 const expectedRevision=value.expectedRevision as number,expectedVersion=value.expectedVersion as number,baseVersion=value.baseVersion as number;
 if(expectedVersion===0?(expectedRevision!==0||baseVersion!==0):(expectedRevision<1||baseVersion<1||baseVersion>expectedVersion))bad();
 return {workspaceId:value.workspaceId as string,operationId:value.operationId as string,id:value.id as string,expectedRevision:value.expectedRevision as number,expectedVersion:value.expectedVersion as number,baseVersion:value.baseVersion as number,snapshot:parseKnowledgeSnapshot(value.snapshot),reason:string(value.reason,5000)};
}
export function parseKnowledgeQuery(value:Partial<KnowledgeQuery>={}):KnowledgeQuery{
 if(!knowledgeObject(value)||Object.keys(value).some(k=>!['q','category','tag','owner','body','offset','limit','archive','sort','provision','extended'].includes(k)))bad();
 const q=string(value.q??'',200).trim(),category=string(value.category??'',100),tag=scalarString(value.tag??'',100).trim(),owner=string(value.owner??'',200).trim(),body=value.body??false,offset=value.offset??0,limit=value.limit??50;
 if(category&&!KNOWLEDGE_CATEGORIES.includes(category as never)||typeof body!=='boolean'||!knowledgeInteger(offset)||!knowledgeInteger(limit,1)||limit>100||offset>1000000)bad();
 const archive=value.archive??'active',sort=value.sort??'recent';if(!['active','archived','all'].includes(archive)||!['recent','name'].includes(sort))bad();
 if(value.provision!==undefined&&!PROVISION_FILTERS.includes(value.provision))bad();
 if(value.extended!==undefined&&value.extended!==true)bad();
 return {q,category,tag,owner,body,offset,limit,archive,sort,...(value.extended?{extended:true as const}:{}),...(value.provision?{provision:value.provision}:{})};
}
export function parseKnowledgeSourceRef(value:unknown):KnowledgeSourceRef{
 if(!knowledgeObject(value))return bad();
 if(value.kind==='knowledge'||value.kind==='package'){
  keys(value,['kind','workspaceId','id','version','fingerprint']);
  if(!knowledgeId(value.workspaceId)||!knowledgeId(value.id)||!knowledgeInteger(value.version,1)||typeof value.fingerprint!=='string'||!/^[a-f0-9]{64}$/u.test(value.fingerprint))bad();
 }else if(value.kind==='delivery'){
  keys(value,['kind','workspaceId','taskId','deliveryId','version','materialId','contentId','receiptId']);
  if(!['workspaceId','taskId','deliveryId','materialId','contentId'].every(k=>knowledgeId(value[k]))||!knowledgeInteger(value.version,1)||value.receiptId!==null&&!knowledgeId(value.receiptId))bad();
 }else bad();
 return structuredClone(value) as unknown as KnowledgeSourceRef;
}
export function parseKnowledgeSources(value:unknown):KnowledgeSourceRef[]{
 if(!Array.isArray(value)||value.length>64)bad();
 const refs=(value as unknown[]).map(parseKnowledgeSourceRef);
 if(new Set(refs.map(canonicalJson)).size!==refs.length)bad();
 return refs;
}
export function parseKnowledgeSourceQuery(value:Partial<KnowledgeSourceQuery>={}):KnowledgeSourceQuery{
 if(!knowledgeObject(value)||Object.keys(value).some(k=>!['kind','q','offset','limit'].includes(k)))bad();
 const kind=value.kind??'knowledge',q=string(value.q??'',200).trim(),offset=value.offset??0,limit=value.limit??50;
 if(!['knowledge','delivery'].includes(kind)||!knowledgeInteger(offset)||offset>1000000||!knowledgeInteger(limit,1)||limit>100)bad();
 return {kind,q,offset,limit};
}
