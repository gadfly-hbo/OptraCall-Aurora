import {chooseDispatch} from './dispatch-controls.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

async function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-agent-mail-ui-'));
 const host=await mailHost(dir);
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 const browser=await chromium.launch({executablePath,headless:true}),errors=[];
 t.after(async()=>{await browser.close();assert.deepEqual(errors,[]);});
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

test('C01/C02 在原设置管理本机对象，停用、恢复、默认和快捷添加回原任务均不发送',async t=>{
 const {page,button,open,origin}=await fixture(t);
 const writes=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/agent-mail'))writes.push(r.postDataJSON().action);});
 await page.goto(origin+'/mail');await button('设置').click();await button('外部协作').click();
 const channels=page.locator('section').filter({has:page.getByRole('heading',{name:'交接渠道与身份'})}).last();
 await channels.waitFor();
 assert.match(await channels.innerText(),/邮箱协作对象/);
 await button('添加协作对象').click();
 await page.getByLabel('名称',{exact:true}).fill('林岚');
 await page.getByLabel('邮箱',{exact:true}).fill('lan@EXAMPLE.org');
 await button('保存对象').click();
 await page.getByText('lan@example.org',{exact:true}).waitFor();
 await button('停用').click();await button('恢复').click();await button('设为默认').click();
 await page.getByText('默认对象',{exact:true}).waitFor();
 await open();
 const channel=page.locator('form[data-channel]');
 await page.locator('form[data-channel=direct]').waitFor();
 await button('联系人').click();await button('仅邀请').first().click();await page.getByLabel('邀请短句',{exact:true}).fill('请问本周可以安排吗？');
 await button('添加对象').click();await page.keyboard.press('Escape');
 assert.equal(await channel.getAttribute('data-channel'),'invite');
 assert.equal(await page.getByLabel('邀请短句',{exact:true}).inputValue(),'请问本周可以安排吗？');
 await button('添加对象').click();
 await page.getByLabel('名称',{exact:true}).fill('林岚');
 await page.getByLabel('邮箱',{exact:true}).fill('other@example.net');
 await button('保存并选用').click();
 await page.getByText('other@example.net',{exact:true}).waitFor();
 assert.equal(await channel.getAttribute('data-channel'),'direct');
 await button('联系人').click();await button('仅邀请').first().click();
 assert.equal(await page.getByLabel('邀请短句',{exact:true}).inputValue(),'');
 assert.deepEqual(writes,['save','save','save','save','save']);
});

test('EM01–EM04 外发确认单提供直发和仅邀请，换渠道清选材，预览绑定同一版本和请求（合成邮件接口）',async t=>{
 const {page,button,open}=await fixture(t);
 const contact={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 const view={from:'sender@example.org',notice:'',contacts:[contact],threads:[]},writes=[];
 await page.route('**/agent-mail',async route=>{
  const r=route.request();if(r.method()==='GET')return route.fulfill({json:view});
  const data=r.postDataJSON();writes.push(data);
  if(data.action==='preview')return route.fulfill({json:{to:contact.email,from:view.from,body:'完整要求与回复说明',subject:'任务委托 · EM-41 · v1',token:'preview-1',warnings:[],files:[{name:'任务说明书.md',contentId:null,size:12,sha256:'0'.repeat(64),text:'完整要求'}]}});
  return route.fulfill({json:view});
 });
 await open();
 const channel=page.locator('form[data-channel]');
 assert.equal(await channel.getAttribute('data-channel'),'direct');
 await button('联系人').click();assert(await button('仅邀请').isVisible());
 await button('林岚 · lan@example.org').click();
 await page.locator('[name=handoffFile]').setInputFiles({name:'触达明细.csv',mimeType:'text/csv',buffer:Buffer.from('汇总,120')});
 await button('保全所选原文件').click();
 const file=page.locator('[name=handoffContent]');await file.waitFor();
 assert.equal(await file.isChecked(),false);
 await file.check();assert.ok(await file.isChecked());
 await button('联系人').click();await button('仅邀请').first().click();assert.equal(await file.count(),0);
 await button('返回直发').click();assert.ok(!await file.isChecked());
 const warnings=page.locator('[name=requirementsConfirmed]');
 await page.locator('dialog').getByText(/准确正文、/).waitFor();
 if(await warnings.count())await warnings.check();
 await button('预览邮件').click();await page.getByRole('heading',{name:'发送前核对'}).waitFor();
 assert.equal(writes.length,1);assert.equal(writes[0].draft.input.expectedBriefVersion,1);
 assert.deepEqual(writes[0].draft.input.contentIds,[]);assert.equal(writes[0].draft.input.recipient,contact.email);
 const dialog=page.getByRole('dialog',{name:'发送前核对'});
 assert.match(await dialog.innerText(),/sender@example.org/);assert.match(await dialog.innerText(),/完整要求与回复说明/);
 await dialog.locator('summary').filter({hasText:'任务说明书.md'}).click();
 await dialog.getByText('完整要求',{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});
 assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth),false);
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='预览邮件');
 await button('预览邮件').click();
 await button('返回修改').click();assert.equal(writes.length,2);
 await button('预览邮件').click();await button('发送任务邮件').click();
 await dialog.waitFor({state:'hidden'});await page.getByRole('dialog',{name:'外发任务',exact:true}).waitFor({state:'hidden'});
 assert.deepEqual(writes.map(x=>x.action),['preview','preview','preview','send']);
 assert.deepEqual(writes[2].draft,writes[3].draft);assert.equal(writes[3].token,'preview-1');
});

test('EM05–08 本机读取不收信，待核须有依据，未知仅可核对，原文不执行（合成邮件接口）',async t=>{
 const {page,button,open}=await fixture(t);
 const contact={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 const writes=[],requests=[];
 const entry={from:contact.email,subject:'任务委托 · EM-41 · v1',at:new Date().toISOString(),files:[],reason:'待核实发件身份',kind:'承接',status:'check',actions:['confirm','exclude'],key:'1',body:'<img src="/fetch-never">【承接】'};
 const thread={contact,key:'one',mode:'direct',code:'EM-41',handoffId:null,sync:false,lastSync:null,status:'待核',entries:[entry,{...entry,key:'2',from:'sender@example.org',status:'unknown',kind:'澄清',reason:'待核对提交结果',actions:['resolve']}]};
 page.on('request',r=>{if(r.url().includes('/fetch-never'))requests.push(r.url());});
 await page.route('**/agent-mail',async route=>{
  if(route.request().method()==='POST')writes.push(route.request().postDataJSON());
  return route.fulfill({json:{contacts:[contact],from:'sender@example.org',notice:'',threads:[thread]}});
 });
 await open();await page.keyboard.press('Escape');
 const dispatch=page.locator('.collaboration-panel');await dispatch.waitFor();await dispatch.getByText('邮件往来',{exact:true}).waitFor();
 assert.match(await dispatch.innerText(),/邮件往来/);
 assert.deepEqual(writes,[]);
 assert.equal(await button('补发原邮件').count(),0);
 await button('核对回信').click();
 const dialog=page.getByRole('dialog');
 assert.match(await dialog.innerText(),/<img src/);
 const confirm=button('按人工核对登记');
 assert.ok(await confirm.isDisabled());
 await page.getByLabel('核对依据或排除原因',{exact:true}).fill('已电话确认本人承接本版');
 assert.ok(await confirm.isDisabled());
 await page.getByLabel(/已在其他可信渠道/).check();
 await confirm.click();await dialog.waitFor({state:'hidden'});
 assert.equal(writes[0].message,'已电话确认本人承接本版');
 await button('收取回信').click();await button('开启回信同步').click();
 await page.waitForFunction(()=>!document.querySelector('.am-history button:disabled'));
 assert.deepEqual(writes.map(x=>x.action),['confirm','sync','toggle']);
 assert.ok(writes.every(x=>x.thread==='one'));assert.equal(writes[2].enabled,true);
 assert.deepEqual(requests,[]);
});

async function acceptedHandoff(t){
 const {page,button,origin,item,workspace}=await fixture(t);
 const root=origin+'/api/tasks/'+item.id;
 async function post(path,fields){
  const r=await page.request.post(root+path,{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),...fields}});
  assert.ok(r.ok(),await r.text());return r.json();
 }
 const prepare=await post('/collaboration/prepare',{expectedRevision:item.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'lan@example.org',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 const handoffId=prepare.handoff.id;
 for(const kind of ['sent','accepted','started']){
  const v=await page.request.get(root+'/collaboration').then(r=>r.json());
  await post('/collaboration/facts',{expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId,kind,evidence:'核验人工事实 '+kind,occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 }
 return {page,button,origin,item,root,handoffId};
}

async function changedMailContact(t,change){
 const {page,button,origin,item,handoffId}=await acceptedHandoff(t);
 const contact={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 const from='sender@example.org',writes=[],current={...contact,rev:2,...change};
 const entry={key:'first',kind:'邮件委托',status:'sent',subject:'原要求',at:new Date().toISOString(),body:'原说明书',from,reason:'',actions:[],files:[]};
 const thread={contact,key:'one',mode:'direct',code:'EM-41',handoffId,sync:false,lastSync:null,status:'执行中',entries:[entry]};
 await page.route('**/agent-mail',r=>{
  if(r.request().method()==='POST'){
   writes.push(r.request().postDataJSON());
   return r.fulfill({json:{to:contact.email,from,body:'新版要求',subject:'任务委托 · EM-42 · v2',token:'preview-2',warnings:[],files:[]}});
  }
  return r.fulfill({json:{contacts:[current],from,notice:'',threads:[thread]}});
 });
 await page.goto(origin+'/tasks/'+item.id);await button('编辑正文').click();
 await page.locator('[name=briefBody]').fill('# 新版要求\n\n补充两组回访明细。');
 await button('保存新版本').click();await page.getByTestId('brief-saved-body').getByRole('heading',{name:'新版要求'}).waitFor();
 await button('外发与进展').click();await page.locator('.am-history').waitFor();
 return {page,button,writes};
}

test('EM12 同一联系人仅修改名称，可核对原邮箱并以当前联系人版本交接新版（合成邮件接口）',async t=>{
 const {page,button,writes}=await changedMailContact(t,{name:'林岚新称'});
 await button('核对并交接新版要求').click();
 const dialog=page.getByRole('dialog');await page.locator('form[data-channel=direct]').waitFor();assert.equal(await button('联系人').count(),0);
 assert.equal(await button('预览邮件').isDisabled(),true);
 assert.equal(await button('重新核对原对象').count(),1);
 assert.match(await dialog.innerText(),/林岚新称 · lan@example.org/);
 await button('重新核对原对象').click();
 await dialog.getByText(/准确正文、/).waitFor();
 const warn=page.locator('[name=requirementsConfirmed]');if(await warn.count())await warn.check();
 await button('预览邮件').click();await page.getByRole('heading',{name:'发送前核对'}).waitFor();
 assert.deepEqual(writes.map(x=>[x.action,x.draft.contact,x.draft.rev,x.draft.input.recipient,x.draft.input.expectedBriefVersion]),[['preview','lan',2,'lan@example.org',2]]);
});

for(const change of [{enabled:false},{email:'other@example.org'},{key:'different'}]){
 test('EM12 变更原对象后保留历史，禁止原信收发与新版沿用 '+Object.keys(change)[0]+'（合成邮件接口）',async t=>{
  const {page,button,writes}=await changedMailContact(t,change);
  const history=page.locator('.am-history');
  assert.equal(await history.getByRole('button',{name:/收取回信|开启回信同步|请求停止/}).count(),0);
  assert.equal(await history.getByRole('button',{name:'查看邮件与附件',exact:true}).count(),1);
  assert.equal(await history.getByRole('link',{name:'前往交付与验收'}).count(),1);
  await button('核对并交接新版要求').click();await page.locator('form[data-channel=direct]').waitFor();assert.equal(await button('联系人').count(),0);
  assert.equal(await button('重新核对原对象').count(),0);
  assert.equal(await button('预览邮件').isDisabled(),true);assert.deepEqual(writes,[]);
 });
}

test('EM11 准确交付原要求内补充，先记本地结论再回原线程，发送失败仍保留缺口（合成邮件接口）',async t=>{
 const {page,button,origin,item,root,handoffId}=await acceptedHandoff(t);
 await page.goto(origin+'/tasks/'+item.id+'?tab=delivery');
 await button('＋ 导入已有成果').click();await page.getByLabel('核对依据',{exact:true}).selectOption('handoff:'+handoffId);
 await page.getByLabel('交付名称',{exact:true}).fill('回访概要');
 await page.getByLabel('成果正文',{exact:true}).fill('合成汇总原件');
 await button('导入并校验本地材料').click();await page.getByRole('dialog').waitFor({state:'hidden'});
 const [delivery]=(await page.request.get(root+'/deliveries').then(r=>r.json())).deliveries;
 const writes=[],entry={key:'final',status:'applied',kind:'交付',from:'lan@example.org',subject:'回访概要',body:'合成汇总原件',files:[],at:new Date().toISOString(),reason:'',actions:['reply'],deliveryId:delivery.id,version:delivery.version};
 const contact={key:'lan',rev:1,name:'林岚',email:entry.from,github:'',type:'person',enabled:true,preferred:false};
 const thread={contact,key:'one',mode:'direct',code:'EM-41',handoffId,sync:false,lastSync:null,status:'已交付',entries:[entry]};
 await page.route('**/agent-mail',async route=>{
  if(route.request().method()==='POST'){
   writes.push(route.request().postDataJSON());
   return route.fulfill({status:409,json:{error:{message:'邮箱暂不可达'}}});
  }
  return route.fulfill({json:{contacts:[contact],from:'sender@example.org',notice:'',threads:[thread]}});
 });
 await button('验收此份交付').click();
 await page.getByLabel('本份结论',{exact:true}).selectOption('supplement');
 const dialog=page.getByRole('dialog');
 await dialog.getByText(/必要原件与准确依据可核/).waitFor();
 const note='请补齐样本明细。';
 await page.getByLabel('验收说明',{exact:true}).fill('测'.repeat(4001));
 await button('记录并发送补充要求').waitFor();
 assert.equal(await button('记录并发送补充要求').isDisabled(),true);
 await page.getByLabel('验收说明',{exact:true}).fill(note);
 assert.match(await dialog.innerText(),/请直接回复原邮件并附上补充成果。/);
 await button('记录并发送补充要求').waitFor();assert.match(await dialog.innerText(),/记录并发送补充要求/);
 assert.match(await dialog.innerText(),/lan@example.org/);
 assert.deepEqual(writes,[]);
 await button('记录并发送补充要求').click();
 await dialog.waitFor({state:'hidden'});
 await page.locator('.acceptance-gap').getByText(note,{exact:true}).waitFor();
 await page.getByText(/邮箱暂不可达/).waitFor();
 assert.deepEqual(writes.map(x=>[x.action,x.thread,x.entry,x.message]),[['reply','one','final',note]]);
 assert.equal(await page.locator('.acceptance-gap').count(),1);
 entry.actions=['gap'];
 thread.entries.push({...entry,key:'accepted',deliveryId:crypto.randomUUID(),subject:'其他已验收',actions:['reply']},
  {...entry,key:'question',kind:'提问',deliveryId:undefined,version:undefined,subject:'待澄清问题',actions:['reply']});
 await page.getByRole('link',{name:'核对邮件往来',exact:true}).click();
 const card=page.locator('.am-history');await card.waitFor();
 const pending=card.locator('article').filter({hasText:'回访概要'}),accepted=card.locator('article').filter({hasText:'其他已验收'});
 assert.equal(await accepted.getByRole('button',{name:'发送已记录的补充要求'}).count(),0);
 assert.equal(await button('回复原邮件').count(),1);
 await pending.getByRole('button',{name:'发送已记录的补充要求'}).click();
 await page.getByLabel('请填入本份验收中已记录的补充要求原文').fill(note);
 await button('返回').click();await dialog.waitFor({state:'hidden'});
 thread.handoffId=crypto.randomUUID();thread.status='原委托已失效';
 await button('刷新本地往来').click();await card.getByText('原委托已失效').waitFor();
 assert.equal(await button('发送已记录的补充要求').count(),0);
 assert.equal(await button('回复原邮件').count(),0);
 assert.equal(await card.getByRole('link',{name:/阅读交付/}).count(),2);
 // A stale mail projection cannot reopen a reply on a completed task.
 const collaboration=await page.request.get(root+'/collaboration').then(r=>r.json());
 collaboration.item.status='done';
 await page.route(root+'/collaboration',r=>r.fulfill({json:collaboration}));
 thread.handoffId=handoffId;thread.status='验收通过 · 已完成';
 await page.reload();
 await card.getByText('验收通过 · 已完成').waitFor();
 assert.equal(await button('发送已记录的补充要求').count(),0);
 assert.equal(await button('回复原邮件').count(),0);
 assert.equal(writes.length,1);
});

async function marketFixture(t){
 const f=await fixture(t),{page,item}=f;
 const route={login:'owner',publisher:123,repo:'owner/private',repositoryId:'X',anchor:'1'.repeat(40)};
 const state={self:'public-demo-book',peer:'public-demo-mini',role:'book',enabled:{codex:false,qoder:false},paused:false,last:null,notice:'',login:'owner',email:'worker@example.org',peerLogin:'worker'};
 const contact={key:'ordinary',rev:7,name:'林岚',email:'lan@example.org',type:'agent',github:'member',preferred:false,enabled:true};
 const deviceWrites=[],published=[],threads=[];
 const ticket={contract:'aurora.market-view/1',route,current:null,intent:null,ops:[],events:[],received:[],taskId:item.id,revision:item.revision};
 await page.route('**/api/market',r=>r.fulfill({json:{contract:'aurora.market-connection/1',route,state:'verified'}}));
 await page.route('**/api/market/'+item.id,async r=>{
  if(r.request().method()==='POST'){
   const body=r.request().postDataJSON();published.push(body);
   if(body.mail?.contact==='ordinary'){
    // Simulate a market receipt by recording the corresponding handoff in this temporary Host.
    const {id,...data}=body.input;
    const response=await page.request.post(f.origin+'/api/tasks/'+id+'/collaboration/prepare',{headers:{Origin:f.origin,'X-Aurora-Request':'1'},data});
    assert.ok(response.ok(),await response.text());
    const receipt=await response.json(),key=receipt.handoff.id,now=new Date().toISOString();
    ticket.revision=receipt.item.revision;
    ticket.current={questions:[],active:key,worker:null,target:321,attempt:0,started:false,stopping:false,offer:null,head:'2'.repeat(40),until:0};
    ticket.ops.push({handoff_id:key,operation:body.operationId,kind:'publish',message:'已发布',checked_at:now,state:'applied'});
    threads.push({contact,mode:'notice',key:'notice-1',code:'NB-01',handoffId:key,sync:false,lastSync:null,status:'市场已发布，提醒待核',entries:[]});
   }
  }
  return r.fulfill({json:ticket});
 });
 await page.route('**/agent-mail',r=>r.fulfill({json:{contacts:[contact],threads,from:'sender@example.org',notice:''}}));
 await page.route('**/agent-mail/device',r=>{
  if(r.request().method()==='POST'){
   const x=r.request().postDataJSON();deviceWrites.push(x);
   if(x.action==='pair')Object.assign(state,{role:x.role,peer:x.peer});
   if(x.action==='unpair')Object.assign(state,{role:null,peer:null});
   if(x.action==='enable')state.enabled[x.tool]=x.enabled;
   if(x.action==='pause')state.paused=x.enabled;
  }
  return r.fulfill({json:state});
 });
 return {...f,state,deviceWrites,published,threads};
}
test('A01 默认关闭，配对后明确启用单一工具、暂停和解除（合成设备接口）',async t=>{
 const {page,button,origin,state,deviceWrites}=await marketFixture(t);
 Object.assign(state,{peer:null,role:null,email:null,peerLogin:null});
 await page.goto(origin+'/mail');await button('设置').click();await button('外部协作').click();
 await page.getByRole('heading',{name:'交接渠道与身份'}).waitFor();
 assert.match(await page.locator('main').innerText(),/设备配对/);
 await button('Mac mini · 接单端').click();
 assert.deepEqual(deviceWrites,[]);
 await page.getByLabel('对端配对码',{exact:true}).fill('public-demo-peer');
 await button('确认配对').click();
 await button('启用 Codex').waitFor();assert.ok(await button('启用 Codex').isDisabled());
 await page.getByLabel(/已核对工具权限与可用额度/).check();await button('启用 Codex').click();
 await button('关闭 Codex').waitFor();
 assert.equal(state.enabled.qoder,false);
 await button('暂停接单').click();await button('恢复接单').waitFor();
 await button('解除配对').click();await button('确认配对').waitFor();
 assert.deepEqual(deviceWrites.map(x=>x.action),['pair','enable','pause','unpair']);
 assert.equal(deviceWrites[1].confirmedBudget,true);
});
for(const mode of ['none','ordinary','codex','qoder'])test('M03/A02 市场定向与本次提醒范围 '+mode+'（合成设备与市场接口）',async t=>{
 const {page,open,button,published}=await marketFixture(t);
 await open();
 await chooseDispatch(page,'directed');
 const dialog=page.getByRole('dialog');
 assert.match(await dialog.innerText(),/发布成功后发送邮件提醒/);
 const recipient=page.getByLabel('市场协作对象',{exact:true}),notice=page.getByLabel('发布成功后发送邮件提醒',{exact:true});
 await recipient.selectOption('mini:codex');
 assert.equal(await notice.isChecked(),false);
 await notice.check();await page.getByLabel(/允许 Mac mini 自动领取并用 Codex/).check();await page.getByLabel('自动接收本轮交付',{exact:true}).check();
 if(mode==='none'){
  await button('开放领取').click();
  assert.equal(await notice.count(),0);assert.equal(await recipient.count(),0);
  await button('定向安排').click();assert.equal(await recipient.inputValue(),'');
  await recipient.selectOption('mini:codex');
  assert(!await notice.isChecked());assert(!await page.getByLabel(/允许 Mac mini 自动领取并用 Codex/).isChecked());
  await notice.check();await page.getByLabel(/允许 Mac mini 自动领取并用 Codex/).check();
  await dialog.locator('[name=handoffNote]').fill('更新选材说明');
  assert.equal(await notice.isChecked(),false);assert.equal(await page.getByLabel(/允许 Mac mini 自动领取并用 Codex/).isChecked(),false);
  assert.equal(await page.getByLabel('自动接收本轮交付',{exact:true}).isChecked(),false);
  await notice.check();
 }
 await notice.uncheck();assert.equal(await page.getByLabel(/允许 Mac mini 自动领取并用 Codex/).isChecked(),false);assert.equal(await page.getByLabel('自动接收本轮交付',{exact:true}).isChecked(),false);
 await notice.check();await recipient.selectOption('ordinary');
 assert.equal(await notice.isChecked(),false);assert.equal(await page.getByLabel(/允许 Mac mini/).count(),0);
 if(mode==='codex'||mode==='qoder')await recipient.selectOption('mini:'+mode);
 if(mode!=='none')await notice.check();
 if(mode==='codex'||mode==='qoder')await page.getByLabel(/允许 Mac mini 自动领取并用/).check();
 if(mode==='codex')await page.getByLabel('自动接收本轮交付',{exact:true}).check();
 await dialog.getByText(/准确正文、/).waitFor();
 const warn=page.locator('[name=requirementsConfirmed]');if(await warn.count())await warn.check();
 assert.deepEqual(published,[]);
 await button('预览发布').click();await button('发送 / 发布到市场').click();await dialog.waitFor({state:'hidden'});
 if(mode==='ordinary'){
  for(const reload of [false,true]){
   if(reload)await page.reload();
   await page.getByText('市场已发布，提醒待核',{exact:true}).waitFor();
   await page.locator('[aria-label="市场记录"]').getByText(/待承接/).waitFor();
   assert.match(await page.locator('.collaboration-history-select').innerText(),/member/);
   assert.equal(await page.getByRole('dialog').count(),0);
  }
 }
 assert.equal(published.length,1);assert.equal(published[0].mode,'directed');
 assert.equal(published[0].input.recipient,['none','ordinary'].includes(mode)?'member':'worker');
 if(mode==='none')assert.equal(Object.hasOwn(published[0],'mail'),false);
 else assert.deepEqual(published[0].mail,mode==='ordinary'?{contact:'ordinary',rev:7,tool:null,execute:false,receive:false}:{contact:'mini',rev:0,tool:mode,schedule:{hours:24,runMinutes:120},execute:true,receive:mode==='codex',self:'public-demo-book',peer:'public-demo-mini'});
});

test('EM04 仅可取消明确未提交且可撤销的原委托与邀请，保留取消依据（合成邮件接口）',async t=>{
 const {page,button,origin,item}=await fixture(t),writes=[];
 const contact={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 const entry={from:'sender@example.org',at:new Date().toISOString(),subject:'原委托',kind:'委托',body:'原要求',files:[],status:'failed',reason:'未提交',actions:['retry','cancel']};
 const threads=['direct','invite','notice','direct','direct'].map((mode,i)=>({
  contact,mode,key:'thread-'+i,code:'EM-'+i,handoffId:null,sync:false,lastSync:null,status:'待核',
  entries:[{...entry,key:'entry-'+i,kind:mode==='invite'?'邀请':'委托',status:i===3?'unknown':'failed',actions:i===4?['retry']:entry.actions}]
 }));
 await page.route('**/agent-mail',async r=>{
  if(r.request().method()==='POST'){
   const x=r.request().postDataJSON();writes.push(x);
   const thread=threads.find(y=>y.key===x.thread);
   thread.status='已取消 · 未发出';
   Object.assign(thread.entries[0],{reason:x.message,status:'excluded',actions:[]});
  }
  return r.fulfill({json:{contacts:[contact],from:entry.from,threads,notice:''}});
 });
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 await page.locator('.am-history').last().waitFor();
 const cancel=button('取消本次发送'),dialog=page.getByRole('dialog');
 assert.equal(await cancel.count(),2);
 await cancel.first().click();await button('返回').click();await dialog.waitFor({state:'hidden'});
 assert.deepEqual(writes,[]);
 for(const i of [0,1]){
  const why='不再向原对象发送 '+i;
  await cancel.first().click();
  assert.match(await dialog.innerText(),/lan@example.org/);
  const confirm=button('确认取消发送');
  await page.getByLabel('取消原因',{exact:true}).fill('  ');
  assert.equal(await confirm.isDisabled(),true);
  await page.getByLabel('取消原因',{exact:true}).fill(why);
  await confirm.click();await dialog.waitFor({state:'hidden'});
  await page.locator('.am-history').nth(i).getByText(why,{exact:true}).waitFor();
  assert.equal(await cancel.count(),1-i);
  assert.deepEqual(writes.map(x=>[x.action,x.entry,x.thread,x.message]),[0,1].slice(0,i+1).map(n=>['cancel','entry-'+n,'thread-'+n,'不再向原对象发送 '+n]));
 }
});

test('M03 换市场对象同时清除已选与待保全材料、执行授权，重开不复用选项（合成设备与市场接口）',async t=>{
 const {page,open,button,published}=await marketFixture(t);
 await open();
 await chooseDispatch(page,'directed');
 const target=page.getByLabel('市场协作对象',{exact:true}),notice=page.getByLabel('发布成功后发送邮件提醒',{exact:true});
 await target.selectOption('mini:codex');
 const file=page.locator('[name=handoffFile]'),picked=page.locator('[name=handoffContent]');
 await file.setInputFiles({name:'原明细.csv',mimeType:'text/csv',buffer:Buffer.from('汇总,120')});
 await button('保全所选原文件').click();await picked.waitFor();
 await file.setInputFiles({name:'未保存资料.csv',mimeType:'text/csv',buffer:Buffer.from('汇总,123')});
 await notice.check();await page.getByLabel(/允许 Mac mini 自动领取并用 Codex/).check();
 await target.selectOption('ordinary');
 assert.equal(await notice.isChecked(),false);
 assert.equal(await picked.isChecked(),false);
 assert.equal(await file.inputValue(),'');
 assert.equal(await button('保全所选原文件').isDisabled(),true);
 await notice.check();
 await button('取消并保留草稿').click();await open();
 assert.equal(await target.inputValue(),'');assert.equal(await notice.isChecked(),false);
 assert.deepEqual(published,[]);
});

test('M01 检查失败保留原邮箱，重新绑定、解除和恢复同步更新配对信息，切换设置不写入',async t=>{
 const {page,origin,button,state,deviceWrites}=await marketFixture(t);
 const writes=[],profile={contacts:[],threads:[],from:'before@example.org',notice:''};
 await page.route('**/agent-mail',r=>{
  if(r.request().method()==='POST'){
   const {action}=r.request().postDataJSON();writes.push(action);
   if(writes.length===1)return r.fulfill({status:400,json:{error:{message:'邮箱授权失效，请重新登录。'}}});
   if(writes.length===2)return r.fulfill({status:400,json:{error:{message:'腾讯邮箱请求受限，预计稍后恢复检查。无需重新授权。'}}});
   if(action==='disconnect'){
    Object.assign(profile,{from:null,notice:'本机已断开，自动同步已停。'});
    Object.assign(state,{self:'',peer:null,peerLogin:null,email:null,role:null});
   }else if(action==='check')Object.assign(profile,{from:'before@example.org',notice:'已核对发件身份，送达需另行确认。'});
  }
  return r.fulfill({json:profile});
 });
 await page.goto(origin+'/mail');await button('设置').click();await button('外部协作').click();
 const mail=page.locator('.agent-mail-settings'),device=page.locator('.am-device');
 await mail.getByText('before@example.org').waitFor();await device.getByText('已配对',{exact:true}).waitFor();
 assert.match(await mail.innerText(),/已绑定 · 待检查/);
 await button('检查连接').click();
 await mail.getByText(/邮箱授权失效/).waitFor();
 assert.match(await mail.innerText(),/检查失败/);assert.match(await mail.innerText(),/before@example.org/);
 await button('重新检查连接').click();
 await mail.getByText(/无需重新授权/).waitFor();
 assert.doesNotMatch(await mail.innerText(),/核对网络和本机专用邮箱的登录授权/);
 await button('重新检查连接').click();
 await mail.getByText('本机身份已核对',{exact:true}).waitFor();
 assert.match(await mail.innerText(),/回信收取/);
 page.once('dialog',async d=>{assert.match(d.message(),/全部自主接单关系/);await d.accept();});
 await button('解除绑定').click();
 await mail.getByText('未连接',{exact:true}).waitFor();
 await device.getByText('未配对',{exact:true}).waitFor();
 await button('检查连接').click();await mail.getByText('本机身份已核对',{exact:true}).waitFor();
 await button('AI 辅助').click();await button('外部协作').click();
 await mail.getByText('before@example.org').waitFor();await device.getByText('未配对',{exact:true}).waitFor();
 assert.deepEqual(writes,['check','check','check','disconnect','check']);assert.deepEqual(deviceWrites,[]);
});

test('A01 配对独立于本机连接，失败后和超过五分钟的旧证据均为未知，检查刷新邮箱不发信',async t=>{
 const {page,origin,button,state}=await marketFixture(t);
 const start=new Date();await page.clock.install({time:start});
 const writes=[],profile={contacts:[],threads:[],from:'sender@example.org',notice:''};
 Object.assign(state,{last:new Date(start.getTime()-301000).toISOString()});
 await page.route('**/agent-mail',r=>{
  if(r.request().method()==='POST')writes.push('mail');
  return r.fulfill({json:profile});
 });
 await page.route('**/agent-mail/device',r=>{
  if(r.request().method()==='POST'){
   writes.push(r.request().postDataJSON().action);
   if(writes.length===2)return r.fulfill({status:400,json:{error:{message:'设备检查未完成'}}});
   profile.notice='邮箱上下文已刷新 '+writes.length;
   state.last=start.toISOString();
  }
  return r.fulfill({json:state});
 });
 await page.goto(origin+'/mail');await button('设置').click();await button('外部协作').click();
 const device=page.locator('.am-device'),mail=page.locator('.agent-mail-settings');
 await device.getByText('已配对',{exact:true}).waitFor();
 assert.match(await device.innerText(),/连接状态未知/);
 assert.match(await device.innerText(),/超过 5 分钟/);
 assert.match(await device.innerText(),/不证明对方在线/);
 assert.deepEqual(writes,[]);
 await button('检查设备').click();
 await device.getByText('本机已连接',{exact:true}).waitFor();
 await mail.getByText(/邮箱上下文已刷新 1/).waitFor();
 await button('检查设备').click();await device.getByText(/设备检查未完成/).waitFor();
 assert.match(await device.innerText(),/连接状态未知/);
 await device.getByRole('button',{name:'重新读取'}).click();
 await page.waitForFunction(()=>!document.querySelector('.am-device button.text-link:disabled'));
 assert.match(await device.innerText(),/连接状态未知/);
 await button('检查设备').click();await device.getByText('本机已连接',{exact:true}).waitFor();
 await mail.getByText(/邮箱上下文已刷新 3/).waitFor();
 await page.clock.fastForward(301000);
 await device.getByText(/超过 5 分钟/).waitFor();
 assert.match(await device.innerText(),/连接状态未知/);
 Object.assign(state,{failed:true,last:new Date(start.getTime()+301000).toISOString()});
 await button('AI 辅助').click();await button('外部协作').click();
 await device.getByText(/最近检查失败/).waitFor();
 assert.match(await device.innerText(),/连接状态未知/);
 assert.deepEqual(writes,['check','check','check']);
});

test('EM03 勾选必需文件后清除上次预览错误，按新选材生成预览，不自动发送',async t=>{
 const {page,button,open}=await fixture(t);
 const contact={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 const view={from:'sender@example.org',notice:'',contacts:[contact],threads:[]},writes=[];
 await page.route('**/agent-mail',route=>{
  if(route.request().method()==='GET')return route.fulfill({json:view});
  const data=route.request().postDataJSON();writes.push(data);
  if(!data.draft?.input.contentIds.length)return route.fulfill({status:400,json:{error:{message:'请勾选必需文件：触达明细.csv'}}});
  return route.fulfill({json:{from:view.from,to:contact.email,subject:'任务委托',body:'完整要求',files:[],token:'review',warnings:[]}});
 });
 await open();await page.locator('form[data-channel=direct]').waitFor();
 await button('联系人').click();await button('林岚 · lan@example.org').click();
 await page.locator('[name=handoffFile]').setInputFiles({name:'触达明细.csv',mimeType:'text/csv',buffer:Buffer.from('合计,120')});
 const uploaded=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/contents');
 await button('保全所选原文件').click();
 const {content}=await (await uploaded).json();
 assert.equal(content.name,'触达明细.csv');
 const file=page.locator('[name=handoffContent]'),dialog=page.getByRole('dialog',{name:'外发任务',exact:true});
 await file.waitFor();assert.equal(await file.isChecked(),false);
 await dialog.getByText(/准确正文、/).waitFor();
 await button('预览邮件').click();
 const warning=dialog.getByText('请勾选必需文件：触达明细.csv',{exact:true});
 await warning.waitFor();
 await file.check();
 assert.equal(await warning.count(),0);
 assert.equal(writes.length,1);
 await button('预览邮件').click();await page.getByRole('heading',{name:'发送前核对'}).waitFor();
 assert.deepEqual(writes.map(x=>x.action),['preview','preview']);
 assert.deepEqual(writes[0].draft.input.contentIds,[]);
 assert.deepEqual(writes[1].draft.input.contentIds,[content.id]);
});

test('Q01 定向时限改选须重授权，指定过期时间阻止外发',async t=>{
 const {page,open,button,published}=await marketFixture(t);
 await open();
 await chooseDispatch(page,'directed');
 await page.getByLabel('市场协作对象',{exact:true}).selectOption('mini:codex');
 const execute=page.getByLabel(/允许 Mac mini 自动领取并用/),receive=page.getByLabel('自动接收本轮交付',{exact:true});
 const details=page.locator('.am-schedule');
 await details.waitFor();
 await page.getByLabel('发布成功后发送邮件提醒').check();await execute.check();await receive.check();
 assert.equal(await details.count(),1);
 assert.equal(await details.getAttribute('open'),null);
 await details.locator('summary').click();
 const duration=page.getByLabel('执行时长上限',{exact:true}),ttl=page.getByLabel('领取有效期',{exact:true});
 assert.equal(await duration.inputValue(),'120');assert.equal(await ttl.inputValue(),'24');
 await ttl.selectOption('custom');await page.getByLabel(/最晚启动时间/).fill('2024-01-01T10:00');
 assert(await button('预览发布').isDisabled());
 assert(!await execute.isChecked()&&!await receive.isChecked());
 await ttl.selectOption('12');await execute.check();await duration.selectOption('480');
 assert(!await execute.isChecked());await execute.check();
 await page.getByText(/准确正文、/).first().waitFor();
 const warn=page.locator('[name=requirementsConfirmed]');if(await warn.count())await warn.check();
 await button('预览发布').click();await button('发送 / 发布到市场').click();await page.getByRole('dialog').waitFor({state:'hidden'});
 assert.deepEqual(published[0].mail.schedule,{hours:12,runMinutes:480});
});
test('Q04 Mini 已核队列、当前执行和超时分开，刷新不启用或派发',async t=>{
 const {page,origin,button,state,deviceWrites}=await marketFixture(t);
 const entry={tool:'codex',title:'核对门店费用',id:'test',priority:'normal',confirmedAt:Date.now()-1000,expiresAt:Date.now()+60000,minutes:240};
 Object.assign(state,{role:'mini',enabled:{qoder:true,codex:true},queue:[entry],current:{...entry,id:'run',title:'七日回访'},timeouts:[{...entry,id:'late',title:'上次交付',draft:false}],last:new Date().toISOString()});
 await page.goto(origin+'/mail');await button('设置').click();await button('外部协作').click();
 const list=page.locator('.am-queue');await list.waitFor();
 assert.match(await list.innerText(),/本机每 60 秒检查/);assert.match(await list.innerText(),/邮箱优先接收推送/);
 assert.match(await list.innerText(),/七日回访/);assert.match(await list.innerText(),/核对门店费用/);
 assert.match(await list.innerText(),/没有可保留/);
 await page.setViewportSize({width:390,height:844});
 assert(await list.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 assert.match(await list.innerText(),/1 项待领取/);
 await button('人工续办').click();
 const modal=page.getByRole('dialog',{name:'人工续办'});
 await modal.waitFor();assert.match(await modal.innerText(),/原领取/);
 await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
 await button('刷新队列').click();assert.deepEqual(deviceWrites,[]);
});

test('Q02 本机时区拒绝夏令时跳过和重复的分钟，接受明确的未来时刻',async t=>{
 const {page,open}=await marketFixture(t);
 const session=await page.context().newCDPSession(page);
 await session.send('Emulation.setTimezoneOverride',{timezoneId:'America/New_York'});
 for(const [day,hour] of [['2027-03-14','02:15'],['2027-11-07','01:15']]){
  await page.clock.setFixedTime(new Date(day+'T05:00:00Z'));
  await open();await chooseDispatch(page,'directed');
  await page.getByLabel('市场协作对象',{exact:true}).selectOption('mini:codex');
  await page.getByLabel('发布成功后发送邮件提醒').check();
  await page.locator('.am-schedule summary').click();
  await page.getByLabel('领取有效期',{exact:true}).selectOption('custom');
  const date=page.getByLabel(/最晚启动时间/),warning=page.getByText(/请选择未来 24/);
  await date.fill(day+'T'+hour);await warning.waitFor();
  await date.fill(day+'T06:30');await warning.waitFor({state:'hidden'});
  assert.match(await page.locator('.am-schedule').innerText(),/GMT-/);
  await page.keyboard.press('Escape');
 }
});

test('P52 单次授权与市场接收分开，资源、查询和工具变更清授权',async t=>{
 const {page,open,state}=await marketFixture(t);
 const resource={kind:'mdn',label:'技术文档',id:crypto.randomUUID(),enabled:true,revision:crypto.randomUUID()};
 state.access={ready:true,requested:true,pending:[],history:[],message:'',catalog:{resources:[resource],at:Date.now(),serial:1,tools:['codex','qoder']}};
 await open();
 await chooseDispatch(page,'directed');
 const who=page.getByLabel('市场协作对象',{exact:true});
 await who.selectOption('mini:codex');
 const mode=page.getByLabel('任务模式',{exact:true});
 assert.equal(await mode.inputValue(),'basic');
 await page.locator('.am-schedule summary').click();
 await mode.selectOption('research');
 const exec=page.getByLabel(/允许 Mac mini 自动领取并用/),recv=page.getByLabel('自动接收本轮交付',{exact:true});
 await page.getByLabel('发布成功后发送邮件提醒').check();
 assert(await exec.isDisabled());
 await page.getByLabel(/技术文档/).check();
 const query=page.getByLabel('公开查询词',{exact:true});
 await query.fill('AbortSignal');
 const share=page.getByLabel(/允许回传核准成果/);assert(!await share.isChecked());await share.check();
 await exec.check();await recv.check();await query.fill('AbortController');
 assert(!await exec.isChecked()&&!await recv.isChecked());
 assert(!await share.isChecked());await share.check();await exec.check();await share.uncheck();
 assert(!await exec.isChecked());await exec.check();assert(await recv.isDisabled());
 await who.selectOption('mini:qoder');
 assert(!await exec.isChecked()&&await exec.isDisabled());
 assert.equal(await mode.inputValue(),'basic');
});

test('P52 Esc retains non-authorizing choices only and permits a reminder without delegated tools',async t=>{
 const {page,state,open,button,published}=await marketFixture(t);
 const resource={kind:'mdn',label:'技术文档',id:crypto.randomUUID(),enabled:true,revision:crypto.randomUUID()};
 state.access={ready:true,requested:true,pending:[],history:[],message:'',catalog:{resources:[resource],at:Date.now(),serial:1,tools:['codex','qoder']}};
 await open();
 await chooseDispatch(page,'directed');
 const who=page.getByLabel('市场协作对象',{exact:true});
 await who.selectOption('mini:qoder');
 const config=page.locator('.am-schedule summary'),mode=page.getByLabel('任务模式',{exact:true});
 await config.click();
 await mode.selectOption('research');
 await page.getByLabel(/技术文档/).check();
 const query=page.getByLabel('公开查询词',{exact:true}),time=page.getByLabel('执行时长上限',{exact:true});
 await query.fill('AbortSignal');await time.selectOption('240');
 const notice=page.getByLabel('发布成功后发送邮件提醒'),share=page.getByLabel(/允许回传核准成果/);
 const exec=page.getByLabel(/允许 Mac mini 自动领取并用/),receive=page.getByLabel('自动接收本轮交付',{exact:true});
 await share.check();await notice.check();await exec.check();await receive.check();
 await page.keyboard.press('Escape');await open();await who.locator('option[value="mini:qoder"]').waitFor({state:'attached'});
 assert.equal(await who.inputValue(),'mini:qoder');await config.click();
 assert.equal(await mode.inputValue(),'research');assert.equal(await query.inputValue(),'AbortSignal');assert.equal(await time.inputValue(),'240');
 for(const x of [notice,share,exec,receive])assert(!await x.isChecked());
 await notice.check();
 await page.getByText(/准确正文、/).first().waitFor();
 const warn=page.locator('[name=requirementsConfirmed]');if(await warn.count())await warn.check();
 await button('预览发布').click();await button('发送 / 发布到市场').click();await page.getByRole('dialog').waitFor({state:'hidden'});
 assert.equal(published.length,1);assert.equal(published[0].mail.execute,false);
 assert(!('access' in published[0].mail)&&!('schedule' in published[0].mail)&&!('executionDraft' in published[0].input));
});

test('P51 P55 selected resource and report references pass the real common request parser',async t=>{
 const {page,state,origin,button,deviceWrites}=await marketFixture(t);
 const resource={kind:'mdn',label:'技术文档',id:crypto.randomUUID(),enabled:true,revision:crypto.randomUUID()};
 const report={id:crypto.randomUUID(),name:'测试.md',at:new Date().toISOString(),size:3,sha:'A'.repeat(64),stage:false};
 Object.assign(state,{role:'mini',access:{reports:[report],ready:true,requested:true,pending:[],history:[],message:'',catalog:{resources:[resource],at:Date.now(),serial:1,tools:['qoder']}}});
 await page.goto(origin+'/mail');await button('设置').click();await button('外部协作').click();
 const panel=page.locator('details.am-access');await panel.locator('summary').first().click();
 await panel.getByRole('button',{name:'停用',exact:true}).click();
 await panel.locator('details summary').filter({hasText:'本机报告'}).click();
 await panel.getByRole('button',{name:'在本机核对原文'}).click();
 await panel.getByText(/原件已变化/).waitFor();
 assert.deepEqual(deviceWrites.map(x=>x.action),['toggleSource','report']);
 for(const data of deviceWrites){
  // The actual trial Host is unpaired. It must reject at device authorization, not request parsing.
  const response=await page.request.post(origin+'/api/agent-mail/device',{headers:{Origin:origin,'X-Aurora-Request':'1'},data});
  assert.equal((await response.json()).error.code,'MAIL_UNAVAILABLE');
  assert.equal(data.selection,data.action==='report'?report.id:resource.id);
 }
});

test('P56 both choices from the dispatch page reach device authorization through the real HTTP parser',async t=>{
 const {page,origin,item,button,state,deviceWrites,threads}=await marketFixture(t);
 const notice=crypto.randomUUID(),request=crypto.randomUUID();
 const resources=['mdn','web'].map(kind=>({kind,label:kind,id:crypto.randomUUID(),enabled:true,revision:crypto.randomUUID()}));
 const pending=[{title:'标准资料调研',tool:'qoder',share:false,sequence:1,notice,job:item.id,request,resource:resources[1].id,reason:'需第二来源',serial:5,until:Date.now()+90000}];
 state.access={ready:true,requested:true,pending,history:[],message:'',catalog:{resources,at:Date.now(),serial:5,tools:['qoder']}};
 threads.push({key:notice,code:'校验',entries:[],contact:{type:'agent',key:'mini',rev:0,github:'worker',enabled:true,preferred:false,name:'Mac mini',email:'worker@example.org'},mode:'notice',handoffId:null,status:'已发出',hosting:{authorization:notice,expiresAt:Date.now()+360000,minutes:120,priority:'normal',stage:'已领取',timed:false,access:{mode:'research',serial:5,resources:[resources[0].id],query:'AbortSignal',confirmed:true,share:false}}});
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 for(const allow of [true,false]){
  const posted=page.waitForRequest(r=>r.url().endsWith('/agent-mail/device')&&r.method()==='POST');
  await button(allow?'允许本次':'拒绝').click();
  const data=(await posted).postDataJSON();
  assert.deepEqual([data.action,data.selection,data.allow],['decide',request,allow]);
  const response=await page.request.post(origin+'/api/agent-mail/device',{headers:{Origin:origin,'X-Aurora-Request':'1'},data});
  assert.equal((await response.json()).error.code,'MAIL_UNAVAILABLE');
 }
 assert.equal(deviceWrites.length,2);
});

test('S61 S65 changing data purpose or guest clears authorization, no silent model access',async t=>{
 const {page,open,state}=await marketFixture(t);
 const resources=['dataset','output','guest'].map((kind,i)=>({kind,label:['门店明细','分析成果','离线环境'][i],id:crypto.randomUUID(),enabled:true,revision:crypto.randomUUID()}));
 state.access={ready:true,requested:true,pending:[],history:[],message:'',catalog:{resources,at:Date.now(),serial:1,tools:['codex','qoder']}};
 await open();await chooseDispatch(page,'directed');
 await page.getByLabel('市场协作对象',{exact:true}).selectOption('mini:codex');
 await page.locator('.am-schedule summary').click();
 const mode=page.getByLabel('任务模式',{exact:true});
 assert.equal(await mode.locator('[value=analysis]').count(),1);
 await mode.selectOption('analysis');
 const visible=page.getByLabel('模型读取范围',{exact:true}),exec=page.getByLabel(/允许 Mac mini 自动领取并用/);
 assert.equal(await visible.inputValue(),'local');
 await page.getByLabel('发布成功后发送邮件提醒').check();
 for(const r of resources)await page.getByLabel(new RegExp(r.label+' · ')).check();
 assert(await exec.isDisabled());
 await page.getByLabel(/允许本轮在隔离环境计算/).check();
 await exec.check();assert(await page.getByLabel(/允许回传核准成果/).isDisabled());
 await visible.selectOption('aggregate');await page.getByText(/相差 1–9 人时暂停披露/).waitFor();assert(!await exec.isChecked());
 await page.getByLabel(/允许本轮在隔离环境计算/).check();await exec.check();
 await page.getByLabel('隔离解释器').selectOption('shell');assert(!await exec.isChecked());
 await visible.selectOption('model');assert(await exec.isDisabled());
});

test('G71 G74 project grants spell out immutable scope, never cascade writes upwards or restore consent',async t=>{
 const {page,open,state}=await marketFixture(t);
 const base='a'.repeat(40),project={repo:'owner/order',base,owner:7,repository:8,issue:9,issueHash:'b'.repeat(64),
  max:'pr',ci:true,scope:['src/a.py','tests/test_a.py'],write:['src/a.py','tests/test_a.py']};
 const resources=['project','guest'].map((kind,i)=>({kind,label:i?'客体':'订单',...(i?{}:{project}),id:crypto.randomUUID(),enabled:true,revision:crypto.randomUUID()}));
 state.access={ready:true,requested:true,pending:[],history:[],message:'',catalog:{resources,at:Date.now(),serial:1,tools:['codex','qoder']}};
 await open();await chooseDispatch(page,'directed');
 const label=s=>page.getByLabel(s,{exact:typeof s==='string'});
 await label('市场协作对象').selectOption('mini:codex');
 await page.locator('.am-schedule summary').click();
 const mode=label('任务模式');
 assert.equal(await mode.locator('[value=development]').count(),1);
 await mode.selectOption('development');
 await label('发布成功后发送邮件提醒').check();
 for(const r of resources)await label(new RegExp(r.label+' · ')).check();
 const exec=label(/允许 Mac mini 自动领取并用/);
 assert(await exec.isDisabled());
 assert((await page.locator('.am-access-summary').innerText()).includes(base));
 await label(/允许所选模型读取工程/).check();
 await exec.check();
 const edit=label('修改独立副本'),commit=label('提交本地任务分支'),push=label('推送指定任务分支'),pr=label('通过项目门禁后创建 PR');
 assert(await pr.isDisabled());assert(await commit.isDisabled());
 await edit.check();assert(!await exec.isChecked());
 await commit.check();await push.check();await pr.check();await exec.check();
 await commit.uncheck();assert(!await pr.isChecked());assert(!await push.isChecked());assert(!await exec.isChecked());
 await mode.selectOption('basic');assert.equal(await edit.count(),0);
});

test('W6 device updates, single approval and release return to the original dispatch without applying anything',async t=>{
 const {page,origin,item,button,state,deviceWrites}=await marketFixture(t);
 const job=item.id,notice=crypto.randomUUID(),until=Date.now()+90000;
 state.access={ready:true,requested:true,history:[],message:'',catalog:{resources:[],at:Date.now(),serial:1,tools:['codex']},
  pending:[{job,notice,title:'原申请',tool:'codex',request:crypto.randomUUID(),resource:'network',until}],
  updates:[{id:notice,job,at:Date.now(),message:'已登记'}],
  releases:[{offer:{job,notice,request:crypto.randomUUID(),sequence:1,until},state:'pending'}]};
 for(const label of ['到原任务核对权限或停止','回原单核对放行','回原单查看进展']){
  await page.goto(origin+'/mail');
  await button('查看待处理事项').click();
  await page.getByText(/3 项设备进展与申请/).waitFor();
  await button(label).click();
  await page.waitForURL(origin+'/tasks/'+job+'?tab=dispatch');
 }
 assert.deepEqual(deviceWrites,[]);
});

for(const width of [1440,1024,390])test('MF01–04/10 直接填写本次地址、默认只发、改地址清除许可 '+width,async t=>{
 const {page,open}=await fixture(t);
 await page.setViewportSize({width,height:844});
 await page.addInitScript(theme=>localStorage.setItem('aurora.device',JSON.stringify({theme})),width===390?'dark':'light');
 await page.route('**/agent-mail',r=>r.fulfill({json:{contacts:[],threads:[],from:'sender@example.org',notice:''}}));
 await open();
 assert.equal(await page.locator('form[data-channel]').getAttribute('data-channel'),'direct');
 const dest=page.getByLabel('收件人邮箱',{exact:true}),sync=page.getByLabel(/自动同步本次任务/);
 await dest.fill('once@example.org');assert.equal(await sync.isChecked(),false);
 await sync.check();await dest.fill('new@example.org');assert.equal(await sync.isChecked(),false);
 assert(await page.getByRole('button',{name:'更多方式',exact:true}).isVisible());
 assert(await page.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 for(const kind of ['manual','copy']){
  await chooseDispatch(page,kind);
  assert.equal(await sync.count(),0);
 }
 await page.keyboard.press('Escape');
 await page.locator('dialog[open]').waitFor({state:'hidden'});
});

test('MF01–08 原任务直发与普通回复 · 真实 Host 与隔离邮箱，重开后人工登记成果',async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const dir=mkdtempSync(join(tmpdir(),'mail-first-'));
 const out=[],inbox=[],from='dispatch@example.org',to='reader@example.org';
 let calls=0;
 const host=await startLocalHost({dataDir:dir,port:0,modelEnvironment:{},cloudEnvironment:{},mailTransport:{
  async me(){return from;},async send(x){out.push(x);},async list(){calls++;return inbox;},async read(id){return inbox.find(x=>x.id===id);},
  async download(){return Buffer.from('项目,件数\n合计,120');}
 }});
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const workspaceId=host.workspace.id;
 const task=host.management.createTask({workspaceId,operationId:crypto.randomUUID(),name:'门店回访汇总',initialBrief:{
  body:'请整理三家门店的回访人数，按门店列出明细和总计。交付汇总表，验收时逐行核对合计。',providedBy:'',references:[]}});
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 page.setDefaultTimeout(5500);
 const button=name=>page.getByRole('button',{name,exact:true});
 const shot=async name=>{if(process.env.MF_SHOTS)await page.screenshot({path:join(process.env.MF_SHOTS,name+'.png')});};
 await page.goto(host.origin+'/tasks/'+task.id+'?tab=dispatch');
 await button('外发任务').click();await button('检查连接').click();
 await page.getByText(/发件人.*dispatch/).first().waitFor();
 await page.getByLabel('收件人邮箱').fill(to);
 await page.locator('dialog').getByText(/准确正文、/).waitFor();
 const warnings=page.locator('[name=requirementsConfirmed]');
 if(await warnings.count())await warnings.check();
 await shot('compose');
 await button('预览邮件').click();
 await page.getByText(/仅主动收取回信/).waitFor();
 await shot('preview');
 await button('发送任务邮件').click();
 await button('收取回信').waitFor();assert.equal(calls,0);
 assert.equal(out.length,1);assert.equal(out[0].to,to);
 for(const [kind,text] of [['承接','我可以承接，预计明天交付。'],['进展','已核对两家，第三家正在汇总。'],['交付','东区 46 人，西区 38 人，南区 36 人，合计 120 人。']]){
  inbox.push({from:to,to:[from],subject:'Re: '+out[0].subject,id:crypto.randomUUID(),time:Date.now(),body:text+'\n> 原任务说明书',
   attachments:kind==='交付'?[{id:'csv',name:'明细.csv',size:Buffer.byteLength('项目,件数\n合计,120')}]:[],messageId:null,references:[],replyTo:null});
  await button('收取回信').click();
  if(kind==='交付'){
   await button('已核对权限，收取原件').click();
   await button('已核对权限，收取原件').waitFor({state:'hidden'});
   await page.reload();
  }
  await button('核对回信').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText(text,{exact:true}).waitFor();
  assert.equal(await dialog.locator('[aria-pressed=true]').count(),0);
  if(kind==='承接'){
   await button('暂不登记').click();await button('核对回信').click();
  }
  await dialog.getByRole('button',{name:kind,exact:true}).click();
  assert(await button('登记'+kind).isDisabled());
  if(kind==='进展')await page.getByLabel(/明确开工/).check();
  await button('已电话核实').click();
  await shot(kind);
  await button('登记'+kind).click();
  await button('核对回信').waitFor({state:'hidden'});
  if(kind==='进展')assert.equal(host.management.collaboration.view(workspaceId,task.id).item.status,'running');
 }
 await button('开启回信同步').waitFor();
 assert.equal(calls,3);assert.equal(out.length,1);
 assert.equal(host.management.collaboration.view(workspaceId,task.id).item.status,'review');
 await shot('review');
});

for(const width of [1440,1024,390])test('DS01–09 三入口切换只准备不投递，邀请和手工均清除旧许可 '+width,async t=>{
 const {page,open,button}=await fixture(t);
 await page.setViewportSize({width,height:width===1440?940:width===1024?768:844});
 const writes=[];
 const contact={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 await page.route('**/agent-mail',r=>{
  if(r.request().method()!=='GET')writes.push(r.request().postDataJSON().action);
  return r.fulfill({json:{from:'sender@example.org',notice:'',contacts:[contact],threads:[]}});
 });
 await open();
 const tabs=page.getByRole('group',{name:'外发方式'});
 assert.deepEqual(await tabs.getByRole('button').allTextContents(),['发给邮箱','交给 Agent','更多方式']);
 assert.equal(await button('发给邮箱').getAttribute('aria-pressed'),'true');
 const addr=page.getByLabel('收件人邮箱'),sync=page.getByLabel(/自动同步本次任务/);
 await addr.fill('trial@example.net');await sync.check();
 await button('联系人').click();await button('仅邀请').click();
 assert.equal(await sync.count(),0);assert.equal(await page.locator('[name=handoffFile]').count(),0);
 await page.getByLabel('邀请短句',{exact:true}).fill('请问本周方便吗？');
 await page.keyboard.press('Escape');await open();
 assert.equal(await page.getByLabel('邀请短句',{exact:true}).inputValue(),'请问本周方便吗？');
 await button('返回直发').click();assert(!await sync.isChecked());
 await button('交给 Agent').click();await page.getByLabel('搜索接单对象').fill('无此对象');
 await button('清空搜索').click();await button('更多方式').click();
 assert.equal(await page.locator('[name=handoffRecipient]').count(),0);
 await button('手工交接').click();await page.locator('[name=handoffRecipient]').fill('本地交接');
 await page.locator('[name=handoffFile]').setInputFiles({name:'名单.csv',mimeType:'text/csv',buffer:Buffer.from('样本,120')});
 await button('保全所选原文件').click();
 const file=page.locator('[name=handoffContent]');
 await file.waitFor();assert(await file.isChecked());
 await page.locator('[name=handoffRecipient]').fill('另一位');
 assert(!await file.isChecked());await file.check();
 await button('复制／导出').click();assert(!await file.isChecked());
 await button('预览材料').click();await button('准备手工交接材料').waitFor();
 await page.keyboard.press('Escape');await button('发给邮箱').click();
 assert(!await sync.isChecked());assert(!await file.isChecked());
 assert.equal(await page.locator('[name=handoffChannel]').count(),0);
 assert(await page.locator('dialog[open]').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 assert.deepEqual(writes,[]);
});

test('DS04–05 本机不依赖邮箱，改选同名对象清空旧约定，按所选绑定唯一提交',async t=>{
 const {page,button,open}=await fixture(t);
 const sent=[],mail=[],peer={name:'本机',peer:'another@example.org',binding:'bound-peer',role:'sender',held:false,ready:true,enabled:['codex'],paused:['qoder'],pending:[],revision:'b1'};
 await page.addInitScript(()=>localStorage.setItem('aurora.device',JSON.stringify({theme:'dark'})));
 const data={local:{enabled:['codex'],revision:'here-1',states:{codex:'已启用',qoder:'需登录'}},peers:[peer],jobs:[],binding:'bound-peer'};
 await page.route('**/agent-mail',r=>{if(r.request().method()!=='GET')mail.push(r.request().method());return r.fulfill({json:{from:'',threads:[],contacts:[],notice:''}});});
 await page.route('**/agent-mail/native',r=>{
  const req=r.request().postDataJSON();
  if(req.action!=='view')sent.push(req);
  return r.fulfill({json:data});
 });
 await open();await button('交给 Agent').click();
 const list=page.locator('.mm-list');
 const local=list.getByText('当前电脑 · 不发邮件',{exact:true});
 await local.waitFor();assert.equal(await list.getByText('本机',{exact:true}).count(),2);
 assert.ok(await list.getByText('Qoder · 需登录',{exact:true}).isDisabled());
 await list.locator('.am-row').filter({hasText:peer.peer}).getByRole('button',{name:/Codex/}).click();
 await page.getByLabel('允许回传').selectOption('result.csv');
 await button('更换对象').click();
 await list.locator('.am-row').filter({hasText:'当前电脑'}).getByRole('button',{name:/Codex/}).click();
 assert.equal(await page.getByLabel('允许回传').inputValue(),'');
 const selected=list.locator('button[aria-pressed=true]');
 await selected.hover();
 const contrast=await selected.evaluate(el=>{
  const luminance=rgb=>rgb.match(/\d+/g).slice(0,3).map(Number).reduce((sum,n,i)=>{
   const v=n/255;
   return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  },0);
  const style=getComputedStyle(el),a=luminance(style.color),b=luminance(style.backgroundColor);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 });
 assert.ok(contrast>=4.5,'所选工具文字对比度 '+contrast);
 await button('交给本机执行').click();await page.locator('dialog[open]').waitFor({state:'hidden'});
 assert.deepEqual(sent.map(x=>[x.action,x.binding,x.revision,x.order.tool,x.order.output]),[['send','local','here-1','codex','']]);
 assert.deepEqual(mail,[]);
});

test('DS09 原委托首封投递待核时不能换通道补发',async t=>{
 const {page,button,origin,item}=await fixture(t);
 const person={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 const entry={from:'sender@example.org',at:new Date().toISOString(),subject:'任务委托',kind:'邮件委托',body:'原要求',files:[],status:'unknown',reason:'待核',actions:['resolve'],key:'first'};
 const pending={contact:person,key:'one',mode:'direct',code:'EM-41',handoffId:null,sync:false,lastSync:null,status:'待核对提交结果',entries:[entry]};
 await page.route('**/agent-mail',r=>r.fulfill({json:{from:'sender@example.org',contacts:[person],threads:[pending],notice:''}}));
 await page.goto(origin+'/tasks/'+item.id+'?tab=dispatch');
 await page.getByText('待核对提交结果',{exact:true}).first().waitFor();
 assert.equal(await button('外发任务').count(),0);
});

test('DS02 重选同一联系人仍能核对来源和预览',async t=>{
 const {page,open,button}=await fixture(t);
 const contact={key:'lan',rev:1,name:'林岚',email:'lan@example.org',github:'',type:'person',enabled:true,preferred:false};
 await page.route('**/agent-mail',r=>r.fulfill({json:{from:'sender@example.org',contacts:[contact],threads:[],notice:''}}));
 await open();
 for(let i=0;i<2;i++){
  await button('联系人').click();await button('林岚 · lan@example.org').click();
  const ack=page.locator('[name=requirementsConfirmed]');
  await ack.or(button('预览邮件').and(page.locator(':enabled'))).first().waitFor({timeout:2000});
  if(await ack.count())await ack.check();
  assert(await button('预览邮件').isEnabled());
 }
});

test('DS06 市场未连接时直接定位外部协作设置',async t=>{
 const {page,open,button}=await fixture(t);
 await open();await button('更多方式').click();await button('GitHub 任务市场').click();
 const link=page.getByRole('link',{name:'打开市场设置'});
 const [settings]=await Promise.all([page.context().waitForEvent('page',{timeout:5000}),link.click({timeout:3000})]);
 await settings.getByRole('button',{name:'检查市场连接'}).waitFor({timeout:4000});
});

test('DS09 Agent 提交失联，跨窗口、重开和回读失败不允许补投，只核本地记录',async t=>{
 const {page,open,button}=await fixture(t);
 const data={local:{enabled:['codex','qoder'],states:{codex:'已启用',qoder:'已启用'},revision:'here-1'},peers:[],jobs:[],binding:''};
 let sends=0,recovered=false;
 await page.context().route('**/agent-mail/native',r=>{
  if(r.request().postDataJSON().action==='send')sends++;
  return sends&&!recovered?r.abort():r.fulfill({json:data});
 });
 await open();
 const other=await page.context().newPage();other.setDefaultTimeout(4000);
 await other.goto(page.url());await other.getByRole('button',{name:'外发任务',exact:true}).first().click();
 await button('交给 Agent').click();await button('本机 · Codex').click();await button('交给本机执行').click();
 const verify=button('核对 Agent 派单记录');
 await verify.waitFor({timeout:3000});
 await other.getByRole('button',{name:'核对 Agent 派单记录'}).waitFor();
 for(const p of [page,other]){
  assert.equal(await p.locator('dialog[open]').count(),0);
  assert.equal(await p.getByRole('button',{name:'外发任务',exact:true}).count(),0);
 }
 await page.reload();await verify.waitFor();
 const failed=page.waitForEvent('requestfailed',r=>r.url().endsWith('/agent-mail/native'));
 await verify.click();await failed;
 assert.equal(await button('外发任务').count(),0);
 recovered=true;await verify.click();await button('外发任务').first().waitFor();
 assert.equal(await other.getByRole('button',{name:'外发任务',exact:true}).count(),0);
 await other.getByRole('button',{name:'核对 Agent 派单记录'}).click();
 await other.getByRole('button',{name:'外发任务',exact:true}).first().waitFor();
 assert.equal(sends,1);
});

test('DS09 市场发单失联不重复发布，不换方式绕过，核对不访问 GitHub',async t=>{
 const {page,open,button,item}=await fixture(t);
 const route={repo:'lab/private',login:'dev',publisher:1,repositoryId:'fake',anchor:'fixed'};
 let sends=0,recovered=false;
 await page.route('**/api/market',r=>r.fulfill({json:{contract:'aurora.market-connection/1',route,state:'verified'}}));
 await page.route('**/api/market/'+item.id,r=>{
  if(r.request().method()==='POST')sends++;
  if(sends&&!recovered)return r.abort();
  return r.fulfill({json:{contract:'aurora.market-view/1',taskId:item.id,route,revision:item.revision,current:null,intent:null,events:[],received:[],ops:[]}});
 });
 await open();await button('更多方式').click();await button('GitHub 任务市场').click();await button('开放领取').click();
 const ack=page.locator('[name=requirementsConfirmed]');
 await ack.or(button('预览发布').and(page.locator(':enabled'))).first().waitFor();
 if(await ack.count())await ack.check();
 await button('预览发布').click();await button('发送 / 发布到市场').click();
 const verify=button('核对市场派单记录');await verify.waitFor({timeout:2500});
 assert.equal(await page.locator('dialog[open]').count(),0);assert.equal(await button('外发任务').count(),0);
 recovered=true;await verify.click();await button('外发任务').first().waitFor();
 assert.equal(sends,1);
});

test('DS09 邮件提交回执失联后只核本地，已知拒绝允许修正',async t=>{
 const {page,open,button}=await fixture(t);
 const view={from:'sender@example.org',notice:'',contacts:[],threads:[]};
 const actions=[];
 await page.route('**/agent-mail',r=>{
  if(r.request().method()==='GET')return r.fulfill({json:view});
  const x=r.request().postDataJSON();actions.push(x.action);
  if(x.action==='preview')return r.fulfill({json:{to:'partner@example.org',from:view.from,body:'回访要求',subject:'任务委托',token:'t',warnings:[],files:[]}});
  return actions.length===2?r.fulfill({status:409,json:{error:{message:'收件人已变化'}}}):r.abort();
 });
 await open();await page.getByLabel('收件人邮箱').fill('partner@example.org');
 const ack=page.locator('[name=requirementsConfirmed]');
 await ack.or(button('预览邮件').and(page.locator(':enabled'))).first().waitFor();
 if(await ack.count())await ack.check();
 await button('预览邮件').click();await button('发送任务邮件').click();
 await page.getByText('收件人已变化',{exact:true}).first().waitFor();
 await button('返回修改').click();await button('预览邮件').click();await button('发送任务邮件').click();
 const verify=button('核对邮件投递记录');await verify.waitFor();
 await page.reload();await verify.waitFor();assert.equal(await button('外发任务').count(),0);
 await verify.click();await button('外发任务').first().waitFor();
 assert.deepEqual(actions,['preview','send','preview','send']);
});
