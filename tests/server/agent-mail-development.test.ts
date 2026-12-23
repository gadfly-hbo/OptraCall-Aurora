import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {developmentConflict,type Project,type Development} from '../../src/shared/agent-mail-development.ts';
import {candidateFiles,projectPaths,assertReview,publicationStep} from './legacy-dispatch/agent-mail-development.ts';

const base='a'.repeat(40),repo='owner/private',head='b'.repeat(40);
const profile:Project={ref:'main',repo,base,owner:1,repository:2,issue:7,issueHash:base,scope:['src/a.py','tests/test_a.py'],write:['src/a.py','tests/test_a.py'],max:'pr',ci:true};
const plan:Development={model:true,edit:true,native:false,commit:true,push:true,pr:true,base};
test('G71 G74 model visibility and action chain are explicit and tied to the exact project',()=>{
 assert.equal(developmentConflict(profile,plan),'');
 for(const d of [{model:false},{commit:false},{push:false},{edit:false},{base:head},{pr:1}])assert(developmentConflict(profile,{...plan,...d} as Development));
 for(const p of [{ci:false},{max:'commit' as const},{write:[]}])assert(developmentConflict({...profile,...p},plan));
});
test('G72 declarations are exact, no ambiguous, sensitive or executable changes',()=>{
 assert.deepEqual(projectPaths(profile.scope),profile.scope);
 for(const name of ['../a.py','src/../a.py','src/.env','src/A.py','src/secret.py','src/a.py','src/z.py\n','src/a.py.exe','src/CON.py'])
  assert.throws(()=>projectPaths([...profile.scope,name]));
 const files={'src/a.py':'old','tests/test_a.py':'test'};
 assert.deepEqual(candidateFiles(profile,files,{'src/a.py':'new'}),{...files,'src/a.py':'new'});
 for(const data of [{'bad.py':'x'},{'src/a.py':'\0x'},{'src/a.py':null},{'src/a.py':'version https://git-lfs.github.com/spec/v1'}])
  assert.throws(()=>candidateFiles(profile,files,data));
});
test('G75 G76 exact review and native evidence, no replay on uncertain publication or failed CI',()=>{
 const proof=randomUUID(),approval={proof,confirmed:true,reviewer:'reviewer',evidence:'independent',ui:'not-applicable',native:''};
 assertReview(approval,proof,'codex',false);
 for(const v of [{confirmed:false},{proof:head},{ui:''},{evidence:''},{reviewer:'codex'}])assert.throws(()=>assertReview({...approval,...v},proof,'codex',false));
 assert.throws(()=>assertReview(approval,proof,'codex',true));
 assert.equal(publicationStep(plan,'push?',false),'verifyPush');
 assert.equal(publicationStep(plan,'pr?',true),'verifyPR');
 assert.equal(publicationStep(plan,'pushed',false),'wait');
 assert.equal(publicationStep(plan,'pushed',true),'pr');
 assert.equal(publicationStep({...plan,pr:false},'pushed',true),'deliver');
 assert.equal(publicationStep({...plan,push:false,pr:false},'committed',false),'deliver');
 assert.equal(publicationStep({...plan,commit:false,push:false,pr:false},'reviewed',false),'deliver');
});

import {checkTree,checkRegistration} from './legacy-dispatch/agent-mail-engineering-git.ts';
test('G71 G72 block unsafe git entries and targets before any checkout',()=>{
 const entry=(path:string)=>({path,mode:'100644',type:'blob',size:8,sha:base});
 const tree=['AGENTS.md','SPEC.md',...profile.scope].map(entry);
 assert.equal(checkTree({truncated:false,tree},profile.scope).size,4);
 for(const bad of [{mode:'120000'},{mode:'100755'},{type:'commit'},{path:'.gitattributes'},{path:'src/A.py'},{path:'.github/workflows/on.yml'}])
  assert.throws(()=>checkTree({truncated:false,tree:[...tree,{...entry('other'),...bad}]},profile.scope));
 for(const repo of ['owner/../git','owner/OptraCall-Aurora','owner/OptraCall-Task-Market','-h'])
  assert.throws(()=>checkRegistration({...profile,ref:'main',repo}));
});
test('G73 replay failing test before source changes and pin passing evidence',async()=>{
 const {iterate}=await import('./legacy-dispatch/agent-mail-engineering-check.ts');
 const files={'src/a.py':'wrong','tests/test_a.py':'old'};
 const inputs:string[]=[],a=iterate(profile,files,true,async candidate=>{
  inputs.push(candidate['src/a.py']!);
  return {ok:candidate['src/a.py']==='new',red:true,output:'evidence'};
 });
 const signal=new AbortController().signal;
 await assert.rejects(a.check({'src/a.py':'new'},signal));
 assert.throws(()=>a.finish());
 await a.check({'tests/test_a.py':'new-test'},signal);
 assert.throws(()=>a.finish());
 await a.check({'src/a.py':'new'},signal);
 assert.deepEqual(inputs,['wrong','new']);
 assert.equal(a.finish().files['tests/test_a.py'],'new-test');
 await assert.rejects(a.check({'tests/test_a.py':'altered'},signal));
 const ro=iterate(profile,files,false,async()=>({ok:true,red:false,output:'ok'}));
 await assert.rejects(ro.check({'src/a.py':'changed'},signal));
 await ro.check({},signal);assert.deepEqual(ro.finish().files,files);
});

test('G71 project access accepted with exact keys from the public dispatch form',async()=>{
 const {validateAccess}=await import('./legacy-dispatch/agent-mail-access.ts');
 const resources=(['project','guest'] as const).map(kind=>({kind,label:kind,id:randomUUID(),revision:randomUUID(),enabled:true,...(kind==='project'?{project:profile}:{})}));
 const catalog={at:Date.now(),serial:3,resources,tools:['codex' as const]};
 const input={mode:'development' as const,development:plan,confirmed:true as const,serial:3,query:'',share:true,resources:resources.map(r=>r.id)};
 validateAccess(catalog,input,'codex');
 assert.throws(()=>validateAccess(catalog,{...input,extra:true} as typeof input,'codex'));
});

test('G76 reconcile only the original branch or PR, never resubmit in the same action',async()=>{
 const {reconcilePublication}=await import('./legacy-dispatch/agent-mail-development.ts');
 const probes:string[]=[];
 const check=async()=>{probes.push('lookup');return head;};
 assert.equal(await reconcilePublication('push?',head,check),'pushed');
 assert.equal(await reconcilePublication('push?',head,async()=>''),'committed');
 await assert.rejects(reconcilePublication('push?',base,check));
 assert.equal(await reconcilePublication('pr?',head,async()=>''),'pushed');
 assert.equal(await reconcilePublication('pr?',head,async()=>'confirmed'),'opened');
 await assert.rejects(reconcilePublication('pr?',head,async()=>{throw Error('unknown');}));
 assert.equal(probes.length,2);
});

test('G71 refuse snapshots without an executable test suite or with mixed roots',()=>{
 for(const scope of [['src/a.py'],['tests/test_a.py'],['src/a.py','tests/helper.py'],[...profile.scope,'tests/b/test_b.py']])
  assert.throws(()=>checkRegistration({...profile,scope,write:[],max:'read'}));
 checkRegistration({...profile,write:[],max:'read'});
});

test('G76 restart indexes a staged project only once and binds the actual execution times',async t=>{
 const {mkdtempSync,rmSync,realpathSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const root=realpathSync(mkdtempSync(tmpdir()+'/aurora-stage-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const {deviceFile}=await import('../../src/server/agent-mail-private.ts');
 const {retainProject}=await import('./legacy-dispatch/agent-mail-engineering.ts');
 const id=randomUUID(),job=randomUUID(),startedAt=Date.now()-5000,endedAt=Date.now();
 const grant={authorizationId:id,job,tool:'codex',plan:{runMinutes:30}};
 const file=deviceFile(root,'engineering-'+id);
 file.set({grant,original:{},files:{},results:[],report:'kept',started:startedAt+500,ended:endedAt-1,project:profile,plan,share:true,head:''});
 const rows:import('../../src/shared/agent-mail-development.ts').ProjectReceipt[]=[];
 const store={rows,save(){}};
 assert.throws(()=>retainProject(root,id,randomUUID(),head,store,{startedAt,endedAt}));
 for(let i=0;i<2;i++)retainProject(root,id,job,head,store,{startedAt,endedAt});
 assert.equal(rows.length,1);assert.equal(rows[0]!.until,startedAt+1800000);
 assert.throws(()=>retainProject(root,id,job,base,store,{startedAt,endedAt}));
});

test('G74 G75 bind push budget and CI proof to one successful run for this exact ref',async()=>{
 const {checkAllowance,checkRun}=await import('./legacy-dispatch/agent-mail-engineering-git.ts');
 const run={event:'push',repository:{id:profile.repository},run_attempt:1,head_sha:head,head_branch:'aurora/task',conclusion:'success',status:'completed'};
 const receipt={commit:head,project:profile,branch:run.head_branch};
 const pack={total_count:1,workflow_runs:[run]};
 checkAllowance(pack);assert.equal(checkRun(pack,receipt),true);
 assert.equal(checkRun({total_count:0,workflow_runs:[]},receipt),false);
 for(const changes of [{event:'another'},{repository:{id:3}},{head_sha:base},{head_branch:'main'},{conclusion:'failure'},{run_attempt:2}])
  assert.throws(()=>checkRun({...pack,workflow_runs:[{...run,...changes}]},receipt));
 assert.throws(()=>checkRun({...pack,total_count:2},receipt));
 assert.throws(()=>checkAllowance({total_count:4,workflow_runs:Array(4).fill(run)}));
 assert.throws(()=>checkAllowance({...pack,workflow_runs:[{...run,run_attempt:2}]}));
});

test('G76 new CI failure under the same phase replaces waiting, repeated status is quiet',async()=>{
 const {projectChanged}=await import('./legacy-dispatch/agent-mail-development.ts');
 assert(projectChanged('pushed','等待','pushed','失败'));
 assert(!projectChanged('pushed','失败','pushed','失败'));
 assert(!projectChanged('pushed','失败 配对进展未确认，工程操作以本机记录为准。','pushed','失败'));
 assert(projectChanged('committed','待核','push?','待核'));
});
