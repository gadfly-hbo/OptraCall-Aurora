import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {startLocalHost} from '../../src/server/local-host.ts';

test('D12/D16 device selection clears files, Esc never sends, existing external form remains',async t=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-direct-ui-'));
 const h=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{}});
 let browser;
 t.after(async()=>{await browser?.close();await h.close();rmSync(dir,{recursive:true,force:true});});
 const w=h.workspace.id;
 const task=h.management.createTask({workspaceId:w,operationId:randomUUID(),name:'区域销售核对',initialBrief:{body:'请核对并交付汇总。',references:[],providedBy:''}});
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const p=await browser.newPage({viewport:{width:390,height:844}});
 const button=name=>p.getByRole('button',{name,exact:true}).first();
 const actions=[];
 await p.route('**/api/my-devices',async route=>{
  actions.push(route.request().postDataJSON().action);
  await route.fulfill({json:{jobs:[],peers:[{key:'test',name:'书房',receiver:false,agents:['codex','qoder'],online:false,paused:false}],issue:''}});
 });
 await p.goto(h.origin+'/tasks/'+task.id+'?tab=dispatch');
 await button('外发任务').click();
 await button('我的设备').click();
 const select=p.locator('dialog .dv select').first();
 await select.selectOption({index:1});
 await p.getByLabel('添加文件').setInputFiles({name:'销售.csv',mimeType:'text/csv',buffer:Buffer.from('x,y\n1,2\n')});
 await button('移除').waitFor();
 assert.ok(await button('上线后发送并执行').isEnabled());
 await select.selectOption({index:2});
 assert.equal(await button('移除').count(),0);
 await button('外部协作').click();
 await p.locator('[name=handoffChannel]').first().waitFor();
 await p.keyboard.press('Escape');
 await p.locator('dialog[open]').waitFor({state:'hidden'});
 assert.deepEqual([...new Set(actions)],['view']);
 assert.equal(h.management.collaboration.view(w,task.id).handoffs.length,0);
});

test('D21/22/24 private pairing only and emergency revoke can be cancelled',async t=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-discovery-ui-'));
 const h=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{}});
 let browser;
 t.after(async()=>{await browser?.close();await h.close();rmSync(dir,{recursive:true,force:true});});
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const p=await browser.newPage({viewport:{width:390,height:844}});
 const button=name=>p.getByRole('button',{name,exact:true}).first();
 const actions=[];
 const view={jobs:[],issue:'',peers:[
  {key:'test',short:'abcdef',name:'我的 Mac',receiver:true,agents:['qoder'],authorized:['qoder','codex'],online:true,paused:false,last:Date.now()}]};
 await p.route('**/api/my-devices',async route=>{
  const x=route.request().postDataJSON();
  if(x.action!=='view')actions.push(x);
  if(x.action==='revoke')view.peers=[];
  await route.fulfill({json:view});
 });
 await p.goto(h.origin+'/settings');
 await button('我的设备').click();
 await button('添加设备').click();
 await button('创建一次性邀请').waitFor();
 assert.equal(await p.getByLabel('连接方式').count(),0);
 assert.equal(await p.getByText(/局域网|查找附近设备/).count(),0);
 assert.deepEqual(actions,[]);
 await p.keyboard.press('Escape');
 await button('管理').click();
 assert.ok(await p.getByLabel('Codex',{exact:true}).isChecked());
 // Another tab revokes a tool while this user only edits the name.
 view.peers[0].authorized=['qoder'];
 view.peers[0].name='另一窗口已变更';
 await p.getByText('另一窗口已变更',{exact:true}).first().waitFor();
 await p.getByLabel('设备名称').fill('新名字');
 await button('保存设置').click();
 await p.locator('dialog[open]').waitFor({state:'hidden'});
 assert.deepEqual(actions.map(x=>x.action),['rename']);
 await button('管理').click();
 assert.ok(!await p.getByLabel('Codex',{exact:true}).isChecked());
 for(const action of ['解除配对','紧急撤销']){
  const color=await button(action).evaluate(e=>getComputedStyle(e).color);
  assert.equal(color,'rgb(177, 62, 74)');
 }
 p.once('dialog',d=>d.dismiss());
 await button('紧急撤销').click();
 assert.deepEqual(actions.map(x=>x.action),['rename']);
 p.once('dialog',d=>d.accept());
 await button('紧急撤销').click();
 await p.getByText(/还没有配对设备/).waitFor();
 assert.deepEqual(actions.at(-1),{action:'revoke',peer:'test',confirmed:true});
});

test('DA03 / DA04 channel isolation, changing the tool or the scope clears consent',async t=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-device-access-'));
 const h=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{}});
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();await h.close();rmSync(dir,{recursive:true,force:true});});
 const task=h.management.createTask({workspaceId:h.workspace.id,operationId:randomUUID(),name:'查阅规范',initialBrief:{body:'核对并交付来源。',references:[],providedBy:''}});
 const p=await browser.newPage({viewport:{width:390,height:844}});p.setDefaultTimeout(4500);
 const button=name=>p.getByRole('button',{name,exact:true}).first();
 const agents=['codex','qoder'],catalog={at:Date.now(),serial:1,tools:agents,resources:[{id:randomUUID(),kind:'mdn',revision:randomUUID(),enabled:true,label:'MDN'}]};
 const sent=[];
 await p.route('**/api/my-devices',async route=>{
  const x=route.request().postDataJSON();if(x.action==='send')sent.push(x);
  await route.fulfill({json:{jobs:[],peers:[{key:'test',name:'书房',receiver:false,agents,online:true,paused:false,catalog}],issue:''}});
 });
 await p.goto(h.origin+'/tasks/'+task.id+'?tab=dispatch');
 await button('外发任务').click();await button('我的设备').click();
 const target=p.locator('dialog .dv select').first();
 await target.selectOption({index:1});
 await p.getByRole('button',{name:/联网调研/}).click();
 assert.ok(await button('发送并执行').isDisabled());
 await p.getByLabel('公开查询词').fill('Array');
 await p.getByLabel(/允许回传报告/).check();
 await p.getByLabel('公开查询词').fill('Map');
 assert.ok(!await p.getByLabel(/允许回传报告/).isChecked());
 await p.getByLabel(/允许回传报告/).check();
 await p.getByText('更多执行设置',{exact:true}).click();
 await p.getByLabel('启动有效期').selectOption('2');
 await p.getByLabel('启动有效期').selectOption('24');
 assert.ok(await button('发送并执行').isDisabled());
 assert.equal(await p.getByLabel(/允许回传报告/).count(),0);
 await target.selectOption({index:2});
 assert.equal(await p.getByLabel(/允许回传报告/).count(),0);
 await p.getByRole('button',{name:/联网调研/}).click();
 await p.getByLabel('公开查询词').fill('Array');
 assert.ok(await button('发送并执行').isEnabled());
 assert.equal(await p.locator('dialog').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
 await button('发送并执行').click();await p.waitForTimeout(150);
 assert.equal(sent.length,1);
 assert.equal(sent[0].order.tool,'qoder');
 assert.equal(sent[0].order.access.share,false);
 assert.deepEqual(sent[0].order.access.resources,[catalog.resources[0].id]);
});
