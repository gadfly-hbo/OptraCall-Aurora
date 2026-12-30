import {chooseDispatch,preparePacket,registerPrepared} from './dispatch-controls.mjs';
import {test} from 'node:test';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';
import {releaseScenario} from './release-scenario.mjs';

async function trial(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-policy-'));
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

test('W01 K03 same title and category keep distinct asset codes and exact versions',async t=>{
 const {page,origin,post,snap}=await trial(t);
 const {workspaceId,reference}=await releaseScenario(origin);
 const other=crypto.randomUUID();
 await post('/api/knowledge/'+other+'/confirm',{workspaceId,snapshot:{...emptyKnowledgeSnapshot(),name:'首次体验口径',body:'同名对照'},expectedRevision:0,expectedVersion:0,baseVersion:0,reason:''});
 await page.goto(origin+'/mail');
 await page.locator('.global-search').click();
 const dialog=page.getByRole('dialog',{name:'搜索工作空间'});
 await dialog.getByRole('searchbox').fill('首次体验口径');
 await dialog.getByText(/首次体验口径/).first().waitFor();
 const code=id=>'K-'+(id.slice(0,6)+id.slice(-6)).toUpperCase();
 const results=await dialog.innerText();
 for(const id of [reference.id,other])assert(results.includes(code(id)));
 assert.match(results,/未分类/);
 await snap('W01',dialog);
 await dialog.locator('.wh-search-result-row').filter({hasText:code(other)}).getByRole('button',{name:'首次体验口径'}).click();
 await page.getByText('同名对照',{exact:true}).first().waitFor();
 assert.equal(await page.getByText('以首次完成登记为准。',{exact:true}).count(),0);
});

test('T02 edit leads to first association, protects pending edits and explains fixed Case',async t=>{
 const {page,origin,button,snap,post}=await trial(t);
 const {workspaceId,c}=await releaseScenario(origin);
 const solo=(await post('/api/tasks',{workspaceId,name:'独立整理体验建议',owner:null})).item;
 await page.goto(origin+'/tasks/'+solo.id);
 await button('编辑基本信息').click();
 const link=button('前往关联 Case');
 await page.locator('dialog [name=name]').fill('暂存改名');
 assert(await link.isDisabled());
 await page.locator('dialog [name=name]').fill(solo.name);
 await snap('T02',page.locator('dialog'));
 await link.click();
 await page.locator('dialog [name=caseId]').selectOption(c.id);
 await button('确认关联').click();
 await page.locator('dialog').waitFor({state:'hidden'});
 await page.reload();
 assert.equal((await(await page.request.get(origin+'/api/tasks/'+solo.id)).json()).item.caseId,c.id);
 await button('编辑基本信息').click();
 await page.getByText(/主 Case 已固定/).waitFor();
 assert.equal(await link.count(),0);
 await snap('T02-linked',page.locator('dialog'));
});

test('B03 forbid and release from a historical reader, retain accurate local body',async t=>{
 const {page,origin,button,snap}=await trial(t);
 const {reference,body}=await releaseScenario(origin);
 await page.goto(origin+'/knowledge?asset='+reference.id+'&version=1');
 async function manage(label){
  await page.locator('.knowledge-reader-title').first().waitFor();
  const summary=page.locator('.knowledge-reader summary').filter({hasText:'更多管理'});
  if(!await summary.evaluate(s=>s.parentElement.open))await summary.click();
  await button(label).click();
  const dialog=page.locator('.knowledge-management-form');
  await dialog.getByRole('button',{name:label,exact:true}).click();
  await dialog.waitFor({state:'detached'});
 }
 await manage('禁止外发');
 await page.reload();
 await page.getByText(/已禁止外发/).first().waitFor();
 await page.getByText(body,{exact:true}).first().waitFor();
 await snap('B03',page.locator('.knowledge-reader').first());
 await manage('解除禁止外发');
 await page.reload();
 await page.locator('.knowledge-reader-title').first().waitFor();
 await page.locator('.knowledge-reader summary').filter({hasText:'更多管理'}).click();
 await button('禁止外发').waitFor();
});

test('C02 K03 G01 distinguish identical titles and versions when choosing source and material',async t=>{
 const {page,origin,post,snap,button}=await trial(t);
 const {workspaceId,c,reference}=await releaseScenario(origin);
 const id=crypto.randomUUID(),code='K-'+(id.slice(0,6)+id.slice(-6)).toUpperCase();
 const other='K-'+(reference.id.slice(0,6)+reference.id.slice(-6)).toUpperCase();
 await post('/api/knowledge/'+id+'/confirm',{workspaceId,snapshot:{...emptyKnowledgeSnapshot(),name:'首次体验口径',body:'合成对照'},expectedRevision:0,expectedVersion:0,baseVersion:0,reason:''});
 await page.goto(origin+'/knowledge');
 await button('接收知识').click();
 await page.getByText('来源、原件与确认依据',{exact:true}).click();
 await button('选择已有来源').click();
 const picker=page.locator('.knowledge-source-picker');
 const source=picker.locator('label').filter({hasText:code});
 await source.getByRole('checkbox').check();
 assert.match(await source.innerText(),/v1.*未分类/);
 assert((await picker.innerText()).includes(other));
 await snap('K03',picker);
 await button('使用所选来源并返回').click();
 await picker.waitFor({state:'hidden'});
 await page.getByText(new RegExp(code)).first().waitFor();
 await page.goto(origin+'/goals');
 await button('新建目标').click();
 await page.getByText('期间、负责人、口径与来源（可后补）',{exact:true}).click();
 await button('选择已有来源').click();
 await picker.getByRole('checkbox',{name:new RegExp(code)}).check();
 await button('使用所选来源并返回').click();
 await picker.waitFor({state:'hidden'});
 await page.getByText(new RegExp(code)).first().waitFor();
 await page.goto(origin+'/cases/'+c.id);
 await button('决策与反馈').click();
 await button('记录决定').click();
 await page.getByLabel('材料类型',{exact:true}).selectOption('knowledge');
 const candidates=page.locator('.material-candidate');
 await candidates.filter({hasText:other}).waitFor();
 const candidate=candidates.filter({hasText:code});
 assert.match(await candidate.innerText(),/v1.*未分类/);
 await snap('C02',page.locator('dialog').last());
 await candidate.getByRole('button',{name:'选入编辑稿'}).click();
 await button('加入编辑稿').click();
 await page.locator('.material-selected').filter({hasText:code}).first().waitFor();
 await page.locator('dialog [name=content]').fill('采用核对后的口径');
 await button('保存决定').click();
 await page.locator('.case-record').filter({hasText:'采用核对后的口径'}).waitFor();
 await page.reload();
 const records=await (await page.request.get(origin+'/api/cases/'+c.id+'/records')).json();
 assert.equal(records.records[0].materials[0].reference.id,id);
});

test('B03 stale selection blocks even metadata and snapshot export, deselection restores preview',async t=>{
 const {page,origin,post,snap,button}=await trial(t);
 const {workspaceId,task,reference}=await releaseScenario(origin);
 await page.goto(origin+'/tasks/'+task.id);
 await button('外发与进展').click();
 await button('外发任务').click();await chooseDispatch(page,'manual');
 await button('＋ 添加材料').click();
 const check=page.getByRole('checkbox',{name:/首次体验口径/});
 await check.check();await button('确定').click();
 await post('/api/knowledge/'+reference.id+'/manage',{workspaceId,action:'restrict',text:'仅限本地',expectedRevision:2,expectedVersion:2,baseVersion:1});
 const raw=origin+'/api/knowledge/'+reference.id+'/versions/1';
 assert.equal((await page.request.get(raw)).status(),200);
 const denial=await page.request.get(raw+'?purpose=outbound');
 assert.equal(denial.status(),409);
 assert.equal((await denial.json()).error.code,'OUTBOUND_BLOCKED');
 await button('查看').click();
 await page.getByText(/有内容不允许外发/).waitFor();
 const downloads=[];page.on('download',d=>downloads.push(d));
 await Promise.all([page.waitForResponse(r=>r.url().endsWith('/collaboration/packets')&&r.request().method()==='POST'&&r.status()===409),button('仅下载说明书').click()]);
 assert.deepEqual(downloads,[]);
 await snap('B03-blocked',page.locator('.dispatch-sheet'));
 await button('移除').click();await button('查看').click();
 assert.doesNotMatch(await page.locator('dialog dialog pre').innerText(),/首次体验口径/);
});

test('T02 an independent task stays eligible after download and can still be linked after recorded transfer',async t=>{
 const {page,origin,post,button}=await trial(t);
 const {workspaceId}=await releaseScenario(origin);
 const task=(await post('/api/tasks',{workspaceId,name:'外发准备已留痕',initialBrief:{body:'核对数据',references:[],providedBy:''}})).item;
 await page.goto(origin+'/tasks/'+task.id);
 await button('外发与进展').click();
 await button('外发任务').click();await chooseDispatch(page,'manual');
 await preparePacket(page);
 await page.reload();
 const read=async()=> (await page.request.get(origin+'/api/tasks/'+task.id)).json();
 assert.equal((await read()).canAssociate,true);
 await button('编辑基本信息').click();
 assert(await button('前往关联 Case').isEnabled());
 await button('前往关联 Case').click();
 await button('确认关联').waitFor();
 await page.keyboard.press('Escape');
 await button('外发与进展').click();
 await button('外发任务').click();await chooseDispatch(page,'manual');
 await registerPrepared(page,'合成接收人');
 await page.reload();
 await button('编辑基本信息').click();
 assert(await button('前往关联 Case').isEnabled());
 const view=await (await page.request.get(origin+'/api/tasks/'+task.id)).json();
 assert.equal(view.item.caseId,null);
 assert.equal(view.canAssociate,true);
});

test('B03 W01 narrow and desktop handoff choices separate same-title assets with exact historical categories',async t=>{
 const {page,origin,post,snap,button}=await trial(t);
 const {workspaceId}=await releaseScenario(origin),materials=[];
 for(const category of ['指标口径','业务背景']){
  const id=crypto.randomUUID(),path='/api/knowledge/'+id+'/confirm';
  const snapshot={...emptyKnowledgeSnapshot(),name:'同名回访口径',body:'合成口径',category};
  const saved=await post(path,{workspaceId,snapshot,expectedRevision:0,expectedVersion:0,baseVersion:0,reason:''});
  materials.push({reference:{kind:'knowledge',workspaceId,id,version:1,fingerprint:saved.version.fingerprint},range:{kind:'full'}});
  await post(path,{workspaceId,snapshot:{...snapshot,category:'历史经验'},expectedRevision:1,expectedVersion:1,baseVersion:1,reason:'分类变更'});
 }
 const task=(await post('/api/tasks',{workspaceId,name:'多份同名材料',initialBrief:{body:'只交付所选内容，核对后验收。',references:[],providedBy:'',materials}})).item;
 await page.goto(origin+'/tasks/'+task.id);
 await button('外发与进展').click();
 await button('外发任务').click();await chooseDispatch(page,'manual');
 await button('＋ 添加材料').click();const rows=page.locator('dialog dialog label.packet-file');
 await rows.nth(1).waitFor();
 for(const width of [390,1024,1440]){
  await page.setViewportSize({width,height:width===390?844:900});
  await rows.nth(1).scrollIntoViewIfNeeded();
  const [a,b]=await rows.evaluateAll(items=>items.map(item=>{
   const r=item.getBoundingClientRect();
   return {top:r.top,bottom:r.bottom,overflow:item.scrollWidth-item.clientWidth};
  }));
  await snap('B03-choices-'+width,page.locator('dialog dialog'));
  assert(a.bottom<=b.top&&a.overflow<=1&&b.overflow<=1,'Each checkbox owns its row at '+width);
 }
 assert.match(await rows.first().innerText(),/指标口径/);
 assert.match(await rows.nth(1).innerText(),/业务背景/);
 await rows.nth(1).click();
 assert(await rows.nth(1).locator('input').isChecked());
 assert(!await rows.first().locator('input').isChecked());
});
