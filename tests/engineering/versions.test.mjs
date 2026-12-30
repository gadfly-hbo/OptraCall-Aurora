import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {test} from 'node:test';

const official = 'https://github.com/gadfly-hbo/OptraCall-Aurora.git';
const targets = {format:1, aurora:'0.2.0', workbuddy:'2.1.0'};

function fixture(t, version='0.2.0') {
  const cwd = mkdtempSync(join(tmpdir(),'aurora-number-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git = (...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const write = (file,value)=>writeFileSync(join(cwd,file),typeof value==='string'?value:JSON.stringify(value));
  const commit = ()=>{
    git('add','.');
    git('commit','--allow-empty','-qm','fixture');
    return git('rev-parse','HEAD');
  };
  git('init','-qb','main');
  git('config','user.name','Fixture');
  git('config','user.email','test@example.invalid');
  git('remote','add','origin',official);
  write('.gitignore','dist/\nnode_modules/\n');
  write('versions.json',targets);
  const pi = '@earendil-works/pi-coding-agent';
  write('package.json',{name:'optracall-aurora',version,dependencies:{[pi]:'1.10.0'}});
  const lock = {version,packages:{'':{version},['node_modules/'+pi]:{version:'1.10.0'}}};
  write('package-lock.json',lock);
  const root = commit();
  git('update-ref','refs/remotes/origin/main',root);
  const execute = (env,script,...args)=>spawnSync(process.execPath,[resolve('scripts/'+script+'.mjs'),...args],{
    cwd,encoding:'utf8',env:{PATH:process.env.PATH,HOME:cwd,...env},timeout:10000,
  });
  return {git,write,commit,root,lock,cwd,run:execute.bind(null,{}),execute};
}

test('T04 real candidate CLI rejects declaration drift even with consistent package and lock roots',t=>{
  const {cwd,write,commit,run} = fixture(t,'0.1.0');
  for (const dir of ['dist/server','dist/cloud','dist/client','node_modules/@earendil-works/pi-coding-agent'])
    mkdirSync(join(cwd,dir),{recursive:true});
  write('node_modules/@earendil-works/pi-coding-agent/package.json',{version:'1.10.0'});
  const hash = createHash('sha256').update('ok').digest('hex');
  const client = {'index.html':hash,'app.js':hash,'app.css':hash};
  for (const file of ['server/main.mjs','cloud/main.mjs',...Object.keys(client).map(f=>'client/'+f)])
    write('dist/'+file,'ok');
  const verify = ()=>{
    write('dist/build.json',{commit:commit(),dirty:false,hostSha256:hash,cloudSha256:hash,client});
    return run('verify-candidate');
  };
  const drift = verify();
  assert.equal(drift.status,1,'candidate accepted a different aurora target');
  assert.match(drift.stderr,/aurora.*package.json/);
  write('versions.json',{...targets,aurora:null});
  const unset = verify();
  assert.equal(unset.status,0,unset.stderr);
  assert.equal(JSON.parse(unset.stdout).targets.aurora,null);
});

test('T02 first-parent count includes root and S, ignores merged side branch and later main commits',t=>{
  const {git,commit,root,run} = fixture(t);
  const report = ()=>{
    const result = run('dev-version');
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.equal(report().sequence,1);
  git('switch','-qc','topic');
  const side = commit();
  git('switch','-q','main');
  git('merge','--no-ff','-qm','merge','topic');
  const s = git('rev-parse','HEAD');
  git('update-ref','refs/remotes/origin/main',s);
  const before = report();
  assert.equal(before.sequence,2);
  for(const product of ['aurora','workbuddy'])
    assert.equal(before.products[product].version,targets[product]+'-dev.2+g'+s.slice(0,7));
  git('update-ref','refs/remotes/origin/main',commit());
  git('switch','-q','--detach',s);
  assert.deepEqual(report(),before);
  git('switch','-q','--detach',side);
  assert.equal(report().sequence,null);
  assert.ok(report().reasons.includes('off-main'));
  git('switch','-q','--detach',root);
  assert.equal(report().sequence,1);
  assert.equal(git('status','--porcelain'),'');
});

test('T03 branch, PR, dirty, unknown remote and shallow checkout never borrow main numbering',t=>{
  const {git,root,write,execute,cwd} = fixture(t);
  const push = {GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main',
    GITHUB_SHA:root,GITHUB_REPOSITORY:'gadfly-hbo/OptraCall-Aurora'};
  assert.equal(execute(push,'dev-version','--main').status,0);
  const fallback = (reason,env={})=>{
    const result = execute(env,'dev-version');
    assert.equal(result.status,0,result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.commit,root);
    assert.equal(report.sequence,null);
    assert.ok(report.reasons.includes(reason),result.stdout);
    assert.equal(report.products.aurora.version,'开发构建 · '+root.slice(0,7));
    assert.doesNotMatch(result.stdout,/private-value|\.git|https:|rc\./);
    assert.equal(execute({...push,...env},'dev-version','--main').status,1);
  };
  git('switch','-qc','topic');
  fallback('branch');
  git('switch','-q','main');
  write('private-value','x');
  fallback('dirty');
  git('add','private-value');
  fallback('dirty');
  git('restore','--staged','private-value');
  rmSync(join(cwd,'private-value'));
  git('remote','set-url','origin','https://example.invalid/private-value');
  fallback('untrusted-origin');
  git('remote','set-url','origin',official);
  write('.git/shallow',root+'\n');
  fallback('shallow');
  rmSync(join(cwd,'.git/shallow'));
  git('update-ref','-d','refs/remotes/origin/main');
  fallback('main-unavailable');
  git('update-ref','refs/remotes/origin/main',root);
  git('switch','-q','--detach',root);
  fallback('untrusted-event',{...push,GITHUB_EVENT_NAME:'pull_request',GITHUB_REF:'refs/pull/1/merge'});
  fallback('untrusted-event',{...push,GITHUB_SHA:'a'.repeat(40)});
  fallback('untrusted-event',{...push,GITHUB_REPOSITORY:'fork/OptraCall-Aurora'});
  assert.equal(git('status','--porcelain'),'');
});

test('T04 independent targets, strict syntax and both lock roots',async t=>{
  const {readVersionInputs,compareVersions} = await import('../../scripts/dev-version.mjs');
  assert.equal(compareVersions('2.10.0','2.9.99'),1);
  assert.equal(compareVersions('1.0.9007199254740992','1.0.9007199254740993'),-1);
  assert.throws(()=>compareVersions('2.0.0-rc.1','2.0.0'));
  const {cwd,write,lock,commit,git,run} = fixture(t);
  const read = ()=>readVersionInputs(cwd).targets;
  write('versions.json',{...targets,workbuddy:'2.10.0'});
  assert.deepEqual(read(),{aurora:'0.2.0',workbuddy:'2.10.0'});
  write('versions.json',{...targets,aurora:null});
  git('update-ref','refs/remotes/origin/main',commit());
  const {products} = JSON.parse(run('dev-version').stdout);
  assert.equal(products.aurora.target,null);
  assert.ok(products.aurora.reasons.includes('target-unset'));
  assert.match(products.aurora.version,/^开发构建 · [a-f0-9]{7}$/);
  assert.match(products.workbuddy.version,/^2\.1\.0-dev\.2\+g/);
  for(const value of ['01.2.3','1.02.3','0.1.00','1.0','1.2.3-rc.1','1.2.3+dev','-1.0.0','1.2.3\n',1,{},false,undefined]){
    write('versions.json',{...targets,workbuddy:value});
    assert.throws(read,/workbuddy/);
  }
  for(const value of [{...targets,format:2},{...targets,other:'1.0.0'},'{"format":1,"aurora":null,"aurora":"0.2.0","workbuddy":null}',null,[]]){
    write('versions.json',value);
    assert.throws(read,/versions.json/);
  }
  write('versions.json',targets);
  write('package-lock.json',{...lock,version:'2.1.0'});
  assert.throws(read,/package-lock.json.version/);
  lock.packages[''].version = '2.1.0';
  write('package-lock.json',lock);
  assert.throws(read,/packages\[""\].version/);
});

test('T04 personal panel appInfo keeps its handshake version independently of product targets',()=>{
  const html = readFileSync('src/workbuddy/personal.html','utf8');
  assert.match(html.match(/send\('ui\/initialize'.*$/m)?.[0]??'',/send\('ui\/initialize',\{[^;]*appInfo:\{name:'Aurora',version:'2\.0\.0'\}/);
});
