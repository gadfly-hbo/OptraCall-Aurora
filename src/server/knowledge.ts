import {createHash} from 'node:crypto';
import type {DatabaseSync,SQLOutputValue,SQLInputValue} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import type {ContentCommands,StoredContent} from '../shared/content-contracts.ts';
import type {KnowledgeAsset,KnowledgeCommands,KnowledgeSnapshot,KnowledgeReceipt,KnowledgeVersion,KnowledgeHistory,KnowledgeDirectory,KnowledgeListItem} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeWrite,parseKnowledgeQuery,parseKnowledgeName,knowledgeInteger,KnowledgeInputError} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {ContentError} from './content-errors.ts';
import type {KnowledgeSources,KnowledgeSourceSnapshot} from '../shared/knowledge-source-contracts.ts';
import type {RootStoredResult,RootErrorCode} from './root-commands.ts';
type Row=Record<string,SQLOutputValue>;
interface Port {workspaceId:string;actor:LocalActor;sources:KnowledgeSources;scope(w:unknown):void;uuid(x:unknown):string;fail(code:RootErrorCode):never;operation<T extends RootStoredResult>(id:string,input:object,action:()=>T):T;contents?:ContentCommands}
const hash=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
/** Formal local identity is separate from future external producer identity/mapping. */
export function knowledgeFingerprint(workspaceId:string,id:string,version:number,snapshot:KnowledgeSnapshot):string{return hash(canonicalJson({namespace:`aurora.local:${workspaceId}`,item_id:id,item_version:version,snapshot}));}
export function createKnowledgeCommands(db:DatabaseSync,p:Port):KnowledgeCommands{
 const w=p.workspaceId;
 function parse<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof KnowledgeInputError)p.fail('INVALID_INPUT');throw e;}}
 function asset(row:Row):KnowledgeAsset{return {id:String(row.id),workspaceId:String(row.workspace_id),revision:Number(row.revision),currentVersion:Number(row.current_version),createdAt:String(row.created_at),updatedAt:String(row.updated_at)};}
 function find(id:string){const row=db.prepare('SELECT * FROM knowledge_assets WHERE workspace_id=? AND id=?').get(w,p.uuid(id));return row?asset(row):null;}
 function get(space:string,id:string){p.scope(space);return find(id)??p.fail('NOT_FOUND');}
 function version(space:string,id:string,n:number){const item=get(space,id);if(!knowledgeInteger(n,1))p.fail('INVALID_INPUT');const row=db.prepare('SELECT * FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? AND version=?').get(w,id,n);if(!row)p.fail('NOT_FOUND');
  const sources=db.prepare('SELECT snapshot_json FROM knowledge_version_sources WHERE workspace_id=? AND knowledge_id=? AND version=? ORDER BY ordinal').all(w,id,n).map(r=>JSON.parse(String(r.snapshot_json)) as KnowledgeSourceSnapshot);
  const snapshot={...JSON.parse(String(row.metadata_json)),body:String(row.body),...(sources.length?{sources}:{})} as KnowledgeSnapshot;
  if(hash(canonicalJson(snapshot))!==row.snapshot_hash||knowledgeFingerprint(w,id,n,snapshot)!==row.fingerprint)p.fail('INVALID_STATE');
  const v:KnowledgeVersion={id,workspaceId:w,version:n,baseVersion:Number(row.base_version),snapshot,snapshotHash:String(row.snapshot_hash),fingerprint:String(row.fingerprint),reason:String(row.reason),actor:{kind:'local',id:String(row.actor_id),name:String(row.actor_name)},recordedAt:String(row.recorded_at),operationId:String(row.operation_id)};
  return {contract:'aurora.knowledge-version/1' as const,item,version:v};
 }
 function read<T>(fn:()=>T):T{const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const result=fn();if(own)db.exec('COMMIT');return result;}catch(e){if(own&&db.isTransaction)try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}p.fail('STORAGE_UNKNOWN');}throw e;}}
 return {
  sources:p.sources,
  nameMatches(space,value,excludeId){p.scope(space);const name=parse(()=>parseKnowledgeName(value));p.uuid(excludeId);const row=db.prepare("SELECT count(*) n FROM knowledge_assets a JOIN knowledge_versions v ON v.workspace_id=a.workspace_id AND v.knowledge_id=a.id AND v.version=a.current_version WHERE a.workspace_id=? AND a.id<>? AND json_extract(v.metadata_json,'$.name')=?").get(w,excludeId,name)!;return {contract:'aurora.knowledge-name-check/1',workspaceId:w,name,excludeId,matched:Number(row.n)};},
  get,version:(space,id,n)=>read(()=>version(space,id,n)),
  async confirm(value,signal){
   p.scope(value?.workspaceId);const input=parse(()=>parseKnowledgeWrite(value)),request={action:'knowledge-confirm',input};
   // Resolve the exact original before any later file access or current-baseline check.
   if(db.prepare('SELECT 1 FROM root_operations WHERE id=?').get(input.operationId))return p.operation(input.operationId,request,()=>p.fail('INVALID_STATE')) as KnowledgeReceipt;
   function baseline(){p.scope(input.workspaceId);const current=find(input.id);if(!current){if(input.expectedRevision||input.expectedVersion)p.fail('NOT_FOUND');return null;}if(current.revision!==input.expectedRevision||current.currentVersion!==input.expectedVersion)p.fail('REVISION_CONFLICT');version(w,input.id,input.baseVersion);return current;}
   baseline();const originals:StoredContent[]=[],sources:KnowledgeSourceSnapshot[]=[];
   for(const ref of input.snapshot.sources??[]){signal?.throwIfAborted();try{sources.push((await p.sources.read(w,ref,signal)).snapshot);}catch(e){if(e instanceof ContentError&&e.code!=='ABORTED')p.fail('INVALID_STATE');throw e;}}
   for(const id of input.snapshot.originals){signal?.throwIfAborted();if(!p.contents)p.fail('INVALID_STATE');try{const r=await p.contents.read(w,id,signal?{signal}:undefined);originals.push(r.content);}catch(e){if(e instanceof ContentError&&e.code!=='ABORTED')p.fail('INVALID_STATE');throw e;}}
   signal?.throwIfAborted();p.scope(w);const {sources:requestedSources,...fields}=input.snapshot;void requestedSources;
   const snapshot:KnowledgeSnapshot={...fields,originals,...(sources.length?{sources}:{})},snapshotHash=hash(canonicalJson(snapshot));
   return p.operation(input.operationId,request,()=>{
    signal?.throwIfAborted();const before=baseline();for(const source of sources)p.sources.verify(w,source);for(const c of originals){if(!p.contents||canonicalJson(p.contents.get(w,c.id))!==canonicalJson(c))p.fail('REVISION_CONFLICT');}
    if(before&&version(w,input.id,before.currentVersion).version.snapshotHash===snapshotHash)return {contract:'aurora.knowledge-receipt/1',workspaceId:w,operationId:input.operationId,id:input.id,action:'confirm',expectedRevision:input.expectedRevision,expectedVersion:input.expectedVersion,baseVersion:input.baseVersion,changed:false,item:before,version:version(w,input.id,before.currentVersion).version};
    if(before&&!input.reason.trim())p.fail('INVALID_INPUT');
    const n=(before?.currentVersion??0)+1,at=new Date().toISOString(),revision=(before?.revision??0)+1;
    if(before){const r=db.prepare('UPDATE knowledge_assets SET revision=?,current_version=?,updated_at=? WHERE workspace_id=? AND id=? AND revision=?').run(revision,n,at,w,input.id,before.revision);if(r.changes!==1)p.fail('REVISION_CONFLICT');}
    else db.prepare('INSERT INTO knowledge_assets VALUES(?,?,?,?,?,?)').run(input.id,w,revision,n,at,at);
    const {body,sources:acceptedSources,...metadata}=snapshot;void acceptedSources;
    db.prepare('INSERT INTO knowledge_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(w,input.id,n,input.baseVersion,body,JSON.stringify(metadata),snapshotHash,knowledgeFingerprint(w,input.id,n,snapshot),input.reason.trim(),p.actor.id,p.actor.name,at,input.operationId);
    originals.forEach((c,i)=>db.prepare('INSERT INTO knowledge_version_files VALUES(?,?,?,?,?)').run(w,input.id,n,i,c.id));
    sources.forEach((s,i)=>{const r=s.reference;db.prepare('INSERT INTO knowledge_version_sources VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(w,input.id,n,i,r.kind,r.version,r.kind==='knowledge'?r.id:null,r.kind==='delivery'?r.taskId:null,r.kind==='delivery'?r.deliveryId:null,r.kind==='delivery'?r.materialId:null,r.kind==='delivery'?r.contentId:null,r.kind==='delivery'?r.receiptId:null,JSON.stringify(s));});
    return {contract:'aurora.knowledge-receipt/1',workspaceId:w,operationId:input.operationId,id:input.id,action:'confirm',expectedRevision:input.expectedRevision,expectedVersion:input.expectedVersion,baseVersion:input.baseVersion,changed:true,item:get(w,input.id),version:version(w,input.id,n).version};
   });
  },
  directory(space,query){p.scope(space);const q=parse(()=>parseKnowledgeQuery(query));return read(()=>{
   const where=['a.workspace_id=?'],args:SQLInputValue[]=[w],m=(path:string)=>`json_extract(v.metadata_json,'$.${path}')`,like=(s:string)=>'%'+s.replace(/[\\%_]/gu,'\\$&')+'%';
   if(q.category){where.push(m('category')+'=?');args.push(q.category);}if(q.owner){where.push(m('owner')+'=?');args.push(q.owner);}if(q.tag){where.push(`EXISTS(SELECT 1 FROM json_each(v.metadata_json,'$.tags') WHERE value=?)`);args.push(q.tag);}
   if(q.q){const fields=[m('name'),m('summary'),m('category'),...(q.body?['v.body']:[])];where.push('('+fields.map(f=>`${f} LIKE ? ESCAPE '\\'`).join(' OR ')+` OR EXISTS(SELECT 1 FROM json_each(v.metadata_json,'$.tags') WHERE value LIKE ? ESCAPE '\\'))`);args.push(...Array(fields.length+1).fill(like(q.q)));}
   const from=' FROM knowledge_assets a JOIN knowledge_versions v ON v.workspace_id=a.workspace_id AND v.knowledge_id=a.id AND v.version=a.current_version WHERE '+where.join(' AND '),matched=Number(db.prepare('SELECT count(*) n'+from).get(...args)!.n),totalReadable=Number(db.prepare('SELECT count(*) n FROM knowledge_assets WHERE workspace_id=?').get(w)!.n);
   const rows=db.prepare(`SELECT a.*,${m('name')} name,${m('category')} category,${m('summary')} summary,${m('owner')} owner,${m('tags')} tags`+from+' ORDER BY a.updated_at DESC,a.id LIMIT ? OFFSET ?').all(...args,q.limit,q.offset);
   const items:KnowledgeListItem[]=rows.map(r=>({...asset(r),name:String(r.name),category:String(r.category) as KnowledgeListItem['category'],summary:String(r.summary),owner:r.owner===null?null:String(r.owner),tags:JSON.parse(String(r.tags)) as string[]}));
   return {contract:'aurora.knowledge-directory/1',workspaceId:w,query:q,totalReadable,matched,items,nextOffset:q.offset+items.length<matched?q.offset+items.length:null} satisfies KnowledgeDirectory;
  });},
  history(space,id,before){p.scope(space);if(before!==undefined&&!knowledgeInteger(before,1))p.fail('INVALID_INPUT');return read(()=>{const item=get(space,id),rows=db.prepare(`SELECT *,json_extract(metadata_json,'$.name') name FROM knowledge_versions WHERE workspace_id=? AND knowledge_id=? ${before?'AND version<?':''} ORDER BY version DESC LIMIT 21`).all(w,id,...(before?[before]:[])),more=rows.length>20;const versions=rows.slice(0,20).map(r=>({id,workspaceId:w,version:Number(r.version),baseVersion:Number(r.base_version),name:String(r.name),reason:String(r.reason),snapshotHash:String(r.snapshot_hash),fingerprint:String(r.fingerprint),actor:{kind:'local' as const,id:String(r.actor_id),name:String(r.actor_name)},recordedAt:String(r.recorded_at),operationId:String(r.operation_id)}));return {contract:'aurora.knowledge-history/1',item,versions,next:more?versions.at(-1)!.version:null} satisfies KnowledgeHistory;});},
  async original(space,id,n,contentId,signal){p.scope(space);p.uuid(contentId);const selected=version(space,id,n).version.snapshot.originals.find(c=>c.id===contentId);if(!selected||!p.contents)p.fail('NOT_FOUND');const result=await p.contents.read(w,contentId,signal?{signal}:undefined);p.scope(space);if(canonicalJson(result.content)!==canonicalJson(selected))p.fail('INVALID_STATE');return result;},
 };
}
