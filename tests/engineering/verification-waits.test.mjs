import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parse} from 'yaml';
import {schedule} from '../../scripts/verification/engineering.mjs';

const {jobs}=parse(readFileSync('.github/workflows/ci.yml','utf8'));
function temp(t){
 const dir=mkdtempSync(join(tmpdir(),'verification-waits-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}
test('both journey files are scheduled first and a missing half fails before execution',()=>{
 const pair=['workbuddy2-e','workbuddy2-e-followup'].map(f=>'tests/engineering/'+f+'.test.mjs');
 const files=['tests/client/z.test.ts',...pair];
 assert.deepEqual(schedule(files,files).slice(0,2),pair);
 for(const path of pair)assert.ok(existsSync(path));
 assert.throws(()=>schedule(files.slice(0,-1),files.slice(0,-1)),/incomplete journey/);
 assert.throws(()=>schedule(files.slice(0,1).concat(pair[1]),[files[0],pair[1]]),/incomplete journey/);
});

test('browser preparation overlaps, joins and fails closed for either error',t=>{
 const dir=temp(t);
 const step=jobs.a.steps.find(s=>s.name?.startsWith('Verify private CPython'));
 assert.equal(step.run,jobs.b.steps.find(s=>s.name===step.name).run);
 mkdirSync(join(dir,'scripts/semantica'),{recursive:true});
 const script=(file,body)=>writeFileSync(join(dir,file),'#!/bin/bash\n'+body+'\n',{mode:0o700});
 script('scripts/semantica/setup.sh','touch sem; for i in {1..100}; do if [[ -f fonts || "$VERIFY_ROLE" = node26 ]]; then exit "$SEM"; fi; sleep .01; done; exit 99');
 script('fc-list','exit 0');
 script('sudo','touch fonts; for i in {1..100}; do if [[ -f sem ]]; then exit "$FONT"; fi; sleep .01; done; exit 98');
 for(const [VERIFY_ROLE,SEM,FONT] of [['a','0','0'],['b','0','7'],['a','8','0'],['b','8','7'],['node26','0','7'],['node26','8','0']]){
  for(const p of ['sem','fonts','output'])rmSync(join(dir,p),{force:true});
  const r=spawnSync('bash',['-eo','pipefail','-c',step.run],{cwd:dir,timeout:5000,encoding:'utf8',
    env:{PATH:dir+':/usr/bin:/bin',VERIFY_ROLE,SEM,FONT,RUNNER_TEMP:dir,GITHUB_ENV:join(dir,'output')}});
  assert.ifError(r.error);
  assert.equal(existsSync(join(dir,'sem')),true);
  assert.equal(existsSync(join(dir,'fonts')),VERIFY_ROLE!=='node26');
  const ok=SEM==='0'&&(VERIFY_ROLE==='node26'||FONT==='0');
  assert.equal(r.status===0,ok,r.stderr);
  assert.equal(existsSync(join(dir,'output')),ok);
 }
});

test('source copies have distinct bytes on disk, changed input or manifest cannot be reused',async t=>{
 const {packageSource}=await import('../browser/package-source.mjs');
 const dir=temp(t);
 let builds=0,revision='one';
 const build=async p=>{
  builds++;
  mkdirSync(p);writeFileSync(join(p,'package.json'),'{}');writeFileSync(join(p,'test'),'clean');
 };
 const prepare=packageSource(join(dir,'seed'),build,()=>revision);
 const first=join(dir,'first'),second=join(dir,'second');
 await prepare(first);
 writeFileSync(join(first,'test'),'changed');
 await prepare(second);
 assert.equal(readFileSync(join(second,'test'),'utf8'),'clean');
 assert.equal(builds,1);
 await assert.rejects(prepare(first));
 revision='two';
 await assert.rejects(prepare(join(dir,'third')),/changed/);
 revision='one';
 writeFileSync(join(dir,'seed/package.json'),'tampered');
 await assert.rejects(prepare(join(dir,'fourth')),/manifest/);
 const failed=packageSource(join(dir,'error'),async()=>{throw Error('build failed')},()=>revision);
 await assert.rejects(failed(join(dir,'bad')),/build failed/);
});
