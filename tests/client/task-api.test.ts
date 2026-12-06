import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {test} from 'node:test';
import {openWorkspaceStore} from '../../src/server/storage.ts';import {createTaskClient} from '../../src/client/task-api.ts';import {ManagementClientError} from '../../src/client/management-api.ts';
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const error=(code:string)=>(e:unknown)=>e instanceof ManagementClientError&&e.code===code;
function fixture(t:{after(fn:()=>void):void}){const dir=mkdtempSync(join(tmpdir(),'aurora-task-client-')),store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});const c=store.forActor({kind:'local',id:'synthetic',name:'合成记录人'}),w=store.workspace.id;
 const a=c.createCase({workspaceId:w,operationId:randomUUID(),name:'合成Case'}),p=c.createProject({workspaceId:w,operationId:randomUUID(),name:'合成项目',caseId:a.id});
 const agreement=c.projectRecords.write({workspaceId:w,operationId:randomUUID(),projectId:p.id,expectedRevision:p.revision,expectedRound:1,expectedVersion:0,action:'save_agreement',content:'准确约定'}).record;
 const task=c.createTask({workspaceId:w,operationId:randomUUID(),name:'合成Task',caseId:a.id,projectId:p.id,references:[{kind:'agreement',workspaceId:w,caseId:a.id,projectId:p.id,recordId:agreement.id,version:1}]});return {w,a,p,task,detail:c.tasks.detail(w,task.id)};
}
test('TC05/07 client: actual Task envelopes validate parent, scope, exact source versions and immutable identities',async t=>{
 const {w,task,detail}=fixture(t);const api=createTaskClient(async()=>json(detail));assert.deepEqual(await api.detail(w,task.id),detail);
 const bads=[{...detail,item:{...task,workspaceId:randomUUID()}},{...detail,parent:{state:'ready',item:{...detail.parent.item,id:randomUUID()}}},{...detail,project:null},{...detail,references:[{...detail.references[0],record:{...detail.references[0]!.record,version:2}}]},{...detail,references:[{...detail.references[0],ref:{...detail.references[0]!.ref,caseId:randomUUID()}}]},{...detail,item:{...task,creator:{kind:'person',name:'不能冒充实际操作者'}}}];
 for(const bad of bads)await assert.rejects(createTaskClient(async()=>json(bad)).detail(w,task.id),error('INVALID_RESPONSE'));
 const missing={...detail,references:detail.references.map(r=>({...r,state:'unavailable',record:null,latestVersion:null,currentState:null}))};assert.equal((await createTaskClient(async()=>json(missing)).detail(w,task.id)).references[0]!.state,'unavailable');
});
test('TC07 client: UNKNOWN queries the exact operation; inaccessible is not absence and safe retry never changes input',async t=>{
 const {w,task}=fixture(t),payload={workspaceId:w,operationId:randomUUID(),expectedRevision:task.revision,name:'新名称'},path=`/api/tasks/${task.id}/update`,calls:{path:string;options:RequestInit|undefined}[]=[];
 let committed=false;const api=createTaskClient(async(url,options)=>{calls.push({path:String(url),options});if(String(url).startsWith('/api/operations/'))return json({contract:'aurora.operation/1',state:'committed',item:task});committed=true;throw Error('lost ACK');});
 await assert.rejects(api.write(path,payload),error('OUTCOME_UNKNOWN'));assert(committed);assert.deepEqual((await api.resolve(path,payload)).item,task);assert.equal(calls.filter(x=>x.options?.method==='POST').length,1);assert.equal(calls[1]!.path,`/api/operations/${payload.operationId}`);
 const unreachable=createTaskClient(async(_url,options)=>{assert.notEqual(options?.method,'POST');throw Error('offline');});await assert.rejects(unreachable.resolve(path,payload),error('NETWORK_ERROR'));
 let sequence=0;const retry=createTaskClient(async(url,options)=>{if(sequence++===0){assert(String(url).startsWith('/api/operations/'));return json({contract:'aurora.operation/1',state:'not_found',item:null});}assert.equal(String(url),path);assert.deepEqual(JSON.parse(String(options?.body)),payload);return json({contract:'aurora.error/1',error:{code:'REVISION_CONFLICT',message:'untrusted message'}},409);});
 await assert.rejects(retry.resolve(path,payload),(e:unknown)=>e instanceof ManagementClientError&&e.code==='REVISION_CONFLICT'&&e.knownUnapplied===true);
 const closedSince= createTaskClient(async(url)=>String(url).startsWith('/api/operations/')?json({contract:'aurora.operation/1',state:'not_found',item:null}):json({contract:'aurora.error/1',error:{code:'INVALID_INPUT',message:'correction reason now required'}},400));
 await assert.rejects(closedSince.resolve(path,payload),(e:unknown)=>e instanceof ManagementClientError&&e.code==='INVALID_INPUT'&&e.knownUnapplied===true);
 const noNetwork=createTaskClient(async()=>{throw Error('must not request');});assert.throws(()=>noNetwork.write('https://unrelated.example/api/tasks',payload),error('INVALID_INPUT'));
});
