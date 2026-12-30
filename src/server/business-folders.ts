import {basename,dirname,extname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {constants,closeSync,fsyncSync,readFileSync,linkSync,unlinkSync,lstatSync,openSync,realpathSync,renameSync,mkdirSync,writeFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import type {RootCommands} from './root-commands.ts';

export function stamp(path:string,folder=true){
 const st=lstatSync(path,{bigint:true});
 if((folder?!st.isDirectory():!st.isFile()||st.nlink!==1n)||realpathSync.native(path).normalize()!==path.normalize())throw Error('UNSAFE_PATH');
 return [st.dev,st.ino,st.birthtimeNs].join(':');
}
export function ensureDirectory(path:string){
 if(!isAbsolute(path)||resolve(path)!==path)throw Error('INVALID_DIRECTORY');
 if(!lstatSync(path,{throwIfNoEntry:false})){
  ensureDirectory(dirname(path));
  mkdirSync(path,{mode:0o700});
 }
 return stamp(path);
}
export function within(parent:string,path:string){
 const r=relative(parent,path);
 return !isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep);
}
function label(name:string){
 const safe=name.normalize().replace(/[\\/:\p{C}]/gu,'_').trim().replace(/^\.+/u,'_');
 return [...safe].slice(0,52).join('')||'_';
}
export function openLocalLedger(home:string){
 const base=join(home,'.aurora-business');
 ensureDirectory(base);
 const path=join(base,'device.sqlite');
 if(lstatSync(path,{throwIfNoEntry:false}))stamp(path,false);
 const db=new DatabaseSync(path,{timeout:3000});
 db.exec(`CREATE TABLE IF NOT EXISTS folders(space TEXT, object TEXT,path TEXT,identity TEXT,name TEXT,target TEXT,PRIMARY KEY(space,object));
 CREATE TABLE IF NOT EXISTS copies(space TEXT,task TEXT,hash TEXT,name TEXT,PRIMARY KEY(space,task,hash));
 CREATE TABLE IF NOT EXISTS roots(space TEXT PRIMARY KEY,path TEXT,identity TEXT);`);
 return db;
}
type Binding={object:string;path:string;identity:string;name:string;target:string|null};
export function businessFolders(db:DatabaseSync,home:string,store:string,w:string,root:RootCommands){
 const base=join(home,'.aurora-business');
 const space=createHash('sha256').update(JSON.stringify([w,store])).digest('hex');
 const waiting=new Set<string>();
 const bindings=()=>db.prepare('SELECT * FROM folders WHERE space=?').all(space) as unknown as Binding[];
 const find=(id:string)=>db.prepare('SELECT * FROM folders WHERE space=? AND object=?').get(space,id) as unknown as Binding|undefined;
 const getRoot=()=>db.prepare('SELECT * FROM roots WHERE space=?').get(space) as {path:string;identity:string}|undefined;
 function setRoot(path:string){
  if([base,store].some(p=>within(p,path)||within(path,p)))throw Error('PRIVATE_DIRECTORY');
  const other=db.prepare('SELECT path FROM folders').all();
  if(other.some(row=>within(String(row.path),path)))throw Error('NESTED_WORKSPACE');
  const identity=ensureDirectory(path);
  db.prepare('INSERT OR REPLACE INTO roots VALUES(?,?,?)').run(space,path,identity);
 }
 function folder(id:string){
  const row=find(id);
  if(!row||stamp(row.path)!==row.identity)throw Error('UNAVAILABLE');
  return row.path;
 }
 function locate(id:string,parent:string,title:string){
  const name=label(title);
  const previous=find(id);
  if(previous?.target){
   // A crash may occur on either side of the filesystem rename.
   if(lstatSync(previous.target,{throwIfNoEntry:false})&&stamp(previous.target)===previous.identity){
    moved(previous,previous.target);
    return locate(id,parent,title);
   }
   folder(id);
  }
  if(previous&&previous.name===name&&dirname(previous.path)===parent){
   const existing=folder(id);
   if(previous.target)db.prepare('UPDATE folders SET target=NULL WHERE space=? AND object=?').run(space,id);
   return existing;
  }
  stamp(parent);
  let path=join(parent,name);
  for(let i=1;lstatSync(path,{throwIfNoEntry:false});i++){
   if(previous&&path===previous.path)break;
   path=join(parent,name+' · '+id.slice(0,6)+(i===1?'':'-'+i));
  }
  if(previous){
   const from=folder(id);
   db.prepare('UPDATE folders SET target=? WHERE space=? AND object=?').run(path,space,id);
   if(from!==path)renameSync(from,path);
   moved(previous,path);
  }else{
   mkdirSync(path,{mode:0o700});
   db.prepare('INSERT INTO folders VALUES(?,?,?,?,?,NULL)').run(space,id,path,stamp(path),name);
  }
  db.prepare('UPDATE folders SET name=? WHERE space=? AND object=?').run(name,space,id);
  return path;
 }
 function moved(row:Binding,to:string){
  if(stamp(to)!==row.identity)throw Error('CHANGED');
  db.exec('BEGIN IMMEDIATE');
  try{
   for(const x of bindings()){
    if(within(row.path,x.path))db.prepare('UPDATE folders SET path=?,target=NULL WHERE space=? AND object=?')
     .run(join(to,relative(row.path,x.path)),space,x.object);
   }
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 function sync(){
  waiting.clear();
  try{
   if(!getRoot())setRoot(join(home,'Documents','Aurora'));
   const where=getRoot()!;
   if(stamp(where.path)!==where.identity)throw Error('ROOT_CHANGED');
   const workspace=locate(w,where.path,root.workspaceSettings.read(w).workspace.name);
   const cases=join(workspace,'Case'),tasks=join(workspace,'独立任务');
   for(const path of [cases,tasks,join(workspace,'空间资料')])ensureDirectory(path);
   for(const c of root.list('case',w)){
    try{ensureDirectory(join(locate(c.id,cases,c.name),'Case资料'));}catch{waiting.add(c.id);}
   }
   for(const t of root.list('task',w)){
    try{locate(t.id,t.caseId?folder(t.caseId):tasks,t.name);}catch{waiting.add(t.id);}
   }
  }catch{waiting.add(w);}
 }
 function tree(path:string){
  if(!path)return [];
  const tasks=new Set(root.list('task',w).map(t=>t.id));
  const nodes=[{path:'空间资料',task:''},{path:'独立任务',task:''},{path:'Case',task:''}];
  for(const b of bindings()){
   if(b.object===w||!within(path,b.path))continue;
   const name=relative(path,b.path);
   nodes.push({path:name,task:tasks.has(b.object)?b.object:''});
   if(!tasks.has(b.object))nodes.push({path:join(name,'Case资料'),task:''});
  }
  const rank=(s:string)=>['空间资料','独立任务','Case'].indexOf(s.split('/')[0]!);
  return nodes.sort((a,b)=>rank(a.path)-rank(b.path)||a.path.localeCompare(b.path,'zh'));
 }
 function present(path:string,digest:string){
  try{
   stamp(path,false);
   const s=lstatSync(path,{bigint:true});
   if(s.size>26214400n)return false;
   const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
   try{return createHash('sha256').update(readFileSync(fd)).digest('hex')===digest;}
   finally{closeSync(fd);}
  }catch{return false;}
 }
 function status(task:string,summary=false){
  const item=task?root.get('task',w,task):null;
  let path='';
  try{path=folder(task||w);}catch{/* keep the error visible */}
  const parent=item?.caseId;
  const rootPath=getRoot()?.path??'';
  return {path,root:rootPath,defaultRoot:rootPath===join(home,'Documents','Aurora'),waiting:!path||waiting.has(w)||waiting.has(task)||!!parent&&waiting.has(parent)||!task&&waiting.size>0,
   tree:task||summary?[]:tree(path),
   copies:summary?[]:db.prepare('SELECT hash,name FROM copies WHERE space=? AND task=?').all(space,task).filter(file=>path&&present(join(path,String(file.name)),String(file.hash)))};
 }
 function copy(task:string,name:string,bytes:Buffer){
  root.get('task',w,task);
  const hash=createHash('sha256').update(bytes).digest('hex');
  const old=db.prepare('SELECT name FROM copies WHERE space=? AND task=? AND hash=?').get(space,task,hash);
  if(old)return String(old.name);
  if(status(task,true).waiting)throw Error('MOVE_PENDING');
  const path=folder(task);
  const ext=extname(name),stem=basename(name,ext);
  if(ext&&!/^\.[a-z0-9]{1,12}$/iu.test(ext))throw Error('UNSAFE_FILE');
  const temp=join(path,'.aurora-'+randomUUID());
  const fd=openSync(temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try{
   try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}
   for(let i=1;;i++){
    const file=label(stem)+(i===1?'':' ('+i+')')+ext;
    try{linkSync(temp,join(path,file));}
    catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')continue;throw e;}
    db.prepare('INSERT INTO copies VALUES(?,?,?,?)').run(space,task,hash,file);
    return file;
   }
  }finally{unlinkSync(temp);}
 }
 return {sync,status,copy,setRoot,folder,space,bindings};
}
