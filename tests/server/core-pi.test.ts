import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {assistantAccess} from '../../src/server/assistant-tools.ts';

const actor={kind:'local' as const,id:'synthetic:b04',name:'管理者'};
test('B04 assistant receives only the original tool and history capabilities',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-tool-scope-'));
 const store=openWorkspaceStore(dir);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const root=store.forActor(actor),access=assistantAccess(root);
 assert.deepEqual(Object.keys(access.modelSettings),['read']);
 assert.deepEqual(Object.keys(access.tasks),['update']);
 assert.deepEqual(Object.keys(access.briefs).sort(),['saveMaterialDraft','version','view']);
 assert.deepEqual(Object.keys(access.knowledge).sort(),['management','version']);
 assert.deepEqual(Object.keys(access.knowledge.management),['view']);
 for(const field of ['market','cloud','provision','acceptance','mailCollaboration','createTask','localSettings'])assert.ok(!(field in access));
 assert.equal(access.get,root.get);
 assert.equal(access.tasks.update,root.tasks.update);
});

// Run the actual TypeScript sources in a fresh process. Only copy the locked codecs
// and their production dependencies. No bundler, resolver overrides or fake SDK.
test('B04 source-only storage opens an existing workspace without Pi and preserves private records',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-no-pi-')),data=join(dir,'workspace');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const store=openWorkspaceStore(data),workspaceId=store.workspace.id;
 const original=store.forActor(actor);
 const model=original.modelSettings.save({workspaceId,actorId:actor.id,provider:'openai',model:'gpt-6-luna',route:'official',expectedRevision:0,operationId:randomUUID()});
 const route={key:'1'.repeat(64),account:'example',space:'s',grant:'test',address:'https://service.invalid'};
 const saved=original.cloud.record({workspaceId,actorId:actor.id,operationId:randomUUID(),action:'save',name:'example',target:route.key,expectedRevision:0},route,'saved');
 const thread=original.assistant.create(randomUUID(),{kind:'workspace',object:workspaceId,version:1});
 const draft=original.assistant.edit(thread.conversation,thread.revision,{input:'本机保留稿',scope:thread.scope});
 const turn=randomUUID();
 assert.ok(original.assistant.begin(thread.conversation,draft.revision,turn,model));
 const before=original.assistant.read(thread.conversation);
 assert.equal(before.input,draft.input);
 const pending=original.assistant.turns(thread.conversation);
 const access=assistantAccess(original);
 assert.equal(access.operationResult(workspaceId,model.operationId),null);
 assert.equal(access.operationResult(workspaceId,turn),null);
 const item=original.createTask({workspaceId,operationId:randomUUID(),name:'原任务'});
 store.close();
 const excluded=/\/(pi|local-host|assistant-index|model-settings|storage|channel-host|channel-checks|agent-mail-(?!schema)[^/]+|market-(?!schema)[^/]+|device-host|cloud\/(?!schema|provision-projection)[^/]+)(?:\.ts)?$/;
 for(const part of ['shared','server']){
  cpSync(resolve('src',part),join(dir,'src',part),{recursive:true,filter:path=>part!=='server'||!excluded.test(path)});
 }
 const contract='contracts/knowledge-delivery/0.1.0';
 cpSync(resolve(contract),join(dir,contract),{recursive:true});
 const copied=new Set<string>();
 function copy(name:string){
  if(copied.has(name))return;
  assert.doesNotMatch(name,/pi-|earendil|mariozechner/);
  copied.add(name);
  const path=resolve('node_modules',name);
  const pkg=JSON.parse(readFileSync(join(path,'package.json'),'utf8'));
  cpSync(path,join(dir,'node_modules',name),{recursive:true,filter:file=>!file.endsWith('/node_modules')});
  for(const dep of Object.keys(pkg.dependencies??{}))copy(dep);
 }
 // Receipt checks need the same Markdown lexer in an isolated source tree.
 for(const name of ['ajv','ajv-formats','yaml','yauzl','marked','marked-cjk-friendly'])copy(name);
 writeFileSync(join(dir,'package.json'),'{"type":"module"}');
 const script=resolve('tests/server/fixtures/no-pi.mjs');
 cpSync(script,join(dir,'check.mjs'));
 const child=spawnSync(process.execPath,['--no-global-search-paths','check.mjs',JSON.stringify({actor,workspaceId,id:item.id,privateOps:[model.operationId,turn,saved.operationId]})],{
  cwd:dir,env:{HOME:dir,TMPDIR:dir},encoding:'utf8',timeout:30000,
 });
 assert.equal(child.status,0,child.stderr||String(child.error));
 const result=JSON.parse(child.stdout);
 console.log('B04 isolated runtime',child.stdout.trim());
 const reopened=openWorkspaceStore(data);
 try{
  const root=reopened.forActor(actor);
  assert.equal(root.knowledge.version(workspaceId,result.knowledge,1).version.snapshot.body,'手工确认');
  assert.equal(root.get('task',workspaceId,result.task).name,'无模型任务');
  assert.deepEqual(root.modelSettings.read(),model);
  assert.deepEqual(root.cloud.current(),saved);
  assert.deepEqual(root.operationResult(workspaceId,model.operationId),model);
  assert.deepEqual(root.assistant.read(thread.conversation),before);
  assert.deepEqual(root.assistant.turns(thread.conversation),pending);
 }finally{reopened.close();}
});
