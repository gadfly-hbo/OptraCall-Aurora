import {restrictedMethod} from './knowledge-impact.ts';
import {readPolicy} from './assistant-policy.ts';
import {outboundBlocked} from './knowledge-outbound.ts';
import {randomUUID} from 'node:crypto';import type {DatabaseSync,SQLOutputValue} from 'node:sqlite';
import type {KnowledgeAsset,KnowledgeDetail} from '../shared/knowledge-contracts.ts';
import {parseKnowledgeManagement} from '../shared/knowledge-management-contracts.ts';
import type {KnowledgeManagementCommands,KnowledgeManagementState,KnowledgeManagementEvent,KnowledgeManagementReceipt,KnowledgeKnownReferences} from '../shared/knowledge-management-contracts.ts';
import {knowledgeInteger,KnowledgeInputError} from '../shared/knowledge-input.ts';
import type {LocalActor} from '../shared/root-contracts.ts';import type {RootErrorCode,RootStoredResult} from './root-commands.ts';
type Row=Record<string,SQLOutputValue>;
// Node25 text reads terminate at embedded NUL; decode stored UTF-8 bytes explicitly.
const text=(value:SQLOutputValue|undefined)=>value instanceof Uint8Array?Buffer.from(value).toString('utf8'):String(value);
const eventColumns='id,workspace_id,knowledge_id,asset_revision,base_version,action,CAST(text AS BLOB) text,archived,retired,CAST(retirement_note AS BLOB) retirement_note,actor_id,actor_name,recorded_at,operation_id,(SELECT blocked FROM knowledge_outbound_events WHERE event_id=knowledge_management_events.id) outbound_change';
interface Port {workspaceId:string;actor:LocalActor;scope(w:unknown):void;uuid(x:unknown):string;fail(code:RootErrorCode):never;operation<T extends RootStoredResult>(id:string,input:object,fn:()=>T):T;get(w:string,id:string):KnowledgeAsset;version(w:string,id:string,n:number):KnowledgeDetail}
export function createKnowledgeManagement(db:DatabaseSync,p:Port):KnowledgeManagementCommands{
 const w=p.workspaceId;
 function read<T>(fn:()=>T):T{const own=!db.isTransaction;if(own)db.exec('BEGIN');try{const result=fn();if(own)db.exec('COMMIT');return result;}catch(e){if(own&&db.isTransaction)try{db.exec('ROLLBACK');}catch{try{db.close();}catch{}p.fail('STORAGE_UNKNOWN');}throw e;}}
 const state=(row:Row|undefined):KnowledgeManagementState=>({...(row&&outboundBlocked(db,w,String(row.knowledge_id),Number(row.asset_revision))?{outboundBlocked:true}:{}),archived:row?.archived===1,retired:row?.retired===1,retirementNote:row?.retirement_note===undefined||row.retirement_note===null?null:text(row.retirement_note)});
 function current(id:string){return state(db.prepare('SELECT knowledge_id,asset_revision,archived,retired,CAST(retirement_note AS BLOB) retirement_note FROM knowledge_management_events WHERE workspace_id=? AND knowledge_id=? ORDER BY asset_revision DESC LIMIT 1').get(w,id));}
 function event(row:Row):KnowledgeManagementEvent{return {id:String(row.id),workspaceId:w,knowledgeId:String(row.knowledge_id),revision:Number(row.asset_revision),version:Number(row.base_version),action:row.outbound_change===1?'restrict':row.outbound_change===0?'unrestrict':row.action as KnowledgeManagementEvent['action'],text:text(row.text),state:state(row),actor:{kind:'local',id:String(row.actor_id),name:String(row.actor_name)},recordedAt:String(row.recorded_at),operationId:String(row.operation_id)};}
 return {
  view(space,id,version){p.scope(space);return read(()=>({contract:'aurora.knowledge-management/1',workspaceId:w,id,item:p.get(w,id),state:current(id),...(restrictedMethod(db,w,p.actor.id,id,version??p.get(w,id).currentVersion,readPolicy(db,w,p.actor.id).limits)?{restricted:true}:{})}));},
  write(value,signal){p.scope(value?.workspaceId);let input;try{input=parseKnowledgeManagement(value);}catch(e){if(e instanceof KnowledgeInputError)p.fail('INVALID_INPUT');throw e;}
   return p.operation(input.operationId,{action:'knowledge-management',input},()=>{
    signal?.throwIfAborted();const before=p.get(w,input.id);if(before.revision!==input.expectedRevision||before.currentVersion!==input.expectedVersion)p.fail('REVISION_CONFLICT');p.version(w,input.id,input.baseVersion);
    const prior=current(input.id),next={...prior};if(input.action==='archive')next.archived=true;if(input.action==='unarchive')next.archived=false;if(input.action==='retire'){next.retired=true;next.retirementNote=input.text;}if(input.action==='restore'){next.retired=false;next.retirementNote=null;}
    const policy=input.action==='restrict'||input.action==='unrestrict';
    if(input.action==='restrict')next.outboundBlocked=true;
    if(input.action==='unrestrict')delete next.outboundBlocked;
    const changed=!!input.text||next.archived!==prior.archived||next.retired!==prior.retired||next.retirementNote!==prior.retirementNote;
    const receipt=(item:KnowledgeAsset,event:KnowledgeManagementEvent|null):KnowledgeManagementReceipt=>({contract:'aurora.knowledge-management-receipt/1',workspaceId:w,id:input.id,operationId:input.operationId,action:input.action,expectedRevision:input.expectedRevision,expectedVersion:input.expectedVersion,baseVersion:input.baseVersion,text:input.text,changed,item,state:next,event});
    if(!changed)return receipt(before,null);if(before.revision===Number.MAX_SAFE_INTEGER)p.fail('INVALID_STATE');const at=new Date().toISOString(),revision=before.revision+1,id=randomUUID();
    if(db.prepare('UPDATE knowledge_assets SET revision=?,updated_at=? WHERE workspace_id=? AND id=? AND revision=?').run(revision,at,w,input.id,before.revision).changes!==1)p.fail('REVISION_CONFLICT');
    db.prepare('INSERT INTO knowledge_management_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,w,input.id,revision,input.baseVersion,policy?'note':input.action,input.text,Number(next.archived),Number(next.retired),next.retirementNote,p.actor.id,p.actor.name,at,input.operationId);
    if(policy)db.prepare('INSERT INTO knowledge_outbound_events(event_id,blocked) VALUES(?,?)').run(id,Number(!!next.outboundBlocked));
    return receipt(p.get(w,input.id),event(db.prepare('SELECT '+eventColumns+' FROM knowledge_management_events WHERE id=?').get(id)!));
   });
  },
  history(space,id,before){p.scope(space);if(before!==undefined&&!knowledgeInteger(before,1))p.fail('INVALID_INPUT');return read(()=>{const item=p.get(w,id),rows=db.prepare(`SELECT ${eventColumns} FROM knowledge_management_events WHERE workspace_id=? AND knowledge_id=? ${before===undefined?'':'AND asset_revision<?'} ORDER BY asset_revision DESC LIMIT 21`).all(w,id,...(before===undefined?[]:[before])),events=rows.slice(0,20).map(event);return {contract:'aurora.knowledge-management-history/1',workspaceId:w,id,item,events,next:rows.length>20?events.at(-1)!.revision:null};});},
  references(space,id,n,offset=0){p.scope(space);if(!knowledgeInteger(offset)||offset>1000000)p.fail('INVALID_INPUT');return read(()=>{const target=p.version(w,id,n).version,from=" FROM knowledge_version_sources WHERE workspace_id=? AND source_kind='knowledge' AND source_knowledge_id=? AND source_version=? AND json_extract(snapshot_json,'$.reference.fingerprint')=?",args=[w,id,n,target.fingerprint],total=Number(db.prepare('SELECT count(*) n'+from).get(...args)!.n),rows=db.prepare('SELECT knowledge_id,version'+from+' ORDER BY knowledge_id,version DESC LIMIT 20 OFFSET ?').all(...args,offset),items:KnowledgeKnownReferences['items']=rows.map(row=>{const sourceId=String(row.knowledge_id),version=Number(row.version);try{const v=p.version(w,sourceId,version).version;return {state:'ready',id:sourceId,version,name:v.snapshot.name,fingerprint:v.fingerprint};}catch(e){if(e&&typeof e==='object'&&'code'in e&&['FORBIDDEN','STORAGE_UNKNOWN'].includes(String(e.code)))throw e;return {state:'unavailable',id:sourceId,version};}});return {contract:'aurora.knowledge-known-references/1',workspaceId:w,id,version:n,fingerprint:target.fingerprint,offset,total,items,nextOffset:offset+items.length<total?offset+items.length:null,scope:'local-knowledge-source-links',unknownScope:['跨域消费者按REFS继续接线','外部复制与提供范围未核']};});},
 };
}
