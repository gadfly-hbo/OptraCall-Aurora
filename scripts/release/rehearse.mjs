// Hermetic demonstration. No user-supplied paths, Git configuration, credentials or remote.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sha256} from '../../src/server/build-identity.ts';
import {candidate,desk} from './desk.mjs';
import {digest} from './review.mjs';

export function rehearse(){
 const root=mkdtempSync(join(tmpdir(),'aurora-d-'));
 const env={PATH:process.env.PATH,HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'};
 const run=(input,...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
  '-c','core.hooksPath=/dev/null',...args],{cwd:root,env,encoding:'utf8',input,stdio:['pipe','pipe','pipe']}).trim();
 const git=(...args)=>run('',...args);
 const tagText=tag=>['object '+tag.commit,'type commit','tag '+tag.name,
  'tagger Fixture <fixture@example.invalid> 1700000000 +0000','',tag.annotation,''].join('\n');
 try{
  git('init','-q','--template=','-b','main');
  git('commit','-qm','base','--allow-empty');
  const base=git('rev-parse','HEAD');
  writeFileSync(join(root,'shared'),'synthetic');
  git('add','shared');
  git('commit','-qm','shared update');
  const commit=git('rev-parse','HEAD');
  const tree=git('rev-parse','HEAD^{tree}');
  const ci={commit,id:1,attempt:1,workflow:1};
  const bytes=Buffer.from('synthetic attachment');
  const approvals=new Map(),objects=new Map(),writes=[];
  const grant=(kind,input)=>{
   const hash=digest(input);
   approvals.set(kind+hash,{kind,hash,operator:'fixture',ref:'simulation-'+kind});
  };
  const file=step=>join(root,digest([step.kind,step.name]));
  const owners=new Map();
  let interrupt=true;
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
   for(const product of ['aurora','workbuddy']){
    const target='2.1.0',line=product+'/'+target;
    const source={product,base,target,commit,tree,sequence:2,lockSha256:sha256('lock'),changes:[{sha:commit,files:['shared']}]};
    const identity={product,target,commit,tree,sequence:2,lockSha256:source.lockSha256,buildId:digest(source),platform:'darwin',arch:'arm64'};
    const report={previous:'2.0.0',items:[{sha:commit,impact:'minor',topic:'core',reason:'shared',evidence:'fixture'}],
     compatibility:{host:'isolated',upgrade:'2.0.0',data:'synthetic',restore:'backup',pair:'unverified'},
     evidence:{engineering:'fixture',independent:'fixture',platform:'fixture',ui:'no UI'},
     limitations:'simulation only',exercise:'test receiver'};
    const object=candidate(source,[{identity,form:product==='aurora'?'source':'zip',sha256:sha256(bytes)}],ci,report);
    objects.set(object.key,object);
    const registration={line,expected:0,id:'fixture',rc:1,candidate:object};
    grant('register',registration);
    const rc=db.register(registration);
    lines.push({line,rc,key:object.key});
   }
   const decide=(item,kind)=>{
    const decision={...item,kind,reason:'simulation'};
    grant(kind,decision);
    db.decide(decision);
   };
   decide(lines[0],'accept');
   const internal={line:lines[0].line,rc:1,stage:'stable',channel:'internal',audience:'fixture'};
   const send=request=>{
    const plan=db.plan(request);
    grant('deliver',plan);
    return db.execute(request,plan);
   };
   assert.equal(send(internal).state,'verified');
   assert.equal(db.history(lines[1].line).length,1);
   assert.equal(git('tag','--list'),'');
   decide(lines[1],'accept');
   const request={line:lines[1].line,rc:1,stage:'preview',channel:'public',audience:'public'};
   const partial=send(request);
   assert.equal(partial.state,'partial');
   db.close();
   db=desk(journal,host);
   assert.equal(db.readback(request).state,'partial');
   const resumed=send(request);
   assert.equal(resumed.state,'verified');
   const stable={...request,stage:'stable'};
   assert.equal(send(stable).state,'verified');
   assert(db.readback(stable).recommended);
   const asset=db.plan(stable).steps.find(s=>s.kind==='asset');
   writeFileSync(file(asset),'synthetic mismatch');
   assert.equal(db.readback(stable).state,'conflict');
   assert.equal(db.readback(stable).recommended,false);
   decide(lines[1],'withdraw');
   assert(!db.readback(stable).recommended);
   return {simulation:true,commit,lines,writes,partial,resumed,tags:git('tag','--list').split('\n'),
    events:lines.map(item=>db.history(item.line))};
  }finally{db.close();}
 }finally{rmSync(root,{recursive:true,force:true});}
}
