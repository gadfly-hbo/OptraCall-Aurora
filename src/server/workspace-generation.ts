import {closeSync,constants,fsyncSync,lstatSync,openSync,readFileSync,realpathSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {uuid} from '../shared/cloud-knowledge.ts';

export function syncPath(path:string){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{fsyncSync(fd);}finally{closeSync(fd);}
}
export function regular(path:string){
 const stat=lstatSync(path);
 if(!stat.isFile()||stat.nlink!==1||realpathSync(path)!==path)throw Error('Unsafe file');
 return stat;
}
export function generation(root:string){
 const pointer=join(root,'aurora-active');
 if(!lstatSync(pointer,{throwIfNoEntry:false}))return {dir:root,token:''};
 if(regular(pointer).size!==36)throw Error('Bad pointer');
 const token=readFileSync(pointer,'utf8');
 if(!uuid(token))throw Error('Bad generation');
 const dir=join(root,'restored-'+token);
 if(!lstatSync(dir).isDirectory()||realpathSync(dir)!==dir||!regular(join(dir,'aurora.sqlite')).size)throw Error('Missing generation');
 return {dir,token};
}
/** No fallible setup after rename. The prior generation remains available for recovery. */
export function activate(root:string,previous:string,token:string){
 if(!uuid(token)||generation(root).dir!==previous)throw Error('Stale generation');
 const dir=join(root,'restored-'+token),file=join(dir,'next');
 writeFileSync(file,token,{flag:'wx',mode:0o600,flush:true});
 syncPath(dir);syncPath(root);
 renameSync(file,join(root,'aurora-active'));
 try{syncPath(root);return true;}catch{return false;}
}
