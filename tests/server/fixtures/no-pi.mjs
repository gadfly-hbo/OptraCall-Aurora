import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {realpathSync} from 'node:fs';
import {registerHooks,createRequire} from 'node:module';
import {join} from 'node:path';
const {actor,workspaceId,id,privateOps}=JSON.parse(process.argv[2]);
const require=createRequire(new URL('./src/server/core-storage.ts',import.meta.url));
for(const name of ['pi-coding-agent','pi-agent-core','pi-ai','pi-tui']){
 for(const org of ['@earendil-works','@mariozechner']){
  const spec=org+'/'+name;
  assert.throws(()=>require.resolve(spec),{code:'MODULE_NOT_FOUND'});
  assert.throws(()=>import.meta.resolve(spec),{code:'ERR_MODULE_NOT_FOUND'});
 }
}
// Observe Node's own resolution without changing a specifier or supplying any source.
const loaded=new Set(),packages=new Set();
registerHooks({resolve(name,context,next){
 const result=next(name,context);
 if(result.url.startsWith('node:'))return result;
 const path=realpathSync(fileURLToPath(result.url));
 assert.ok(path.startsWith(process.cwd()+'/'),path);
 const local=path.slice(process.cwd().length+1);
 assert.doesNotMatch(local,/^(src\/(client|server\/(pi|assistant-index|model-settings|local-host))\b)|@(?:earendil-works|mariozechner)\/pi-/);
 loaded.add(local);
 if(local.startsWith('node_modules/'))packages.add(local.split('/')[1]);
 return result;
}});
const {openCoreStore}=await import('./src/server/core-storage.ts');
const {emptyKnowledgeSnapshot}=await import('./src/shared/knowledge-contracts.ts');
const fresh=openCoreStore(join(process.cwd(),'empty'));
try{
 const w=fresh.workspace.id,root=fresh.forActor(actor);
 const task=root.createTask({workspaceId:w,operationId:randomUUID(),name:'空空间首办'});
 assert.equal(root.get('task',w,task.id).name,'空空间首办');
}finally{fresh.close();}
const data=join(process.cwd(),'workspace');
const op=()=>({workspaceId,operationId:randomUUID()});
let store=openCoreStore(data);
try{
 const r=store.forActor(actor);
 assert.equal(store.workspace.id,workspaceId);
 assert.equal(r.get('task',workspaceId,id).name,'原任务');
 for(const key of ['assistant','modelSettings','mailCollaboration','market','cloud','provision'])assert.ok(!(key in r));
 for(const op of privateOps)assert.throws(()=>r.operationResult(workspaceId,op),{code:'FORBIDDEN'});
 const knowledge=randomUUID();
 const request={...op(),id:knowledge,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot:{...emptyKnowledgeSnapshot(),name:'依据',body:'手工确认'},reason:''};
 const receipt=await r.knowledge.confirm(request);
 const c=r.createCase({...op(),name:'无模型事项'});
 const reference={kind:'knowledge',workspaceId,id:knowledge,version:1,fingerprint:receipt.version.fingerprint};
 const task=await r.createTaskWithMaterials({...op(),caseId:c.id,name:'无模型任务',initialBrief:{body:'核对依据',references:[],providedBy:'',materials:[{reference,range:{kind:'full'}}]}});
 store.close();
 store=openCoreStore(data);
 const next=store.forActor(actor);
 assert.deepEqual(next.briefs.version(workspaceId,task.id,1).version.materials[0].reference,reference);
 assert.deepEqual(await next.knowledge.confirm(request),receipt);
 assert.equal(next.knowledge.history(workspaceId,knowledge).versions.length,1);
 console.log(JSON.stringify({task:task.id,knowledge,unresolved:8,reopened:true,loaded:loaded.size,packages:[...packages].sort()}));
}finally{store.close();}
