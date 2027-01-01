import {createHash,randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import {uuid} from '../shared/cloud-knowledge.ts';
import {RootCommandError,type RootErrorCode} from './root-commands.ts';
import {runTransaction} from './reliable-operations.ts';

// Exercised in isolation until backup validation and migrations can ship together.
export const GSA_DRAFT_SCHEMA=`
CREATE TABLE gsa_drafts(
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL, generation TEXT NOT NULL,
 conversation TEXT NOT NULL, target TEXT NOT NULL, binding TEXT NOT NULL,
 head INTEGER NOT NULL CHECK(head>0),
 discarded INTEGER NOT NULL DEFAULT 0 CHECK(discarded IN (0,1)),
 UNIQUE(workspace_id,actor_id,generation,conversation)
) STRICT;
CREATE TABLE gsa_revisions(
 draft_id TEXT NOT NULL REFERENCES gsa_drafts(id), revision INTEGER NOT NULL CHECK(revision>0),
 restored_from INTEGER, content TEXT NOT NULL, digest TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(draft_id,revision),
 FOREIGN KEY(draft_id,restored_from) REFERENCES gsa_revisions(draft_id,revision)
) STRICT;
CREATE TABLE gsa_conflicts(
 id INTEGER PRIMARY KEY, draft_id TEXT NOT NULL, base INTEGER NOT NULL, content TEXT NOT NULL,
 digest TEXT NOT NULL, created_at TEXT NOT NULL,
 FOREIGN KEY(draft_id,base) REFERENCES gsa_revisions(draft_id,revision)
) STRICT;`;

interface Owner {workspaceId:string;actorId:string;generation:string}
type Target={caseId:string;version:number}|null;
interface Content {intent:string;constraints:string[];questions:string[]}
function fail(code:RootErrorCode):never{throw new RootCommandError(code);}
function positive(n:unknown):n is number{return typeof n==='number'&&Number.isSafeInteger(n)&&n>0;}
function validTarget(x:Target){
 return x===null||!!x&&Object.keys(x).sort().join(',')==='caseId,version'&&uuid(x.caseId)&&positive(x.version);
}
function validContent(x:Content){
 const list=(v:string[])=>Array.isArray(v)&&v.every(s=>typeof s==='string');
 return !!x&&Object.keys(x).sort().join(',')==='constraints,intent,questions'&&
  typeof x.intent==='string'&&!!x.intent.trim()&&list(x.constraints)&&list(x.questions);
}
function parse<T>(raw:unknown,valid:(value:T)=>boolean):T{
 if(typeof raw==='string'){
  try{const value=JSON.parse(raw);if(valid(value))return value;}catch{/* Invalid persisted JSON. */}
 }
 return fail('INVALID_STATE');
}
function digest(id:string,n:number,raw:string){
 return createHash('sha256').update(JSON.stringify([id,n,raw])).digest('hex');
}

export function gsaDrafts(db:DatabaseSync,owner:Owner,currentGeneration:()=>string){
 const {workspaceId,actorId,generation}=owner;
 if(!uuid(workspaceId)||typeof actorId!=='string'||!actorId.trim()||generation!==''&&!uuid(generation))fail('INVALID_INPUT');
 const scope=[workspaceId,actorId,generation];
 // Corruption check only. The active Host and owner query establish access.
 function binding(id:string,conversation:string,target:Target){
  return createHash('sha256').update(JSON.stringify([...scope,id,conversation,target])).digest('hex');
 }
 function active(){if(currentGeneration()!==generation)fail('REVISION_CONFLICT');}
 function write<T>(action:()=>T){
  return runTransaction(db,()=>{active();return action();},fail);
 }
 function create(conversation:string,target:Target,content:Content){
  return write(()=>{
   if(!uuid(conversation)||!validTarget(target)||!validContent(content))fail('INVALID_INPUT');
   const id=randomUUID();
   db.prepare('INSERT INTO gsa_drafts(id,workspace_id,actor_id,generation,conversation,target,binding,head) VALUES(?,?,?,?,?,?,?,1)')
    .run(id,...scope,conversation,JSON.stringify(target),binding(id,conversation,target));
   insert(id,1,content,null);
   return id;
  });
 }
 function insert(id:string,n:number,content:Content,from:number|null){
  const raw=JSON.stringify(content);
  db.prepare('INSERT INTO gsa_revisions(draft_id,revision,restored_from,content,digest,created_at) VALUES(?,?,?,?,?,?)')
   .run(id,n,from,raw,digest(id,n,raw),new Date().toISOString());
 }
 function decode(id:string,n:number,raw:unknown,hash:unknown){
  if(typeof raw!=='string'||digest(id,n,raw)!==hash)fail('INVALID_STATE');
  return parse(raw,validContent);
 }
 function read(id:string,revision?:number){
  active();
  const row=db.prepare(`SELECT head,conversation,target,binding,
    (SELECT max(revision) FROM gsa_revisions WHERE draft_id=d.id) AS latest
    FROM gsa_drafts d WHERE id=? AND workspace_id=? AND actor_id=? AND generation=? AND discarded=0`)
   .get(id,...scope);
  if(!row)fail('NOT_FOUND');
  const target=parse(row.target,validTarget);
  if(!positive(row.head)||row.head!==row.latest||!uuid(row.conversation)||
     row.binding!==binding(id,row.conversation,target))fail('INVALID_STATE');
  const n=revision===undefined?row.head:revision;
  if(!positive(n)||n>row.head)fail('REVISION_CONFLICT');
  const saved=db.prepare('SELECT content,digest FROM gsa_revisions WHERE draft_id=? AND revision=?').get(id,n);
  if(!saved)fail('INVALID_STATE');
  return {conversation:row.conversation,target,revision:n,content:decode(id,n,saved.content,saved.digest)};
 }
 function advance(id:string,head:number,content:Content,from:number|null){
  if(!positive(head+1))fail('INVALID_STATE');
  insert(id,head+1,content,from);
  const update=db.prepare('UPDATE gsa_drafts SET head=head+1 WHERE id=? AND head=? AND discarded=0').run(id,head);
  if(update.changes!==1)fail('REVISION_CONFLICT');
  return head+1;
 }
 function save(id:string,expected:number,content:Content){
  return write(()=>{
   const {revision}=read(id);
   if(!validContent(content))fail('INVALID_INPUT');
   if(expected!==revision){
    if(!positive(expected)||expected>revision)fail('REVISION_CONFLICT');
    read(id,expected);
    const raw=JSON.stringify(content);
    db.prepare('INSERT INTO gsa_conflicts(draft_id,base,content,digest,created_at) VALUES(?,?,?,?,?)')
     .run(id,expected,raw,digest(id,expected,raw),new Date().toISOString());
    return {status:'conflict' as const,revision};
   }
   return {status:'saved' as const,revision:advance(id,revision,content,null)};
  });
 }
 function conflicts(id:string){
  const {revision}=read(id);
  return db.prepare('SELECT base,content,digest FROM gsa_conflicts WHERE draft_id=? ORDER BY id').all(id).map(row=>{
   if(!positive(row.base)||row.base>=revision)fail('INVALID_STATE');
   return {base:row.base,content:decode(id,row.base,row.content,row.digest)};
  });
 }
 function restore(id:string,expected:number,from:number){
  return write(()=>{
   if(read(id).revision!==expected||!positive(from)||from>=expected)fail('REVISION_CONFLICT');
   return advance(id,expected,read(id,from).content,from);
  });
 }
 function discard(id:string,expected:number){
  write(()=>{
   if(read(id).revision!==expected)fail('REVISION_CONFLICT');
   db.prepare('UPDATE gsa_drafts SET discarded=1 WHERE id=? AND head=?').run(id,expected);
  });
 }
 return {create,read,save,conflicts,restore,discard};
}
