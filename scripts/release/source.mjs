import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {verifyCI} from '../macos/guards.mjs';
import {compareVersions} from '../dev-version.mjs';
import {verifyCandidate,compareBuild} from '../verify-candidate.mjs';
import {verifyWorkBuddy} from '../verify-workbuddy.mjs';
import {sha256} from '../../src/server/build-identity.ts';

export const repo='gadfly-hbo/OptraCall-Aurora';
const workflow='.github/workflows/ci.yml';
const success=item=>item.status==='completed' && item.conclusion==='success';
export function latestCI(runs,jobs,commit,parallel=false) {
 const [run]=runs.toSorted((a,b)=>b.run_number-a.run_number || b.run_attempt-a.run_attempt);
 assert(run && run.repository?.full_name===repo && run.head_repository?.full_name===repo &&
   [run.id,run.run_number,run.workflow_id,run.run_attempt].every(n=>Number.isSafeInteger(n)&&n>0) &&
   runs.every(r=>r.workflow_id===run.workflow_id && r.path===workflow),'Unverified latest main push');
 const common=['Record checkout identity','Verify main development numbers at the pushed commit',
  'Run npm audit --audit-level=high','Run npm ci'];
 const semantic='Verify private CPython and locked Semantica 0.7.0';
 const browser='Run node scripts/verification/browser.mjs';
 const check='Run npm run check';
 function requireJob(name,steps){
  const matches=jobs.filter(j=>j.name===name);
  const job=matches[0];
  assert(matches.length===1 && job.run_id===run.id && job.head_sha===commit &&
    job.run_attempt===run.run_attempt && success(job),'Mixed CI jobs');
  for(const step of steps)assert(job.steps.some(s=>s.name===step && success(s)),'Missing CI step '+step);
 }
 requireJob('check (Node 25.9.0)',[...common,check]);
 if(parallel){
  requireJob('integration (Node 26.14.0)',[...common,semantic,check,browser]);
  for(const part of ['A','B'])requireJob('browser '+part,[...common,semantic,'Run npm run build',
    'Verify existing runner Chrome','Ensure Chinese UI fonts for real browser evidence',browser]);
  requireJob('check (Node 26.14.0)',[browser+' gate']);
 }else requireJob('check (Node 26.14.0)',[...common,semantic,check,'Run npm run test:browser']);
 assert(verifyCI(run,jobs,commit),'Unverified latest main push');
 assert(jobs.every(j=>success(j)||j.name==='quick'&&j.conclusion==='skipped'),'Unexpected CI failure');
 return {id:run.id,attempt:run.run_attempt,workflow:run.workflow_id,commit};
}

// Read only, fixed service and endpoints. Never accept a caller's local run JSON here.
export function githubCI(commit){
 assert.match(commit,/^[a-f0-9]{40}$/);
 const get=path=>JSON.parse(execFileSync('gh',['api','--hostname','github.com','repos/'+repo+'/'+path],
  {encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe'],maxBuffer:8*1024*1024}));
 const runs=()=>{
  const page=get('actions/workflows/ci.yml/runs?branch=main&event=push&head_sha='+commit+'&per_page=100');
  assert(page.total_count===page.workflow_runs.length && page.total_count,'Missing or incomplete run history');
  return page.workflow_runs.toSorted((a,b)=>b.run_number-a.run_number);
 };
 const [run]=runs();
 const result=get('actions/runs/'+run.id+'/jobs?filter=latest&per_page=100');
 assert.equal(result.total_count,result.jobs.length);
 const latest=runs();
 assert(latest[0].id===run.id && latest[0].run_attempt===run.run_attempt,'CI changed');
 // Select the contract from S, never from which jobs happened to return.
 const parallel=git('show',commit+':'+workflow).includes('node scripts/verification/browser.mjs gate');
 return latestCI(latest,result.jobs,commit,parallel);
}

export function git(...args){
 return execFileSync('git',['--no-replace-objects','--no-optional-locks',...args],{
  env:{...process.env,GIT_NO_LAZY_FETCH:'1'},encoding:'utf8',maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']});
}
export function scope(product,base,commit,main){
 assert(['aurora','workbuddy'].includes(product),'Invalid product');
 for(const id of [base,commit,main])assert.match(id,/^[a-f0-9]{40}$/);
 assert(git('rev-parse','--is-shallow-repository').trim()==='false' &&
  !existsSync(git('rev-parse','--git-path','info/grafts').trim()),'Incomplete history');
 const chain=git('rev-list','--first-parent',main).trim().split('\n');
 const pos=chain.indexOf(commit);
 assert(pos>=0 && chain.indexOf(base)>pos,'Expected ordered first-parent range');
 const target=JSON.parse(git('show',commit+':versions.json'))[product];
 compareVersions(target,target);
 const changes=chain.slice(pos,chain.indexOf(base)).reverse().map(sha=>{
  const files=git('diff','--no-ext-diff','--no-renames','--name-only','-z',sha+'^1',sha).split('\0').slice(0,-1);
  return {sha,files};
 });
 return {product,base,commit,target,sequence:chain.length-pos,tree:git('rev-parse',commit+'^{tree}').trim(),
  lockSha256:sha256(git('show',commit+':package-lock.json')),changes};
}

export function mainHead(){
 const url='https://github.com/'+repo+'.git';
 assert.equal(git('remote','get-url','--all','origin').trim(),url,'Unexpected origin');
 const main=git('ls-remote','--exit-code',url,'refs/heads/main').split('\t')[0];
 assert.equal(git('rev-parse','refs/remotes/origin/main').trim(),main,'Refresh origin/main first');
 return main;
}

// Reverify C's fixed inventory or ZIP and unpacked directory. No candidate script runs.
export function inspectBuild(source,dir,reference,zip){
 const {product,commit}=source;
 const id=reference.identity;
 assert(id.dirty===false && id.source==='main-first-parent' && id.reasons.length===0 &&
  ['product','target','commit','tree','sequence','lockSha256'].every(k=>id[k]===source[k]),'Build/source mismatch');
 if(product==='workbuddy'){
  assert.equal(id.platform,'darwin');
  verifyWorkBuddy(zip,reference,dir,'source');
  return {identity:id,form:'zip',manifest:reference.manifestSha256,sha256:reference.zipSha256};
 }
 const manifest=JSON.parse(readFileSync(join(dir,'build.json'),'utf8'));
 const files=verifyCandidate(dir,manifest,commit,false);
 const artifactSha256=sha256(JSON.stringify(files));
 assert(compareBuild({identity:manifest.identity,files,artifactSha256},reference).match,'Reference mismatch');
 return {identity:id,form:'source',files,sha256:artifactSha256};
}
