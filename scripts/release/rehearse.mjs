// Hermetic demonstration. No user-supplied paths, Git configuration, credentials or remote.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,realpathSync,copyFileSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildKey,sha256} from '../../src/server/build-identity.ts';
import {candidate,desk} from './desk.mjs';
import {digest} from './review.mjs';
import {version} from 'esbuild';
import {runtimeVersion,retainReceipt} from '../../src/server/runtime-version.ts';
import {releaseRecord} from './record.mjs';
import {repo} from './source.mjs';

// Fixture authority only. A registered preview is not evidence of distribution.
function observe(dir,object,record){
 const {identity}=object.artifacts[0];
 const {product,target,commit,buildId,form,artifact,revision,platform,arch,rc}=record;
 const manifest=sha256(JSON.stringify(identity));
 const checked=Date.now();
 const stage=record.status==='candidate'?'preview':'stable';
 assert(stage==='preview'||record.recommended);
 const receipt={source:repo,product,target,commit,platform,arch,form,artifact,revision,rc,
  manifest,buildId,checked,expires:checked+60000,stage};
 const head={revision,digest:sha256(JSON.stringify(receipt)),artifact:object.artifacts[0].sha256};
 const authority={dir,head:(p,t,c)=>p===product && t===target && c===commit?head:undefined};
 const run={identity,manifest,authority};
 if(product!=='workbuddy'||platform==='darwin')retainReceipt(run,authority,receipt,checked);
 return runtimeVersion(product,run,checked);
}

export function rehearse(){
 const root=mkdtempSync(join(tmpdir(),'aurora-d-'));
 const env={PATH:process.env.PATH,HOME:root,GIT_AUTHOR_DATE:'1700000000 +0000',GIT_COMMITTER_DATE:'1700000000 +0000',
  GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'};
 const run=(input,...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
  '-c','core.hooksPath=/dev/null',...args],{cwd:root,env,encoding:'utf8',input,stdio:['pipe','pipe','pipe']}).trim();
 const git=(...args)=>run('',...args);
 const tagText=tag=>['object '+tag.commit,'type commit','tag '+tag.name,
  'tagger Fixture <fixture@example.invalid> 1700000000 +0000','',tag.annotation,''].join('\n');
 try{
  git('init','-q','--template=','-b','main');
  writeFileSync(join(root,'core'),'original');
  writeFileSync(join(root,'aurora'),'core');
  writeFileSync(join(root,'connector'),'core');
  writeFileSync(join(root,'workbuddy'),'connector');
  writeFileSync(join(root,'package-lock.json'),'{}');
  git('add','.');
  git('commit','-qm','base');
  const base=git('rev-parse','HEAD');
  writeFileSync(join(root,'core'),'synthetic');
  git('add','core');
  git('commit','-qm','shared update');
  const commit=git('rev-parse','HEAD');
  const tree=git('rev-parse','HEAD^{tree}');
  const ci={commit,id:1,attempt:1,workflow:1};
  const files=git('diff','--name-only',base,commit).split('\n');
  const content=name=>git('show',commit+':'+name);
  const payload=product=>{
   const chain=[product];
   while(chain.at(-1)!=='core')chain.push(content(chain.at(-1)));
   assert(files.every(f=>chain.includes(f)));
   return Buffer.from([...chain,content('core')].join('/'));
  };
  const bytes=payload('workbuddy');
  const approvals=new Map(),objects=new Map(),writes=[];
  const grant=(kind,input)=>{
   const hash=digest(input);
   approvals.set(kind+hash,{kind,hash,operator:'fixture',ref:'simulation-'+kind});
  };
  const file=step=>join(root,digest([step.kind,step.name]));
  const owners=new Map();
  let interrupt=true,fault;
  const host={operator:'fixture',executor:sha256('isolated executor'),destination:'isolated receiver',
   tagId:tag=>run(tagText(tag),'hash-object','-t','tag','--stdin'),
   verify:key=>objects.get(key),decision:(kind,hash)=>approvals.get(kind+hash),
   inventory(line){
    const tag=line.replace('/','/v');
    const names=git('tag','--list',tag+'*').split('\n');
    return {complete:true,stable:names.includes(tag),stableOperation:owners.get(line),
     highest:Math.max(0,...names.filter(n=>n.startsWith(tag+'-rc.')).map(n=>Number(n.split('.').at(-1))))};
   },
   read(step){
    if(fault==='unknown' && step.kind==='asset')return undefined;
    if(fault==='wrong tag' && step.kind==='tag')return {commit:base};
    if(step.kind==='tag'){
     if(!git('tag','--list',step.name))return null;
     const ref='refs/tags/'+step.name;
     const raw=git('cat-file','-p',ref);
     return {oid:git('rev-parse',ref),type:git('cat-file','-t',ref),name:raw.split('\n')[2].slice(4),
      commit:git('rev-parse',ref+'^{commit}'),annotation:raw.split('\n\n')[1]};
    }
    if(!existsSync(file(step)))return null;
    const data=readFileSync(file(step));
    return step.kind==='asset'?{sha256:sha256(data)}:JSON.parse(data);
   },
   create(step,plan){
    if(step.kind==='asset' && interrupt){
     interrupt=false;
     throw Error('Synthetic timeout');
    }
    if(step.kind==='tag'){
     const oid=run(tagText(step.expected),'mktag');
     assert.equal(oid,step.expected.oid);
     git('update-ref','refs/tags/'+step.name,oid,'0'.repeat(40));
     if(plan.stage==='stable')owners.set(plan.line,digest(plan));
    }
    else writeFileSync(file(step),step.kind==='asset'?bytes:JSON.stringify(step.expected),{flag:'wx'});
    writes.push(step.kind);
   }};
  const journal=join(root,'private.sqlite');
  let db=desk(journal,host);
  try{
   const lines=[];
   const lookup=(i,stage)=>releaseRecord(db,{line:lines[i].line,rc:1,stage,platform:process.platform,arch:process.arch});
   for(const product of ['aurora','workbuddy']){
    const target='2.1.0',line=product+'/'+target;
    const source={product,base,target,commit,tree,sequence:2,lockSha256:sha256(content('package-lock.json')),changes:[{sha:commit,files}]};
    const fields={product,target,commit,tree,sequence:2,lockSha256:source.lockSha256,format:1,dirty:false,
     version:target+'-dev.2+g'+commit.slice(0,7),source:'main-first-parent',reasons:[],
     node:process.version,esbuild:version,platform:process.platform,arch:process.arch};
    const identity={...fields,buildId:buildKey(fields)};
    const report={previous:'2.0.0',items:[{sha:commit,impact:'minor',topic:'core',reason:product==='aurora'?'direct':'via connector',evidence:'fixture'}],
     compatibility:{host:'isolated',upgrade:'2.0.0',data:'synthetic',restore:'backup',pair:'unverified'},
     evidence:{engineering:'fixture',independent:'fixture',platform:'fixture',ui:'no UI'},
     limitations:'simulation only',exercise:'test receiver'};
    const artifacts=[{identity,form:product==='aurora'?'source':'zip',sha256:sha256(payload(product))}];
    // An urgent label cannot exclude an unready main change, substitute a build or skip CI.
    const emergency={...report,items:[{...report.items[0],impact:'blocked',reason:'unready main'}]};
    assert.throws(()=>candidate(source,artifacts,ci,emergency),/Unresolved change/);
    assert.throws(()=>candidate({...source,commit:base},artifacts,ci,report),/Missing CI/);
    assert.throws(()=>candidate(source,artifacts,{...ci,id:0},report),/Missing CI/);
    const object=candidate(source,artifacts,ci,report);
    objects.set(object.key,object);
    const registration={line,expected:0,id:'fixture',rc:1,candidate:object};
    grant('register',registration);
    const rc=db.register(registration);
    const duplicate={...registration,expected:1,id:'duplicate'};
    grant('register',duplicate);
    assert.throws(()=>db.register(duplicate),/Already registered/);
    assert.equal(db.register(registration),rc);
    lines.push({line,rc,key:object.key});
   }
   const decide=(item,kind)=>{
    const decision={...item,kind,reason:kind==='withdraw'?'simulated integrity incident':'simulation'};
    grant(kind,decision);
    db.decide(decision);
   };
   decide(lines[0],'accept');
   const internal={line:lines[0].line,rc:1,stage:'stable',channel:'internal',audience:'fixture'};
   const changed={...internal,audience:'other'};
   grant('deliver',db.plan(internal));
   assert.throws(()=>db.execute(changed,db.plan(changed)),/Permission denied/);
   assert.equal(writes.length,0);
   const send=request=>{
    const plan=db.plan(request);
    grant('deliver',plan);
    return db.execute(request,plan);
   };
   assert.equal(send(internal).state,'verified');
   const blocked={...internal,line:lines[1].line};
   assert.throws(()=>db.execute(blocked,db.plan(blocked)),/Product acceptance required/);
   assert.equal(db.history(lines[1].line).length,1);
   assert.equal(git('tag','--list'),'');
   const records=[lookup(0,'stable'),lookup(1,'preview')];
   const dir=realpathSync(mkdtempSync(join(root,'receipts-')));
   const runtime=records.map((record,i)=>observe(dir,objects.get(lines[i].key),record));
   const split={records,runtime,writes:[...writes]};
   assert.throws(()=>releaseRecord(db,{...records[0],line:lines[0].line,arch:'other'}),/Unsupported platform/);

   // Separate decision for the second drill, after capturing the first checkpoint.
   decide(lines[1],'accept');
   const request={line:lines[1].line,rc:1,stage:'preview',channel:'public',audience:'public'};
   fault='wrong tag';
   assert.throws(()=>send(request),/occupied or unknown/);
   assert.deepEqual(writes,split.writes);
   fault=undefined;
   const partial=send(request);
   assert.equal(partial.state,'partial');
   db.close();
   db=desk(journal,host);
   const progress=[...writes];
   fault='unknown';
   assert.equal(db.readback(request).state,'unknown');
   const unknown=send(request);
   assert.deepEqual(writes,progress);
   fault=undefined;
   assert.equal(db.readback(request).state,'partial');
   const resumed=send(request);
   assert.equal(resumed.state,'verified');
   const stable={...request,stage:'stable'};
   assert.equal(send(stable).state,'verified');
   assert(db.readback(stable).recommended);
   const asset=db.plan(stable).steps.find(s=>s.kind==='asset');
   const delivered=[...writes];
   // The receiver returns different bytes under the same name. Never replace the object.
   const read=host.read.bind(host);
   host.read=step=>step.name===asset.name?{sha256:sha256('synthetic mismatch')}:read(step);
   assert.equal(db.readback(stable).state,'conflict');
   assert.equal(db.readback(stable).recommended,false);
   assert.equal(send(stable).state,'conflict');
   const conflict=lookup(1,'stable');
   host.read=read;
   assert.equal(lookup(1,'stable').recommended,true);
   decide(lines[1],'withdraw');
   assert(!db.readback(stable).recommended);
   const events=lines.map(item=>db.history(item.line));
   const snapshot=lookup(1,'stable');
   db.close();
   const archive=join(root,'sealed.sqlite'),copy=join(root,'recovered.sqlite');
   copyFileSync(journal,archive);
   copyFileSync(archive,copy);
   assert.equal(sha256(readFileSync(copy)),sha256(readFileSync(journal)));
   db=desk(copy,host);
   assert.deepEqual(lines.map(item=>db.history(item.line)),events);
   const restored=lookup(1,'stable');
   assert.deepEqual(restored,snapshot);
   assert.deepEqual(lookup(0,'stable'),records[0]);
   assert.throws(()=>db.plan(stable),/Closed candidate/);
   assert.deepEqual(writes,delivered);
   return {simulation:true,commit,lines,writes,partial,resumed,tags:git('tag','--list').split('\n'),
    events,split,unknown,conflict,restored};
  }finally{db.close();}
 }finally{rmSync(root,{recursive:true,force:true});}
}
