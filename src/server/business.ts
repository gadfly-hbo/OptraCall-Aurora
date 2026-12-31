import {businessMaterials} from './business-materials.ts';
import {learningBudget} from './learning-budget.ts';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {businessFolders,openLocalLedger} from './business-folders.ts';
import {body,json} from './collaboration-http.ts';
import type {RootCommands} from './root-commands.ts';
import {hash} from './dispatch-files.ts';

export const localBusiness=new WeakMap<object,ReturnType<typeof createBusiness>>();
export function createBusiness(home:string,store:string,w:string,root:RootCommands){
 const db=openLocalLedger(home);
 const folders=businessFolders(db,home,store,w,root);
 const materials=businessMaterials(db,w,root,folders);
 const budget=learningBudget(db,folders.space);
 const {archive}=root.dispatchDirectory;
 db.exec('CREATE TABLE IF NOT EXISTS downloads(space TEXT,task TEXT,mail TEXT,digest TEXT,PRIMARY KEY(space,task,mail))');
 async function download(task:string,mail:string,digest:string){
  db.prepare('INSERT OR IGNORE INTO downloads VALUES(?,?,?,?)').run(folders.space,task,mail,digest);
  const record=await archive.stored(w,task,mail);
  if(record.digest!==digest||record.identityConflict)throw Error('CONFLICT');
  let failed=false;
  for(const file of record.files){
   try{
    const content=file.contentId??(await archive.part(w,task,mail,file.part,digest)).files[file.part-1]?.contentId;
    if(!content)throw Error('NO_BYTES');
    const bytes=await archive.checkBytes(w,content,file.sha256);
    if(hash(bytes)!==file.sha256)throw Error('CHANGED');
    folders.copy(task,file.name,bytes);
   }catch{failed=true;}
  }
  if(!failed)db.prepare('DELETE FROM downloads WHERE space=? AND task=? AND mail=?').run(folders.space,task,mail);
  return !failed;
 }
 async function retry(){
  for(const row of db.prepare('SELECT * FROM downloads WHERE space=?').all(folders.space)){
   await download(String(row.task),String(row.mail),String(row.digest)).catch(()=>false);
  }
 }
 async function handle(req:IncomingMessage,res:ServerResponse){
  if(req.url!=='/api/business')return false;
  if(req.method!=='POST'){json(res,405,{});return true;}
  try{
   const {workspaceId,action,task='',cap,key,prior,note,...extra}=await body(req,16384);
   if(workspaceId!==w||typeof task!=='string'||Object.keys(extra).length)throw Error();
   if(action==='exclude'&&typeof key==='string')materials.exclude(key);
   else if(action==='correct'&&typeof key==='string'&&typeof prior==='string'&&typeof note==='string')materials.correct(key,prior,note);
   else if(action==='reveal'&&typeof key==='string'&&process.platform==='darwin'){
    await promisify(execFile)('/usr/bin/open',['-R',materials.source(key)]);
   }else if(action==='cap'&&(cap===null||typeof cap==='number'))budget.setCap(cap);
   else if(action==='choose'&&!task&&process.platform==='darwin'){
    const result=await promisify(execFile)('/usr/bin/osascript',['-e','POSIX path of (choose folder with prompt "Aurora")']);
    folders.setRoot(result.stdout.trimEnd().replace(/\/$/u,''));
    folders.sync();
   }else if(action==='open'&&process.platform==='darwin'){
    if(task)root.get('task',w,task);
    await promisify(execFile)('/usr/bin/open',[folders.folder(task||w)]);
   }else if(action!=='status')throw Error();
   json(res,200,{...folders.status(task),pending:!!db.prepare('SELECT 1 FROM downloads WHERE space=? AND task=?').get(folders.space,task)});
  }catch{json(res,409,{error:'UNAVAILABLE'});}
  return true;
 }
 return {folders,db,budget,materials,handle,retry,download,close:()=>db.close()};
}
