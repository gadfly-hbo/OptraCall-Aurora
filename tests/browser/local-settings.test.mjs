import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openBrowser,closeBrowser,afterFixture} from './file-browser.mjs';
import {mailHost} from './mail-host.mjs';

async function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-local-settings-'));
 let host,browser;
 afterFixture(t,
  ()=>closeBrowser(browser), ()=>host?.close(),
  ()=>rmSync(dir,{recursive:true,force:true}));
 host=await mailHost(dir);
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await openBrowser({headless:true,...(executablePath?{executablePath}:{})});
 const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});const page=await context.newPage();
 page.setDefaultTimeout(8000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));t.after(()=>assert.deepEqual(errors,[]));
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(host.origin+'/tasks');
 await button('设置').click();
 await page.getByRole('heading',{name:'设置',exact:true}).waitFor();
 return {page,button,origin:host.origin};
}

// The assistance section reads its policy via POST on load and focus.
const sideEffect=r=>r.method()==='POST'&&new URL(r.url()).pathname!=='/api/assistant/policy';
// S09 replaces O01–03 auto-prefill and O06 writes. Restored drafts and
// unresolved operations remain separate, readable and incapable of replay.
async function seed(page,{recipient='旧接收者',channel='directed',pending=false,revision,assistant}={}){
 const base=await (await page.request.get(new URL('/api/workspace/local-settings',page.url()).href)).json();
 return page.evaluate(({base,recipient,channel,pending,revision,assistant})=>{
  const {actorId,workspaceId}=base,op=crypto.randomUUID();
  const key='aurora.settings.'+workspaceId+'.'+actorId+(pending?'.pending.'+op:'.draft');
  const input={assistant:assistant??base.assistant,recipient,channel,changedAssistant:!!assistant,changedRecipient:true,changedChannel:true};
  const value=JSON.stringify({...input,...(pending?{workspaceId,actorId,operationId:op,expectedRevision:base.revision}:{revision:revision??base.revision})});
  (pending?localStorage:sessionStorage).setItem(key,value);
  return {key,value,op};
 },{base,recipient,channel,pending,revision,assistant});
}
async function addContact(page,button,name){
 await button('＋ 新建联系人').click();
 await page.getByLabel('姓名',{exact:true}).fill(name);
 await page.getByLabel('邮箱地址',{exact:true}).fill('writer@example.org');
 await button('保存').click();
 await page.getByRole('button',{name:new RegExp(name)}).waitFor();
}
for(const channel of ['directed','open','manual','copy'])test('O01/03 O06 A17 legacy '+channel+' input survives navigation without changing defaults or rearming channels',async t=>{
 const {page,button,origin}=await fixture(t);
 const saved=await seed(page,{channel}),writes=[];
 page.on('request',r=>{if(sideEffect(r))writes.push(new URL(r.url()).pathname);});
 await page.reload();await button('外部协作').click();
 await page.getByText(/旧版协作偏好已停用/).waitFor();
 for(const label of ['默认协作者提示','更多方式偏好','助手显示名'])assert.equal(await page.getByLabel(label).count(),0);
 assert.equal(await button('保存协作偏好').count(),0);
 const download=page.waitForEvent('download');await button('导出旧版输入').click();
 const input=await (await download).path();
 assert.match(readFileSync(input,'utf8'),/旧接收者/);
 await button('本地数据').click();assert(await page.getByLabel('选择备份文件').isDisabled());
 await button('外部协作').click();assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),saved.key),saved.value);
 await button('放弃旧版协作输入').click();
 assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),saved.key),null);
 await button('本地数据').click();assert(await page.getByLabel('选择备份文件').isEnabled());
 assert.deepEqual(writes,[]);
 const {workspaceId}=await (await page.request.get(origin+'/api/workspace/local-settings')).json();
 const created=await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},
  data:{workspaceId,operationId:crypto.randomUUID(),name:'无隐式渠道',initialBrief:{body:'交付',references:[],providedBy:''}}});
 const {item}=await created.json();
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');await button('外发任务').click();
 assert.equal(await page.getByPlaceholder('输入邮箱或选联系人').inputValue(),'');
 assert.equal(await button('邮件外发').getAttribute('aria-pressed'),'true');
 assert.doesNotMatch(await page.getByRole('dialog').innerText(),/旧接收者|市场|定向|开放领取/);
 assert.deepEqual(writes,[]);
});
test('O06 missing original is GET-only after closed tab, storage failure, second draft and later fresh page',async t=>{
 const {page,origin}=await fixture(t);
 const pending=await seed(page,{pending:true});
 const context=page.context();await page.close();
 const other=await context.newPage(),methods=[];
 other.setDefaultTimeout(5000);
 other.on('request',r=>{if(r.url().includes('/api/operations/'+pending.op)||sideEffect(r))methods.push([r.method(),new URL(r.url()).pathname]);});
 await other.goto(origin+'/settings');
 const first=await seed(other,{recipient:'新标签页的输入',channel:'copy'});
 await other.reload();
 const check=other.getByRole('button',{name:'核对原保存结果'});
 await other.route('**/api/operations/'+pending.op,r=>r.abort(),{times:1});
 await check.click();await other.getByText(/保存结果待核对/).waitFor();
 await check.click();await other.getByText(/暂未找到原回执/).waitFor();
 assert.deepEqual(methods,[['GET','/api/operations/'+pending.op],['GET','/api/operations/'+pending.op]]);
 assert.equal(await other.evaluate(k=>localStorage.getItem(k),pending.key),pending.value);
 assert.equal(await other.evaluate(k=>sessionStorage.getItem(k),first.key),first.value);
 const next=await other.context().newPage();await next.goto(origin+'/settings');
 await next.getByRole('button',{name:'核对原保存结果'}).waitFor();
 assert.equal(await next.evaluate(k=>sessionStorage.getItem(k),first.key),null);
});
test('R7 O02 cancellation preserves the other section and keeps draft visible if removing fails',async t=>{
 const {page,button}=await fixture(t);
 const {key}=await seed(page,{assistant:'仅旧助手'});
 await page.reload();await button('外部协作').click();
 await page.evaluate(()=>{const remove=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){
  if(this===sessionStorage&&k.endsWith('.draft'))throw Error('synthetic');
  return remove.call(this,k);
 };});
 await button('放弃旧版协作输入').click();
 await page.getByText(/仅旧助手/).waitFor();
 const remaining=JSON.parse(await page.evaluate(k=>sessionStorage.getItem(k),key));
 assert.equal(remaining.changedRecipient,false);assert.equal(remaining.changedChannel,false);
 assert.equal(remaining.assistant,'仅旧助手');
 await button('放弃旧版输入').click();await page.getByText(/草稿或待核记录不可用/).waitFor();
 await page.getByText(/仅旧助手/).waitFor();
 await page.reload();await page.getByText(/仅旧助手/).waitFor();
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
 await seed(page);await page.reload();await button('外部协作').click();await page.getByText(/旧版协作偏好已停用/).waitFor();
 await button('本地数据').click();assert.ok(await file.isDisabled());
 await button('外部协作').click();await button('放弃旧版协作输入').click();
 await addContact(page,button,'仅当前');
 await button('本地数据').click();await file.setInputFiles(path);
 const dialog=page.getByRole('dialog',{name:'恢复本地业务备份'});
 await dialog.waitFor();assert.ok(await button('确认恢复本地快照').isDisabled());
 await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 await button('外部协作').click();await page.getByRole('button',{name:/仅当前/}).waitFor();
 await page.setViewportSize({width:390,height:844});
 await button('本地数据').click();await file.setInputFiles(path);await dialog.waitFor();
 await dialog.locator('summary').click();
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await dialog.getByRole('checkbox').check();
 await page.evaluate(()=>localStorage.setItem('aurora.device',JSON.stringify({theme:'dark'})));
 await Promise.all([page.waitForNavigation(),button('确认恢复本地快照').click()]);
 await button('外部协作').click();
 await page.getByText('暂无联系人').waitFor();assert.equal(await page.getByRole('button',{name:/仅当前/}).count(),0);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('aurora.device')).theme),'dark');
 assert.equal(await stale.evaluate(async()=>(await fetch('/api/workspace/backup/export',{method:'POST'})).status),409);
 await addContact(page,button,'恢复后');
 await page.reload();await button('外部协作').click();await page.getByRole('button',{name:/恢复后/}).waitFor();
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

for(const late of [false,true])test('O06 original commit cannot replace an independent draft or consume a new page operation, late='+late,async t=>{
 const {page,button,origin}=await fixture(t);
 const pending=await seed(page,{pending:true}),other=await seed(page,{recipient:'另一窗口保留的输入',channel:'copy'});
 await page.reload();
 const before=JSON.parse(pending.value);
 const {actorId,workspaceId,operationId,expectedRevision,assistant,recipient,channel}=before;
 const item={contract:'aurora.local-settings/1',actorId,workspaceId,operationId,assistant,recipient,channel,
  revision:expectedRevision+1,savedAt:new Date().toISOString()};
 let observed,release;
 const waiting=new Promise(resolve=>{observed=resolve;}),resume=new Promise(resolve=>{release=resolve;});
 const writes=[];
 page.on('request',r=>{if(sideEffect(r))writes.push(new URL(r.url()).pathname);});
 await page.route('**/api/operations/'+pending.op,async route=>{
  observed();if(late)await resume;
  await route.fulfill({json:{contract:'aurora.operation/1',operationId,workspaceId,state:'committed',item}});
 });
 await button('核对原保存结果').click();await waiting;
 if(late){
  const second=await seed(page,{recipient:'新编辑内容'});
  await page.goto(origin+'/tasks');
  release();
  await page.goto(origin+'/settings');
  await button('核对原保存结果').waitFor();
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),second.key),second.value);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),pending.key),pending.value);
 }else{
  await page.waitForFunction(k=>localStorage.getItem(k)===null,pending.key);
  await button('核对原保存结果').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),pending.key),null);
  const draft=JSON.parse(await page.evaluate(k=>sessionStorage.getItem(k),other.key));
  assert.equal(draft.recipient,'另一窗口保留的输入');assert.equal(draft.channel,'copy');
 }
 assert.deepEqual(writes,[]);
});
test('O03 O06 restored conflict keeps the exportable original until explicit reconciliation',async t=>{
 const {page,button}=await fixture(t);
 const draft=await seed(page,{revision:12});
 await page.reload();await button('外部协作').click();
 await page.getByText(/已保存偏好与原稿的基准不同/).waitFor();
 assert(await button('放弃旧版协作输入').isDisabled());
 assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),draft.key),draft.value);
 await button('保留旧版输入').click();await page.reload();await button('外部协作').click();
 await page.getByText(/旧版协作偏好已停用/).waitFor();
 assert.equal(JSON.parse(await page.evaluate(k=>sessionStorage.getItem(k),draft.key)).recipient,'旧接收者');
 assert(await button('放弃旧版协作输入').isEnabled());
});

// MARKET routing, Issue creation and copied worker prompts are no longer actions.
test('F13 F14 settings and stale signed Market URLs stay read-only, with no publication or prompt',async t=>{
 const {page,button,origin}=await fixture(t);
 const {workspaceId}=await (await page.request.get(origin+'/api/workspace/local-settings')).json();
 const headers={Origin:origin,'X-Aurora-Request':'1'};
 const {item}=await (await page.request.post(origin+'/api/tasks',{headers,data:{workspaceId,operationId:crypto.randomUUID(),
  name:'开发项目',initialBrief:{body:'提交版本',references:[],providedBy:''}}})).json();
 const requests=[];
 page.on('request',r=>{if(sideEffect(r)||new URL(r.url()).origin!==origin)requests.push(r.method());});
 await button('外部协作').click();
 await page.getByRole('heading',{name:'联系人'}).waitFor();
 assert.doesNotMatch(await page.locator('.ol-body').innerText(),/检查市场连接|定向安排|开放领取/);
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 await button('外发任务').click();
 assert.doesNotMatch(await page.getByRole('dialog').innerText(),/GitHub 任务市场|接单 Prompt|生成 Issue/);
 assert.deepEqual(requests,[]);
 for(const action of ['publish','issue','sync','claim','start','reply','deliver','stop']){
  const reply=await page.request.post(origin+'/api/market/'+item.id,{headers,data:{action,workspaceId,operationId:crypto.randomUUID()}});
  assert.equal(reply.status(),410);
 }
 const history=await (await page.request.get(origin+'/api/market/'+item.id)).json();
 assert.deepEqual(history.ops,[]);assert.deepEqual(history.events,[]);assert.equal(history.intent,null);
});
