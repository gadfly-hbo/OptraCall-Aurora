import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {loadConfig} from './config.ts';
import {installer} from './workbuddy-install.ts';
import {portableDesk} from './workbuddy-portability.ts';
import {backupRoute} from './backup-http.ts';
import {localDesk} from './workbuddy-desk.ts';
import {proposal,type Proposal} from './workbuddy-panel.ts';

const assets=new Map([['/',['desk.html','text/html']],['/setup.js',['setup.js','text/javascript']],['/assist.js',['assist.js','text/javascript']],['/knowledge.js',['knowledge.js','text/javascript']],['/desk.js',['desk.js','text/javascript']],['/desk.css',['desk.css','text/css']]]);
type Options={desktop:string;explicit?:boolean;source?:string;installation?:string;release?:()=>void};
export async function startDesk(base:string,intent:Proposal,root?:string,options?:Options){
  const {createServer}=await import("node:http");
  const manage=options?.source?await installer(options.source,base,options.desktop):undefined;
  const local=options&&!manage?portableDesk(base,options.desktop,intent,options.installation??'local',options.explicit):undefined;
  const execute=local?.run??localDesk(base,intent,root);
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
      const asset=manage&&req.url==='/'?['setup.html','text/html']:assets.get(req.url??'');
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
      for await(const data of req){length+=data.length;if(length>37000000)return reject(413);chunks.push(data);}
      const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(busy||ended)return reject(409);
      busy=true;
      try{
        timer.refresh();
        const result=manage?manage(input.action):await execute(input);
        res.setHeader('Content-Type','application/json');
        res.end(JSON.stringify(result));
        if(input.action==='close')close();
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
  function close(){if(ended)return;ended=true;clearTimeout(timer);server.close(()=>options?.release?.());server.closeAllConnections();}
  const timer=setTimeout(close,10*60*1000).unref();
  await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const address=server.address();
  if(!address||typeof address==='string')throw Error('Unavailable');
  origin='http://127.0.0.1:'+address.port;
  return {url:origin+'/#'+token,close};
}

export async function launchDesk(guard?:{close():void;epoch():string},source?:string){
  let line='';
  if(!source)for await(const bytes of process.stdin){line+=bytes;if(line.length>65536)throw Error('Invalid proposal');}
  const intent=source?{mode:'desk' as const,text:'',date:'',ref:randomUUID()}:proposal(JSON.parse(line),true);
  if(!intent||guard&&guard.epoch()!==process.argv[4])throw Error('Invalid proposal');
  const desk=await startDesk(join(homedir(),'.aurora-workbuddy'),intent,undefined,{
    explicit:process.env.AURORA_DATA_DIR!==undefined,
    desktop:loadConfig({AURORA_DATA_DIR:process.env.AURORA_DATA_DIR}).dataDir,...(source?{source}:{}),
    ...(guard?{installation:process.argv[3]!,release:guard.close}:{})});
  const {execFile}=await import('node:child_process');
  execFile('/usr/bin/open',[desk.url],error=>{if(error)desk.close();});
}
