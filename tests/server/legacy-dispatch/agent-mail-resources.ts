import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {homedir} from 'node:os';
import {join,basename,dirname} from 'node:path';
import {constants,openSync,readSync,fsyncSync,closeSync,realpathSync,lstatSync,fstatSync,readdirSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {type Resource,kinds,type ResourceType} from '../../../src/shared/agent-mail-access.ts';
import {digest,ensure} from '../../../src/server/market-protocol.ts';
import {webTarget} from './agent-mail-research.ts';
import {requireMail} from '../../../src/server/agent-mail-message.ts';

type Entry={name:string;hash:string};
export type Source=Resource&{location:string;identity:string;files:Entry[]};
export function describe({id,kind,label,revision,enabled,project}:Source):Resource{return {id,kind,label,revision,enabled,...(project?{project}:{})};}
export function inspectDirectory(path:string){
 const s=lstatSync(path);
 ensure(s.isDirectory()&&realpathSync(path)===path&&s.uid===process.getuid?.()&&!(s.mode&0o022));
 return s.dev+'-'+s.ino+'-'+s.birthtimeMs;
}
const safeName=(x:string)=>/^[^./\\\p{C}][^/\\\p{C}]{0,115}\.(?:md|txt|csv|tsv)$/iu.test(x)&&
 !/(?:password|credential|secret|token|keychain|凭据|密钥|密码)/i.test(x);
function text(path:string,limit=100000){
 const fd=openSync(path,constants.O_NOFOLLOW|constants.O_RDONLY|constants.O_NONBLOCK);
 try{
  const st=fstatSync(fd);
  ensure(realpathSync(path)===path&&st.uid===process.getuid?.()&&st.nlink===1&&st.isFile()&&st.size>0&&st.size<=limit);
  const b=Buffer.alloc(st.size);ensure(readSync(fd,b)===st.size);
  const value=new TextDecoder('utf8',{fatal:true}).decode(b);
  ensure(!value.includes('\0')&&!/-----BEGIN [^\n]*PRIVATE KEY-----/.test(value));
  return {value,hash:digest(b)};
 }finally{closeSync(fd);}
}
export async function registerSource(kind:ResourceType,label:string,url:string):Promise<Source>{
 ensure(typeof kind==='string'&&Object.hasOwn(kinds,kind)&&typeof label==='string'&&/^[^/\\\p{C}]{1,40}$/u.test(label)&&label.trim()===label);
 const item:Source={id:randomUUID(),revision:randomUUID(),kind,label,enabled:true,location:'',identity:'',files:[]};
 if(kind==='web'){item.location=webTarget(url).href;return item;}
 if(kind==='wiki'||kind==='mdn')return item;
 requireMail(kind!=='guest'&&kind!=='project','请登记已核实的专用客体。');
 const single=['file','dataset','privateData'].includes(kind);
 requireMail(process.platform==='darwin','此资源需要在 Mac mini 上选择。');
 const script=kind==='dataset'||kind==='privateData'?'POSIX path of (choose file with prompt "Aurora · 选择仅在本机计算的 CSV")':single?'POSIX path of (choose file with prompt "Aurora · 选择一份允许本单模型读取的文本")':
  'POSIX path of (choose folder with prompt "Aurora · 选择'+(kind==='folder'?'专用只读资料':'仅新建成果')+'目录")';
 const {stdout}=await promisify(execFile)('/usr/bin/osascript',['-e',script],{timeout:23000,maxBuffer:4096});
 return selectedPath(item,stdout);
}
export function selectedPath(item:Source,stdout:string){
 const {kind}=item;
 ensure(['file','folder','dataset','privateData','output'].includes(kind));
 const single=['file','dataset','privateData'].includes(kind);
 const path=stdout.replace(/\n$/,'').replace(/\/$/,'');
 requireMail(path.startsWith(homedir()+'/')&&!path.includes('/.')&&!path.includes('/Library/')&&!/[\p{C}]/u.test(path)&&
  !path.endsWith('/Library')&&realpathSync(path)===path,'请在本机主目录中选取专用资料或成果目录，不能使用系统、隐藏或链接路径。');
 const dir=single?dirname(path):path;
 item.location=dir;item.identity=inspectDirectory(dir);
 if(kind==='output')return item;
 const names=single?[basename(path)]:readdirSync(dir).filter(n=>n!=='.DS_Store');
 requireMail(names.length>0&&names.length<=20&&names.every(safeName),'仅支持 1–20 份独立 UTF-8 文本（md、txt、csv、tsv），请选专用目录。');
 if(single&&kind!=='file')requireMail(/\.csv$/i.test(path),'请选择单一 CSV 文件。');
 item.files=names.map(name=>({name,hash:text(join(dir,name)).hash}));
 return item;
}
export function readSource(item:Source,n:number){
 const entry=item.files[n];ensure(entry&&safeName(entry.name)&&inspectDirectory(item.location)===item.identity);
 const data=text(join(item.location,entry.name));ensure(entry.hash===data.hash);
 return data.value;
}
export function newReport(root:string,notice:string,body:string,destination?:Source){
 ensure(typeof body==='string'&&body.trim()&&Buffer.byteLength(body)<=120000&&!body.includes('\0'));
 return saveArtifact(root,notice,Buffer.from(body),'md',destination);
}
export function saveArtifact(root:string,notice:string,body:Buffer,ext:string,destination?:Source){
 ensure(['csv','md','xlsx','png'].includes(ext)&&body.length>0&&body.length<=500000);
 let dir=join(root,'agent-mail-runner',digest(notice));
 if(destination){
  ensure(destination.kind==='output'&&inspectDirectory(destination.location)===destination.identity);
  dir=destination.location;
 }
 const expected=inspectDirectory(dir);
 const name='Aurora-'+randomUUID()+'.'+ext;
 const fd=openSync(join(dir,name),constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
 try{
  const info=fstatSync(fd),path=join(dir,name),file=lstatSync(path);
  ensure(info.isFile()&&info.nlink===1&&info.ino===file.ino&&info.dev===file.dev&&
   realpathSync(path)===path&&inspectDirectory(dir)===expected&&(!destination||expected===destination.identity));
  writeFileSync(fd,body);fsyncSync(fd);
 }finally{closeSync(fd);}
 return name;
}

export function artifactBytes(destination:Source,name:string,sha:string){
 ensure(destination.enabled&&destination.kind==='output'&&inspectDirectory(destination.location)===destination.identity&&
  /^Aurora-[a-f0-9-]{36}\.(?:md|csv|xlsx|png)$/.test(name));
 const path=join(destination.location,name),fd=openSync(path,constants.O_NOFOLLOW|constants.O_RDONLY|constants.O_NONBLOCK);
 try{
  const st=fstatSync(fd);
  ensure(realpathSync(path)===path&&st.uid===process.getuid?.()&&st.nlink===1&&st.isFile()&&st.size>0&&st.size<=500000);
  const b=Buffer.alloc(st.size);ensure(readSync(fd,b)===st.size&&digest(b)===sha);
  return b;
 }finally{closeSync(fd);}
}
export function readReport(root:string,notice:string,name:string,sha:string,destination?:Source){
 ensure(/^Aurora-[a-f0-9-]{36}\.md$/.test(name));
 const dir=destination?.location??join(root,'agent-mail-runner',digest(notice));
 if(destination)ensure(destination.kind==='output'&&inspectDirectory(dir)===destination.identity);
 const data=text(join(dir,name),120000);
 ensure(data.hash===sha);
 return data.value;
}
