import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,writeFileSync,rmSync,realpathSync,renameSync,symlinkSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {startLocalHost} from '../../src/server/local-host.ts';

test('03 newly created and terminated independent tasks migrate once, retaining user files and closed Case status',async t=>{
 const home=realpathSync(mkdtempSync(join(tmpdir(),'business-')));
 const config={dataDir:join(home,'store'),businessHome:home,port:0};
 const host=await startLocalHost(config);
 t.after(async()=>{await host.close();rmSync(home,{recursive:true,force:true})});
 const {workspace}=await (await fetch(host.origin+'/api/management')).json();
 const post=async(path:string,data:object)=>{
  const r=await fetch(host.origin+'/api/'+path,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},
   body:JSON.stringify({workspaceId:workspace.id,operationId:randomUUID(),...data})});
  const value=await r.json();assert.equal(r.ok,true,path+' '+JSON.stringify(value));return value;
 };
 const root=join(home,'Documents','Aurora',workspace.name);
 const {item:task}=await post('tasks',{name:'会员流失分析'});
 const first=join(root,'独立任务',task.name);
 assert(existsSync(join(root,'空间资料')));
 mkdirSync(join(first,'手放'));
 writeFileSync(join(first,'手放','数据.txt'),'test');
 await post('tasks',{name:task.name});
 assert.equal(readdirSync(join(root,'独立任务')).length,2);
 const {item:c}=await post('cases',{name:'复购'});
 const {item:closed}=await post('cases/'+c.id+'/close',{expectedRevision:c.revision,reason:'合成结束',outcome:'completed'});
 const {item:done}=await post('tasks/'+task.id+'/terminate',{expectedRevision:task.revision,reason:'停止'});
 const parent=join(root,'Case',c.name);
 assert(existsSync(join(parent,'Case资料')));
 // A replaced Case folder must not redirect the move.
 const kept=join(root,'Case','kept');
 renameSync(parent,kept);
 symlinkSync(home,parent);
 const {item:linked}=await post('tasks/'+task.id+'/associate',{expectedRevision:done.revision,caseId:c.id,expectedCaseRevision:closed.revision});
 assert.equal(linked.status,'terminated');
 assert(existsSync(first));assert(!existsSync(join(home,task.name)));
 rmSync(parent);renameSync(kept,parent);
 await post('tasks',{name:'恢复后触发同步'});
 assert.equal((await (await fetch(host.origin+'/api/cases/'+c.id)).json()).item.status,'closed');
 assert.equal(readFileSync(join(parent,task.name,'手放','数据.txt'),'utf8'),'test');
 assert(!existsSync(first));
});

test('07 two connections serialize local reservations, count each cache token once, retain unknowns across months',async t=>{
 const {learningBudget}=await import('../../src/server/learning-budget.ts');
 const {openLocalLedger}=await import('../../src/server/business-folders.ts');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'budget-')));
 const db=openLocalLedger(dir),other=openLocalLedger(dir);
 t.after(()=>{db.close();other.close();rmSync(dir,{recursive:true,force:true})});
 let time=new Date('2026-12-20');
 const a=learningBudget(db,'a',()=>time),b=learningBudget(other,'b',()=>time);
 assert.equal(a.status().cap,null);
 a.setCap(20000);
 const id=a.reserve(18000,20000);
 assert.throws(()=>b.reserve(3000,10000));
 const parts={input:6000,output:500,cacheRead:3000,cacheWrite:1000};
 assert(!b.settle(id,parts));assert(a.settle(id,parts));assert(!a.settle(id,parts));
 assert.equal(a.status(20000).used,10500);
 assert.equal(a.status(10000).available,0);
 const unknown=b.reserve(5000,12000);
 assert(!b.settle(unknown,{input:0,output:0,cacheRead:0,cacheWrite:0}));
 assert.equal(a.status(20000).available,4500);
 time=new Date('2027-01-05');
 assert.equal(b.status(12000).available,12000);assert.equal(b.status().prior,5000);
 assert(b.settle(unknown,parts));assert.equal(b.status().device.used,0);
});

for(const trusted of [true,false])test(!trusted?'07 compatible service without an enforced context contract receives no monthly requests':'05/07 actual Pi SDK with local synthetic provider: zero initial calls, three metered rounds, grounded note, no repeat',async t=>{
 const {createServer}=await import('node:http');
 const {setTimeout:delay}=await import('node:timers/promises');
 const home=realpathSync(mkdtempSync(join(tmpdir(),'folder-runtime-')));
 const path=join(home,'credential');
 writeFileSync(path,randomUUID(),{mode:0o600});
 let calls=0;
 const content='会员复购按首次付款日计算。';
 const key=(await import('node:crypto')).createHash('sha256').update(content).digest('hex');
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const part of req)parts.push(part);
  const data=JSON.parse(Buffer.concat(parts).toString());
  calls++;
  assert(JSON.stringify(data).includes(key));
  assert(!JSON.stringify(data).includes(home));
  if(calls>1)assert(JSON.stringify(data).includes(content));
  const tool=calls===1?'aurora_workspace_read':'aurora_workspace_note';
  const args=calls===1?{key,offset:'0',page:'1'}:{key,note:'使用首次付款日',quote:content};
  const delta=calls<=2?{role:'assistant',tool_calls:[{index:0,id:'call_'+calls,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}]}:{role:'assistant',content:'完成'};
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  for(const [d,finish_reason] of [[delta,null],[{},calls<=2?'tool_calls':'stop']]){
   res.write('data: '+JSON.stringify({id:'chunk',object:'chat.completion.chunk',model:'demo',
    choices:[{index:0,delta:d,finish_reason}],usage:{prompt_tokens:100,completion_tokens:5,total_tokens:105,prompt_tokens_details:{cached_tokens:20}}})+'\n\n');
  }
  res.end('data: [DONE]\n\n');
 });
 await new Promise<void>(resolve=>provider.listen(0,'127.0.0.1',resolve));
 const address=provider.address();assert(address&&typeof address!=='string');
 const base='http://127.0.0.1:'+address.port+'/v1';
 const host=await startLocalHost({dataDir:join(home,'data'),businessHome:home,port:0,modelEnvironment:{
  ...(trusted?{AURORA_COMPATIBLE_CONTEXT_WINDOW:'32768'}:{}),AURORA_COMPATIBLE_BASE_URL:base,AURORA_COMPATIBLE_MODEL:'demo',AURORA_COMPATIBLE_CREDENTIAL_FILE:path}});
 t.after(async()=>{await host.close();provider.closeAllConnections();provider.close();rmSync(home,{recursive:true,force:true})});
 const workspaceId=host.workspace.id;
 const post=async(path:string,extra:object)=>{
  const res=await fetch(host.origin+'/api/'+path,{method:'POST',headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},
   body:JSON.stringify({workspaceId,...extra})});
  assert.equal(res.status,path==='tasks'?201:200,path);return res.json();
 };
 const {routes,actorId}=await (await fetch(host.origin+'/api/workspace/model')).json();
 const model=routes.find((x:{baseUrl:string})=>x.baseUrl===base);
 await post('workspace/model/save',{actorId,operationId:randomUUID(),expectedRevision:0,model:'demo',provider:model.provider,route:model.route});
 const policy=await post('assistant/policy',{actorId,conversation:''});
 const folder=join(home,'Documents','Aurora',host.workspace.name,'空间资料');
 writeFileSync(join(folder,'旧资料.txt'),'旧口径');
 await post('assistant/policy-save',{actorId,conversation:'',revision:policy.revision,change:{type:'continuity',monthly:trusted?10:300000,workspace:true,requests:0,assist:false,modelRevision:1,processorKey:policy.processorKey}});
 const status=()=>post('assistant/learning-status',{actorId,conversation:''});
 for(let i=0;i<40&&!(await status()).materials?.length;i++)await delay(50);
 assert.equal((await status()).materials?.length,1);assert.equal(calls,0);
 writeFileSync(join(folder,'新报表.txt'),content);
 await post('tasks',{operationId:randomUUID(),name:'复购'});
 if(!trusted){
  for(let i=0;i<80&&!(await status()).budget.unbounded;i++)await delay(50);
  assert.equal((await status()).budget.unbounded,true);
  assert.equal(calls,0);assert.equal((await status()).materials.find((m:{key:string})=>m.key===key).status,'pending');return;
 }
 for(let i=0;i<80&&!(await status()).budget.required;i++)await delay(50);
 const stopped=await status();
 assert(stopped.budget.required>10);assert.equal(stopped.budget.held,0);assert.equal(calls,0);
 const latest=await post('assistant/policy',{actorId,conversation:''});
 await post('assistant/policy-save',{actorId,conversation:'',revision:latest.revision,change:{type:'continuity',monthly:300000,workspace:true,requests:0,assist:false,modelRevision:1,processorKey:policy.processorKey}});
 for(let i=0;i<120&&!(await status()).materials?.some((m:{note:string})=>m.note);i++)await delay(50);
 const snapshot=await status();
 assert.equal(calls,3);assert.equal(snapshot.budget.used,315);assert.equal(snapshot.budget.held,0);
 assert.equal(snapshot.budget.last.input,80);assert.equal(snapshot.budget.last.cacheRead,20);
 assert.equal(snapshot.materials.find((x:{key:string})=>x.key===key).note,'使用首次付款日');
 writeFileSync(join(folder,'副本.txt'),content);
 await post('tasks',{operationId:randomUUID(),name:'第二项'});
 await delay(250);assert.equal(calls,3);
});
