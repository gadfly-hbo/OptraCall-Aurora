import type {KnowledgePackageInspection,PackageProblemCode} from '../shared/knowledge-package-contracts.ts';
import {createHash} from 'node:crypto';
import {MIMEType} from 'node:util';
import {parseDocument,isAlias,isMap,visit} from 'yaml';
export {PackageReaderError} from './knowledge-package-errors.ts';
import {inspectKnowledgeDelivery,inspectKnowledgeSemantics} from './knowledge-delivery-validation.ts';
import {readPackageTransport,checkPackageSignal} from './knowledge-package-transport.ts';
import type {PackageItemInspection,PackageProblem,PackageDependencyInspection} from '../shared/knowledge-package-contracts.ts';
import type {KnowledgeDeliveryDependency,ExternalKnowledgeRef} from '../shared/knowledge-delivery-contracts.ts';
export type PackageDirectoryEntry={path:string;kind:'file'|'directory'|'symlink'|'special';bytes:Uint8Array|AsyncIterable<Uint8Array>};
export type PackageReaderInput={kind:'zip';bytes:Uint8Array}|{kind:'directory';entries:AsyncIterable<PackageDirectoryEntry>};
export interface ReadKnowledgePackage {inspection:KnowledgePackageInspection;payloads:Map<string,Buffer>;manifestBytes:Buffer|null}
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const issue=(code:PackageProblemCode,path:string,scope:PackageProblem['scope'],severity:PackageProblem['severity']='error'):PackageProblem=>({code,path,scope,severity});
const identity=(r:ExternalKnowledgeRef)=>JSON.stringify([r.namespace.toLowerCase(),r.item_id,r.item_version]);
/** Iterate only the preview's Unicode scalars; avoid splitting a pair or
 * allocating an array for the complete permitted25MiB body. */
function bodyPreview(text:string){let preview='',count=0;for(const scalar of text){if(count++===2000)break;preview+=scalar;}return preview;}
/** Only explicit namespaced KC identity fields are interpreted; ordinary
 * business frontmatter/version_label stays inert. The YAML SDK is data-only. */
function frontmatter(text:string,item:ExternalKnowledgeRef):PackageProblemCode|null{
 if(!/^(?:\uFEFF)?---\r?\n/u.test(text))return null;
 const offset=text.indexOf('\n')+1,end=/^(?:---|\.\.\.)\s*\r?$/mu.exec(text.slice(offset));if(!end||end.index>65536)return 'FRONTMATTER_INVALID';
 try{
  const doc=parseDocument(text.slice(offset,offset+end.index),{schema:'core',version:'1.2',strict:true,uniqueKeys:true,merge:false,customTags:[],resolveKnownTags:false});let nodes=0,invalid=false;
  visit(doc,{Node(_key,node,path){if(++nodes>2000||path.length>32||isAlias(node)||node.tag&&!['tag:yaml.org,2002:map','tag:yaml.org,2002:seq','tag:yaml.org,2002:str','tag:yaml.org,2002:int','tag:yaml.org,2002:bool','tag:yaml.org,2002:null','tag:yaml.org,2002:float'].includes(node.tag))invalid=true;if(invalid)return visit.BREAK;}});
  if(invalid||doc.errors.length||doc.warnings.length||doc.contents&&!isMap(doc.contents))return 'FRONTMATTER_INVALID';
  const data=doc.toJS({maxAliasCount:0}) as Record<string,unknown>|null;if(!data)return null;
  const candidates:Record<string,unknown>[]=[data];
  for(const key of ['knowledge_delivery','knowledge-delivery']){if(!Object.hasOwn(data,key))continue;const kc=data[key];if(kc===null||typeof kc!=='object'||Array.isArray(kc))return 'FRONTMATTER_INVALID';candidates.push(kc as Record<string,unknown>);}
  for(const d of candidates){for(const k of ['namespace','item_id','item_version'] as const){const value=d[k];if(value!==undefined&&(k==='namespace'?typeof value!=='string'||value.toLowerCase()!==item[k].toLowerCase():value!==item[k]))return 'FRONTMATTER_CONFLICT';}}
  return null;
 }catch{return 'FRONTMATTER_INVALID';}
}
/** No extraction, business writes, external schemas or network access. */
export async function readKnowledgePackage(input:PackageReaderInput,options:{signal?:AbortSignal}={}):Promise<ReadKnowledgePackage>{
 const all=await readPackageTransport(input,options.signal),manifestBytes=all.get('manifest.json')??null;
 const out:KnowledgePackageInspection={contract:'aurora.knowledge-package-inspection/1',transport:input.kind,structure:'invalid',transportSha256:input.kind==='zip'?sha(input.bytes):null,manifestSha256:manifestBytes?sha(manifestBytes):null,declaration:null,files:[],undeclaredFiles:[],items:[],problems:[],checks:{payload:'checked',dependencies:'checked',source:'unverified',knowledge:'not_requested',semantics:'not_requested'}};
 const payloads=new Map<string,Buffer>();
 if(!manifestBytes){out.problems.push(issue('MANIFEST_MISSING','manifest.json','transport'));return {inspection:out,payloads,manifestBytes};}
 const declaration=inspectKnowledgeDelivery(manifestBytes);out.declaration=declaration;out.structure=declaration.structure;
 if(!declaration.header)return {inspection:out,payloads,manifestBytes};
 const declared=new Set(declaration.header.files.map(f=>f.path));out.undeclaredFiles=[...all.keys()].filter(p=>p!=='manifest.json'&&!declared.has(p));
 for(const f of declaration.header.files){checkPackageSignal(options.signal);const bytes=all.get(f.path),state=!bytes?'missing':bytes.byteLength!==f.size_bytes||sha(bytes)!==f.sha256?'mismatch':'verified';out.files.push({path:f.path,sha256:f.sha256,sizeBytes:f.size_bytes,mediaType:f.media_type,state});if(state==='verified')payloads.set(f.path,bytes!);}
 const byDigest=new Map<string,{path:string;bytes:Buffer}[]>();for(const f of out.files){if(f.state!=='verified')continue;const rows=byDigest.get(f.sha256)??[];rows.push({path:f.path,bytes:payloads.get(f.path)!});byDigest.set(f.sha256,rows);}
 for(const row of declaration.items){
  checkPackageSignal(options.signal);const problems:PackageProblem[]=row.issues.map(p=>({...p,scope:p.scope==='manifest'?'transport':p.scope})),item=row.item,s=item?.snapshot,result:PackageItemInspection={index:row.index,body:row.state==='valid'?'available':'blocked',bodyPreview:null,bodyCharacters:null,dependencies:[],semantics:[],sources:[],problems};out.items.push(result);if(!item||!s)continue;
  const body=byDigest.get(s.body.sha256)?.find(b=>new MIMEType(declaration.header!.files.find(f=>f.path===b.path)!.media_type).essence===s.body.media_type);
  if(!body){result.body='blocked';problems.push(issue('FILE_MISSING',`/items/${row.index}/body`,'body'));}
  else try{const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(body.bytes);result.bodyPreview=bodyPreview(text);result.bodyCharacters=text.length;const invalid=s.body.media_type==='text/markdown'?frontmatter(text,item):null;if(invalid){result.body='blocked';problems.push(issue(invalid,body.path,'body'));}}catch{result.body='blocked';problems.push(issue('BODY_UNREADABLE',body.path,'body'));}
  result.sources=(s.sources??[]).map(source=>({sourceId:source.source_id,representation:source.representation,material:source.sha256?byDigest.has(source.sha256)?'verified':'missing':'not_provided',rights:source.rights?.status??'unknown',trust:'unverified'}));
  for(const r of s.semantics??[]){const file=byDigest.get(r.sha256)?.[0],inspected=file?inspectKnowledgeSemantics(file.bytes,{sourceIds:(s.sources??[]).map(x=>x.source_id)}):null;
   const supported=row.semantics.find(x=>x.reference.sha256===r.sha256)?.state!=='unsupported';let state:'checked'|'blocked'|'unsupported'=!supported||inspected?.structure==='unsupported'?'unsupported':!inspected||inspected.structure!=='valid'?'blocked':'checked';
   if(inspected?.declaration&&(inspected.declaration.schema_id!==r.schema_id||inspected.declaration.schema_version!==r.schema_version)){state='blocked';problems.push(issue('SEMANTICS_INVALID',file!.path,'semantics'));}
   if(state==='blocked')problems.push(issue(file?'SEMANTICS_INVALID':'FILE_MISSING',file?.path??`/items/${row.index}/semantics`,'semantics'));result.semantics.push({sha256:r.sha256,state,inspection:inspected});
  }
  for(const [n,v]of(s.verification??[]).entries())if(!byDigest.has(v.sha256))problems.push(issue('FILE_MISSING',`/items/${row.index}/verification/${n}`,'verification'));
 }
 const table=new Map<string,number>();for(const r of declaration.items)if(r.item)table.set(identity(r.item),r.index);
 for(const row of declaration.items){if(!row.item)continue;const result=out.items[row.index]!;
  const dependencies:KnowledgeDeliveryDependency[]=[...(row.item.snapshot.dependencies??[]),...(row.item.snapshot.verification??[]).flatMap(v=>(v.dependencies??[]).map(d=>({...d,required_for:'verification' as const,strength:'required' as const,...(v.scope?{scope:v.scope}:{})})))];
  for(const d of dependencies){const index=table.get(identity(d)),target=index===undefined?null:declaration.items[index]!,checked=index===undefined?null:out.items[index]!;
   const state:PackageDependencyInspection['state']=index===undefined?'missing':d.expected_fingerprint&&target!.fingerprint!==d.expected_fingerprint?'fingerprint_conflict':!d.scope?'scope_unknown':checked!.body==='blocked'?'blocked':'available';
   const {namespace,item_id,item_version,expected_fingerprint}=d;const reference:ExternalKnowledgeRef={namespace,item_id,item_version,...(expected_fingerprint?{expected_fingerprint}:{})};result.dependencies.push({reference,requiredFor:d.required_for,strength:d.strength,state,scope:d.scope??null});
  }
 }
 // Iterative fixed point is bounded by declared item count; cycles themselves
 // are legal, while a genuinely blocked body propagates through required edges.
 for(let pass=0;pass<out.items.length;pass++){let changed=false;for(const item of out.items){for(const dep of item.dependencies){if(dep.state==='available'&&out.items[table.get(identity(dep.reference))!]!.body==='blocked')dep.state='blocked';if(dep.requiredFor==='body'&&dep.strength==='required'&&dep.state!=='available'&&item.body!=='blocked'){item.body='blocked';changed=true;}}}if(!changed)break;}
 for(const item of out.items){for(const d of item.dependencies){if(d.state==='available')continue;item.problems.push(issue(d.state==='missing'?'DEPENDENCY_MISSING':d.state==='fingerprint_conflict'?'DEPENDENCY_FINGERPRINT':d.state==='scope_unknown'?'DEPENDENCY_SCOPE_UNKNOWN':'DEPENDENCY_BLOCKED',`/items/${item.index}/dependencies`,d.requiredFor,d.strength==='optional'?'warning':'error'));if(d.requiredFor==='semantics'&&d.strength==='required')for(const sem of item.semantics)if(sem.state==='checked')sem.state='blocked';}}
 if(out.items.some(i=>i.body==='blocked'||i.problems.some(p=>p.severity==='error')||i.semantics.some(s=>s.state==='blocked'))||out.files.some(f=>f.state!=='verified'))out.structure='partial';
 checkPackageSignal(options.signal);return {inspection:out,payloads,manifestBytes};
}
