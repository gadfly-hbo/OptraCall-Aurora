import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {mkdirSync,renameSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {ensure,digest,uuid} from '../../../src/server/market-protocol.ts';
import {requireMail} from '../../../src/server/agent-mail-message.ts';
import {projectPaths,safeText,type Files} from './agent-mail-development.ts';
import {levels,type Registration,type Project,type ProjectReceipt} from '../../../src/shared/agent-mail-development.ts';

const env={HOME:process.env.HOME,PATH:process.env.PATH,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1',GIT_TERMINAL_PROMPT:'0',
 GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'https',GIT_LFS_SKIP_SMUDGE:'1',LC_ALL:'C'};
const oid=(v:string)=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const workflow='.github/workflows/synthetic.yml';
const workflowHash='ebca5ba4cc254c9db93b79fcb7db06a3a9cedcd6284ef8aa3b7c7b27f510dca3';
const api=async(path:string,fields?:string[])=>{
 const {stdout}=await promisify(execFile)('gh',['api',path,...(fields??[])],{env,timeout:20000,maxBuffer:2000000}).catch((err:unknown)=>{
  const auth=err instanceof Error&&/HTTP (401|403)|auth login/.test(err.message);
  requireMail(false,auth?'GitHub 登录或权限失效，请重新核对身份。':'GitHub 回执未确认，请核对网络及原请求。');
 });
 return JSON.parse(stdout);
};
export function checkRegistration(x:Registration){
 ensure(x&&typeof x.repo==='string'&&/^[a-zA-Z0-9-]+\/[\w-][\w.-]*$/.test(x.repo)&&x.repo.length<=130&&
  !/\/(optracall-aurora|optracall-task-market)$/i.test(x.repo)&&Number.isSafeInteger(x.issue)&&x.issue>0&&
  (x.ref==='main'||oid(x.ref))&&levels.includes(x.max));
 ensure(projectPaths(x.scope).length&&projectPaths(x.write).every(s=>x.scope.includes(s)));
 const tests=x.scope.filter(n=>n.startsWith('tests/'));
 ensure(x.scope.some(n=>n.startsWith('src/'))&&tests.some(n=>n.split('/').at(-1)!.startsWith('test'))&&
  new Set(tests.map(n=>n.slice(0,n.lastIndexOf('/')))).size===1);
 ensure(x.max==='read'?!x.write.length:x.write.some(p=>p.startsWith('tests/'))&&x.write.some(p=>p.startsWith('src/')));
}
type Entry={type:string;path:string;mode:string;sha:string;size:number};
export function checkTree(tree:{truncated:boolean;tree:Entry[]},scope:string[]){
 ensure(!tree.truncated&&tree.tree.length<=500);
 const files=new Map<string,Entry>(),seen=new Set<string>();
 for(const row of tree.tree){
  ensure(/^[\w./-]+$/.test(row.path)&&!seen.has(row.path.toLowerCase())&&!row.path.split('/').some(x=>!x||['.','..','.git','.gitmodules','.gitattributes'].includes(x.toLowerCase())));
  seen.add(row.path.toLowerCase());
  if(row.type==='tree'){ensure(row.mode==='040000');continue;}
  ensure(row.type==='blob'&&row.mode==='100644'&&oid(row.sha)&&row.size<=100000);
  if(/^\.github\/workflows\//i.test(row.path))ensure(row.path===workflow);
  files.set(row.path,row);
 }
 for(const name of ['AGENTS.md','SPEC.md',...scope])ensure(files.has(name)&&files.get(name)!.size<=20000);
 return files;
}
type Runs={total_count:number;workflow_runs:{event:string;repository:{id:number};run_attempt:number;head_sha:string;head_branch:string;conclusion:string|null;status:string}[]};
export function checkAllowance(runs:Runs){
 requireMail(Number.isInteger(runs.total_count)&&runs.total_count===runs.workflow_runs.length&&runs.total_count<4&&
  runs.workflow_runs.every(r=>r.run_attempt===1),'工程仓 CI 次数待核，未推送。');
}
export function checkRun(runs:Runs,r:Pick<ProjectReceipt,'commit'|'project'|'branch'>){
 const [run]=runs.workflow_runs;
 if(!run||run.status!=='completed')return false;
 requireMail(runs.total_count===1&&runs.workflow_runs.length===1&&run.conclusion==='success'&&run.head_sha===r.commit&&run.head_branch===r.branch&&run.run_attempt===1&&
  run.repository.id===r.project.repository&&run.event==='push','准确提交 CI 未通过或回执不唯一，未开 PR。');
 return true;
}
export function projectGit(repo:string){
 ensure(/^[a-zA-Z0-9-]+\/[\w-][\w.-]*$/.test(repo));
 const root='repos/'+repo,path=(p:string)=>root+'/'+p;
 async function identify(issue:number){
  const [user,r,i,members]=await Promise.all([api('user'),api(root),api(path('issues/'+issue)),api(path('collaborators?per_page=2'))]);
  ensure(r.full_name===repo&&r.private&&r.visibility==='private'&&!r.fork&&!r.archived&&!r.disabled&&r.default_branch==='main'&&
   r.owner.type==='User'&&r.permissions.admin&&r.owner.id===user.id&&members.length===1&&members[0].id===user.id&&
   !i.pull_request&&i.number===issue&&i.state==='open'&&i.user.id===user.id);
  return {owner:user.id as number,repository:r.id as number,issueHash:digest(JSON.stringify([i.id,i.title,i.body,i.assignees.map((a:{id:number})=>a.id)]))};
 }
 async function blob(entry:Entry){
  const b=await api(path('git/blobs/'+entry.sha));
  ensure(b.sha===entry.sha&&b.encoding==='base64');
  const bytes=Buffer.from(b.content,'base64');
  ensure(bytes.length===entry.size);
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  safeText(text);return text;
 }
 async function register(x:Registration):Promise<Project>{
  checkRegistration(x);ensure(x.repo===repo);
  const identity=await identify(x.issue);
  const ref=await api(path('commits/'+x.ref));
  const base=ref.sha;ensure(oid(base)&&(x.ref==='main'||base===x.ref));
  const files=checkTree(await api(path('git/trees/'+base+'?recursive=1')),x.scope);
  const ci=files.has(workflow);
  if(ci)ensure(digest(await blob(files.get(workflow)!))===workflowHash);
  ensure(x.max!=='pr'||ci);
  if(levels.indexOf(x.max)>=3)ensure((await api(path('commits/main'))).sha===base);
  return {...identity,ref:x.ref,repo,base,scope:x.scope,write:x.write,max:x.max,issue:x.issue,ci};
 }
 async function verify(p:Project){
  const fresh=await identify(p.issue);
  ensure(p.repo===repo&&fresh.owner===p.owner&&fresh.repository===p.repository&&fresh.issueHash===p.issueHash);
  if(p.ref==='main'||levels.indexOf(p.max)>=3)requireMail((await api(path('commits/main'))).sha===p.base,'工程 main 已变化，请重新登记基准。');
 }
 async function read(p:Project){
  await verify(p);
  const tree=checkTree(await api(path('git/trees/'+p.base+'?recursive=1')),p.scope);
  ensure(tree.has(workflow)===p.ci);
  if(p.ci)ensure(digest(await blob(tree.get(workflow)!))===workflowHash);
  const files:Files={};
  for(const key of ['AGENTS.md','SPEC.md',...p.scope])files[key]=await blob(tree.get(key)!);
  ensure(Buffer.byteLength(JSON.stringify(files))<=80000);
  return files;
 }
 async function lookupIdentity(p:Project){
  const [r,user]=await Promise.all([api(root),api('user')]);
  ensure(r.full_name===p.repo&&r.id===p.repository&&r.private&&r.owner.id===p.owner&&user.id===p.owner);
 }
 async function branchHead(branch:string){
  const a=await api(path('git/matching-refs/heads/'+branch));
  ensure(Array.isArray(a)&&a.length<=1);
  if(!a.length)return '';
  ensure(a[0].ref==='refs/heads/'+branch&&oid(a[0].object.sha));return a[0].object.sha as string;
 }
 async function budget(p:Project){
  const w=await api(path('actions/workflows?per_page=100'));
  ensure(w.total_count===Number(p.ci)&&(!p.ci||w.workflows[0].path===workflow&&w.workflows[0].state==='active'));
  if(p.ci){
   const runs=await api(path('actions/runs?per_page=5'));
   checkAllowance(runs);
  }
 }
 async function ci(r:ProjectReceipt){
  const runs=await api(path('actions/workflows/synthetic.yml/runs?event=push&head_sha='+r.commit));
  const [run]=runs.workflow_runs;
  if(!checkRun(runs,r))return '';
  const {jobs}=await api(path('actions/runs/'+run.id+'/jobs'));
  ensure(jobs.length===1&&jobs[0].head_sha===r.commit&&jobs[0].name==='synthetic'&&jobs[0].conclusion==='success');
  return 'https://github.com/'+repo+'/actions/runs/'+run.id;
 }
 async function pull(r:ProjectReceipt,create:boolean,recheck?:()=>Promise<void>){
  const title='Aurora · '+r.proof;
  const body='Refs #'+r.project.issue+'\n\nCandidate '+r.commit+'\n\n'+r.ci+'\n\nIndependent review recorded on the designated host. No merge or deployment.';
  const rows=await api(path('pulls?state=all&head='+encodeURIComponent(repo.split('/')[0]+':'+r.branch)));
  if(!create&&!rows.length)return '';
  ensure(rows.length===Number(!create));
  if(create){
   ensure(recheck);await recheck();
   requireMail(await branchHead(r.branch)===r.commit,'分支已变化，未开 PR。');
  }
  const pr=create?await api(path('pulls'),['-f','base=main','-f','head='+r.branch,'-f','title='+title,'-f','body='+body,'-F','draft=true']):rows[0];
  ensure(pr.head.repo.id===r.project.repository&&pr.head.sha===r.commit&&pr.base.sha===r.project.base&&pr.base.ref==='main'&&
   pr.head.ref===r.branch&&pr.user.id===r.project.owner&&pr.title===title&&pr.body?.replace(/\r\n/g,'\n')===body&&pr.state==='open');
  return 'https://github.com/'+repo+'/pull/'+pr.number;
 }
 return {register,verify,read,lookupIdentity,branchHead,budget,ci,pull};
}

// Reconstruct the selected text patch in a private bare repository. Never check out or run hooks.
export function localProject(root:string,r:ProjectReceipt){
 const p=r.project;
 ensure(uuid(r.id)&&r.branch==='aurora/'+r.id&&oid(p.base)&&(!r.commit||oid(r.commit)));
 const dir=join(root,'agent-mail-code-'+r.id),url='https://github.com/'+p.repo+'.git';
 const git=async(args:string[],data?:string)=>{
  const cmd=promisify(execFile)('/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','credential.helper=!gh auth git-credential',...args],{
   env,cwd:dir,timeout:45000,maxBuffer:1000000,encoding:'utf8'});
  if(data!==undefined)cmd.child.stdin!.end(data);
  return (await cmd).stdout;
 };
 const ref='refs/heads/'+r.branch;
 async function check(files:Files,original:Files){
  ensure(realpathSync(dir)===dir&&lstatSync(dir).isDirectory());
  const head=(await git(['rev-parse',ref])).trim();
  ensure(oid(head)&&(await git(['show','-s','--format=%B',head])).trim()==='Refs #'+p.issue+' · Aurora '+r.proof);
  ensure(oid(head)&&(!r.commit||head===r.commit)&&(await git(['rev-list','--parents','-1',head])).trim()===head+' '+p.base);
  const changed=Object.keys(files).filter(n=>files[n]!==original[n]).sort();
  const names=(await git(['diff-tree','--no-renames','--no-commit-id','--name-only','-r',p.base,head])).trim().split('\n');
  ensure(changed.length>0&&JSON.stringify(names)===JSON.stringify(changed));
  for(const n of changed)ensure(p.write.includes(n)&&(await git(['cat-file','blob',head+':'+n]))===files[n]&&
   (await git(['ls-tree',head,'--',n])).startsWith('100644 blob '));
  return head;
 }
 async function commit(files:Files,original:Files,guard:()=>Promise<void>){
  if(lstatSync(dir,{throwIfNoEntry:false})){
   ensure(realpathSync(dir)===dir&&lstatSync(dir).isDirectory());
   if(lstatSync(join(dir,'HEAD'),{throwIfNoEntry:false})){
    const refs=await git(['for-each-ref','--format=%(refname)','refs/heads']);
    if(refs.trim())return check(files,original);
   }
   renameSync(dir,dir+'-incomplete-'+randomUUID());
  }
  mkdirSync(dir,{mode:0o700});
  await git(['init','--bare','--template=','.']);
  await git(['fetch','--no-tags','--depth=1',url,p.base]);
  await git(['read-tree',p.base]);
  for(const [name,text] of Object.entries(files))if(original[name]!==text){
   ensure(p.write.includes(name)&&(await git(['cat-file','blob',p.base+':'+name]))===original[name]);
   const hash=(await git(['hash-object','-w','--stdin'],text)).trim();ensure(oid(hash));
   await git(['update-index','--cacheinfo','100644,'+hash+','+name]);
  }
  const tree=(await git(['write-tree'])).trim();ensure(oid(tree));
  await guard();
  const name=p.repo.split('/')[0]!;
  const head=(await git(['-c','user.name='+name,'-c','user.email='+p.owner+'+'+name+'@users.noreply.github.com','commit-tree',tree,'-p',p.base,'-m','Refs #'+p.issue+' · Aurora '+r.proof])).trim();
  ensure(oid(head));await git(['update-ref',ref,head,'0'.repeat(40)]);
  return check(files,original);
 }
 async function push(){
  ensure(r.commit);await git(['push','--no-verify','--force-with-lease='+ref+':',url,r.commit+':'+ref]);
 }
 return {commit,check,push};
}
