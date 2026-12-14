import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';
import {releaseScenario} from './release-scenario.mjs';

async function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-panel-')),host=await mailHost(dir);
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();await host.close();rmSync(dir,{recursive:true,force:true});});
 const page=await browser.newPage({viewport:{width:1440,height:960}});
 page.setDefaultTimeout(3500);
 const {origin}=host,{task,reference}=await releaseScenario(origin);
 const {workspace,actor}=await (await page.request.get(origin+'/api/management')).json();
 const post=async(path,data)=>{
  const r=await page.request.post(origin+path,{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,actorId:actor.id,...data}});
  assert(r.ok());return r.json();
 };
 const route=(await (await page.request.get(origin+'/api/workspace/model')).json()).routes[0];
 await post('/api/workspace/model/save',{operationId:crypto.randomUUID(),expectedRevision:0,provider:route.provider,route:route.route,model:route.models[0].id});
 const button=name=>page.getByRole('button',{name,exact:true}),box=page.getByLabel('向管理助手提问');
 const open=async path=>{await page.goto(origin+path);await page.locator('.ai-fab').click();await box.waitFor();};
 return {page,open,button,box,post,task,reference};
}

test('A03 exact historical knowledge and goal can be picked independently, retained and removed',async t=>{
 const {page,open,button,post,task,reference}=await fixture(t);
 await open('/tasks/'+task.id);
 await button('资料与范围').click();
 const q=page.getByLabel('查找本地知识');
 await q.fill('首次体验口径');await button('查找知识').click();
 const old=page.getByRole('checkbox',{name:/首次体验口径 v1/});
 await old.check();
 assert.equal(await page.getByRole('checkbox',{name:/首次体验口径 v2/}).isChecked(),false);
 await q.fill('提升新客首次体验');await button('查找目标').click();
 const goal=page.getByRole('checkbox',{name:/提升新客首次体验 v1/});
 await goal.check();assert(await old.isChecked());
 await page.setViewportSize({width:390,height:844});
 await button('保存范围').click({trial:true});
 assert(await old.isChecked()&&await goal.isChecked());
 await button('保存范围').click();await q.waitFor({state:'hidden'});
 await page.locator('.aa-panel:modal').waitFor();
 await page.setViewportSize({width:1440,height:960});
 await page.locator('.aa-panel:not(:modal)').waitFor();
 const thread=(await post('/api/assistant/list',{conversation:''})).threads[0];
 const read=()=>post('/api/assistant/view',{conversation:thread.conversation});
 const v=await read(),k='knowledge:'+reference.id+':1';
 assert(v.authorized.includes(k));
 const g=v.catalog.find(s=>s.key.startsWith('goal:')&&s.key.endsWith(':1'));
 assert(g&&g.level==='summary'&&v.authorized.includes(g.key));
 assert(!v.authorized.includes('knowledge:'+reference.id+':2'));
 assert(!v.authorized.some(key=>key.startsWith('goal:')&&key.endsWith(':2')));
 await page.reload();await page.locator('.ai-fab').click();await button('资料与范围').click();
 assert(await page.getByRole('checkbox',{name:/首次体验口径.*v1.*K-.*全文/}).isChecked());
 await page.getByRole('checkbox',{name:/提升新客首次体验.*v1/}).uncheck();
 await button('保存范围').click();await q.waitFor({state:'hidden'});
 assert(!(await read()).authorized.includes(g.key));
});

for(const stage of ['edit','send'])test('A05 A07 '+stage+' interruption retains original input without claiming an empty thread has a reply',async t=>{
 const {page,open,button,box,post,task}=await fixture(t);
 let attempts=0;
 await page.route('**/api/assistant/'+stage,route=>{attempts++;return route.abort();});
 if(stage==='edit')await page.route('**/api/assistant/send',route=>route.abort());
 const input='请把当前任务改名为「回访清单复核」';
 await open('/tasks/'+task.id);
 await box.fill(input);await button('发送').click();await button('确认范围并发送').click();
 const status=page.locator('.aa-panel > .aa-warning');
 await status.waitFor();await button('重新读取').click();
 await page.getByText(/未找到本轮提交记录|输入尚未提交/).first().waitFor();
 await page.reload();await page.locator('.ai-fab').click();await box.waitFor();
 assert.equal(await box.inputValue(),input);
 assert.equal(attempts,1);
 const thread=(await post('/api/assistant/list',{conversation:''})).threads[0];
 const v=await post('/api/assistant/view',{conversation:thread.conversation});
 assert.equal(v.turns.length,0);assert.equal(v.exchanges.length,0);
 if(stage==='send'){
  await page.getByText(/未找到本轮提交记录/).first().waitFor();
  assert(await button('发送').isDisabled());
  await button('保留为未发送稿').click();
  assert.equal(await box.inputValue(),input);assert(await button('发送').isEnabled());
  assert.equal(attempts,1);
 }
});
