import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {ok as ensure} from 'node:assert';

export function launcherSetting(dataDir:string,name:'market.json'|'mail-workspace'){
 const dir=join(dataDir,'launcher'),file=join(dir,name);
 try{
  if(!lstatSync(file,{throwIfNoEntry:false}))return undefined;
  const parent=lstatSync(dir),uid=process.getuid?.();
  ensure(realpathSync(dir)===dir&&parent.isDirectory()&&parent.uid===uid&&(parent.mode&0o022)===0);
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
   const stat=fstatSync(fd);
   ensure(stat.isFile()&&stat.uid===uid&&stat.nlink===1&&(stat.mode&0o777)===0o600&&stat.size>0&&stat.size<=4096);
   const bytes=Buffer.alloc(stat.size);
   ensure(readSync(fd,bytes)===stat.size);
   return bytes.toString('utf8');
  }finally{closeSync(fd);}
 }catch{return 'invalid';}
}
