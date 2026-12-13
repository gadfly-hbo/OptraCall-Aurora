import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {createAgentSession,DefaultResourceLoader,SessionManager,ModelRuntime,SettingsManager,VERSION} from '@earendil-works/pi-coding-agent';

test('PI0 SDK qualification: synthetic streaming provider, no MCP or native shell loadout, compression and native recovery',async t=>{
 assert.equal(VERSION,'1.10.0');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-qualification-')));
 const calls:string[]=[];
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const part of req)parts.push(part);calls.push(Buffer.concat(parts).toString());
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  for(const [delta,finish_reason] of [[{role:'assistant',content:'synthetic-summary'},null],[{},'stop']])
   res.write('data: '+JSON.stringify({id:'summary',object:'chat.completion.chunk',model:'sample',choices:[{index:0,delta,finish_reason}]})+'\n\n');
  res.end('data: [DONE]\n\n');
 });
 await new Promise<void>(resolve=>provider.listen(0,'127.0.0.1',resolve));
 t.after(()=>{provider.closeAllConnections();provider.close();rmSync(dir,{recursive:true,force:true});});
 const address=provider.address();assert(address&&typeof address!=='string');
 const baseUrl='http://127.0.0.1:'+address.port+'/v1';
 writeFileSync(join(dir,'mcp.json'),JSON.stringify({mcpServers:{synthetic:{url:baseUrl+'/mcp'}}}));
 const modelRuntime=await ModelRuntime.create({authPath:join(dir,'auth.json'),modelsStorePath:join(dir,'models'),modelsPath:null,allowModelNetwork:false,refreshOnCreate:false});
 modelRuntime.registerProvider('synthetic',{baseUrl,api:'openai-completions',apiKey:randomUUID(),models:[{id:'sample',name:'sample',reasoning:false,input:['text'],contextWindow:32768,maxTokens:1024,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}}]});
 const settingsManager=SettingsManager.inMemory({compaction:{enabled:true,keepRecentTokens:40,reserveTokens:4096},retry:{enabled:false,provider:{maxRetries:0}},cacheWarming:'off'});
 const resourceLoader=new DefaultResourceLoader({cwd:dir,agentDir:dir,settingsManager,noContextFiles:true,noExtensions:true,noSkills:true,noThemes:true,noPromptTemplates:true,disabledBuiltinExtensions:['mcp'],systemPrompt:'synthetic'});
 await resourceLoader.reload();
 const sessionManager=SessionManager.create(dir,dir);
 const {session}=await createAgentSession({cwd:dir,agentDir:dir,modelRuntime,model:modelRuntime.getModel('synthetic','sample')!,resourceLoader,sessionManager,settingsManager,tools:[],noTools:'all'});
 t.after(()=>session.dispose());
 assert.deepEqual(session.getActiveToolNames(),[]);assert(!session.autoRetryEnabled);assert(session.autoCompactionEnabled);
 await session.prompt('sample '.repeat(260));await session.prompt('recent '.repeat(80));
 assert.equal(calls.length,2);assert.equal(session.getContextUsage()?.contextWindow,32768);
 const summary=await session.compact();assert.equal(summary.summary,'synthetic-summary');
 assert(calls.length>=3&&calls.every(s=>JSON.parse(s).model==='sample'&&!s.includes('mcp__')));
 const reopened=SessionManager.open(sessionManager.getSessionFile()!,dir,dir);
 assert(reopened.getBranch().some(x=>x.type==='compaction'&&x.summary===summary.summary));
});
