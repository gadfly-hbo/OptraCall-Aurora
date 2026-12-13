import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {startLocalHost} from '../../src/server/local-host.ts';

test('PI0 real Host saves an exact route, dispatches only once, validates, cancels, separates revisions and redacts errors',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-pi-')));
 const secret=randomUUID(),path=join(dir,'credential');writeFileSync(path,secret,{mode:0o600});
 const requests:Record<string,unknown>[]=[];
 let mode=200,authorized=false,started=()=>{};
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const part of req)parts.push(part);
  authorized=req.headers.authorization==='Bearer '+secret&&req.url==='/v1/chat/completions';
  requests.push(JSON.parse(Buffer.concat(parts).toString()));started();
  if(!mode)return;
  if(mode!==200){res.writeHead(mode,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:'detail '+secret}}));return;}
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  for(const [delta,finish_reason] of [[{role:'assistant',content:'OK'},null],[{},'stop']])res.write('data: '+JSON.stringify({id:'msg',object:'chat.completion.chunk',model:'demo',choices:[{index:0,delta,finish_reason}]})+'\n\n');
  res.end('data: [DONE]\n\n');
 });
 await new Promise<void>(resolve=>provider.listen(0,'127.0.0.1',resolve));
 const address=provider.address();assert(address&&typeof address!=='string');
 const url='http://127.0.0.1:'+address.port+'/v1';
 const dataDir=join(dir,'data');
 const open=()=>startLocalHost({dataDir,port:0,modelEnvironment:{AURORA_COMPATIBLE_BASE_URL:url,AURORA_COMPATIBLE_MODEL:'demo',AURORA_COMPATIBLE_CREDENTIAL_FILE:path}});
 let h=await open();
 t.after(async()=>{await h.close();provider.closeAllConnections();provider.close();rmSync(dir,{force:true,recursive:true});});
 const endpoint='/api/workspace/model';
 async function call(action='',input?:object,status=200){
  const res=await fetch(h.origin+endpoint+action,input?{method:'POST',headers:{Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/json'},body:JSON.stringify(input)}:{});
  const text=await res.text();assert(!text.includes(secret)&&!text.includes(dir));
  assert.equal(res.status,status,text.slice(0,100));return JSON.parse(text);
 }
 const view=await call();assert.equal(view.saved,null);
 const compatible=view.routes.find((x:{baseUrl:string})=>x.baseUrl===url);
 assert(compatible.available);assert(view.routes.find((x:{provider:string})=>x.provider==='openai').models.some((m:{id:string})=>m.id==='gpt-5-mini'));
 const base={workspaceId:h.workspace.id,actorId:view.actorId,expectedRevision:0,operationId:randomUUID()};
 const save={...base,provider:compatible.provider,model:'demo',route:compatible.route};
 for(const invalid of [{baseUrl:url},{provider:'openai'},{credential:path},{model:'not-selected'}])await call('/save',{...save,...invalid},400);
 const saved=await call('/save',save);assert.equal(saved.revision,1);
 const check={...base,expectedRevision:1,operationId:randomUUID()};assert.equal(requests.length,0);
 const checked=await call('/check',check);
 assert.equal(checked.state,'verified');assert(authorized);assert.equal(requests.length,1);
 assert.equal(requests[0]?.model,'demo');assert(!JSON.stringify(requests[0]).includes(dir));assert(!JSON.stringify(requests[0]).includes('aurora-model-'));assert(!requests[0]?.tools||(requests[0]?.tools as unknown[]).length===0);
 assert.deepEqual(await call('/check',check),checked);
 assert.equal((await call()).latest.state,'verified');
 await h.close();h=await open();assert.deepEqual(await call('/save',save),saved);
 assert.deepEqual(await call('/check',check),checked);assert.equal(requests.length,1);
 for(const [code,expected] of [[401,'auth'],[404,'model'],[429,'quota'],[503,'network']] as const){
  const n:number=requests.length;mode=code;
  const result=await call('/check',{...check,operationId:randomUUID()});
  assert.equal(result.state,expected);assert.equal(requests.length,n+1);
 }
 mode=0;
 const pending={...check,operationId:randomUUID()};
 const received=new Promise<void>(resolve=>{started=resolve;});
 const run=call('/check',pending);await received;
 assert.equal((await call()).active.operationId,pending.operationId);
 await call('/check',{...pending,operationId:randomUUID()},409);
 await call('/save',{...save,expectedRevision:1,operationId:randomUUID()});
 await call('/stop',{...pending,operationId:randomUUID()},409);
 await call('/stop',pending);assert.equal((await run).state,'cancelled');
 assert.equal((await call()).latest,null);assert.equal((await call('/attempt/'+pending.operationId)).state,'cancelled');
 assert.equal(requests.length,6);
});
