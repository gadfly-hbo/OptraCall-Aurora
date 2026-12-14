import type {DatabaseSync} from 'node:sqlite';

// A later note, archive, or new version never clears the asset-wide decision.
const latest=`SELECT o.blocked FROM knowledge_management_events e
 JOIN knowledge_outbound_events o ON o.event_id=e.id
 WHERE e.workspace_id=? AND e.knowledge_id=? AND e.asset_revision<=?
 ORDER BY e.asset_revision DESC LIMIT 1`;
export function outboundBlocked(db:DatabaseSync,w:string,id:string,revision=Number.MAX_SAFE_INTEGER){
 return db.prepare(latest).get(w,id,revision)?.blocked===1;
}
