import {createHash,randomUUID} from 'node:crypto';
import {copyFileSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {userInfo} from 'node:os';
import {dirname,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {SCHEMA_VERSION} from './root-schema.ts';
import {regular} from './workspace-generation.ts';
import {checkWorkspaceLocation,inspectWorkBuddySpace} from './workbuddy-workspace.ts';

const present=(p:string)=>lstatSync(p,{throwIfNoEntry:false});
const entry='dist/server/workbuddy.mjs';
function requireSafe(ok:unknown):asserts ok{if(!ok)throw Error('PACKAGE_INVALID');}
export function privateBase(base:string){
 const uid=userInfo().uid;
 checkWorkspaceLocation(base);
 if(!present(base))mkdirSync(base,{mode:0o700});
 const s=lstatSync(base);
 requireSafe(uid>=0&&s.isDirectory()&&realpathSync(base)===base&&s.uid===uid&&!(s.mode&0o077));
}

// Shared process locks are released by the OS even when WorkBuddy exits abruptly.
// Maintenance needs an exclusive lock. No PID guessing or process termination.
function lease(base:string,name:string,exclusive:boolean){
 const p=join(base,name+'.sqlite');
 if(!present(p)){
  try{writeFileSync(p,'',{flag:'wx',mode:0o600});}
  catch(e){if(!present(p))throw e;}
 }
 const s=regular(p);
 requireSafe(s.uid===userInfo().uid&&!(s.mode&0o077)&&!s.size&&
  !['-journal','-shm','-wal'].some(x=>present(p+x)));
 const db=new DatabaseSync(p);
 try{
  db.exec(exclusive?'BEGIN EXCLUSIVE':'BEGIN;SELECT count(*) FROM sqlite_master');
  return db;
 }catch(e){
  db.close();
  if((e as {errcode?:number}).errcode===5)throw Error('INSTALL_BUSY');
  throw e;
 }
}

// Public card data cannot re-authorize a request after disconnect or restore.
// The connector sees just a revocation nonce, never the workspace selection.
export function cardEpoch(base:string){
 const path=join(base,'cards');
 if(!present(path))return 'initial';
 const s=regular(path);
 requireSafe(s.uid===userInfo().uid&&!(s.mode&0o077)&&s.size===36);
 const id=readFileSync(path,'utf8');
 requireSafe(/^[a-f0-9-]{36}$/.test(id));
 return id;
}
export function invalidateCards(base:string){
 const tmp=join(base,'cards-'+randomUUID());
 writeFileSync(tmp,randomUUID(),{flag:'wx',mode:0o600,flush:true});
 renameSync(tmp,join(base,'cards'));
}

function ticket(app:string){
 const path=join(app,'installation');
 requireSafe(regular(path).size===36&&realpathSync(app)===app);
 const id=readFileSync(path,'utf8');
 requireSafe(/^[a-f0-9-]{36}$/.test(id));
 return id;
}
function diagnostic(base:string,id:string){
 const path=join(base,'handshake-'+id);
 if(!present(path))return;
 const s=regular(path);
 if(s.size>16||s.uid!==userInfo().uid||s.mode&0o077)return;
 const hint=readFileSync(path,'utf8');
 return hint==='protocol'||hint==='panel'?hint:undefined;
}
export function running(base:string,id:string,file:string){
 privateBase(base);
 const guard=lease(base,'program',false);
 let connection:DatabaseSync|undefined;
 try{
  const app=join(base,'app');
  requireSafe(file===join(app,entry)&&process.execPath===join(app,'node')&&ticket(app)===id);
  return {
   epoch:()=>cardEpoch(base),
   signal(state:'panel'|'protocol'|'connected'){
    const path=join(base,'handshake-'+id),tmp=path+'-'+randomUUID();
    writeFileSync(tmp,state,{flag:'wx',mode:0o600});
    renameSync(tmp,path);
    if(state==='connected')connection??=lease(base,'connected',false);
   },
   close(){connection?.close();guard.close();},
  };
 }catch(e){guard.close();throw e;}
}

function verify(dir:string,installed=false){
 const m=join(dir,'package.json');
 requireSafe(regular(m).size<65536);
 const meta=JSON.parse(readFileSync(m,'utf8'));
 requireSafe(meta.name==='aurora-workbuddy'&&meta.format===1&&meta.schema===SCHEMA_VERSION&&
  meta.arch===process.arch&&meta.platform===process.platform&&meta.files&&typeof meta.files==='object');
 const paths=Object.keys(meta.files);
 for(const f of [entry,'node','Aurora.command','Node-LICENSE','dist/workbuddy/desk.html','dist/workbuddy/panel.html','dist/workbuddy/setup.js','dist/workbuddy/setup.html',
  'dist/workbuddy/desk.js','dist/workbuddy/knowledge.js','dist/workbuddy/assist.js','dist/workbuddy/desk.css',
  'dist/skills/aurora-workbuddy/SKILL.md','dist/server/semantica/index.mjs','dist/scripts/semantica/worker.py'])requireSafe(paths.includes(f));
 for(const f of paths){
  requireSafe(/^[a-zA-Z0-9_.-]+(\/[a-zA-Z0-9_.-]+)*$/.test(f)&&!f.split('/').some(x=>x==='..'||x==='.')&&
   (['node','Aurora.command','Node-LICENSE'].includes(f)||/^(dist|contracts)\//.test(f)));
  const path=join(dir,f);
  regular(path);
  requireSafe(createHash('sha256').update(readFileSync(path)).digest('hex')===meta.files[f]);
 }
 if(installed){
  requireSafe(lstatSync(dir).isDirectory()&&realpathSync(dir)===dir);
  ticket(dir);
  for(const f of readdirSync(dir,{recursive:true,encoding:'utf8'})){
   requireSafe(paths.includes(f)||f==='installation'||f==='package.json'||paths.some(x=>x.startsWith(f+'/')));
  }
 }
 return [...paths,'package.json'];
}

export async function installer(source:string,base:string,desktop:string){
 const {spawnSync}=await import('node:child_process');
 const app=join(base,'app'),prev=join(base,'previous');
 function status(){
  if(!present(app))return {state:'new' as const,rollback:false,config:undefined};
  const id=ticket(app);
  let connected=false;
  try{lease(base,'connected',true).close();}
  catch(e){if(!(e instanceof Error&&e.message==='INSTALL_BUSY'))throw e;connected=true;}
  const config={mcpServers:{aurora:{type:'stdio',command:join(app,'node'),args:['--no-warnings',join(app,entry),'--installed',id]}}};
  return {hint:connected?undefined:diagnostic(base,id),state:connected?'connected' as const:'waiting' as const,rollback:!!present(prev),config};
 }
 return function manage(op:string){
  if(op==='status'&&!present(base))return status();
  privateBase(base);
  const guard=lease(base,'program',op!=='status');
  const holds:DatabaseSync[]=[];
  try{
   if(op==='status')return status();
   const existing=!!present(app);
   requireSafe(['install','upgrade','remove','rollback'].includes(op)&&(op==='install')!==existing);
   const rollback=op==='rollback';
   let damaged=false;
   if(existing){
    try{verify(app,true);}
    catch(e){
     // Never delete a damaged or unrecognized directory. A verified fallback
     // can replace our own identified program while retaining it for recovery.
     if(!rollback)throw e;
     requireSafe(lstatSync(app).isDirectory()&&ticket(app)===ticket(prev));
     damaged=true;
    }
   }
   if(present(prev))verify(prev,true);
   if(op==='remove'){
    invalidateCards(base);
    // Only the verified program directories are ours. Never remove the profile.
    if(present(prev))rmSync(prev,{recursive:true});
    rmSync(app,{recursive:true});
    return status();
   }
   if(existing){
    for(const root of new Set([join(base,'space'),desktop])){
     if(!present(root))continue;
     try{holds.push(inspectWorkBuddySpace(root).lease);}
     catch{throw Error('INSTALL_BUSY');}
    }
   }
   const from=rollback?prev:source;
   const files=verify(from,rollback);
   const stage=mkdtempSync(join(base,'stage-'));
   const old=stage+'-original';
   try{
    for(const f of files){
     mkdirSync(dirname(join(stage,f)),{recursive:true,mode:0o700});
     copyFileSync(join(from,f),join(stage,f));
    }
    writeFileSync(join(stage,'installation'),existing?ticket(app):randomUUID(),{mode:0o600,flush:true});
    verify(stage,true);
    const probe=spawnSync(join(stage,'node'),['--no-warnings',join(stage,entry),'--probe'],{
     cwd:stage,env:{HOME:stage,PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:12000});
    requireSafe(probe.status===0&&probe.stdout==='aurora/1/'+SCHEMA_VERSION);
    if(existing)renameSync(app,old);
    try{renameSync(stage,app);}
    catch(e){if(existing)renameSync(old,app);throw e;}
    if(existing){
     if(present(prev))rmSync(prev,{recursive:true});
     if(!damaged)renameSync(old,prev);
    }
    return {...status(),damaged};
   }finally{if(present(stage))rmSync(stage,{recursive:true});}
  }finally{for(const hold of holds)hold.close();guard.close();}
 };
}
