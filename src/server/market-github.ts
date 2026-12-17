import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs';
import type {Issue,IssuePort} from './market-issue.ts';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parseStrictJson} from './json-input.ts';
import {contract,digest,ensure,replayMarket,uuid,validateEvent,type MarketEvent,type SignedEvent} from './market-protocol.ts';

export interface MarketConnection{repo:string;publisher:number;login:string;repositoryId:string;anchor:string}
export class MarketNetworkError extends Error {}
export interface Channel {
 connection:MarketConnection;
 verify():Promise<void>;
 lookup(login:string):Promise<number>;
 read(job:string):Promise<SignedEvent[]>;
 append(event:MarketEvent,head:string,data?:string,beforeCommit?:()=>void):Promise<string>;
 download(row:SignedEvent):Promise<string>;
}
// Product-only instance metadata. Keys stay with the logged-in GitHub CLI user.
export function productMarket(dataDir:string,env:NodeJS.ProcessEnv){
 if(env.AURORA_MARKET_CONNECTION!==undefined)return env.AURORA_MARKET_CONNECTION;
 const dir=join(dataDir,'launcher'),file=join(dir,'market.json');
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
export function connectionFrom(env:NodeJS.ProcessEnv):MarketConnection|null{
 if(!env.AURORA_MARKET_CONNECTION)return null;
 const value=parseStrictJson(Buffer.from(env.AURORA_MARKET_CONNECTION)) as MarketConnection;
 ensure(Object.keys(value).sort().join(',')==='anchor,login,publisher,repo,repositoryId');
 const {repo,publisher,login,repositoryId,anchor}=value;
 ensure(typeof repo==='string'&&typeof login==='string'&&typeof repositoryId==='string'&&typeof anchor==='string');
 ensure(/^[\w.-]+\/[\w.-]+$/.test(repo)&&!repo.split('/').some(x=>/^\.+$/.test(x))&&/^[a-z\d-]+$/i.test(login));
 ensure(Number.isSafeInteger(publisher)&&publisher>0&&/^[\w-]+$/.test(repositoryId)&&/^[a-f\d]{40}$/.test(anchor));
 return {repo,publisher,login,repositoryId,anchor};
}
type Commit={
 oid:string;committedDate:string;signature:null|{isValid:boolean;wasSignedByGitHub:boolean};
 author:{user:null|{databaseId:number;login:string}};
 file:null|{object:{text:string;isTruncated:boolean}};
 parents:{totalCount:number;nodes:{oid:string}[]};
};
const fields='oid committedDate signature{isValid wasSignedByGitHub} author{user{login databaseId}}';
const issueFields='number author{login ...on User{databaseId}} body state lastEditedAt';
const repoFields='id isPrivate viewerPermission';
const file='object{...on Blob{text isTruncated}}';
const mutation='mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid committedDate signature{isValid wasSignedByGitHub} author{user{login databaseId}}}}}';
const encode=(s:string)=>Buffer.from(s).toString('base64');
export interface AgentChannel extends Pick<Channel,'connection'|'verify'|'read'|'download'|'append'>{
 actor?:{id:number;login:string};
 scopedJob?:string;
 activation():Promise<number>;
 jobs(since:number):Promise<string[]>;
}
// The publisher pins its configured account. External workers use their own active gh account.
function githubRequest(login?:string){
 async function credential(){
  const {stdout}=await promisify(execFile)('gh',['auth','token','--hostname','github.com',...(login?['--user',login]:[])],{
   timeout:5000,maxBuffer:4096,env:{HOME:process.env.HOME,PATH:process.env.PATH,GH_PROMPT_DISABLED:'1',...(!login&&process.env.GH_TOKEN?{GH_TOKEN:process.env.GH_TOKEN}:{})}
  }).catch(()=>{throw Error('MARKET_ACCOUNT');});
  return stdout.trim();
 }
 // Pin the worker credential for one command, including the conditional write.
 let active:Promise<string>|undefined;
 async function request(path:string,body?:object,anchor?:string){
  const token=await (login?credential():(active??=credential()));
  const response=await fetch('https://api.github.com/'+path,{redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'},
   ...(body?{method:'POST',body:JSON.stringify(body)}:{})}).catch(()=>{throw new MarketNetworkError();});
  if(!response.ok)throw Error('MARKET_UNAVAILABLE');
  const result=await response.json();
  if(result.errors){
   // The pinned protocol commit and its ancestors intentionally contain no ticket.
   const r=result.data?.repository,items=(r?.ref?.target??r?.target)?.history?.nodes as Commit[]|undefined;
   const root=items?.findIndex(v=>v.oid===anchor)??-1;
   if(!anchor||root<0||!result.errors.every((e:{type:string;path:(number|string)[]})=>{
    const i=e.path?.at(-2);
    return e.type==='NOT_FOUND'&&e.path.at(-1)==='file'&&typeof i==='number'&&i>=root&&e.path.at(-3)==='nodes';
   }))throw Error('MARKET_UNCERTAIN');
  }
  return result;
 }
 return request;
}

const validRepo=(repo:string)=>/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(repo)&&!repo.endsWith('/.')&&!repo.endsWith('/..');
export async function workerChannel(repo:string){
 ensure(validRepo(repo));
 const [owner,name]=repo.split('/');
 const request=githubRequest();
 const result=await request('graphql',{query:'query($owner:String!,$name:String!){viewer{login databaseId} repository(owner:$owner,name:$name){nameWithOwner '+repoFields+' owner{...on User{login databaseId}} ref(qualifiedName:"refs/heads/main"){target{...on Commit{'+fields+' file(path:"agent.json"){'+file+'}}}}}}',variables:{owner,name}});
 const {viewer,repository:r}=result.data;
 ensure(r.nameWithOwner===repo&&r.isPrivate&&r.owner.databaseId&&viewer?.databaseId&&viewer.login);
 const v:Commit=r.ref.target;
 ensure(v.signature?.isValid&&v.signature.wasSignedByGitHub&&v.author.user?.databaseId===r.owner.databaseId&&v.file?.object.text&&!v.file.object.isTruncated);
 const gate=parseStrictJson(Buffer.from(v.file.object.text)) as {anchor:string;enabled:boolean;contract:string};
 ensure(gate.contract==='aurora.agent/1'&&gate.enabled===true&&/^[a-f0-9]{40}$/.test(gate.anchor));
 const connection={repo,repositoryId:r.id,anchor:gate.anchor,publisher:r.owner.databaseId,login:r.owner.login};
 // Installation tokens do not have a personal repository role. Never infer membership.
 if(viewer.login==='github-actions[bot]'){
  const job=process.env.AURORA_MARKET_JOB;
  ensure(viewer.databaseId===41898282&&process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY===repo&&process.env.GH_TOKEN&&uuid(job));
  return channel(connection,{login:viewer.login,id:viewer.databaseId},request,job);
 }
 return channel(connection,{login:viewer.login,id:viewer.databaseId},request);
}
export function githubChannel(connection:MarketConnection){
 return channel(connection,{login:connection.login,id:connection.publisher},githubRequest(connection.login));
}
function channel(connection:MarketConnection,actor:{login:string;id:number},request:ReturnType<typeof githubRequest>,scopedJob?:string):Channel & AgentChannel & IssuePort{
 const {repo,publisher,repositoryId,anchor}=connection,[owner,name]=repo.split('/');
 async function query(args:string,selection:string,values:object){
  const data=await request('graphql',{query:'query($owner:String!,$name:String!,'+args+'){viewer{login databaseId} repository(owner:$owner,name:$name){'+repoFields+' '+selection+'}}',variables:{owner,name,...values}},anchor);
  const {viewer,repository:r}=data.data;
  ensure(viewer.databaseId===actor.id&&viewer.login===actor.login&&r.id===repositoryId&&r.isPrivate&&
   (scopedJob?r.viewerPermission===null:['ADMIN','WRITE','MAINTAIN'].includes(r.viewerPermission)));
  return r;
 }
 const branch=(job:string)=>{ensure(uuid(job)&&(!scopedJob||job===scopedJob));return 'refs/heads/jobs/'+job;};
 async function read(job:string){
  const ref=branch(job),rows:SignedEvent[]=[];
  let next:string|undefined;
  for(;;){
   const selection='target{...on Commit{history(first:40){nodes{'+fields+' parents(first:1){totalCount nodes{oid}} file(path:"event.json"){'+file+'}}}}}';
   const r=next?await query('$oid:GitObjectID!',selection.replace('target{','target:object(oid:$oid){'),{oid:next}):
    await query('$ref:String!','ref(qualifiedName:$ref){'+selection+'}',{ref});
   if(!next&&!r.ref)return [];
   const commits:Commit[]=(next?r.target:r.ref.target).history.nodes;
   ensure(commits.length>0);
   for(const v of commits){
    ensure(!next||v.oid===next);
    if(v.oid===anchor){
     rows.reverse();replayMarket(job,publisher,anchor,rows);return rows;
    }
    ensure(v.signature?.isValid&&v.signature.wasSignedByGitHub&&v.parents.totalCount===1&&v.file?.object.text&&!v.file.object.isTruncated);
    let user=v.author.user;
    if(!user){
     const detail=await request('repos/'+repo+'/commits/'+v.oid);
     ensure(detail.sha===v.oid&&detail.author?.type==='Bot'&&detail.commit.verification.verified);
     user={login:detail.author.login,databaseId:detail.author.id};
    }
    const event=parseStrictJson(Buffer.from(v.file.object.text)) as MarketEvent;
    next=v.parents.nodes[0]!.oid;
    rows.push({sha:v.oid,parent:next,actor:user.databaseId,login:user.login,verified:true,at:new Date(v.committedDate).toISOString(),event});
   }
   ensure(next&&rows.length<10000);
  }
 }
 return {connection,actor,read,...(scopedJob?{scopedJob}:{}),
  async verify(){
   const r=await query('$oid:GitObjectID!','object(oid:$oid){...on Commit{'+fields+' file(path:"market.json"){'+file+'}}}',{oid:anchor});
   const v:Commit=r.object;
   ensure(v.oid===anchor&&v.signature?.isValid&&v.signature.wasSignedByGitHub&&v.author.user?.databaseId===publisher&&v.file?.object.text);
   const p=JSON.parse(v.file.object.text);
   ensure(p.protocol===contract&&p.publisher===publisher&&p.visibility==='private'&&p.branch==='jobs/'&&p.file==='event.json');
  },
  async activation(){
   const r=await query('$ref:String!','ref(qualifiedName:$ref){target{...on Commit{'+fields+' file(path:"agent.json"){'+file+'}}}}',{ref:'refs/heads/main'});
   const v:Commit=r.ref.target;
   ensure(v.signature?.isValid&&v.signature.wasSignedByGitHub&&v.author.user?.databaseId===publisher&&v.file?.object.text&&!v.file.object.isTruncated);
   const gate=parseStrictJson(Buffer.from(v.file.object.text)) as {contract:string;anchor:string;since:string;enabled:boolean};
   ensure(gate.contract==='aurora.agent/1'&&gate.enabled===true&&gate.anchor===anchor&&typeof gate.since==='string'&&Number.isFinite(Date.parse(gate.since)));
   return Date.parse(gate.since);
  },
  async jobs(since){
   if(scopedJob)return [scopedJob];
   const jobs=new Set<string>();
   let cursor:string|null=null;
   for(;;){
    const r=await query('$after:String','refs(refPrefix:"refs/heads/jobs/",first:100,after:$after){nodes{name target{...on Commit{committedDate}}} pageInfo{endCursor hasNextPage}}',{after:cursor});
    for(const ref of r.refs.nodes){
     const id=ref.name.replace(/^jobs\//,'');
     if(uuid(id)&&Date.parse(ref.target.committedDate)>=since)jobs.add(id);
    }
    const page=r.refs.pageInfo;
    if(!page.hasNextPage)return [...jobs];
    ensure(page.endCursor&&page.endCursor!==cursor);
    cursor=page.endCursor;
   }
  },
  async issue(number){
   ensure(Number.isSafeInteger(number)&&number>0);
   const r=await query('$number:Int!','issue(number:$number){'+issueFields+'}',{number});
   ensure(r.issue?.number===number);
   return r.issue;
  },
  async findIssue(job,sha){
   const marker='<!-- aurora.issue/1 '+job+' '+sha+' ';
   let cursor:string|null=null;
   for(;;){
    const r=await query('$after:String,$creator:String!','issues(first:40,after:$after,filterBy:{createdBy:$creator}){nodes{'+issueFields+'} pageInfo{endCursor hasNextPage}}',{after:cursor,creator:connection.login});
    const found=r.issues.nodes.find((i:Issue)=>i.body.startsWith(marker));
    if(found)return found;
    const page=r.issues.pageInfo;
    if(!page.hasNextPage)return null;
    ensure(page.endCursor&&page.endCursor!==cursor);cursor=page.endCursor;
   }
  },
  async portable(){
   const r=await query('$ref:String!','ref(qualifiedName:$ref){target{...on Commit{'+fields+' file(path:"aurora-issue.mjs"){'+file+'}}}}',{ref:'refs/heads/main'});
   const v:Commit=r.ref.target;
   ensure(v.signature?.isValid&&v.signature.wasSignedByGitHub&&v.author.user?.databaseId===publisher&&v.file?.object.text&&!v.file.object.isTruncated);
   return {revision:v.oid,hash:digest(v.file.object.text)};
  },
  async createIssue(title,body){
   ensure(actor.id===publisher);
   const result=await request('repos/'+repo+'/issues',{title,body});
   ensure(result.user?.id===publisher&&Number.isSafeInteger(result.number));
   return result.number;
  },
  async comment(number,row){
   ensure(Number.isSafeInteger(number)&&number>0&&row.actor===actor.id&&row.verified);
   const prefix='repos/'+repo+'/issues/'+number+'/comments';
   const marker='<!-- aurora.receipt '+row.sha+' -->';
   for(let page=1;;page++){
    const data=await request(prefix+'?per_page=100&page='+page);
    ensure(Array.isArray(data));
    if(data.some(c=>c.user?.id===actor.id&&c.body?.startsWith(marker)))return;
    if(data.length<100)break;
   }
   const body=marker+'\n**'+row.event.kind+'** · [查看签名回执](https://github.com/'+repo+'/commit/'+row.sha+')\n\n'+
    row.event.message.split(/\r?\n/).map(line=>'    '+line).join('\n');
   const created=await request(prefix,{body});
   ensure(created.user?.id===actor.id&&created.body.startsWith(marker));
  },
  async lookup(account){
   ensure(/^[\w-]+(?:\[bot\])?$/i.test(account));
   const u=await request('users/'+encodeURIComponent(account));
   ensure(u.login.toLowerCase()===account.toLowerCase()&&Number.isSafeInteger(u.id)&&['User','Bot'].includes(u.type));
   return u.id;
  },
  async append(event,head,data,beforeCommit){
   validateEvent(event);
   const ref=branch(event.job);
   ensure(uuid(event.operation)&&event.digest===(data?digest(data):null));
   const r=await query('$ref:String!','ref(qualifiedName:$ref){id target{oid}}',{ref});
   let id=r.ref?.id;
   if(!id){
    ensure(head===anchor&&(event.kind==='publish'||event.kind==='cancel'));
    const created=await request('graphql',{query:'mutation($input:CreateRefInput!){createRef(input:$input){ref{id}}}',variables:{input:{repositoryId,name:ref,oid:anchor}}});
    id=created.data.createRef.ref.id;
   }else ensure(head===r.ref.target.oid);
   const additions=[{path:'event.json',contents:encode(JSON.stringify(event))}];
   if(data)additions.push({path:'data/'+event.operation,contents:encode(data)});
   beforeCommit?.();
   const result=await request('graphql',{query:mutation,variables:{input:{branch:{id},expectedHeadOid:head,message:{headline:'Aurora '+event.kind+' '+event.operation},fileChanges:{additions}}}});
   const v:Commit=result.data.createCommitOnBranch.commit;
   ensure(v.signature?.isValid&&v.signature.wasSignedByGitHub);
   if(!v.author.user){
    const detail=await request('repos/'+repo+'/commits/'+v.oid);
    ensure(detail.sha===v.oid&&detail.author?.type==='Bot'&&detail.commit.verification.verified&&detail.author.id===actor.id);
   }else ensure(v.author.user.databaseId===actor.id);
   return v.oid;
  },
  async download(row){
   ensure(uuid(row.event.operation));
   const r=await query('$oid:GitObjectID!,$path:String!','object(oid:$oid){...on Commit{file(path:$path){'+file+'}}}',{oid:row.sha,path:'data/'+row.event.operation});
   const blob=r.object.file.object;
   ensure(!blob.isTruncated&&typeof blob.text==='string'&&digest(blob.text)===row.event.digest);
   return blob.text;
  }};
}
