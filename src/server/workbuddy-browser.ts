import {serveLocalPage} from './workbuddy-http.ts';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {loadConfig} from './config.ts';
import {installer} from './workbuddy-install.ts';
import {portableDesk} from './workbuddy-portability.ts';
import {localDesk} from './workbuddy-desk.ts';
import {proposal,type Proposal} from './workbuddy-panel.ts';

type Options={desktop:string;explicit?:boolean;source?:string;installation?:string;release?:()=>void};
export async function startDesk(base:string,intent:Proposal,root?:string,options?:Options){
  const manage=options?.source?await installer(options.source,base,options.desktop):undefined;
  const local=options&&!manage?portableDesk(base,options.desktop,intent,options.installation??'local',options.explicit):undefined;
  const execute=local?.run??localDesk(base,intent,root);
  return serveLocalPage(manage,execute,local,options?.release);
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
