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
     check(JSON.parse(privateText(path,16*1024*1024)).owner===identity(dir,id));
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
