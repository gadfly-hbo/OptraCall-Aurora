import {lstatSync,readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {digest} from './backup-snapshot.ts';
import {join} from 'node:path';
import {userInfo} from 'node:os';
import {uuid} from '../shared/cloud-knowledge.ts';
import {generation,regular} from './workspace-generation.ts';

const exists=(p:string)=>!!lstatSync(p,{throwIfNoEntry:false});
export const product='aurora.workbuddy.personal/2';

export function check(ok:unknown): asserts ok {
 if(!ok)throw Error('SPACE_CHANGED');
}

export function privateText(path:string,limit=4096){
 const file=regular(path);
 check(file.uid===userInfo().uid && !(file.mode & 0o077) && file.size<=limit);
 return readFileSync(path,'utf8');
}

export function identity(dir:string,id:string){
 const {dev,ino}=regular(join(dir,'aurora.sqlite'));
 return JSON.stringify({product,id,dev,ino});
}

// Generation-private read receipts. No conversation IDs, quotations or model
// output. A missing bound journal or a torn last entry cannot be treated as
// an empty history, including at backup, restore or clearance.
export const turnLimit=16*1024*1024;
export function readTurns(dir:string,id:string,required:boolean){
 const path=join(dir,'turns.log'),owner=identity(dir,id);
 const rows=new Map<string,string|undefined>();
 if(!exists(path)){
  check(!required);
  return {bytes:0,rows};
 }
 const raw=privateText(path,turnLimit);
 check(raw.endsWith('\n'));
 const [header,...lines]=raw.slice(0,-1).split('\n');
 check(header===owner);
 for(const line of lines){
  const fingerprint=line.slice(0,64),epoch=line.slice(65);
  check(/^[a-f0-9]{64}$/.test(fingerprint)&&!rows.has(fingerprint)&&
   (line.length===64||line[64]===':'&&uuid(epoch)));
  rows.set(fingerprint,epoch||undefined);
 }
 return {bytes:Buffer.byteLength(raw),rows};
}

// The binding lives outside the workspace so a missing database (or a missing
// whole space) cannot be mistaken for a first launch. Never adopt a found root.
export function checkPersonalRoot(base:string){
 const root=join(base,'space'),binding=join(base,'personal');
 if(!exists(root)&&!exists(binding))return;
 check(exists(root)&&exists(binding));
 const {dev,ino,uid,mode}=lstatSync(root);
 check(uid===userInfo().uid&&!(mode&0o077)&&lstatSync(root).isDirectory());
 const id=privateText(join(root,'workbuddy-workspace'));
 check(uuid(id)&&privateText(binding)===JSON.stringify({product,id,dev,ino,original:identity(root,id)}));
 const active=generation(root);
 if(active.token)check(privateText(join(active.dir,'owner'))===identity(active.dir,id));
 // A published restoration leaves its owner record even if the active
 // pointer is lost. Never resume the older original as if nothing happened.
 else check(!readdirSync(root).some(f=>f.startsWith('restored-')&&uuid(f.slice(9))&&
  lstatSync(join(root,f)).isDirectory()&&exists(join(root,f,'owner'))));
 return {root,id,...active};
}


export function readBoard(dir:string,id:string){
 const path=join(dir,'board.json');
 if(!exists(path))return {};
 const record=JSON.parse(privateText(path,32768));
 check(record?.format==='aurora.workbuddy.board/1'&&record.owner===identity(dir,id));
 return record.state;
}

// Only owned generations and recorded payloads may be removed. A loose
// file, nested product or interrupted operation requires manual inspection.
export function checkClearTree(root:string,id:string){
 function directory(p:string){
  const info=lstatSync(p);
  check(info.isDirectory()&&info.uid===userInfo().uid);
  return readdirSync(p);
 }
 function visit(dir:string){
  const original=dir===root;
  if(!original)check(privateText(join(dir,'owner'))===identity(dir,id));
  const db=new DatabaseSync(join(dir,'aurora.sqlite'),{readOnly:true});
  try{
   const payload=db.prepare('SELECT sha256 FROM stored_contents WHERE id=?');
   for(const name of directory(dir)){
    const path=join(dir,name);
    if(original&&name.startsWith('restored-')&&uuid(name.slice(9))){
     directory(path);visit(path);
     }else if(name==='cooperation.json'){
     const snapshot=JSON.parse(privateText(path,16*1024*1024));
     check(snapshot.owner===identity(dir,id));
     if(snapshot.turnLog)check(exists(join(dir,'turns.log')));
    }else if(name==='turns.log'){
     check(JSON.parse(privateText(join(dir,'cooperation.json'),16*1024*1024)).turnLog===true);
     readTurns(dir,id,true);
    }else if(name==='board.json'){
     readBoard(dir,id);
    }else if(name==='contents'){
     for(const key of directory(path)){
      const folder=join(path,key);
      check(uuid(key)&&directory(folder).join(',')==='payload');
      check(payload.get(key)?.sha256===digest(join(folder,'payload')));
     }
    }else if(['staging','native','derived','pi-sessions'].includes(name)){
     check(!directory(path).length);
    }else{
     // inspectWorkBuddySpace rejects a pre-existing journal before it
     // takes the lease. SQLite can create this one while we hold it.
     const files=original?['host-lease.sqlite','host-lease.sqlite-journal','workbuddy-workspace','aurora-active']:['owner','personal.json'];
     check([...files,'receipts.json','aurora.sqlite'].includes(name)&&regular(path).uid===userInfo().uid);
    }
   }
  }finally{db.close()}
 }
 visit(root);
}
