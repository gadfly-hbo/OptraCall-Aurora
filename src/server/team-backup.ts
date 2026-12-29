import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {validateDatabase} from './core-storage.ts';
import {RequestError} from './collaboration-http.ts';

const team="id GLOB 'team/v1/*' AND actor_id GLOB 'team/v1/*'";

// Called only under the live workspace lock. Keep the existing fast path
// for personal workspaces. A personal archive must never carry team history,
// including old inline bodies, even in SQLite freelist pages.
export function personalSnapshot(source:DatabaseSync,from:string,file:string){
 if(!source.prepare('SELECT 1 FROM root_operations WHERE '+team+' LIMIT 1').get()){
  source.prepare('VACUUM main INTO ?').run(file);
  return;
 }
 // Use the verified schema to materialize only personal rows in a fresh file.
 // No trigger on the source is disabled, removed or rewritten.
 const {version}=validateDatabase(source);
 const id=Number(source.prepare('PRAGMA application_id').get()!.application_id);
 const schema=source.prepare("SELECT type,name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY rowid").all();
 const dest=new DatabaseSync(file);
 try{
  dest.prepare('ATTACH DATABASE ? AS original').run(from);
  dest.exec('PRAGMA foreign_keys=OFF; BEGIN');
  for(const entry of schema){
   if(entry.type!=='table')continue;
   const name='"'+String(entry.name).replaceAll('"','""')+'"';
   dest.exec(String(entry.sql));
   const where=entry.name==='root_operations'?' WHERE NOT ('+team+')':'';
   dest.exec('INSERT INTO main.'+name+' SELECT * FROM original.'+name+where+' ORDER BY rowid');
  }
  for(const entry of schema)if(entry.type!=='table')dest.exec(String(entry.sql));
  dest.exec('PRAGMA application_id='+id+'; PRAGMA user_version='+version+'; COMMIT');
 }finally{dest.close();}
}

// Only after the incoming personal archive passed every existing check.
// Carry the local ledger in original order, never take one from the archive.
export function retainTeamHistory(current:DatabaseSync,target:string){
 if(!current.prepare('SELECT 1 FROM root_operations WHERE '+team+' LIMIT 1').get())return;
 const db=new DatabaseSync(join(target,'aurora.sqlite'));
 try{
  db.exec('BEGIN IMMEDIATE');
  const insert=db.prepare('INSERT INTO root_operations VALUES(?,?,?,?,?,?)');
  for(const r of current.prepare('SELECT * FROM root_operations WHERE '+team+' ORDER BY rowid').iterate()){
   const e=JSON.parse(String(r.result_json)).event;
   if(e.kind==='share'&&e.terms?.mode==='snapshot')throw new RequestError(409,'OPERATIONS_CHANGED');
   insert.run(r.id!,r.workspace_id!,r.actor_id!,r.request_digest!,r.result_json!,r.created_at!);
  }
  db.exec('COMMIT');
 }finally{db.close();}
}
