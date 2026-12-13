import {createHash} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {KnowledgeVersion,KnowledgeCommands} from '../shared/knowledge-contracts.ts';
import type {KnowledgeSourceOrigin,KnowledgeSourceSnapshot} from '../shared/knowledge-source-contracts.ts';
import type {ExternalKnowledgeRef,KnowledgeSemanticObjectRef,KnowledgeSemanticDeclaration} from '../shared/knowledge-delivery-contracts.ts';
import type {SemanticDeclaration} from '../shared/semantic-contracts.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {inspectKnowledgeSemantics,knowledgeDeliveryItemFingerprint} from './knowledge-delivery-validation.ts';
import type {PackageMaterialCommands} from './knowledge-package-materials.ts';
import {RootCommandError} from './root-commands.ts';

type Origin=Extract<KnowledgeSourceOrigin,{kind:'package'}>;
type Binding={source:KnowledgeSourceSnapshot;origin:Origin;fingerprint:string};
const digest=(...values:string[])=>createHash('sha256').update(JSON.stringify(values)).digest('hex');
const result=(state:SemanticDeclaration['state'],reason:string):SemanticDeclaration=>({state,reason,files:[],warnings:[]});

// Only the source mapped by the actual reception of this local version is eligible.
// Secondary references and copied provenance on subsequent local revisions confer no activation.
export function declaredSource(db:DatabaseSync,w:string,actor:string,version:KnowledgeVersion):Binding|undefined{
 if(version.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
 const row=db.prepare(`SELECT m.source_id,m.scope_json,m.relation,s.actor_id FROM knowledge_reception_mappings m
  JOIN knowledge_package_sources s ON m.workspace_id=s.workspace_id AND m.source_id=s.id
  WHERE m.workspace_id=? AND m.operation_id=? AND m.knowledge_id=? AND m.version=? AND m.fingerprint=?`)
  .get(w,version.operationId,version.id,version.version,version.fingerprint);
 if(!row||row.actor_id!==actor)return;
 const source=version.snapshot.sources?.find(x=>x.reference.kind==='package'&&x.reference.id===row.source_id);
 if(!source||source.origin.kind!=='package'||source.reference.kind!=='package'||
    source.origin.relation!==row.relation||canonicalJson(source.origin.actualScope)!==canonicalJson(JSON.parse(String(row.scope_json)))||
    knowledgeDeliveryItemFingerprint(source.origin.declaration)!==source.reference.fingerprint)throw new RootCommandError('STORAGE_UNKNOWN');
 return {source,origin:source.origin,fingerprint:source.reference.fingerprint};
}

export async function readDeclarations(w:string,k:KnowledgeCommands,materials:PackageMaterialCommands,b:Binding,signal:AbortSignal){
 const {source,origin}=b,fields=origin.declaration.snapshot;
 if(!origin.actualScope.includes('declared_semantics'))return result('not_requested','本版未接收语义声明。');
 if(origin.relation!=='original')return result('blocked','外部声明只适用于原版，适配或派生内容需另行核对。');
 const files:KnowledgeSemanticDeclaration[]=[];
 try{
  const current=await k.sources.read(w,source.reference,signal);
  if(canonicalJson(current.snapshot)!==canonicalJson(source))return result('blocked','原始来源绑定已变化。');
  const op=materials.operation(w,origin.materialOperationId);
  if(!op?.receipt)return result('blocked','原材料待核对。');
  const inspected=op.receipt.inspection.declaration?.items.find(x=>x.fingerprint===b.fingerprint&&x.item?.item_id===origin.declaration.item_id);
  if(!inspected)return result('blocked','未能核实原包声明检查记录。');
  const objects=new Set<string>(),statements=new Set<string>(),warnings=new Set<string>();
  for(const issue of inspected.issues){
   if(issue.severity!=='error')continue;
   if(issue.scope==='semantics')return result('blocked',issue.code==='DEPENDENCY_CONFLICT'?'原声明的语义依赖范围存在冲突。':'原语义声明未通过检查。');
   if(issue.scope==='verification')warnings.add('验证依赖未核实。');
  }
  for(const ref of fields.semantics??[]){
   const index=op.receipt.materials.findIndex(x=>x.state==='saved'&&x.content?.sha256===ref.sha256&&origin.materials.some(c=>c.id===x.content?.id));
   if(index<0)return result('blocked','未保全所选声明的准确原件。');
   const data=await materials.readMaterial(w,origin.materialOperationId,index,signal);
   if(createHash('sha256').update(data.bytes).digest('hex')!==ref.sha256)return result('blocked','声明摘要不符。');
   const read=inspectKnowledgeSemantics(data.bytes,{sourceIds:(fields.sources??[]).map(s=>s.source_id)});
   if(read.structure==='unsupported')return result('unsupported','暂不支持该声明版本，保留原件。');
   const doc=read.declaration;
   if(!doc||read.structure!=='valid'||doc.schema_id!==ref.schema_id||doc.schema_version!==ref.schema_version)
    return result('blocked','声明结构或版本未通过检查。');
   for(const o of doc.objects??[]){
    if(objects.has(o.id))return result('blocked','条目内对象身份冲突。');
    objects.add(o.id);
   }
   for(const s of doc.statements??[]){
    if(statements.has(s.statement_id))return result('blocked','条目内陈述身份冲突。');
    statements.add(s.statement_id);
   }
   for(const record of [...doc.objects??[],...doc.statements??[]]){
    if(!record.source_refs?.length)warnings.add('部分声明未给出来源，仅作候选依据。');
    for(const ref of record.source_refs??[]){
     if(typeof ref!=='string')continue;
     const evidence=fields.sources?.find(x=>x.source_id===ref);
     if(!evidence||evidence.sha256&&!origin.materials.some(c=>c.sha256===evidence.sha256))
      return result('blocked','声明所引来源缺失或不在本次接收范围。');
     if(evidence.rights?.status!=='asserted')warnings.add('来源许可未知，不授予外部使用权。');
    }
   }
   files.push(doc);
  }
  k.sources.verify(w,source);
  if(!files.length)return result('not_requested','未附声明。');
  if(fields.verification?.length)warnings.add('验证材料只保存供核对，未运行或证明质量。');
  return {state:'pending' as const,reason:'声明可读，尚未核实当前索引。',files,warnings:[...warnings]};
 }catch(error){
  signal.throwIfAborted();
  return error instanceof RootCommandError||error instanceof Error&&error.name==='ContentError'?
   result('blocked','原件或来源资格变化，已停止使用该声明。'):result('failed','声明读取失败，不能确认状态。');
 }
}

export interface DeclarationGraph {
 objects:string[];
 edges:{id:string;subject:string;predicate:string;object:string;kind:string}[];
}
export type DeclarationEntry={binding:Binding;detail:SemanticDeclaration};
export function projectDeclarations(entries:Map<string,DeclarationEntry>){
 const graphs=new Map<string,DeclarationGraph>(),edges=new Map<string,Set<string>>();
 const byIdentity=new Map<string,string[]>();
 const optionalEdges=new Map<DeclarationGraph['edges'][number],{targets:Set<string>;id:string}>();
 function warn(d:SemanticDeclaration,message:string){
  if(!d.warnings.includes(message))d.warnings.push(message);
 }
 function omit(d:SemanticDeclaration,id:string){
  (d.omitted??=[]).push(id);
  warn(d,'可选关联未核实。');
 }
 const identity=(originId:string,r:ExternalKnowledgeRef)=>JSON.stringify([originId,r.namespace,r.item_id,r.item_version]);
 for(const [key,{binding:b,detail}] of entries){
  if(detail.state!=='pending')continue;
  const id=identity(b.origin.originId,b.origin.declaration);
  const keys=byIdentity.get(id)??[];keys.push(key);byIdentity.set(id,keys);
 }
 for(const [key,{binding:b,detail}] of entries){
  if(detail.state!=='pending')continue;
  const needs=new Set<string>(),decl=b.origin.declaration.snapshot;
  edges.set(key,needs);
  const dependencies=decl.dependencies??[];
  function resolve(r:ExternalKnowledgeRef){
   return byIdentity.get(identity(b.origin.originId,r))?.find(k=>!r.expected_fingerprint||entries.get(k)!.binding.fingerprint===r.expected_fingerprint);
  }
  let blocked=false;
  for(const d of dependencies){
   if(d.required_for==='body'&&d.strength==='required')continue;
   const other=d.scope&&resolve(d);
   if(d.required_for==='semantics'&&d.strength==='required'){
    if(other)needs.add(other);else blocked=true;
   }else if(!other)warn(detail,d.required_for==='verification'?'验证依赖未核实。':'可选关联未核实。');
  }
  for(const v of decl.verification??[]){
   if(v.dependencies?.some(r=>!resolve(r)))warn(detail,'验证依赖未核实。');
  }
  // References into body prerequisites require a separately qualified declaration.
  // Optional targets never become prerequisites for the entire issuing item.
  function target(r:ExternalKnowledgeRef,accept:(entry:DeclarationEntry)=>boolean,optional:Set<string>){
   const dep=dependencies.find(d=>d.required_for!=='verification'&&identity('',d)===identity('',r));
   const other=dep?.scope?resolve(dep):undefined;
   const entry=other?entries.get(other):undefined;
   if(!entry||!other||r.expected_fingerprint&&r.expected_fingerprint!==entry.binding.fingerprint||!accept(entry)){
    if(dep?.strength==='optional')warn(detail,'可选关联未核实。');
    else blocked=true;
    return;
   }
   if(dep?.strength==='optional')optional.add(other);else needs.add(other);
   return other;
  }
  const graph:DeclarationGraph={objects:[],edges:[]};
  function endpoint(ref:KnowledgeSemanticObjectRef,optional:Set<string>){
   if(ref.id!==undefined)return digest(key,ref.id);
   const other=target(ref.external,e=>e.detail.files.some(f=>f.objects?.some(o=>o.id===ref.object_id)),optional);
   return other?digest(other,ref.object_id):undefined;
  }
  for(const file of detail.files){
   for(const record of [...file.objects??[],...file.statements??[]]){
    const optional=new Set<string>();
    let valid=true;
    for(const r of record.source_refs??[]){
     if(typeof r==='string')continue;
     const other=target(r.dependency,({binding:{origin}})=>{
      if(!r.source_id)return true;
      const evidence=origin.declaration.snapshot.sources?.find(x=>x.source_id===r.source_id);
      return !!evidence&&(!evidence.sha256||origin.materials.some(c=>c.sha256===evidence.sha256));
     },optional);
     if(!other)valid=false;
    }
    if('id' in record){
     graph.objects.push(digest(key,record.id));
     if(!valid)warn(detail,'对象来源未核实，仅作候选依据。');
     continue;
    }
    const subject=endpoint(record.subject,optional),object=endpoint(record.object,optional);
    if(!subject||!object||!valid){if(!blocked)omit(detail,record.statement_id);continue;}
    const edge={id:digest(key,'statement',record.statement_id),subject,object,predicate:record.predicate,kind:record.assertion_kind};
    graph.edges.push(edge);
    if(optional.size)optionalEdges.set(edge,{targets:optional,id:record.statement_id});
   }
  }
  if(blocked){detail.state='blocked';detail.reason='语义依赖缺少准确版本、对象或所需范围。';}
  else graphs.set(key,graph);
 }
 // Iteratively withdraw only dependants of a missing target. Complete cycles remain valid.
 let changed=true;
 while(changed){
  changed=false;
  for(const [key,needs] of edges){
   if(!graphs.has(key)||![...needs].some(id=>!graphs.has(id)))continue;
   graphs.delete(key);changed=true;
   const d=entries.get(key)!.detail;d.state='blocked';d.reason='所依赖的准确语义版本尚不可用。';
  }
 }
 for(const [key,graph] of graphs){
  graph.edges=graph.edges.filter(edge=>{
   const refs=optionalEdges.get(edge);
   if(!refs||[...refs.targets].every(id=>graphs.has(id)))return true;
   omit(entries.get(key)!.detail,refs.id);return false;
  });
 }
 return graphs;
}
