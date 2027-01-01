import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {collectSources} from '../../src/server/assistant-sources.ts';
import {turnTools} from '../../src/server/assistant-tools.ts';

function fixture(t:TestContext){
 const dir=mkdtempSync(join(tmpdir(),'aurora-gsa-source-')),store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const actor={kind:'local' as const,id:'local:914',name:'本人'},w=store.workspace.id;
 const api=store.forActor(actor),base=()=>({workspaceId:w,operationId:randomUUID()});
 const c=api.createCase({...base(),name:'单店历史'});
 const home=api.assistant.create(randomUUID(),{kind:'workspace',object:w,version:1});
 const thread=api.assistant.create(randomUUID(),{kind:'case',object:c.id,version:c.revision});
 return {api,w,home,thread,base,actor};
}

test('02/04 planning tool boundary never inherits ordinary writes or accepts an unbound topic',async t=>{
 const {w,api,home,thread}=fixture(t);
 for(const source of [home,thread]){
  const scope=await collectSources(api,w,source);
  // Inject a proposed topic directly at the tool boundary. Public creation requires a bound draft.
  const planning={...source,target:{...source.target,part:'gsa' as const},input:'请帮我建立行动'};
  await assert.rejects(collectSources(api,w,planning),/INVALID_INPUT/);
  const tools=turnTools(api,w,planning,randomUUID(),scope);
  assert.deepEqual(tools.map(x=>x.name),['aurora_search_sources']);
  await assert.rejects(tools[0]!.run({query:'',offset:'0'}),/INVALID_INPUT/);
 }
});

test('02 existing scoped search distinguishes selected summary from excluded Case',async t=>{
 const {w,api,home,thread}=fixture(t),key='focus:'+thread.target.object;
 const selected={...home,scope:{...home.scope,include:[key]}};
 const scope=await collectSources(api,w,selected);
 assert.equal(scope.allowed.find(x=>x.key===key)?.level,'summary');
 const excluded=await collectSources(api,w,{...selected,scope:{...selected.scope,exclude:[key]}});
 assert(!excluded.eligible.some(x=>x.key===key));
 assert(!JSON.stringify(excluded.allowed).includes('单店历史'));
});

for(const change of ['cancel','revoke','model'])test(`17 ${change} during async expansion suppresses late search receipts`,async t=>{
 const {w,api,home:initial,base,actor}=fixture(t);
 const home=api.assistant.edit(initial.conversation,1,{input:'了解历史',scope:initial.scope});
 const save=(expectedRevision:number)=>api.modelSettings.save({...base(),actorId:actor.id,expectedRevision,model:'trial'+expectedRevision,provider:'openai',route:'official'});
 const model=save(0);
 const signal=new AbortController(),scope=await collectSources(api,w,home);
 const op=randomUUID();
 api.assistant.begin(home.conversation,home.revision,op,model,scope.digest);
 const search=turnTools(api,w,home,op,{...scope,learning:{epoch:api.assistant.policy.read().epoch,items:new Map(),changes:new Map()},async expand(){
  if(change==='cancel')signal.abort();
  else if(change==='revoke')api.assistant.policy.save(api.assistant.policy.read().revision,{type:'revoke'},'');
  else save(model.revision);
  return undefined;
 }}).find(x=>x.name==='aurora_search_sources')!;
 await assert.rejects(search.run({query:'历史',offset:'0'},signal.signal),/REVISION_CONFLICT/);
 assert.deepEqual(scope.passages,[]);
 assert(!api.assistant.policy.history().some(row=>row.operation===op));
 api.assistant.finish(home.conversation,op,'done');
});

test('02 unchanged processor can still read the selected summary via the existing tool',async t=>{
 const {w,api,home,thread,base,actor}=fixture(t);
 const key='focus:'+thread.target.object;
 const saved=api.modelSettings.save({...base(),actorId:actor.id,expectedRevision:0,model:'trial',provider:'openai',route:'official'});
 const current=api.assistant.edit(home.conversation,1,{input:'看看原案',scope:{...home.scope,include:[key]}});
 const scope=await collectSources(api,w,current),op=randomUUID();
 api.assistant.begin(current.conversation,current.revision,op,saved,scope.digest);
 const tool=turnTools(api,w,current,op,scope).find(x=>x.name==='aurora_search_sources')!;
 const result=JSON.parse(await tool.run({query:key,offset:'0'}));
 assert.equal(result.level,'summary');
 assert.equal(result.key,key);
 assert.equal(scope.passages.length,1);
 api.assistant.finish(current.conversation,op,'done');
});
