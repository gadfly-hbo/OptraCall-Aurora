import {chooseDispatch,transfer} from './dispatch-controls.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openBrowser,closeBrowser,afterFixture} from './file-browser.mjs';
import {mailHost} from './mail-host.mjs';

async function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-agent-mail-ui-'));
 const errors=[];let host,browser;
 afterFixture(t,
  ()=>closeBrowser(browser), ()=>host?.close(),
  ()=>rmSync(dir,{recursive:true,force:true}), ()=>assert.deepEqual(errors,[]));
 host=await mailHost(dir);
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await openBrowser({executablePath,headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:940}});
 const page=await context.newPage(),button=name=>page.getByRole('button',{name,exact:true});
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>errors.push(e.message));
 const {workspace}=await page.request.get(host.origin+'/api/management').then(r=>r.json());
 const r=await page.request.post(host.origin+'/api/tasks',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{
  operationId:crypto.randomUUID(),workspaceId:workspace.id,name:'首购回访效果',initialBrief:{body:'交付回访概要和明细，验收时核对样本合计。',references:[],providedBy:''}
 }});
 assert.ok(r.ok(),await r.text());
 const {item}=await r.json();
 const open=async()=>{await page.goto(host.origin+'/tasks/'+item.id+'?tab=dispatch');await button('外发任务').first().click();};
 return {page,button,open,origin:host.origin,item,workspace};
}

// The original scenarios are identified by their line in a14e52c9. The old
// transport must also reject stale windows which still have the original UI.
function observe(page){
 const calls=[];
 page.on('request',r=>{
  const {pathname}=new URL(r.url());
  if(r.method()==='POST'&&/agent-mail|market|my-devices|dispatch\/(mail|replies)|collaboration\/(register|prepare|facts)/.test(pathname))calls.push(pathname);
 });
 return calls;
}
async function addPerson(page,button,name,email){
 await button('＋ 新建联系人').click();
 const dialog=page.getByRole('dialog',{name:'新建联系人'});
 await dialog.getByLabel('姓名').fill(name);
 await dialog.getByLabel('邮箱地址').fill(email);
 await dialog.getByLabel('备注（选填）').fill('仅供联系人管理');
 await dialog.getByRole('button',{name:'保存',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
}
test('C01/C02 A04 31 设置停用、恢复与原位新增，仅选中本次收件人',async t=>{
 const {page,button,open,origin}=await fixture(t),calls=observe(page);
 await page.goto(origin+'/settings#mail-collaborators');
 await addPerson(page,button,'林岚','lan@EXAMPLE.org');
 const person=page.locator('.account-row').filter({hasText:'lan@example.org'});
 await person.click();await button('停用').click();
 await person.getByText(/已停用/).waitFor();
 await open();await button('联系人').click();await button('＋ 新建联系人').waitFor();
 assert.equal(await page.getByRole('button',{name:/林岚/}).count(),0);
 await page.goto(origin+'/settings#mail-collaborators');await person.click();await button('恢复使用').click();
 await page.getByRole('dialog',{name:'编辑联系人'}).waitFor({state:'hidden'});
 await open();const address=page.getByLabel('收件人',{exact:true});
 assert.equal(await address.inputValue(),'');
 await button('联系人').click();await button('林岚 · lan@example.org').click();
 assert.equal(await address.inputValue(),'lan@example.org');
 await button('联系人').click();await button('＋ 新建联系人').click();await page.keyboard.press('Escape');
 assert.equal(await address.inputValue(),'lan@example.org');
 await addPerson(page,button,'林岚','other@example.net');
 assert.equal(await address.inputValue(),'other@example.net');
 await page.keyboard.press('Escape');await open();
 assert.equal(await address.inputValue(),'');
 assert.deepEqual(calls,[]);
});

for(const width of [1440,1024,390]){
 test('MF01–04/10 A04 775 临时地址不入册，修改对象使选择失效 '+width,async t=>{
  const {page,open,origin,button}=await fixture(t),calls=observe(page);
  await page.setViewportSize({width,height:width===390?844:width===1024?768:940});
  await open();const address=page.getByLabel('收件人',{exact:true});
  await page.getByText(/尚未绑定邮箱/).waitFor();await address.fill('one@example.org');
  await button('＋ 添加材料').click();
  await page.locator('dialog input[type=file]').setInputFiles({name:'限定.txt',mimeType:'text/plain',buffer:Buffer.from('仅本次')});
  await page.locator('dialog dialog label input:checked').waitFor();await button('确定').click();
  await button('移除').waitFor();
  await page.locator('summary').filter({hasText:'补充留言'}).click();
  await page.getByLabel('补充留言',{exact:true}).fill('仅供本次核对');
  assert(await button('移除').isVisible());
  await address.fill('two@example.org');
  assert.equal(await button('移除').count(),0);
  assert(await button('预览邮件').isDisabled());
  await page.keyboard.press('Escape');await open();
  assert.equal(await address.inputValue(),'');
  assert.equal(await page.getByLabel('补充留言',{exact:true}).inputValue(),'仅供本次核对');
  assert.deepEqual((await(await page.request.get(origin+'/api/dispatch/contacts')).json()).items,[]);
  assert.deepEqual(calls,[]);
 });
 test('DS01–09 A01 A06 859 双模式、清除选材、返回与重开 '+width,async t=>{
  const {page,open,button}=await fixture(t),calls=observe(page);
  await page.setViewportSize({width,height:width===390?844:width===1024?768:940});
  await open();await chooseDispatch(page,'manual');
  await button('＋ 添加材料').click();
  await page.locator('dialog input[type=file]').setInputFiles({name:'本次.txt',mimeType:'text/plain',buffer:Buffer.from('样本')});
  await page.locator('dialog dialog label input:checked').waitFor();await button('确定').click();
  await button('移除').waitFor();await chooseDispatch(page,'email');
  assert.equal(await button('移除').count(),0);
  await chooseDispatch(page,'manual');await button('＋ 添加材料').click();
  assert(!await page.getByRole('checkbox',{name:'本次.txt'}).isChecked());
  await page.keyboard.press('Escape');await button('复制说明书').waitFor();
  const dialog=page.locator('dialog[open]');
  assert.deepEqual(await dialog.getByRole('group',{name:'外发方式'}).getByRole('button').allTextContents(),['邮件外发','人工交接']);
  assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().bottom<=innerHeight));
  await page.keyboard.press('Escape');await open();
  assert.equal(await button('人工交接').getAttribute('aria-pressed'),'true');
  assert.deepEqual(calls,[]);
 });
}

for(const [line,again] of [[899,false],[947,true]]){
 test('DS04–05 DS02 A04 完整地址区分同名和重选 '+line,async t=>{
  const {page,open,button}=await fixture(t),calls=observe(page);
  await open();const address=page.getByLabel('收件人',{exact:true});
  for(const mail of ['first@example.org','second@example.org']){
   await button('联系人').click();await addPerson(page,button,'同名',mail);
   assert.equal(await address.inputValue(),mail);
   await address.fill('');
  }
  await button('联系人').click();
  await button('同名 · first@example.org').waitFor();await button('同名 · second@example.org').waitFor();
  const target=again?'second@example.org':'first@example.org';
  await button('同名 · '+target).click();
  assert.equal(await address.inputValue(),target);assert.deepEqual(calls,[]);
 });
}

test('DS06 961 设置深链只提供本机邮箱与联系人管理',async t=>{
 const {page,open}=await fixture(t),calls=observe(page);
 await open();
 const link=page.getByRole('link',{name:'管理邮箱'});
 const [settings]=await Promise.all([page.waitForEvent('popup'),link.click()]);
 await settings.getByRole('heading',{name:'我的邮箱'}).waitFor({timeout:6000});
 await settings.getByRole('heading',{name:'联系人'}).waitFor({timeout:6000});
 assert.doesNotMatch(await settings.locator('body').innerText(),/检查市场连接|配对设备|自动接单/);
 assert.deepEqual(calls,[]);
});

const retired=[
 ['EM01–04 64','task',['preview','send','invite']],
 ['EM11 204','task',['supplement','reply']],
 ['A01 307','device',['pair','enable','pause','unpair']],
 ...['none','ordinary','codex','qoder'].map(tool=>['M03/A02 326 '+tool,'market',['publish'],{tool}]),
 ['EM04 374','task',['cancel'],{mode:'invite'}],
 ['M03 412','market',['publish'],{mode:'directed',confirmed:true}],
 ['M01 434','agent-mail',['check','bind','unbind']],
 ['A01 472','device',['pair','check','refresh']],
 ['Q01 549','market',['publish'],{expiresAt:'2027-01-01T00:00:00Z'}],
 ['Q04 573','device',['queue','refresh']],
 ['Q02 592','market',['publish'],{deadline:'2027-03-14T02:15'}],
 ['P52 611','device',['authorize','resource','report']],
 ['P52 639','market',['remind','publish'],{reminder:true}],
 ['P51 P55 668','device',['resource','report'],{selection:crypto.randomUUID()}],
 ['P56 688','device',['allow','deny']],
 ['S61 S65 707','device',['authorize'],{guest:'tester',purpose:'合成分析'}],
 ['G71 G74 730','device',['authorize'],{project:crypto.randomUUID()}],
 ['W6 758','device',['update','approve','release']],
];
for(const [name,lane,actions,fields] of retired){
 test('A17 停用后旧请求无权执行 '+name,async t=>{
  const {page,item,workspace,origin,open}=await fixture(t),calls=observe(page);
  const root=origin+'/api/tasks/'+item.id;
  const view=async()=> (await page.request.get(root+'/collaboration')).json();
  const before=await view();
  const path={task:root+'/agent-mail',market:origin+'/api/market/'+item.id,device:origin+'/api/agent-mail/device','agent-mail':origin+'/api/agent-mail'}[lane];
  for(const action of actions){
   const res=await page.request.post(path,{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{
    workspaceId:workspace.id,taskId:item.id,operationId:crypto.randomUUID(),action,...fields}});
   assert.equal(res.status(),410,action);assert.match((await res.json()).error.message,/停用/);
  }
  await open();
  assert.doesNotMatch(await page.locator('dialog[open]').innerText(),/仅邀请|交给 Agent|定向安排|开放领取|授权执行|配对设备|自动接单/);
  assert.deepEqual(await view(),before);assert.deepEqual(calls,[]);
 });
}

// EM05–08/EM12 preserve historical identity even after directory changes.
// The new send, application and supplement paths are in dispatch-submission.
for(const [name,change] of [
 ['EM05–08 108',{status:'check'}],['EM12 177',{name:'更名'}],['EM12 192 enabled',{enabled:false}],
 ['EM12 192 email',{email:'new@example.org'}],['EM12 192 key',{key:'other'}],['DS09 936',{status:'unknown'}],
]){
 test('A16 旧邮件只读、原文不执行 '+name,async t=>{
  const {page,button,origin,item}=await fixture(t),calls=observe(page);
  const original={key:'one',name:'原名',email:'old@example.org',rev:1,github:'',preferred:false,enabled:true};
  const entry={key:'first',from:'sender@example.org',at:new Date().toISOString(),subject:'历史邮件主题',kind:'旧委托',
   body:'<img src="/fetch-never"> 原文保留',files:[],status:change.status??'sent',reason:'',actions:[]};
  const thread={contact:original,key:'first',mode:'direct',code:'EM-41',handoffId:null,sync:false,lastSync:null,status:'原记录',entries:[entry]};
  const path=origin+'/api/tasks/'+item.id+'/agent-mail';
  await page.route(path,r=>r.fulfill({json:{from:null,notice:'',contacts:[{...original,...change,rev:2}],threads:[thread]}}));
  page.on('request',r=>{if(r.url().includes('fetch-never'))calls.push('unexpected image');});
  await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
  await button('查看原邮件与附件').click();
  const dialog=page.getByRole('dialog',{name:'查看邮件与附件'});
  assert.match(await dialog.innerText(),/old@example.org/);
  assert.match(await dialog.innerText(),/fetch-never/);
  assert.equal(await dialog.locator('img').count(),0);
  if(name==='DS09 936'&&process.env.AURORA_DISPATCH_EVIDENCE)await page.screenshot({path:join(process.env.AURORA_DISPATCH_EVIDENCE,'legacy.png')});
  assert.doesNotMatch(await dialog.innerText(),/new@example.org|自动执行|发送新版/);
  await button('返回').click();
  if(entry.status==='unknown')assert.equal(await button('外发任务').count(),0);
  await Promise.all([page.waitForResponse(path),button('刷新本地往来').click()]);
  assert.deepEqual(calls,[]);
 });
}

for(const [lane,line] of [['native',969],['market',999],['mail',1020]]){
 test('DS09 A13 A16 跨窗口保留待核，重开和回读失败均不可补投 '+line,async t=>{
  const {page,open,item,workspace}=await fixture(t),calls=observe(page);
  await open();
  const other=await page.context().newPage();other.setDefaultTimeout(6000);
  const second=observe(other);
  await other.goto(page.url());await other.getByRole('button',{name:'外发任务',exact:true}).click();
  const key='aurora.dispatch-check.'+workspace.id+'.'+item.id+'.'+lane;
  await page.evaluate(k=>localStorage.setItem(k,crypto.randomUUID()),key);
  await other.locator('dialog[open]').waitFor({state:'hidden'});
  await page.reload();
  for(const p of [page,other]){
   await p.getByText(lane==='native'?/原执行状态待核/:/未取得提交回执/).first().waitFor();
   assert.equal(await p.getByRole('button',{name:'外发任务',exact:true}).count(),0);
  }
  if(lane!=='native'){
   const path=lane==='market'?'**/api/market/'+item.id:'**/api/tasks/'+item.id+'/agent-mail';
   const verify=page.getByRole('button',{name:lane==='market'?'核对市场派单记录':'核对邮件投递记录'});
   await page.route(path,r=>r.abort());await verify.click();
   await page.getByText(/暂时读不到完整记录/).waitFor();
   assert(await page.evaluate(k=>!!localStorage.getItem(k),key));
   await page.unroute(path);await verify.click();
   await page.getByRole('button',{name:'外发任务',exact:true}).waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   assert.equal(await other.getByRole('button',{name:'外发任务',exact:true}).count(),0);
  }else assert(await page.evaluate(k=>!!localStorage.getItem(k),key));
  assert.deepEqual([...calls,...second],[]);
 });
}

test('EM03 517 必需文件未选时拒绝导出，补选后重新核对且不发送',async t=>{
 const {page,button,workspace,origin}=await fixture(t),calls=observe(page);
 const response=await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{
  workspaceId:workspace.id,operationId:crypto.randomUUID(),name:'补选',initialBrief:{body:'交付样表\n必需文件：样表.txt',references:[],providedBy:''}
 }});
 const {item}=await response.json();
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 await button('外发任务').click();await chooseDispatch(page,'manual');
 const missing=page.getByText(/缺少 样表\.txt/);
 await missing.waitFor();
 for(const name of ['查看','仅下载说明书','复制说明书','导出交接包'])assert.ok(await button(name).isDisabled(),name);
 await button('＋ 添加材料').click();
 await page.locator('dialog input[type=file]').setInputFiles({name:'样表.txt',mimeType:'text/plain',buffer:Buffer.from('原件')});
 await page.locator('dialog dialog label input:checked').waitFor();await button('确定').click();
 await missing.waitFor({state:'detached'});
 for(const name of ['查看','仅下载说明书','复制说明书','导出交接包'])assert.ok(await button(name).isEnabled(),name);
 await button('查看').click();assert.match(await page.locator('dialog dialog pre').innerText(),/样表.txt · 6 字节/);
 assert.deepEqual(calls,[]);
});

test('MF01–08 795 人工转交后重开，以同一委托登记承接和进展，不代替交付或验收',async t=>{
 const {page,button,open,origin,item}=await fixture(t);
 await open();await chooseDispatch(page,'manual');await transfer(page,'合成接收人');
 await page.reload();
 for(const kind of ['accepted','started','progress']){
  await button('登记反馈').click();
  await page.locator('[name=manualFactKind]').selectOption(kind);
  await page.locator('[name=manualFactEvidence]').fill('合成事实 '+kind);
  await button('记录这一事实').click();
  await page.locator('dialog[open]').waitFor({state:'hidden'});
 }
 const state=await (await page.request.get(origin+'/api/tasks/'+item.id+'/collaboration')).json();
 assert.deepEqual(state.facts.map(f=>f.kind),['sent','accepted','started','progress']);
 assert(state.facts.every(f=>f.handoffId===state.currentHandoffId));
 assert.equal(state.item.status,'running');
});

test('A07 refused clipboard and cancelled download never claim delivery, first feedback is user-confirmed',async t=>{
 const {page,button,open,origin,item}=await fixture(t);
 const state=async()=> (await page.request.get(origin+'/api/tasks/'+item.id+'/collaboration')).json();
 await page.context().grantPermissions([],{origin});
 await open();await chooseDispatch(page,'manual');
 await button('复制说明书').click();
 const fallback=page.locator('dialog dialog');
 await fallback.getByText(/复制失败/).waitFor();
 assert.match(await fallback.locator('pre').innerText(),/交付回访概要/);
 await page.keyboard.press('Escape');
 const session=await page.context().newCDPSession(page);
 await session.send('Page.setDownloadBehavior',{behavior:'deny'});
 const [file]=await Promise.all([page.waitForEvent('download'),button('仅下载说明书').click()]);
 assert(await file.failure());
 await session.detach();
 await page.reload();await button('登记交接').click();
 assert.deepEqual((await state()).facts,[]);
 assert.deepEqual((await state()).handoffs,[]);
 await page.getByLabel('实际交给谁').fill('自己 · Mac mini');
 await page.getByText('同时登记收到的反馈',{exact:true}).click();
 const kind=page.getByLabel('反馈类型',{exact:true});
 assert.equal(await kind.inputValue(),'');
 await kind.selectOption('accepted');
 assert(await button('确认登记').isDisabled());
 await page.getByLabel('实际反馈与来源').fill('本人已确认接手这次回访。');
 await button('确认登记').click();
 await page.locator('dialog[open]').first().waitFor({state:'hidden'});
 await page.reload();
 const after=await state();
 assert.deepEqual(after.facts.map(f=>f.kind),['sent','accepted']);
 assert.equal(after.adoptedHandoffId,after.currentHandoffId);
 assert.equal(after.item.status,'queued');
});

test('A15 stop request leaves the first executor active until the stop and access disposition are recorded',async t=>{
 const {page,button,open,origin,item}=await fixture(t);
 const state=async()=> (await page.request.get(origin+'/api/tasks/'+item.id+'/collaboration')).json();
 await open();await chooseDispatch(page,'manual');await transfer(page,'合成甲');
 const first=(await state()).currentHandoffId;
 async function record(kind){
  await button('登记反馈').click();
  await page.locator('[name=manualFactKind]').selectOption(kind);
  await page.locator('[name=manualFactEvidence]').fill('本人向原承接人核对 '+kind);
  if(kind==='stopped')await page.locator('[name=rightsDisposition]').fill('已停止，原访问已撤回');
  await button('记录这一事实').click();
  await page.locator('dialog[open]').waitFor({state:'hidden'});
 }
 await record('accepted');
 await button('请求外部停止').click();
 await page.locator('[name=collaborationMessage]').fill('请确认停止本轮工作。');
 await page.locator('[name=requestAlreadySent]').check();await button('登记已手工发出请求').click();
 await page.locator('dialog[open]').waitFor({state:'hidden'});
 assert.equal((await state()).currentHandoffId,first);
 assert.equal(await button('准备改派草稿').count(),0);assert.equal(await button('另选承接人').count(),0);
 if(process.env.AURORA_DISPATCH_EVIDENCE)await page.screenshot({path:join(process.env.AURORA_DISPATCH_EVIDENCE,'stop-pending.png')});
 await record('stopped');await page.reload();await button('另选承接人').click();
 if(process.env.AURORA_DISPATCH_EVIDENCE)await page.screenshot({path:join(process.env.AURORA_DISPATCH_EVIDENCE,'reassign.png')});
 await chooseDispatch(page,'manual');await transfer(page,'合成乙');
 const next=await state();assert.notEqual(next.currentHandoffId,first);
 assert.equal(next.handoffs[0].state.external,'stopped');assert.equal(next.handoffs[1].predecessorId,first);
 assert.equal(next.handoffs[1].recipient,'合成乙');assert.equal(next.adoptedHandoffId,null);
});
