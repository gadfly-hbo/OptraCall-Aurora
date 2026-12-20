import assert from 'node:assert/strict';
import {test} from 'node:test';
import {registerHooks} from 'node:module';
import {mkdtempSync,realpathSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir,userInfo} from 'node:os';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

test('B08 pure backup and active generation reopen without resolving Pi',async t=>{
 const imports=[];
 const hook=registerHooks({resolve(name,ctx,next){
  if(name.includes('@earendil-works/')||name.includes('/pi/')){imports.push(name);throw Error('No Pi installed');}
  return next(name,ctx);
 }});
 t.after(()=>hook.deregister());
 const {openCoreStore}=await import('../../src/server/core-storage.ts');
 const {pack,unpack}=await import('../../src/server/backup-archive.ts');
 const {activate,generation}=await import('../../src/server/workspace-generation.ts');
 const {emptyKnowledgeSnapshot}=await import('../../src/shared/knowledge-contracts.ts');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'core-pure-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=openCoreStore(dir),w=store.workspace.id;
 const actor={kind:'local',id:'local:'+userInfo().uid,name:'本人'},commands=store.forActor(actor);
 const op=()=>({workspaceId:w,operationId:randomUUID()});
 const task=commands.createTask({...op(),caseId:null,name:'南京测算',initialBrief:{body:'当前依据',references:[],providedBy:''}});
 const id=randomUUID();
 const result=await commands.knowledge.confirm({...op(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'原依据',body:'确认正文'},reason:''});
 store.close();
 const db=join(dir,'aurora.sqlite'),owner={w,actor};
 const personal={contract:'aurora.personal/1',workspaceId:w,actorId:actor.id,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'};
 const data=await pack(dir,db,owner,personal);
 const file=join(dir,'complete.aurora'),token=randomUUID(),target=join(dir,'restored-'+token);
 writeFileSync(file,Buffer.concat([...data.stream()]));mkdirSync(target);
 const current=new DatabaseSync(db,{readOnly:true});
 try{await unpack(file,target,current,owner);}finally{current.close();}
 assert.equal(activate(dir,dir,token),true);
 assert.equal(generation(dir).dir,target);
 const reopened=openCoreStore(dir);
 try{
  const active=reopened.forActor(actor);
  assert.equal(active.get('task',w,task.id).name,'南京测算');
  assert.equal(active.knowledge.version(w,id,1).version.fingerprint,result.version.fingerprint);
  assert.equal(active.createCase({...op(),name:'恢复后'}).name,'恢复后');
 }finally{reopened.close();}
 assert.deepEqual(imports,[]);
});
