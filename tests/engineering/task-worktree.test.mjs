import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {chmodSync,existsSync,readFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';

const tool=new URL('../../scripts/task-worktree.mjs',import.meta.url);
const png='openspec/changes/past/evidence/final/shot.png';
const gz='openspec/changes/old/evidence/report.gz';
test('SW3 both checkout profiles retain the exact workflow used by the coverage ledger',()=>{
 const ledger=JSON.parse(readFileSync(new URL('../../docs/v0.1.0-coverage.json',import.meta.url)));
 const workflow=readFileSync(new URL('../../docs/engineering-workflow.md',import.meta.url));
 assert.equal(createHash('sha256').update(workflow).digest('hex'),
  ledger.sources.find(s=>s.path==='docs/engineering-workflow.md').sha256);
});

function fixture(t) {
 const root=mkdtempSync(join(tmpdir(),'aurora-sparse-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const task=join(root,'linked task'), main=join(root,'repo');
 const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'};
 for(const k of ['GIT_INDEX_FILE','GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR'])delete env[k];
 const git=(cwd,...args)=>execFileSync('git',args,{cwd,env,encoding:'utf8'}).trimEnd();
 function put(dir,p,data) {
  mkdirSync(dirname(join(dir,p)),{recursive:true});
  writeFileSync(join(dir,p),data);
 }
 mkdirSync(main);
 git(main,'init','-q','-b','main');
 git(main,'config','user.name','Fixture');
 git(main,'config','user.email','trial@example.invalid');
 git(main,'remote','add','origin','https://github.com/gadfly-hbo/OptraCall-Aurora.git');
 for(const p of [png,gz,'openspec/changes/past/evidence/probe.mjs','openspec/changes/next/evidence/new.png',
  'reference/ui/input.png','docs/test.gz','src/task.ts','openspec/changes/past/spec.md'])put(main,p,p);
 put(main,'scripts/task-worktree.mjs',readFileSync(tool));
 put(main,'scripts/macos/guards.mjs',readFileSync(new URL('../../scripts/macos/guards.mjs',import.meta.url)));
 put(main,'package.json',JSON.stringify({private:true,scripts:{
  check:'node -e "require(\'node:fs\').readFileSync(\'openspec/\' + \''+png.slice('openspec/'.length)+'\')"',
  'test:browser':'node -e "require(\'node:fs\').readFileSync(\'not-in-git.txt\')"'
 }}));
 git(main,'add','.');
 git(main,'commit','-qm','seed');
 const map=Object.fromEntries(['past','old'].map(k=>[k,git(main,'rev-parse','HEAD:openspec/changes/'+k+'/evidence')]));
 put(main,'scripts/task-worktree-evidence.json',JSON.stringify(map));
 git(main,'add','.');
 git(main,'commit','-qm','pin evidence');
 git(main,'update-ref','refs/remotes/origin/main','HEAD');
 put(main,'src/task.ts','daily WIP');
 function invoke(dir,...args) {
  return spawnSync(process.execPath,['scripts/task-worktree.mjs',...args],{cwd:dir,encoding:'utf8',env});
 }
 function ok(dir,...args){
  const r=invoke(dir,...args);
  assert.equal(r.status,0,r.stderr+'\n'+r.stdout);
  return r.stdout;
 }
 const create=(...args)=>ok(main,'create','codex/test',task,...args);
 return {task,main,git,put,invoke,ok,create,env,root};
}

test('SW4 read-only closeout binds the merged PR to this head and both main CI jobs',t=>{
 const {task,git,put,invoke,ok,create,env,root}=fixture(t);
 create();
 const head=git(task,'rev-parse','HEAD');
 const site='gadfly-hbo/OptraCall-Aurora';
 const api={merged:true,merge_commit_sha:head,head:{ref:'codex/test',sha:head,repo:{full_name:site}},base:{ref:'main'}};
 const run={id:43,event:'push',head_branch:'main',head_sha:head,status:'completed',conclusion:'success',path:'.github/workflows/ci.yml'};
 const jobs=['25.9.0','26.14.0'].map(v=>({name:'check (Node '+v+')',status:'completed',conclusion:'success'}));
 const stub=()=>{
  put(root,'gh',[
   '#!/bin/sh','case "$2" in',
   "*/pulls/11) echo '"+JSON.stringify(api)+"';;",
   "*/runs/43/jobs*) echo '"+JSON.stringify({jobs})+"';;",
   "*/runs\\?*) echo '"+JSON.stringify({workflow_runs:[run]})+"';;",
   '*) exit 2;;','esac',''
  ].join('\n'));
  chmodSync(join(root,'gh'),0o700);
 };
 stub();
 env.PATH=root+':'+env.PATH;
 assert.equal(JSON.parse(ok(task,'closeout','11')).delivery.mainCI,43);
 jobs.pop(); stub();
 assert.notEqual(invoke(task,'closeout','11').status,0);
 api.head.sha='b'.repeat(40);stub();
 assert.match(invoke(task,'closeout','11').stderr,/PR/);
 assert.equal(git(task,'rev-parse','HEAD'),head);
});

test('SW2 creation protects full checkout, adjacent files, future evidence and local work',t=>{
 const {task,main,git,put,invoke,ok,create}=fixture(t);
 assert.notEqual(invoke(main,'create','main',task).status,0);
 assert.ok(!existsSync(task));
 create();
 assert.equal(git(task,'status','--porcelain'),'');
 assert.equal(git(task,'rev-parse','HEAD'),git(main,'rev-parse','HEAD'));
 assert.equal(readFileSync(join(main,'src/task.ts'),'utf8'),'daily WIP');
 assert.ok(existsSync(join(main,png)));
 for(const p of [png,gz])assert.ok(!existsSync(join(task,p)));
 for(const p of ['reference/ui/input.png','docs/test.gz','openspec/changes/past/evidence/probe.mjs','openspec/changes/next/evidence/new.png'])
  assert.ok(existsSync(join(task,p)));
 assert.equal(JSON.parse(ok(task,'inspect')).omitted,2);
 put(task,'src/task.ts','staged');
 git(task,'add','src/task.ts');
 put(task,'src/task.ts','working');
 put(task,'new.txt','local');
 assert.notEqual(invoke(main,'expand','old').status,0);
 assert.notEqual(invoke(task,'expand','../old').status,0);
 ok(task,'expand','past');
 assert.equal(readFileSync(join(task,png),'utf8'),png);
 assert.ok(!existsSync(join(task,gz)));
 ok(task,'full');
 assert.ok(existsSync(join(task,gz)));
 assert.equal(git(task,'show',':src/task.ts'),'staged');
 assert.equal(readFileSync(join(task,'src/task.ts'),'utf8'),'working');
 assert.equal(readFileSync(join(task,'new.txt'),'utf8'),'local');
 assert.equal(JSON.parse(ok(task,'closeout')).omitted,0);
 assert.ok(existsSync(task));
});

test('SW2/WIP active changes, direct inputs and changed evidence override exclusions',t=>{
 const {task,main,git,put,ok,create}=fixture(t);
 create('old');
 assert.ok(existsSync(join(task,gz)));
 put(task,'openspec/changes/past/spec.md','edit');
 ok(task,'verify');
 assert.ok(existsSync(join(task,png)));
 put(main,png,'updated');
 git(main,'add',png);
 git(main,'commit','-qm','changed past');
 git(main,'update-ref','refs/remotes/origin/main','HEAD');
 const other=task+'2';
 ok(main,'create','codex/other',other);
 assert.equal(readFileSync(join(other,png),'utf8'),'updated');
 assert.ok(!existsSync(join(other,gz)));
 ok(other,'verify',gz);
 assert.ok(existsSync(join(other,gz)));
});

test('SW2 direct code inputs expand, in-progress merge and foreign rules remain untouched',t=>{
 const {task,main,git,put,create,ok,invoke}=fixture(t);
 put(main,'tests/reader.mjs','const input="'+png+'";');
 git(main,'add','tests/reader.mjs');
 git(main,'commit','-qm','literal test input');
 git(main,'update-ref','refs/remotes/origin/main','HEAD');
 create();
 assert.ok(existsSync(join(task,png)));
 assert.ok(!existsSync(join(task,gz)));
 const admin=git(task,'rev-parse','--absolute-git-dir');
 put(admin,'MERGE_HEAD',git(task,'rev-parse','HEAD')+'\n');
 assert.notEqual(invoke(task,'full').status,0);
 assert.ok(!existsSync(join(task,gz)));
 rmSync(join(admin,'MERGE_HEAD'));
 git(task,'sparse-checkout','set','--no-cone','/*','!/docs/');
 assert.notEqual(invoke(task,'expand','old').status,0);
 assert.ok(!existsSync(join(task,'docs/test.gz')));
 assert.ok(existsSync(join(main,'docs/test.gz')));
});

test('SW2 all inputs requested use a complete checkout, no narrowing or directory reuse',t=>{
 const {task,main,create,ok,invoke,git}=fixture(t);
 create('past','old');
 assert.equal(JSON.parse(ok(task,'inspect')).profile,'full');
 assert.notEqual(invoke(main,'create','codex/occupied',task).status,0);
 assert.equal(git(main,'branch','--list','codex/occupied'),'');
 assert.notEqual(invoke(main,'create','codex/nested',join(main,'sub')).status,0);
 assert.notEqual(invoke(main,'run','test:browser').status,0);
 assert.ok(existsSync(join(task,png)));
});

test('SW3 checks preserve first failure, retry known omissions only, fail on unrelated missing input',t=>{
 const {task,create,invoke}=fixture(t);
 create();
 const retry=invoke(task,'run','check');
 assert.match(retry.stderr,/ENOENT/);
 assert.equal(retry.status,0,retry.stderr);
 assert.ok(existsSync(join(task,png)));
 const miss=invoke(task,'run','test:browser');
 assert.notEqual(miss.status,0);
 assert.match(miss.stderr,/ENOENT/);
 assert.ok(existsSync(join(task,gz)));
});
