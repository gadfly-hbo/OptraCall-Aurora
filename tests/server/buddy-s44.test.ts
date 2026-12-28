import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startLocalHost} from '../../src/server/local-host.ts';

import {linkCall} from '../../src/server/link-channel.ts';
import {linkActions} from '../../src/shared/personal-link.ts';

import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
for(const revise of [false,true])test('F21 handoff V2 '+(revise?'old brief cannot offer refinement':'to method V3, scoped reuse and legacy clients'),async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'s44-'))),options={dataDir:join(dir,'work'),linkDir:join(dir,'.aurora-link'),port:0};
 const host=await startLocalHost(options);
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true})});
 const w=host.workspace.id,base=()=>({workspaceId:w,operationId:randomUUID()});
 const r=host.management,c=r.createCase({...base(),name:'采购'});
 const id=r.createTask({...base(),caseId:c.id,name:'报价',initialBrief:{body:'比较',references:[],providedBy:''}}).id,key=randomUUID();
 const owner=async(a:object)=>await (await fetch(host.origin+'/api/personal-link',{method:'POST',headers:{origin:host.origin,'content-type':'application/json','x-aurora-link':'1'},body:JSON.stringify(a)})).json() as any;
 let epoch='';
 const call=async(a:object)=>await linkCall(options.linkDir,{protocol:1,install:key,client:key,session:key,key,epoch,capabilities:[...linkActions,'take','submit','methodUse'],...a}) as any;
 const asset=randomUUID();
 for(const n of [0,1])await r.knowledge.confirm({...base(),id:asset,expectedRevision:n,expectedVersion:n,baseVersion:n,reason:'更新',snapshot:{...emptyKnowledgeSnapshot(),name:'报价法',category:'方法知识',summary:'运费'+n,body:'方法'+n}});
 const scope={kind:'case',id:c.id,methods:[{id:asset,version:2}],recipient:'buddy@agent.example',createInCase:true};
 const {request}=await call({op:'request'});
 assert.ok((await owner({op:'approve',request,scope})).ok);
 const open=async()=>{const x=await call({op:'open'});epoch=x.epoch;return x};
 const {agent}=await open();
 const read=async(task=id)=>call({op:'read',id:task});
 assert.equal((await call({op:'attach',id,operation:randomUUID(),revision:0,method:asset,version:2})).state,'committed');

 const v=r.collaboration.view(w,id);
 const h=await r.collaboration.prepare({...base(),id,expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:scope.recipient,visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 await r.collaboration.fact({...base(),id,handoffId:h.handoff!.id,expectedRevision:h.item.revision,expectedCollaborationRevision:h.revision,kind:'sent',evidence:'合成已发送',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const round=async()=>(await read()).round;
 const take={op:'take',id,...(await round()).guard,operation:randomUUID()};
 assert.equal((await call(take)).state,'committed');
 for(const version of [1,2]){
  const report={op:'submit',id,...(await round()).guard,operation:randomUUID(),body:version===1?'含运费但缺安装费，暂选甲。':'核算安装费后乙便宜一百六十元。'};
  assert.equal((await call(report)).state,'committed');
  assert.equal((await call(report)).state,'committed');
  const current=await round();
  assert.equal(current.delivery,version);
  assert.equal(current.reviewId,undefined);
  const next=r.collaboration.view(w,id);
  await r.acceptance.write({...base(),taskId:id,deliveryId:current.record,version,expectedRevision:next.item.revision,expectedCollaborationRevision:next.revision,decision:version===1?'supplement':'accepted',note:version===1?'请补安装费':'',completeTask:!revise&&version===2,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
  if(version===1)assert.equal((await round()).reviewId,undefined);
 }
 const ds=r.deliveries.list(w,id).deliveries;
 assert.equal(ds.length,2);
 const deliveryId=ds[0]!.id;
 assert.ok(ds.every(d=>d.id===deliveryId&&d.handoffId===h.handoff!.id));
 const reviewId=r.acceptance.view(w,id,deliveryId,2).current!.id;
 assert.equal((await round()).reviewId,reviewId);
 assert.equal((await call({op:'read',id,capabilities:[...linkActions,'take','submit']})).round.reviewId,undefined);
 const source={id,deliveryId,version:2,reviewId};
 const prior=(await read()).refs[0];
 const publish={op:'publishMethod',operation:randomUUID(),...source,prior:prior.fingerprint,method:asset,name:'报价法',body:'加上安装费再比较',scope:'设备采购',checked:true};
 assert.ok((await owner({...publish,version:1})).error);
 assert.ok((await call(publish)).error);
 assert.equal((await r.deliveries.detail(w,id,deliveryId,2)).linkedSubmission,true);
 if(revise){
  const brief=r.briefs.view(w,id);
  const draft=r.briefs.saveDraft({...base(),id,expectedDraftRevision:0,baseVersion:1,baseTaskRevision:brief.item.revision,body:'新要求',references:[],reason:'改范围',providedBy:''});
  r.briefs.save({...base(),id,expectedRevision:draft.item.revision,expectedVersion:1,draftRevision:draft.draft!.revision});
  assert.equal((await r.deliveries.detail(w,id,deliveryId,2)).linkedSubmission,undefined);
  assert.ok((await owner(publish)).error);
  return;
 }
 assert.ok((await owner({...publish,reviewId:randomUUID()})).error);
 assert.ok((await owner({...publish,checked:false})).error);
 const receipt=await owner(publish);
 assert.equal(receipt.version,3,JSON.stringify(receipt));
 assert.deepEqual(await owner(publish),receipt);
 assert.ok((await owner({...publish,body:'改写'})).error);
 assert.equal((await call({op:'methods',id})).methods.length,0);
 assert.deepEqual((await call({op:'methods',id})).historical.map((m:{version:number})=>m.version),[2]);
 const share={op:'shareMethod',agent,epoch,caseId:c.id,method:asset,version:3,fingerprint:receipt.fingerprint};
 assert.ok((await owner({...share,epoch:randomUUID()})).error);
 assert.ok((await owner(share)).ok);
 await open();
 assert.equal((await owner({op:'read',id})).refs[0].version,2);
 const reuse={op:'reuseMethod',operation:randomUUID(),attach:randomUUID(),caseId:c.id,revision:r.get('case',w,c.id).revision,method:asset,version:3,fingerprint:receipt.fingerprint,name:'三店',body:'对比报价'};
 const result=await owner(reuse);

 assert.equal(result.state,'committed');
 assert.equal((await read(result.id)).refs[0].version,3);
 assert.equal((await read()).refs[0].version,2);
});
