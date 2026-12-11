import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {MIMEType} from 'node:util';
import {Ajv2020} from 'ajv/dist/2020.js';
import formatsModule from 'ajv-formats';
import type {AnySchemaObject,ErrorObject} from 'ajv/dist/2020.js';
import {canonicalJson} from '../shared/canonical-json.ts';
import {parseStrictJson} from '../shared/json-input.ts';
import {KNOWLEDGE_DELIVERY_LIMITS as limits,KNOWLEDGE_DELIVERY_CATEGORY_CODES} from '../shared/knowledge-delivery-contracts.ts';
import type {KnowledgeContractIssue,KnowledgeContractIssueCode,KnowledgeDeliveryHeader,KnowledgeDeliveryItem,KnowledgeDeliveryItemInspection,KnowledgeDeliveryInspection,KnowledgeDeliveryFile,DeclaredTime,DeclaredValidity,KnowledgeSemanticDeclaration,KnowledgeSemanticInspection,KnowledgeSemanticReference,KnowledgeSemanticSourceRef} from '../shared/knowledge-delivery-contracts.ts';
const addFormats=formatsModule.default;
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const digest=(x:string)=>createHash('sha256').update(x,'utf8').digest('hex');
const issue=(code:KnowledgeContractIssueCode,path:string,scope:KnowledgeContractIssue['scope']='manifest',severity:KnowledgeContractIssue['severity']='error'):KnowledgeContractIssue=>({code,path:Array.from(path).slice(0,1000).join(''),scope,severity});
/** Only these product-owned files are schemas. Input URIs are never loaded. */
function schema(name:'manifest.schema.json'|'semantics.schema.json'|'compatibility.json'):AnySchemaObject{const value=parseStrictJson(readFileSync(new URL('../../contracts/knowledge-delivery/0.1.0/'+name,import.meta.url)));if(!record(value))throw Error('Invalid bundled knowledge schema');canonicalJson(value);return value;}
const ajv=new Ajv2020({strict:true,allErrors:true,ownProperties:true,coerceTypes:false,useDefaults:false,removeAdditional:false,logger:false});
addFormats(ajv,{mode:'full'});
const manifestSchema=schema('manifest.schema.json'),semanticSchema=schema('semantics.schema.json'),compatibility=schema('compatibility.json');
if(!Array.isArray(compatibility.manifest)||!Array.isArray(compatibility.semantics))throw Error('Invalid bundled knowledge compatibility');
const supportedManifest=(x:Record<string,unknown>)=>compatibility.manifest.some((r:Record<string,unknown>)=>x.contract_id===r.contract_id&&x.contract_version===r.contract_version&&x.schema_id===r.schema_id);
const validDate=ajv.compile({type:'string',format:'date'}),validInstant=ajv.compile(manifestSchema.properties.created_at),validManifest=ajv.compile(manifestSchema),validSemantics=ajv.compile(semanticSchema),validItem=ajv.getSchema('urn:knowledge-delivery:manifest:0.1#/$defs/item')!;
const baseChecks=()=>({payload:'not_checked' as const,dependencies:'not_checked' as const,source:'unverified' as const,knowledge:'not_requested' as const,semantics:'not_requested' as const});
function decode(bytes:Uint8Array,max:number):{value:unknown;canonical:string}|{error:KnowledgeContractIssue}{
 if(!(bytes instanceof Uint8Array))return {error:issue('INVALID_JSON','')};if(bytes.byteLength>max)return {error:issue('LIMIT_EXCEEDED','')};
 try{const value=parseStrictJson(bytes),canonical=canonicalJson(value);return {value,canonical};}catch(e){return {error:issue(e instanceof Error&&e.message==='JSON structure limit'?'LIMIT_EXCEEDED':'INVALID_JSON','')};}
}
function schemaIssues(errors:ErrorObject[]|null|undefined,scope:KnowledgeContractIssue['scope']='manifest'){return (errors??[]).map(e=>issue(['maxItems','maxLength','maximum'].includes(e.keyword)?'LIMIT_EXCEEDED':'SCHEMA_INVALID',e.instancePath,scope));}
export function knowledgeDeliveryItemFingerprint(item:KnowledgeDeliveryItem):string{return digest(canonicalJson({namespace:item.namespace,item_id:item.item_id,item_version:item.item_version,snapshot:item.snapshot}));}
export function knowledgeDeliveryManifestDigest(value:unknown):string{return digest(canonicalJson(value));}
/** Portable identity only; never changes a path or uses it as an output location. */
export function knowledgeDeliveryPathKey(path:string):string|null{
 if(typeof path!=='string'||!path||path.length>1000||/[\\:\u0000-\u001f\u007f]/u.test(path))return null;const parts=path.split('/');if(parts.some(p=>!p||p==='.'||p==='..'||p!==p.trim()||p.endsWith('.')))return null;
 const key=path.normalize('NFC').toLowerCase();return key==='manifest.json'?null:key;
}
function realDate(value:string){return validDate(value);}
export function knowledgeDeliveryInstant(value:string){return validInstant(value);}
function declaredTime(t:DeclaredTime){return t.precision==='date'?realDate(t.value):knowledgeDeliveryInstant(t.value);}
/** Compare declared known offsets without trimming fractional precision or
 * assigning a timezone to a date. Unknown offset/leap qualifications stay data. */
function compareInstants(a:string,b:string):number|null{
 function parts(t:string){if(t.endsWith('-00:00')||/[Tt]\d{2}:\d{2}:60/u.test(t))return null;const m=/^(.*[Tt]\d{2}:\d{2}:\d{2})(?:\.(\d+))?([Zz]|[+-]\d{2}:\d{2})$/u.exec(t);if(!m)return null;const base=Date.parse(m[1]!+m[3]!);return Number.isFinite(base)?{base,fraction:m[2]??''}:null;}
 const x=parts(a),y=parts(b);if(!x||!y)return null;if(x.base!==y.base)return x.base>y.base?1:-1;const width=Math.max(x.fraction.length,y.fraction.length),left=x.fraction.padEnd(width,'0'),right=y.fraction.padEnd(width,'0');return left===right?0:left>right?1:-1;
}
function validityIssues(v:DeclaredValidity|undefined,path:string,scope:KnowledgeContractIssue['scope']){const out:KnowledgeContractIssue[]=[];if(!v)return out;for(const key of ['start','end'] as const)if(v[key]&&!declaredTime(v[key]!))out.push(issue('INVALID_TIME',path+'/'+key,scope));if(!out.length&&v.start&&v.end&&v.start.precision===v.end.precision){if(v.start.precision==='date'&&v.start.value>v.end.value)out.push(issue('INVALID_TIME',path,scope));if(v.start.precision==='instant'){const order=compareInstants(v.start.value,v.end.value);if(order!==null&&order>0)out.push(issue('INVALID_TIME',path,scope));}}return out;}
/** Standard parsers are used only for comparison/validation, never rewriting
 * the raw declaration or requesting a URL. Schema rejects ignored junk. */
function mediaEssence(raw:string):string|null{try{return new MIMEType(raw).essence;}catch{return null;}}
function validSourceUrl(raw:string):boolean{try{const url=new URL(raw);return (url.protocol==='http:'||url.protocol==='https:')&&url.hostname.length>0;}catch{return false;}}
function inventory(files:KnowledgeDeliveryFile[]){const out:KnowledgeContractIssue[]=[],seen=new Set<string>();let total=0;files.forEach((f,i)=>{if(mediaEssence(f.media_type)===null)out.push(issue('SCHEMA_INVALID',`/files/${i}/media_type`));const key=knowledgeDeliveryPathKey(f.path);if(key===null)out.push(issue('INVALID_PATH',`/files/${i}/path`));else if(seen.has(key))out.push(issue('INVENTORY_CONFLICT',`/files/${i}/path`));else seen.add(key);total+=f.size_bytes;});if(total>limits.expandedBytes)out.push(issue('LIMIT_EXCEEDED','/files'));return out;}
const supportedSemantics=(r:KnowledgeSemanticReference)=>compatibility.semantics.some((v:Record<string,unknown>)=>r.schema_id===v.schema_id&&r.schema_version===v.schema_version);
function inspectItem(item:KnowledgeDeliveryItem,index:number,byDigest:ReadonlyMap<string,readonly KnowledgeDeliveryFile[]>):KnowledgeDeliveryItemInspection{
 const path=`/items/${index}`,issues:KnowledgeContractIssue[]=[],fingerprint=knowledgeDeliveryItemFingerprint(item),s=item.snapshot;
 function file(sha:string,p:string,scope:KnowledgeContractIssue['scope'],mime?:string){const rows=byDigest.get(sha);if(!rows)issues.push(issue('MISSING_DECLARED_FILE',p,scope));else if(mime&&!rows.some(f=>mediaEssence(f.media_type)===mime))issues.push(issue('MEDIA_TYPE_MISMATCH',p,scope));}
 file(s.body.sha256,path+'/snapshot/body','body',s.body.media_type);if(item.declared_fingerprint!==undefined&&item.declared_fingerprint!==fingerprint)issues.push(issue('FINGERPRINT_MISMATCH',path+'/declared_fingerprint','body'));
 issues.push(...validityIssues(s.applicability?.validity,path+'/snapshot/applicability/validity','body'));if(s.external_confirmation?.at&&!declaredTime(s.external_confirmation.at))issues.push(issue('INVALID_TIME',path+'/snapshot/external_confirmation/at','body'));
 const sourceIds=new Set<string>();s.sources?.forEach((source,n)=>{const p=path+`/snapshot/sources/${n}`;if(sourceIds.has(source.source_id))issues.push(issue('SOURCE_ID_CONFLICT',p+'/source_id','body'));sourceIds.add(source.source_id);if(source.url!==undefined&&!validSourceUrl(source.url))issues.push(issue('INVALID_URL',p+'/url','body'));if(source.sha256&&!byDigest.has(source.sha256))issues.push(issue('MISSING_DECLARED_FILE',p+'/sha256','body','warning'));if(source.location?.pdf_page!==undefined&&source.location.pdf_end_page!==undefined&&source.location.pdf_end_page<source.location.pdf_page)issues.push(issue('INVALID_LOCATION',p+'/location','body'));});
 const dependencies=new Map<string,string>();s.dependencies?.forEach((d,n)=>{const p=path+`/snapshot/dependencies/${n}`,key=canonicalJson([d.namespace.toLowerCase(),d.item_id,d.item_version,d.required_for]),raw=canonicalJson(d);if(dependencies.has(key)&&dependencies.get(key)!==raw)issues.push(issue('DEPENDENCY_CONFLICT',p,d.required_for));dependencies.set(key,raw);if(d.strength==='required'&&!d.scope)issues.push(issue('DEPENDENCY_SCOPE_UNKNOWN',p,d.required_for));});
 const semantics=(s.semantics??[]).map((reference,n)=>{file(reference.sha256,path+`/snapshot/semantics/${n}`,'semantics');const state=supportedSemantics(reference)?'not_requested' as const:'unsupported' as const;if(state==='unsupported')issues.push(issue('UNSUPPORTED_SEMANTICS',path+`/snapshot/semantics/${n}`,'semantics','warning'));return {reference,state};});
 s.verification?.forEach((v,n)=>file(v.sha256,path+`/snapshot/verification/${n}`,'verification'));
 const known=s.category!==undefined&&(KNOWLEDGE_DELIVERY_CATEGORY_CODES as readonly string[]).includes(s.category);if(s.category!==undefined&&!known)issues.push(issue('UNMAPPED_CATEGORY',path+'/snapshot/category','body','warning'));
 return {index,state:issues.some(i=>i.severity==='error'&&i.scope==='body')?'blocked':'valid',item,fingerprint,category:{state:s.category===undefined?'not_provided':known?'known':'unmapped',value:s.category??null},semantics,issues};
}
export function inspectKnowledgeDelivery(bytes:Uint8Array):KnowledgeDeliveryInspection{
 const out:KnowledgeDeliveryInspection={contract:'aurora.knowledge-delivery-inspection/1',structure:'invalid',header:null,manifestDigest:null,items:[],issues:[],checks:baseChecks()},decoded=decode(bytes,limits.manifestBytes);if('error'in decoded){out.issues=[decoded.error];return out;}const x=decoded.value;out.manifestDigest=digest(decoded.canonical);
 if(record(x)&&['contract_id','contract_version','schema_id'].every(k=>typeof x[k]==='string')&&!supportedManifest(x)){out.structure='unsupported';out.issues=[issue('UNSUPPORTED_CONTRACT','')];return out;}
 validManifest(x);const errors=[...(validManifest.errors??[])],global=errors.filter(e=>!/^\/items\/\d+(?:\/|$)/u.test(e.instancePath));if(global.length){out.issues=schemaIssues(global).slice(0,100);return out;}if(!record(x)||!Array.isArray(x.items))return out;
 const {items,...header}=x;out.header=header as unknown as KnowledgeDeliveryHeader;out.issues=inventory(out.header.files);if(out.header.created_at&&!knowledgeDeliveryInstant(out.header.created_at))out.issues.push(issue('INVALID_TIME','/created_at'));if(out.issues.some(i=>i.severity==='error')){out.header=null;return out;}
 const byDigest=new Map<string,KnowledgeDeliveryFile[]>();for(const file of out.header.files){const rows=byDigest.get(file.sha256);if(rows)rows.push(file);else byDigest.set(file.sha256,[file]);}
 out.items=items.map((raw,index)=>validItem(raw)?inspectItem(raw as KnowledgeDeliveryItem,index,byDigest):{index,state:'invalid',item:null,fingerprint:null,category:{state:'not_provided',value:null},semantics:[],issues:schemaIssues(validItem.errors,'body').map(i=>({...i,path:`/items/${index}`+i.path})).slice(0,100)});
 const seen=new Map<string,number>();for(const row of out.items){if(!row.item)continue;const key=canonicalJson([row.item.namespace.toLowerCase(),row.item.item_id,row.item.item_version]),prior=seen.get(key);if(prior!==undefined){for(const i of [prior,row.index]){out.items[i]!.state='blocked';out.items[i]!.issues.push(issue('ITEM_IDENTITY_CONFLICT',`/items/${i}`,'body'));}}else seen.set(key,row.index);}
 out.structure=out.items.some(i=>i.state!=='valid')?'partial':'valid';return out;
}
/** Structure only, never Semantica activation or enterprise confirmation. */
export function inspectKnowledgeSemantics(bytes:Uint8Array,context?:{sourceIds:readonly string[]}):KnowledgeSemanticInspection{
 const out:KnowledgeSemanticInspection={contract:'aurora.knowledge-semantics-inspection/1',structure:'invalid',declaration:null,declarationDigest:null,issues:[],activation:'not_requested',source:'unverified'},decoded=decode(bytes,limits.semanticBytes);if('error'in decoded){out.issues=[{...decoded.error,scope:'semantics'}];return out;}const x=decoded.value;out.declarationDigest=digest(decoded.canonical);
 if(record(x)&&typeof x.schema_id==='string'&&typeof x.schema_version==='string'&&!compatibility.semantics.some((v:Record<string,unknown>)=>x.schema_id===v.schema_id&&x.schema_version===v.schema_version)){out.structure='unsupported';out.issues=[issue('UNSUPPORTED_SEMANTICS','','semantics')];return out;}
 if(!validSemantics(x)){out.issues=schemaIssues(validSemantics.errors,'semantics').slice(0,100);return out;}const d=x as KnowledgeSemanticDeclaration,ids=new Set<string>(),statements=new Set<string>();out.declaration=d;
 function sources(refs:KnowledgeSemanticSourceRef[]|undefined,path:string){if(!refs?.length)out.issues.push(issue('SEMANTIC_SOURCE_UNKNOWN',path,'semantics','warning'));for(const [i,r]of(refs??[]).entries()){if(typeof r==='string'){if(!context||!context.sourceIds.includes(r))out.issues.push(issue('SEMANTIC_SOURCE_UNKNOWN',path+'/'+i,'semantics','warning'));}else out.issues.push(issue('EXTERNAL_REFERENCE_UNCHECKED',path+'/'+i,'semantics','warning'));}}
 for(const [i,o]of(d.objects??[]).entries()){if(ids.has(o.id))out.issues.push(issue('SEMANTIC_ID_CONFLICT',`/objects/${i}/id`,'semantics'));ids.add(o.id);out.issues.push(...validityIssues(o.validity,`/objects/${i}/validity`,'semantics'));sources(o.source_refs,`/objects/${i}/source_refs`);}
 for(const [i,s]of(d.statements??[]).entries()){if(statements.has(s.statement_id))out.issues.push(issue('SEMANTIC_ID_CONFLICT',`/statements/${i}/statement_id`,'semantics'));statements.add(s.statement_id);for(const key of ['subject','object'] as const){const r=s[key];if('id'in r&&!ids.has(r.id))out.issues.push(issue('SEMANTIC_REFERENCE_UNKNOWN',`/statements/${i}/${key}`,'semantics'));if('external'in r)out.issues.push(issue('EXTERNAL_REFERENCE_UNCHECKED',`/statements/${i}/${key}`,'semantics','warning'));}out.issues.push(...validityIssues(s.validity,`/statements/${i}/validity`,'semantics'));sources(s.source_refs,`/statements/${i}/source_refs`);}
 out.structure=out.issues.some(i=>i.severity==='error')?'invalid':'valid';return out;
}
