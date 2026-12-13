import type {DatabaseSync} from 'node:sqlite';
import {canonicalJson} from '../../shared/canonical-json.ts';
import {identifier,isIdentity,type CloudIdentity} from '../../shared/cloud.ts';
import {digest,uuid,type Publication,type ReleasedItem} from '../../shared/cloud-knowledge.ts';
import type {ReadPage,ReadQuery,ReadRow} from '../../shared/cloud-read.ts';
import {checksum,ServiceError} from './publications.ts';

export interface Audience{account:string;space:string;workspaceId:string;subject:string|null}
type Grant=CloudIdentity&{workspaceId:string;subject:string;id:string;hash:string};
type Hit={p:Publication;index:ReadRow['index'];matched:string;score:number};
const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase();
function cut(s:string,n:number){
 return n>0&&n<s.length&&/[\uDC00-\uDFFF]/u.test(s[n]!)?n-1:n;
}
// Search normalized text, but report offsets and slices only in original UTF-16 units.
function excerptStart(body:string,query:string){
 const fold=(s:string)=>s.normalize('NFKC').toLowerCase();
 const offset=fold(body).indexOf(norm(query));
 if(offset<=0)return 0;
 let lo=0,hi=body.length;
 while(lo<hi){
  const mid=Math.floor((lo+hi)/2);
  if(fold(body.slice(0,mid)).length>offset)hi=mid;
  else lo=mid+1;
 }
 return cut(body,Math.max(0,lo-51));
}
function matches(item:ReleasedItem,asset:string,terms:string[],q:ReadQuery){
 const needle=norm(q.query??'');
 if(q.semantic){
  const term=terms.find(t=>{const k=norm(t);return k&&(k.includes(needle)||k.length>1&&needle.includes(k));});
  return {score:term?1:0,matched:term??''};
 }
 if(!needle)return {score:1,matched:''};
 const parts=[item.name,asset,item.summary,...(q.body?[item.body]:[])];
 const pos=parts.findIndex(t=>norm(t).includes(needle));
 return {score:pos<0?0:4-pos,matched:['名称','编号','摘要','正文'][pos]??''};
}
export function readers(db:DatabaseSync){
 db.exec(`CREATE TABLE IF NOT EXISTS reader_grants(
  id TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE,account TEXT NOT NULL,space TEXT NOT NULL,workspaceId TEXT NOT NULL,
  subject TEXT NOT NULL,revoked TEXT,FOREIGN KEY(account,space,subject) REFERENCES recipients(account,space,id)) STRICT;
 CREATE TABLE IF NOT EXISTS delivery_log(
  realm TEXT NOT NULL,subject TEXT,at TEXT NOT NULL,operation TEXT NOT NULL,state TEXT NOT NULL,issued TEXT NOT NULL) STRICT;
 CREATE TRIGGER IF NOT EXISTS independent_grant BEFORE INSERT ON grants
 WHEN EXISTS(SELECT 1 FROM reader_grants WHERE hash=new.hash) BEGIN SELECT RAISE(ABORT,'grant conflict'); END;
 CREATE TRIGGER IF NOT EXISTS independent_reader BEFORE INSERT ON reader_grants
 WHEN EXISTS(SELECT 1 FROM grants WHERE hash=new.hash) BEGIN SELECT RAISE(ABORT,'grant conflict'); END;`);
 function reader(x:Grant){
  if(!isIdentity(x)||!uuid(x.workspaceId)||!identifier(x.id)||!identifier(x.subject)||!digest(x.hash))throw new ServiceError(400);
  if(!db.prepare(`INSERT INTO reader_grants SELECT ?,?,account,space,?,?,NULL FROM grants
   WHERE id=? AND account=? AND space=? AND revoked_at IS NULL`).run(x.id,x.hash,x.workspaceId,x.subject,x.grant,x.account,x.space).changes)throw new ServiceError(403);
 }
 function revokeReader(id:string){
  if(!identifier(id)||!db.prepare('UPDATE reader_grants SET revoked=coalesce(revoked,?) WHERE id=?').run(new Date().toISOString(),id).changes)throw new ServiceError(404);
 }
 function identify(hash:string){
  return db.prepare('SELECT account,space,workspaceId,subject FROM reader_grants WHERE hash=? AND revoked IS NULL').get(hash) as unknown as Audience|undefined;
 }
 const get=db.prepare(`SELECT item,edges,i.watermark FROM publications p LEFT JOIN publication_indexes i USING(realm,id)
  WHERE p.realm=? AND p.id=?`);
 function material(realm:string,p:Publication){
  const row=get.get(realm,p.id)!;
  const item=JSON.parse(String(row.item)) as ReleasedItem;
  if(checksum(item)!==p.digest)throw new ServiceError(503);
  const index=!row.watermark?'pending':row.watermark===p.digest?'ready':'stale';
  const allowed=new Set([item.name,item.conditions,...item.terms]);
  const terms=index!=='ready'?[]:(JSON.parse(String(row.edges)) as {term:string;publication:string}[])
   .filter(e=>e.publication===p.id&&allowed.has(e.term)&&e.term.trim()).map(e=>e.term);
  return {item,index,terms} as const;
 }
 function query(who:Audience,q:ReadQuery,guard:{until:string}):ReadPage{
  const {account,space,workspaceId,subject}=who,realm=canonicalJson([account,space,workspaceId]);
  const at=new Date().toISOString();
  const page:ReadPage={contract:'aurora.knowledge-read/1',workspaceId,subject,at,state:'empty',rows:[],next:null,total:0,indexed:0,available:0};
  const hits:Hit[]=[], stamps:string[]=[],latest=new Map<string,number>();
  let denial:ReadPage['state']='missing',expiry='';
  const rows=db.prepare(`SELECT p.summary,r.withdrawal,r.subject FROM publications p
   LEFT JOIN publication_rights r ON p.realm=r.realm AND p.id=r.id AND r.subject=?
   WHERE p.realm=? AND (? IS NULL OR p.asset=?) AND (? IS NULL OR p.id=?) ORDER BY p.rowid DESC`);
  for(const row of rows.iterate(subject,realm,q.assetId??null,q.assetId??null,q.publicationId??null,q.publicationId??null)){
   if(Date.now()-Date.parse(at)>2000)return {...page,state:'timeout',indexed:0,available:0};
   const p=JSON.parse(String(row.summary)) as Publication,a=p.access;
   if(subject!==null&&!row.subject||a.resource==='task'&&(a.taskId!==q.taskId||a.handoffId!==q.handoffId||!a.expiresAt)){
    denial='denied';continue;
   }
   if(q.version&&p.version!==q.version)continue;
   if(subject!==null?row.withdrawal:!db.prepare('SELECT 1 FROM publication_rights WHERE realm=? AND id=? AND withdrawal IS NULL').get(realm,p.id)){
    denial='withdrawn';continue;
   }
   if(a.expiresAt&&a.expiresAt<=at){denial='expired';continue;}
   if(a.expiresAt&&(!expiry||expiry>a.expiresAt))expiry=a.expiresAt;
   latest.set(p.assetId,Math.max(latest.get(p.assetId)??0,p.version));
   const {item,index,terms}=material(realm,p);
   stamps.push(p.id+p.digest+index+checksum(terms));page.available++;
   if(index==='ready')page.indexed++;
   const {matched,score}=matches(item,p.assetId,terms,q);
   if(score)hits.push({p,index,matched,score});
  }
  guard.until=expiry;
  if(expiry&&expiry<=new Date().toISOString())return {...page,state:'changed',available:0,indexed:0};
  const {cursor,...criteria}=q;
  const bind=checksum({who,criteria,stamps});
  const offset=Number(cursor?.split('.')[0]??0);
  if(cursor&&cursor!==offset+'.'+checksum([bind,offset]))return {...page,state:'changed'};
  const more=(n:number)=>n+'.'+checksum([bind,n]);
  const ordered=hits.filter(({p})=>q.history||latest.get(p.assetId)===p.version).sort((a,b)=>b.score-a.score);
  if(q.action==='resolve')ordered.splice(1);
  page.total=ordered.length;
  if(!ordered.length)page.state=q.publicationId?denial:'empty';
  else page.state='ok';
  if(q.semantic&&page.indexed<page.available)page.state=page.indexed?'partial':'not_indexed';
  const single=q.action==='read'||q.action==='relations';
  for(const {p,index,matched} of ordered.slice(single?0:offset,(single?0:offset)+10)){
   const {item,terms}=material(realm,p);
   let start=0,end=0,text='',concepts:string[]=[];
   if(q.action==='relations'){
    concepts=terms.slice(offset,offset+32);
    if(offset+concepts.length<terms.length)page.next=more(offset+concepts.length);
    if(index!=='ready')page.state='not_indexed';
   }else if(q.action==='read'||matched==='正文'){
    start=q.action==='read'?offset:excerptStart(item.body,q.query!);
    end=cut(item.body,Math.min(item.body.length,start+(q.action==='read'?8192:380)));
    text=item.body.slice(start,end);
    if(q.action==='read'&&end<item.body.length)page.next=more(end);
   }
   page.rows.push({publicationId:p.id,assetId:p.assetId,version:p.version,at:p.at,name:item.name,scope:item.scope,
    source:item.source,conditions:item.conditions,summary:item.summary,watermark:p.digest,index,terms:concepts,matched,
    text,start,end,length:item.body.length});
  }
  if(!single&&offset+page.rows.length<ordered.length)page.next=more(offset+page.rows.length);
  return page;
 }
 function log(who:Audience,q:ReadQuery,page:ReadPage,preview:boolean){
  db.prepare('INSERT INTO delivery_log VALUES(?,?,?,?,?,?)').run(canonicalJson([who.account,who.space,who.workspaceId]),who.subject,page.at,(preview?'preview:':'')+q.action,page.state,
   canonicalJson(page.rows.map(r=>[r.assetId,r.version,r.publicationId,r.scope,r.start,r.end])));
 }
 const revision=db.prepare('SELECT total_changes() AS n, data_version AS v FROM pragma_data_version');
 function prepare(who:Audience,q:ReadQuery,preview=false){
  const initial=canonicalJson(revision.get());
  const guard={until:''};
  let page=query(who,q,guard);
  return (cancelled:boolean)=>{
   // No awaiting between the last authorization check and the bounded HTTP reply.
   if(cancelled)page={...page,state:'cancelled',rows:[],total:0,indexed:0,available:0,next:null};
   else if(initial!==canonicalJson(revision.get())||guard.until&&guard.until<=new Date().toISOString())
    page=query(who,q,guard);
   log(who,q,page,preview);
   return page;
  };
 }
 return {reader,revokeReader,identify,prepare};
}
