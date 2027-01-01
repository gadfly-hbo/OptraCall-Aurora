// S09 pre-upgrade evidence only. No product entry point, migration, workspace
// initializer, message text, credential store, network or external process.
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {lstatSync,realpathSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {generation,regular} from '../../src/server/workspace-generation.ts';

const fingerprint=value=>value===null?null:createHash('sha256').update(String(value)).digest('hex');
const category=(value,allowed)=>allowed.includes(value)?value:'unverified';
export function inventory(root){
 if(realpathSync(root)!==root||!lstatSync(root).isDirectory())throw Error('Invalid inventory root');
 const {dir,token}=generation(root),file=join(dir,'aurora.sqlite');
 const stat=regular(file);
 if(!stat.size||stat.uid!==process.getuid())throw Error('Unverified workspace');
 for(const suffix of ['-wal','-shm','-journal'])if(lstatSync(file+suffix,{throwIfNoEntry:false}))regular(file+suffix);
 const db=new DatabaseSync(file,{readOnly:true,allowExtension:false});
 try{
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN');
  const schema=db.prepare('PRAGMA user_version').get().user_version;
  if(schema!==35&&schema!==36&&schema!==37&&schema!==38)throw Error('Inventory schema not verified');
  const all=sql=>db.prepare(sql).all();
  const keys=row=>({workspace:fingerprint(row.workspace_id),task:fingerprint(row.task_id),handoff:fingerprint(row.handoff_id),operation:fingerprint(row.operation_id)});
  const handoffs=all(`SELECT h.workspace_id,h.task_id,h.id AS handoff_id,h.operation_id,h.brief_version,t.status,
   c.current_handoff_id=h.id AS active,c.adopted_handoff_id=h.id AS adopted,
   EXISTS(SELECT 1 FROM collaboration_facts f WHERE f.handoff_id=h.id AND f.kind='sent') AS sent
   FROM handoffs h JOIN tasks t ON h.workspace_id=t.workspace_id AND h.task_id=t.id
   LEFT JOIN collaboration_heads c ON c.workspace_id=t.workspace_id AND c.task_id=t.id ORDER BY h.id`)
   .map(r=>({...keys(r),version:r.brief_version,active:!!r.active,adopted:!!r.adopted,sent:!!r.sent,
    status:category(r.status,['draft','ready','queued','running','review','changes','done','terminated'])}));
  const intents=all('SELECT workspace_id,task_id,handoff_id,operation AS operation_id,state FROM market_intents ORDER BY operation')
   .map(r=>({...keys(r),state:category(r.state,['pending','unknown','confirmed','cancelled','conflict'])}));
  const receipts=all('SELECT workspace_id,task_id,handoff_id,operation AS operation_id FROM market_receipts ORDER BY operation').map(keys);
  const entries=all(`SELECT m.workspace_id,m.task_id,m.id, json_extract(m.payload,'$.handoffId') handoff_id,
   json_extract(m.payload,'$.mode') mode,json_extract(m.payload,e.fullkey||'.key') operation_id,
   json_extract(m.payload,e.fullkey||'.status') state,json_extract(m.payload,e.fullkey||'.recorded') recorded,CASE WHEN typeof(e.key)='integer' THEN e.key END AS position
   FROM agent_mail_records m LEFT JOIN json_each(m.payload,'$.entries') e ON true
   WHERE m.kind='thread' ORDER BY m.id,e.key`).map(r=>({...keys(r),thread:fingerprint(r.id),position:r.position,recorded:r.recorded===1,
    mode:category(r.mode,['invite','direct','notice']),state:category(r.state,['pending','unknown','failed','sent','check','excluded','applied','partial'])}));
  const deliveries=all(`SELECT d.workspace_id,d.task_id,d.handoff_id,d.operation_id,d.version,d.delivery_id,
   (SELECT decision FROM delivery_reviews r WHERE r.delivery_id=d.delivery_id AND r.version=d.version ORDER BY task_revision DESC LIMIT 1) AS decision
   FROM delivery_versions d WHERE d.handoff_id IS NOT NULL ORDER BY d.delivery_id,d.version`)
   .map(r=>({...keys(r),delivery:fingerprint(r.delivery_id),version:r.version,decision:category(r.decision,[null,'supplement','accepted','rejected'])}));
  const requests=all('SELECT workspace_id,task_id,handoff_id,operation_id,kind FROM collaboration_requests ORDER BY id')
   .map(r=>({...keys(r),kind:category(r.kind,['stop','withdraw','clarification'])}));
  const facts=all('SELECT workspace_id,task_id,handoff_id,operation_id,kind FROM collaboration_facts ORDER BY task_id,revision')
   .map(r=>({...keys(r),kind:category(r.kind,['copied','exported','sent','resend','received','accepted','started','adopted','declined','expired','stopped','withdrawn','progress','blocked','unblocked','paused','resumed','local_terminated'])}));
  const counts={};
  for(const table of ['handoffs','handoff_contents','collaboration_facts','collaboration_requests','collaboration_request_events','market_intents','market_receipts','delivery_reviews','delivery_gaps','gap_communications']){
   counts[table]=db.prepare('SELECT count(*) AS n FROM '+table).get().n;
  }
  for(const kind of ['thread','seal','contact'])counts[kind]=db.prepare('SELECT count(*) AS n FROM agent_mail_records WHERE kind=?').get(kind).n;
  const files=[...new Set([root,dir])].map(base=>{
   const names=readdirSync(base);
   return {sender:names.includes('agent-mail-sender'),devices:names.includes('agent-mail-devices'),
    native:names.filter(name=>/^agent-mail-native-[a-f0-9]{64}$/.test(name)).length,
    runnerDirectory:names.includes('agent-mail-runner'),deviceLedgers:names.filter(name=>/^my-devices-[a-f0-9]{24}$/.test(name)).length};
  });
  if(generation(root).dir!==dir||regular(file).ino!==stat.ino||counts.handoffs!==handoffs.length||
    counts.thread!==new Set(entries.map(e=>e.thread)).size)throw Error('Inventory changed or incomplete');
  return {schema,restored:!!token,counts,handoffs,intents,receipts,entries,deliveries,requests,facts,files};
 }finally{db.close();}
}
