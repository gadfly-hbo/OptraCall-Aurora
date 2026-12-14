import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync,statSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname,isAbsolute,join} from 'node:path';

export function dedicatedOpenAIFile():string {
 return join(homedir(),'.config','optracall-aurora','credentials','openai.key');
}

/** Local Host only. Never accept a path, credential or destination from a request. */
export function hostCredential(path:string|undefined,provider:string,baseUrl:string){
 function inspect(p:string,url:string,metadataOnly:boolean){
  try{
   if(p!==provider||url!==baseUrl||!path||!isAbsolute(path)||realpathSync(path)!==path)throw Error();
   const official=provider==='openai'&&baseUrl==='https://api.openai.com/v1';
   if(!official&&path===dedicatedOpenAIFile())throw Error();
   const parent=lstatSync(dirname(path)),uid=process.getuid?.();
   if(!parent.isDirectory()||parent.uid!==uid||(parent.mode&0o077)!==0)throw Error();
   const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   const buffer=Buffer.alloc(4097);
   try{
    const file=fstatSync(fd);
    if(!file.isFile()||file.uid!==uid||file.nlink!==1||(file.mode&0o777)!==0o600||file.size>4096)throw Error();
    if(file.size<1)throw Error();
    // Case variants on macOS can pass realpath equality for the same file.
    if(!official){
     const reserved=statSync(dedicatedOpenAIFile(),{bigint:true,throwIfNoEntry:false});
     if(reserved){
      const opened=fstatSync(fd,{bigint:true});
      if(opened.dev===reserved.dev&&opened.ino===reserved.ino)throw Error();
     }
    }
    const count=readSync(fd,buffer);
    if(count!==file.size)throw Error();
    const value=buffer.toString('utf8',0,count).replace(/\r?\n$/u,'');
    if(!/^[!-~]+$/u.test(value))throw Error();
    return metadataOnly?true:value;
   }finally{buffer.fill(0);closeSync(fd);}
  }catch{throw Error('CREDENTIAL');}
 }
 return Object.freeze({
  read:(p:string,url:string)=>inspect(p,url,false) as string,
  available(){try{return inspect(provider,baseUrl,true)===true;}catch{return false;}}
 });
}
