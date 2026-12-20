import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHook} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {RootCommandError} from '../../src/server/root-commands.ts';
import {createSemanticIndex} from '../../src/server/semantic-index.ts';

const python=process.env.AURORA_SEMANTICA_PYTHON;
async function setup(t:TestContext){
 const dir=mkdtempSync(join(tmpdir(),'aurora-b06-')),store=openWorkspaceStore(dir),w=store.workspace.id;
 const actor='local-b06',k=store.forActor({kind:'local',id:actor,name:'本机'}).knowledge,id=randomUUID();
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const {version}=await k.confirm({workspaceId:w,operationId:randomUUID(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'复购口径',body:'限定资料'},reason:''});
 const status={workspaceId:w,action:'status',target:{id,version:1,fingerprint:version.fingerprint}};
 const build={workspaceId:w,action:'rebuild',query:{q:'复购口径'}};
 return {k,options:{dir,w,actor,python,knowledge:k},status,build,cache:()=>readdirSync(dir).filter(s=>s.startsWith('semantic-'))};
}
test('B06 a closed offline lookup cannot return even a declaration status',async t=>{
 const {options,status}=await setup(t),index=createSemanticIndex({...options,python:undefined});
 const pending=assert.rejects(index.run(status),{code:'ABORTED'});
 await index.close();await pending;
});
test('B06 matching fingerprint alone cannot substitute a foreign workspace, object or version',async t=>{
 const {options,status,k}=await setup(t);
 for(const mismatch of [{workspaceId:randomUUID()},{id:randomUUID()},{version:2}]){
  const index=createSemanticIndex({...options,python:undefined,knowledge:{...k,version(...args){
   const detail=k.version(...args);return {...detail,version:{...detail.version,...mismatch}};
  }}});
  try{await assert.rejects(index.run(status),{code:'REVISION_CONFLICT'});}finally{await index.close();}
 }
});
test('B06 loss of read permission before dispatch sends nothing to a worker',async t=>{
 const {options,k,build,cache}=await setup(t);
 let permitted=true,starts=0;
 const index=createSemanticIndex({...options,python:join(options.dir,'missing'),knowledge:{...k,version(...args){
  if(!permitted)throw new RootCommandError('FORBIDDEN');
  return k.version(...args);
 }}});
 const hook=createHook({init(_,type){if(type==='PROCESSWRAP')starts++;}}).enable();
 try{
  const result=index.run(build);permitted=false;
  await assert.rejects(result,{code:'FORBIDDEN'});
  assert.equal(starts,0);assert.deepEqual(cache(),[]);
 }finally{hook.disable();await index.close();}
});
test('B06 invalidate the mount during a native job and deny reuse of its old cache',{skip:!python},async t=>{
 const {options,build,cache}=await setup(t);
 let current=true;
 const index=createSemanticIndex({...options,current:()=>current});
 try{
  assert.equal((await index.run(build)).state,'ready');
  const [file]=cache();assert.ok(file);
  const {readFileSync}=await import('node:fs'),path=join(options.dir,file),before=readFileSync(path);
  const hook=createHook({init(_,type){if(type==='PROCESSWRAP')current=false;}}).enable();
  try{await assert.rejects(index.run(build),{code:'FORBIDDEN'});}finally{hook.disable();}
  assert.equal(current,false);
  await assert.rejects(index.run({...build,action:'search'}),{code:'FORBIDDEN'});
  assert.deepEqual(readFileSync(path),before);
  const other=createSemanticIndex({...options,actor:'other'});
  try{assert.equal((await other.run({...build,action:'search'})).state,'missing');}finally{await other.close();}
 }finally{await index.close();}
 assert.equal(index.connected,false);
});
