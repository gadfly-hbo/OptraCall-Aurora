import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {homedir} from 'node:os';
import {createInterface} from 'node:readline';
import {lstatSync,mkdirSync,readFileSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {receiverCore} from '../src/server/mail-native.ts';
import {mailboxOwner} from '../src/server/mailbox-owner.ts';
import {createMailTransport,mailLogin} from '../src/server/agent-mail-transport.ts';
import {executeReceived,inspect} from '../src/server/device-execute.ts';
import {digest} from '../src/server/market-protocol.ts';
import {requireMail,MailError} from '../src/server/agent-mail-message.ts';
import {checkInterval} from '../src/server/channel-checks.ts';

process.umask(0o077);
const [mode,folder,workspace='default']=process.argv.slice(3);
const root=resolve(folder||join(homedir(),'Library/Application Support/Aurora-Receiver'));
mkdirSync(root,{recursive:true,mode:0o700});
const dir=lstatSync(root);
requireMail(dir.isDirectory()&&realpathSync(root)===root&&dir.uid===process.getuid()&&!(dir.mode&0o077),'请选择本人独占的接单目录');
const owner=mailboxOwner('接单助手'),mail=createMailTransport(workspace);
let email='',core,watcher,timer,wakeTimer,closing=false,server,watchRetry;
const account=async()=>{
 requireMail(email&&await mail.me()===email,'邮箱已变化，请先核对原账号。');
 owner.acquire(email);return email;
};
let chain=Promise.resolve();
function serial(fn){
 const next=chain.then(fn);
 chain=next.catch(()=>{});
 return next;
}
function wake(){
 if(!wakeTimer&&!closing)wakeTimer=setTimeout(()=>{
  wakeTimer=undefined;
  void serial(async()=>{if(!closing&&core?.enabled())await core.tick();});
 },1500);
}
function listen(){
 if(closing||!core?.enabled()){
  clearInterval(timer);timer=undefined;clearTimeout(watchRetry);
  watcher?.abort();return;
 }
 timer??=setInterval(wake,checkInterval);
 if(watcher)return;
 watcher=new AbortController();
 void mail.watch(watcher.signal,wake).catch(()=>{}).finally(()=>{
  watcher=undefined;
  if(!closing&&core?.enabled())watchRetry=setTimeout(listen,30000);
 });
}
async function command(x){
 requireMail(!closing);
 if(x.action==='login'){
  requireMail(!core,'已接入邮箱，请先退出。');
  await mailLogin(workspace);
 }
 if(x.action==='login'||x.action==='check'){
  const primary=await mail.me();
  requireMail(!email||primary===email,'当前账号已变化，请先退出。');
  return {primary};
 }
 if(x.action==='connect'){
  const primary=await mail.me();
  requireMail(x.confirmed===true&&x.primary===primary&&(!email||primary===email),'邮箱已变化，请重新核验。');
  owner.acquire(primary);
  email=primary;
  core??=receiverCore(root,digest(email),mail,()=>email,account,wake,executeReceived,inspect);
  x={action:'card'};
 }
 if(!core&&x.action==='view')return {};
 requireMail(core,'请先核对本机邮箱。');
 const value=await core.command(x);
 listen();
 if(x.action!=='view')wake();
 return {...value,listening:!!timer};
}
async function handle(x){
 try{return {value:await serial(()=>command(x))};}
 catch(e){return {error:e instanceof MailError?e.message:e.code==='throttled'?'腾讯邮箱请求受限，请稍后重试。无需重新授权。':'无法核验邮箱、工具或当前记录。请检查腾讯 CLI、微信登录、收发权限和组件版本。'};}
}
async function close(){
 if(closing)return;
 closing=true;
 server?.close();clearTimeout(wakeTimer);listen();
 await chain;
 core?.close();
 if(!core?.unsettled())owner.release();
}
process.once('SIGINT',close);process.once('SIGTERM',close);
if(mode==='--stdio'){
 // Private pipes from the trusted host only. The model never sees these management commands.
 for await(const line of createInterface({input:process.stdin})){
  if(line.length>16384)break;
  const x=JSON.parse(line);
  if(x.action==='exit')break;
  process.stdout.write(JSON.stringify(await handle(x))+'\n');
 }
 await close();
}else{
 const token=randomBytes(32).toString('hex'),nonce=randomBytes(16).toString('hex');
 let origin;
 const page=readFileSync(join(import.meta.dirname,'index.html'),'utf8').replaceAll('NONCE',nonce);
 server=createServer(async(req,res)=>{
  res.setHeader('cache-control','no-store');
  res.setHeader('referrer-policy','no-referrer');
  res.setHeader('content-security-policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  try{
   requireMail('http://'+req.headers.host===origin&&req.url==='/');
   if(req.method==='GET'){res.setHeader('content-type','text/html; charset=utf-8');res.end(page);return;}
   requireMail(req.method==='POST'&&req.headers.origin===origin&&req.headers['x-receiver']===token);
   let body='';
   req.setEncoding('utf8');
   for await(const part of req){body+=part;requireMail(body.length<=16384);}
   const command=JSON.parse(body);
   res.setHeader('content-type','application/json');
   if(command.action==='exit'){
    requireMail(!core?.unsettled()&&!core?.pending(),'请先结清在途委托。');
    res.end('{"value":{}}');void close();return;
   }
   res.end(JSON.stringify(await handle(command)));
  }catch{res.writeHead(403);res.end('{"error":"会话已失效或仍有在途委托，请核对。"}');}
 });
 server.listen(0,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port;
  if(mode==='--embedded')process.stdout.write(origin+'/#'+token+'\n');
  else spawn('/usr/bin/open',[origin+'/#'+token],{stdio:'ignore'});
 });
}
