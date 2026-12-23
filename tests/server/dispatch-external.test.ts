import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {substantiveBody} from '../../src/server/delivery-body.ts';
import {deliveryDetail,deliveryReceipt} from '../../src/client/delivery-api.ts';
import type {DeliveryReceiveInput} from '../../src/shared/delivery-contracts.ts';

const actor={kind:'local' as const,id:'local:reviewer',name:'核验人'};
const url='https://github.com/example/puzzle/pull/18';
const external={url,revision:'a'.repeat(40),description:'已提交手机端拼图游戏和运行说明',evidence:'在手机上试玩通过，已核对构建和运行记录',accessible:true as const,permitted:true as const};
async function setup(t:TestContext){
 const dir=mkdtempSync(join(tmpdir(),'external-delivery-'));
 let store=openWorkspaceStore(dir);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const workspaceId=store.workspace.id,root=()=>store.forActor(actor),r=root();
 const c=r.createCase({workspaceId,operationId:randomUUID(),name:'开发'});
 const task=r.createTask({workspaceId,operationId:randomUUID(),caseId:c.id,name:'拼图游戏',initialBrief:{body:'请提交仓库 PR、准确版本、运行说明和测试证据。',references:[],providedBy:''}});
 const id=task.id,scope=()=>{const v=root().collaboration.view(workspaceId,id);return {workspaceId,id,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};};
 const h=(await r.collaboration.prepare({...scope(),expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'合作方',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''})).handoff!;
 for(const kind of ['sent','accepted'] as const)await r.collaboration.fact({...scope(),handoffId:h.id,kind,evidence:'本人核实',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const input=():DeliveryReceiveInput=>{
  const {id,...rest}=scope();
  return {...rest,taskId:id,title:'拼图游戏 v1',kind:'final',summary:'',done:'',notDone:'',evidence:'',limits:'',source:{author:'合作方',occurredAt:null},basis:{kind:'handoff',handoffId:h.id},materials:[{kind:'link',name:'PR',url,required:false}],external:{...external},replaces:null};
 };
 return {workspaceId,root,input,id,save:(bytes:Buffer)=>store.contentsForActor(actor).save({workspaceId,operationId:randomUUID(),name:'成果正文.md',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}},bytes),caseId:c.id,reopen(){store.close();store=openWorkspaceStore(dir);}};
}
test('A14 exact external revision is acceptable after reopen without inventing a local original',async t=>{
 const f=await setup(t),w=f.workspaceId;
 const input=f.input(),receipt=await f.root().deliveries.receive(input);
 const id=receipt.delivery.id;
 assert.equal(deliveryReceipt(receipt,input),true);
 const plain={...input};delete plain.external;
 assert.equal(deliveryReceipt(receipt,plain),false);
 input.external!.revision='b'.repeat(40);
 assert.equal(deliveryReceipt(receipt,input),false);
 f.reopen();
 const r=f.root(),ctx=await r.acceptance.context(w,f.id,id,1);
 assert.equal(ctx.detail.completeOriginal,false);assert.equal(ctx.detail.acceptanceBasis,'external');
 assert.equal(ctx.canAccept,true);assert.equal(ctx.canComplete,true);
 assert.equal(ctx.detail.delivery.basis.external?.revision,'a'.repeat(40));
 assert.deepEqual(ctx.detail.delivery.basis.external?.verifiedBy,actor);
 assert.equal(ctx.detail.delivery.basis.external?.verifiedAt,receipt.delivery.recordedAt);
 assert.equal(deliveryDetail(ctx.detail,w,f.id,id,1),true);
 assert.equal(deliveryDetail({...ctx.detail,completeOriginal:true},w,f.id,id,1),false);
 const done=await r.acceptance.write({workspaceId:w,operationId:randomUUID(),taskId:f.id,deliveryId:id,version:1,expectedRevision:receipt.item.revision,expectedCollaborationRevision:input.expectedCollaborationRevision,decision:'accepted',note:'',completeTask:true,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 assert.equal(done.item.status,'done');
 assert.equal(r.deliveries.caseFacts(w,f.caseId).items[0]?.deliveries?.[0]?.review?.decision,'accepted');
});
test('A14 plain links, short revisions, spoofed review identity and unverified claims never qualify',async t=>{
 const f=await setup(t);
 const plain=f.input();delete plain.external;
 await assert.rejects(f.root().deliveries.receive(plain));
 for(const extra of [{revision:'7f3b8e1'},{revision:'main'},{accessible:false},{permitted:false},{evidence:''},{description:''},
  {url:url+'/files'},{verifiedBy:actor},{verifiedAt:new Date().toISOString()}]){
  await assert.rejects(f.root().deliveries.receive({...f.input(),external:{...external,...extra}} as DeliveryReceiveInput));
 }
 await assert.rejects(f.root().deliveries.receive({...f.input(),basis:{kind:'local-assessment',briefVersion:1}}));
 assert.equal(f.root().deliveries.list(f.workspaceId,f.id).deliveries.length,0);
});
test('A14 required missing files block external acceptance and replacement keeps the old proof',async t=>{
 const f=await setup(t),r=f.root(),i=f.input();
 i.materials.push({kind:'missing',name:'测试记录.txt',required:true,expected:null});
 const first=await r.deliveries.receive(i),id=first.delivery.id;
 const ctx=await r.acceptance.context(f.workspaceId,f.id,id,1);
 assert.equal(ctx.canAccept,false);assert.equal(ctx.canComplete,false);
 assert.equal(ctx.detail.acceptanceBasis,undefined);
 const next=f.input();next.external!.revision='b'.repeat(40);next.replaces={deliveryId:id,version:1};
 const second=await r.deliveries.receive(next);
 assert.equal(second.delivery.version,2);
 assert.equal((await r.acceptance.context(f.workspaceId,f.id,id,1)).canComplete,false);
 assert.equal(r.deliveries.metadata(f.workspaceId,f.id,id,1).basis.external?.revision,external.revision);
 assert.equal(second.delivery.basis.external?.revision,next.external!.revision);
});

test('A14 notification, quote, path and bare link do not count as original deliverables, short answers can',async t=>{
 const f=await setup(t),api=f.root().deliveries;
 const receive=async(text:string)=>{
  const {external,...input}=f.input();
  const {content}=await f.save(Buffer.from(text));
  return api.receive({...input,materials:[{kind:'body',contentId:content.id,required:true}]});
 };
 for(const text of ['https://example.org/test-link','[交付链接](https://example.org/d)','已完成，请查收！','做完了','已完成任务','<https://example.org/test-link>',
  '[查看成果](https://example.org/Report_(2026)_Final)','交付物：https://example.org/demo',
  '网址：https://example.org/test-link','github.com/demo/game/pull/12','> 这是引用的旧内容','/tmp/成果.pdf','-- \nExample Team','发自我的 iPhone']){
  await assert.rejects(receive(text),{code:'INVALID_INPUT'});
 }
 assert.equal(api.list(f.workspaceId,f.id).deliveries.length,0);
 const saved=await receive('净增 7%');
 const detail=await api.detail(f.workspaceId,f.id,saved.delivery.id,1);
 assert.ok(detail.completeOriginal);assert.ok(deliveryDetail(detail,f.workspaceId,f.id,saved.delivery.id,1));
});

test('A14 address formatting and completion messages alone never qualify, actual findings do',()=>{
 for(const notice of ['做完了！','任务已经完成了，请查收。','交付地址：<https://example.org/test-link>',
  '已提交，见 https://example.org/a','PR: github.com/demo/game/pull/12','https://example.org/a\n谢谢！',
  '[查看成果](https://example.org/a)','[报告](../报告.pdf)','见附件。','路径：C:\\Work\\结果.txt',
  '已完成。\nOn Monday, Someone wrote:\n正文为引用内容','<https://example.org/test-link>','结果见链接：https://example.org/a',
  'www.example.org','example.org','127.0.0.1:8080/demo','已完成 ✅','Done!','任务做完了，详情见附件。','已完成。\n此致\n甲','项目地址：https://example.org/demo',
  '已提交PR #12','正文见附件','本次开发工作已完成。','a@example.org','报告.pdf','任务完成','[查看成果](https://example.org/Report_(2026)_Final)',
  '[查看][成果]\n\n[成果]: https://example.org/p','[交付](https://example.org/a_(b) "标题")\n> 已有结论',
  '已完成任务','已交付成果','交付物：https://example.org/demo','- [查看](https://example.org/a)','已完成全部任务']){
  assert.equal(substantiveBody(notice),false,notice);
 }
 for(const actual of ['https://example.org/r；实际用时3秒','A.同意','A. 不同意','42','-3.5%','[详见](https://a.org/a_(b)) 复测 12 项通过','净增 7%','1.2','B','已完成 8/10','可行','A 比 B 快 2 秒。https://example.org/a',
  '结论：不建议上线。\n> 请尽快回复','https://example.org/a\n复测失败 2 项'])assert.equal(substantiveBody(actual),true,actual);
});
