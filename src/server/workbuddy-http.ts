import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import type {installer} from './workbuddy-install.ts';
import type {portableDesk} from './workbuddy-portability.ts';
import type {localDesk} from './workbuddy-desk.ts';
import {backupRoute} from './backup-http.ts';

const assets=new Map([['/',['desk.html','text/html']],['/setup.js',['setup.js','text/javascript']],['/assist.js',['assist.js','text/javascript']],['/knowledge.js',['knowledge.js','text/javascript']],['/desk.js',['desk.js','text/javascript']],['/desk.css',['desk.css','text/css']]]);
export async function serveLocalPage(manage:Awaited<ReturnType<typeof installer>>|undefined,
 execute?:ReturnType<typeof localDesk>|ReturnType<typeof portableDesk>['run'],
 local?:ReturnType<typeof portableDesk>,release?:()=>void,
 single?:{assets:Map<string,[string,string]>;run:(a:Record<string,unknown>)=>Promise<unknown>}){
  const {createServer}=await import('node:http');
  const token=randomBytes(32).toString('hex');
  let origin='',busy=false,ended=false;
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'");
    const reject=(code:number)=>{res.writeHead(code);res.end();};
    if(ended||'http://'+req.headers.host!==origin)return reject(403);
    try{
      if(single&&req.method==='GET'){
        const file=single.assets.get(req.url??'');
        if(!file)return reject(404);
        res.setHeader('Content-Type',file[0]+'; charset=utf-8');res.end(file[1]);return;
      }
      const asset=manage&&req.url==='/'?['setup.html','text/html']:assets.get(req.url??'');
      if(manage&&asset&&!['setup.html','setup.js','desk.css'].includes(asset[0]!))return reject(404);
      if(req.method==='GET'&&asset){
        res.setHeader('Content-Type',asset[1]+'; charset=utf-8');
        res.end(readFileSync(new URL('../workbuddy/'+asset[0],import.meta.url)));
        return;
      }
      const transfer=local&&req.url?.startsWith(backupRoute);
      if(req.method!=='POST'||(!transfer&&req.url!=='/local')||req.headers.origin!==origin||
         req.headers.authorization!=='Bearer '+token||(!transfer&&req.headers['content-type']!=='application/json'))return reject(403);
      if(local&&transfer){
        if(busy)return reject(409);
        busy=true;
        try{timer.refresh();await local.transfer(req,res);}
        finally{busy=false;}
        return;
      }
      let length=0;
      const chunks:Buffer[]=[];
      for await(const data of req){length+=data.length;if(length>(single?150000:37000000))return reject(413);chunks.push(data);}
      const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(busy||ended)return reject(409);
      busy=true;
      try{
        timer.refresh();
        const result=single?await single.run(input):manage?manage(input.action,input.confirm):await execute!(input);
        res.setHeader('Content-Type','application/json');
        res.end(JSON.stringify(result));
        if(input.action==='close'||single&&input.action==='confirm')res.once('finish',close);
      }finally{busy=false;}
    }catch(error){
      const code=error&&typeof error==='object'&&'code'in error?String(error.code):error instanceof Error?error.message:'';
      if(res.headersSent)return res.destroy();
      if(code.startsWith('空间正在使用')){res.writeHead(409);res.end('{"code":"SPACE_BUSY"}');return;}
      const known=['SPACE_CHANGED','INSTALL_BUSY','PACKAGE_INVALID','ORIGINAL_ONLY','OUTBOUND_BLOCKED','INVALID_INPUT','INVALID_STATE','MATERIAL_UNAVAILABLE','REVISION_CONFLICT','OPERATION_CONFLICT','FORBIDDEN','PARENT_CLOSED','INVALID_REFERENCE','ACTIVE_EXECUTOR'];
      res.writeHead(409,{'Content-Type':'application/json'});
      res.end(JSON.stringify({code:known.includes(code)?code:'UNKNOWN'}));
    }
  });
  function close(){if(ended)return;ended=true;clearTimeout(timer);server.close(()=>release?.());server.closeAllConnections();}
  const timer=setTimeout(close,10*60*1000).unref();
  await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const address=server.address();
  if(!address||typeof address==='string')throw Error('Unavailable');
  origin='http://127.0.0.1:'+address.port;
  return {url:origin+'/#'+token,close};
}
