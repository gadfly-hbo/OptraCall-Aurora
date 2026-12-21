// Run at the repository root. Only create installs a narrower checkout.
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {basename,dirname,isAbsolute,join,sep} from 'node:path';

const root=process.cwd();
const approved=JSON.parse(readFileSync(new URL('./task-worktree-evidence.json',import.meta.url)));
const scope=/^[a-z0-9][a-z0-9-]*$/;
const marker='aurora-task-worktree.json';
const operations=['MERGE_HEAD','CHERRY_PICK_HEAD','REVERT_HEAD','rebase-apply','rebase-merge','sequencer','index.lock'];
const ensure=(yes,message)=>{if(!yes)throw Error(message);};
const lines=text=>text.split('\n').filter(Boolean);
const paths=text=>text.split('\0').filter(Boolean);
function call(cwd,args,input) {
 return execFileSync('git',args,{cwd,input,encoding:'utf8',maxBuffer:32*1024*1024,stdio:['pipe','pipe','pipe']});
}
const git=(...args)=>call(root,args);
const gitDir=dir=>call(dir,['rev-parse','--absolute-git-dir']).trimEnd();
const common=dir=>call(dir,['rev-parse','--path-format=absolute','--git-common-dir']).trimEnd();
const present=file=>!!lstatSync(file,{throwIfNoEntry:false});
function assertIdle(dir) {
 const admin=gitDir(dir);
 ensure(!operations.some(op=>present(join(admin,op))),'Git operation in progress; preserve this worktree.');
}
function scopes(args) {
 return args.map(input=>{
  const id=input.match(/^openspec\/changes\/([a-z0-9-]+)(?:\/.*)?$/)?.[1]??input;
  ensure(scope.test(id)&&!input.includes('..'),'Expected a change ID or an OpenSpec path.');
  return id;
 });
}
function eligible(dir,ref) {
 const trees=paths(call(dir,['ls-tree','-rd','-z',ref,'--','openspec/changes']));
 const ids=[];
 for(const entry of trees) {
  const match=entry.match(/^040000 tree ([a-f0-9]+)\topenspec\/changes\/([a-z0-9-]+)\/evidence$/);
  if(match&&approved[match[2]]===match[1])ids.push(match[2]);
 }
 return ids.sort();
}
function patterns(ids) {
 return ['/*',...ids.flatMap(id=>['png','gz'].map(ext=>'!/openspec/changes/'+id+'/evidence/**/*.'+ext))];
}
// Expand the enclosing evidence directory for literal inputs in executable paths.
function referenced(ref) {
 const r=spawnSync('git',['grep','-I','--no-textconv',...(ref?[]:['--untracked']),'-F','-e','openspec/changes/',...(ref?[ref]:[]),
  '--','scripts','tests','src','.github','contracts','package.json'],{encoding:'utf8',maxBuffer:16*1024*1024});
 if(r.status!==0&&r.status!==1)return null;
 return new Set(Array.from(r.stdout.matchAll(/openspec\/changes\/([a-z0-9-]+)\/evidence\/[^\n'"]*?\.(?:png|gz)\b/g),m=>m[1]));
}
function setRules(dir,ids) {
 call(dir,['sparse-checkout','set','--no-cone','--no-sparse-index','--stdin'],patterns(ids).join('\n')+'\n');
}
function create([branch,destination,...inputs]) {
 ensure(branch?.startsWith('codex/')&&destination&&isAbsolute(destination),'create codex/<task> <new absolute directory> [change ...]');
 git('check-ref-format','--branch',branch);
 assertIdle(root);
 ensure(gitDir(root)===common(root)&&git('branch','--show-current').trim()==='main','Create from the full primary main checkout.');
 ensure(!lines(git('config','--name-only','--list')).includes('core.sparsecheckout')||
  git('config','--bool','core.sparsecheckout').trim()==='false','Preserve the existing sparse source checkout.');
 const dir=join(realpathSync(dirname(destination)),basename(destination));
 ensure(!present(dir)&&!paths(git('worktree','list','--porcelain','-z')).some(line=>
  line.startsWith('worktree ')&&(dir+sep).startsWith(line.slice(9)+sep)),'Use a new directory outside existing worktrees.');
 ensure(git('remote','get-url','origin').trim()==='https://github.com/gadfly-hbo/OptraCall-Aurora.git','Unexpected origin.');
 const base=git('rev-parse','--verify','refs/remotes/origin/main^{commit}').trim();
 const keep=new Set(scopes(inputs));
 const direct=referenced(base);
 const ids=eligible(root,base).filter(id=>direct&&!direct.has(id)&&!keep.has(id));
 const config=lines(git('config','--local','--name-only','--list'));
 const [major,minor]=git('version').match(/\d+/g).map(Number);
 const supported=major>2||(major===2&&minor>=42);
 const sparse=ids.length&&supported&&!config.some(k=>['core.worktree','core.sparsecheckout','core.sparsecheckoutcone'].includes(k));
 // The source repository can have unrelated WIP. Never switch it or touch its index.
 git('worktree','add',...(sparse?['--no-checkout']:[]),'--no-track','-b',branch,dir,base);
 if(sparse) {
  const admin=gitDir(dir);
  ensure(admin!==common(dir)&&!present(join(admin,'index')),'Unexpected index. Inspect the new worktree before continuing.');
  setRules(dir,ids);
  // Materialize only the fresh, initially empty index.
  call(dir,['read-tree','-mu','HEAD']);
  writeFileSync(join(admin,marker),JSON.stringify({branch,base}),{flag:'wx'});
 }
 ensure(!call(dir,['status','--porcelain']),'Unexpected changes after creation. Preserve for inspection.');
 console.log(JSON.stringify({dir,branch,base,profile:sparse?'sparse':'full'}));
}

function inspect() {
 const admin=gitDir(root);
 const skipped=paths(git('ls-files','-t','-z')).filter(x=>x.startsWith('S ')).map(x=>x.slice(2));
 const file=join(admin,marker);
 const branch=git('branch','--show-current').trim();
 const head=git('rev-parse','HEAD').trim();
 const dirty=!!git('status','--porcelain','--untracked-files=all');
 const sparse=lines(git('config','--name-only','--list')).includes('core.sparsecheckout')&&
  git('config','--bool','core.sparsecheckout').trim()==='true';
 const summary={head,branch,dirty,profile:sparse?'sparse':'full',omitted:skipped.length};
 if(!sparse) {
  ensure(!skipped.length,'Unexpected skip-worktree entries; inspect manually.');
  return {summary,ids:[],skipped};
 }
 ensure(admin!==common(root)&&existsSync(file),'Not an Aurora-managed sparse worktree.');
 const record=JSON.parse(readFileSync(file,'utf8'));
 ensure(branch===record.branch&&branch.startsWith('codex/'),'Unexpected task branch.');
 const rules=lines(git('sparse-checkout','list'));
 const ids=rules.filter(x=>x.endsWith('.png')).map(x=>x.split('/')[3]);
 ensure(/^[a-f0-9]{40}$/.test(record.base)&&ids.every(id=>scope.test(id)&&Object.hasOwn(approved,id))&&
  JSON.stringify(patterns(ids))===JSON.stringify(rules),'Unrecognized rules. Preserve manual settings.');
 return {summary,ids,skipped,base:record.base};
}
function expand(state,keep,full=false) {
 if(state.summary.profile==='full')return state;
 const ids=full?[]:state.ids.filter(id=>!keep.has(id));
 if(ids.length===state.ids.length&&!full)return state;
 assertIdle(root);
 if(ids.length)setRules(root,ids);
 else git('sparse-checkout','disable');
 const next=inspect();
 const before=new Set(state.skipped);
 ensure(next.skipped.every(p=>before.has(p)),'Unexpected checkout contraction.');
 for(const f of state.skipped) {
  if(!ids.includes(f.split('/')[2]))ensure(present(f),'Required input is still missing: '+f);
 }
 return next;
}
function verify(inputs) {
 assertIdle(root);
 const state=inspect();
 if(!state.ids.length)return state;
 const direct=referenced();
 if(!direct)return expand(state,new Set(),true);
 const keep=new Set([...direct,...scopes(inputs)]);
 const unchanged=new Set(eligible(root,'HEAD'));
 for(const id of state.ids)if(!unchanged.has(id))keep.add(id);
 const changed=paths(git('diff','--name-only','-z',state.base,'--','openspec/changes')+
  git('ls-files','-z','--others','--exclude-standard','--','openspec/changes'));
 for(const file of changed)keep.add(file.split('/')[2]);
 return expand(state,keep);
}
async function run([script,...inputs]) {
 ensure(gitDir(root)!==common(root),'Run validation in a linked task worktree.');
 ensure(['check','test:browser','build:workbuddy','package:workbuddy'].includes(script),'Expected a project validation script.');
 const state=verify(inputs);
 const missing=new Set();
 const omitted=new Set(state.skipped);
 let unknown=false;
 async function once(){
  const child=spawn('npm',['run',script],{stdio:['ignore','pipe','pipe']});
  for(const [stream,sink] of [[child.stdout,process.stdout],[child.stderr,process.stderr]]) {
   let prior='';
   stream.setEncoding('utf8');
   stream.on('data',chunk=>{
    sink.write(chunk);
    const text=prior+chunk;
    for(const line of text.split('\n')){
     if(!/ENOENT|MODULE_NOT_FOUND|Cannot find (module|package)/.test(line))continue;
     unknown=true;
     for(const m of line.matchAll(/openspec\/changes\/([a-z0-9-]+)\/evidence\/[^'"]+?\.(?:png|gz)/g)){
      if(omitted.has(m[0]))missing.add(m[1]);
     }
    }
    prior=text.slice(-1024);
   });
  }
  return new Promise((resolve,reject)=>{
   child.once('error',reject);
   child.once('close',code=>resolve(code??1));
  });
 }
 const first=await once();
 if(!first||!unknown||!state.skipped.length)return first;
 console.error('Original check failed (exit '+first+'). Preserve the preceding output.');
 const current=inspect();
 ensure(current.summary.head===state.summary.head&&current.summary.branch===state.summary.branch,'Candidate changed during validation.');
 if(!missing.size) {
  expand(current,new Set(),true);
  console.error('Unknown missing input. Full checkout restored; diagnose before rerunning.');
  return first;
 }
 expand(current,missing);
 console.error('Restored historical inputs; retrying once:',...missing);
 return once();
}

async function delivery(summary,number) {
 ensure(/^[1-9]\d*$/.test(number),'Expected a PR number.');
 const {verifyCI}=await import('./macos/guards.mjs');
 const repo='gadfly-hbo/OptraCall-Aurora';
 const read=path=>JSON.parse(execFileSync('gh',['api','repos/'+repo+'/'+path],{
  encoding:'utf8',timeout:30000,maxBuffer:8*1024*1024
 }));
 const pr=read('pulls/'+number);
 const merge=pr.merge_commit_sha;
 ensure(pr.merged&&pr.base.ref==='main'&&pr.head.repo?.full_name===repo&&pr.head.sha===summary.head&&
  pr.head.ref===summary.branch&&/^[a-f0-9]{40}$/.test(merge),'Merged PR does not match this task head.');
 const runs=read('actions/workflows/ci.yml/runs?branch=main&event=push&head_sha='+merge+'&per_page=100').workflow_runs;
 const run=runs.filter(x=>x.head_sha===merge).sort((a,b)=>b.id-a.id)[0];
 ensure(run&&verifyCI(run,read('actions/runs/'+run.id+'/jobs?filter=latest&per_page=100').jobs,merge),
  'Main push CI or its matrix is not successful.');
 ensure(git('rev-parse','HEAD').trim()===summary.head,'Task head changed during closeout.');
 return {pr:Number(number),merge,mainCI:run.id};
}

async function main([action,...args]){
 ensure(realpathSync(git('rev-parse','--show-toplevel').trimEnd())===root,'Run from the worktree root.');
 if(action==='create')return create(args);
 if(action==='run'){process.exitCode=await run(args);return;}
 let state;
 if(action==='verify')state=verify(args);
 else if(action==='expand'||action==='full'){
  const current=inspect();
  ensure(current.summary.profile==='sparse'||action==='full','No managed sparse checkout to expand.');
  state=expand(current,new Set(scopes(args)),action==='full');
 }else if(action==='inspect'||action==='closeout')state=inspect();
 else throw Error('Expected create, inspect, verify, expand, full, run or closeout.');
 if(action==='closeout'){
  ensure(args.length<=1,'Expected at most one PR number.');
  if(args.length)state.summary.delivery=await delivery(state.summary,args[0]);
  state.summary.ignored=lines(git('status','--porcelain','--ignored=matching')).filter(x=>x.startsWith('!! '));
  state.summary.review='Read only. Check PR, main CI, owners, WIP, evidence and recovery before cleanup.';
 }
 console.log(JSON.stringify({...state.summary,scopes:state.ids}));
}
main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
