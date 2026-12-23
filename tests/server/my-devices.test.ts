import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {digest} from '../../src/server/market-protocol.ts';
import {packet,part,receive,deviceResult} from './legacy-dispatch/device-transfer.ts';
import {privateIP} from './legacy-dispatch/device-link.ts';
import {compareJobs,schedule} from '../../src/server/agent-mail-schedule.ts';

const at=Date.now();
const make=(n=60016,name='销售.csv')=>{
 const b=Buffer.alloc(n,65);
 return {name,base64:b.toString('base64'),sha256:digest(b),sizeBytes:n};
};
const spec={job:randomUUID(),workspace:randomUUID(),handoff:randomUUID(),authorizationId:randomUUID(),
 title:'分析',version:1,body:'交付按门店汇总表',tool:'qoder' as const,files:[make()],confirmedAt:at,...schedule({hours:24,runMinutes:120},at,'normal')};
test('D11 only a private device interface',()=>{
 assert.ok(privateIP('100.64.0.2'));
 for(const ip of ['100.128.1.1','0.0.0.0','127.0.0.1','100.65.0.999','10.0.0.1','localhost'])assert.ok(!privateIP(ip));
});
test('D12 exact bytes, clear scope and limits',()=>{
 for(const files of [[],[make(100000)],[make(1,'1.md')]])assert.ok(packet({...spec,files},at));
 for(const files of [[make(100001)],[make(0)],[make(2,'../a.md')],[make(2,'foo.xlsx')],[make(),make()],
  Array.from({length:5},(_,i)=>make(100000,i+'.txt')),Array.from({length:21},(_,i)=>make(1,i+'.txt'))])
  assert.throws(()=>packet({...spec,files},at));
 for(const x of [{body:''},{tool:'other'},{confirmedAt:at+1},{plan:{...spec.plan,access:'x'.repeat(200)}}])assert.throws(()=>packet({...spec,...x} as typeof spec,at));
});
test('D13 ordered durable receipt and retry',()=>{
 const raw=JSON.stringify(spec),a=part(raw,0),b=part(raw,1);
 assert.throws(()=>receive('',b));
 assert.throws(()=>receive('',{...a,bytes:'bad'}));
 const first=receive('',a);
 assert.equal(first.done,false);
 assert.equal(receive(first.raw,a).raw,first.raw);
 assert.equal(receive(first.raw,b).raw,raw);
 assert.throws(()=>receive(first.raw,part(raw.replace('分析','计算'),0)));
});
test('D14 mutual queue order and deadlines',()=>{
 assert.ok(compareJobs({...spec,plan:{...spec.plan,priority:'high'}},spec)<0);
 assert.throws(()=>packet(spec,spec.expiresAt));
});
test('D15 no opaque attachment or unfinished statement',()=>{
 assert.equal(deviceResult('【交付】\n两个门店合计销售 57 件，已按两行逐项核对。').kind,'final');
 assert.throws(()=>deviceResult('正在执行'));
 assert.throws(()=>deviceResult(JSON.stringify({contract:'aurora.delivery/1',title:'交付',summary:'验收',kind:'final',body:'成果',files:[make(10,'a.exe')]})));
});

import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startLocalHost} from '../../src/server/local-host.ts';
import {deviceTask} from './legacy-dispatch/device-task.ts';

test('D15–16 save, reopen, formal receipt, one response per supplement, no channel overlap',async t=>{
 const dataDir=mkdtempSync(join(realpathSync(tmpdir()),'direct-'));
 const start=()=>startLocalHost({dataDir,port:0,cloudEnvironment:{},modelEnvironment:{}});
 let h=await start();
 t.after(async()=>{await h.close();rmSync(dataDir,{recursive:true,force:true});});
 const w=h.workspace.id;
 const task=h.management.createTask({workspaceId:w,operationId:randomUUID(),name:'核对',initialBrief:{body:spec.body,providedBy:'',references:[]}});
 const tasks=()=>deviceTask(w,h.management,h.contents);
 const id=task.id,order={task:id,version:1,revision:task.revision,collaboration:0,tool:spec.tool,
   files:[make(10,'a.csv')],materials:[],schedule:{hours:24,runMinutes:120},confirmed:true};
 let packet:typeof spec|undefined;
 await tasks().send(order,'书房',data=>{packet=data as typeof spec;});
 const p=packet!;
 await tasks().verify(id,p);
 h.management.mailCollaboration.bindDirect(x=>x===id);
 const c=h.management.collaboration;
 await assert.rejects(c.fact({workspaceId:w,id,operationId:randomUUID(),expectedRevision:c.view(w,id).item.revision,expectedCollaborationRevision:1,
  handoffId:p.handoff,kind:'sent',evidence:'重发',materialsProvided:true,occurredAt:null,rightsDisposition:'',priorStateBasis:''}));
 for(const k of ['sent','accepted','started'] as const)await tasks().fact(id,p,k,k);
 const ops=Array.from({length:22},()=>randomUUID()),result='【交付】\n两个区域合计为四十二件，已核对。';
 await tasks().deliver(id,p,result,ops);
 await h.close();h=await start();
 await tasks().deliver(id,p,result,ops);
 const {deliveries,acceptance,collaboration}=h.management;
 assert.equal(deliveries.list(w,id).deliveries.length,1);
 const v=collaboration.view(w,id),d=deliveries.list(w,id).deliveries[0]!;
 assert.equal(v.item.status,'review');
 const rec=await acceptance.write({workspaceId:w,operationId:randomUUID(),taskId:id,deliveryId:d.id,version:1,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,
  decision:'supplement',note:'补充分区数据',completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const follow=tasks().follow(id,p,rec.gap!.id,ops[0]!,{materials:[],files:[make(5,'b.csv')],schedule:order.schedule});
 assert.notEqual(follow.authorizationId,p.authorizationId);
 const secondOps=Array.from({length:22},()=>randomUUID());
 await tasks().deliver(id,follow,'【交付】\n东区三十三件，西区九件，合计四十二件。',secondOps);
 assert.equal(deliveries.list(w,id).deliveries.length,2);
 assert.throws(()=>tasks().follow(id,p,rec.gap!.id,ops[0]!));
 const current=collaboration.view(w,id);
 const second=await acceptance.write({workspaceId:w,operationId:randomUUID(),taskId:id,deliveryId:d.id,version:2,
  expectedRevision:current.item.revision,expectedCollaborationRevision:current.revision,decision:'supplement',note:'补充占比',
  completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 const key=second.gap!.id;
 assert.equal(tasks().gap(id,p,ops[0]!),undefined);
 assert.throws(()=>tasks().follow(id,p,key,ops[0]!));
 const third=tasks().follow(id,follow,key,secondOps[0]!,{materials:['b.csv'],files:[],schedule:order.schedule});
 assert.deepEqual(third.files.map(f=>f.name),['b.csv']);
 assert.equal(third.follow?.version,2);
});

import {sameRound} from './legacy-dispatch/device-transfer.ts';
import {availableAgents} from './legacy-dispatch/device-execute.ts';

test('D11 changed login or known quota exhaustion withholds the affected tool',()=>{
 const rights={accounts:{codex:'old',qoder:'same'},machine:'vm'};
 const identity=(x:string)=>x==='codex'?'changed':'same';
 assert.deepEqual(availableAgents(rights,[],identity),['qoder']);
 assert.deepEqual(availableAgents(rights,['qoder'],identity),[]);
});
test('D13–15 cancel after receipt requires a distinct authorization, only stopped rounds may be followed',()=>{
 const follow={gap:randomUUID(),note:'补充',deliveryId:randomUUID(),version:1};
 const a={...spec,authorizationId:randomUUID(),follow},b={...a,authorizationId:randomUUID(),job:randomUUID()};
 assert.ok(sameRound(a,b,'queued'));
 assert.ok(sameRound(a,b,'finished'));
 assert.ok(sameRound(a,a,'stopped'));
 assert.ok(!sameRound(a,b,'stopped'));
 assert.ok(!sameRound(spec,a,'finished'));
 assert.ok(sameRound(spec,{...spec,job:randomUUID()},'stopped'));
});
