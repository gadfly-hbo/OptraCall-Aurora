import {chooseDispatch} from './dispatch-controls.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,statSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';
import {releaseScenario} from './release-scenario.mjs';

async function trial(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-ux-'));
 let host,browser;
 t.after(async()=>{try{await browser?.close();}finally{await host?.close();rmSync(dir,{recursive:true,force:true});}});
 host=await mailHost(dir);
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const page=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 page.setDefaultTimeout(12000);
 const button=name=>page.getByRole('button',{name,exact:true});
 const field=name=>page.getByLabel(name,{exact:true});
 const snap=async(name,area=page)=>{
  if(!process.env.UX_OUT)return;
  mkdirSync(process.env.UX_OUT,{recursive:true});
  await area.screenshot({path:join(process.env.UX_OUT,name+'.png'),animations:'disabled'});
 };
 const post=async(path,data)=>{
  const response=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{operationId:crypto.randomUUID(),...data}});
  assert(response.ok(),await response.text());
  return response.json();
 };
 return {page,origin:host.origin,dir,button,field,snap,post};
}

test('C05 C06 consecutive Case writes keep the acknowledged revision while reads are pending',async t=>{
 const {page,origin,button,snap}=await trial(t);
 const {c}=await releaseScenario(origin);
 await page.goto(origin+'/cases/'+c.id);
 await button('决策与反馈').click();
 await button('记录决定').click();
 const dialog=page.locator('dialog:visible');
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 // Only hold new background reads. Both write receipts are real.
 await page.route('**/api/**',async r=>{
  if(r.request().method()==='GET'&&!r.request().url().includes('materials'))await gate;
  await r.continue();
 });
 async function save(value,feedback=false){
  await dialog.locator('[name=content]').fill(value);
  if(feedback){
   await dialog.locator('[name=factAt]').fill('2026-12-13T13:00');
   await dialog.locator('[name=detail]').fill('门店回访');
  }
  const sent=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/records'));
  await button(feedback?'保存观察':'保存决定').click();
  const response=await sent;
  assert.equal(response.ok(),true,'Case write status '+response.status());
  await dialog.waitFor({state:'hidden'});
 }
 try{
  await save('回访门店甲');
  await button('记录决定').click();
  await save('回访门店乙');
  await button('记录反馈').first().click();
  await save('甲店已回访',true);
  await button('记录反馈').first().click();
  await save('乙店待回访',true);
 }finally{release();}
 await page.reload();
 await button('决策与反馈').click();
 for(const text of ['回访门店甲','回访门店乙','甲店已回访','乙店待回访'])await page.getByText(text,{exact:true}).first().waitFor();
 await snap('C05-C06');
});

async function goalTrial(t){
 const ui=await trial(t);
 const {page,post,origin}=ui;
 const {workspaceId}=await releaseScenario(origin);
 const {definition}=await post('/api/goals',{workspaceId,action:'create',name:'复购观察',purpose:'核对回访',criterion:'单独判断',
  scope:'合成门店',period:'本季度',reason:'',details:{kind:'quantitative',direction:'gte',target:18,unit:'%',owner:'',caliber:'净复购',source:'人工确认',confirmedBy:'',confirmedAt:null,sources:[]}});
 await page.goto(origin+'/goals');
 await page.locator('.goal-title').getByText(definition.name,{exact:true}).waitFor();
 return ui;
}

test('G06 ending an implicitly selected goal keeps that exact goal after it leaves the active list',async t=>{
 const {page,field,button,snap}=await goalTrial(t);
 await button('结束跟踪').click();
 await field('跟踪说明').fill('试点结束');
 await field('记录原因').fill('时间已到');
 await button('保存管理记录').click();
 await page.locator('dialog:visible').waitFor({state:'hidden'});
 await page.locator('.goal-list').getByText('复购观察',{exact:true}).waitFor({state:'hidden'});
 await button('恢复跟踪').waitFor();
 await page.reload();
 await button('恢复跟踪').waitFor();
 assert.match(await page.locator('.goal-title').innerText(),/复购观察[\s\S]+已结束/);
 await snap('G06');
 await field('筛选目标跟踪状态').selectOption('ended');
 await page.locator('.goal-list').getByText('复购观察',{exact:true}).waitFor();
 await button('恢复跟踪').click();
 await field('跟踪说明').fill('重新观察');
 await field('记录原因').fill('二次回访');
 await button('保存管理记录').click();
 await button('结束跟踪').waitFor();
 await page.reload();
 await button('结束跟踪').waitFor();
 assert.match(await page.locator('.goal-title').innerText(),/复购观察/);
});

test('G02 keeps a real zero, explains inexact observations and accepts aligned facts without a reload',async t=>{
 const {page,button,field,snap}=await goalTrial(t);
 for(const [index,n] of [0,0,17,18,19].entries()){
  await button('记录本版实绩').click();
  for(const [label,value] of Object.entries({'真实实绩数值':String(n),'观察到的事实':'回访结果'+index,'事实时间':'2026-12-'+(10+index),
   '事实适用期间':'本季度','事实适用范围':'合成门店','观察口径':index?'净复购':'净复购率'}))await field(label).fill(value);
  for(const label of ['口径可比性','观察窗成熟度'])await field(label).selectOption('confirmed');
  await button('保存管理记录').click();
  await page.locator('dialog:visible').waitFor({state:'hidden'});
  await page.locator('[data-goal-record]').getByText('回访结果'+index,{exact:true}).first().waitFor();
  const title=await page.locator('.goal-title').innerText();
  if(!index){
   assert.match(title,/尚无匹配实绩/);
   assert.match(title,/观察口径与定义不一致/);
   await snap('G02');
  }else assert(title.includes(n+' %'));
 }
 await page.reload();
 await page.locator('.goal-title').getByText('19 %',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-goal-record]').count(),5);
});

test('P05 same-origin revision identifies missing inputs and still refuses a conflicting upstream version',async t=>{
 const {page,origin,field,button,snap}=await trial(t);
 async function choose(name){
  await page.goto(origin+'/knowledge');
  await button('接收规范包').click();
  await field('选择规范知识 ZIP').setInputFiles(new URL('../fixtures/knowledge-delivery-packages/archives/'+name+'.zip',import.meta.url).pathname);
  await button('接收所选知识').click();
 }
 await choose('normal-minimal');
 const confirm=button('确认接收 1 项知识');
 await confirm.click();
 await button('打开准确知识 v1').waitFor();
 await choose('same-version-different');
 await field('规范包来路').selectOption({index:1});
 await field('第1项接收动作').selectOption('revise');
 assert(await confirm.isDisabled());
 const dialog=page.locator('.knowledge-reception-form');
 assert.match(await dialog.innerText(),/请选择待修订的准确知识版/);
 assert.match(await dialog.locator('footer').innerText(),/第1项.*准确知识版/);
 await snap('P05');
 await button('选择待修订的准确知识版').click();
 await page.locator('.knowledge-source-options input').first().check();
 await button('使用所选来源并返回').click();
 await page.getByText(/本地基准：/).first().waitFor();
 assert(await confirm.isDisabled());
 assert.match(await dialog.innerText(),/请填写本次说明/);
 await field('本次说明').fill('对照原文');
 await confirm.click();
 await page.getByText('第1项 · 冲突',{exact:true}).waitFor();
 await snap('P05-conflict');
});

async function prepare(t,draft=false){
 const ui=await trial(t);
 const {page,origin,button}=ui;
 const {task}=await releaseScenario(origin);
 await page.goto(origin+'/tasks/'+task.id);
 if(draft){
  await button('编辑正文').click();
  await page.locator('[name=briefBody]').fill('重新确认回访范围');
  await page.locator('.aw-more > summary').filter({hasText:'更多信息'}).click();await page.locator('[name=briefReason]').fill('补充依据');
  await page.getByText('编辑稿自动保留，尚未保存为新版本',{exact:true}).waitFor();
  await button('退出编辑，保留稿').click();
 }
 await button('外发与进展').click();
 await button('外发任务').click();await chooseDispatch(page,'manual');
 await page.locator('[name=handoffRecipient]').fill('合成接收人');
 if(draft)await page.locator('[name=useSavedBrief]').check();
 await page.locator('[name=requirementsConfirmed]').waitFor();
 return ui;
}

test('B01 B05 X05 a handoff between draft and save shows the way to compare without overwriting',async t=>{
 const {page,button,snap}=await prepare(t,true);
 await page.locator('[name=requirementsConfirmed]').check();
 await button('预览材料').click();await button('准备手工交接材料').click();
 await button('导出 Markdown 材料').waitFor();
 await page.keyboard.press('Escape');
 await button('任务说明书').click();
 await button('编辑正文').click();
 await page.locator('[name=briefBody]').fill('明确回访新客范围');
 await page.locator('.brief-conflict').waitFor();
 assert(await button('保存新版本').isDisabled());
 assert.match(await page.locator('.brief-save-footer').innerText(),/核对保存版/);
 await snap('B01',page.locator('.brief-save-footer'));
 const drafts=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/brief/draft'))drafts.push(r.method());});
 await button('核对保存版与草稿').click();
 // Stay in the comparison beyond the editor's 650 ms autosave debounce.
 await page.waitForTimeout(900);
 assert.deepEqual(drafts,[],'an already stale draft must stay local until reviewed');
 assert(await page.locator('details.brief-conflict[open] summary:focus').isVisible());
 await snap('B05');
 await page.reload();
 await button('编辑正文').click();
 assert.equal(await page.locator('[name=briefBody]').inputValue(),'明确回访新客范围');
 await button('核对保存版与草稿').click();
 await button('已核对，以当前基准继续我的稿件').click();
 await button('保存新版本').click();
 await page.getByRole('heading',{name:/任务说明书.*v2/}).first().waitFor();
 await page.reload();
 await page.getByText('明确回访新客范围',{exact:true}).first().waitFor();
});
test('B02 B03 T06 distinguish requirement confirmation from optional material and empty exports',async t=>{
 const {page,button,snap,dir}=await prepare(t);
 const ack=page.locator('[name=requirementsConfirmed]'),ready=button('预览材料');
 assert(await ready.isDisabled());
 assert.match(await page.locator('dialog:visible').innerText(),/请先确认已核对/);
 assert.match(await page.locator('dialog:visible footer').innerText(),/请先确认已核对/);
 assert.match(await page.locator('dialog:visible footer').innerText(),/选材可留空.*勾选「负责人已核对」/);
 await snap('T06');
 await ack.check();
 assert(await ready.isEnabled());
 const item=page.locator('[name=handoffMaterial]');
 await item.check();
 await ack.waitFor();
 assert(await ready.isDisabled());
 await item.uncheck();
 await ack.check();
 await ready.click();await button('准备手工交接材料').click();
 const download=page.waitForEvent('download');
 await button('导出 Markdown 材料').click();
 const file=join(dir,'out.md');
 await (await download).saveAs(file);
 const text=readFileSync(file,'utf8');
 assert.match(text,/本次没有选择参考资料/);
 assert.doesNotMatch(text,/首次体验口径|以首次完成登记为准/);
 await snap('B03');
});

test('T06 H05 H02 H06 open both actions despite advisory text and keep exact external UTC seconds',async t=>{
 const {page,button,snap}=await prepare(t);
 await page.locator('[name=handoffMaterial]').check();
 await page.locator('[name=requirementsConfirmed]').check();
 await button('预览材料').click();await button('准备手工交接材料').click();
 await button('导出 Markdown 材料').waitFor();
 const enter='登记手工交接与进展';
 await page.locator('dialog:visible').getByRole('button',{name:enter}).click();
 const kind=page.locator('[name=manualFactKind]');
 await kind.waitFor();
 await page.keyboard.press('Escape');
 if(await page.locator('dialog:visible').count())await page.keyboard.press('Escape');
 await button('本地管理终止').click();
 assert.equal(await kind.inputValue(),'local_terminated');
 await snap('H05');
 await page.keyboard.press('Escape');
 await button(enter).click();
 await page.locator('[name=manualFactEvidence]').fill('合成演练');
 await page.locator('[name=materialsProvided]').check();
 const time=page.locator('[name=manualFactOccurredAt]'),save=button('记录这一事实');
 await time.fill('2026-02-30T03:25:00Z');
 assert.equal(await time.getAttribute('aria-invalid'),'true');
 const writes=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/collaboration/facts'))writes.push(r.postDataJSON().occurredAt);});
 await save.click();
 await page.locator('dialog').getByText('请核对必填内容、完整日期和所选范围。当前输入已保留。',{exact:true}).waitFor();
 assert.deepEqual(writes,[]);
 assert.equal(await time.inputValue(),'2026-02-30T03:25:00Z');
 await snap('H02');
 await time.fill('2026-12-14T03:25:00Z');
 await save.click();
 await kind.waitFor({state:'hidden'});
 assert.deepEqual(writes,['2026-12-14T03:25:00.000Z']);
 await page.reload();
 await button('外发与进展').click();
 await page.getByText(/外部发生 .*11:25/).first().waitFor();
 await snap('H06');
});

test('U04 U06 explain a blank rename and the two empty filters',async t=>{
 const {page,button,origin,snap,field,post}=await trial(t);
 const {workspace}=await (await page.request.get(origin+'/api/workspace')).json();
 for(let i=1;i<=6;i++)await post('/api/tasks',{workspaceId:workspace.id,name:'独立草稿 '+i});
 await page.goto(origin+'/mail');
 await page.locator('button').filter({hasText:'本地工作空间'}).first().click();
 await field('空间名称').fill('  ');
 assert(await button('保存空间名称').isDisabled());
 assert.match(await page.locator('dialog:visible').innerText(),/空间名称不能为空/);
 await snap('U04',page.locator('dialog:visible .field').first());
 await field('空间名称').fill('合成样例');
 assert(await button('保存空间名称').isEnabled());
 await page.keyboard.press('Escape');
 await page.locator('button').filter({hasText:'全部任务'}).first().click();
 for(const [filter,rule] of [['需我处理',/本人可见的待处理/],['有交付',/已登记交付/]]){
  await button(filter).click();
  await page.getByText('当前信箱没有匹配任务',{exact:true}).waitFor();
  const list=page.locator('.mail-list-pane');
  assert.match(await list.innerText(),rule);
  await snap('U06-'+filter,list);
 }
});

test('K05 knowledge directory points to management in detail',async t=>{
 const {page,origin,snap}=await trial(t);
 await releaseScenario(origin);
 await page.goto(origin+'/knowledge');
 const note=page.locator('.knowledge-directory-note');
 assert.match(await note.innerText(),/更多管理.*归档.*停用/);
 await note.scrollIntoViewIfNeeded();
 await snap('K05');
});

test('R01 preview differentiates downloadable package bytes from stored files',async t=>{
 const {page,button,origin,dir,snap}=await trial(t);
 await releaseScenario(origin);
 await page.goto(origin+'/settings');
 await button('本地数据').click();
 const download=page.waitForEvent('download');
 await button('下载本地业务备份').click();
 const file=join(dir,'trial.aurora');
 await (await download).saveAs(file);
 await page.locator('input[type=file]').last().setInputFiles(file);
 const meta=page.locator('.backup-meta');
 assert.match(await meta.innerText(),/备份包大小/);
 assert.equal(Number((await meta.locator('dt:has-text("备份包大小") + dd').innerText()).replace(/\D/g,'')),statSync(file).size);
 assert.match(await meta.innerText(),/已存文件总字节\s*0 bytes/);
 await snap('R01',meta);
 await page.keyboard.press('Escape');
});

test('R7 T06 local termination has an explicit reason, cancel and recovery, separate from a manual response',async t=>{
 const {page,button,snap,origin}=await prepare(t);
 await page.locator('[name=requirementsConfirmed]').check();
 await button('预览材料').click();await button('准备手工交接材料').click();
 await button('导出 Markdown 材料').waitFor();
 await page.keyboard.press('Escape');
 const taskId=new URL(page.url()).pathname.split('/').at(-1);
 const facts=async()=> (await page.request.get(origin+'/api/tasks/'+taskId+'/collaboration')).json();
 const before=await facts();
 await button('本地管理终止').click();
 const kind=page.locator('[name=manualFactKind]');
 await kind.waitFor();
 const modal=page.locator('dialog:visible');
 assert.match(await modal.innerText(),/终止本地管理/);
 assert.equal(await kind.inputValue(),'local_terminated');
 assert(await kind.isDisabled());
 assert.equal(await modal.locator('[name=manualFactOccurredAt]').count(),0);
 const confirm=button('记录本地管理终止'),reason=page.getByLabel('终止理由 · 必填');
 await reason.fill('   ');assert(await confirm.isDisabled());
 await reason.fill('演练结束，保留原要求');
 await snap('R7-terminate');
 await button('取消并保稿').click();
 assert.deepEqual((await facts()).facts,before.facts);
 await page.reload();await button('本地管理终止').click();
 assert.equal(await reason.inputValue(),'演练结束，保留原要求');
 await confirm.click();
 await modal.waitFor({state:'hidden'});
 await page.reload();await button('恢复准备').waitFor();
 const ended=await facts();
 assert.equal(ended.item.status,'terminated');
 assert.equal(ended.facts.at(-1).kind,'local_terminated');
 assert.equal(ended.facts.at(-1).evidence,'演练结束，保留原要求');
 assert.equal(ended.facts.at(-1).occurredAt,null);
 assert.equal(ended.handoffs[0].state.send,'unrecorded');
 await button('恢复准备').click();
 await modal.locator('textarea').fill('仍未发出，重新准备');
 await button('恢复到待完善').click();
 await modal.waitFor({state:'hidden'});
 await page.reload();await button('终止未交接任务').waitFor();
 assert.equal((await facts()).item.status,'draft');
 await button('登记手工交接与进展').click();
 assert.equal(await kind.inputValue(),'sent');
 assert(await kind.isEnabled());
});

test('R7 T06 terminating a sent handoff does not imply external stop or allow a return to preparation',async t=>{
 const {page,button,origin}=await prepare(t);
 await page.locator('[name=requirementsConfirmed]').check();
 await button('预览材料').click();await button('准备手工交接材料').click();
 await button('导出 Markdown 材料').waitFor();
 await page.keyboard.press('Escape');
 await button('登记手工交接与进展').click();
 await page.locator('[name=manualFactEvidence]').fill('已传达（合成演练）');
 await page.locator('[name=materialsProvided]').check();
 await button('记录这一事实').click();
 const modal=page.locator('dialog:visible');
 await modal.waitFor({state:'hidden'});
 await button('本地管理终止').click();
 await page.getByLabel('终止理由 · 必填').fill('结束本机跟踪');
 assert.match(await modal.innerText(),/不代表外部已停止/);
 await button('记录本地管理终止').click();
 await modal.waitFor({state:'hidden'});
 await page.reload();
 await page.locator('.collaboration-status').getByText('已终止').first().waitFor();
 assert.equal(await button('恢复准备').count(),0);
 const taskId=new URL(page.url()).pathname.split('/').at(-1);
 const state=await (await page.request.get(origin+'/api/tasks/'+taskId+'/collaboration')).json();
 assert.equal(state.item.status,'terminated');
 assert.equal(state.handoffs[0].state.send,'sent');
 assert.deepEqual(state.facts.slice(-2).map(f=>f.kind),['sent','local_terminated']);
});
