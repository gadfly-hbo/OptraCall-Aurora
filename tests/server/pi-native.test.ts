import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {appendFileSync,linkSync,mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync,readdirSync} from 'node:fs';
import {createManagementSessions} from '../../src/server/pi/management.ts';
import {hostRoutes} from '../../src/server/pi/routes.ts';
import {SessionManager} from '@earendil-works/pi-coding-agent';

test('DM20/IN03 native conversation resumes its own messages and tools, refuses another owner and corrupted files',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-native-')));
 const calls:string[]=[],secret=randomUUID(),credentialFile=join(dir,'ref');
 writeFileSync(credentialFile,secret,{mode:0o600});
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const part of req)parts.push(part);
  calls.push(Buffer.concat(parts).toString());
  if(calls.length===4){res.writeHead(401,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:'upstream private detail '+secret}}));return;}
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const tool=calls.length===1;
  const delta=tool?{tool_calls:[{index:0,id:'call_example',type:'function',function:{name:'aurora_read_context',arguments:'{}'}}]}:{content:'回复'+calls.length};
  for(const [part,finish_reason] of [[{role:'assistant',...delta},null],[{},tool?'tool_calls':'stop']])
   res.write('data: '+JSON.stringify({id:'message',object:'chat.completion.chunk',model:'sample',choices:[{index:0,delta:part,finish_reason}]})+'\n\n');
  res.end('data: [DONE]\n\n');
 });
 await new Promise<void>(resolve=>provider.listen(0,'127.0.0.1',resolve));
 const address=provider.address();assert(address&&typeof address!=='string');
 const connection=hostRoutes({AURORA_COMPATIBLE_BASE_URL:'http://127.0.0.1:'+address.port+'/v1',AURORA_COMPATIBLE_MODEL:'sample',AURORA_COMPATIBLE_CREDENTIAL_FILE:credentialFile})[1]!;
 const capture=()=>({provider:connection.provider,model:'sample',revision:1,connection,credential:connection.credential.read(connection.provider,connection.baseUrl)});
 const workspaceId=randomUUID(),actor='local:815',conversation=randomUUID(),object=randomUUID();
 const owner={conversation,kind:'task' as const,object,version:1};
 const open=(a=actor)=>createManagementSessions(dir,workspaceId,a,capture);
 const first=open();let read=0;
 const scope={systemPrompt:'仅核对合成资料。',async readContext(){read++;return '合成上下文';}};
 const token=first.bind(owner,false,scope);
 t.after(async()=>{await first.close();provider.closeAllConnections();provider.close();rmSync(dir,{recursive:true,force:true});});
 const events:string[]=[];first.port.subscribe(token,e=>events.push(e.progress.type));
 const randomUUIDForStop=randomUUID();
 const interrupted=first.port.start(token,randomUUIDForStop,'停止打开');
 await Promise.all([assert.rejects(interrupted,/CANCELLED/),first.port.stop(token,randomUUIDForStop)]);
 assert.equal(calls.length,0);
 const fresh={...owner,conversation:randomUUID()},freshRef=first.bind(fresh,false,scope);
 const second=first.port.start(freshRef,'stop','重新打开');
 await Promise.all([assert.rejects(second,/CANCELLED/),first.port.stop(freshRef,'stop')]);
 await assert.rejects(first.port.start(first.bind(fresh,true,scope),'missing','不得伪造旧历史'),/HISTORY/);
 const result=await first.port.start(token,randomUUID(),'第一次合成请求');
 assert.equal(result.text,'回复2');assert.equal(read,1);assert(events.includes('tool'));assert(events.includes('text'));
 assert.equal(calls.length,2);assert(calls[1]!.includes('合成上下文'));
 assert(!calls.some(c=>c.includes(dir)||c.includes(secret)));
 const names=JSON.parse(calls[0]!).tools.map((x:{function:{name:string}})=>x.function.name);
 assert.deepEqual(names,['aurora_read_context']);
 await first.close();
 const next=open(),other=open('local:1111');
 t.after(async()=>{await next.close();await other.close();});
 await assert.rejects(other.port.start(other.bind(owner,true,scope),randomUUID(),'错误身份'),/HISTORY/);
 await assert.rejects(next.port.start(next.bind({...owner,version:2},true,scope),randomUUID(),'错误版本'),/HISTORY/);
 await assert.rejects(next.port.start(next.bind(owner,false,scope),randomUUID(),'不覆盖'),/HISTORY/);
 assert.equal(calls.length,2);
 const again=next.bind(owner,true,scope);
 assert.equal((await next.port.start(again,randomUUID(),'第二次合成请求')).text,'回复3');
 assert(calls[2]!.includes('第一次合成请求'));assert(calls[2]!.includes('第二次合成请求'));
 const files=readdirSync(dir,{recursive:true,encoding:'utf8'}).filter(p=>p.endsWith('.jsonl'));
 assert.equal(files.length,1);
 const file=join(dir,files[0]!);
 await assert.rejects(next.port.start(again,randomUUID(),'鉴权故障'),/AUTH/);
 const original=readFileSync(file);
 assert.equal(original.includes('upstream private detail'),false);
 assert(!original.includes(secret));
 const fork=SessionManager.forkFrom(file,dir,join(dir,'fork'));
 assert.notEqual(fork.getSessionId(),conversation);
 const messages=fork.getBranch().filter(e=>e.type==='message');assert(messages.length>=6);
 fork.branch(messages[0]!.id);assert.equal(fork.getLeafId(),messages[0]!.id);
 assert.deepEqual(readFileSync(file),original);
 linkSync(file,file+'.alias');await assert.rejects(next.port.start(again,randomUUID(),'链接'),/HISTORY/);rmSync(file+'.alias');
 appendFileSync(file,'{');await assert.rejects(next.port.start(again,randomUUID(),'异常'),/HISTORY/);
 assert.deepEqual(readFileSync(file),Buffer.concat([original,Buffer.from('{')]));
 assert.equal(calls.length,4);
});

test('A02/A08 scoped native replay isolates old tools; read and forget validate the bound owner',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-native-')));
 const calls:string[]=[],credentialFile=join(dir,'test-ref');
 writeFileSync(credentialFile,randomUUID(),{mode:0o600});
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const part of req)parts.push(part);
  calls.push(Buffer.concat(parts).toString());
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  for(const [delta,finish_reason] of [[{role:'assistant',content:'自然回复'+calls.length},null],[{},'stop']])
   res.write('data: '+JSON.stringify({id:'message',object:'chat.completion.chunk',model:'sample',choices:[{index:0,delta,finish_reason}]})+'\n\n');
  res.end('data: [DONE]\n\n');
 });
 await new Promise<void>(resolve=>provider.listen(0,'127.0.0.1',resolve));
 const address=provider.address();assert(address&&typeof address!=='string');
 const connection=hostRoutes({AURORA_COMPATIBLE_BASE_URL:'http://127.0.0.1:'+address.port+'/v1',AURORA_COMPATIBLE_MODEL:'sample',AURORA_COMPATIBLE_CREDENTIAL_FILE:credentialFile})[1]!;
 const api=createManagementSessions(dir,randomUUID(),'local:815',()=>({provider:connection.provider,model:'sample',revision:1,connection,credential:connection.credential.read(connection.provider,connection.baseUrl)}));
 t.after(async()=>{await api.close();provider.closeAllConnections();provider.close();rmSync(dir,{recursive:true,force:true});});
 const identity={kind:'goal' as const,object:randomUUID(),conversation:randomUUID(),version:2};
 const first=randomUUID(),second=randomUUID();
 await api.port.start(api.bind(identity,false,{systemPrompt:'test',range:'first'}),first,'甲方未授权旧内容');
 const token=api.bind(identity,true,{systemPrompt:'test',range:'second'});
 await api.port.start(token,second,'新范围');
 assert(!calls[1]!.includes('甲方未授权旧内容'));
 assert(!calls[1]!.includes('自然回复1'));
 assert.deepEqual(await api.history(identity),[
  {operationId:first,question:'甲方未授权旧内容',answer:'自然回复1'},
  {operationId:second,question:'新范围',answer:'自然回复2'}]);
 assert.deepEqual(await api.history({...identity,version:1}),[]);
 const file=join(dir,readdirSync(dir,{recursive:true,encoding:'utf8'}).find(x=>x.endsWith('.jsonl'))!);
 linkSync(file,file+'.alias');
 assert.throws(()=>api.forget(identity),/HISTORY/);
 rmSync(file+'.alias');
 api.forget(identity);
 assert.deepEqual(await api.history(identity),[]);
 assert.equal(calls.length,2);
});

test('R5 management tools opt in to constrained sampling without relaxing argument validation',async()=>{
 const {managementTool}=await import('../../src/server/pi/sdk.ts');
 const ctx={signal:new AbortController().signal,cancel(){},requestId:randomUUID(),isCurrent:()=>true,emit(){}};
 let calls=0;
 const draft={name:'aurora_prepare_draft' as const,description:'合成稿',fields:{title:'标题',text:'正文'},
  async run(){calls++;return '已准备';}};
 const opted={...draft,preferStrictParameters:true as const};
 const tool=managementTool(opted,ctx);
 assert.equal(managementTool(draft,ctx).constrainedSampling,undefined);
 assert.deepEqual(tool.constrainedSampling,{type:'json_schema',strict:'prefer'});
 const data={title:'交接',text:'交接前清点。'};
 for(const invalid of [{...data,'':''},{...data,extra:'x'},{title:data.title},{...data,text:42}]){
  await assert.rejects(tool.execute('invalid',invalid,ctx.signal,undefined,{} as never),/参数错误/);
 }
 assert.equal(calls,0);
 await tool.execute('valid',data,ctx.signal,undefined,{} as never);
 assert.equal(calls,1);
});

test('W3 局部结果拒绝回执区分已读目标和原文范围，不能要求本人重查',async()=>{
 const {managementTool}=await import('../../src/server/pi/sdk.ts');
 const {RootCommandError}=await import('../../src/server/root-commands.ts');
 const ctx={signal:new AbortController().signal,cancel(){},requestId:randomUUID(),isCurrent:()=>true,emit(){}};
 const tool=managementTool({name:'aurora_case_insight',description:'合成反馈',
  fields:{key:'来源',kind:'用途',condition:'条件',quote:'原文',target:'问题'},
  async run(){throw new RootCommandError('INVALID_INPUT');}},ctx);
 const attempt={kind:'finding',key:'record:x',condition:'推断范围',quote:'仅有一组记录',target:'memory:insight:y'};
 await assert.rejects(tool.execute('scope',attempt,ctx.signal,undefined,{} as never),/未执行.*已读.*覆盖范围.*连续原文/);
});
