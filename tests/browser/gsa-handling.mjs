import assert from 'node:assert/strict';

// The sole simulated participant is an offline manual recipient. Use real
// task, version, receipt, delivery and acceptance commands on the isolated Host.
export async function handleActions({page,host,receipt,post,click,wait,snap,result}){
 const [a,b]=receipt.intents.map(i=>i.taskId);
 const done=async i=>{
  const daily=(await result('mail')).threads.find(t=>t.task.item.id===i.taskId).daily;
  return daily.completed.includes([i.action,receipt.operationId,i.nodeId].join(':'));
 };
 const task=id=>page.goto(host.origin+'/tasks/'+id+'#gsa');
 const field=name=>page.getByLabel(name,{exact:true});
 const close=()=>page.getByRole('dialog').waitFor({state:'hidden'});
 const get=(id,path)=>result('tasks/'+id+'/'+path);
 await page.setViewportSize({width:1440,height:960});
 await task(a);await wait('本人自做');await click('完成');
 const note='已核四组及近期触达排除范围，候选店为合成一店。实际回流待复盘。';
 await field('完成说明 / 事实').fill(note);await click('记录完成');
 await page.locator('.td-result').getByText(note).waitFor();await snap('duty-self');
 const self=await get(a,'self-completions');
 assert.equal(self.current.note,note);assert.equal(self.item.status,'done');
 assert(await done(receipt.intents[0]));assert(!await done(receipt.intents[1]));
 await task(b);
 const brief=await get(b,'brief');
 assert.equal(brief.current.body,'');assert(brief.draft.body.includes('20%'));
 await wait('先核对并保存正式说明书');await snap('duty-private');await click('继续写');
 await page.locator('[name=briefBody]').waitFor();await click('保存新版');
 await click('核对交接准备');
 const saved=await get(b,'brief');assert.equal(saved.current.version,2);
 assert.equal(saved.current.body,brief.draft.body);assert(saved.current.body.includes('审批'));
 const name=await field('拟接收人').inputValue();
 assert(name);await snap('duty-review');await click('记为已准备');
 await wait('准备已核，尚未交接 · V2');await snap('duty-prepared');
 assert(await done(receipt.intents[1]));
 const view=()=>get(b,'collaboration');
 assert.equal((await view()).handoffs.length,0);
 const route='/api/tasks/'+b+'/collaboration/';
 const entry=await post(route+'prepare',{expectedRevision:saved.item.revision,expectedCollaborationRevision:0,expectedBriefVersion:2,kind:'initial',
  predecessorId:null,recipient:name,visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:'隔离验收，未触达客户'});
 const handoff=entry.handoff;
 assert.equal(handoff.snapshot.brief.version,2);assert.equal(handoff.snapshot.brief.body,saved.current.body);
 assert.equal(handoff.recipient,name);assert.equal(handoff.snapshot.contents.length,0);
 for(const kind of ['sent','accepted','started']){
  const v=await view();
  await post(route+'facts',{expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId:handoff.id,
    kind,evidence:'隔离接收端模拟人工回执 '+kind,occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 }
 await page.reload();await wait('请按原办理记录继续');await snap('duty-sent');
 assert.equal(await page.getByRole('button',{name:'完成',exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'改分工',exact:true}).count(),0);
 assert.equal((await get(b,'self-completions')).canComplete,false);
 await page.locator('.td-reader [data-task-more]').click();await click('外发与往来');
 await click('＋ 导入已有成果');
 await field('核对依据').selectOption('handoff:'+handoff.id);
 const submit=async (title,body)=>{
  await field('交付名称').fill(title);await field('成果正文').fill(body);await click('导入并校验本地材料');await close();
  // Check the material and exact Brief displayed by the reader before evaluating it.
  const card=page.locator('.delivery-card').filter({has:page.getByText(title,{exact:true})});
  await card.getByRole('button',{name:'阅读交付与原件',exact:true}).click();
  const reader=page.locator('.delivery-reader');
  await reader.getByText(body,{exact:true}).waitFor();
  await reader.getByText('阅读冻结要求与准确资料',{exact:true}).click();
  const basis=await reader.locator('.delivery-basis').innerText();
  assert(basis.includes('说明书 v2')&&basis.includes('20%')&&basis.includes('审批'));
  await page.keyboard.press('Escape');await close();
 };
 await submit('候选分组方案','B1 至 B4 各留一成作对照，待审批，未触达。');
 await click('验收此份交付');await click('要求补充');
 await field('验收说明').fill('原要求为 20% 对照，请按四组分别补正。');await snap('duty-return');
 await page.getByRole('dialog').getByRole('button',{name:/^(仅记录补充|确认验收结论)$/}).click();await close();
 await click('登记人工传达／回复');await field('实际人工行为').selectOption('reply');
 await field('传达／回复事实与证据').fill('隔离接收端回复，按原要求补齐各组比例。');
 await click('登记实际人工行为');await close();
 // The modal closes before the collaboration and delivery projections reconcile.
 // Read the actual gap and wait for its response on screen before importing against it.
 const original=(await get(b,'deliveries')).deliveries.find(d=>d.version===1);
 assert.equal(original.review.decision,'supplement');
 const gap=await get(b,'deliveries/'+original.id+'/1/reviews');
 assert.equal(gap.communications[0].kind,'reply');assert.equal(gap.responses.length,0);
 await page.locator('.delivery-card').getByText('收到人工回复 · 隔离接收端回复，按原要求补齐各组比例。',{exact:false}).waitFor();
 await click('导入此缺口的补交');
 assert.equal(await field('核对依据').inputValue(),'handoff:'+handoff.id);
 await submit('候选分组方案补正','四组各五十人，合成样本每组十人作 20% 对照。待本人审批，未触达。');
 const latest=page.locator('.delivery-card').filter({hasText:'候选分组方案补正'});
 await latest.getByRole('button',{name:'验收此份交付',exact:true}).click();
 await page.getByRole('button',{name:'通过并完成',exact:true}).waitFor();await snap('duty-accept');
 await click('通过并完成');await close();
 const delivered=await get(b,'deliveries'),rows=delivered.deliveries;
 assert.equal(delivered.item.status,'done');assert.equal(rows.length,2);
 const v1=rows.find(x=>x.version===1),v2=rows.find(x=>x.version===2);
 assert.equal(v1.id,v2.id);assert.equal(v1.review.decision,'supplement');assert.equal(v2.review.decision,'accepted');
 assert.equal(v2.review.completeTask,true);
 for(const d of rows){assert.equal(d.handoffId,handoff.id);assert.equal(d.briefVersion,2)}
 const history=await get(b,'deliveries/'+v1.id+'/1/reviews');
 assert.equal(history.responses[0].version,2);assert.equal(history.communications[0].kind,'reply');
 await field('交付来源筛选').selectOption('all');await page.getByRole('link',{name:'阅读此缺口的补交回应 · v2'}).waitFor();
 await snap('duty-history');await page.setViewportSize({width:390,height:844});await snap('duty-mobile');
 assert.equal((await view()).handoffs.length,1);
 return {a,b,note,briefVersion:2,recipient:name,handoff:handoff.id,versions:rows.map(d=>[d.version,d.review.decision]),responses:history.responses.length};
}
