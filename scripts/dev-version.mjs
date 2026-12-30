import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

const repository = 'gadfly-hbo/OptraCall-Aurora';
const origin = 'https://github.com/'+repository;
const products = ['aurora','workbuddy'];

function requireField(condition,message) {
  if (!condition) throw new Error(message);
}

function validateVersion(value,field) {
  requireField(typeof value==='string' && /^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(value),
    field+' must be MAJOR.MINOR.PATCH without leading zeros');
}

// Callers compare two base versions on the same product line, never across products.
export function compareVersions(left,right) {
  validateVersion(left,'left');
  validateVersion(right,'right');
  const a = left.split('.').map(BigInt);
  const b = right.split('.').map(BigInt);
  for (let i=0;i<3;i++) {
    if (a[i]!==b[i]) return a[i]<b[i] ? -1 : 1;
  }
  return 0;
}

export function readVersionInputs(dir='.') {
  const read = file=>readFileSync(join(dir,file),'utf8');
  const raw = read('versions.json');
  let declaration;
  try { declaration = JSON.parse(raw); }
  catch { throw new Error('versions.json invalid JSON'); }
  requireField(declaration?.format===1,'versions.json format must be 1');
  for (const id of products) {
    if (declaration[id]!==null) validateVersion(declaration[id],'versions.json '+id);
  }
  // This flat schema has exactly three scalar fields. Count key tokens too:
  // JSON.parse alone silently accepts repeated keys (including escaped ones).
  requireField(Object.keys(declaration).length===3 && raw.match(/"\s*:/g)?.length===3,
    'versions.json unexpected or duplicate field');
  const {aurora,workbuddy} = declaration;
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  requireField(pkg.name==='optracall-aurora','package.json name mismatch');
  validateVersion(pkg.version,'package.json version');
  requireField(aurora===null || compareVersions(aurora,pkg.version)===0,'versions.json aurora differs from package.json version');
  requireField(lock.version===pkg.version,'package-lock.json.version differs from package.json');
  requireField(lock.packages?.['']?.version===pkg.version,'package-lock.json packages[""].version differs from package.json');
  return {pkg,lock,targets:{aurora,workbuddy}};
}

// Local evidence only. Never fetch missing objects, expose raw Git errors or infer a release.
function git(...args) {
  try {
    return execFileSync('git',['--no-optional-locks','--no-replace-objects',...args],{
      encoding:'utf8',stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_NO_LAZY_FETCH:'1'},
    }).trim();
  } catch { return null; }
}

function source() {
  const reasons = [];
  const commit = git('rev-parse','--verify','HEAD^{commit}');
  if (!commit) reasons.push('commit-unavailable');
  const status = git('status','--porcelain','--untracked-files=all','--ignore-submodules=none');
  const dirty = status===null ? null : status!=='';
  if (dirty!==false) reasons.push(dirty?'dirty':'status-unavailable');
  const branch = git('branch','--show-current');
  if (branch!=='' && branch!=='main') reasons.push('branch');
  const remote = git('remote','get-url','--all','origin');
  if (remote!==origin && remote!==origin+'.git') reasons.push('untrusted-origin');
  const main = git('rev-parse','--verify','refs/remotes/origin/main^{commit}');
  if (!main) reasons.push('main-unavailable');
  const env = process.env;
  if (env.GITHUB_ACTIONS==='true' && (env.GITHUB_REPOSITORY!==repository ||
      env.GITHUB_EVENT_NAME!=='push' || env.GITHUB_REF!=='refs/heads/main' ||
      env.GITHUB_SHA!==commit || main!==commit)) reasons.push('untrusted-event');
  if (git('rev-parse','--is-shallow-repository')!=='false') reasons.push('shallow');
  const grafts = git('rev-parse','--git-path','info/grafts');
  if (!grafts || existsSync(grafts)) reasons.push('history-unverified');
  let sequence = null;
  if (!reasons.length) {
    const chain = git('rev-list','--first-parent',main)?.split('\n');
    if (!chain) reasons.push('history-unverified');
    else {
      const index = chain.indexOf(commit);
      if (index<0) reasons.push('off-main');
      else sequence = chain.length-index;
    }
  }
  return {commit,dirty,sequence,reasons};
}

export function developmentVersions() {
  const {targets} = readVersionInputs();
  const current = source();
  const short = current.commit?.slice(0,7);
  const entries = products.map(id=>{
    const target = targets[id];
    const reasons = target===null ? [...current.reasons,'target-unset'] : current.reasons;
    const version = reasons.length ? '开发构建 · '+(short??'提交未知')
      : target+'-dev.'+current.sequence+'+g'+short;
    return [id,{target,version,reasons}];
  });
  return {...current,products:Object.fromEntries(entries)};
}

if (import.meta.main) {
  const report = developmentVersions();
  console.log(JSON.stringify(report));
  if (process.argv.includes('--main')) {
    requireField(report.sequence!==null && process.env.GITHUB_ACTIONS==='true',
      'Expected a verified main push and complete first-parent history');
  }
}
