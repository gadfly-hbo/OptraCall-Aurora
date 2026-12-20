import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,readdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir,userInfo} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {startLocalHost} from '../../src/server/local-host.ts';

test('PIA host binds provider and exact receipt, native tools, original operation, stop and reopen',async t=>{
 const dataDir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-chat-'))),credential=join(dataDir,'ref'),secret=randomUUID();
 writeFileSync(credential,secret,{mode:0o600});
 const calls:string[]=[];
 function gate(){
  let resolve!:()=>void;
  const promise=new Promise<void>(r=>{resolve=r;});
  return {promise,resolve};
 }
 const arrived=gate(),release=gate(),revoking=gate();
 const asset=randomUUID();
 let ready!:()=>void;const waiting=new Promise<void>(r=>{ready=r;});
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const part of req)parts.push(part);
  calls.push(Buffer.concat(parts).toString());
  if(calls.length===5){ready();return;}
  if(calls.length===8){arrived.resolve();await release.promise;}
  if(calls.length===9){revoking.resolve();return;}
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const tool=calls.length===1||calls.length===7;
  const delta=tool?{tool_calls:[{index:0,id:'call_pi',type:'function',function:{name:'aurora_search_sources',arguments:JSON.stringify({query:calls.length===7?'knowledge:'+asset+':1':'guide:guide-concepts',offset:'0'})}}]}:{content:'回复'+calls.length};
  for(const [chunk,finish_reason] of [[{role:'assistant',...delta},null],[{},tool?'tool_calls':'stop']])
   res.write('data: '+JSON.stringify({id:'message',object:'chat.completion.chunk',model:'sample',choices:[{index:0,delta:chunk,finish_reason}]})+'\n\n');
  res.end('data: [DONE]\n\n');
 });
 await new Promise<void>(resolve=>provider.listen(0,'127.0.0.1',resolve));
 const address=provider.address();assert(address&&typeof address!=='string');
 const start=()=>startLocalHost({dataDir,port:0,modelEnvironment:{AURORA_COMPATIBLE_BASE_URL:'http://127.0.0.1:'+address.port+'/v1',AURORA_COMPATIBLE_MODEL:'sample',AURORA_COMPATIBLE_CREDENTIAL_FILE:credential}});
 let host=await start();
 t.after(async()=>{await host.close();provider.closeAllConnections();provider.close();rmSync(dataDir,{recursive:true,force:true});});
 const conversation=randomUUID(),workspaceId=host.workspace.id,actorId='local:'+userInfo().uid;
 const call=async(action:string,data:object={},status=200)=>{
  const r=await fetch(host.origin+'/api/assistant/'+action,{method:'POST',headers:{origin:host.origin,'content-type':'application/json','x-aurora-request':'1'},
   body:JSON.stringify({workspaceId,actorId,conversation,...data})});
  const result=await r.json();assert.equal(r.status,status,JSON.stringify(result).slice(0,200));return result;
 };
 const target={kind:'workspace',object:workspaceId,version:1};
 const first=await call('create',{target});
 await call('view',{actorId:'local:external'},403);
 await call('view',{sessionFile:'/tmp/x'},400);
 const edit=(input:string,revision:number)=>call('edit',{revision,input,scope:first.thread.scope});
 const input=await edit('解释产品分工',1);
 const selection=await (await fetch(host.origin+'/api/workspace/model')).json();
 const {provider:providerId,route}=selection.routes[1];
 const saved=host.management.modelSettings.save({workspaceId,operationId:randomUUID(),actorId,expectedRevision:0,model:'sample',provider:providerId,route});
 assert.equal(calls.length,0);
 const view=await call('view');
 const request={revision:input.thread.revision,operationId:randomUUID(),modelRevision:saved.revision,range:view.range};
 await call('send',{...request,range:'outdated'},409);
 for(const bypass of [{automatic:true},{execute:true},{outbound:true},{provider:'forged'}])
  await call('send',{...request,...bypass},400);
 assert.equal(calls.length,0);
 const sent=await call('send',request);
 assert.equal(sent.turns[0].state,'done',JSON.stringify([sent.turns[0].error,calls.length,sent.historyUnavailable]));
 assert.equal(sent.exchanges[0].answer,'回复2');
 assert.equal(sent.turns[0].sources[0].level,'full');
 assert.equal(sent.turns[0].sources[0].link,'/help?guide=guide-concepts&version=1.0');
 assert.equal(calls.length,2);
 assert(calls[1]!.includes('理解 Case'));
 assert(!calls.some(x=>x.includes(dataDir)||x.includes(secret)||x.includes('aurora_update_attribute')));
 await call('send',request);assert.equal(calls.length,2);
 await host.close();host=await start();
 const opened=await call('view');assert.deepEqual(opened.exchanges,sent.exchanges);
 // An intact JSONL prefix with the final assistant message missing is not resumable.
 await host.close();
 const root=join(dataDir,'pi-sessions');
 const dir=join(root,readdirSync(root)[0]!);
 const path=join(dir,readdirSync(dir)[0]!);
 const native=readFileSync(path,'utf8'),lines=native.trimEnd().split('\n');
 assert.equal(JSON.parse(lines.pop()!).message.stopReason,'stop');
 writeFileSync(path,lines.join('\n')+'\n');
 host=await start();
 const broken=await call('view');
 assert.equal(broken.historyUnavailable,true);
 assert.equal(broken.exchanges.length,0);
 const retained=await edit('暂存未发，原生记录不全',broken.thread.revision);
 await call('send',{...request,operationId:randomUUID(),revision:retained.thread.revision,range:retained.range},409);
 assert.equal(calls.length,2);
 await host.close();writeFileSync(path,native);host=await start();
 const originalFinish=host.management.assistant.finish;
 host.management.assistant.finish=()=>{throw Error('simulated crash after native commit');};
 const orphan=await edit('需要核对',retained.thread.revision);
 const orphanId=randomUUID();
 await call('send',{...request,revision:orphan.thread.revision,operationId:orphanId,range:orphan.range},503);
 host.management.assistant.finish=originalFinish;
 await host.close();host=await start();
 assert.equal((await call('view')).turns.at(-1).state,'unknown');
 const reconciled=await call('reconcile',{operationId:orphanId});
 assert.equal(reconciled.turns.at(-1).state,'done');
 assert.equal(reconciled.thread.input,'');
 assert.equal(calls.length,3);
 const second=await edit('继续解释',reconciled.thread.revision);
 const result=await call('send',{...request,revision:second.thread.revision,operationId:randomUUID(),range:second.range});
 assert(calls[2]!.includes('回复2'));
 const third=await edit('需要停止',result.thread.revision),operationId=randomUUID();
 const running=call('send',{...request,revision:third.thread.revision,operationId,range:third.range});
 await Promise.race([waiting,running.then(()=>assert.fail('unexpected early settlement'))]);
 await call('forget',{revision:third.thread.revision},409);
 await call('reconcile',{operationId},409);
 await call('stop',{operationId});
 const stopped=await running;
 assert.equal(stopped.turns.at(-1).state,'cancelled');
 assert.equal(stopped.thread.input,'需要停止');
 assert.equal(calls.length,5);
 // W1: a clean branch preserves the local audit trail but supplies no prior input or tool output.
 const redo=await edit('仅本次问题',stopped.thread.revision);
 const clean={...request,revision:redo.thread.revision,operationId:randomUUID(),range:redo.range,restart:true};
 const replay=await call('send',clean);
 assert.equal(replay.turns.at(-1).state,'done');
 assert(calls[5]!.includes('仅本次问题'));
 assert(!/回复2|解释产品分工|需要停止|理解 Case/.test(calls[5]!));
 assert.equal(replay.exchanges[0].answer,'回复2');
 await call('send',{...clean,restart:false},409);
 assert.equal(calls.length,6);
 const reduced=await call('edit',{input:'',revision:replay.thread.revision,scope:{...first.thread.scope,exclude:['guide:guide-concepts']}});
 assert(!JSON.stringify(reduced.turns).includes('理解 Case'));
 assert(!JSON.stringify(reduced.exchanges).includes('回复2'));
 assert(!JSON.stringify(reduced.exchanges).includes('回复3'));
 const personal={...target,part:'personal',record:randomUUID()};
 const resume=()=>call('create',{conversation:randomUUID(),target:personal,resume:true});
 const [a,b]=await Promise.all([resume(),resume()]);
 assert.equal(a.thread.conversation,b.thread.conversation);
 assert(!a.authorized.includes('summary'));
 const other=await call('create',{conversation:randomUUID(),target:{...personal,record:randomUUID()},resume:true});
 assert.notEqual(other.thread.conversation,b.thread.conversation);
 assert.equal(host.management.assistant.list().length,3);
 // A real SDK tool round has already sent permitted material. Withdrawal before the
 // provider answers must leave the input and receipt, never a usable late answer.
 const base={workspaceId,operationId:randomUUID()};
 await host.management.knowledge.confirm({...base,id:asset,baseVersion:0,expectedRevision:0,expectedVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'合成标题',body:'受限合成材料',source:'合成'},reason:''});
 const key='knowledge:'+asset+':1';
 const scoped=await call('edit',{input:'读取本轮附件',revision:reduced.thread.revision,scope:{...reduced.thread.scope,include:[key]}});
 const late=call('send',{...request,revision:scoped.thread.revision,operationId:randomUUID(),range:scoped.range});
 await Promise.race([arrived.promise,late.then(()=>assert.fail('tool round ended early'))]);
 assert(calls[7]!.includes('受限合成材料'));
 host.management.knowledge.management.write({workspaceId,operationId:randomUUID(),id:asset,action:'restrict',expectedRevision:1,expectedVersion:1,baseVersion:1,text:''});
 release.resolve();
 const withdrawn=await late;
 assert.equal(withdrawn.turns.at(-1).state,'failed');
 assert.equal(withdrawn.thread.input,'读取本轮附件');
 assert(!withdrawn.authorized.includes(key));
 assert(!JSON.stringify(withdrawn).includes('回复8'));
 assert(!JSON.stringify(withdrawn).includes('合成标题'));
 const op=randomUUID();
 const pending=call('send',{...request,revision:withdrawn.thread.revision,operationId:op,range:withdrawn.range});
 await Promise.race([revoking.promise,pending.then(()=>assert.fail('stopped early'))]);
 assert(!/受限合成材料|合成标题|回复8|读取本轮附件.*读取本轮附件/u.test(calls[8]!));
 await call('stop',{operationId:randomUUID()},409);
 const cut=await call('edit',{input:'保留新输入',revision:withdrawn.thread.revision,scope:first.thread.scope});
 assert.equal((await pending).turns.at(-1).state,'cancelled');
 assert.equal(cut.thread.input,'保留新输入');
 assert.equal(cut.active,null);
 assert.equal(calls.length,9);
 await call('forget',{revision:cut.thread.revision});
 await call('view',{},404);
});
