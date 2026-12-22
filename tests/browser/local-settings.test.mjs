import {chooseDispatch} from './dispatch-controls.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

async function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-local-settings-')),host=await mailHost(dir);
 let browser;
 t.after(async()=>{try{await browser?.close();}finally{await host.close();rmSync(dir,{recursive:true,force:true});}});
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
 const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});const page=await context.newPage();
 page.setDefaultTimeout(8000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));t.after(()=>assert.deepEqual(errors,[]));
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(host.origin+'/tasks');
 await button('设置').click();
 await page.getByRole('heading',{name:'设置',exact:true}).waitFor();
 return {page,button,origin:host.origin};
}

// Simulate the exact pre-retirement pending record without bringing back a writable name field.
async function legacy(page,assistant,local=false){
 const {workspaceId,actorId,revision,recipient,channel}=await (await page.request.get(new URL('/api/workspace/local-settings',page.url()).href)).json();
 await page.evaluate(({workspaceId,actorId,revision,recipient,channel,assistant,local})=>{
  const key='aurora.settings.'+workspaceId+'.'+actorId,operationId=crypto.randomUUID();
  const fields={assistant,recipient,channel,changedAssistant:true,changedRecipient:false,changedChannel:false};
  if(local)sessionStorage.setItem(key+'.draft',JSON.stringify({...fields,revision}));
  else localStorage.setItem(key+'.pending.'+operationId,JSON.stringify({...fields,actorId,workspaceId,expectedRevision:revision,operationId}));
 },{workspaceId,actorId,revision,recipient,channel,assistant,local});
 await page.reload();
 await page.getByText('旧版偏好输入',{exact:false}).waitFor();
}
test('O01/03 initial handoff uses personal hints once, preserves intentionally cleared draft and returns to Task',async t=>{
 const {page,button,origin}=await fixture(t);
 assert.equal(await button('AI 辅助').getAttribute('aria-current'),'page');
 assert.equal(await page.getByLabel('助手显示名').count(),0);

 await button('外部协作').click();await page.getByLabel('默认协作者提示').fill('资料组');
 await page.getByLabel('更多方式偏好').selectOption('manual');
 await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
 await page.reload();await button('外部协作').click();assert.equal(await page.getByLabel('默认协作者提示').inputValue(),'资料组');
 await button('返回上个位置').click();await page.waitForURL(origin+'/tasks');
 const m=await page.request.get(origin+'/api/management').then(r=>r.json());
 const task=await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{
  workspaceId:m.workspace.id,operationId:crypto.randomUUID(),name:'整理访谈记录',initialBrief:{body:'汇总本次调研',references:[],providedBy:''}}}).then(r=>r.json());
 const open=async()=>{await page.goto(origin+'/tasks/'+task.item.id);await button('外发与进展').click();await button('外发任务').click();};
 await open();
 const name=page.locator('[name=handoffRecipient]'),channel=page.locator('form[data-channel]');
 assert.equal(await channel.getAttribute('data-channel'),'direct');
 await chooseDispatch(page,'manual');
 await page.waitForFunction(()=>document.querySelector('[name=handoffRecipient]')?.value==='资料组');
 assert.equal(await channel.getAttribute('data-channel'),'manual');assert.equal(await page.locator('[name=handoffVisibility]').inputValue(),'restricted');
 await name.fill('');await chooseDispatch(page,'copy');await page.keyboard.press('Escape');
 await button('设置').click();await button('外部协作').click();await page.getByLabel('默认协作者提示').fill('其他组');
 await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
 await open();assert.equal(await name.inputValue(),'');assert.equal(await channel.getAttribute('data-channel'),'copy');
});

test('O06 unknown result survives reopen and checks original, conflict and storage failure keep editable input',async t=>{
 const {page,button,origin}=await fixture(t);
 await button('外部协作').click();
 const url='**/api/workspace/local-settings',input=page.getByLabel('默认协作者提示');
 let sent=0;
 await page.route(url,async route=>{
  if(route.request().method()==='POST'){sent++;await route.fetch();return route.abort();}
  return route.continue();
 });
 await input.fill('已提交待核');await button('保存协作偏好').click();await button('核对原保存结果').waitFor();
 await page.reload();await button('外部协作').click();await button('核对原保存结果').click();await page.getByText(/已保存到本地 ·/).waitFor();
 assert.equal(sent,1);assert.equal(await input.inputValue(),'已提交待核');
 await page.unroute(url);
 const prefs=await page.request.get(origin+'/api/workspace/local-settings').then(r=>r.json());
 const {actorId,workspaceId,recipient,channel}=prefs;
 const other=await page.request.post(origin+'/api/workspace/local-settings',{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{actorId,workspaceId,recipient:'另一窗口',channel,assistant:prefs.assistant,expectedRevision:prefs.revision,operationId:crypto.randomUUID()}});
 assert.ok(other.ok());await input.fill('仍在编辑');await button('保存协作偏好').click();
 await page.getByText(/另一窗口/).first().waitFor();assert.equal(await input.inputValue(),'仍在编辑');
 await button('保留输入并按最新版本编辑').click();
 await page.route(url,route=>route.fulfill({status:403,json:{error:{code:'FORBIDDEN'}}}));
 await button('保存协作偏好').click();await button('导出当前输入').waitFor();
 assert.equal(await input.inputValue(),'仍在编辑');
 const file=page.waitForEvent('download');await button('导出当前输入').click();assert.match((await file).suggestedFilename(),/\.txt$/);
 await page.unroute(url);await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
 await page.setViewportSize({width:390,height:844});
 for(const section of ['知识云连接','本地数据','外部协作','AI 辅助']){
  await button(section).click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
});

test('O03 slow preferences do not overwrite input, old drafts stay manual and offline preparation remains usable',async t=>{
 const {page,button,origin}=await fixture(t);
 await button('外部协作').click();
 await page.getByLabel('默认协作者提示').fill('迟到的偏好');
 await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
 const m=await page.request.get(origin+'/api/management').then(r=>r.json());
 async function create(name){
  const response=await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{
   workspaceId:m.workspace.id,operationId:crypto.randomUUID(),name,initialBrief:{body:'确认任务范围',references:[],providedBy:''}}});
  return (await response.json()).item.id;
 }
 const first=await create('核对旧稿'),second=await create('离线准备');
 const open=async id=>{await page.goto(origin+'/tasks/'+id);await button('外发与进展').click();await button('外发任务').click();};
 const name=page.locator('[name=handoffRecipient]'),channel=page.locator('form[data-channel]');
 let release;
 const gate=new Promise(r=>release=r),url='**/api/workspace/local-settings';
 await page.route(url,async route=>{const r=await route.fetch();await gate;await route.fulfill({response:r});});
 try{await open(first);await chooseDispatch(page,'copy');await name.fill('用户输入');}finally{release();}
 await page.waitForFunction(()=>document.querySelector('form[data-channel]')?.dataset.channel==='copy');
 assert.equal(await name.inputValue(),'用户输入');
 await page.keyboard.press('Escape');
 await page.evaluate(()=>{
  const k=Object.keys(localStorage).find(k=>k.endsWith('.prepare-initial-first.draft'));
  const d=JSON.parse(localStorage.getItem(k));delete d.localChannel;d.recipient='';localStorage.setItem(k,JSON.stringify(d));
 });
 await page.unroute(url);
 await page.route(url,route=>route.abort());
 await open(first);assert.equal(await name.inputValue(),'');assert.equal(await channel.getAttribute('data-channel'),'manual');
 await open(second);await page.getByText(/暂时读不到协作偏好/).waitFor();await chooseDispatch(page,'manual');await name.fill('手工指定');
 assert.equal(await name.inputValue(),'手工指定');
});

test('O06 a closed tab cannot lose a missing receipt, recheck before retrying original save',async t=>{
 const {page,button,origin}=await fixture(t);
 let initial;
 await page.route('**/api/workspace/local-settings',async route=>{
  if(route.request().method()==='POST'){initial=route.request().postDataJSON();return route.abort();}
  return route.continue();
 });
 await button('外部协作').click();
 await page.getByLabel('默认协作者提示').fill('重开后原稿');
 await button('保存协作偏好').click();await button('核对原保存结果').waitFor();
 const next=await page.context().newPage();next.setDefaultTimeout(5000);await page.close();
 await next.goto(origin+'/settings');
 const b=name=>next.getByRole('button',{name,exact:true});
 await b('核对原保存结果').click();
 await b('外部协作').click();
 assert.equal(await next.getByLabel('默认协作者提示').inputValue(),'重开后原稿');
 const req=next.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/workspace/local-settings'));
 await b('重试原保存').click();assert.deepEqual((await req).postDataJSON(),initial);
 await next.getByText(/已保存到本地 ·/).waitFor();
});

test('CA22 collapsed settings keeps its name, keyboard access and merged device preferences',async t=>{
 const {page,button}=await fixture(t);
 await page.evaluate(()=>localStorage.setItem('aurora.device',JSON.stringify({language:'zh',future:{retained:true}})));
 await button('收起左侧栏').click();
 await button('设置').press('Enter');
 await button('本地数据').press('Enter');await button('调整外观').click();
 await page.locator('[name=theme]').selectOption('system');await button('应用外观').click();
 await page.reload();await button('展开左侧栏').waitFor();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('aurora.device'))),{language:'zh',future:{retained:true},collapsed:true,theme:'system'});
 await page.setViewportSize({width:390,height:844});await button('打开导航').click();await button('设置').click();
 await button('本地数据').click();await button('调整外观').click();
 await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='aurora.device')throw Error('synthetic');return set.call(this,k,v);};});
 await page.locator('[name=theme]').selectOption('dark');await button('应用外观').click();
 await page.getByText('外观已应用，但设备偏好暂未保存。').waitFor();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('aurora.device')).theme),'system');
});

test('O06 a late committed response from a previous Settings page cannot erase the newer draft',async t=>{
 const {page,button}=await fixture(t);
 let release,committed;
 const gate=new Promise(resolve=>release=resolve),saved=new Promise(resolve=>committed=resolve);
 await page.route('**/api/workspace/local-settings',async route=>{
  if(route.request().method()!=='POST')return route.continue();
  const response=await route.fetch();committed();await gate;await route.fulfill({response});
 });
 await button('外部协作').click();
 const input=page.getByLabel('默认协作者提示');
 const late=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/workspace/local-settings'));
 try{
  await input.fill('第一稿');await button('保存协作偏好').click();await saved;
  await button('返回上个位置').click();await button('设置').click();
 await button('外部协作').click();
  await button('核对原保存结果').click();await page.getByText(/已保存到本地 ·/).waitFor();
  await input.fill('第二稿');
 }finally{release();}
 await (await late).finished();
 await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
 await page.reload();await button('外部协作').click();assert.equal(await input.inputValue(),'第二稿');
});

test('O06 reopened undelivered save retains only its edited fields across retry conflict and navigation',async t=>{
 const {page,button,origin}=await fixture(t),url=origin+'/api/workspace/local-settings';
 const context=page.context(),{workspaceId,actorId}=await page.request.get(url).then(r=>r.json());
 const other=async (expectedRevision,recipient,channel)=>{
  const r=await context.request.post(url,{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{workspaceId,actorId,expectedRevision,recipient,channel,assistant:'原助手',operationId:crypto.randomUUID()}});
  assert.ok(r.ok());
 };
 await other(0,'原组','copy');await page.reload();

 await legacy(page,'未送达的名字');
 await button('核对原保存结果').waitFor();await page.close();
 await other(1,'新组','manual');
 const q=await context.newPage();q.setDefaultTimeout(5000);
 const b=name=>q.getByRole('button',{name,exact:true});
 await q.goto(origin+'/settings');await b('核对原保存结果').click();await b('重试原保存').click();
 await b('保留输入并按最新版本编辑').waitFor();
 await b('返回上个位置').click();await b('设置').click();
 await q.getByText(/旧版偏好输入 · 未送达的名字/).waitFor();
 await b('外部协作').click();assert.equal(await q.getByLabel('默认协作者提示').inputValue(),'新组');
 assert.equal(await q.getByLabel('更多方式偏好').inputValue(),'manual');
});

test('O06 restoring browser storage saves the most recent in-memory input before reading an older draft',async t=>{
 const {page,button}=await fixture(t);
 await button('外部协作').click();
 const input=page.getByLabel('默认协作者提示');
 await input.fill('此前本地输入');
 await page.evaluate(()=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   if(this===sessionStorage&&k.endsWith('.draft'))throw new DOMException('synthetic','QuotaExceededError');
   return write.call(this,k,v);
  };
  window.restoreWrite=()=>{Storage.prototype.setItem=write;};
 });
 await input.fill('最近输入');
 await button('重新读取本地偏好').waitFor();await page.evaluate(()=>window.restoreWrite());
 await button('重新读取本地偏好').click();await button('重新读取本地偏好').waitFor({state:'hidden'});
 assert.equal(await input.inputValue(),'最近输入');
 await page.reload();await button('外部协作').click();assert.equal(await input.inputValue(),'最近输入');
 await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
});

test('O06 original save and another tab’s draft retain distinct edits and require a choice for competing names',async t=>{
 const {page,button,origin}=await fixture(t);
 const context=page.context(),url=origin+'/api/workspace/local-settings';
 const {workspaceId,actorId}=await page.request.get(url).then(r=>r.json());
 for(const collision of [false,true]){
  const q=await context.newPage();q.setDefaultTimeout(5000);
  const b=name=>q.getByRole('button',{name,exact:true});
  await q.goto(origin+'/settings');
  if(collision)await legacy(q,'乙的助手',true);
  await b('外部协作').click();await q.getByLabel('默认协作者提示').fill('乙的协作者');
  await b('返回上个位置').click();
  const p=collision?await context.newPage():page;
  if(collision)await p.goto(origin+'/settings');

  await legacy(p,'甲的助手');

  await p.getByRole('button',{name:'核对原保存结果'}).waitFor();await p.close();
  const r=await context.request.post(url,{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{workspaceId,actorId,expectedRevision:Number(collision),recipient:'新协作者',channel:collision?'copy':'manual',assistant:'已保存名字',operationId:crypto.randomUUID()}});
  assert.ok(r.ok());
  await q.goto(origin+'/settings');await b('核对原保存结果').click();await b('重试原保存').click();
  if(collision){
   await b('使用原操作的冲突字段').waitFor();
   await q.getByText(/旧版偏好输入 · 乙的助手/).waitFor();
   const download=q.waitForEvent('download');await b('导出原操作输入').click();await download;
   await b('使用原操作的冲突字段').click();
  }
  await b('保留输入并按最新版本编辑').waitFor();
  await b('返回上个位置').click();await b('设置').click();
  await q.getByText(/旧版偏好输入 · 甲的助手/).waitFor();
  await b('外部协作').click();assert.equal(await q.getByLabel('默认协作者提示').inputValue(),'乙的协作者');
  assert.equal(await q.getByLabel('更多方式偏好').inputValue(),collision?'copy':'manual');
  await q.close();
 }
});

test('O06 successful retry from a second tab leaves its other draft intact and shows the committed assistant',async t=>{
 const {page,button,origin}=await fixture(t);
 const q=await page.context().newPage();q.setDefaultTimeout(5000);
 const b=name=>q.getByRole('button',{name,exact:true});
 await q.goto(origin+'/settings');await b('外部协作').click();
 await q.getByLabel('默认协作者提示').fill('乙未保存的协作者');await b('返回上个位置').click();

 await legacy(page,'甲助手');await button('核对原保存结果').waitFor();await page.close();
 await q.goto(origin+'/settings');await b('核对原保存结果').click();await b('重试原保存').click();
 await b('核对原保存结果').waitFor({state:'hidden'});
 assert.equal((await (await q.request.get(origin+'/api/workspace/local-settings')).json()).assistant,'甲助手');
 assert.equal(await b('保存助手名称').count(),0);
 await q.reload();await b('外部协作').click();
 assert.equal(await q.getByLabel('默认协作者提示').inputValue(),'乙未保存的协作者');
});

test('BACKUP 04 download, inspect, cancel, replace, preserve device and continue writing across reload',async t=>{
 const {page,button,origin}=await fixture(t);
 await button('本地数据').click();
 const file=page.getByLabel('选择备份文件');
 await file.setInputFiles({name:'bad.aurora',mimeType:'application/octet-stream',buffer:Buffer.from('{}')});
 await page.getByText(/备份未通过检查/).waitFor();
 const download=page.waitForEvent('download');
 await button('下载本地业务备份').click();
 const path=await (await download).path();
 assert.ok(path);
 const stale=await page.context().newPage();await stale.goto(origin+'/settings');
 await button('外部协作').click();await page.getByLabel('默认协作者提示').fill('仅当前');
 await button('本地数据').click();assert.ok(await file.isDisabled());
 await button('外部协作').click();assert.equal(await page.getByLabel('默认协作者提示').inputValue(),'仅当前');
 await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
 await button('本地数据').click();await file.setInputFiles(path);
 const dialog=page.getByRole('dialog',{name:'恢复本地业务备份'});
 await dialog.waitFor();assert.ok(await button('确认恢复本地快照').isDisabled());
 await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 await button('外部协作').click();assert.equal(await page.getByLabel('默认协作者提示').inputValue(),'仅当前');
 await page.setViewportSize({width:390,height:844});
 await button('本地数据').click();await file.setInputFiles(path);await dialog.waitFor();
 await dialog.locator('summary').click();
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await dialog.getByRole('checkbox').check();
 await page.evaluate(()=>localStorage.setItem('aurora.device',JSON.stringify({theme:'dark'})));
 await Promise.all([page.waitForNavigation(),button('确认恢复本地快照').click()]);
 await button('外部协作').click();
 assert.equal(await page.getByLabel('默认协作者提示').inputValue(),'');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('aurora.device')).theme),'dark');
 assert.equal(await stale.evaluate(async()=>(await fetch('/api/workspace/backup/export',{method:'POST'})).status),409);
 await page.getByLabel('默认协作者提示').fill('恢复后');
 await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
 await page.reload();await button('外部协作').click();assert.equal(await page.getByLabel('默认协作者提示').inputValue(),'恢复后');
});

test('BACKUP lost confirmation and failed status survive switching section and reload without a second restore',async t=>{
 const {page,button}=await fixture(t);
 await button('本地数据').click();
 const waiting=page.waitForEvent('download');await button('下载本地业务备份').click();
 const file=page.getByLabel('选择备份文件');
 await file.setInputFiles(await (await waiting).path());
 await page.getByRole('dialog').getByRole('checkbox').check();
 let calls=0;
 await page.route('**/api/workspace/backup/restore',async route=>{
  calls++;const response=await route.fetch();assert.equal(response.status(),200);await route.abort();
 });
 await page.route('**/api/workspace/backup/status',route=>route.abort());
 await button('确认恢复本地快照').click();
 const query=button('核对恢复结果');
 await query.waitFor();assert.ok(await file.isDisabled());
 await button('AI 辅助').click();await button('本地数据').click();
 assert.ok(await query.isVisible());assert.ok(await file.isDisabled());
 await page.reload();await button('本地数据').click();
 await query.waitFor();assert.ok(await file.isDisabled());
 await page.unroute('**/api/workspace/backup/status');
 await Promise.all([page.waitForNavigation(),query.click()]);
 await button('本地数据').click();await page.getByText(/当前空间已从本地备份恢复/).waitFor();
 assert.equal(await query.count(),0);assert.equal(calls,1);
});

test('R7 O02 cancel only current preferences, keep the other section and never change model settings',async t=>{
 const {page,button,origin}=await fixture(t);
 const writes=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/model/'))writes.push(r.url());});
 await legacy(page,'本次试用',true);const recipient=page.getByLabel('默认协作者提示');

 assert.equal(await button('放弃旧版输入').count(),1);
 await button('外部协作').click();
 await recipient.fill('待保存的协作者');await page.getByLabel('更多方式偏好').selectOption('manual');
 await button('AI 辅助').click();await button('放弃旧版输入').click();
 await page.reload();await page.getByRole('combobox',{name:'模型提供方'}).waitFor();assert.equal(await button('放弃旧版输入').count(),0);
 await button('外部协作').click();assert.equal(await recipient.inputValue(),'待保存的协作者');
 await button('取消协作修改').click();assert.equal(await recipient.inputValue(),'');
 assert.equal(await page.getByLabel('更多方式偏好').inputValue(),'copy');
 await recipient.fill('门店助理');
 await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
 await recipient.fill('仍未保存');await button('取消协作修改').click();
 await page.reload();await button('外部协作').click();assert.equal(await recipient.inputValue(),'门店助理');
 assert.equal((await (await page.request.get(origin+'/api/workspace/model')).json()).saved,null);
 assert.deepEqual(writes,[]);
});

test('R7 O02 failed cancellation keeps the visible draft for storage recovery',async t=>{
 const {page,button}=await fixture(t);
 await button('外部协作').click();
 const assistant=page.getByLabel('默认协作者提示');
 await assistant.fill('保留输入');
 await page.evaluate(()=>{
  const remove=Storage.prototype.removeItem;
  Storage.prototype.removeItem=function(key){
   if(this===sessionStorage&&key.endsWith('.draft'))throw new DOMException('synthetic','SecurityError');
   return remove.call(this,key);
  };
 });
 await button('取消协作修改').click();
 await page.getByRole('alert').first().waitFor();
 assert.equal(await assistant.inputValue(),'保留输入');
 await page.reload();await button('外部协作').click();await assistant.waitFor();
 assert.equal(await assistant.inputValue(),'保留输入');
});

test('MARKET daily settings follow Host, persist directed and open, never send on prefill',async t=>{
 const {page,button,origin}=await fixture(t);
 const route={login:'example',publisher:123,repo:'example/private',repositoryId:'XYZ',anchor:'1'.repeat(40)};
 let state='configured',checks=0,writes=0;
 await page.route('**/api/market',r=>{
  if(r.request().method()==='POST'){assert.equal(r.request().postDataJSON().action,'check');checks++;state='verified';}
  return r.fulfill({json:{contract:'aurora.market-connection/1',route:state==='absent'?null:route,state}});
 });
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/market/'))writes++;});
 await page.reload();await button('外部协作').click();
 await page.getByText('已配置，尚未检查',{exact:true}).waitFor();
 const pref=page.getByLabel('更多方式偏好');
 assert.equal(await pref.locator('option[value=directed]:enabled').count(),1);
 await button('检查市场连接').click();await page.getByText(/已核对账号、私有仓/).waitFor();
 assert.equal(checks,1);
 const {workspace}=await page.request.get(origin+'/api/management').then(r=>r.json());
 const select=page.locator('form[data-channel]');
 for(const channel of ['directed','open']){
  await pref.selectOption(channel);await page.getByLabel('默认协作者提示').fill('example-member');
  await button('保存协作偏好').click();await page.getByText(/已保存到本地 ·/).waitFor();
  await page.reload();await button('外部协作').click();await page.getByText(/已核对账号、私有仓/).waitFor();
  assert.equal(await pref.inputValue(),channel);
  const {item}=await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{
   workspaceId:workspace.id,operationId:crypto.randomUUID(),name:'市场交接验证',initialBrief:{body:'交付合成结果并验收',references:[],providedBy:''}}}).then(r=>r.json());
  const open=async()=>{await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');await button('外发任务').click();};
  await open();assert.equal(await select.getAttribute('data-channel'),'direct');
  await chooseDispatch(page,channel);
  await page.waitForFunction(c=>document.querySelector('form[data-channel]')?.dataset.channel===c,channel);
  if(channel==='directed')assert.equal(await page.locator('[name=handoffRecipient]').inputValue(),'example-member');
  else assert.equal(await page.locator('[name=handoffRecipient]').count(),0);
  await page.getByText(/准确正文、.*项资料与.*个文件已核对/).waitFor();
  await chooseDispatch(page,'manual');await page.keyboard.press('Escape');await open();assert.equal(await select.getAttribute('data-channel'),'manual');
  await page.keyboard.press('Escape');await button('设置').click();await button('外部协作').click();
 }
 state='absent';await page.reload();await button('外部协作').click();await page.getByText(/未配置市场连接/).waitFor();
 assert.equal(await pref.inputValue(),'open');assert.equal(await pref.locator('option[value=open]:disabled').count(),1);
 await pref.selectOption('manual');assert.equal(writes,0);
 state='unavailable';await page.reload();await button('外部协作').click();await page.getByText(/账号或仓库不可用/).waitFor();
 assert.equal(await pref.locator('option[value=directed]:disabled').count(),1);
 await button('检查市场连接').click();await page.getByText(/已核对账号、私有仓/).waitFor();
 assert.equal(await pref.locator('option[value=directed]:enabled').count(),1);assert.equal(writes,0);
});

test('MARKET issue generation is explicit and bound to the current signed head, failed lookup can recover',async t=>{
 const {page,button,origin}=await fixture(t);
 const route={login:'example',publisher:123,repo:'example/private',repositoryId:'XYZ',anchor:'1'.repeat(40)};
 const {workspace}=await page.request.get(origin+'/api/management').then(r=>r.json());
 const {item}=await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{
  workspaceId:workspace.id,operationId:crypto.randomUUID(),name:'市场外发验证',initialBrief:{body:'交付合成结果并验收',references:[],providedBy:''}}}).then(r=>r.json());
 const head='2'.repeat(40),current={active:crypto.randomUUID(),questions:[],head,worker:null,stopping:false};
 const value={contract:'aurora.market-view/1',taskId:item.id,revision:item.revision,route,current,events:[],received:[],ops:[],intent:null};
 let writes=0;
 await page.route('**/api/market',r=>r.fulfill({json:{contract:'aurora.market-connection/1',route,state:'configured'}}));
 await page.route('**/api/market/'+item.id,r=>{
  if(r.request().method()==='GET')return r.fulfill({json:value});
  const x=r.request().postDataJSON();
  assert.equal(x.head,head);assert.equal(x.action,'issue');assert.equal(x.repositoryId,route.repositoryId);
  if(++writes===1)return r.fulfill({status:409,json:{error:{code:'MARKET_CONFLICT',message:'冲突'}}});
  return r.fulfill({json:{...value,issueNumber:23}});
 });
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 const open=button('生成或找回 GitHub Issue');
 await open.waitFor();assert.equal(writes,0);
 await open.click();await page.getByText(/未确认 Issue/).waitFor();
 await open.click();
 const link=page.getByRole('link',{name:'打开 GitHub Issue #23'});
 assert.equal(await link.getAttribute('href'),'https://github.com/example/private/issues/23');
 await page.reload();await open.waitFor();assert.equal(writes,2);
});

test('MARKET prompts use the published version, recheck before copying and preserve manual recovery',async t=>{
 const {page,button,origin}=await fixture(t);
 const route={login:'example',publisher:123,repo:'example/private',repositoryId:'XYZ',anchor:'1'.repeat(40)};
 const {workspace}=await page.request.get(origin+'/api/management').then(r=>r.json());
 const {item}=await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{
  workspaceId:workspace.id,operationId:crypto.randomUUID(),name:'本地改名',initialBrief:{body:'不应复制的正文',references:[],providedBy:''}}}).then(r=>r.json());
 const current={active:crypto.randomUUID(),questions:[],head:'2'.repeat(40),worker:null,stopping:false};
 const event=(kind,handoff,message)=>({login:route.login,actor:123,at:new Date().toISOString(),sha:crypto.randomUUID(),
  event:{kind,handoff,message,operation:crypto.randomUUID()}});
 const events=[event('publish',crypto.randomUUID(),'旧版标题'),event('replace',current.active,'市场任务甲'),event('resend',current.active,'补发说明')];
 const value={contract:'aurora.market-view/1',taskId:item.id,revision:item.revision,route,current,events,received:[],ops:[],intent:null};
 const actions=[];
 let fail=false;
 await page.route('**/api/market',r=>r.fulfill({json:{contract:'aurora.market-connection/1',route,state:'configured'}}));
 await page.route('**/api/market/'+item.id,r=>{
  if(r.request().method()==='GET')return r.fulfill({json:value});
  const x=r.request().postDataJSON();
  actions.push(x.action);
  if(fail)return r.fulfill({status:409,json:{error:{code:'MARKET_CONFLICT',message:'冲突'}}});
  if(x.action==='issue'){
   assert.equal(x.head,current.head);assert.equal(x.prompt,true);
   return r.fulfill({json:{...value,issueNumber:23}});
  }
  return r.fulfill({json:value});
 });
 await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin});
 const read=()=>page.evaluate(()=>navigator.clipboard.readText());
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 const installed=button('复制接单 Prompt'),issue=button('复制 Issue 接单 Prompt');
 const copied=page.getByText('已复制，可直接发送给 Agent',{exact:true});
 await installed.waitFor();await issue.waitFor();assert.deepEqual(actions,[]);
 await installed.click();await copied.waitFor();
 const text=await read();
 for(const part of ['市场任务甲',item.id,route.repo,current.head.slice(0,12),'docs/market-agent.md','交付'])assert(text.includes(part));
 assert.doesNotMatch(text,/本地改名|旧版标题|补发说明|不应复制|issues\//);
 assert.deepEqual(actions,['refresh']);
 fail=true;await issue.click();await page.getByText(/未确认 Issue/).waitFor();
 assert.equal(await copied.count(),0);assert.equal(await read(),text);
 fail=false;await issue.click();await copied.waitFor();
 const external=await read();
 assert(external.includes('https://github.com/example/private/issues/23'));assert.doesNotMatch(external,/市场任务甲|不应复制/);
 await page.reload();
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{write:()=>Promise.reject(new Error('denied')),writeText:()=>Promise.reject(new Error('denied'))}}));
 await issue.click();
 const manual=page.getByRole('textbox',{name:'接单 Prompt 全文'});
 assert.equal(await manual.inputValue(),external);
 assert.equal(await copied.count(),0);
 assert.deepEqual(actions,['refresh','issue','issue','issue']);
 current.worker=456;current.attempt=1;current.until=Date.now()+60000;current.head='3'.repeat(40);
 await installed.click();await installed.waitFor({state:'detached'});
 assert.equal(await manual.count(),0);assert.equal(await issue.count(),0);assert.equal(await copied.count(),0);
 assert.equal(actions.at(-1),'refresh');
 await page.getByText(/市场状态已变化，未复制/).waitFor();
 current.worker=null;current.stopping=false;current.active=null;
 await page.reload();await page.getByText(/无有效承接/).waitFor();
 assert.equal(await installed.count(),0);assert.equal(await issue.count(),0);
});
