import {homedir} from 'node:os';
import {join} from 'node:path';
import {actions,marketAgent,type Action} from './market-agent.ts';
import {workerChannel} from './market-github.ts';
import {binding,issueAddress,verifiedPublication} from './market-issue.ts';
import {ensure} from './market-protocol.ts';

async function run(){
 const [url,action,head,message,...extra]=process.argv.slice(2);
 ensure(url&&action&&!extra.length);
 const read=action==='status'||action==='sync';
 ensure(read?head===undefined:(actions.some(k=>k===action)||action==='retry')&&head);
 const {repo,number}=issueAddress(url);
 const ch=await workerChannel(repo);
 const issue=await ch.issue(number);
 const {job}=binding(issue);
 const rows=await ch.read(job);
 const publication=verifiedPublication(issue,ch.connection,rows,read);
 const {handoff}=publication.event;
 const worker=marketAgent(ch,join(homedir(),'.optracall-aurora-agent'));
 if(!read)ensure(rows.at(-1)?.sha===head);
 const inspect=()=>worker.issueHistory('external',job,handoff);
 const original=read?await inspect():null;
 const result=!original?await worker.act('external',action as Action,job,head!,message):
  original.active?await worker.status('external',job,handoff):
  {job,archived:true,owned:false,input:null,output:null,events:original.receipts.map(({event:e,sha,at})=>({sha,at,kind:e.kind,operation:e.operation,message:e.message}))};
 if(action==='status')return result;
 // A failed comment never rolls back a signed receipt or asks for a second delivery.
 try{
  const latest=original??await inspect();
  const fresh=await ch.issue(number);
  ensure(fresh.body===issue.body&&fresh.state==='OPEN'&&fresh.lastEditedAt===null&&fresh.author?.databaseId===ch.connection.publisher);
  const receipts=latest.receipts.filter(r=>read||r.parent===head);
  for(const row of receipts)await ch.comment(number,row);
  return {...result,comment:receipts.length?'confirmed':'no_current_receipt'};
 }catch{return {...result,comment:'pending'};}
}
process.umask(0o077);
try{
 console.log(JSON.stringify(await run()));
}catch(error){
 const code=error instanceof Error?error.message:'';
 console.error(['LEASE_ENDING','UNKNOWN','PENDING','MARKET_CONFLICT','MARKET_ACCOUNT','MARKET_UNAVAILABLE'].includes(code)?code:'CHECK_CONNECTION_AND_ORIGINAL');
 process.exitCode=1;
}
