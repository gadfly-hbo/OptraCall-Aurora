import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createManagementClient, ManagementClientError } from '../../src/client/management-api.ts';

const workspaceId = '00000000-0000-4000-8000-000000000001', caseId = '00000000-0000-4000-8000-000000000002', projectId = '00000000-0000-4000-8000-000000000003';
const actor = { kind: 'local', id: 'synthetic', name: '合成操作者' };
const base = { workspaceId, code: 'C-000001', name: '合成Case', creator: actor, owner: null, revision: 1, round: 1, createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z' };
const caseItem = { ...base, kind: 'case', id: caseId, status: 'active', background: '', expectedOutcome: '', priority: 'normal' };
const projectItem = { ...base, kind: 'project', id: projectId, caseId, status: 'active', scope: '', expectedDelivery: '', dueDate: null };
const counts = { total: 0, done: 0, review: 0, unfinished: 0 };
const detail = () => ({ contract: 'aurora.detail/1', item: projectItem, parent: caseItem, projects: [projectItem], taskSummary: counts, events: [], closures: [] });

test('management client rejects misleading event actor, parent/Case assignment and invalid metadata before rendering', async () => {
  const candidates = [
    { ...detail(), events: [{ id: caseId, workspaceId, kind: 'project', subjectId: projectId, caseId, revision: 1, action: 'created', changes: {}, occurredAt: base.createdAt, actor: null }] },
    { ...detail(), parent: { ...caseItem, id: projectId } },
    { ...detail(), item: { ...projectItem, dueDate: '2026-02-31' } },
    { ...detail(), events: [{ id: caseId, workspaceId, kind: 'project', subjectId: projectId, caseId, revision: 1, action: 'updated', changes: { name: null }, occurredAt: base.createdAt, actor }] },
    { ...detail(), closures: [{ id: caseId, workspaceId, kind: 'project', rootId: projectId, round: 1, revision: 2, outcome: 'completed', reason: '合成依据', actor, occurredAt: base.createdAt, snapshot: { unfinishedTasks: 'unknown' }, reopen: null }] },
  ];
  for (const value of candidates) {
    const client = createManagementClient(async () => Response.json(value));
    await assert.rejects(client.detail('project', projectId), error => error instanceof ManagementClientError && error.code === 'INVALID_RESPONSE');
  }
});

test('management client marks a lost write response UNKNOWN and checks the original operation without automatic duplicate writes', async () => {
  const calls: { path: string; method: string | undefined }[] = [];
  const client = createManagementClient(async (path, options) => {
    calls.push({ path: String(path), method: options?.method });
    if (calls.length === 1) throw new Error('private transport detail');
    return Response.json({ contract: 'aurora.operation/1', state: 'committed', item: caseItem });
  });
  const payload = Object.freeze({ operationId: caseId, workspaceId, name: '合成Case' });
  await assert.rejects(client.write('/api/cases', payload), { code: 'OUTCOME_UNKNOWN' });
  assert.equal(calls.length, 1);
  assert.equal((await client.resolve('/api/cases', payload)).item.id, caseId);
  assert.deepEqual(calls.map(call => call.method), ['POST', 'GET']);
});

test('management client never turns an arbitrary server error field into its public error code/message', async () => {
  const client = createManagementClient(async () => Response.json({ error: { code: 'private upstream secret', message: 'private body' } }, { status: 403 }));
  await assert.rejects(client.write('/api/cases', { operationId: caseId }), (error: unknown) => error instanceof ManagementClientError && error.code === 'HTTP_ERROR' && !error.message.includes('private'));
});

test('PC03 client: Project versions/history/receipts enforce workspace, Project, Case, record and kind identity', async()=>{
  const recordId='00000000-0000-4000-8000-000000000004',operationId='00000000-0000-4000-8000-000000000005';
  const r={id:recordId,workspaceId,projectId,caseId,kind:'milestone',version:1,round:1,name:'节点',dueDate:null,content:'原文',state:'pending',action:'create_node',actor,recordedAt:base.createdAt,reason:null,refs:[]};
  const view={contract:'aurora.project-records/1',item:projectItem,milestones:[r],agreement:null};let value:unknown=view;
  const client=createManagementClient(async()=>Response.json(value));assert.equal((await client.projectRecords(workspaceId,projectId)).milestones.length,1);
  for(const bad of [{...view,milestones:[{...r,workspaceId:caseId}]},{...view,milestones:[{...r,caseId:projectId}]},{...view,milestones:[{...r,projectId:caseId}]},{...view,milestones:[{...r,dueDate:'2026-02-30'}]},{...view,milestones:[r,r]}]){
    value=bad;await assert.rejects(client.projectRecords(workspaceId,projectId),{code:'INVALID_RESPONSE'});
  }
  value={contract:'aurora.project-record-history/1',item:projectItem,versions:[{...r,id:projectId}]};await assert.rejects(client.projectHistory(workspaceId,projectId,recordId),{code:'INVALID_RESPONSE'});
  const payload={operationId,action:'complete_node',recordId};value={contract:'aurora.project-record-mutation/1',operationId,workspaceId,projectId,item:projectItem,record:{...r,id:projectId}};
  await assert.rejects(client.writeProjectRecord(workspaceId,projectId,payload),{code:'OUTCOME_UNKNOWN'});
});
test('PC03 client: unknown original queries before unchanged retry; unavailable original never becomes absence',async()=>{
  const operationId='00000000-0000-4000-8000-000000000005',payload=Object.freeze({workspaceId,operationId,action:'create_node',name:'保留原输入'}),calls:{method:string|undefined;body:unknown}[]=[];
  const client=createManagementClient(async(_,options)=>{calls.push({method:options?.method,body:options?.body});if(options?.method==='GET')return Response.json({contract:'aurora.operation/1',state:'not_found',item:null});return Response.json({error:{code:'REVISION_CONFLICT'}},{status:409});});
  await assert.rejects(client.resolveProjectRecord(workspaceId,projectId,payload),(error:unknown)=>error instanceof ManagementClientError&&error.code==='PROJECT_RETIRED'&&error.knownUnapplied===true);
  assert.deepEqual(calls.map(c=>c.method),['GET']);assert.deepEqual(payload.name,'保留原输入');
  const unavailable=createManagementClient(async()=>{throw new Error('private unavailable');});await assert.rejects(unavailable.resolveProjectRecord(workspaceId,projectId,payload),(error:unknown)=>error instanceof ManagementClientError&&error.knownUnapplied!==true);
});
test('GG10 root recovery distinguishes unreadable original from a checked-absent command rejected atomically; only the latter is known unapplied',async()=>{const payload={workspaceId,operationId:'00000000-0000-4000-8000-000000000009',name:'原Case请求'};let posts=0;const blocked=createManagementClient(async(_url,options)=>{if(options?.method==='POST')posts++;return new Response(JSON.stringify({contract:'aurora.error/1',error:{code:'STORAGE_UNKNOWN'}}),{status:503});});await assert.rejects(()=>blocked.resolve('/api/cases',payload),(e:unknown)=>e instanceof ManagementClientError&&e.knownUnapplied!==true);assert.equal(posts,0);const rejected=createManagementClient(async(_url,options)=>{if(options?.method==='POST'){posts++;return new Response(JSON.stringify({contract:'aurora.error/1',error:{code:'REVISION_CONFLICT'}}),{status:409});}return new Response(JSON.stringify({contract:'aurora.operation/1',state:'not_found',item:null}));});await assert.rejects(()=>rejected.resolve('/api/cases',payload),(e:unknown)=>e instanceof ManagementClientError&&e.code==='REVISION_CONFLICT'&&e.knownUnapplied===true);assert.equal(posts,1);});
