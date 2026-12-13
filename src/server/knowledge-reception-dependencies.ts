import type {DatabaseSync} from 'node:sqlite';
import type {PackageMaterialReceipt,PackageDependencyInspection} from '../shared/knowledge-package-contracts.ts';
import type {KnowledgeDeliveryItem} from '../shared/knowledge-delivery-contracts.ts';
import type {KnowledgeSources,KnowledgeSourceRef} from '../shared/knowledge-source-contracts.ts';
import type {KnowledgeReceptionSelection} from '../shared/knowledge-reception-contracts.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {RootCommandError} from './root-commands.ts';
/** Bounded closure over actual original bytes, never enterprise-adapted text or latest versions. */
export async function qualifyReceptionDependencies(db:DatabaseSync,w:string,originId:string,material:PackageMaterialReceipt,selected:KnowledgeReceptionSelection,sources:KnowledgeSources,signal?:AbortSignal){
 const inspection=material.inspection,declarations=inspection.declaration?.items??[];
 const packetQueue=[selected.index],visitedPacket=new Set<number>(),originalQueue:KnowledgeDeliveryItem[]=[];
 const external=new Map<string,KnowledgeSourceRef>();
let reason:string|null=null,edges=0;
 const identity=(r:{
namespace:string;
item_id:string;
item_version:number
})=>canonicalJson([r.namespace,r.item_id,r.item_version]);
 function ownBody(index:number){
const row=declarations[index],item=inspection.items[index];
return !!item&&row?.state==='valid'&&!!row.item&&material.materials.some(m=>m.state==='saved'&&m.content?.sha256===row.item!.snapshot.body.sha256)&&item.bodyPreview!==null&&item.bodyCharacters!==null&&!item.problems.some(p=>p.scope==='body'&&p.severity==='error'&&!p.code.startsWith('DEPENDENCY_'));
}
 async function stored(ref:{
namespace:string;
item_id:string;
item_version:number;
expected_fingerprint?:string
}){
  const rows=db.prepare(`SELECT DISTINCT s.snapshot_json FROM knowledge_package_sources s JOIN knowledge_reception_mappings m ON m.source_id=s.id WHERE s.workspace_id=? AND json_extract(s.snapshot_json,'$.origin.originId')=? AND json_extract(s.snapshot_json,'$.origin.declaration.namespace')=? AND json_extract(s.snapshot_json,'$.origin.declaration.item_id')=? AND json_extract(s.snapshot_json,'$.reference.version')=?`).all(w,originId,ref.namespace,ref.item_id,ref.item_version);
  for(const row of rows){
   signal?.throwIfAborted();
const candidate=JSON.parse(String(row.snapshot_json));
   if(ref.expected_fingerprint&&candidate.reference.fingerprint!==ref.expected_fingerprint)continue;
   const key=canonicalJson(candidate.reference);
if(external.has(key))return true;
   try{
    const current=await sources.read(w,candidate.reference,signal),origin=current.snapshot.origin;
    if(current.body===null||origin.kind!=='package'||!origin.actualScope.includes('body'))continue;
    external.set(key,current.snapshot.reference);
    if(external.size>63){
reason='当前准确来源上限不足以保存完整依赖范围；原材料保持，未截断依赖。';
return false;
}
    originalQueue.push(origin.declaration);
return true;

}catch(e){
if(signal?.aborted||e instanceof RootCommandError&&e.code==='STORAGE_UNKNOWN')throw e;
}

}
  return false;

}
 const blocked=(message:string)=>({ok:false,
reason:message,
sources:[] as KnowledgeSourceRef[]});
 let packetIndex=0,originalIndex=0;
 while(packetIndex<packetQueue.length||originalIndex<originalQueue.length){
  signal?.throwIfAborted();
let dependencies:Pick<PackageDependencyInspection,'reference'|'requiredFor'|'strength'|'scope'>[];
  if(packetIndex<packetQueue.length){
   const index=packetQueue[packetIndex++]!;
if(visitedPacket.has(index))continue;visitedPacket.add(index);
   if(!ownBody(index))return blocked('所选原正文或身份自身未通过核对，不能借其他好项替代。');
   dependencies=inspection.items[index]!.dependencies;

}else{
   const original=originalQueue[originalIndex++]!;
   dependencies=[...(original.snapshot.dependencies??[]),...(original.snapshot.verification??[]).flatMap(v=>(v.dependencies??[]).map(d=>({...d,
required_for:'verification' as const,
strength:'required' as const,
...(v.scope?{scope:v.scope}:{})})))].map(d=>({reference:{namespace:d.namespace,
item_id:d.item_id,
item_version:d.item_version,
...(d.expected_fingerprint?{expected_fingerprint:d.expected_fingerprint}:{})},
requiredFor:d.required_for,
strength:d.strength,
scope:d.scope??null}));

}
  for(const dependency of dependencies){
   if(++edges>100000)return blocked('准确依赖闭包超过当前有界上限；未截断或猜测可用。');
   // Only body prerequisites can prevent confirmation. Derived consumers qualify their own dependencies.
   if(dependency.strength!=='required'||dependency.requiredFor!=='body')continue;
   if(!dependency.scope)return blocked('必要依赖的实际范围未知，未猜测或联网补料。');
   const ref=dependency.reference,target=declarations.findIndex(r=>r.item&&identity(r.item)===identity(ref));
   if(target>=0&&ownBody(target)&&(!ref.expected_fingerprint||declarations[target]!.fingerprint===ref.expected_fingerprint)){
if(!visitedPacket.has(target))packetQueue.push(target);
continue;
}
   if(!await stored(ref))return blocked(reason??'必要依赖缺少当前可读的准确原材料或来源映射；没有用适配后的本地正文代替。');

}

}
 return {ok:true,
reason:null,
sources:[...external.values()]};
}
