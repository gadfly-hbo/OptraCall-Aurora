import {homedir} from 'node:os';
import {join} from 'node:path';
import {manualAction,manualMini} from './agent-mail-manual.ts';
import {marketAgent,actions,type Action} from './market-agent.ts';
import {productMarket,connectionFrom,githubChannel,workerChannel} from './market-github.ts';
import {uuid} from './market-protocol.ts';

async function run(){
 const args=process.argv.slice(2);
 const mini=args[1]==='--mini',external=args[1]==='--market';
 if(mini)args.splice(1,1);
 const repo=external?args.splice(1,2)[1]:undefined;
 if(external&&!repo)throw Error('USAGE');
 const [agent,action,job,head,message]=args;
 if((agent!=='codex'&&agent!=='qoder')||!action||mini&&!manualAction(action))throw Error('USAGE');
 const write=actions.some(kind=>kind===action)||action==='retry';
 if(write?(!uuid(job)||!head||!/^[a-f0-9]{40}$/.test(head)||args.length>5):
    action==='list'?args.length!==2:action!=='status'||!uuid(job)||args.length!==3)throw Error('USAGE');
 const home=homedir();
 const data=process.env.AURORA_DATA_DIR??join(home,'Library/Application Support/OptraCall-Aurora');
 const raw=external?undefined:productMarket(data,process.env);
 const route=connectionFrom(raw?{AURORA_MARKET_CONNECTION:raw}:{});
 if(!route&&!repo)throw Error('NOT_CONFIGURED');
 if(mini)return manualMini(githubChannel(route!),data,agent,action,job!,head,message);
 const worker=marketAgent(repo?await workerChannel(repo):githubChannel(route!),join(home,'.optracall-aurora-agent'));
 if(action==='list')return worker.list();
 if(action==='status')return worker.status(agent,job!);
 return worker.act(agent,action as Action,job!,head!,message);
}
process.umask(0o077);
try{
 console.log(JSON.stringify(await run()));
}catch(error){
 const code=error instanceof Error?error.message:'';
 console.error(['LEASE_ENDING','UNKNOWN','PENDING','USAGE','NOT_CONFIGURED','MARKET_CONFLICT','MARKET_ACCOUNT','MARKET_UNAVAILABLE'].includes(code)?code:'CHECK_CONNECTION_AND_ORIGINAL');
 process.exitCode=1;
}
