import assert from 'node:assert/strict';
import {test} from 'node:test';
import {channel} from 'node:diagnostics_channel';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir,userInfo} from 'node:os';
import {startLocalHost} from '../../src/server/local-host.ts';

test('A17 old execution routes are gone, even with a saved identity and a launcher wake',async t=>{
 const dataDir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-retired-')));
 const launch=()=>startLocalHost({dataDir,port:0,modelEnvironment:{},cloudEnvironment:{}});
 const first=await launch();
 const workspaceId=first.workspace.id,actor='local:'+userInfo().uid;
 const {id}=first.management.createTask({workspaceId,name:'已保存任务',operationId:randomUUID()});
 const marketCapabilities=Object.keys(first.management.market);
 await first.close();
 assert.deepEqual(marketCapabilities,['view']);
 const scope=createHash('sha256').update(JSON.stringify([workspaceId,actor,dataDir])).digest('hex');
 const address=JSON.stringify({scope,email:'test@example.org',workspace:'old'});
 writeFileSync(join(dataDir,'agent-mail-sender'),address,{mode:0o600});
 const starts:unknown[]=[],events=channel('aurora.mail.check'),observe=(m:unknown)=>starts.push(m);
 events.subscribe(observe);
 t.mock.timers.enable({apis:['setInterval']});
 const host=await launch();
 t.after(async()=>{events.unsubscribe(observe);await host.close();rmSync(dataDir,{recursive:true,force:true});});
 host.recheckAfterUpdate();
 t.mock.timers.tick(600_000);
 const send=(path:string,action:string)=>fetch(host.origin+'/api/'+path,{method:'POST',headers:{origin:host.origin,
  'content-type':'application/json','x-aurora-request':'1'},body:JSON.stringify({workspaceId,actorId:actor,operationId:randomUUID(),action})});
 for(const [path,action] of [
  ['agent-mail','save'],['agent-mail/device','enable'],['agent-mail/native','bind'],
  ['tasks/'+id+'/agent-mail','toggle'],['tasks/'+id+'/agent-mail','send'],
  ['market','check'],['market/'+id,'publish'],['my-devices','link']
 ] as const){
  const r=await send(path,action);
  assert.equal(r.status,410,path+' '+action);
 }
 assert.equal((await fetch(host.origin+'/api/tasks/'+id+'/collaboration')).status,200);
 assert.deepEqual(starts,[]);
 assert.equal(readFileSync(join(dataDir,'agent-mail-sender'),'utf8'),address);
 assert.equal(host.management.collaboration.view(workspaceId,id).handoffs.length,0);
});

test('A16 a native job holds its own task until settled, unreadable evidence never opens a route',async t=>{
 const dataDir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-retired-')));
 const host=await startLocalHost({dataDir,port:0,modelEnvironment:{},cloudEnvironment:{}});
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const workspaceId=host.workspace.id;
 const scope=createHash('sha256').update(JSON.stringify([workspaceId,'local:'+userInfo().uid,dataDir])).digest('hex');
 const file=join(dataDir,'agent-mail-native-'+scope);
 function create(){
  const task=host.management.createTask({workspaceId,operationId:randomUUID(),name:'同名',initialBrief:{body:'交付报告',references:[],providedBy:''}});
  return {workspaceId,id:task.id,operationId:randomUUID(),expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,
   kind:'initial' as const,predecessorId:null,recipient:'外部人员',visibility:'restricted' as const,publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''};
 }
 const pending=create(),free=create(),c=host.management.collaboration;
 for(const raw of ['null','{',JSON.stringify({jobs:[{task:pending.id,done:true,out:[{state:'unknown'}]}]})]){
  writeFileSync(file,raw,{mode:0o600});
  await assert.rejects(c.preview(pending),{code:'ACTIVE_EXECUTOR'});
  assert.equal(readFileSync(file,'utf8'),raw);
 }
 const held=async(id:string)=>(await (await fetch(host.origin+'/api/tasks/'+id+'/agent-mail')).json()).executionHeld;
 assert.equal(await held(free.id),false);assert.equal(await held(pending.id),true);
 await c.preview(free);
 writeFileSync(file,JSON.stringify({jobs:[{task:pending.id,done:true,out:[]}]}));
 assert.equal(await held(pending.id),false);
 await c.preview(pending);
});
