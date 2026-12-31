import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {parse} from 'yaml';
import {plan} from '../../scripts/verification/plan.mjs';

function repo(t) {
  const cwd=mkdtempSync(join(tmpdir(),'plan-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',['-c','user.name=fixture','-c','user.email=fixture@example.invalid',
    '-c','commit.gpgSign=false','-c','core.hooksPath=/dev/null',...args],{cwd,encoding:'utf8'}).trim();
  git('init','-q','-b','main');
  function write(path,content){
    mkdirSync(dirname(join(cwd,path)),{recursive:true});
    writeFileSync(join(cwd,path),content);
  }
  function commit(changes){
    for(const [p,value] of Object.entries(changes))write(p,value);
    git('add','-A');
    git('commit','-qm','fixture');
    return git('rev-parse','HEAD');
  }
  const base=commit({'README.md':'# repo\n','src/client/decision-map-view.ts':'export const decisionTitle=(s:string)=>s;\n',
    'scripts/consume.mjs':"read('openspec/changes/consumed/note.md');\n",'package.json':'{"scripts":{"test":"node --test tests/client/*.test.ts"}}\n'});
  const check=(tested,opts={})=>plan({cwd,base,tested,...opts});
  return {base,cwd,git,write,commit,check};
}
const doc='openspec/changes/experiment-a/review.md';
const record='# 验证记录\n\n[详情](../../../README.md)\n';
const unit='tests/client/decision-label.test.ts';
const body=`import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decisionTitle} from '../../src/client/decision-map-view.ts';
test('title',()=>assert.equal(decisionTitle('a'),'a'));
`;
test('real Git objects, R0 to R3, explicit scopes, mixed changes and escalation',t=>{
  const {commit,check}=repo(t);
  const a=commit({[doc]:record});
  assert.equal(check(a).risk,'R0');
  assert.equal(check(a,{full:true}).risk,'R3');
  const b=commit({[unit]:body});
  assert.equal(check(b).risk,'R1');
  assert.ok(check(b).proposed.includes(unit));
  const c=commit({'src/client/example.css':'body{}\n'});
  assert.equal(check(c).risk,'R2');
  const d=commit({'.github/workflows/ci.yml':'on: push\n'});
  assert.equal(check(d).risk,'R3');
  for(const sha of [a,b,c,d]){
    const result=check(sha);
    assert.equal(result.execution,'full');
    assert.ok(result.outside.length);
    assert.equal(result.reduction,false);
    assert.ok(result.changes.every(x=>x.reason));
  }
});
test('actual consumer, frozen inputs, code, malformed records, symlinks, unknown and test side effects stay full',t=>{
  const {commit,check,base,cwd}=repo(t);
  let prev=base;
  for(const [name,content] of [
    ['openspec/changes/consumed/note.md','# Note\n'],['docs/engineering-workflow.md','# Rule\n'],
    ['docs/discussions/ui-contract.md','# UI Contract\n'],['AGENTS.md','# Rule\n'],
    ['src/workbuddy/SKILL.md','# Rule\n'],['scripts/verification/plan.mjs','export {};\n'],
    ['docs/v0.1.0-coverage.json','{}\n'],['src/shared/api.ts','export {};\n'],
    ['src/server/store.ts','export {};\n'],['src/client/brief-api.ts','export {};\n'],
    ['package-lock.json','{}\n'],['opaque.file','x'],['notes.md','# Unmapped\n'],
    [doc,Buffer.from([0xff])],['openspec/changes/lost/ref.md','# Doc\n[bad](missing.md)\n'],
    ['openspec/changes/special/prompt.md','# Hello\n'],['openspec/changes/other/name.md','# 正式冻结方案\n'],
    [unit,body+"import 'node:fs';\n"],['tests/client/second.test.ts',body+"process.exit(0);\n"],
    ['tests/client/third.test.ts',body.replace("decisionTitle('a')","import('node:fs')")],
    ['openspec/changes/late/agents.md','# Agent rules\n'],
    ['openspec/changes/ui/screen.md','# UI Spec\n'],
    ['openspec/changes/wrong/template.md','# Must not classify\n'],
    ['openspec/changes/hidden/other.md','# Doc\n[extra](https://invalid.example)\n[missing][unknown]\n'],
    ['openspec/changes/xnote/facts.md','# Doc\n[bad](unclosed\n'],
    ['tests/client/fourth.test.ts',body.replace('test(','test.skip(')],
  ]){
    const next=commit({[name]:content});
    const r=check(next,{base:prev});
    assert.equal(r.risk,'R3',name);
    if(name.includes('consumed'))assert.ok(r.changes[0].reason.includes('scripts/consume.mjs'));
    prev=next;
  }
  symlinkSync('README.md',join(cwd,'alias.md'));
  assert.equal(check(commit({}),{base:prev}).risk,'R3');
});
test('both sides of renames, deletions, unusual paths and invalid identities',t=>{
  const {commit,check,git,base}=repo(t);
  const a=commit({[doc]:record});
  const target='new\nname.md';
  git('mv',doc,target);
  const b=commit({});
  const r=check(b,{base:a});
  assert.equal(r.risk,'R3');
  assert.deepEqual([r.changes[0].old,r.changes[0].path],[doc,target]);
  git('rm',target);
  const c=commit({});
  assert.equal(check(c,{base:b}).changes[0].status,'D');
  for(const sha of [base,'--help','0'.repeat(40),'deadbeef',null]){
    const result=check(sha);
    assert.equal(result.risk,'R3');
    assert.equal(result.execution,'full');
  }
});
test('PR verifies both parents, takes the higher risk, rejects stale or invented identity',t=>{
  const {check,base,commit,git}=repo(t);
  git('switch','-qc','topic');
  const head=commit({[doc]:record});
  git('switch','-q','main');
  const lost=git('commit-tree',base+'^{tree}','-p',base,'-p',head,'-m','empty');
  assert.equal(check(lost,{head}).risk,'R3');
  const tested=git('commit-tree',head+'^{tree}','-p',base,'-p',head,'-m','merge');
  assert.equal(check(tested,{head}).risk,'R0');
  for(const args of [{head:base},{head:''},{head,base:head}])assert.equal(check(tested,args).risk,'R3');
  const replaced=commit({'openspec/changes/experiment-b/result.md':'# Different\n'});
  const mismatch=git('commit-tree',replaced+'^{tree}','-p',base,'-p',head,'-m','replace');
  assert.equal(check(mismatch,{head}).risk,'R3');
  const changed=commit({'versions.json':'{}\n'});
  const merge=git('commit-tree',changed+'^{tree}','-p',base,'-p',head,'-m','merge');
  assert.equal(check(merge,{head}).risk,'R3');
  assert.deepEqual(check(merge,{head}).changes.map(r=>r.path).sort(),
    [doc,'openspec/changes/experiment-b/result.md','versions.json']);
});
test('observation cannot grant a reduction or change the adoption gate',()=>{
  const {jobs,permissions,on}=parse(readFileSync('.github/workflows/ci.yml','utf8'));
  assert.deepEqual(permissions,{contents:'read'});
  assert.ok(!('pull_request_target' in on));
  assert.deepEqual(jobs.gate.needs,['node25','node26','a','b']);
  const observe=jobs.node25.steps.find(s=>s.run==='node scripts/verification/plan.mjs --observe');
  assert.match(observe.if,/node25/);
  assert.equal(observe.id,undefined);
  assert.equal(jobs.node25.outputs,undefined);
});

test('persistent TSX, executable OpenSpec consumers, frozen inputs, exact lines and type imports',t=>{
  const {commit,check}=repo(t);
  const before=commit({'tests/browser/probe.test.mjs':"import '../../openspec/changes/probes/read.mjs';\n",
    'openspec/changes/probes/read.mjs':"read('openspec/changes/used-at-runtime/result.md');\n"});
  const after=commit({
    'openspec/changes/used-at-runtime/result.md':'# Evidence\n',
    'openspec/changes/clean-name/result.md':'# Frozen input\n',
    'openspec/changes/inexact/note.md':record.replace('README.md','README.md#L2'),
    'src/client/case-planning.tsx':"localStorage.setItem('aurora.case-plan-pending.',x);\n",
    'src/client/more.css':'a{background:image-set("https://example.invalid/a" 1x)}\n',
    'src/client/new.css':"@import 'remote';\n",
    [unit]:body.replace('{decisionTitle}','{type decisionTitle}'),
  });
  const result=check(after,{base:before});
  assert.equal(result.changes.length,7);
  assert.deepEqual(result.changes.filter(c=>c.risk!=='R3').map(c=>c.path),[]);
  assert.match(result.changes.find(c=>c.path.includes('used-at-runtime')).reason,/read\.mjs/);
});
