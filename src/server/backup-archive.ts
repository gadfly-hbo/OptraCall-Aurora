import {createHash} from 'node:crypto';
import {closeSync,constants,fsyncSync,mkdirSync,openSync,readFileSync,readSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {LocalActor} from '../shared/root-contracts.ts';
import {validPersonal,type WorkspacePersonal} from '../shared/backup.ts';
import {parseStrictJson} from '../shared/json-input.ts';
import {SCHEMA_VERSION} from './root-schema.ts';
import {regular,syncPath} from './workspace-generation.ts';
import {chunks,ensure,inspect,part,protectOperations,resources,verifyDatabase,type Part,type SessionBackup} from './backup-snapshot.ts';

// Length-delimited manifest, then DB and raw bytes in manifest order. No paths or compression.
const magic=Buffer.from('Aurora01');
const manifestLimit=16*1024*1024;
export const archiveLimit=2*1024*1024*1024;
export interface Owner {w:string;actor:LocalActor;pi?:SessionBackup}
const hash=(data:Buffer)=>createHash('sha256').update(data).digest();
export async function pack(dir:string,database:string,owner:Owner,personal:WorkspacePersonal){
 const {w,actor,pi}=owner;
 const db=new DatabaseSync(database,{readOnly:true});
 try{
  const workspace=verifyDatabase(db,w,actor);
  const {stats,files}=await inspect(dir,db,w,actor,pi,personal);
  files.unshift({path:database,entry:part(database,'db')});
  const createdAt=new Date().toISOString();
  const manifest=Buffer.from(JSON.stringify({schema:SCHEMA_VERSION,workspace,createdAt,personal,stats,files:files.map(f=>f.entry)}));
  ensure(manifest.length<=manifestLimit);
  const header=Buffer.alloc(44);
  magic.copy(header);header.writeUInt32BE(manifest.length,8);hash(manifest).copy(header,12);
  const size=files.reduce((n,f)=>n+f.entry.size,manifest.length+header.length);
  ensure(size<=archiveLimit);
  function* stream(){
   yield header;yield manifest;
   for(const f of files){
    const h=createHash('sha256');
    for(const b of chunks(f.path)){h.update(b);yield b;}
    ensure(h.digest('hex')===f.entry.sha);
   }
  }
  return {stream,size,createdAt,stats};
 }finally{db.close();}
}
function reader(path:string){
 const length=regular(path).size,fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 let offset=0;
 function take(size:number){
  ensure(Number.isSafeInteger(size)&&size>=0&&offset+size<=length);
  const b=Buffer.allocUnsafe(size);
  for(let pos=0;pos<size;){
   const n=readSync(fd,b,pos,size-pos,null);ensure(n);pos+=n;
  }
  offset+=size;return b;
 }
 function extract(file:string,entry:Part){
  ensure(Number.isSafeInteger(entry.size)&&entry.size>=0&&entry.size<=length-offset);
  const out=openSync(file,'wx',0o600),h=createHash('sha256');
  try{
   for(let left=entry.size;left>0;){
    const b=take(Math.min(512*1024,left));h.update(b);writeFileSync(out,b);left-=b.length;
   }
   ensure(h.digest('hex')===entry.sha);fsyncSync(out);
  }finally{closeSync(out);}
 }
 return {take,extract,finish:()=>ensure(offset===length),close:()=>closeSync(fd)};
}
function relocate(file:string,key:string){
 // Only the Host-owned cwd changes. Preserve all native entries exactly. Never follow an imported path.
 const bytes=readFileSync(file),first=bytes.indexOf(10);ensure(first>0);
 const header=parseStrictJson(bytes.subarray(0,first)) as {cwd:string};
 ensure(header.cwd.endsWith('/pi-sessions/'+key));
 header.cwd=dirname(file);
 writeFileSync(file,Buffer.concat([Buffer.from(JSON.stringify(header)),bytes.subarray(first)]),{flush:true});
}
export async function unpack(path:string,dir:string,current:DatabaseSync,owner:Owner){
 const {w,actor,pi}=owner,input=reader(path);
 try{
  const header=input.take(44),size=header.readUInt32BE(8);
  ensure(header.subarray(0,8).equals(magic)&&size<=manifestLimit);
  const bytes=input.take(size);
  ensure(hash(bytes).equals(header.subarray(12)));
  const m=parseStrictJson(bytes) as {schema:number;workspace:unknown;createdAt:string;personal:unknown;stats:unknown;files:Part[]};
  ensure((m.schema===32||m.schema===33||m.schema===34||m.schema===35||m.schema===36||m.schema===37||m.schema===SCHEMA_VERSION)&&validPersonal(m.personal,w,actor.id)&&new Date(m.createdAt).toISOString()===m.createdAt);
  ensure(Array.isArray(m.files)&&m.files[0]?.key==='db');
  const database=join(dir,'aurora.sqlite');
  input.extract(database,m.files[0]);
  const db=new DatabaseSync(database,{readOnly:true});
  try{
   db.exec('PRAGMA trusted_schema=OFF');
   const workspace=verifyDatabase(db,w,actor,m.schema);
   ensure(JSON.stringify(workspace)===JSON.stringify(m.workspace));
   protectOperations(current,db);
   const {contents,sessions}=resources(db,w,actor,pi);
   for(const name of ['contents','pi-sessions'])mkdirSync(join(dir,name),{mode:0o700});
   for(const entry of m.files.slice(1)){
    const {key}=entry;
    if(contents.has(key)){
     const expected=contents.get(key)!;
     ensure(entry.size===expected.size&&entry.sha===expected.sha);
     const base=join(dir,'contents',key);mkdirSync(base,{mode:0o700});
     input.extract(join(base,'payload'),entry);syncPath(base);
    }else{
     const id=sessions.get(key);ensure(id&&entry.size<=128*1024*1024);
     const base=join(dir,'pi-sessions',key);mkdirSync(base,{mode:0o700});
     const file=join(base,'restored_'+id+'.jsonl');
     input.extract(file,entry);relocate(file,key);syncPath(base);
    }
   }
   input.finish();
   const {stats}=await inspect(dir,db,w,actor,pi,m.personal);
   ensure(JSON.stringify(stats)===JSON.stringify(m.stats));
   for(const name of ['contents','pi-sessions'])syncPath(join(dir,name));
   writeFileSync(join(dir,'personal.json'),JSON.stringify(m.personal),{flag:'wx',mode:0o600,flush:true});
   syncPath(dir);
   return {workspace,createdAt:m.createdAt,schema:m.schema,incoming:stats};
  }finally{db.close();}
 }finally{input.close();}
}
