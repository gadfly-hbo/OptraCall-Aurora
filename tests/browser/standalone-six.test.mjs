import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,realpathSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

async function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-six-'));
 const host=await mailHost(dir);
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const p=await browser.newPage({viewport:{width:1360,height:860}});
 const writes=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.method()==='POST')writes.push(r.url().slice(host.origin.length))});
 p.setDefaultTimeout(11000);
 t.after(async()=>{await browser.close();await host.close();rmSync(dir,{recursive:true,force:true});assert.deepEqual(errors,[])});
 const btn=name=>p.getByRole('button',{name,exact:true}).first();
 await p.goto(host.origin+'/');
 const input=p.getByPlaceholder('记一件事');
 await input.waitFor();
 const tasks=async()=>(await (await p.request.get(host.origin+'/api/tasks')).json()).tasks.map(t=>t.item);
 const enter=async text=>{await input.fill(text);await input.press('Enter')};
 const row=text=>p.getByRole('button',{name:new RegExp(text)}).first();
 return {p,input,btn,host,enter,tasks,writes,row};
}

test('P1.1 empty start, IME, single Enter, exact defaults and reopening',async t=>{
 const {p,input,btn,tasks,writes,row}=await setup(t);
 assert.deepEqual(await p.getByRole('navigation',{name:'主要导航'}).locator('button').allTextContents(),['任务','Case','星图','知识']);
 assert.equal(await p.getByText('✧',{exact:true}).count(),0);
 assert.equal(await p.getByText('撰写任务',{exact:true}).count(),0);
 await input.fill('  ');await input.press('Enter');
 await input.fill('核实库存');
 await input.dispatchEvent('keydown',{key:'Enter',isComposing:true});
 assert.equal((await tasks()).length,0);
 await input.press('Enter');await p.keyboard.press('Enter');
 await row('核实库存').waitFor();
 const [task]=await tasks();
 assert.equal(task.caseId,null);assert.equal(task.dueDate,null);assert.equal(task.priority,'normal');assert.deepEqual(task.owner,task.creator);
 assert.equal(writes.filter(x=>x==='/api/tasks').length,1);
 assert.equal(await btn('梳理工作').count(),0);
 await p.reload();await row('核实库存').click();await btn('梳理任务进展').waitFor();await btn('返回列表').click();
 await input.waitFor(); assert.equal((await tasks()).length,1);
 assert(!writes.some(x=>x.endsWith('/assistant/send')));
});
test('P1.1 long text only in private draft and one-time arrangements',async t=>{
 const {p,input,btn,enter,row,tasks}=await setup(t);
 await enter('本周抽检\n原文仅限本人');
 await btn('建任务，正文留作私稿').click();
 await row('本周抽检').waitFor();
 const [task]=await tasks();
 const brief=await (await p.request.get(new URL('/api/tasks/'+task.id+'/brief',p.url()).href)).json();
 assert.equal(brief.current.body,'');assert.equal(brief.draft.body,'本周抽检\n原文仅限本人');
 await input.fill('周会安排');await btn('输入选项').click();await btn('本次安排').click();
 await p.getByLabel('期望日期').fill('2028-06-02');
 await btn('应用到本次').click();await input.press('Enter');await row('周会安排').waitFor();
 assert.equal((await tasks()).find(x=>x.name==='周会安排').dueDate,'2028-06-02');
});
test('P1.1 lost response only queries original operation across reload',async t=>{
 const {p,input,btn,enter,writes,tasks}=await setup(t);
 await p.route('**/api/tasks',async r=>{
  if(r.request().method()!=='POST')return r.continue();
  const res=await r.fetch();assert(res.ok());await r.abort();
 });
 await enter('核实发票');await btn('核对原操作').waitFor();
 await p.reload();await btn('核对原操作').click();
 await p.waitForFunction(()=>document.querySelector('textarea[placeholder="记一件事"]')?.value==='');
 assert.equal(writes.filter(x=>x==='/api/tasks').length,1);
 assert.equal((await tasks()).length,1);
 assert.equal(await input.inputValue(),'');
});
test('P1.2 views, query scope, retry and narrow mode',async t=>{
 const {p,btn,row,enter}=await setup(t);
 await enter('桌面检查');await row('桌面检查').waitFor();
 for(const view of ['表格','看板','任务统计']){
  await btn('任务范围').click();await row('显示方式').click();await btn(view).click();
  if(view!=='任务统计')await row('桌面检查').waitFor();
 }
 await row('已归档').click();assert.equal(await row('桌面检查').count(),0);
 await btn('返回未结束任务').click();await btn('搜索任务').click();
 await p.getByLabel('搜索关键词').fill('不存在的名称');await btn('在列表查看').click();
 await p.getByText('没有匹配的任务').waitFor();await btn('清除筛选').click();
 await p.route('**/api/mail',r=>r.abort());await p.reload();await btn('重新读取').waitFor();
 await p.unroute('**/api/mail');await btn('重新读取').click();await row('桌面检查').waitFor();
 await p.setViewportSize({width:390,height:844});await btn('打开导航').click();
 await p.getByRole('dialog',{name:'导航'}).getByText('持续做出更好的决策').waitFor();await p.keyboard.press('Escape');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});
test('P1.3 appearance, help and manual work without model',async t=>{
 const {p,btn,row,input,writes}=await setup(t);
 await input.fill('暂记草稿');await btn('空间菜单').click();await btn('设置').click();
 await row('外观与显示').click();await row('深色').click();await p.keyboard.press('Escape');
 assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');
 assert.equal(await input.inputValue(),'暂记草稿');
 await p.keyboard.press('F1');await row('整理问题描述').click();
 await p.getByLabel('遇到了什么？').fill('请整理反馈');
 await btn('整理问题').click();await p.getByText(/请先在设置中确认模型/).waitFor();
 await p.keyboard.press('Escape');assert.equal(await input.inputValue(),'暂记草稿');
 assert(!writes.some(x=>x.endsWith('/assistant/send')));
});

test('P1.1 rejected write keeps the original and retries once',async t=>{
 const {p,enter,row,input,tasks}=await setup(t);
 await p.route('**/api/tasks',async r=>{
  if(r.request().method()!=='POST')return r.continue();
  const response=await r.fetch({postData:{...r.request().postDataJSON(),name:''}});
  await r.fulfill({response});
 });
 await enter('保留原始描述');await p.getByText(/未保存，输入已保留/).waitFor();
 assert.equal(await input.inputValue(),'保留原始描述');
 await p.unroute('**/api/tasks');await input.press('Enter');await row('保留原始描述').waitFor();
 assert.equal((await tasks()).length,1);
});

test('P1.2 personal reminder recovery and daily plan do not mutate the task',async t=>{
 const {p:page,host:h,btn,row,tasks}=await setup(t);
 const w=(await (await page.request.get(h.origin+'/api/management')).json()).workspace.id;
 const post=async(path,input)=>{const r=await page.request.post(h.origin+path,{headers:{Origin:h.origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:crypto.randomUUID(),...input}});assert(r.ok(),await r.text());return r.json();};
 const k=crypto.randomUUID(),snapshot={name:'WH提醒准确原知识',body:'确认的原文，提醒不改写此来源。',category:'未分类',summary:'原知识摘要',owner:null,tags:[],scope:'',conditions:'',validFrom:null,validUntil:null,source:'合成公开测试',externalConfirmation:{by:null,at:null},semantics:{concepts:'',aliases:'',entities:'',mappings:'',relations:'',note:'',rawJson:null},originals:[]},k1=await post('/api/knowledge/'+k+'/confirm',{expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''});
 (await post('/api/tasks',{name:'WH需要本人核对知识的任务',initialBrief:{body:'按原知识v1执行',references:[],providedBy:'',materials:[{reference:{kind:'knowledge',workspaceId:w,id:k,version:1,fingerprint:k1.version.fingerprint},range:{kind:'metadata'}}]}})).item;
 await post('/api/knowledge/'+k+'/confirm',{expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...snapshot,body:'已确认新内容v2'},reason:'新版本不替原引用'});
 await page.reload();const original=await tasks();
 await btn('待处理').click();const sheet=page.getByRole('dialog',{name:'待处理'});
 const control=name=>sheet.getByRole('button',{name,exact:true}).last().click();
 await control('标为已读');await control('标为未读');
 await control('稍后');await control('一小时后');
 await sheet.getByText('当前没有匹配的提醒').waitFor();
 await control('稍后');await control('恢复');await sheet.getByText('当前没有匹配的提醒').waitFor();
 await control('待处理');await control('隐藏');await sheet.getByText('当前没有匹配的提醒').waitFor();
 await control('已隐藏');await control('恢复');await sheet.getByText('当前没有匹配的提醒').waitFor();
 await control('待处理');await sheet.getByRole('button',{name:/WH需要/}).click();
 await btn('加入今日').click();await page.locator('.dw-add .btn').first().click();
 await page.locator('.dw-add button[aria-expanded=false]').waitFor();
 await btn('返回列表').click();await btn('任务范围').click();await row('今日安排').click();
 await btn('移出今日').click();await btn('移出今日').waitFor({state:'hidden'});
 assert.deepEqual(await tasks(),original);
});
test('P1.3 help sends only the selection with single consent, adopt and undo locally',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-pia-'))),path=join(dir,'ref'),seen=[];
 writeFileSync(path,randomUUID(),{mode:0o600});

 let hold,queue=[],answer='已按要求整理。';
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const p of req)parts.push(p);
  seen.push(Buffer.concat(parts).toString());
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  if(hold)await hold;
  const calls=queue.splice(0);
  const delta=calls.length?{tool_calls:calls.map(([name,args],index)=>({index,id:'call_'+seen.length+'_'+index,type:'function',function:{name,arguments:JSON.stringify(args)}}))}:{content:answer};
  for(const [chunk,finish_reason] of [[{role:'assistant',...delta},null],[{},calls.length?'tool_calls':'stop']])
   res.write('data: '+JSON.stringify({id:'message',object:'chat.completion.chunk',model:'sample',choices:[{index:0,delta:chunk,finish_reason}]})+'\n\n');
  res.end('data: [DONE]\n\n');
 });
 await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
 Object.assign(process.env,{AURORA_COMPATIBLE_BASE_URL:'http://127.0.0.1:'+provider.address().port+'/v1',AURORA_COMPATIBLE_MODEL:'sample',AURORA_COMPATIBLE_CREDENTIAL_FILE:path});
 delete process.env.AURORA_OPENAI_CREDENTIAL_FILE;
 const host=await mailHost(join(dir,'workspace'));
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 t.after(async()=>{await browser.close();await host.close();provider.closeAllConnections();provider.close();rmSync(dir,{recursive:true,force:true});});
 const p=await browser.newPage();p.setDefaultTimeout(8000);
 const btn=name=>p.getByRole('button',{name,exact:true}).first();
 const {workspace,actor}=await (await p.request.get(host.origin+'/api/management')).json();
 const post=async(path,data)=>{
  const r=await p.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,...(path.startsWith('/api/assistant/')?{}:{operationId:randomUUID()}),...data}});
  assert(r.ok(),await r.text());return r.json();
 };
 const {provider:providerId,route}=(await (await p.request.get(host.origin+'/api/workspace/model')).json()).routes[1];
 await post('/api/workspace/model/save',{actorId:actor.id,expectedRevision:0,provider:providerId,model:'sample',route});
 await p.goto(host.origin+'/');await p.getByPlaceholder('记一件事').fill('相邻快记不得提交');
 await p.keyboard.press('F1');await btn('整理问题描述').click();
 const input=p.getByLabel('遇到了什么？');await input.fill('前文不提供仅处理这句');
 await input.evaluate(el=>el.setSelectionRange(5,10));await btn('整理问题').click();
 await p.getByLabel(/仅本次/).waitFor();
 assert.equal(await p.getByRole('radio').count(),1);assert.equal(seen.length,0);
 await btn('确认范围').click();await btn('采用到本人稿').waitFor();
 assert.equal(seen.length,1);assert.match(seen[0],/仅处理这句/);
 assert.doesNotMatch(seen[0],/相邻快记不得提交|前文不提供/);
 assert.equal(await input.inputValue(),'前文不提供仅处理这句');
 await btn('采用到本人稿').click();assert.equal(await input.inputValue(),'前文不提供'+answer);
 await btn('撤销采用').click();assert.equal(await input.inputValue(),'前文不提供仅处理这句');
 await btn('整理问题').click();await btn('暂不开启').click();
 assert.equal(seen.length,1);
 await p.keyboard.press('Escape');
 const row=name=>p.getByRole('button',{name:new RegExp('^'+name)}).first();
 const model=async()=>{await btn('空间菜单').click();await btn('设置').click();await row('模型与权限').click()};
 await model();await row('使用范围').click();await btn('暂停后续请求').click();
 await btn('恢复原授权').waitFor();await p.keyboard.press('Escape');
 const quick=p.getByPlaceholder('记一件事');
 await quick.fill('暂停仍能输入');await btn('整理快记').click();
 await p.getByText(/智能辅助已暂停/).waitFor();assert.equal(seen.length,1);
 await quick.press('Enter');await row('暂停仍能输入').waitFor();
 await model();await row('使用范围').click();await btn('撤销授权…').click();
 await btn('取消').click();await btn('恢复原授权').waitFor();
 await btn('撤销授权…').click();await btn('确认撤销').click();
 await p.getByText(/已撤销/).first().waitFor();await btn('上一级').click();
 await row('用量与记录').click();await btn('旧讨论记录').click();
 await p.locator('.wh-old-row').first().waitFor();
 const headlines=await p.locator('.wh-old-row strong').allTextContents();
 assert(headlines.includes('仅处理这句'));assert(!headlines.some(x=>x.includes('仅整理下列本人输入')));
 const count=await p.locator('.wh-old-row').count();
 await p.locator('.wh-old-row').first().click();await btn('清理本项历史').waitFor();
 await p.keyboard.press('Escape');await btn('旧讨论记录').click();
 await p.locator('.wh-old-row').first().waitFor();
 assert.equal(await p.locator('.wh-old-row').count(),count);assert.equal(seen.length,1);
 await p.reload();
 const policy=async()=>post('/api/assistant/policy',{actorId:actor.id,conversation:''});
 const before=await policy(),conversation=randomUUID();
 const view=await post('/api/assistant/create',{actorId:actor.id,conversation,target:{kind:'workspace',object:workspace.id,version:1,part:'compose',record:randomUUID()}});
 const persistent=await post('/api/assistant/policy-save',{actorId:actor.id,conversation,revision:before.revision,
  change:{type:'grant',operation:randomUUID(),modelRevision:view.model.revision,range:view.range,
   grant:{mode:'workspace',future:false,knowledge:true,business:true}}});
 await quick.fill('仅限快记');await btn('整理快记').click();
 await btn('确认范围').click();await btn('采用到本人稿').waitFor();
 assert.equal(seen.length,2);
 assert.doesNotMatch(seen[1],/暂停仍能输入|仅处理这句/);
 assert.deepEqual((await policy()).grant,persistent.grant);
 const text='试点样品送到杭州\n周四通知门店负责人。'.repeat(4);
 await quick.fill(text);await btn('整理长文').click();await btn('分条').click();
 await btn('确认范围').click();await p.locator('.six-layer').getByRole('button',{name:'采用到本人稿'}).waitFor();
 await p.keyboard.press('Escape');await model();await row('用量与记录').click();await btn('旧讨论记录').click();
 const original=Array.from(text).slice(0,40).join('');
 const title=p.locator('.wh-old-row strong').first();await title.waitFor();
 assert.equal(await title.textContent(),original);assert.equal(seen.length,3);
 await p.getByLabel('搜索旧记录').fill('仅整理下列本人输入');
 await p.getByText('没有匹配的辅助记录').waitFor();
});

test('P1 retained long text, invalid title and fixed Case notice survive rejection',async t=>{
 const {p,host,btn,enter,input,row}=await setup(t);
 const {workspace}=await (await p.request.get(host.origin+'/api/management')).json();
 const response=await p.request.post(host.origin+'/api/cases',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
  data:{workspaceId:workspace.id,operationId:randomUUID(),name:'试点'}});
 assert(response.ok(),await response.text());await p.reload();
 await input.fill('安排试点');await btn('输入选项').click();await btn('本次安排').click();
 await p.getByLabel('所属 Case').selectOption({label:'试点'});
 await p.getByText(/建档后主 Case 固定/).waitFor({timeout:1800});await btn('应用到本次').click();
 await enter('新品试点\n勿覆盖');
 const title=p.getByLabel('任务名称'),body=p.getByLabel('正文 · 仅本人可见'),save=btn('建任务，正文留作私稿');
 await title.fill('改'.repeat(201));await body.fill('新正文');
 assert(await save.isDisabled());assert.equal(await body.inputValue(),'新正文');
 await title.fill('名'.repeat(121));
 await p.route('**/api/tasks',r=>r.fulfill({status:400,json:{error:{code:'INVALID_INPUT'}}}),{times:1});
 await save.click();await p.getByText(/未保存，输入已保留/).waitFor();
 await p.reload();await row('含本人稿').click();assert.equal(await body.inputValue(),'新正文');
 assert.equal(await title.inputValue(),'名'.repeat(121));
 await p.locator('.sx-form summary').first().click();assert.equal(await p.getByLabel('所属 Case').locator('option:checked').innerText(),'试点');
});

test('P1 compact actions follow selection, keyboard return and persistent Case view',async t=>{
 const {p,btn,row,enter,input}=await setup(t);
 await enter('检查方案');await row('检查方案').waitFor();await enter('确认方案');await btn('梳理工作').waitFor();
 await input.fill('新的想法');await btn('梳理工作').waitFor({state:'hidden',timeout:1800});
 await btn('整理快记').waitFor();
 await row('确认方案').click();await btn('梳理任务进展').waitFor();
 assert.equal(await btn('整理快记').count(),0);
 await btn('返回列表').click();await btn('梳理工作').waitFor();assert.equal(await input.inputValue(),'新的想法');
 await input.fill('');
 await btn('Case').click();await btn('卡片视图').click();
 await p.getByLabel('搜索 Case').fill('待保留');
 await btn('任务').click();await btn('Case').click();
 assert.equal(await p.getByLabel('搜索 Case').inputValue(),'待保留');
 assert.equal(await btn('卡片视图').getAttribute('aria-pressed'),'true');
 await btn('任务').click();await p.setViewportSize({width:390,height:844});
 await btn('任务范围').click();await row('显示方式').click();await row('排序').click();await btn('名称').click();
 await btn('任务范围').click();await row('显示方式').click();await btn('表格').click();
 await row('检查方案').click();await p.waitForSelector('.sx-summary button:focus');
 await btn('返回列表').click();await p.waitForSelector('.sx-table button:focus');
 await row('确认方案').click();await p.keyboard.press('Control+n');await p.waitForSelector('.sx-quick textarea:focus');
 await p.route('**/api/mail',async r=>{
  const response=await r.fetch(),data=await response.json();
  data.threads[0].collaboration='unknown';await r.fulfill({response,json:data});
 });
 await p.reload();await p.getByText(/部分任务未核全/).waitFor();await row('确认方案').waitFor();
 await p.unroute('**/api/mail');await btn('重新读取').click();await btn('重新读取').waitFor({state:'hidden'});
});
