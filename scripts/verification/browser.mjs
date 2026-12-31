import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {writeFileSync,appendFileSync,mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

export function plan(files,baseline) {
  const live=new Set(files);
  assert.equal(live.size,files.length,'duplicate input');
  assert.ok(files.length>=2,'empty shard');
  for(const file of Object.keys(baseline)) assert.ok(live.has(file),'missing baseline file '+file);
  const weight=file=>baseline[file]?.ms??1;
  const groups={a:[],b:[]},load={a:0,b:0};
  for(const file of files.toSorted((x,y)=>weight(y)-weight(x)||(x<y?-1:1))){
    assert.ok(/^[^/]+\.test\.mjs$/.test(file));
    assert.ok(Number.isFinite(weight(file))&&weight(file)>0);
    const id=load.a<=load.b?'a':'b';
    groups[id].push(file);
    load[id]+=weight(file);
  }
  return groups;
}

function passed(row){
  assert.ok(Number.isSafeInteger(row.tests)&&row.tests>0,'empty or invalid test count');
  assert.equal(row.tests,row.passed);
  for(const key of ['failed','cancelled','skipped','todo'])assert.equal(row[key],0,key);
}

export function collect(events,log=()=>{}){
  const rows=[],cases=new Map(),files=new Set();
  assert.equal(events.at(-1)?.type,'end','missing global summary');
  for(const e of events){
    if(e.type==='case'){
      assert.ok(e.file && e.name && !e.skip && !e.todo,'unexpected skipped test');
      if(!cases.has(e.file))cases.set(e.file,new Set());
      const names=cases.get(e.file);
      assert.ok(!names.has(e.name),'duplicate test '+e.name);
      names.add(e.name);
      continue;
    }
    passed(e);
    assert.equal(e.success,true);
    if(e.type==='file'){
      assert.ok(!files.has(e.file),'duplicate file');
      files.add(e.file);
      const {type,success,ms,...row}=e;
      rows.push(row);
      if(ms!==undefined) log('browser-file',e.file,e.tests,Math.round(ms),'ms');
    }else assert.equal(e,events.at(-1),'unexpected summary');
  }
  assert.equal(rows.length,cases.size);
  for(const row of rows)assert.equal(cases.get(row.file)?.size,row.tests,row.file);
  assert.equal(rows.reduce((n,r)=>n+r.tests,0),events.at(-1).tests);
  return rows;
}

function checkShard(receipt,id,expected,baseline,build){
  assert.equal(receipt.shard,id);
  assert.deepEqual(receipt.build,build,'build mismatch');
  assert.deepEqual(receipt.files.map(r=>r.file).sort(),expected.toSorted(),'shard inventory mismatch');
  return receipt.files.reduce((count,row)=>{
    passed(row);
    assert.ok(row.tests>=(baseline[row.file]?.min??1),'lost tests in '+row.file);
    return count+row.tests;
  },0);
}

export function verify(jobs,identity,files,baseline){
  for(const id of ['node25','node26','a','b'])assert.equal(jobs[id]?.result,'success',id);
  const receipt=id=>JSON.parse(jobs[id].outputs.receipt);
  const build=receipt('node26');
  for(const field of ['commit','tree','lockSha256','node'])assert.equal(build[field],identity[field],field);
  assert.match(build.artifactSha256,/^[0-9a-f]{64}$/);
  const expected=plan(files,baseline);
  return ['a','b'].reduce((n,id)=>n+checkShard(receipt(id),id,expected[id],baseline,build),0);
}

const read=path=>readFileSync(path,'utf8');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
function candidate(){
  const result=JSON.parse(execFileSync(process.execPath,['scripts/verify-candidate.mjs'],{encoding:'utf8'}));
  const {commit,tree,node,lockSha256,artifactSha256}=result;
  return {commit,tree,node,lockSha256,artifactSha256};
}
function publish(receipt){
  const line='receipt='+JSON.stringify(receipt)+'\n';
  if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,line);
  else process.stdout.write(line);
}

if(import.meta.main){
  const mode=process.argv[2]??process.env.VERIFY_ROLE;
  const files=readdirSync('tests/browser').filter(f=>!f.startsWith('.')&&f.endsWith('.test.mjs'));
  const baseline=JSON.parse(read('scripts/verification/browser-baseline.json'));
  const groups=plan(files,baseline);
  if(mode==='gate'){
    const identity={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),node:process.version,
      lockSha256:createHash('sha256').update(read('package-lock.json')).digest('hex')};
    assert.equal(identity.commit,process.env.GITHUB_SHA);
    const n=verify(JSON.parse(process.env.VERIFY_JOBS),identity,files,baseline);
    console.log('Complete browser suite',files.length,'files',n,'passed',identity);
  }else if(mode==='node26')publish(candidate());
  else {
    assert.ok(mode==='a'||mode==='b'||mode==='all','expected a, b, all, node26 or gate');
    if(mode==='all')groups.all=files.toSorted((x,y)=>(baseline[y]?.ms??1)-(baseline[x]?.ms??1));
    const build=candidate();
    // link-listener.ts requires the real socket path to be shorter than 103 bytes.
    const dir=mkdtempSync(join(process.platform==='darwin'?'/tmp':tmpdir(),'aurora-browser-'+mode+'-'));
    const stream=join(dir,'events.ndjson');
    console.log('Browser shard',mode,build,groups[mode]);
    const env={...process.env,TMPDIR:dir,AURORA_BROWSER_BUNDLED:'1'};
    if(process.platform==='darwin')env.AURORA_BROWSER_EXECUTABLE='';
    execFileSync(process.execPath,['scripts/verification/browser-reporter.mjs',stream,
      ...groups[mode].map(f=>'tests/browser/'+f)],{stdio:'inherit',env});
    const rows=collect(read(stream).trim().split('\n').map(line=>JSON.parse(line)),console.log);
    const receipt={shard:mode,build,files:rows};
    checkShard(receipt,mode,groups[mode],baseline,candidate());
    if(mode==='all'&&process.argv[3])writeFileSync(process.argv[3],JSON.stringify(receipt),{flag:'wx',mode:0o600});
    else publish(receipt);
    rmSync(stream);
    // Never recursively remove unknown browser diagnostics.
    if(!readdirSync(dir).length)rmSync(dir,{recursive:true});
  }
}
