import {outcomeFact} from './knowledge-impact.ts';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import {readBusinessMaterials,saveBusinessMaterials,materialField} from './business-material-relations.ts';
import {qualifyMaterialSelections} from './material-consumers.ts';
import type {MaterialWritePort} from './material-source-types.ts';
import {queryKnowledgeDirectory,queryKnowledgeHistory} from './knowledge-query.ts';
import {createHash} from 'node:crypto';
import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {ContentCommands,StoredContent} from '../shared/content-contracts.ts';
import type {KnowledgeAsset,KnowledgeCommands,KnowledgeSnapshot,KnowledgeReceipt,KnowledgeVersion,KnowledgeHistory} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeWrite,parseKnowledgeQuery,parseKnowledgeName,knowledgeInteger,KnowledgeInputError} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {ContentError} from './content-errors.ts';
import type {KnowledgeSources,KnowledgeSourceSnapshot} from '../shared/knowledge-source-contracts.ts';
import type {KnowledgeManagementCommands} from '../shared/knowledge-management-contracts.ts';
import type {RootStoredResult,RootErrorCode} from './root-commands.ts';
type Row=Record<string,SQLOutputValue>;
interface Port {materialSources():MaterialWritePort;workspaceId:string;actor:LocalActor;sources:KnowledgeSources;management:KnowledgeManagementCommands;scope(w:unknown):void;uuid(x:unknown):string;fail(code:RootErrorCode):never;operation<T extends RootStoredResult>(id:string,input:object,action:()=>T):T;contents?:ContentCommands}
const text=(value:SQLOutputValue|undefined)=>value instanceof Uint8Array?Buffer.from(value).toString('utf8'):String(value);
const versionBytes='CAST(body AS BLOB) body_bytes,CAST(reason AS BLOB) reason_bytes,CAST(actor_name AS BLOB) actor_name_bytes';
const hash=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
/** Formal local identity is separate from future external producer identity/mapping. */
export function knowledgeFingerprint(workspaceId:string,id:string,version:number,snapshot:KnowledgeSnapshot):string{return hash(canonicalJson({namespace:`aurora.local:${workspaceId}`,item_id:id,item_version:version,snapshot}));}
// Active commands and read-only backup inspection decode and validate the same exact version.
export function knowledgeReader(db:DatabaseSync,p:Pick<Port,'workspaceId'|'scope'|'uuid'|'fail'>){
 const w=p.workspaceId;
 function asset(row:Row):KnowledgeAsset{return {id:String(row.id),workspaceId:String(row.workspace_id),revision:Number(row.revision),currentVersion:Number(row.current_version),createdAt:String(row.created_at),updatedAt:String(row.updated_at)};}
 function find(id:string){const row=db.prepare('SELECT * FROM knowledge_assets WHERE workspace_id=? AND id=?').get(w,p.uuid(id));return row?asset(row):null;}
 function get(space:string,id:string){p.scope(space);return find(id)??p.fail('NOT_FOUND');}
 function version(space:string,id:string,n:number){const item=get(space,id);if(!knowledgeInteger(n,1))p.fail('INVALID_INPUT');const row=db.prepare(`SELECT *,${versionBytes} FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? AND version=?`).get(w,id,n);if(!row)p.fail('NOT_FOUND');
  const sources=db.prepare('SELECT snapshot_json FROM (SELECT ordinal,snapshot_json FROM knowledge_version_sources WHERE workspace_id=? AND knowledge_id=? AND version=? UNION ALL SELECT ordinal,snapshot_json FROM knowledge_version_package_sources WHERE workspace_id=? AND knowledge_id=? AND version=?) ORDER BY ordinal').all(w,id,n,w,id,n).map(r=>JSON.parse(String(r.snapshot_json)) as KnowledgeSourceSnapshot);
  const snapshot={...JSON.parse(String(row.metadata_json)),body:text(row.body_bytes),...materialField(readBusinessMaterials(db,'knowledge_version_business_materials',[w,id,n])),...(sources.length?{sources}:{})} as KnowledgeSnapshot;
  if(hash(canonicalJson(snapshot))!==row.snapshot_hash||knowledgeFingerprint(w,id,n,snapshot)!==row.fingerprint)p.fail('INVALID_STATE');
  const v:KnowledgeVersion={id,workspaceId:w,version:n,baseVersion:Number(row.base_version),snapshot,snapshotHash:String(row.snapshot_hash),fingerprint:String(row.fingerprint),reason:text(row.reason_bytes),actor:{kind:'local',id:String(row.actor_id),name:text(row.actor_name_bytes)},recordedAt:String(row.recorded_at),operationId:String(row.operation_id)};
  return {contract:'aurora.knowledge-version/1' as const,item,version:v};
 }
 function read<T>(fn:()=>T):T{const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const result=fn();if(own)db.exec('COMMIT');return result;}catch(e){if(own&&db.isTransaction)try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}p.fail('STORAGE_UNKNOWN');}throw e;}}
 return {find,get,version,read};
}

export function createKnowledgeCommands(db:DatabaseSync,p:Port):KnowledgeCommands{
 const w=p.workspaceId;
 function parse<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof KnowledgeInputError)p.fail('INVALID_INPUT');throw e;}}
 const {find,get,version,read}=knowledgeReader(db,p);
 return {
  management:p.management,
  sources:p.sources,
  nameMatches(space,value,excludeId){p.scope(space);const name=parse(()=>parseKnowledgeName(value));p.uuid(excludeId);const row=db.prepare("SELECT count(*) n FROM knowledge_assets a JOIN knowledge_versions v ON v.workspace_id=a.workspace_id AND v.knowledge_id=a.id AND v.version=a.current_version WHERE a.workspace_id=? AND a.id<>? AND json_extract(v.metadata_json,'$.name')=?").get(w,excludeId,name)!;return {contract:'aurora.knowledge-name-check/1',workspaceId:w,name,excludeId,matched:Number(row.n)};},
  get,version:(space,id,n)=>read(()=>version(space,id,n)),
  async confirm(value,signal,beforePublish){
   p.scope(value?.workspaceId);const input=parse(()=>parseKnowledgeWrite(value)),request={action:'knowledge-confirm',input};
   // Resolve the exact original before any later file access or current-baseline check.
   if(db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId))return p.operation(input.operationId,request,()=>p.fail('INVALID_STATE')) as KnowledgeReceipt;
   function baseline(){p.scope(input.workspaceId);const current=find(input.id);if(!current){if(input.expectedRevision||input.expectedVersion)p.fail('NOT_FOUND');return null;}if(current.revision!==input.expectedRevision||current.currentVersion!==input.expectedVersion)p.fail('REVISION_CONFLICT');version(w,input.id,input.baseVersion);return current;}
   const beforeSources=baseline(),priorMaterials=beforeSources?version(w,input.id,input.baseVersion).version.snapshot.materials??[]:[],requestedMaterials=input.snapshot.materials??priorMaterials.map(m=>({reference:m.reference,range:m.range})),qualifiedMaterials=await qualifyMaterialSelections(w,requestedMaterials,priorMaterials,p.materialSources(),p.fail,signal);const originals:StoredContent[]=[],sources:KnowledgeSourceSnapshot[]=[];
   for(const ref of input.snapshot.sources??[]){signal?.throwIfAborted();try{sources.push((await p.sources.read(w,ref,signal)).snapshot);}catch(e){if(e instanceof ContentError&&e.code!=='ABORTED')p.fail('INVALID_STATE');throw e;}}
   for(const id of input.snapshot.originals){signal?.throwIfAborted();if(!p.contents)p.fail('INVALID_STATE');try{const r=await p.contents.read(w,id,signal?{signal}:undefined);originals.push(r.content);}catch(e){if(e instanceof ContentError&&e.code!=='ABORTED')p.fail('INVALID_STATE');throw e;}}
   signal?.throwIfAborted();p.scope(w);const {sources:requestedSources,materials:requestedBusinessMaterials,...fields}=input.snapshot;void requestedBusinessMaterials;void requestedSources;
   const snapshot:KnowledgeSnapshot={...fields,originals,...materialField(qualifiedMaterials.materials),...(sources.length?{sources}:{})},snapshotHash=hash(canonicalJson(snapshot));
   return p.operation(input.operationId,request,()=>{
    signal?.throwIfAborted();qualifiedMaterials.verify();const before=baseline();for(const source of sources)p.sources.verify(w,source);for(const c of originals){if(!p.contents||canonicalJson(p.contents.get(w,c.id))!==canonicalJson(c))p.fail('REVISION_CONFLICT');}
    const outcomes=snapshot.outcomes??[];
    if(outcomes.length&&!snapshot.scope.trim())p.fail('INVALID_INPUT');
    if(before&&version(w,input.id,before.currentVersion).version.snapshot.outcomes?.some(o=>!outcomes.some(n=>outcomeKey(n)===outcomeKey(o))))p.fail('INVALID_INPUT');
    if(before&&outcomes.length){
     const prior=version(w,input.id,before.currentVersion).version.snapshot;
     if(prior.sources?.some(s=>!sources.some(x=>canonicalJson(s.reference)===canonicalJson(x.reference)))||
        prior.materials?.some(m=>!snapshot.materials?.some(x=>m.key===x.key)))p.fail('INVALID_INPUT');
    }
    for(const o of outcomes){
     if(!outcomeFact(db,w,p.actor.id,o))p.fail('REVISION_CONFLICT');
     if(o.kind==='delivery'&&!sources.some(({reference:r})=>r.kind==='delivery'&&r.taskId===o.taskId&&r.deliveryId===o.record&&r.version===o.version&&
       db.prepare("SELECT 1 FROM delivery_materials WHERE workspace_id=? AND id=? AND kind='body'").get(w,r.materialId)))p.fail('INVALID_INPUT');
    }
    if(before&&version(w,input.id,before.currentVersion).version.snapshotHash===snapshotHash)return {contract:'aurora.knowledge-receipt/1',workspaceId:w,operationId:input.operationId,id:input.id,action:'confirm',expectedRevision:input.expectedRevision,expectedVersion:input.expectedVersion,baseVersion:input.baseVersion,changed:false,item:before,version:version(w,input.id,before.currentVersion).version};
    if(before&&!input.reason.trim())p.fail('INVALID_INPUT');
    const n=(before?.currentVersion??0)+1,at=new Date().toISOString(),revision=(before?.revision??0)+1;
    beforePublish?.(knowledgeFingerprint(w,input.id,n,snapshot));
    if(before){const r=db.prepare('UPDATE knowledge_assets SET revision=?,current_version=?,updated_at=? WHERE workspace_id=? AND id=? AND revision=?').run(revision,n,at,w,input.id,before.revision);if(r.changes!==1)p.fail('REVISION_CONFLICT');}
    else db.prepare('INSERT INTO knowledge_assets VALUES(?,?,?,?,?,?)').run(input.id,w,revision,n,at,at);
    const {body,sources:acceptedSources,materials:acceptedBusinessMaterials,...metadata}=snapshot;void acceptedBusinessMaterials;void acceptedSources;
    db.prepare('INSERT INTO knowledge_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(w,input.id,n,input.baseVersion,body,JSON.stringify(metadata),snapshotHash,knowledgeFingerprint(w,input.id,n,snapshot),input.reason.trim(),p.actor.id,p.actor.name,at,input.operationId);
    saveBusinessMaterials(db,'knowledge_version_business_materials',[w,input.id,n],qualifiedMaterials.materials);
    originals.forEach((c,i)=>db.prepare('INSERT INTO knowledge_version_files VALUES(?,?,?,?,?)').run(w,input.id,n,i,c.id));
    sources.forEach((s,i)=>{const r=s.reference;if(r.kind==='package'){db.prepare('INSERT INTO knowledge_version_package_sources VALUES(?,?,?,?,?,?)').run(w,input.id,n,i,r.id,JSON.stringify(s));return;}db.prepare('INSERT INTO knowledge_version_sources VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(w,input.id,n,i,r.kind,r.version,r.kind==='knowledge'?r.id:null,r.kind==='delivery'?r.taskId:null,r.kind==='delivery'?r.deliveryId:null,r.kind==='delivery'?r.materialId:null,r.kind==='delivery'?r.contentId:null,r.kind==='delivery'?r.receiptId:null,JSON.stringify(s));});
    return {contract:'aurora.knowledge-receipt/1',workspaceId:w,operationId:input.operationId,id:input.id,action:'confirm',expectedRevision:input.expectedRevision,expectedVersion:input.expectedVersion,baseVersion:input.baseVersion,changed:true,item:get(w,input.id),version:version(w,input.id,n).version};
   });
  },
  directory(space,query){p.scope(space);const q=parse(()=>parseKnowledgeQuery(query));return read(()=>queryKnowledgeDirectory(db,w,q,p.actor.id));},
  search(space,query){p.scope(space);const q=parse(()=>parseKnowledgeQuery(query));return read(()=>queryKnowledgeHistory(db,w,q,p.actor.id));},
  history(space,id,before){p.scope(space);if(before!==undefined&&!knowledgeInteger(before,1))p.fail('INVALID_INPUT');return read(()=>{const item=get(space,id),rows=db.prepare(`SELECT version,base_version,snapshot_hash,fingerprint,CAST(reason AS BLOB) reason_bytes,actor_id,CAST(actor_name AS BLOB) actor_name_bytes,recorded_at,operation_id,CAST(json_extract(metadata_json,'$.name') AS BLOB) name,json_extract(metadata_json,'$.category') category FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? ${before?'AND version<?':''} ORDER BY version DESC LIMIT 21`).all(w,id,...(before?[before]:[])),more=rows.length>20;const versions=rows.slice(0,20).map(r=>({id,workspaceId:w,version:Number(r.version),baseVersion:Number(r.base_version),name:text(r.name),category:String(r.category),reason:text(r.reason_bytes),snapshotHash:String(r.snapshot_hash),fingerprint:String(r.fingerprint),actor:{kind:'local' as const,id:String(r.actor_id),name:text(r.actor_name_bytes)},recordedAt:String(r.recorded_at),operationId:String(r.operation_id)}));return {contract:'aurora.knowledge-history/1',item,versions,next:more?versions.at(-1)!.version:null} satisfies KnowledgeHistory;});},
  async original(space,id,n,contentId,signal){p.scope(space);p.uuid(contentId);const selected=version(space,id,n).version.snapshot.originals.find(c=>c.id===contentId);if(!selected||!p.contents)p.fail('NOT_FOUND');const result=await p.contents.read(w,contentId,signal?{signal}:undefined);p.scope(space);if(canonicalJson(result.content)!==canonicalJson(selected))p.fail('INVALID_STATE');return result;},
 };
}
