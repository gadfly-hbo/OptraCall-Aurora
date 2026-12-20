// Evaluated with a clean HOME in a directory containing only the WB-A distribution.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire,registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [root,stage,prior]=process.argv.slice(1);
const require=createRequire(import.meta.url);
for(const org of ['@earendil-works','@mariozechner']){
 for(const name of ['pi-coding-agent','pi-agent-core','pi-ai','pi-tui']){
  const pkg=org+'/'+name;
  assert.throws(()=>require.resolve(pkg),{code:'MODULE_NOT_FOUND'});
  assert.throws(()=>import.meta.resolve(pkg),{code:'ERR_MODULE_NOT_FOUND'});
 }
}
const entry=pathToFileURL(resolve('dist/server/workbuddy.mjs')).href;
registerHooks({resolve(specifier,ctx,next){
 const result=next(specifier,ctx);
 if(result.url!==entry)assert.match(result.url,/^node:(?!child_process$|net$|https?$|tls$)/);
 return result;
}});
const {openWorkBuddy,emptyKnowledgeSnapshot}=await import(entry);
if(stage==='busy'){
 assert.throws(()=>openWorkBuddy(root),/locked|busy/i);
}else{
 const host=openWorkBuddy(root),workspaceId=host.workspace.id;
 const op=()=>({workspaceId,operationId:randomUUID()});
 const input=prior?JSON.parse(prior):{
  task:{...op(),name:'门店客流调研'},
  knowledge:{...op(),id:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,
   snapshot:{...emptyKnowledgeSnapshot(),name:'调研口径',body:'按时间段记录过店客流。'},reason:''}
 };
 assert.equal(workspaceId,input.task.workspaceId);
 if(stage==='create'){
  const task=host.createTask(input.task);
  assert.equal(task.name,input.task.name);
  assert.equal(task.caseId,null);
  input.taskId=task.id;
  const write=host.confirmKnowledge(input.knowledge);
  const end=host.close();
  assert.throws(()=>host.createTask({...input.task,...op()}),/closed/i);
  assert.throws(()=>openWorkBuddy(root),/locked|busy/i);
  const receipt=await write;
  assert.equal(receipt.operationId,input.knowledge.operationId);
  input.fingerprint=receipt.version.fingerprint;
  await end;
 }else{
  assert.equal(host.task(input.taskId).name,input.task.name);
  const {version}=host.knowledgeVersion(input.knowledge.id,1);
  assert.equal(version.snapshot.body,input.knowledge.snapshot.body);
  assert.equal(version.fingerprint,input.fingerprint);
  assert.equal(host.createTask(input.task).id,input.taskId);
  assert.equal((await host.confirmKnowledge(input.knowledge)).version.fingerprint,input.fingerprint);
  assert.throws(()=>host.createTask({...op(),workspaceId:randomUUID(),name:'错误空间'}));
  await host.close();
 }
 await host.close();
 assert.throws(()=>host.task(input.taskId),/closed/i);
 console.log(JSON.stringify(input));
}
