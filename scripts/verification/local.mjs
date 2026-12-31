import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {plan} from './plan.mjs';

const json=path=>JSON.parse(readFileSync(path,'utf8'));
const node=process.execPath;
const output=(exe,...args)=>execFileSync(exe,args,{encoding:'utf8'}).trim();
const git=(...args)=>output('git',...args);
export function identity(){
  const scope=JSON.parse(output(node,'scripts/task-worktree.mjs','inspect'));
  return {commit:scope.head,tree:git('rev-parse','HEAD^{tree}'),dirty:scope.dirty,
    profile:scope.profile,omitted:scope.omitted,
    reuseBrowser:process.env.AURORA_VERIFY_REUSE==='1',compileCache:!!process.env.NODE_COMPILE_CACHE,
    lock:createHash('sha256').update(readFileSync('package-lock.json')).digest('hex'),
    platform:process.platform,arch:process.arch,node:process.version,npm:output('npm','--version'),
    playwright:json('node_modules/playwright/package.json').version};
}

export function steps(mode){
  if(mode==='quick')return ['scope','quick'];
  if(mode==='browser')return ['scope','semantica','build','candidate','browser'];
  if(mode==='full'||mode==='affected')return ['scope','audit','semantica','check','candidate','browser'];
  throw Error('Unknown verification mode');
}

export function execute(mode,read,perform){
  const result={version:1,id:randomUUID(),started:new Date().toISOString(),mode,stages:[],result:'failure',
    outside:['other Node/platform','Actions','independent review','device adoption','release','product acceptance']};
  let current='identity';
  try{
    result.source=read();
    for(const key of steps(mode)){
      current=key;
      const stage={key,result:'failure'};
      result.stages.push(stage);
      const start=performance.now();
      try{
        stage.details=perform(key,result.source);
        stage.result='success';
      }finally{stage.ms=Math.round(performance.now()-start)}
    }
    current='identity';
    result.after=read();
    if(!isDeepStrictEqual(result.source,result.after))throw Error('Identity changed');
    result.result='success';
  }catch(error){
    result.failed=current;
    result.exit=error.status??1;
  }
  result.ended=new Date().toISOString();
  return result;
}

// Applicability only. An unsigned receipt never authorizes a skipped gate.
export function matching(r,source,mode){
  if(r?.version!==1||r.mode!==mode||r.result!=='success'||source.dirty!==false||
    !isDeepStrictEqual(source,r.source)||!isDeepStrictEqual(source,r.after)||!Array.isArray(r.stages)||
    !isDeepStrictEqual(r.stages.map(s=>s?.key),steps(mode))||
    !r.stages.every(s=>s.result==='success'&&Number.isFinite(s.ms)&&s.ms>=0))return false;
  if(mode==='quick')return true;
  const {semantica,candidate,browser}=Object.fromEntries(r.stages.map(s=>[s.key,s.details]));
  return semantica?.semantica==='0.7.0'&&semantica.python==='3.12.14'&&
    candidate?.commit===source.commit&&candidate.tree===source.tree&&/^[a-f0-9]{64}$/.test(candidate.artifactSha256)&&
    browser?.artifactSha256===candidate.artifactSha256&&browser.commit===source.commit&&browser.tree===source.tree&&
    Number.isSafeInteger(browser.files)&&browser.files>=78&&Number.isSafeInteger(browser.tests)&&browser.tests>=546&&
    browser.tests===browser.passed&&['skipped','failed','cancelled','todo'].every(k=>browser[k]===0);
}

function perform(key,source,dir){
  const run=(exe,...args)=>{execFileSync(exe,args,{stdio:'inherit'})};
  if(key==='scope'){
    if(source.node!=='v26.14.0')throw Error('Use project Node 26.14.0');
    const scope=JSON.parse(output(node,'scripts/task-worktree.mjs','verify'));
    return {profile:scope.profile,omitted:scope.omitted};
  }
  if(key==='quick')return run(node,'scripts/verification/quick.mjs');
  if(source.dirty)throw Error('Full validation requires a clean candidate');
  if(key==='audit')return run('npm','audit','--audit-level=high');
  if(key==='semantica'){
    const python=process.env.AURORA_SEMANTICA_PYTHON;
    if(!python)throw Error('Missing AURORA_SEMANTICA_PYTHON');
    run(python,'-I','-B','scripts/semantica/verify.py');
    return {semantica:'0.7.0',python:'3.12.14'};
  }
  if(key==='check'||key==='build')return run('npm','run',key);
  if(key==='candidate'){
    const {commit,tree,artifactSha256}=JSON.parse(output(node,'scripts/verify-candidate.mjs'));
    return {commit,tree,artifactSha256};
  }
  if(key==='browser'){
    if(process.platform==='darwin')process.env.AURORA_BROWSER_EXECUTABLE='';
    if(process.platform==='linux'){
      process.env.AURORA_BROWSER_EXECUTABLE='/usr/bin/google-chrome';
      run('/usr/bin/google-chrome','--version');
      if(!output('fc-list',':lang=zh'))throw Error('Missing Chinese fonts');
    }
    const path=join(dir,'browser.json');
    run(node,'scripts/verification/browser.mjs','all',path);
    const {build,files}=json(path);
    const result={commit:build.commit,tree:build.tree,artifactSha256:build.artifactSha256,files:files.length};
    for(const k of ['tests','passed','skipped','failed','cancelled','todo'])result[k]=files.reduce((n,r)=>n+r[k],0);
    return result;
  }
  throw Error('Unexpected stage');
}

if(import.meta.main){
  const [mode,...args]=process.argv.slice(2);
  steps(mode);
  if(mode==='affected'){
    const options=args.filter(arg=>!['--full','--plan-only'].includes(arg));
    if(options.length>1||options.some(x=>!/^[0-9a-f]{40}$/.test(x)))throw Error('Expected one full base SHA');
    let base=options[0];
    if(!base)try{base=git('rev-parse','--verify','origin/main')}catch{base=null}
    const source=identity();
    const result=plan({base,tested:source.commit,full:args.includes('--full')||source.dirty});
    console.log(JSON.stringify({...result,dirty:source.dirty,performed:false}));
    if(args.includes('--plan-only'))process.exit(0);
  }else if(args.length)throw Error('Unexpected options');
  const dir=mkdtempSync(join(tmpdir(),'aurora-evidence-'));
  const path=join(dir,'verification.json');
  const result=execute(mode,identity,(key,source)=>perform(key,source,dir));
  writeFileSync(path,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({mode,result:result.result,failed:result.failed,receipt:path}));
  if(result.result!=='success'){
    console.error('Stopped at',result.failed,'– check clean source, locked Node/dependencies and private Semantica for full/browser. Preserve prior output.');
    process.exitCode=result.exit||1;
  }
}
