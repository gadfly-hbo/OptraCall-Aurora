import type {DatabaseSync,SQLInputValue,SQLOutputValue} from 'node:sqlite';
import type {KnowledgeQuery,KnowledgeDirectory,KnowledgeSearch,KnowledgeListItem,KnowledgeSearchHit} from '../shared/knowledge-contracts.ts';
type Row=Record<string,SQLOutputValue>;
const metadata=(key:string)=>`json_extract(v.metadata_json,'$.${key}')`;
const state=(r:Row)=>({...(r.outbound_blocked===1?{outboundBlocked:true as const}:{}),archived:r.management_archived===1,retired:r.management_retired===1,retirementNote:r.management_note===null?null:r.management_note instanceof Uint8Array?Buffer.from(r.management_note).toString('utf8'):String(r.management_note)});
const stateFields='coalesce(m.archived,0) management_archived,coalesce(m.retired,0) management_retired,CAST(m.retirement_note AS BLOB) management_note,(SELECT o.blocked FROM knowledge_management_events e JOIN knowledge_outbound_events o ON o.event_id=e.id WHERE e.workspace_id=a.workspace_id AND e.knowledge_id=a.id ORDER BY e.asset_revision DESC LIMIT 1) outbound_blocked';
const text=(value:SQLOutputValue|undefined)=>value instanceof Uint8Array?Buffer.from(value).toString('utf8'):String(value);
const fields=`CAST(${metadata('name')} AS BLOB) name,${metadata('category')} category,CAST(${metadata('summary')} AS BLOB) summary,CAST(${metadata('owner')} AS BLOB) owner,${metadata('tags')} tags`;
const contentFields=(r:Row)=>({name:text(r.name),category:String(r.category) as KnowledgeListItem['category'],summary:text(r.summary),owner:r.owner===null?null:text(r.owner),tags:JSON.parse(String(r.tags)) as string[],management:state(r)});
export function knowledgeMetadataMatch(needle:'?'|'$metadataQuery'){
 const fields=[metadata('name'),metadata('summary'),metadata('category')];
 const match=(column:string)=>column+" LIKE "+needle+" ESCAPE '\\'";
 return '('+fields.map(match).join(' OR ')+" OR EXISTS(SELECT 1 FROM json_each(v.metadata_json,'$.tags') WHERE "+match('value')+'))';
}
export const knowledgeLike=(s:string)=>'%'+s.replace(/[\\%_]/gu,'\\$&')+'%';
import {provisionFilter} from './cloud/provision-projection.ts';
function selection(db:DatabaseSync,w:string,q:KnowledgeQuery,actor:string,history=false){
 const where=['a.workspace_id=?'],args:SQLInputValue[]=[w];
 if(q.provision){
  const ids=provisionFilter(db,w,actor,q.provision);
  where.push('a.id '+(q.provision==='local'?'NOT ':'')+'IN (SELECT value FROM json_each(?))');
  args.push(JSON.stringify([...ids]));
 }
 if(q.archive!=='all')where.push('coalesce(m.archived,0)='+(q.archive==='archived'?'1':'0'));
 if(q.category){where.push(metadata('category')+'=?');args.push(q.category);}if(q.owner){where.push(metadata('owner')+'=?');args.push(q.owner);}if(q.tag){where.push("EXISTS(SELECT 1 FROM json_each(v.metadata_json,'$.tags') WHERE value=?)");args.push(q.tag);}
 if(q.q){
  const pattern=knowledgeLike(q.q);
  const extra=q.extended?[metadata('scope'),...(q.body?[metadata('source')]:[])]:[];
  if(q.body)extra.push('v.body');
  where.push('('+knowledgeMetadataMatch('?')+extra.map(field=>" OR "+field+" LIKE ? ESCAPE '\\'").join('')+')');
  args.push(...Array(4+extra.length).fill(pattern));
 }
 const from=' FROM knowledge_assets a JOIN knowledge_versions v ON v.workspace_id=a.workspace_id AND v.knowledge_id=a.id'+(history?'':' AND v.version=a.current_version')+' LEFT JOIN knowledge_management_events m ON m.id=(SELECT id FROM knowledge_management_events m2 WHERE m2.workspace_id=a.workspace_id AND m2.knowledge_id=a.id ORDER BY asset_revision DESC LIMIT 1) WHERE '+where.join(' AND ');
 return {from,args};
}
export function queryKnowledgeDirectory(db:DatabaseSync,w:string,q:KnowledgeQuery,actor:string):KnowledgeDirectory{
 const {from,args}=selection(db,w,q,actor),matched=Number(db.prepare('SELECT count(*) n'+from).get(...args)!.n),totalReadable=Number(db.prepare('SELECT count(*) n FROM knowledge_assets WHERE workspace_id=?').get(w)!.n),order=q.sort==='name'?`${metadata('name')} COLLATE NOCASE,a.id`:'a.updated_at DESC,a.id';
 const rows=db.prepare('SELECT a.*,v.fingerprint,'+fields+','+stateFields+from+' ORDER BY '+order+' LIMIT ? OFFSET ?').all(...args,q.limit,q.offset),items=rows.map(r=>({id:String(r.id),workspaceId:w,revision:Number(r.revision),currentVersion:Number(r.current_version),createdAt:String(r.created_at),updatedAt:String(r.updated_at),fingerprint:String(r.fingerprint),...contentFields(r)}));
 return {contract:'aurora.knowledge-directory/1',workspaceId:w,query:q,totalReadable,matched,items,nextOffset:q.offset+items.length<matched?q.offset+items.length:null};
}
export function queryKnowledgeHistory(db:DatabaseSync,w:string,q:KnowledgeQuery,actor:string):KnowledgeSearch{
 const {from,args}=selection(db,w,q,actor,true),counts=db.prepare('SELECT count(*) n,count(DISTINCT a.id) assets'+from).get(...args)!,totalReadable=Number(db.prepare('SELECT count(*) n FROM knowledge_assets WHERE workspace_id=?').get(w)!.n),snippet=q.body&&!!q.q;
 // SQLite returns only a bounded, code-point-aligned excerpt. Large original
 // bodies are never materialized for every search row in the Node process.
 const projection=snippet?'instr(lower(v.body),lower(?)) hit_position,substr(v.body,max(1,instr(lower(v.body),lower(?))-60),180) fragment':'0 hit_position,NULL fragment',order=q.sort==='name'?`${metadata('name')} COLLATE NOCASE,a.id,v.version DESC`:'v.recorded_at DESC,a.id,v.version DESC';
 const rows=db.prepare('SELECT a.id,v.version,v.fingerprint,'+fields+','+stateFields+','+projection+from+' ORDER BY '+order+' LIMIT ? OFFSET ?').all(...(snippet?[q.q,q.q]:[]),...args,q.limit,q.offset),items:KnowledgeSearchHit[]=rows.map(r=>{const position=Number(r.hit_position),start=Math.max(0,position-61),text=String(r.fragment??'');return {id:String(r.id),version:Number(r.version),fingerprint:String(r.fingerprint),...contentFields(r),snippet:position>0?{text,start,end:start+Array.from(text).length,unit:'unicode-code-points'}:null};}),matchedVersions=Number(counts.n);
 return {contract:'aurora.knowledge-search/1',workspaceId:w,query:q,totalReadable,matchedAssets:Number(counts.assets),matchedVersions,items,nextOffset:q.offset+items.length<matchedVersions?q.offset+items.length:null};
}
