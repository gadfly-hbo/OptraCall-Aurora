import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseRecord} from '../../scripts/release/record.mjs';
import {latestCI} from '../../scripts/release/source.mjs';

const commit='a'.repeat(40);
const repo={full_name:'gadfly-hbo/OptraCall-Aurora'};
const ok={status:'completed',conclusion:'success'};
const run={...ok,id:11,run_number:1,run_attempt:1,workflow_id:22,repository:repo,head_repository:repo,
 head_sha:commit,head_branch:'main',event:'push',path:'.github/workflows/ci.yml'};
const jobs=['25.9.0','26.14.0'].map(version=>({...ok,name:'check (Node '+version+')',run_id:11,head_sha:commit,run_attempt:1,
 steps:['Record checkout identity','Verify main development numbers at the pushed commit','Run npm audit --audit-level=high',
 'Run npm ci','Run npm run check',...(version.startsWith('26')?['Verify private CPython and locked Semantica 0.7.0','Run npm run test:browser']:[])]
 .map(name=>({...ok,name}))}));
test('T10 rejects a green matrix copied from another run',()=>{
 const borrowed=jobs.map(j=>({...j,run_id:9}));
 assert.throws(()=>latestCI([run],borrowed,commit),/Mixed CI/);
});
test('T10 latest only, exact workflow, repository, SHA, attempt, jobs and steps',()=>{
 assert.equal(latestCI([run],jobs,commit).id,11);
 for(const change of [{event:'pull_request'},{path:'other.yml'},{head_branch:'feature'},{head_sha:'b'.repeat(40)},
  {repository:{}},{head_repository:{}},{run_attempt:2},{status:'queued'},{conclusion:'cancelled'}])
  assert.throws(()=>latestCI([{...run,...change}],jobs,commit));
 assert.throws(()=>latestCI([run,{...run,id:12,run_number:2,conclusion:'failure'}],jobs,commit));
 assert.throws(()=>latestCI([run],jobs.slice(1),commit));
 assert.throws(()=>latestCI([run],[jobs[0],{...jobs[1],steps:jobs[0].steps}],commit));
});

import {review} from '../../scripts/release/review.mjs';
const sha='f'.repeat(64);
const snapshot={product:'aurora',base:'b'.repeat(40),commit,target:'2.1.0',tree:'c'.repeat(40),sequence:2,lockSha256:sha,
 changes:[{sha:commit,files:['src/shared/contracts.ts','package-lock.json']}]};
const report={previous:'2.0.0',items:[{sha:commit,impact:'minor',topic:'link',reason:'Synthetic compatibility test',evidence:'PR-1'}],
 compatibility:{host:'test',upgrade:'2.0.0',data:'36',restore:'backup',pair:'not supported'},
 evidence:{engineering:'issue-1',independent:'review-1',platform:'matrix-1',ui:'not-applicable-no-ui'},
 limitations:'Synthetic',exercise:'Open task'};
test('T14 missing shared change, unresolved impact and incompatible target block',()=>{
 for(const items of [[],[...report.items,...report.items],[{...report.items[0],impact:'block'}],
  [{...report.items[0],impact:'major'}],[{...report.items[0],reason:''}]])
  assert.throws(()=>review(snapshot,{...report,items}));
});
test('T14 public notes exclude untrusted private text and come from one projection',()=>{
 const packet=review(snapshot,{...report,limitations:'private-example@example.test'});
 assert.equal(packet.release,packet.changelog);
 assert.match(packet.release,/双端联用/);
 assert.doesNotMatch(packet.release,/private-example|package-lock|Synthetic/);
 assert.throws(()=>review(snapshot,{...report,items:[{...report.items[0],topic:'private-example'}]}));
});

import {candidate,desk} from '../../scripts/release/desk.mjs';
import {digest} from '../../scripts/release/review.mjs';
const line='aurora/2.1.0';
const ci=latestCI([run],jobs,commit);
function sample(source=snapshot,hash=sha){
 const {product,target,tree,sequence,lockSha256,commit}=source;
 const identity={product,target,tree,sequence,lockSha256,commit,platform:'darwin',arch:'arm64',buildId:sha};
 const artifact={identity,form:product==='aurora'?'source':'zip',sha256:hash};
 return candidate(source,[artifact],ci,report);
}
const req={line,rc:1,expected:0,id:'register-1',candidate:sample()};
function control(){
 const receipts=new Map();
 const host={operator:'test-pm',executor:sha,inventory:()=>({complete:true,highest:0,stable:false}),
  verify:()=>sample(),decision:(kind,hash)=>receipts.get(kind+hash),
  grant(kind,input){
   const hash=digest(input);
   receipts.set(kind+hash,{kind,hash,operator:host.operator,ref:'test-'+kind});
  }};
 return host;
}
test('T09 registration requires authority, check both sources and revision',t=>{
 const host=control(),db=desk(':memory:',host);
 t.after(db.close);
 assert.throws(()=>db.register({...req,approved:true}));
 host.grant('register',req);
 const inventory=host.inventory;
 host.inventory=()=>({complete:false});
 assert.throws(()=>db.register(req));
 host.inventory=inventory;
 assert.equal(db.register(req),1);
 assert.equal(db.register(req),1);
 const stale={...req,id:'other'};
 host.grant('register',stale);
 assert.throws(()=>db.register(stale));
 assert.throws(()=>db.register({...req,expected:1}));
 assert.equal(db.history(line).length,1);
});

function setup(t){
 const host=control(),db=desk(':memory:',host);
 t.after(db.close);
 host.grant('register',req);
 db.register(req);
 const input={kind:'accept',line,rc:1,key:req.candidate.key,reason:'test limitations accepted'};
 const accept=()=>{host.grant('accept',input);db.decide(input);};
 return {host,db,accept,input};
}
test('T09 retired RC cannot be reused, separate products use separate lines',t=>{
 const {host,db,input}=setup(t);
 const reject={...input,kind:'reject'};
 host.grant('reject',reject);
 db.decide(reject);
 const again={...req,rc:2,expected:2,id:'again'};
 host.grant('register',again);
 assert.throws(()=>db.register(again));
 const next={...again,candidate:sample(snapshot,'e'.repeat(64))};
 host.verify=()=>next.candidate;
 host.grant('register',next);
 assert.equal(db.register(next),2);
 const buddy={...req,line:'workbuddy/2.1.0',candidate:sample({...snapshot,product:'workbuddy'})};
 host.verify=()=>buddy.candidate;
 host.grant('register',buddy);
 assert.equal(db.register(buddy),1);
 assert.equal(db.history(line)[1].kind,'reject');
});

import {inspect} from '../../scripts/release/delivery.mjs';
test('T13 read before creating, never overwrite a conflicting tag',()=>{
 let writes=0;
 const result=inspect({read:()=>({commit:'wrong'}),create:()=>writes++},
  {steps:[{kind:'tag',expected:{commit}}]});
 assert.equal(writes,0);
 assert.equal(result.state,'conflict');
});

const target={line,rc:1,stage:'stable',channel:'public',audience:'public'};
function receiver(host){
 const files=new Map(),writes=[];
 host.destination='sandbox';
 host.tagId=()=>commit;
 host.read=step=>files.get(step.kind)??null;
 host.create=step=>{
  assert(!files.has(step.kind));
  writes.push(step.kind);
  files.set(step.kind,structuredClone(step.expected));
 };
 return {files,writes};
}
test('T11 separate acceptance and permission, no ambient authority or changed scope',t=>{
 const {host,db,accept}=setup(t);
 const {writes}=receiver(host);
 const plan=db.plan(target);
 assert.throws(()=>db.execute(target,plan),/acceptance/);
 accept();
 assert.throws(()=>db.execute(target,plan),/Permission/);
 host.grant('deliver',plan);
 assert.throws(()=>db.execute({...target,channel:'internal',audience:'qa'},plan));
 assert.throws(()=>db.execute(target,{...plan,steps:[]}));
 host.verify=()=>sample(snapshot,'e'.repeat(64));
 assert.throws(()=>db.execute(target,plan),/Candidate changed/);
 assert.deepEqual(writes,[]);
});
test('T12 internal delivery never makes public objects, withdrawn stays retired',t=>{
 const {host,db,accept,input}=setup(t);
 const {writes}=receiver(host);
 accept();
 const internal={...target,channel:'internal',audience:'qa'};
 const plan=db.plan(internal);
 host.grant('deliver',plan);
 assert.equal(db.execute(internal,plan).state,'verified');
 assert.equal(db.readback(internal).recommended,true);
 assert.throws(()=>db.readback(target));
 const withdraw={...input,kind:'withdraw',replacement:'pending'};
 host.grant('withdraw',withdraw);
 db.decide(withdraw);
 assert.equal(db.readback(internal).recommended,false);
 assert.throws(()=>db.execute(internal,plan));
 assert.deepEqual(writes,['internal']);
});
test('T13 unknown timeout and read mismatch block blind writes, resume only missing',t=>{
 const {host,db,accept}=setup(t);
 const {files,writes}=receiver(host);
 const plan=db.plan(target);
 accept();
 host.grant('deliver',plan);
 const {read,create}=host;
 host.create=step=>{
  create(step);
  host.read=()=>undefined;
  throw Error('lost response');
 };
 assert.equal(db.execute(target,plan).state,'unknown');
 assert.equal(db.execute(target,plan).state,'unknown');
 assert.deepEqual(writes,['tag']);
 host.read=read;
 host.create=create;
 assert.equal(db.readback(target).state,'partial');
 const tag=files.get('tag');
 files.set('tag',{...tag,commit:'different'});
 assert.equal(db.execute(target,plan).state,'conflict');
 files.set('tag',tag);
 assert.equal(db.execute(target,plan).state,'verified');
 assert.equal(db.execute(target,plan).state,'verified');
 assert.deepEqual(writes,['tag','release','publish']);
});

import {rehearse} from '../../scripts/release/rehearse.mjs';
test('T09–13 isolated Git annotated tags, internal-only delivery, durable resume and withdrawal',async t=>{
 const run=rehearse();
 assert.deepEqual(run.tags,['workbuddy/v2.1.0','workbuddy/v2.1.0-rc.1']);
 assert.deepEqual(run.writes,['internal','tag','release','asset','publish','tag','release','asset','publish']);
 const intents=run.events[1].filter(e=>e.kind==='intent');
 assert.equal(intents[0].plan.key,intents[1].plan.key);
 assert.equal(run.events[1].at(-1).kind,'withdraw');
 await t.test('T19 core-only change reaches both consumers without coupling their decisions',()=>{
  const [a,b]=run.events.map(events=>events[0].object);
  assert.deepEqual(a.source.changes,[{sha:run.commit,files:['core']}]);
  assert.deepEqual(b.source.changes,a.source.changes);
  assert.notEqual(a.artifacts[0].sha256,b.artifacts[0].sha256);
  const {records,runtime,writes}=run.split;
  assert.deepEqual(writes,['internal']);
  assert.deepEqual(records.map(r=>r.status),['verified','candidate']);
  assert.deepEqual(records.map(r=>r.recommended),[true,false]);
  for(const [i,o] of [a,b].entries()){
   assert.equal(records[i].commit,run.commit);
   assert.equal(records[i].artifact,o.artifacts[0].sha256);
   assert.equal(records[i].product,o.source.product);
  }
  assert.equal(runtime[0].state,'stable');
  assert.equal(runtime[0].release,'2.1.0');
  if(process.platform==='darwin'){
   assert.equal(runtime[1].state,'preview');
   assert.equal(runtime[1].release,'2.1.0-rc.1');
  }else assert.equal(runtime[1].state,'pending');
 });
 await t.test('T20 unknown is not absence, conflicts stop, withdrawal survives reconstruction',()=>{
  assert.equal(run.unknown?.state,'unknown');
  assert.deepEqual(run.unknown.done,run.partial.done);
  assert.deepEqual(run.resumed.done,[0,1,2,3]);
  assert.equal(run.conflict.status,'conflict');
  assert.equal(run.conflict.recommended,false);
  assert.equal(run.restored.status,'withdrawn');
  assert.equal(run.restored.recommended,false);
  assert.equal(run.restored.replacement,null);
  assert.equal(run.restored.revision,run.events[1].length);
  assert.equal(run.restored.artifact,run.split.records[1].artifact);
  assert.ok(run.events[1].some(e=>e.result?.state==='unknown'));
  assert.ok(run.events[1].some(e=>e.result?.state==='conflict'));
 });
});

import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Worker} from 'node:worker_threads';
test('T09 two independent writers racing the same revision cannot both reserve',async t=>{
 const root=mkdtempSync(join(tmpdir(),'release-race-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const path=join(root,'test.sqlite');
 const gate=new SharedArrayBuffer(4);
 const racers=[1,2].map(id=>new Promise((resolve,reject)=>{
  const code=`
   import {workerData as w,parentPort} from 'node:worker_threads';
   import {desk} from '${new URL('../../scripts/release/desk.mjs',import.meta.url)}';
   const db=desk(w.path,{operator:'pm',verify:()=>w.req.candidate,
    inventory:()=>({complete:true,stable:false,highest:0}),
    decision:(kind,hash)=>({kind,hash,operator:'pm',ref:'fixture'})});
   const wait=new Int32Array(w.gate);
   if(Atomics.add(wait,0,1)===0)Atomics.wait(wait,0,1,5000);
   else Atomics.notify(wait,0);
   try{parentPort.postMessage(db.register(w.req));}
   catch(e){parentPort.postMessage(e.message);}
   finally{db.close();}
  `;
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(code)),{
   workerData:{path,gate,req:{...req,id:String(id),candidate:sample(snapshot,String(id).repeat(64))}}});
  worker.once('error',reject);
  worker.once('message',resolve);
 }));
 const result=await Promise.all(racers);
 assert.equal(result.filter(r=>r===1).length,1);
 assert.match(String(result.find(r=>r!==1)),/Read current revision/);
 const reopened=desk(path,control());
 assert.equal(reopened.history(line).length,1);
 reopened.close();
});
test('T12 a different annotated object at the same commit must not match',t=>{
 const {host,db,accept}=setup(t);
 const {files}=receiver(host);
 host.tagId=()=>commit;
 accept();
 const plan=db.plan(target);
 host.grant('deliver',plan);
 db.execute(target,plan);
 host.tagId=()=>'b'.repeat(40);
 const original=files.get('tag');
 files.set('tag',{...original,oid:'c'.repeat(40)});
 assert.equal(db.readback(target).state,'conflict');
 assert.throws(()=>db.execute(target,plan),/Plan changed/);
});

test('T12 blocked stable promotion while an earlier transfer is unresolved',t=>{
 const {host,db,accept}=setup(t);
 const {writes}=receiver(host);
 accept();
 const preview={...target,stage:'preview'};
 const plan=db.plan(preview);
 host.grant('deliver',plan);
 host.create=()=>{throw Error('Timeout');};
 assert.equal(db.execute(preview,plan).state,'absent');
 host.read=()=>null;
 const promotion=db.plan(target);
 host.grant('deliver',promotion);
 assert.throws(()=>db.execute(target,promotion),/Unverified preview/);
 assert.deepEqual(writes,[]);
});
test('T09 digest deduplication survives reordered input keys',()=>{
 const source=Object.fromEntries(Object.entries(snapshot).reverse());
 assert.equal(sample(source).key,sample().key);
 const identity=Object.fromEntries(Object.entries(sample().artifacts[0].identity).reverse());
 const artifact={...sample().artifacts[0],identity};
 assert.equal(candidate(snapshot,[artifact],ci,report).key,sample().key);
});

import {execFileSync,spawnSync} from 'node:child_process';
import {scope} from '../../scripts/release/source.mjs';
test('T10/11 branch selector, self-approval and execute flags are not commands',()=>{
 assert.throws(()=>scope('aurora','main',commit,commit));
 for(const args of [['publish','--approved'],['rehearse','--execute'],['plan','aurora','main','main']]){
  const result=spawnSync(process.execPath,['scripts/release.mjs',...args],{encoding:'utf8'});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/Release check blocked/);
 }
});

for(const scenario of ['stable taken','preview closed','vanished','gap','confirmed tag gone']){
 test('T12/13 recovery must stop: '+scenario,t=>{
  const {host,db,accept}=setup(t);
  const {files,writes}=receiver(host);
  const request=scenario==='preview closed'?{...target,stage:'preview'}:target;
  const plan=db.plan(request);
  accept();
  host.grant('deliver',plan);
  const create=host.create;
  if(scenario!=='vanished')host.create=step=>{
   if(scenario==='confirmed tag gone' && step.kind==='tag')return create(step);
   throw Error('interrupted');
  };
  db.execute(request,plan);
  host.create=create;
  writes.length=0;
  files.clear();
  if(scenario==='gap')files.set('release',plan.steps[1].expected);
  if(['stable taken','preview closed'].includes(scenario))
   host.inventory=()=>({complete:true,highest:1,stable:true});
  assert.throws(()=>db.execute(request,plan),/occup|disappear|order/);
  assert.deepEqual(writes,[]);
  assert.equal(db.readback(request).recommended,false);
 });
}

test('T13 same occupied tag resumes only with the exact recorded operation',t=>{
 const {host,db,accept}=setup(t);
 const {writes}=receiver(host);
 const plan=db.plan(target);
 host.grant('deliver',plan);
 accept();
 const create=host.create;
 host.create=step=>{create(step);throw Error('lost response');};
 assert.equal(db.execute(target,plan).state,'partial');
 host.create=create;
 host.inventory=()=>({complete:true,highest:1,stable:true,stableOperation:sha});
 assert.throws(()=>db.execute(target,plan),/occupied/);
 host.inventory=()=>({complete:true,highest:1,stable:true,stableOperation:digest(plan)});
 assert.equal(db.execute(target,plan).state,'verified');
 assert.equal(db.readback(target).recommended,true);
 assert.deepEqual(writes,['tag','release','publish']);
});

test('T10 V3+ requires both shards, integration and gate on the fixed workflow',()=>{
 const [node25,old]=jobs;
 const step=name=>({...ok,name});
 const runBrowser='Run node scripts/verification/browser.mjs';
 const integration={...old,name:'integration (Node 26.14.0)',steps:[...old.steps.slice(0,-1),step(runBrowser)]};
 const shards=['A','B'].map(part=>({...old,name:'browser '+part,
  steps:[...old.steps.filter(s=>!s.name.startsWith('Run npm run')),step('Run npm run build'),
   step('Verify existing runner Chrome'),step('Ensure Chinese UI fonts for real browser evidence'),step(runBrowser)]}));
 const gate={...old,steps:[step(runBrowser+' gate')]};
 const all=[node25,integration,...shards,gate];
 assert.equal(latestCI([run],all,commit,true).id,run.id);
 for(const missing of all)assert.throws(()=>latestCI([run],all.filter(j=>j!==missing),commit,true));
 assert.throws(()=>latestCI([run],jobs,commit,true));
 for(const change of [{run_attempt:2},{steps:[]},{conclusion:'skipped'}]){
  assert.throws(()=>latestCI([run],all.map(j=>j===shards[1]?{...j,...change}:j),commit,true));
 }
});

test('F lookup is scoped, read only and stops on revision change or rejection',t=>{
 const {db,host}=setup(t);
 const query={line,rc:1,stage:'preview',platform:'darwin',arch:'arm64'};
 const before=db.history(line);
 for(const change of [{line:'other'},{rc:2},{stage:'latest'},{arch:'x64'}])
  assert.throws(()=>releaseRecord(db,{...query,...change}));
 const candidate=releaseRecord(db,query);
 assert.equal(candidate.recommended,false);
 assert.equal(candidate.reason,'no delivery');
 assert.deepEqual(db.history(line),before);
 const decision={line,rc:1,key:req.candidate.key,kind:'reject',reason:'unready'};
 host.grant('reject',decision);
 db.decide(decision);
 let first=true;
 const changed={history:l=>{
  if(first){first=false;return before;}
  return db.history(l);
 }};
 assert.throws(()=>releaseRecord(changed,query),/Revision changed/);
 assert.equal(releaseRecord(db,query).status,'rejected');
 assert.equal(releaseRecord(db,query).reason,'unready');
});

test('T19 an urgent fix cannot omit the preceding unready main change',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'urgent-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const env={PATH:process.env.PATH,HOME:cwd,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'};
 const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
  '-c','core.hooksPath=/dev/null',...args],{cwd,env,encoding:'utf8'}).trim();
 git('init','-q','--template=','-b','main');
 writeFileSync(join(cwd,'versions.json'),JSON.stringify({aurora:'2.1.0',workbuddy:'2.1.0'}));
 writeFileSync(join(cwd,'package-lock.json'),'{}');
 function change(name){
  writeFileSync(join(cwd,name),name);
  git('add','.');
  git('commit','-qm',name);
  return git('rev-parse','HEAD');
 }
 const base=change('base'),unready=change('unfinished'),fix=change('patch');
 const module=new URL('../../scripts/release/source.mjs',import.meta.url);
 const script="import {scope} from "+JSON.stringify(module.href)+";console.log(JSON.stringify(scope(...process.argv.slice(1))))";
 const range=(from,to)=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',script,'aurora',from,to,fix],
  {cwd,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}));
 const source=range(base,fix);
 assert.deepEqual(source.changes,[{sha:unready,files:['unfinished']},{sha:fix,files:['patch']}]);
 const patch={...report.items[0],sha:fix,impact:'patch'};
 assert.throws(()=>review(source,{...report,items:[patch]}),/Incomplete range/);
 assert.throws(()=>review(source,{...report,items:[{...patch,sha:unready,impact:'blocked'},patch]}),/Unresolved change/);
 assert.throws(()=>range(fix,base),/Expected ordered first-parent range/);
});
