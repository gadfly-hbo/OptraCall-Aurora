import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readdirSync,mkdirSync,symlinkSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

// S09 replaces PL01 distribution. Neither a signature nor an existing runtime
// permits a new installation, background process or private-market claim.
test('A17 retired CLI, packaging and both launcher paths refuse before discovery or writing',t=>{
 const root=mkdtempSync(join(tmpdir(),'aurora-addon-')),dir=join(root,'package');
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 for(const args of [
  ['scripts/package-receiver.mjs',dir,'--host-runtime'],['scripts/package-receiver.mjs',dir],
  ['receiver/main.mjs','--embedded',dir],['receiver/start.mjs','--verify'],
  ['src/server/market-issue-cli.ts','https://github.com/test/test/issues/1','sync'],
  ['src/server/market-agent-cli.ts','codex','--market','test/test','list'],
  ['scripts/market-agent.sh','codex','list']
 ]){
  const result=spawnSync(args[0].endsWith('.sh')?'/bin/bash':process.execPath,args,
   {encoding:'utf8',timeout:5000,env:{HOME:root,PATH:'',AURORA_DATA_DIR:root}});
  assert.equal(result.status,1,args[0]);assert.equal(result.stdout,'');
  assert.equal(result.stderr.trim(),'DISPATCH_RETIRED',args[0]);assert.deepEqual(readdirSync(root),[]);
 }
});

test('A17 clean and incremental builds exclude Issue CLI and preserve unrecognized files',t=>{
 mkdirSync('.local',{recursive:true});
 const root=mkdtempSync(join(process.cwd(),'.local','issue-build-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 for(const name of ['src','contracts','scripts'])symlinkSync(join(process.cwd(),name),join(root,name),'dir');
 for(const name of ['versions.json','package.json','package-lock.json'])writeFileSync(join(root,name),readFileSync(name));
 const run=()=>spawnSync(process.execPath,[join(process.cwd(),'scripts/build.mjs')],{cwd:root,encoding:'utf8',timeout:60000});
 const stale=join(root,'dist','aurora-issue.mjs');
 const clean=run();assert.equal(clean.status,0,clean.stderr);assert(!existsSync(stale));
 const previous='// src/server/market-issue-cli.ts\nconsole.error("DISPATCH_RETIRED");\nprocess.exitCode = 1;\n';
 writeFileSync(stale,previous);
 const upgrade=run();assert.equal(upgrade.status,0,upgrade.stderr);assert(!existsSync(stale));
 const [quarantine]=readdirSync(join(root,'.local'));
 assert.equal(readFileSync(join(root,'.local',quarantine,'aurora-issue.mjs.disabled'),'utf8'),previous);
 writeFileSync(stale,'unrecognized');
 const blocked=run();assert.equal(blocked.status,1);assert.match(blocked.stderr,/UNSAFE_ISSUE_OUTPUT/);
 assert.equal(readFileSync(stale,'utf8'),'unrecognized');
 rmSync(stale);symlinkSync(join(root,'dist','build.json'),stale);
 assert.match(run().stderr,/UNSAFE_ISSUE_OUTPUT/);
});

test('A17 standalone and cloud builds cannot import the legacy regression fixtures or publish the retired receiver',async()=>{
 const {build}=await import('esbuild');
 for(const file of ['receiver/index.html','receiver/plugin.json','receiver/skills/aurora-task-receiver/SKILL.md',
  'src/client/mail-native.tsx','src/server/agent-mail-http.ts','src/server/mail-native.ts','src/server/market-http.ts',
  'src/server/mail-pump.ts','src/server/open-task.ts','src/server/channel-checks.ts']){
  assert.equal(existsSync(file),false,file);
 }
 for(const platform of ['node','browser']){
  const entryPoints=platform==='node'?['src/server/main.ts','src/server/cloud/main.ts']:['src/client/index.ts','src/client/app.tsx'];
  const {metafile}=await build({entryPoints,platform,outdir:'dist',format:'esm',bundle:true,packages:'external',write:false,metafile:true});
  for(const input of Object.keys(metafile.inputs)){
   assert.doesNotMatch(input,/^(tests|receiver)\//);
   assert.doesNotMatch(input,/(?:^|\/)(?:mail-native[^/]*|agent-mail-(?:http|execute|runner|transport|device)|market-(?:github|http|agent)|open-task|channel-checks|mail-pump)\.[tj]sx?$/);
  }
 }
});
