import type {DatabaseSync} from 'node:sqlite';
import type {ContentCommands} from '../shared/content-contracts.ts';
import type {KnowledgeSourceRef,KnowledgeSourceSnapshot} from '../shared/knowledge-source-contracts.ts';
import type {PackageMaterialCommands} from './knowledge-package-materials.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {RootCommandError} from './root-commands.ts';
import {createHash} from 'node:crypto';
/** Host-bound qualification of immutable accepted source snapshots; no source/tenant supplied capability. */
export function createPackageSourceReader(db:DatabaseSync,w:string,actorId:string,materials:()=>PackageMaterialCommands,contents:ContentCommands){
 function current(ref:Extract<KnowledgeSourceRef,{
kind:'package'
}>){
if(ref.workspaceId!==w)throw new RootCommandError('FORBIDDEN');
const row=db.prepare('SELECT * FROM knowledge_package_sources WHERE workspace_id=? AND id=?').get(w,ref.id);
if(!row)throw new RootCommandError('NOT_FOUND');
if(row.actor_id!==actorId)throw new RootCommandError('FORBIDDEN');
const snapshot=JSON.parse(String(row.snapshot_json)) as KnowledgeSourceSnapshot;
if(canonicalJson(snapshot.reference)!==canonicalJson(ref)||snapshot.origin.kind!=='package')throw new RootCommandError('REVISION_CONFLICT');
const op=materials().operation(w,String(row.material_operation_id));
if(!op?.receipt||op.sourceQualification==='changed'||op.sourceQualification==='unavailable')throw new RootCommandError('REVISION_CONFLICT');
if(snapshot.origin.originOperationId){
const basis=materials().operation(w,snapshot.origin.originOperationId);
if(!basis?.receipt||basis.receipt.origin.id!==snapshot.origin.originId||basis.sourceQualification==='changed'||basis.sourceQualification==='unavailable')throw new RootCommandError('REVISION_CONFLICT');
}for(const c of snapshot.origin.materials)if(canonicalJson(contents.get(w,c.id))!==canonicalJson(c))throw new RootCommandError('REVISION_CONFLICT');
return snapshot;
}
 return {
  verify(ref:Extract<KnowledgeSourceRef,{
kind:'package'
}>,snapshot:KnowledgeSourceSnapshot){
if(canonicalJson(current(ref))!==canonicalJson(snapshot))throw new RootCommandError('REVISION_CONFLICT');
},
  
async read(ref:Extract<KnowledgeSourceRef,{
kind:'package'
}>,signal?:AbortSignal){
const snapshot=current(ref);
let body:string|null=null;
for(const c of snapshot.origin.kind==='package'?snapshot.origin.materials:[]){
signal?.throwIfAborted();
const r=await contents.read(w,c.id,signal?{signal}:{});
if(c.id===snapshot.content?.id){
try{
body=new TextDecoder('utf-8',{fatal:true,
ignoreBOM:true}).decode(r.bytes);
}catch{
throw new RootCommandError('INVALID_STATE');
}
}
}signal?.throwIfAborted();
current(ref);
if(body===null||createHash('sha256').update(body).digest('hex')!==snapshot.textSha256)throw new RootCommandError('INVALID_STATE');
return {snapshot,
body};
},
 };
}
