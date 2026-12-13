import {createHash} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import {canonicalJson} from '../../shared/canonical-json.ts';
import {identifier,isIdentity,type CloudIdentity} from '../../shared/cloud.ts';
import {validChange,affected as preview,uuid,record,exact,digest as isHash,type ReleasedItem,type CloudAck,type CloudCatalogue,type Publication,type Subject} from '../../shared/cloud-knowledge.ts';

export function checksum(x:unknown){return createHash('sha256').update(canonicalJson(x)).digest('hex');}
export class ServiceError extends Error{
 status:number;
 constructor(status:number){super('Knowledge request rejected');this.status=status;}
}
const realm=(p:CloudIdentity,w:string)=>canonicalJson([p.account,p.space,w]);

export function publications(db:DatabaseSync){
 db.exec('CREATE TABLE IF NOT EXISTS recipients(account TEXT,space TEXT,id TEXT,name TEXT NOT NULL,kind TEXT NOT NULL,PRIMARY KEY(account,space,id),FOREIGN KEY(account,space) REFERENCES memberships(account,space)) STRICT;'+
  'CREATE TABLE IF NOT EXISTS publication_operations(seq INTEGER PRIMARY KEY AUTOINCREMENT,realm TEXT NOT NULL,id TEXT NOT NULL,asset TEXT NOT NULL,action TEXT NOT NULL,digest TEXT NOT NULL,receipt TEXT,UNIQUE(realm,id)) STRICT;'+
  'CREATE INDEX IF NOT EXISTS publication_history ON publication_operations(realm,asset,action,seq);'+
  'CREATE TABLE IF NOT EXISTS publications(realm TEXT,id TEXT,asset TEXT NOT NULL,item TEXT NOT NULL,summary TEXT NOT NULL,PRIMARY KEY(realm,id),FOREIGN KEY(realm,id) REFERENCES publication_operations(realm,id)) STRICT;'+
  'CREATE TABLE IF NOT EXISTS publication_indexes(realm TEXT,id TEXT,watermark TEXT NOT NULL,edges TEXT NOT NULL,PRIMARY KEY(realm,id),FOREIGN KEY(realm,id) REFERENCES publications(realm,id)) STRICT;'+
  'CREATE TABLE IF NOT EXISTS publication_rights(realm TEXT,id TEXT,subject TEXT,withdrawal TEXT,PRIMARY KEY(realm,id,subject),FOREIGN KEY(realm,id) REFERENCES publications(realm,id),FOREIGN KEY(realm,withdrawal) REFERENCES publication_operations(realm,id)) STRICT;');
 function subject(s:Subject&CloudIdentity){
  if(!isIdentity(s)||!identifier(s.id)||typeof s.name!=='string'||!s.name.trim()||s.name.length>120||
     !['person','application'].includes(s.kind))throw new ServiceError(400);
  if(!db.prepare('SELECT 1 FROM grants WHERE id=? AND account=? AND space=? AND revoked_at IS NULL').get(s.grant,s.account,s.space))throw new ServiceError(403);
  db.prepare('INSERT INTO recipients VALUES(?,?,?,?,?)').run(s.account,s.space,s.id,s.name,s.kind);
 }
 function recipients(p:CloudIdentity){
  return db.prepare('SELECT id,name,kind FROM recipients WHERE account=? AND space=? ORDER BY id').all(p.account,p.space) as unknown as Subject[];
 }
 function list(r:string,at:string,asset?:string){
  const rows=db.prepare('SELECT summary FROM publications WHERE realm=?'+(asset?' AND asset=?':'')+' ORDER BY rowid DESC').all(r,...asset?[asset]:[]);
  const index=db.prepare('SELECT watermark FROM publication_indexes WHERE realm=? AND id=?');
  const grants=db.prepare('SELECT subject FROM publication_rights WHERE realm=? AND id=? AND withdrawal IS NOT NULL ORDER BY subject');
  return rows.map(row=>{
   const item:Publication=JSON.parse(String(row.summary));
   item.withdrawn=grants.all(r,item.id).map(g=>String(g.subject));
   item.active=item.access.expiresAt&&item.access.expiresAt<=at?[]:item.access.subjects.filter(s=>!item.withdrawn.includes(s));
   if(!item.active.length)item.index='retired';
   else if(index.get(r,item.id)?.watermark===item.digest)item.index='ready';
   return item;
  });
 }
 function directory(p:CloudIdentity,w:string):CloudCatalogue{
  if(!uuid(w))throw new ServiceError(400);
  const r=realm(p,w),checkedAt=new Date().toISOString();
  const barriers=Object.fromEntries(db.prepare("SELECT asset,MAX(seq) seq FROM publication_operations WHERE realm=? AND action='withdraw' GROUP BY asset").all(r).map(row=>[String(row.asset),Number(row.seq)]));
  const sequence=Number(db.prepare('SELECT MAX(seq) n FROM publication_operations WHERE realm=?').get(r)?.n??0);
  return {contract:'aurora.cloud-knowledge/1',workspaceId:w,identity:p,subjects:recipients(p),checkedAt,sequence,
   publications:list(r,checkedAt),barriers};
 }
 function original(p:CloudIdentity,w:string,id:string):CloudAck|null{
  if(!uuid(w)||!uuid(id))throw new ServiceError(400);
  const row=db.prepare('SELECT receipt FROM publication_operations WHERE realm=? AND id=?').get(realm(p,w),id);
  return row?JSON.parse(String(row.receipt)):null;
 }
 function apply(p:CloudIdentity,input:unknown):CloudAck{
  if(!validChange(input))throw new ServiceError(400);
  if(canonicalJson(p)!==canonicalJson(input.identity))throw new ServiceError(403);
  const {workspaceId,assetId,operationId,actorId,action}=input,r=realm(p,workspaceId);
  const digest=checksum(input);
  db.exec('BEGIN IMMEDIATE');
  try{
   const prior=original(p,workspaceId,operationId);
   if(prior){
    if(prior.digest!==digest)throw new ServiceError(409);
    db.exec('COMMIT');return prior;
   }
   const at=new Date().toISOString(),affected:string[]=[];
   const sequence=Number(db.prepare('INSERT INTO publication_operations(realm,id,asset,action,digest) VALUES(?,?,?,?,?)').run(r,operationId,assetId,action,digest).lastInsertRowid);
   if(input.action==='publish'){
    const {item,access}=input;
    const last=db.prepare("SELECT MAX(seq) n FROM publication_operations WHERE realm=? AND asset=? AND action='withdraw'").get(r,assetId);
    if(input.barrier!==Number(last?.n??0))throw new ServiceError(409);
    const allowed=new Set(recipients(p).map(s=>s.id));
    if(access.subjects.some(s=>!allowed.has(s))||access.expiresAt&&access.expiresAt<=at)throw new ServiceError(403);
    const {version,name,fingerprint,scope}=item;
    const summary:Omit<Publication,'active'|'withdrawn'>={id:operationId,assetId,actorId,at,version,name,fingerprint,scope,access,digest:checksum(item),index:'pending'};
    db.prepare('INSERT INTO publications VALUES(?,?,?,?,?)').run(r,operationId,assetId,canonicalJson(item),canonicalJson(summary));
    const add=db.prepare('INSERT INTO publication_rights VALUES(?,?,?,NULL)');
    for(const subject of access.subjects)add.run(r,operationId,subject);
    affected.push(operationId);
   }else{
    const target=input.target;
    const remove=db.prepare('UPDATE publication_rights SET withdrawal=? WHERE realm=? AND id=? AND subject=? AND withdrawal IS NULL');
    const rows=list(r,at,assetId);
    const scope=preview(rows,assetId,target);
    if(checksum(scope)!==checksum(input.expected))throw new ServiceError(409);
    for(const row of rows){
     if(!scope.some(entry=>entry.id===row.id))continue;
     const selected=target.kind==='grant'?target.subjects:row.active;
     if(selected.some(id=>!row.active.includes(id)))throw new ServiceError(409);
     if(!selected.length)continue;
     for(const subject of selected)remove.run(operationId,r,row.id,subject);
     affected.push(row.id);
    }
    if(!affected.length)throw new ServiceError(409);
   }
   const ack:CloudAck={contract:'aurora.cloud-knowledge-receipt/1',operationId,workspaceId,assetId,actorId,identity:p,action,digest,sequence,at,affected};
   db.prepare('UPDATE publication_operations SET receipt=? WHERE seq=?').run(canonicalJson(ack),sequence);
   db.exec('COMMIT');return ack;
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 function buildIndex(p:CloudIdentity,x:unknown){
  if(!record(x)||!exact(x,'identity workspaceId publicationId watermark projection')||!isIdentity(x.identity)||
   checksum(p)!==checksum(x.identity)||!uuid(x.workspaceId)||!uuid(x.publicationId)||!isHash(x.watermark))throw new ServiceError(400);
  const r=realm(p,x.workspaceId),id=x.publicationId;
  const row=db.prepare('SELECT asset,item FROM publications WHERE realm=? AND id=?').get(r,id);
  if(!row||!list(r,new Date().toISOString(),String(row.asset)).some(s=>s.id===id&&s.active.length))throw new ServiceError(409);
  const item:ReleasedItem=JSON.parse(String(row.item));
  if(checksum(item)!==x.watermark)throw new ServiceError(409);
  const allowed=new Set([item.name,item.conditions,...item.terms]);
  const projection=x.projection;
  if(!record(projection)||projection.version!=='0.7.0'||!Array.isArray(projection.edges)||!projection.edges.length||
     projection.edges.length>allowed.size+2||!projection.edges.every(e=>record(e)&&exact(e,'term node publication')&&
      typeof e.term==='string'&&allowed.has(e.term)&&isHash(e.node)&&e.publication===id))throw new ServiceError(400);
  db.prepare('INSERT INTO publication_indexes VALUES(?,?,?,?) ON CONFLICT(realm,id) DO UPDATE SET watermark=excluded.watermark,edges=excluded.edges').run(
   r,id,x.watermark,canonicalJson(projection.edges));
  return {publicationId:id,watermark:x.watermark,version:projection.version};
 }
 return {subject,directory,original,apply,buildIndex};
}
