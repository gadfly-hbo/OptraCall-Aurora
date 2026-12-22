import {chooseDispatch} from './dispatch-controls.mjs';
import {test} from 'node:test';
import {confirmedGoalFields} from './goal-fixture.mjs';
import {deliveryVersion} from '../../src/client/delivery-api.ts';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';
import {releaseScenario} from './release-scenario.mjs';

async function trial(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-r8-'));
 let host,browser;
 t.after(async()=>{try{await browser?.close();}finally{await host?.close();rmSync(dir,{recursive:true,force:true});}});
 host=await mailHost(dir);
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const page=await browser.newPage({viewport:{width:1440,height:920},timezoneId:'Asia/Shanghai'});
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

test('BUG-012 local brief materials survive receipt, reopen, acceptance and supplement',async t=>{
 const {page,origin,button,field,snap}=await trial(t);
 const {workspaceId:w,task}=await releaseScenario(origin),root=origin+'/api/tasks/'+task.id+'/deliveries';
 const closed=()=>page.getByRole('dialog').waitFor({state:'hidden'});
 await page.goto(origin+'/tasks/'+task.id+'?tab=delivery');
 await button('＋ 导入已有成果').click();
 await field('核对依据').selectOption('local:1');
 await field('交付名称').fill('首周回访记录');
 await field('成果摘要').fill('按保存版核验原件');
 await field('成果正文').fill('已核对合成回访记录，补充首周明细。');
 await button('导入并校验本地材料').click();
 await closed();
 const rows=async()=>page.request.get(root).then(r=>r.json()).then(x=>x.deliveries);
 const list=await rows();
 assert.equal(list.length,1);
 const {delivery}=await page.request.get(root+'/'+list[0].id+'/1').then(r=>r.json());
 assert(deliveryVersion(delivery,w,task.id));
 for(const alter of [
  b=>b.brief.materials[0].reference.workspaceId=crypto.randomUUID(),
  b=>b.brief.materials.push(b.brief.materials[0]),
  b=>b.brief.materials[0].body='夹带的正文',
  b=>Object.assign(b,{kind:'handoff',handoffId:crypto.randomUUID(),adoptionFactId:crypto.randomUUID()})
 ]){
  const copy=structuredClone(delivery);alter(copy.basis);
  assert.equal(deliveryVersion(copy,w,task.id),false);
 }
 await page.reload();
 await button('查看这些成果').click();
 await button('阅读交付与原件').click();
 await page.locator('.delivery-reader').getByText('已核对合成回访记录，补充首周明细。').first().waitFor();
 await snap('delivery');
 await page.keyboard.press('Escape');
 await button('验收此份交付').click();
 await field('本份结论').selectOption('supplement');
 await field('验收说明').fill('请补齐首周回访明细');
 await button('确认验收结论').click();await closed();
 await page.reload();
 await button('查看这些成果').click();
 await button('导入此缺口的补交').click();
 assert(await field('核对依据').isDisabled());
 assert.equal(await field('核对依据').inputValue(),'local:1');
 await field('交付名称').fill('首周明细');
 await field('成果正文').fill('已补齐原明细。');
 let writes=0;
 await page.route(root,async route=>{
  if(route.request().method()!=='POST')return route.continue();
  writes++;const saved=await route.fetch();
  assert.equal(saved.status(),201);
  await route.abort('failed');
 });
 await button('导入并校验本地材料').click();
 await button('核对交付原结果').click();await closed();
 assert.equal(writes,1);
 await field('交付来源筛选').selectOption('all');
 await page.getByRole('link',{name:'阅读此缺口的补交回应 · v2',exact:true}).waitFor();
 assert.deepEqual((await rows()).map(r=>r.version).sort(),[1,2]);
});

test('BUG-011 bodyless local version is visibly unavailable before submission',async t=>{
 const {page,origin,button,field,snap}=await trial(t);
 const {solo}=await releaseScenario(origin);
 await page.goto(origin+'/tasks/'+solo.id+'?tab=delivery');await button('＋ 导入已有成果').click();
 const blank=field('核对依据').locator('option[value="local:1"]');
 await blank.waitFor({state:'attached'});
 assert.match(await blank.innerText(),/无正文/);assert(await blank.evaluate(el=>el.matches(':disabled')));
 await page.getByText(/请先.*保存正文/).waitFor();
 await field('交付名称').fill('有待核对');await field('成果正文').fill('保留本地草稿');
 assert(await button('导入并校验本地材料').isDisabled());await snap('blank');
});

test('UX-024 same-title v1 goals show stable codes and retain selected identity',async t=>{
 const {page,origin,post,button,snap}=await trial(t);
 const {workspaceId,c}=await releaseScenario(origin);
 const goals=[];
 for(const criterion of ['新客','老客'])goals.push((await post('/api/goals',{workspaceId,...confirmedGoalFields({action:'create',name:'回访体验',criterion,scope:'本店',period:'本年'})})).definition);
 await page.goto(origin+'/cases/'+c.id);
 const select=page.getByLabel('选择Case主目标准确定义版');
 for(const g of goals){
  const option=select.locator('option[value="'+g.id+':1"]');
  await option.waitFor({state:'attached'});assert((await option.innerText()).includes(g.code));
 }
 await select.selectOption(goals[1].id+':1');
 await button('保存主目标关联').click();await button('回访体验 · v1').waitFor();
 await page.reload();await button('回访体验 · v1').waitFor();assert.equal(await select.inputValue(),goals[1].id+':1');
 await select.scrollIntoViewIfNeeded();await snap('goals');
 await page.goto(origin+'/cases');await button('新建 Case').first().click();
 const creation=page.getByLabel('G · 主目标（可选）',{exact:true});
 for(const g of goals){
  const option=creation.locator('option[value="'+g.id+':1"]');
  await option.waitFor({state:'attached'});assert((await option.innerText()).includes(g.code));
 }
 await creation.selectOption(goals[0].id+':1');await snap('create');
});

test('UX-026 retired knowledge is labelled before selection, after filtering and reopening',async t=>{
 const {page,origin,button,field,post,snap}=await trial(t);
 const {workspaceId,reference,c}=await releaseScenario(origin);
 await post('/api/knowledge/'+reference.id+'/manage',{workspaceId,action:'retire',text:'已停止使用',expectedRevision:2,expectedVersion:2,baseVersion:1});
 await page.goto(origin+'/cases/'+c.id);
 const expand=()=>page.locator('.case-extra-materials summary').first().click();
 await expand();await button('选取补充资料').click();await field('材料类型').selectOption('knowledge');
 const candidate=page.locator('.material-candidate').filter({hasText:'首次体验口径'}).first();
 await candidate.waitFor();assert.match(await candidate.innerText(),/已停用/);
 await snap('candidate');await candidate.getByText('选入编辑稿').click();await button('加入编辑稿').click();
 await field('搜索准确材料').fill('无此项');await page.getByText(/当前筛选下没有材料/).waitFor();
 await page.locator('.material-selected').getByText(/已停用/).waitFor();await snap('retired');
 await button('保存补充资料').click();await page.getByRole('dialog').waitFor({state:'hidden'});
 const saved=page.locator('.case-extra-materials .material-reference');
 await page.reload();await expand();await saved.scrollIntoViewIfNeeded();await saved.getByText(/已停用/).waitFor();
 await page.route('**/api/materials/versions?*',r=>r.abort());
 await page.reload();await expand();await saved.scrollIntoViewIfNeeded();
 await saved.getByText(/当前状态未核实/).waitFor();assert.match(await saved.innerText(),/首次体验口径/);
});

test('UX-019 invalid reply retains draft, UTC seconds save as the exact instant',async t=>{
 const {page,origin,button,post,snap}=await trial(t);
 const workspaceId=(await page.request.get(origin+'/api/workspace').then(r=>r.json())).workspace.id;
 const {item}=await post('/api/tasks',{name:'合成澄清',workspaceId,initialBrief:{body:'请交付书面成果，验收以回执为准。',references:[],providedBy:''}});
 const f=name=>page.locator('[name='+name+']');
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 await button('外发任务').click();await chooseDispatch(page,'manual');await f('handoffRecipient').fill('仅合成登记');
 await page.getByText(/准确正文、.*项资料与.*个文件已核对/).waitFor();
 if(await f('requirementsConfirmed').isVisible())await f('requirementsConfirmed').check();
 await button('预览材料').click();await button('准备手工交接材料').click();await button('关闭详情').click();
 await button('登记手工交接与进展').click();await f('manualFactKind').selectOption('sent');
 await f('manualFactEvidence').fill('本地合成事实');await f('materialsProvided').check();await button('记录这一事实').click();
 await button('记录澄清 / 阻塞').click();await f('collaborationMessage').fill('请核对样本');
 await f('requestAlreadySent').check();await button('登记已手工发出请求').click();
 await button('处理此请求').click();await f('requestResponse').fill('核对完整');
 const time=f('requestOccurredAt');
 await time.fill('2026-12-15T05:46:00');
 assert.equal(await time.getAttribute('aria-invalid'),'true');assert(await button('记录此动作').isDisabled());
 await snap('time');assert.equal(await f('requestResponse').inputValue(),'核对完整');
 await time.fill('2026-12-15T05:46:00Z');await button('记录此动作').click();
 await page.getByRole('dialog').waitFor({state:'hidden'});
 const view=await page.request.get(origin+'/api/tasks/'+item.id+'/collaboration').then(r=>r.json());
 assert.equal(view.requests[0].updates.at(-1).occurredAt,'2026-12-15T05:46:00.000Z');
});
