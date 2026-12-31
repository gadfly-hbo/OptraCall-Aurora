import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {confirmedGoalFields} from './goal-fixture.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,realpathSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openBrowser,closeBrowser,afterFixture} from './file-browser.mjs';
import {mailHost} from './mail-host.mjs';

async function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'aurora-six-'));
 const errors=[];let host,browser;
 afterFixture(t,
  ()=>closeBrowser(browser), ()=>host?.close(),
  ()=>rmSync(dir,{recursive:true,force:true}), ()=>assert.deepEqual(errors,[]));
 host=await mailHost(dir);
 browser=await openBrowser({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 const context=await browser.newContext({viewport:{width:1360,height:860}});
 const p=await context.newPage();
 const writes=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.method()==='POST')writes.push(r.url().slice(host.origin.length))});
 p.setDefaultTimeout(11000);
 const btn=name=>p.getByRole('button',{name,exact:true}).first();
 await p.goto(host.origin+'/?view=tasks');
 const input=p.getByPlaceholder('记一件事');
 await input.waitFor();
 const tasks=async()=>(await (await p.request.get(host.origin+'/api/tasks')).json()).tasks.map(t=>t.item);
 const enter=async text=>{await input.fill(text);await input.press('Enter')};
 const row=text=>p.getByRole('button',{name:new RegExp(text)}).first();
 return {p,input,btn,host,enter,tasks,writes,row};
}

test('P1.1 empty start, IME, single Enter, exact defaults and reopening',async t=>{
 const {p,input,btn,tasks,writes,row}=await setup(t);
 assert.deepEqual(await p.getByRole('navigation',{name:'主要导航'}).locator('button').allTextContents(),['首页','任务','日历','Case','知识']);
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
 assert.equal(await btn('空间菜单').innerText(),'Aurora');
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
 await btn('更多操作').click();await btn('加入今日').click();
 if(await page.locator('.dw-add .btn').count())await page.locator('.dw-add .btn').first().click();
 await btn('移出今日').waitFor();await page.keyboard.press('Escape');
 await btn('返回列表').click();await btn('任务范围').click();await row('今日安排').click();
 await btn('移出今日').click();await btn('移出今日').waitFor({state:'hidden'});
 assert.deepEqual(await tasks(),original);
});
async function writingHost(t){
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
 let host,browser;
 afterFixture(t,
  ()=>closeBrowser(browser), ()=>host?.close(),
  ()=>provider.closeAllConnections(), ()=>provider.close(),
  ()=>rmSync(dir,{recursive:true,force:true}));
 await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
 Object.assign(process.env,{AURORA_COMPATIBLE_BASE_URL:'http://127.0.0.1:'+provider.address().port+'/v1',AURORA_COMPATIBLE_MODEL:'sample',AURORA_COMPATIBLE_CREDENTIAL_FILE:path});
 delete process.env.AURORA_OPENAI_CREDENTIAL_FILE;
 host=await mailHost(join(dir,'workspace'));
 browser=await openBrowser({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 const p=await browser.newPage();p.setDefaultTimeout(8000);
 const btn=name=>p.getByRole('button',{name,exact:true}).first();
 const {workspace,actor}=await (await p.request.get(host.origin+'/api/management')).json();
 const post=async(path,data)=>{
  const r=await p.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,...(path.startsWith('/api/assistant/')?{}:{operationId:randomUUID()}),...data}});
  assert(r.ok(),await r.text());return r.json();
 };
 const {provider:providerId,route}=(await (await p.request.get(host.origin+'/api/workspace/model')).json()).routes[1];
 await post('/api/workspace/model/save',{actorId:actor.id,expectedRevision:0,provider:providerId,model:'sample',route});
 return {workspace,actor,p,btn,seen,host,queue,answer,post};
}
test('P1.3 help sends only the selection with single consent, adopt and undo locally',async t=>{
 const {workspace,actor,p,btn,seen,host,answer,post}=await writingHost(t);
 await p.goto(host.origin+'/?view=tasks');await p.getByPlaceholder('记一件事').fill('相邻快记不得提交');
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
 await btn('Case').click();await btn('Case 菜单').click();await btn('卡片视图').click();await btn('查找 Case').click();
 await p.getByLabel('搜索 Case').fill('待保留');
 await btn('任务').click();await btn('Case').click();
 assert.equal(await p.getByLabel('搜索 Case').inputValue(),'待保留');
 await btn('Case 菜单').click();
 assert.equal(await btn('卡片视图').getAttribute('aria-pressed'),'true');
 await p.keyboard.press('Escape');await btn('任务').click();await p.setViewportSize({width:390,height:844});
 await btn('任务范围').click();await row('显示方式').click();await row('排序').click();await btn('名称').click();
 await btn('任务范围').click();await row('显示方式').click();await btn('表格').click();
 await row('检查方案').click();await p.waitForSelector('.td-reader button:focus');
 await btn('返回列表').click();await p.waitForSelector('.sx-table button:focus');
 await row('确认方案').click();await p.keyboard.press('Control+n');await p.waitForSelector('.sx-quick textarea:focus');
 await p.route('**/api/mail',async r=>{
  const response=await r.fetch(),data=await response.json();
  data.threads[0].collaboration='unknown';await r.fulfill({response,json:data});
 });
 await p.reload();await p.getByText(/部分任务未核全/).waitFor();await row('确认方案').waitFor();
 await p.unroute('**/api/mail');await btn('重新读取').click();await btn('重新读取').waitFor({state:'hidden'});
});

test('P2 open in place, keep a private draft, recover and publish once',async t=>{
 const {p,row,btn,enter,host,tasks}=await setup(t);
 await enter('核对交期');await row('核对交期').click();
 await btn('完成').waitFor({timeout:3500});
 assert.equal(await btn('办理').count(),0);
 async function hover(name){
  const button=btn(name);await button.hover();
  const colors=await button.evaluate(el=>{const s=getComputedStyle(el);return [s.color,s.backgroundColor]});
  assert.notEqual(colors[0],colors[1],name);
 }
 await hover('完成');await btn('写下工作要求').click();await hover('保存新版');
 const body=p.getByLabel('工作要求',{exact:true});
 const retained=p.waitForResponse('**/brief/draft');
 await body.fill('仅本人可见\n周四送达');await body.press('Escape');
 const [original]=await tasks();
 assert((await retained).ok());
 assert.equal((await (await p.request.get(host.origin+'/api/tasks/'+original.id+'/brief')).json()).draft.body,'仅本人可见\n周四送达');
 await btn('继续写').click();assert.equal(await body.inputValue(),'仅本人可见\n周四送达');
 await btn('保存新版').click();await btn('完成').waitFor();
 await p.reload();await row('核对交期').click();await p.getByText('周四送达',{exact:false}).first().click();
 await btn('保存新版').click();await btn('完成').waitFor();
 const [item]=await tasks();
 const current=await (await p.request.get(host.origin+'/api/tasks/'+item.id+'/brief')).json();
 assert.equal(current.current.version,2);
 assert.equal(current.current.body,'仅本人可见\n周四送达');
});

test('P2 narrow finish requires facts and preserves original upon correction',async t=>{
 const {p,row,btn,enter,tasks}=await setup(t);
 await p.setViewportSize({width:390,height:844});
 await enter('核实人员');await row('核实人员').click();
 await btn('完成').click({timeout:3500});assert(await btn('记录完成').isDisabled());
 await p.getByPlaceholder('写下实际结果').fill('名单已核对');
 await btn('记录完成').click();await btn('更正并恢复').waitFor();
 assert.equal(await btn('核对两份内容').count(),0);
 await btn('更正并恢复').click();
 await p.getByLabel('更正原因').fill('尚缺一位');
 await btn('保存留痕更正').click();await btn('完成').waitFor();
 assert.equal((await tasks())[0].status,'draft');
 await btn('更多操作').click();await btn('版本与记录').click();
 await p.getByText('名单已核对',{exact:true}).first().waitFor();
 await p.getByText('尚缺一位',{exact:true}).first().waitFor();
});

test('P2 explicit adoption and exact undo on blank, full and selected drafts',async t=>{
 const {p,btn,seen,host,queue,post,workspace}=await writingHost(t);
 const ca=(await post('/api/cases',{name:'保稿Case'})).item;
 const agreement=await post('/api/cases/'+ca.id+'/planning',{expectedRevision:ca.revision,expectedRound:ca.round,action:'save_agreement',expectedVersion:0,content:'准确Case共同约定'});
 const reference={kind:'case_agreement',workspaceId:workspace.id,caseId:ca.id,recordId:agreement.record.id,version:1};
 const {item}=await post('/api/tasks',{name:'不带出的对象',caseId:ca.id,references:[reference],initialBrief:{body:'',providedBy:'',references:[reference]}});
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').first().click();
 await btn('更多操作').click();await btn('本人备注').click();
 await p.getByLabel('本人备注',{exact:true}).last().fill('不可外发的备注');await btn('保存备注').click();
 await btn('写下工作要求').click();
 const body=p.locator('[name=briefBody]');
 const brief=async()=>(await p.request.get(host.origin+'/api/tasks/'+item.id+'/brief')).json();
 for(const [index,original] of ['', '保留开头待改保留末尾','保留开头待改保留末尾'].entries()){
  await body.fill(original);
  if(index===2)await body.evaluate(el=>{el.focus();el.setSelectionRange(4,6)});
  const n=seen.length;
  queue.push(['aurora_prepare_draft',{kind:index===2?'selection':'brief',title:'建议',text:'确认到货'}]);
  await btn('辅助编写工作要求').click();
  await btn(index===2?'改得更清楚':index?'检查与完善':'起草全文').click();
  if(!index)await btn('确认范围').click();
  await btn('采用到本人稿').waitFor();
  assert.equal(await body.inputValue(),original);
  if(index===2){
   const frames=seen.slice(n).join('');
   assert.match(frames,/待改/);assert.doesNotMatch(frames,/准确Case共同约定|保留开头|不带出的对象|保留末尾|aurora_search_sources/);
  }
  await btn('采用到本人稿').click();await btn('撤销采用').waitFor();
  assert.equal(await body.inputValue(),index===2?'保留开头确认到货保留末尾':'确认到货');
  assert.equal((await brief()).current.body,'');
  const restored=p.waitForResponse('**/brief/draft');
  await btn('撤销采用').click();await btn('撤销采用').waitFor({state:'hidden'});
  assert.equal(await body.inputValue(),original);
  if(!index)await btn('保留稿并返回').click();
  assert((await restored).ok());
  if(!index)await btn('写下工作要求').click();
  const {current,draft}=await brief();
  assert.deepEqual(draft.references,current.references);
  assert.equal(draft.references[0].recordId,reference.recordId);
  assert.equal(draft.body,original);
 }
 assert.doesNotMatch(seen.join(''),/不可外发的备注/);
 assert.equal(workspace.id,item.workspaceId);
});

test('P2 one step follow-up retains origin, does not copy facts, returns to same list',async t=>{
 const {p,row,btn,enter,tasks,host}=await setup(t);
 await enter('到货复盘');await row('到货复盘').click();
 await btn('完成').click();await p.getByPlaceholder('写下实际结果').fill('仅原事实');
 await btn('记录完成').click();await btn('建后续').click();
 await p.getByPlaceholder('下一步要做什么？').fill('核对缺货门店');
 await btn('创建任务').click();await btn('查看原任务').waitFor();
 const list=await tasks(),id=list.find(x=>x.name==='核对缺货门店').id;
 const detail=await (await p.request.get(host.origin+'/api/tasks/'+id)).json();
 assert.equal(detail.followupOf,list.find(x=>x.name==='到货复盘').id);
 assert.equal(detail.item.status,'draft');
 await btn('查看原任务').click();await btn('更正并恢复').waitFor();
 await btn('返回列表').click();await row('核对缺货门店').waitFor();
});

test('P2 rename, reference the original version and keep the two-way link',async t=>{
 const {p,btn,host,post,seen}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'旧名',initialBrief:{body:'只概括这里',references:[],providedBy:''}});
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').first().click();
 await p.locator('.td-reader h2 button:enabled').click();
 const field=p.getByLabel('任务名称',{exact:true});
 await field.fill('');assert(await btn('保存').isDisabled());await field.fill('新名');await field.press('Enter');
 await p.locator('.td-reader h2').getByText('新名').waitFor();
 await btn('更多操作').click();await btn('任务详情').click();await btn('编辑任务信息').click();
 await btn('从已保存要求提炼摘要').click();await btn('确认范围').click();await btn('采用到草稿').click();
 await btn('保存').click();assert(seen.length>0);await btn('完成').click();
 await p.getByPlaceholder('写下实际结果').fill('已完成对账');await btn('记录完成').click();await btn('建后续').click();
 await p.getByPlaceholder('下一步要做什么？').fill('下次跟进');await p.getByLabel(/引用原要求/).check();
 await btn('创建任务').click();await btn('查看原任务').waitFor();
 const tasks=(await (await p.request.get(host.origin+'/api/tasks')).json()).tasks;
 const next=tasks.find(x=>x.item.name==='下次跟进').item;
 const v=await (await p.request.get(host.origin+'/api/tasks/'+next.id+'/brief')).json();
 assert.equal(v.current.materials[0].reference.taskId,item.id);assert.equal(v.current.materials[0].reference.version,1);
 await btn('查看原任务').click();await btn('后续 · 下次跟进').waitFor();
});

test('P2 simultaneous writers retain the original, published and local texts, no automatic merge',async t=>{
 const {p,host,enter,row,btn,tasks}=await setup(t);
 await enter('预算');await row('预算').click();await btn('写下工作要求').click();
 // An untouched first window must not create a Host draft when the 650ms retention timer fires.
 await p.locator('[name=briefBody]').waitFor();
 const [{id:originalId}]=await tasks();
 const briefState=async()=> (await (await p.request.get(host.origin+'/api/tasks/'+originalId+'/brief')).json()).draft;
 const initialDraft=await briefState();
 await p.waitForTimeout(950);
 assert.deepEqual(await briefState(),initialDraft);
 const other=await p.context().newPage();other.setDefaultTimeout(5000);
 await other.goto(host.origin+'/?view=tasks');await other.locator('.sx-row').first().click();
 await other.getByText('写下工作要求').click();
 await other.locator('[name=briefBody]').fill('另一个窗口');await other.getByText('保存新版',{exact:true}).click();
 await other.locator('.td-doc').waitFor();
 await p.locator('[name=briefBody]').fill('我的版本');
 // The retained window can learn of the conflict via autosave before a click.
 await btn('核对两份内容').waitFor();
 assert(await btn('保存新版').isDisabled());
 await btn('核对两份内容').click();
 const dialog=p.getByRole('dialog',{name:'保留两份内容'});
 for(const text of ['空白正文','另一个窗口','我的版本'])await dialog.getByText(text,{exact:true}).first().waitFor();
 await btn('核对过了，继续改我的稿').click();
 assert.equal(await p.locator('[name=briefBody]').inputValue(),'我的版本');
 const [{id}]=await tasks();
 const r=await (await p.request.get(host.origin+'/api/tasks/'+id+'/brief')).json();
 assert.equal(r.current.body,'另一个窗口');assert.equal(r.current.version,2);
});

test('P2 unknown publication only queries the original operation, then termination and restoration keep both reasons',async t=>{
 const {p,row,btn,enter,tasks,host}=await setup(t);
 await enter('回执保护');await row('回执保护').click();await btn('写下工作要求').click();
 const [{id}]=await tasks();
 let writes=0;
 await p.route('**/brief/save',async r=>{writes++;const response=await r.fetch();assert(response.ok());await r.abort()});
 await p.locator('[name=briefBody]').fill('等待回执');await btn('保存新版').click();
 await btn('核对说明书原结果').waitFor();await p.reload();await p.locator('.sx-row').filter({hasText:'回执保护'}).click();await btn('核对说明书原结果').click();
 await p.locator('.td-doc').getByText('等待回执').waitFor();
 const view=async path=>(await p.request.get(host.origin+'/api/tasks/'+id+'/'+path)).json();
 assert.equal((await view('brief')).current.version,2);assert.equal(writes,1);
 await btn('更多操作').click();await btn('终止任务…').click();await p.locator('dialog textarea[name=reason]').fill('原定窗口关闭');
 await btn('确认终止任务').click();await p.locator('.td-reader').getByText(/原定窗口关闭/).waitFor();
 await btn('恢复').click();await p.locator('dialog textarea[name=reason]').fill('条件已恢复');
 await p.locator('dialog button[type=submit]').click();await btn('完成').waitFor();
 const {events}=await view('history');
 assert.equal(events.find(x=>x.action==='task_terminated').reason,'原定窗口关闭');
 assert.equal(events.find(x=>x.action==='task_restored').reason,'条件已恢复');
 await p.locator('.td-doc').click();
 const body=p.locator('[name=briefBody]');await body.waitFor({timeout:2800});
 assert.equal(await btn('核对两份内容').count(),0);
 assert.equal(await body.inputValue(),'等待回执');
 await p.unroute('**/brief/save');await body.fill('恢复后继续');await btn('保存新版').click({timeout:2800});
 await p.locator('.td-doc').getByText('恢复后继续').waitFor();
 assert.equal((await view('brief')).current.version,3);
});

test('P2.1 return focus one layer at a time, unified lookup and direct correspondence',async t=>{
 const {p,btn,row,enter,host}=await setup(t);
 await p.setViewportSize({width:390,height:844});
 await enter('预订场地');await row('预订场地').click();
 await btn('写下工作要求').click();const body=p.locator('[name=briefBody]');
 await body.fill('确定场地');await body.selectText();
 const focus=selector=>p.waitForFunction(s=>document.activeElement?.matches(s),selector,{timeout:2000});
 await btn('辅助编写工作要求').click();await p.getByRole('dialog',{name:'修改选段'}).waitFor();
 await btn('压缩选段').waitFor();await btn('只检查这段').waitFor();
 await p.keyboard.press('Escape');await focus('[name=briefBody]');
 assert.deepEqual(await body.evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,4]);
 await btn('＋ 引用资料').click();
 const sheet=p.getByRole('dialog',{name:'引用资料'}),lookup=sheet.getByRole('searchbox');
 assert.equal(await lookup.count(),1);
 await lookup.fill('预订场地');
 await sheet.locator('.material-candidate').filter({hasText:'预订场地'}).first().waitFor();
 await p.keyboard.press('Escape');
 // The reader cannot receive focus while the Host is still saving the version.
 const [saved]=await Promise.all([
  p.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/brief/save')),
  btn('保存新版').click()
 ]);
 assert.ok(saved.ok());
 await focus('.td-doc');
 await p.locator('.td-doc').press('Enter');await focus('[name=briefBody]');assert.equal(await body.inputValue(),'确定场地');
 await p.keyboard.press('Escape');await focus('.td-doc');
 await btn('更多操作').click();await btn('外发与往来').click();await p.getByRole('dialog',{name:'外发任务'}).waitFor();
 assert.equal(p.url(),host.origin+'/?view=tasks');assert.equal(await btn('完整任务页').count(),0);
 await p.keyboard.press('Escape');await focus('.td-doc');
 await btn('返回列表').click();await focus('.sx-row');
});

for(const move of [false,true])test('P2.1 closing the selection sheet during autosave '+(move?'respects Tab':'preserves focus and selection'),async t=>{
 const {p,btn,row,enter,writes}=await setup(t);
 await p.setViewportSize({width:390,height:844});
 await enter('预订场地');await row('预订场地').click();await btn('写下工作要求').click();
 const body=p.locator('[name=briefBody]'),gate=Promise.withResolvers();
 await p.route('**/brief/draft',async route=>{await gate.promise;await route.continue()},{times:1});
 const selection=()=>body.evaluate(el=>[el.selectionStart,el.selectionEnd]);
 const sent=p.waitForRequest('**/brief/draft');
 try{
  await body.fill('确定场地');await body.selectText();
  await btn('辅助编写工作要求').click();await p.getByRole('dialog',{name:'修改选段'}).waitFor();
  await sent;
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.activeElement?.matches('[name=briefBody]'),null,{timeout:2000});
  assert(!await body.isEditable());
  await p.keyboard.press('x');assert.equal(await body.inputValue(),'确定场地');
  assert.deepEqual(await selection(),[0,4]);
  if(move)await p.keyboard.press('Tab');
  assert.equal(await body.evaluate(el=>el===document.activeElement),!move);
 }finally{gate.resolve()}
 await p.waitForFunction(()=>document.querySelector('[name=briefBody]')?.matches(':read-write'));
 assert.equal(await body.evaluate(el=>el===document.activeElement),!move);
 assert.deepEqual(await selection(),[0,4]);
 assert.equal(writes.filter(x=>x.endsWith('/brief/draft')).length,1);
 assert.equal(writes.filter(x=>x.endsWith('/brief/save')).length,0);
});

test('P2.1 immediate Enter waits for the verified saved task and cancels on blur',async t=>{
 const {p,btn,row,enter,tasks}=await setup(t);
 await enter('延时回读');await row('延时回读').click();
 const [{id}]=await tasks();
 await btn('写下工作要求').click();
 for(const cancel of [true,false]){
  const body=p.locator('[name=briefBody]');
  if(cancel===false){await p.locator('.td-doc').press('Enter');await body.waitFor()}
  const value=cancel?'第一次':'第二次';
  await body.fill(value);
  const screen=p.locator('.td-doc'),gate=Promise.withResolvers(),url='**/api/tasks/'+id;
  await p.route(url,async route=>{await gate.promise;await route.continue()});
  try{
   await btn('保存新版').click();
   await screen.waitFor();await screen.press('Enter');
   assert.equal(await body.count(),0);
   if(cancel)await screen.press('Tab');
  }finally{gate.resolve()}
  await p.getByText('正在核对任务信息',{exact:false}).waitFor({state:'hidden'});
  await p.unroute(url);
  if(cancel)assert.equal(await body.count(),0);
  else{
   await p.waitForFunction(()=>document.activeElement?.matches('[name=briefBody]'),null,{timeout:2000});
   assert.equal(await body.inputValue(),value);
  }
 }
});

test('P2.1 missing and forbidden exact references signal in place, no substitution',async t=>{
 const {p,post,workspace,host}=await writingHost(t);
 const ca=(await post('/api/cases',{name:'核验权限'})).item;
 const agreement=await post('/api/cases/'+ca.id+'/planning',{expectedRevision:ca.revision,expectedRound:ca.round,action:'save_agreement',expectedVersion:0,content:'依原约定'});
 const reference={kind:'case_agreement',workspaceId:workspace.id,caseId:ca.id,recordId:agreement.record.id,version:1};
 const {item}=await post('/api/tasks',{name:'按原版核验',caseId:ca.id,references:[reference],initialBrief:{body:'核实约定',providedBy:'',references:[reference]}});
 let status=403;
 await p.route('**/planning/'+agreement.record.id,r=>status?r.fulfill({status,json:{error:{code:status===403?'FORBIDDEN':'NOT_FOUND'}}}):r.continue());
 for(const [code,text] of [[403,'无权读取'],[404,'原准确版缺失'],[0,'Case共同约定']]){
  status=code;await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').first().click();
  await p.locator('.td-sources').getByText(text,{exact:false}).first().waitFor({timeout:2400});
  const {current}=await (await p.request.get(host.origin+'/api/tasks/'+item.id+'/brief')).json();
  assert.equal(current.references[0].recordId,reference.recordId);assert.equal(current.version,1);
 }
});

test('P2.1 distinguish submitted, not yet adopted and local versions',async t=>{
 const {p,post,host,btn}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'核对交接',initialBrief:{body:'原要求',references:[],providedBy:''}});
 const path='/api/tasks/'+item.id+'/collaboration';
 const rev=async()=>{const r=await (await p.request.get(host.origin+path)).json();return {expectedRevision:r.item.revision,expectedCollaborationRevision:r.revision}};
 const {handoff}=await post(path+'/prepare',{...await rev(),expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'门店',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 await post(path+'/facts',{...await rev(),handoffId:handoff.id,kind:'sent',evidence:'本地合成记录',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').first().click();
 const versions=p.locator('.td-versions');await versions.waitFor();
 assert.match(await versions.innerText(),/已交接 V1.*采用未登记/);
 assert.equal(await btn('完成').count(),0);
 await p.locator('.td-doc').click();await p.locator('[name=briefBody]').fill('本地修订');await btn('保存新版').click();
 await versions.getByText('已交接 V1').waitFor();
 await p.waitForFunction(()=>document.querySelector('.td-versions')?.innerText.includes('本地 V2'));
 assert.match(await versions.innerText(),/本地 V2.*已交接 V1.*采用未登记/);
});

for(const delayed of [false,true])test(delayed?
 'P2.1 delayed Brief GET after first Case association preserves one focused click':
 'P2.1 first Case association retains the exact saved text without a false conflict',async t=>{
 const {p,btn,host,post}=await writingHost(t);
 const ca=(await post('/api/cases',{name:'固定归属'})).item;
 const {item}=await post('/api/tasks',{name:'独立核对'});
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').first().click();
 await btn('写下工作要求').click();await p.locator('[name=briefBody]').fill('按原件确认');await btn('保存新版').click();
 await p.locator('.td-doc').waitFor();
 await btn('更多操作').click();await btn('任务详情').click();await btn('关联 Case').click();
 await p.getByText(/关联后主 Case 固定/).first().waitFor();
 await p.locator('select[name=caseId]').selectOption(ca.id);
 const readBrief=async()=> (await p.request.get(host.origin+'/api/tasks/'+item.id+'/brief')).json();
 const before=await readBrief();
 if(delayed){
 const gate=Promise.withResolvers();
 await p.route('**/api/tasks/'+item.id+'/brief',async route=>{
  if(route.request().method()==='GET'){await gate.promise}
  await route.continue();
 });
 try{
  await p.locator('dialog button[type=submit]').click();await p.locator('.td-meta').filter({hasText:ca.name}).waitFor();
  await p.locator('.td-doc').click();
  assert.equal(await p.locator('[name=briefBody]').count(),0);
 }finally{gate.resolve()}
 }else{
  await p.locator('dialog button[type=submit]').click();await p.locator('.td-meta').filter({hasText:ca.name}).waitFor();
  await p.locator('.td-doc').click();
 }
 await p.locator('[name=briefBody]').waitFor({timeout:3000});
 assert.equal(await btn('核对两份内容').count(),0);
 assert.equal(await p.locator('[name=briefBody]').inputValue(),'按原件确认');
 await p.waitForTimeout(900); // Cross the 650 ms auto-retain boundary.
 const {current,draft}=await readBrief();
 assert.equal(current.version,2);
 assert.deepEqual(draft,before.draft);
 assert.ok(await p.locator('[name=briefBody]').evaluate(e=>e===document.activeElement));
 await p.locator('[name=briefBody]').fill('归案后本人修改');
 await btn('保存新版').click();await p.locator('.td-doc').filter({hasText:'归案后本人修改'}).waitFor();
 assert.equal((await readBrief()).current.version,3);
});

test('P2.2 check-only selection cannot offer a replacement even when a provider returns one',async t=>{
 const {p,btn,host,post,queue}=await writingHost(t);
 await post('/api/tasks',{name:'仅核对',initialBrief:{body:'保留核对原文',providedBy:'',references:[]}});
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').first().click();await p.locator('.td-doc').click();
 const body=p.locator('[name=briefBody]');await body.selectText();
 queue.push(['aurora_prepare_draft',{kind:'selection',title:'不应显示',text:'替换文本'}]);
 await btn('辅助编写工作要求').click();await btn('只检查这段').click();await btn('确认范围').click();
 await p.getByText('已按要求整理。',{exact:true}).waitFor();
 for(const label of ['采用到本人稿','比较上次建议'])assert.equal(await btn(label).count(),0);
 assert.equal(await body.inputValue(),'保留核对原文');
 await p.reload();await p.locator('.sx-row').first().click();await p.locator('.td-doc').click();
 await btn('辅助编写工作要求').click();
 await p.getByText('已按要求整理。',{exact:true}).waitFor();
 assert.equal(await p.getByText(/有未采用建议/).count(),0);
 for(const label of ['采用到本人稿','比较上次建议'])assert.equal(await btn(label).count(),0);
 assert.equal(await body.inputValue(),'保留核对原文');
});

test('P3 Case quick entry, scoped map and temporary view preserve origin',async t=>{
 const {p,btn,tasks,row,input}=await setup(t);
 await btn('Case').click();
 const name=p.getByPlaceholder('新建 Case，输入名称');
 await name.fill('新品试销');await name.press('Enter');
 const note=p.getByPlaceholder('在本案记一件事');
 await note.fill('核查包装');await note.press('Enter');await row('核查包装').waitFor();
 assert.ok((await tasks())[0].caseId);
 await note.fill('下一步');await note.press('Shift+g');
 assert.equal(await btn('退出星图').count(),0);
 await note.fill('下一步');
 await btn('本案星图').click();await p.locator('dialog .sc-node').first().waitFor();
 assert.equal(await p.getByLabel('星图范围').inputValue(),(await tasks())[0].caseId);
 await btn('退出星图').click();assert.equal(await note.inputValue(),'下一步');
 await row('核查包装').click();await btn('返回列表').click();await note.waitFor();
 assert.equal(await note.inputValue(),'下一步');
 await btn('返回 Case').click();await name.fill('第二案');
 await btn('全局星图').click();await p.locator('dialog .sc-node').first().waitFor();
 await btn('关系列表').click();await row('核查包装').click();
 await p.keyboard.press('Escape');await btn('退出星图').waitFor();
 await p.keyboard.press('Escape');await name.waitFor();
 assert.equal(await name.inputValue(),'第二案');
 await btn('任务').click();await input.fill('独立事项');await input.press('Enter');await row('独立事项').waitFor();
 assert.equal((await tasks()).find(x=>x.name==='独立事项').caseId,null);
 await btn('任务').focus();await p.keyboard.press('Shift+g');await btn('退出星图').click();await input.waitFor();
});

test('P3 selected split has one success, one failed and one lost reply, never resubmits success',async t=>{
 const {p,btn,tasks}=await setup(t);
 await btn('Case').click();const name=p.getByPlaceholder('新建 Case，输入名称');
 await name.fill('拆解范围');await name.press('Enter');await p.getByPlaceholder('在本案记一件事').waitFor();
 await btn('拆解任务').click();
 const calls=[];
 await p.route('**/api/tasks',async r=>{
  if(r.request().method()!=='POST')return r.continue();
  const {operationId,name}=r.request().postDataJSON();calls.push([operationId,name]);
  if(calls.length===2)return r.fulfill({status:400,json:{error:{code:'INVALID_INPUT'}}});
  if(calls.length===3){const result=await r.fetch();assert.ok(result.ok());return r.abort()}
  return r.continue();
 });
 for(let i=0;i<4;i++){
  await btn('＋ 添加一项').click();await p.getByLabel('候选任务名称').nth(i).fill('事项'+i);
  await p.getByLabel('选择第 '+(i+1)+' 项').setChecked(i!==3);
 }
 // Each row is temporarily pending while the batch is still submitting.
 // Wait for the batch result and its directory refresh, then check the lost receipt.
 const refreshed=()=>p.waitForResponse(r=>r.url().endsWith('/api/workspace/hub')&&r.ok());
 const first=refreshed();
 await btn('创建 3 项任务').click();
 await p.getByText(/已建 1 项，未建 1 项，待核对 1 项/).waitFor();await first;
 assert.equal(calls.length,3);
 const lookup=p.waitForResponse(r=>r.url().endsWith('/api/operations/'+calls[2][0])&&r.ok());
 const afterLookup=refreshed();
 await btn('核对原结果 · 1 项').click();
 assert.equal((await (await lookup).json()).state,'committed');await afterLookup;
 const result=p.getByText(/已建 1 项，未建 0 项，待核对 0 项/);
 await result.waitFor();assert.equal(calls.length,3);
 const retry=p.waitForResponse(r=>r.url().endsWith('/api/tasks')&&r.request().method()==='POST'&&r.ok());
 await btn('创建 1 项任务').click();await retry;
 await result.waitFor();
 assert.deepEqual((await tasks()).map(x=>x.name).sort(),['事项0','事项1','事项2']);
 assert.deepEqual(calls.map(x=>x[1]),['事项0','事项1','事项2','事项1']);
 assert.equal(new Set(calls.map(x=>x[0])).size,3);
});

test('P3 global map returns to independent task, remembers lens, search and case filter independently',async t=>{
 const {p,btn,row,enter}=await setup(t);
 await enter('自由任务');await row('自由任务').waitFor();await btn('Case').click();
 await p.evaluate(()=>{document.documentElement.requestFullscreen=()=>Promise.reject(Error('restricted'))});
 await btn('全局星图').click();await p.locator('dialog.sc-map[data-mode=focus]').waitFor();
 await btn('缩小').click();await p.getByLabel('搜索星图').fill('自由');
 await btn('自由任务').click();await btn('打开原件').click();await btn('返回列表').waitFor();
 await btn('Case').click();await p.getByLabel('搜索星图').waitFor();
 assert.equal(await p.getByLabel('搜索星图').inputValue(),'自由');
 assert.equal(await btn('复位镜头').innerText(),'85%');
 await btn('退出星图').click();await btn('任务').click();await btn('Case').click();
 await p.getByPlaceholder('新建 Case，输入名称').waitFor();
 assert.equal(await btn('退出星图').count(),0);
});

test('P3 explicit writing has one symbol, one editable field, no save, and no unrelated input',async t=>{
 const {p,btn,host,seen,post,answer}=await writingHost(t);
 const item=(await post('/api/cases',{name:'本案',background:'约四家门店',expectedOutcome:'另栏原文保持'})).item;
 await p.goto(host.origin+'/');await btn('Case').click();await p.locator('.sc-row').first().click();
 await btn('更多').click();await btn('Case 详情').click();await btn('编辑详情').click();
 const trigger=btn('推敲背景与预期');assert.equal(await trigger.innerText(),'✧');assert.equal(seen.length,0);
 await trigger.click();await btn('讨论').click();await btn('确认范围').click();
 await btn('填回背景').click();
 assert.equal(seen.length,1);assert.match(seen[0],/约四家门店/);assert.doesNotMatch(seen[0],/另栏原文保持/);
 assert.equal(await p.locator('textarea[name=background]').inputValue(),answer);
 assert.equal(await p.locator('textarea[name=expectedOutcome]').inputValue(),'另栏原文保持');
 assert.equal((await (await p.request.get(host.origin+'/api/cases/'+item.id)).json()).item.background,'约四家门店');
});

test('P3 no denied graph or list labels and no fallback to global scope after loss',async t=>{
 const {p,host,btn}=await setup(t);
 const {workspace}=await (await p.request.get(host.origin+'/api/management')).json();
 const make=async name=>p.request.post(host.origin+'/api/cases',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,operationId:randomUUID(),name}});
 const {item}=await (await make('原案')).json();await make('案外');await p.reload();
 await btn('Case').click();await p.locator('.sc-row').filter({hasText:'原案'}).click();
 let mode='full';
 await p.route('**/api/decision-map',async route=>{
  const r=await route.fetch(),data=await r.json();
  if(mode==='full')return route.fulfill({response:r});
  if(mode==='lost'){data.nodes=data.nodes.filter(n=>n.objectId!==item.id);data.edges=[];data.state='partial';data.issues=[{state:'forbidden',source:'case'}]}
  if(mode==='failed')return route.fulfill({status:503,body:''});
  return route.fulfill({json:data});
 });
 await btn('本案星图').click();await p.locator('.sc-node').waitFor();
 const search=p.getByLabel('搜索星图');await search.fill('案外');assert.equal(await p.locator('.sc-node').count(),0);
 await search.fill('');assert.deepEqual(await p.locator('.sc-node strong').allInnerTexts(),['原案']);
 await btn('退出星图').click();mode='lost';await btn('本案星图').click();
 const map=p.locator('.sc-map');await map.getByText(/无权查看/).waitFor();
 assert.doesNotMatch(await map.innerText(),/原案/);assert.equal(await map.locator('.sc-node').count(),0);
 await btn('关系列表').click();assert.equal(await map.locator('.sc-relations button').count(),0);
 mode='failed';await map.getByRole('button',{name:'重试'}).first().click();await map.getByText(/星图读取失败/).waitFor();
 assert.doesNotMatch(await map.innerText(),/原案|案外/);
});

test('P3 untouched Case dialogs leave no draft or stale close revision, return restores source',async t=>{
 const {p,btn,post,host,seen}=await writingHost(t);
 const item=(await post('/api/cases',{name:'核对原案'})).item;
 await post('/api/tasks',{name:'第一家门店',caseId:item.id});
 await p.goto(host.origin+'/');await btn('Case').click();
 const click=async(...names)=>{for(const name of names)await btn(name).click()};
 const esc=async()=>p.keyboard.press('Escape');
 await p.locator('.sc-row').click();
 await click('更多','Case 详情','编辑详情');await esc();await esc();
 await click('更多','推进状态','结束 Case');
 await p.locator('summary').filter({hasText:'查看未完工作'}).click();await p.getByText('任务 · 第一家门店',{exact:true}).waitFor();
 assert.equal(await btn('盘点未完工作').innerText(),'✧');
 await esc();
 assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>/^aurora\.draft\..+\.case\.(close|edit)\./.test(k))),[]);
 await click('本案星图','星图新建','新建任务');
 assert.equal(await btn('推敲工作要求').innerText(),'✧');
 assert.equal(await p.getByText(/讨论这份个人稿|梳理要求/).count(),0);
 await esc();await click('退出星图');
 await p.locator('.sc-row').click();await click('返回列表');
 await p.waitForSelector('.sc-row:focus');assert.match(await p.locator('.sc-row:focus').innerText(),/第一家门店/);
 await click('返回 Case');await p.waitForSelector('.sc-row:focus');assert.match(await p.locator('.sc-row:focus').innerText(),/核对原案/);
 assert.equal(seen.length,0);
});

test('P3 portfolio scope change isolates follow-ups and original coverage',async t=>{
 const {p,btn,post,host,seen,answer}=await writingHost(t);
 for(const name of ['原选择甲案','改选乙案'])await post('/api/cases',{name});
 await p.goto(host.origin+'/');await btn('Case').click();
 await btn('Case 菜单').click();await btn('持续推进').click();await btn('梳理推进情况').click();
 const options=p.locator('.wp-options input');
 await options.first().check();assert.equal(seen.length,0);
 await btn('分析推进情况').click();await btn('确认范围').click();
 await p.locator('.wp-answer').filter({hasText:answer}).waitFor();
 assert.equal(await btn('整理为知识稿').count(),1);
 await options.first().uncheck();await options.last().check();
 await p.getByText('此前范围 · 仅供回看').waitFor();
 assert.equal(await btn('整理为知识稿').count(),0);
 await p.getByLabel('追问推进情况').fill('怎么推进');await btn('追问').click();
 await btn('确认范围').click();
 await p.waitForFunction(()=>document.querySelectorAll('.wp-answer').length===2);
 const reports=await p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('aurora.progress.')))));
 assert.notEqual(reports[0].conversation,reports[1].conversation);
 assert.notEqual(reports[0].scope,reports[1].scope);
});

test('P3 exact goal version, dated observations, withdrawal and independent material preparation',async t=>{
 const {p,host,post,btn,seen}=await writingHost(t);
 const goal=(await post('/api/goals',confirmedGoalFields({action:'create',name:'门店覆盖率',criterion:'均已签到',period:'本月',scope:'两店'}))).definition;
 const data={value:null,text:'签到表已送达',observedAt:'2026-12-20',source:'回执',caliber:'',period:'',scope:'',unit:'',sample:'',limits:'',comparability:'unknown',maturity:'unknown'};
 const path='/api/goals/'+goal.id+'/manage';
 const observed=await post(path,{goalVersion:1,expectedRevision:1,kind:'observation',action:'record',data,sources:[]});
 const read=async()=>{
  await p.goto(host.origin+'/');await btn('Case').click();if(!await btn('退出星图').isVisible())await btn('全局星图').click();
  const node=btn(goal.name);assert.equal(await node.getAttribute('aria-description'),'V1');
  await node.click();await btn('本人判断').waitFor();
 };
 await read();
 await btn('讨论目标').click();
 const discussion=p.getByRole('dialog',{name:'讨论目标',exact:true});
 await discussion.getByLabel('本项要求').waitFor();
 assert.match(await discussion.innerText(),/门店覆盖率/);
 assert.doesNotMatch(await discussion.innerText(),/仍讨论原对象/);
 const source=await p.locator('dialog.six-layer.side[open]').filter({hasText:'本人判断'}).last().boundingBox();
 assert(source&&source.x>=0&&source.x+source.width<=(await discussion.boundingBox()).x+1);
 await p.keyboard.press('Escape');await discussion.waitFor({state:'hidden'});
 assert(await btn('讨论目标').evaluate(el=>el===document.activeElement));
 const details=p.locator('dialog[open]').last();
 assert.match(await details.innerText(),/2026-12-20/);
 assert.equal(await details.getByText(/签到表已送达/).count(),1);
 await btn('本人判断').click();assert.match(await details.innerText(),/2026-12-20/);await p.keyboard.press('Escape');
 await btn('引用本版准备任务').click();
 assert.equal(await details.locator('[name=caseId]').inputValue(),'');
 const sources=await p.evaluate(()=>Object.values(localStorage).flatMap(s=>{try{return JSON.parse(s)?.materials??[]}catch{return []}}));
 assert.ok(sources.some(x=>x.reference.kind==='goal_definition'&&x.reference.goalId===goal.id&&x.reference.version===1));
 assert.equal((await (await p.request.get(host.origin+'/api/tasks')).json()).tasks.length,0);
 await post(path,{goalVersion:1,expectedRevision:observed.item.revision,kind:'observation',action:'withdraw',targetId:observed.record.id,reason:'签收有误',data,sources:[]});
 await read();assert.doesNotMatch(await details.innerText(),/签到表已送达/);
 await p.keyboard.press('Escape');await btn('关系列表').click();await p.getByText('门店覆盖率 · V1',{exact:true}).waitFor();
 assert.equal(seen.length,0);
});

test('P3 Case strategy rows separate ungrouped tasks and fix first association only on confirmation',async t=>{
 const {p,btn,post,host,seen}=await writingHost(t);
 const item=(await post('/api/cases',{name:'测试分组'})).item;
 await post('/api/cases/'+item.id+'/strategies',{action:'create',name:'空策略',body:'不应显示为任务分组',expectedCaseRevision:item.revision});
 await post('/api/tasks',{name:'核实门店',caseId:item.id});
 const standalone=(await post('/api/tasks',{name:'准备纸袋'})).item;
 const read=async()=> (await (await p.request.get(host.origin+'/api/tasks/'+standalone.id)).json()).item;
 await p.goto(host.origin+'/');await btn('Case').click();await p.locator('.sc-row').click();
 const click=async(...names)=>{for(const name of names)await btn(name).click()};
 await click('更多','策略与关联','按策略分组');
 await p.getByRole('heading',{name:'未分组'}).waitFor();
 assert.equal(await p.getByRole('heading',{name:'空策略'}).count(),0);
 await click('更多','策略与关联','关联独立任务','准备纸袋');
 await btn('确认关联').waitFor();assert.equal((await read()).caseId,null);
 const result=p.waitForResponse(r=>r.url().includes(standalone.id)&&r.request().method()==='POST');
 await btn('确认关联').click();assert.ok((await result).ok());
 assert.equal((await read()).caseId,item.id);assert.equal(seen.length,0);
});

test('P3 whitespace does not claim a draft and keyboard transitions stay in the active sheet',async t=>{
 const {p:first,post,host}=await writingHost(t);
 await post('/api/cases',{name:'键盘办理'});
 const ctx=await first.context().browser().newContext(),p=await ctx.newPage(),other=await ctx.newPage();p.setDefaultTimeout(8000);const button=name=>p.getByRole('button',{name,exact:true}).first();
 for(const page of [p,other]){
  await page.goto(host.origin+'/?view=tasks');await page.getByRole('button',{name:'Case',exact:true}).click();
 }
 const check=async()=>{
  const field=page=>page.locator('.sc-note textarea');
  await field(p).fill('　  ');await field(p).press('Enter');
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('aurora.six.entry.')).length),0);
  await field(other).fill('另窗有效稿');
  assert.equal(await other.locator('.sc-note [role=alert]').count(),0);
  await field(other).fill('');
 };
 await check();
 for(const page of [p,other])await page.locator('.sc-row').click();
 await check();
 const focused=()=>p.evaluate(()=>document.hasFocus()&&!!document.activeElement.closest('.six-layer[open]'));
 await p.bringToFront();
 for(const action of ['更多','Case 详情','上一级','记录与成果','成果']){
  await button(action).press('Enter');assert.equal(await focused(),true,action);
 }
 await p.keyboard.press('Tab');assert.equal(await focused(),true);
 await p.keyboard.press('Escape');await p.waitForSelector('[aria-label="更多"]:focus');
});

test('P4 saved task opens a single dispatch sheet, no implicit material or submission',async t=>{
 const {p,row,btn,enter,writes}=await setup(t);
 await enter('发货核实');await row('发货核实').click();await btn('写下工作要求').click();
 await p.locator('[name=briefBody]').fill('按实际出库单确认数量');await btn('保存新版').click();
 await p.locator('.td-doc').waitFor();await btn('更多操作').click();await btn('外发与往来').click();
 const form=p.getByRole('dialog',{name:'外发任务'});
 await form.waitFor({timeout:2600});
 await form.getByLabel('收件人').fill('once@example.org');
 assert.equal(await form.locator('textarea:visible').count(),0);
 await form.getByText('附言与材料',{exact:true}).click();
 assert.equal(await form.locator('input:checked').count(),0);
 for(const width of [1360,900,390]){
  await p.setViewportSize({width,height:560});
  const body=form.locator('.dialog-body').first();
  assert.ok(await body.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&getComputedStyle(e).flexWrap==='nowrap'));
 }
 await btn('人工交接').click();await btn('复制全文').waitFor();
 await p.keyboard.press('Escape');await p.locator('.td-doc').waitFor();
 assert.equal(writes.filter(x=>x.includes('/dispatch/mail/')||x.includes('/packets')).length,0);
});

test('P4 drop a single Markdown document and preview before creating a private task',async t=>{
 const {p,btn,input,tasks,writes}=await setup(t);
 await input.fill('保留快记');
 const dataTransfer=await p.evaluateHandle(()=>{
  const value=new DataTransfer();
  value.items.add(new File(['# 汇总库存\n请逐店确认本周库存。'],'库存.md',{type:'text/markdown'}));
  return value
 });
 await input.dispatchEvent('drop',{dataTransfer});
 await p.getByText('库存.md',{exact:true}).waitFor();
 assert.equal(await input.inputValue(),'保留快记');
 await btn('预览导入').click();
 await btn('创建本地草稿').waitFor();
 assert.equal((await tasks()).length,0);
 await btn('创建本地草稿').click();
 await p.locator('.td-reader').waitFor();
 assert.equal((await tasks()).length,1);
 assert.equal(await p.locator('dialog[open]').count(),0);
 assert.equal(writes.filter(s=>s.includes('/dispatch/replies')||s.includes('/dispatch/mail/')).length,0);
});

test('P4 selected note goes to Pi only on consent and undo restores the exact unsent text',async t=>{
 const {p,btn,host,seen,post,answer}=await writingHost(t);
 await post('/api/tasks',{name:'测试外发',initialBrief:{body:'其余要求不能带出',references:[],providedBy:''}});
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').first().click();
 await btn('更多操作').click();await btn('外发与往来').click();
 await p.getByText('附言与材料',{exact:true}).click();
 const note=p.getByLabel('附言',{exact:true}),original='保留前文，只改此段，保留后文';
 await note.fill(original);
 const trigger=btn('推敲附言');assert.equal(await trigger.innerText(),'✧');await trigger.click();
 const draft=p.getByRole('textbox',{name:'本人稿'});
 await draft.selectText();await draft.evaluate(e=>e.setSelectionRange(5,9));
 await p.getByText('仅讨论选段 · 改用全文').waitFor();assert.equal(seen.length,0);
 await btn('讨论').click();await btn('确认范围').click();
 await btn('填回附言').click();assert.equal(seen.length,1);
 assert.match(seen[0],/只改此段/);assert.doesNotMatch(seen[0],/保留前文|保留后文|其余要求不能带出/);
 assert.equal(await note.inputValue(),'保留前文，'+answer+'，保留后文');
 await btn('撤销采用').click();assert.equal(await note.inputValue(),original);
 await trigger.click();await draft.selectText();await draft.evaluate(e=>e.setSelectionRange(5,9));
 await p.getByText('仅讨论选段 · 改用全文').click();
 await btn('讨论').click();await btn('确认范围').click();await btn('填回附言').click();
 assert.equal(seen.length,2);assert.ok(seen[1].includes(original));assert.equal(await note.inputValue(),answer);
});

test('P5 local intake, exact reader, temporary map and return to original search',async t=>{
 const {p,btn,writes}=await setup(t);
 await btn('知识').click();await btn('接收').click({timeout:3000});
 const body=p.locator('[name=knowledgeBody]');
 await body.fill('交付条件。\n周四中午到货。');
 assert.equal(await p.locator('[name=knowledgeName]').inputValue(),'交付条件');
 await btn('确认为知识').click();await p.locator('.sk-reader h1').waitFor();
 assert.equal(await p.locator('.sk-reader h1').innerText(),'交付条件');
 await btn('返回目录').click();const q=p.getByRole('textbox',{name:'搜索知识'});
 await q.fill('交付');await q.press('Enter');await p.waitForURL(/q=/);
 await p.locator('.sk-row').first().click();await p.locator('.sk-reader h1').waitFor();
 const url=p.url();await p.keyboard.press('Shift+g');await p.locator('.sc-star, .ss-star, [aria-label="退出星图"]').first().waitFor();
 await p.keyboard.press('Escape');assert.equal(p.url(),url);
 await p.setViewportSize({width:390,height:844});await btn('知识更多操作').click();
 await btn('引用与影响').click();await p.getByText('当前引用',{exact:true}).waitFor();
 await p.keyboard.press('Escape');await btn('返回目录').click();assert.equal(await q.inputValue(),'交付');
 await btn('清除搜索').click();assert.equal(await q.inputValue(),'');
 assert.deepEqual(writes.filter(x=>x.includes('/assistant/')&&!['/api/assistant/policy','/api/assistant/impact','/api/assistant/hits'].includes(x)),[]);
});

test('P5 material intake is separate from confirmation and a knowledge reference only edits the draft',async t=>{
 const {p,btn,enter,writes}=await setup(t);
 await enter('等待引用');
 await btn('知识').click();await btn('接收').click();
 await p.locator('[name=knowledgeBody]').fill('门店流程。\n先检查日期。');
 const confirmed=()=>writes.filter(x=>x.startsWith('/api/knowledge/')&&x.endsWith('/confirm')).length;
 await btn('只存材料').click();await p.locator('[name=knowledgeBody]').waitFor({state:'detached'});
 assert.equal(confirmed(),0);
 await p.locator('.sk-head [aria-expanded]').click();await btn('材料与接收记录').click();
 await btn('门店流程 · 从材料继续').click();await btn('确认为知识').click();
 const task=(await (await p.request.get(new URL('/api/tasks',p.url()).href)).json()).tasks[0].item;
 await p.route('**/api/tasks/'+task.id,async route=>{await new Promise(resolve=>setTimeout(resolve,500));await route.continue()});
 await btn('用于任务').click();await p.getByRole('dialog').getByText('等待引用',{exact:true}).click();
 await p.locator('[name=briefBody]').waitFor();assert.equal(confirmed(),1);
 assert.equal(writes.filter(x=>x.endsWith('/brief/versions')).length,0);
 await p.locator('[name=briefBody]').fill('仅引用首版');await btn('保存新版').click();
 await p.locator('.td-doc').waitFor();
 const read=async()=> (await p.request.get(new URL('/api/tasks/'+task.id+'/brief',p.url()).href)).json();
 const saved=await read();assert.equal(saved.current.materials[0].reference.version,1);
 await btn('知识').click();await p.locator('.sk-row').first().click();await btn('知识更多操作').click();
 await btn('引用与影响').click();await p.getByText(/说明书 v2 · 知识 v1/).first().waitFor();
 assert.equal(await p.getByText(/未保存为新版 · 全文/).count(),0);
 await p.keyboard.press('Escape');await btn('知识更多操作').click();
 await btn('修订').click();await p.locator('[name=knowledgeBody]').fill('修订后的门店流程');
 await p.locator('[name=knowledgeReason]').fill('更新核对日期');await btn('确认接收新版本').click();
 await p.waitForURL(/version=2/);assert.deepEqual((await read()).current,saved.current);
 await btn('知识更多操作').click();await btn('版本差异').click();await p.locator('.knowledge-diff-field').first().waitFor();
 assert.equal(await p.locator('.knowledge-diff-field:not(.is-changed)').count(),0);
});

test('P5 package intake selects only the eligible item and commits once',async t=>{
 const {p,btn,writes}=await setup(t);
 await btn('知识').click();await btn('接收').click();await btn('规范包与其他来源').click();
 await p.getByLabel('选择规范知识 ZIP',{exact:true}).setInputFiles(new URL('../fixtures/knowledge-delivery-packages/archives/partial-items.zip',import.meta.url).pathname);
 await btn('接收所选知识').click();
 await btn('确认接收 1 项知识').waitFor();
 const choices=p.locator('dialog .package-selection input[type=checkbox]');
 assert.equal(await choices.count(),2);assert(await choices.first().isChecked());assert(await choices.last().isDisabled());
 assert.equal(writes.filter(x=>x.endsWith('/receptions')).length,0);
 await btn('确认接收 1 项知识').click();await p.getByText('已形成逐项接收回执。材料、知识与语义分别记实。').waitFor();
 assert.equal(writes.filter(x=>x.endsWith('/receptions')).length,1);
});

test('P5 library consent pins both actual answers to their own readable versions',async t=>{
 const {p,btn,host,seen,queue,post}=await writingHost(t);
 const ids=[randomUUID(),randomUUID()];
 for(const [i,id] of ids.entries()){
  await post('/api/knowledge/'+id+'/confirm',{expectedVersion:0,expectedRevision:0,baseVersion:0,
   snapshot:{...emptyKnowledgeSnapshot(),name:'到货约定'+(i+1),body:'第'+(i+1)+'批需要核对发出日期'},reason:''});
  queue.push(['aurora_search_sources',{query:'knowledge:'+id+':1',offset:'0'}]);
 }
 await p.goto(host.origin+'/');await btn('知识').click();
 await p.getByLabel('搜索知识',{exact:true}).fill('到货约定');
 const ask=btn('结合知识回答');assert.equal(await ask.innerText(),'✧');await ask.click();
 await btn('确认范围').waitFor();assert.equal(seen.length,0);
 await btn('确认范围').click();
 await p.locator('.kw-work a').nth(1).waitFor();
 const links=await p.locator('.kw-work a').evaluateAll(nodes=>nodes.map(n=>n.href));
 assert.deepEqual(links.map(link=>new URL(link).searchParams.get('asset')).sort(),ids.sort());
 for(const link of links){
  assert.equal(new URL(link).searchParams.get('version'),'1');
  await p.goto(link);await p.getByText(/第[12]批需要核对发出日期/).first().waitFor();
 }
});

test('P5 exact excerpt stays in my draft and appears in impact',async t=>{
 const {p,btn,enter}=await setup(t);
 await enter('摘录工作');await p.locator('.sx-row').filter({hasText:'摘录工作'}).first().waitFor();
 await btn('知识').click();await btn('接收').click();
 const body=p.locator('[name=knowledgeBody]');
 await body.fill('📝原句。仅供参考。');
 await btn('确认为知识').click();await btn('用于任务').click();
 const target=p.getByRole('dialog').getByText('摘录工作',{exact:true});
 await target.waitFor();
 await btn('仅引用选段').click({timeout:2500});
 const excerpt=p.getByLabel('选择连续原文');
 if(process.platform==='darwin'){
  // In macOS Headless Shell arrow keys leave a read-only textarea's selection unchanged.
  const {start,end,y}=await excerpt.evaluate(el=>{
   const box=el.getBoundingClientRect(),style=getComputedStyle(el);
   const ctx=document.createElement('canvas').getContext('2d');
   ctx.font=style.font;
   const x=box.left+el.clientLeft+parseFloat(style.paddingLeft);
   return {start:x+ctx.measureText('📝').width,end:x+ctx.measureText('📝原句').width,
    y:box.top+el.clientTop+parseFloat(style.paddingTop)+parseFloat(style.fontSize)/2};
  });
  await p.mouse.move(start,y);await p.mouse.down();
  await p.mouse.move(end,y,{steps:5});await p.mouse.up();
 }else{
  await excerpt.focus();
  for(const key of ['Home','ArrowRight','Shift+ArrowRight','Shift+ArrowRight'])await excerpt.press(key);
 }
 assert.equal(await excerpt.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),'原句');
 const stored=p.waitForResponse(r=>r.url().endsWith('/brief/draft')&&r.ok(),{timeout:5000});
 await target.click();await p.locator('[name=briefBody]').waitFor();await stored;
 const task=(await (await p.request.get(new URL('/api/tasks',p.url()).href)).json()).tasks[0].item;
 const read=async()=> (await p.request.get(new URL('/api/tasks/'+task.id+'/brief',p.url()).href)).json();
 const view=await read();assert.equal(view.current.version,1);assert.deepEqual(view.draft.materials[0].range,{kind:'excerpt',start:1,end:3});
 await btn('知识').click();await p.locator('.sk-row').first().click();await btn('知识更多操作').click();await btn('引用与影响').click();
 await p.getByRole('dialog',{name:'引用与影响'}).getByText('本人稿',{exact:true}).waitFor();await p.getByText(/未保存为新版 · 节选/).waitFor();
});

test('P5 extract selection does not include adjacent draft text, edit then undo without saving',async t=>{
 const {p,btn,host,post,queue,seen}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'核对采样'});
 const path='/api/tasks/'+item.id+'/self-completions';
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').filter({hasText:item.name}).first().click();
 await btn('完成').click();await p.getByPlaceholder('写下实际结果').fill('已核对样本。');
 await btn('记录完成').click();await btn('更正并恢复').waitFor();
 const {current}=await (await p.request.get(host.origin+path)).json();
 await btn('更多操作').click();await btn('提炼知识').click();
 const body=p.locator('[name=knowledgeBody]');await body.waitFor();
 assert.equal(await body.inputValue(),'已核对样本。');
 const original='不提供的邻文只改这个段落其余保留';
 await body.fill(original);await body.evaluate(el=>el.setSelectionRange(6,12));
 queue.push(['aurora_search_sources',{query:'self:'+current.id+':'+current.taskRevision,offset:'0'}],
  ['aurora_prepare_draft',{kind:'knowledge',summary:'检查',tags:'核对',scope:'样本',conditions:'',title:'抽样方法',text:'建议内容'}]);
 await btn('推敲提炼稿').click();await btn('智能提炼').click();await btn('确认范围').click();
 await p.getByLabel('编辑提炼建议').fill('改写后的选段');
 // Check the active Provider request, including the continuation after reading the source.
 assert(seen.length>=2);
 for(const request of seen){
  assert.match(request,/个案数值/);assert.match(request,/排除.*原因/);assert.match(request,/保留明确规定的阈值/);
  const {messages,tools}=JSON.parse(request);
  const draft=tools.find(t=>t.function.name==='aurora_prepare_draft').function;
  assert.match(draft.description,/单句规定.*个案事实.*禁止调用/);
  assert.match(draft.description,/非空标题.*正文.*空参数/);
  assert.match(draft.parameters.properties.text.description,/正文.*场景.*条件.*例外/u);
  assert.equal(draft.parameters.additionalProperties,false);
  assert.deepEqual([...draft.parameters.required].sort(),['conditions','kind','scope','summary','tags','text','title']);
  const system=messages.find(m=>m.role==='system'||m.role==='developer').content;
  assert.match(system,/候选正文.*规定.*数量.*单位/);
  assert.match(system,/只读正文.*标题.*标签/u);
  assert.match(system,/单次观察.*同一数字/);
  assert.match(system,/没有.*方法.*不调用.*aurora_prepare_draft/);
 }
 assert.ok(seen[0].includes('只改这个段落'));assert.ok(seen.every(x=>!x.includes('不提供的邻文')&&!x.includes('其余保留')));
 assert.equal(await body.inputValue(),original);await btn('填回本人稿').click();
 assert.equal(await body.inputValue(),'不提供的邻文改写后的选段其余保留');
 await btn('撤销调整').click();assert.equal(await body.inputValue(),original);
});

test('P5 extraction binds only @primary to the authorized outcome and returns its exact revision',async t=>{
 const {p,btn,host,post,queue,seen,answer}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'封存规则'});
 const path='/api/tasks/'+item.id+'/self-completions',note='试行组封存要求：每套必须封存三张。';
 await post(path,{action:'complete',expectedRevision:1,note});
 const {current}=await (await p.request.get(host.origin+path)).json();
 await p.goto(host.origin+'/?view=tasks');await btn('任务范围').click();await btn('全部任务').click();
 await p.locator('.sx-row').filter({hasText:item.name}).first().click();
 await btn('更多操作').click();await btn('提炼知识').click();
 for(const query of ['@primarx','@primary'])queue.push(['aurora_search_sources',{query,offset:'0'}]);
 const sent=p.waitForResponse(r=>r.url().endsWith('/api/assistant/send'));
 await btn('推敲提炼稿').click();await btn('智能提炼').click();await btn('确认范围').click();
 await sent;
 const replies=JSON.parse(seen.at(-1)).messages.filter(m=>m.role==='tool').map(m=>JSON.parse(m.content));
 assert.deepEqual(replies[0].items,[]);
 assert.equal(replies[1].key,'self:'+current.id+':'+current.taskRevision);
 assert.equal(replies[1].text,note);
 // The unchanged editor is not a competing source or an extra assignment.
 assert.doesNotMatch(seen[0],/当前个人稿/);
 assert.ok(!seen[0].includes(note));
 assert.match(seen.at(-1),/可编辑候选/);

 const initial=await (await sent).json(),before=seen.length;
 assert(!seen.some(raw=>raw.includes('本轮只回答问题')));
 // The first turn clears the question after its HTTP response, when the reply renders.
 await p.getByText(answer,{exact:true}).waitFor();
 await p.getByLabel('提问或调整知识稿').fill('适用范围是什么？其他组呢？');
 queue.push(['aurora_search_sources',{query:'@primary',offset:'0'}]);
 const follow=p.waitForResponse(r=>r.url().endsWith('/api/assistant/send'));
 await btn('只问问题').click();
 const view=await (await follow).json();
 assert.equal(view.thread.conversation,initial.thread.conversation);
 assert.deepEqual(view.authorized,[replies[1].key]);
 assert.equal(view.turns.length,2);
 assert.deepEqual(view.turns[1].suggestions,[]);
 const requests=seen.slice(before).map(raw=>JSON.parse(raw));
 assert.equal(requests.length,2);
 const last=requests[1].messages.filter(m=>m.role==='tool').at(-1);
 assert.deepEqual(JSON.parse(last.content),replies[1]);
 for(const {messages,tools} of requests){
  assert.deepEqual(tools.map(t=>t.function.name),['aurora_search_sources']);
  const system=messages.find(m=>m.role==='system'||m.role==='developer').content;
  assert.match(system,/适用范围.*原文.*场景/u);
  assert.match(system,/未说明.*排除/u);
  assert.match(system,/必要条件.*动作/u);
  assert.match(system,/本轮只回答问题.*引用.*完整规则.*条件.*例外/u);
 }
 assert.equal(await p.locator('[name=knowledgeBody]').inputValue(),note);
});

test('P5 scope search, source search, same-name revision and empty draft disposal',async t=>{
 const {p,btn,host,post}=await writingHost(t);
 const id=randomUUID();
 await post('/api/knowledge/'+id+'/confirm',{expectedVersion:0,expectedRevision:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'交付方法',body:'原件内容',scope:'庭院适用',source:'发货原文'},reason:''});
 const matched=async(q,body=false)=>(await (await p.request.get(host.origin+'/api/knowledge?extended=1&q='+encodeURIComponent(q)+'&body='+(body?'1':'0'))).json()).matched;
 assert.equal(await matched('庭院适用'),1);assert.equal(await matched('发货原文'),0);assert.equal(await matched('发货原文',true),1);
 await p.goto(host.origin+'/');await btn('知识').click();await btn('接收').click();
 const body=p.locator('[name=knowledgeBody]');await body.fill('临时');await body.fill('');await p.keyboard.press('Escape');
 assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(x=>x.startsWith('aurora.knowledge.draft.')).length),0);
 await btn('接收').click();await body.fill('交付方法。更新内容');
 await p.getByText('适用与分类',{exact:true}).click();await p.locator('[name=knowledgeConditions]').fill('不支持离线');
 await btn('对照同名知识').click();await btn('改为修订此版').click();
 assert.equal(await p.locator('[name=knowledgeConditions]').inputValue(),'不支持离线');
 assert.equal(await body.inputValue(),'交付方法。更新内容');
 await p.locator('[name=knowledgeReason]').fill('补充条件');await btn('确认接收新版本').click();
 await p.waitForURL(/version=2/);assert.ok(p.url().includes(id));
});

test('P5 narrower library permits only the chosen version',async t=>{
 const {p,btn,host,post,queue,seen}=await writingHost(t);
 const ids=[randomUUID(),randomUUID()];
 for(const [i,id] of ids.entries())await post('/api/knowledge/'+id+'/confirm',{expectedVersion:0,expectedRevision:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'范围示例'+i,body:'受控正文'+i},reason:''});
 await p.goto(host.origin+'/');await btn('知识').click();await btn('检索选项').click();
 await p.getByText('限定回答依据',{exact:true}).click();
 await p.getByLabel('范围示例0 · v1').check();
 await p.getByLabel('搜索知识',{exact:true}).fill('概括范围示例');
 queue.push(['aurora_search_sources',{query:'knowledge:'+ids[0]+':1',offset:'0'}]);
 await btn('结合知识回答').click();await btn('确认范围').click();
 await p.locator('.kw-work a').first().waitFor();
 assert.equal(await p.locator('.kw-work a').count(),1);
 assert.ok(seen.at(-1).includes('受控正文0'));assert.ok(seen.every(x=>!x.includes('受控正文1')));
});

test('P6 workspace is read only until edit, protects conflict draft and checks original rename once',async t=>{
 const {p,btn,row,host,writes,input}=await setup(t);
 const view=async()=> (await (await p.request.get(host.origin+'/api/workspace/preferences')).json());
 const actor=async()=> (await (await p.request.get(host.origin+'/api/management')).json()).actor;
 const identity=await actor(),before=await view();
 await input.fill('保留输入与选段');await input.evaluate(el=>el.setSelectionRange(1,5));
 await btn('空间菜单').click();await row('空间资料').click();
 await btn('更改空间名称').waitFor({timeout:3000});assert.equal(await p.locator('[name=workspaceName]').count(),0);
 await btn('更改空间名称').click();const name=p.getByLabel('空间名称',{exact:true});
 assert.ok(await btn('保存名称').isDisabled());await name.fill('我的名称');
 const r=await p.request.post(host.origin+'/api/workspace/rename',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
  data:{workspaceId:before.workspace.id,expectedRevision:before.revision,operationId:randomUUID(),name:'另一窗口'}});
 assert.ok(r.ok(),await r.text());
 await btn('保存名称').click();await btn('保留本人输入').click();assert.equal(await name.inputValue(),'我的名称');
 await p.setViewportSize({width:390,height:844});
 await p.route('**/api/workspace/rename',async r=>{const response=await r.fetch();assert.ok(response.ok());await r.abort()});
 await btn('保存名称').click();await btn('核对原操作').click();
 // The pending sheet echoes the draft. Check the saved name after it closes.
 await p.getByRole('dialog',{name:'空间资料'}).waitFor({state:'hidden'});
 assert.equal(writes.filter(x=>x==='/api/workspace/rename').length,2);
 const after=await view();assert.equal(after.workspace.id,before.workspace.id);assert.equal(after.workspace.name,'我的名称');
 assert.ok(identity.id);assert.deepEqual(await actor(),identity);assert.equal(after.revision,before.revision+2);
 assert.equal(await input.inputValue(),'保留输入与选段');assert.deepEqual(await input.evaluate(el=>[el.selectionStart,el.selectionEnd]),[1,5]);
 await btn('打开导航').click();
 await btn('空间菜单').getByText('我的名称',{exact:true}).waitFor();
 await btn('空间菜单').click();await row('空间资料').click();
 await p.getByRole('dialog',{name:'空间资料'}).getByRole('definition').filter({hasText:/^我的名称$/}).waitFor();
});

test('P6 downloaded bytes, failed preflight, review without writing and lost restore reply',async t=>{
 const {p,btn,row,writes,input}=await setup(t);
 const pending='窗口输入不入包';await input.fill(pending);
 await btn('空间菜单').click();await btn('设置').click();await row('本地数据与备份').click();
 await p.getByText(/未加密.*2 GiB/).waitFor();
 const download=p.waitForEvent('download');
 await btn('生成本地备份').click({timeout:3500});
 const file=readFileSync(await (await download).path());assert.equal(file.subarray(0,8).toString(),'Aurora01');
 assert.equal(file.includes(Buffer.from(pending)),false);
 const select=buffer=>p.getByLabel('选择备份文件').setInputFiles({name:'隔离.aurora',mimeType:'application/octet-stream',buffer});
 const restoreCount=()=>writes.filter(x=>x.endsWith('/backup/restore')).length;
 await select(file.subarray(0,file.length-5));await p.getByText('未通过预检',{exact:true}).waitFor();
 assert.equal(restoreCount(),0);await select(file);await btn('确认替换').waitFor();
 assert.ok(await btn('确认替换').isDisabled());await btn('取消').click();
 assert.equal(restoreCount(),0);
 await select(file);await p.getByRole('checkbox',{name:/已核对范围/}).check();
 assert.ok(await btn('确认替换').isEnabled());
 await p.route('**/backup/restore',async route=>{const r=await route.fetch();assert.ok(r.ok());await route.abort()});
 let first=true;
 await p.route('**/backup/status',async route=>{if(first){first=false;return route.abort()}return route.continue()});
 await btn('确认替换').click();
 await btn('核对原结果').waitFor();assert.equal(await btn('确认替换').count(),0);
 await Promise.all([p.waitForNavigation(),btn('核对原结果').click()]);
 await p.getByText(/原目录保留.*授权待核对/).waitFor();assert.equal(restoreCount(),1);
 assert.deepEqual(await p.getByRole('navigation',{name:'主要导航',includeHidden:true}).locator('button').allTextContents(),['首页','任务','日历','Case','知识']);
});

test('P6 settings return preserves editor selection, scroll and route',async t=>{
 const {p,btn,row,enter}=await setup(t);
 await enter('核对样稿');await row('核对样稿').click();await btn('写下工作要求').click();
 const draft=p.locator('[name=briefBody]'),url=p.url();
 await draft.fill('需保留的编辑内容\n'.repeat(160));
 await draft.evaluate(el=>{el.setSelectionRange(70,81);el.closest('.td-reader').scrollTop=100});
 const state=()=>draft.evaluate(el=>[el.selectionStart,el.selectionEnd,el.closest('.td-reader').scrollTop,el.value]);
 const before=await state();assert.ok(before[2]>0);
 await btn('空间菜单').click();await btn('设置').click();await row('本地数据与备份').click();
 await btn('生成本地备份').waitFor();await p.keyboard.press('Escape');
 await p.waitForFunction(()=>document.activeElement?.getAttribute('name')==='briefBody');
 assert.deepEqual(await state(),before);assert.equal(p.url(),url);
});

test('P6 restored directory does not silently reactivate a persistent model grant',async t=>{
 const {workspace,actor,p,btn,seen,host,post}=await writingHost(t);
 await p.goto(host.origin+'/?view=tasks');
 const payload={actorId:actor.id,conversation:''},conversation=randomUUID();
 const before=await post('/api/assistant/policy',payload);
 const view=await post('/api/assistant/create',{actorId:actor.id,conversation,target:{kind:'workspace',object:workspace.id,version:1,part:'compose',record:randomUUID()}});
 await post('/api/assistant/policy-save',{actorId:actor.id,conversation,revision:before.revision,
  change:{type:'grant',operation:randomUUID(),modelRevision:view.model.revision,range:view.range,
   grant:{mode:'workspace',future:false,knowledge:true,business:true}}});
 assert.equal((await post('/api/assistant/policy',payload)).valid,true);
 await btn('空间菜单').click();await btn('设置').click();await p.getByRole('button',{name:/本地数据与备份/}).click();
 const download=p.waitForEvent('download');await btn('生成本地备份').click();
 await p.getByLabel('选择备份文件').setInputFiles(await (await download).path());
 await p.getByRole('checkbox',{name:/已核对范围/}).check();
 await Promise.all([p.waitForNavigation(),btn('确认替换').click()]);
 await p.getByText(/原目录保留.*授权待核对/).waitFor();
 const after=await p.evaluate(async data=>{
  const response=await fetch('/api/assistant/policy',{method:'POST',headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify(data)});
  return response.json();
 },{workspaceId:workspace.id,...payload});
 assert.equal(after.valid,false);assert.equal(seen.length,0);
});

test('P6 checks fresh Host name and unresolved operations both before preview and before replacement',async t=>{
 const {p,host,btn,row,enter,writes}=await setup(t);
 await btn('空间菜单').click();await btn('设置').click();await row('本地数据与备份').click();
 const download=p.waitForEvent('download');await btn('生成本地备份').click();
 const file=await (await download).path();
 const other=await p.context().newPage();await other.goto(host.origin+'/?view=tasks');
 const click=name=>other.getByRole('button',{name,exact:true}).first().click();
 async function rename(value){
  await click('空间菜单');await other.getByText('空间资料',{exact:true}).click();
  await click('更改空间名称');await other.locator('[name=workspaceName]').fill(value);await click('保存名称');
 }
 await rename('另一页明确改名');await other.locator('.sx-space').filter({hasText:'另一页明确改名'}).waitFor();
 const select=()=>p.getByLabel('选择备份文件').setInputFiles(file);
 await select();await btn('确认替换').waitFor();
 assert.match(await p.locator('.sx-local dd').first().innerText(),/^另一页明确改名 → /);
 await p.getByRole('checkbox',{name:/已核对范围/}).check();
 await other.route('**/api/workspace/rename',async r=>{const res=await r.fetch();assert.ok(res.ok());await r.abort()});
 await rename('保留原回执');await other.getByText('核对原操作',{exact:true}).waitFor();
 await btn('确认替换').click();
 const guard=p.getByText(/请先核对空间更名/);
 await guard.waitFor();assert.equal(writes.filter(x=>x.endsWith('/backup/restore')).length,0);
 await select();await btn('重新选择').waitFor();assert.ok(await guard.isVisible());
 assert.equal(writes.filter(x=>x.endsWith('/backup/preview')).length,1);
 await click('核对原操作');await other.locator('.sx-space').filter({hasText:'保留原回执'}).waitFor();
 await select();await btn('确认替换').waitFor();assert.match(await p.locator('.sx-local dd').first().innerText(),/^保留原回执 → /);
 await btn('取消').click();await p.keyboard.press('Escape');
 await p.route('**/api/tasks',async r=>{
  if(r.request().method()!=='POST')return r.continue();
  const response=await r.fetch();assert.ok(response.ok());await r.abort();
 });
 await enter('待核快记');await btn('核对原操作').waitFor();
 await btn('空间菜单').click();await btn('设置').click();await row('本地数据与备份').click();
 await select();await p.getByText(/请先核对任务/).waitFor();
 assert.equal(writes.filter(x=>x.endsWith('/backup/restore')).length,0);
});

for(const legacy of [false,true])test('P6 '+(legacy?'settings':'workspace')+' rename without a receipt stays read-only until explicit retry with the same operation',async t=>{
 const {p,btn,row,host}=await setup(t);
 const attempts=[];
 await p.route('**/api/workspace/rename',async r=>{
  attempts.push(r.request().postDataJSON());
  return attempts.length===1?r.abort():r.continue();
 });
 if(legacy){await p.goto(host.origin+'/settings');await btn('本地工作空间资料').click()}
 else{await btn('空间菜单').click();await row('空间资料').click();await btn('更改空间名称').click()}
 await p.locator('[name=workspaceName]').fill('原号重试');await btn(legacy?'保存空间名称':'保存名称').click();
 await p.locator('dialog[open]').getByRole('button',{name:/核对原/}).click();await btn('按原操作号重试').waitFor();
 assert.equal(attempts.length,1);await btn('按原操作号重试').click();
 await p.locator(legacy?'.workspace-switcher':'.sx-space').filter({hasText:'原号重试'}).waitFor();
 assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);
});

async function reviewFixture(t){
 const ui=await setup(t),{p,host}=ui;
 const {workspace}=await (await p.request.get(host.origin+'/api/management')).json();
 const post=async (path,input)=>{
  const r=await p.request.post(host.origin+'/api/'+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,operationId:randomUUID(),...input}});
  assert(r.ok(),await r.text());return r.json();
 };
 return {...ui,post,workspaceId:workspace.id};
}

test('P7 scoped list filters by type and name without discarding adjacent labels',async t=>{
 const {p,btn,post}=await reviewFixture(t);
 const {item}=await post('cases',{name:'春季试销'});
 await post('cases',{name:'其他门店'});
 const {strategy,item:updated}=await post('cases/'+item.id+'/strategies',{action:'create',name:'首批试点',body:'核实供货',expectedCaseRevision:item.revision});
 await post('tasks',{name:'核对包装',caseId:item.id,strategyId:strategy.id,expectedStrategyRevision:strategy.revision,expectedCaseRevision:updated.revision});
 await p.reload();await p.setViewportSize({width:390,height:844});
 await btn('打开导航').click();await btn('Case').click();await btn('全局星图').click();
 await p.locator('.sc-node').first().waitFor();await btn('关系列表').click();
 const list=p.locator('.sc-relations'),type=list.getByLabel('类型'),q=p.getByLabel('搜索星图');
 assert.equal(await type.count(),1);assert.equal(await type.inputValue(),'');
 await type.selectOption({label:'策略'});await q.fill('首批');
 const row=list.locator('button:has(strong)');assert.equal(await row.count(),1);
 assert.match(await list.innerText(),/1 项/);assert.match(await row.innerText(),/春季试销/);assert.match(await row.innerText(),/核对包装/);
 await row.press('Enter');await btn('修订策略').waitFor();await p.keyboard.press('Escape');
 assert(await row.evaluate(e=>document.activeElement===e));assert.equal(await q.inputValue(),'首批');
 assert.equal(await type.locator('option:checked').innerText(),'策略');
 await q.fill('其他门店');assert.equal(await row.count(),0);
 await q.fill('');assert.equal(await row.count(),1);
 await btn('关系图').click();assert.equal(await p.locator('.sc-node').count(),4);
 await btn('关系列表').click();assert.equal(await type.inputValue(),'');
 await p.getByLabel('星图范围').selectOption(item.id);
 await type.selectOption({label:'Case'});assert.equal(await row.count(),1);assert.doesNotMatch(await list.innerText(),/其他门店/);
 await q.fill('其他门店');await list.getByRole('button',{name:'清除筛选'}).click();
 assert.equal(await type.inputValue(),'');assert.equal(await q.inputValue(),'');
 assert.equal(await p.getByLabel('星图范围').inputValue(),item.id);
 assert.equal(await row.count(),3);assert.doesNotMatch(await list.innerText(),/其他门店/);
 assert(await type.evaluate(e=>document.activeElement===e));
});

test('P7 failed map retry keeps the keyboard in the map',async t=>{
 const {p,btn,post}=await reviewFixture(t);
 await post('cases',{name:'原案'});await p.reload();await btn('Case').click();
 await p.route('**/api/decision-map',r=>r.abort(),{times:1});
 await btn('全局星图').click();await btn('重试').press('Enter');await p.locator('.sc-node').waitFor();
 assert(await p.locator('.sc-map').evaluate(e=>e.contains(document.activeElement)));
});

test('P7 keyboard opens exact knowledge and returns to the activating row',async t=>{
 const {p,btn,post}=await reviewFixture(t);
 for(const name of ['包装尺寸','包装日期'])await post('knowledge/'+randomUUID()+'/confirm',{expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name,body:'已核实。'},reason:''});
 await p.setViewportSize({width:390,height:844});
 await btn('打开导航').click();await btn('知识').click();
 const row=p.locator('.sk-row').filter({hasText:'包装尺寸'});await p.route('**/api/knowledge/*/versions/1*',r=>r.abort(),{times:1});await row.press('Enter');
 const retry=btn('重试准确知识版本');await retry.waitFor();assert(await retry.evaluate(e=>document.activeElement===e));
 await retry.press('Enter');
 const title=p.locator('.sk-reader h1');await title.waitFor();assert.equal(await title.innerText(),'包装尺寸');
 assert(await title.evaluate(e=>document.activeElement===e));
 await btn('返回目录').press('Enter');await row.waitFor();
 assert(await row.evaluate(e=>document.activeElement===e));
 await row.press('Enter');await title.waitFor();
 assert(await title.evaluate(e=>document.activeElement===e));
});

for(const kind of ['file','body'])test('P7 accepted '+kind+' only offers extraction with a usable body',async t=>{
 const {p,btn,post,workspaceId,host}=await reviewFixture(t);
 const {base,delivery,raw}=await sampleDelivery({p,host,post,workspaceId},kind,'试点组签收样品，包装尺寸核对完毕。');
 await p.reload();await btn('任务范围').click();await btn('全部任务').click();await p.locator('.sx-row').filter({hasText:'核对样品'}).click();await btn('更正验收记录').waitFor();
 if(kind==='body'){
  const start=p.getByRole('button',{name:'提炼知识',exact:true,disabled:false});
  await p.route('**/api/'+base+'/deliveries/'+delivery.id+'/1',r=>r.abort(),{times:1});
  await start.press('Enter');await p.getByText(/请核对成果正文/).waitFor();
  assert.equal(await p.locator('[name=knowledgeBody]').count(),0);assert(await start.evaluate(e=>document.activeElement===e));
  await start.press('Enter');
  assert.equal(await p.locator('[name=knowledgeBody]').inputValue(),raw.toString());
  return;
 }
 assert.equal(await btn('提炼知识').count(),0);assert.match(await p.locator('.sx-latest').innerText(),/无可提炼的正文/);
 await btn('查看交付与原件').click();await p.getByRole('dialog').getByText(/附件.txt/).first().waitFor();
});

async function checkReplyContrast(p,theme){
 const button=p.getByRole('button',{name:'收取回信',exact:true}).first();
 await button.waitFor();
 assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
 await p.mouse.move(1,1);
 for(const state of ['normal','hover','keyboard']){
  if(state==='hover')await button.hover();
  if(state==='keyboard'){
   await p.mouse.move(1,1);
   await button.focus();await p.keyboard.press('Shift+Tab');await p.keyboard.press('Tab');
   assert(await button.evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle!=='none'));
  }
  const ratio=await button.evaluate(el=>{
   const style=getComputedStyle(el);
   let surface=el;
   while(getComputedStyle(surface).backgroundColor==='rgba(0, 0, 0, 0)')surface=surface.parentElement;
   const luminance=rgb=>rgb.match(/\d+/g).reduce((sum,n,i)=>{
    const c=Number(n)/255;
    return sum+[0.2126,0.7152,0.0722][i]*(c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
   },0);
   const text=luminance(style.color),paper=luminance(getComputedStyle(surface).backgroundColor);
   return (Math.max(text,paper)+0.05)/(Math.min(text,paper)+0.05);
  });
  assert(ratio>=4.5,theme+' '+state+' 收取回信 '+ratio);
 }
}

for(const concurrent of ['','summary','acceptance'])test('R001 a registered handoff '+(concurrent?'preserves a concurrent '+concurrent+' change':'advances only an exact local mirror'),async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {accounts}=await import('../../src/server/dispatch-accounts.ts');
 const {hash}=await import('../../src/server/dispatch-files.ts');
 const {submission}=await import('../../src/server/dispatch-submission.ts');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-sent-')));
 let host,browser;
 afterFixture(t,
  ()=>closeBrowser(browser), ()=>host?.close(),
  ()=>rmSync(dir,{recursive:true,force:true}));
 host=await startLocalHost({dataDir:dir,port:0,modelEnvironment:{},cloudEnvironment:{}});
 browser=await openBrowser({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 const p=await browser.newPage(),workspaceId=host.workspace.id,storage=new Map();
 p.setDefaultTimeout(6500);
 const book=accounts(host.management.dispatchDirectory,hash(dir),{
  async add(_,grant,value){storage.set(grant,value)},async get(_,grant){return storage.get(grant)},async remove(_,grant){storage.delete(grant)},
 });
 await book.connect({workspaceId,operationId:randomUUID(),expectedRevision:0},'qq',null,
  async()=>({email:'owner@qq.com',identity:'owner@qq.com',read:true,secret:randomUUID()}));
 let sent=0;
 const mail=submission(host.management,book,{},()=>false,async()=>{sent++;return {state:'accepted'}});
 await p.route('**/api/dispatch/mail/*/*',async route=>{
  const req=route.request(),action=req.url().split('/').at(-1);
  if(!['preview','confirm','cancel'].includes(action))return route.continue();
  const input=req.postDataJSON(),id=req.url().split('/').at(-2);
  const result=action==='preview'?await mail.preview(input):action==='confirm'?await mail.confirm({...input,id}):mail.cancel({...input,id});
  if(concurrent==='acceptance'&&action==='confirm'){
   const c=host.management.collaboration,v=c.view(workspaceId,task.id);
   await c.fact({workspaceId,id:task.id,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,
    handoffId:v.currentHandoffId,kind:'accepted',evidence:'另一窗口已确认承接',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
  }
  if(concurrent==='summary'&&action==='confirm'){
   const taskId=task.id;
   const current=host.management.tasks.detail(workspaceId,taskId).item;
   host.management.tasks.update({workspaceId,id:taskId,operationId:randomUUID(),expectedRevision:current.revision,summary:'另一窗口补充信息',reason:'补充说明'});
  }
  await route.fulfill({json:result??{cancelled:true}});
 });
 const click=async name=>p.getByRole('button',{name,exact:true}).last().click();
 await p.goto(host.origin+'/?view=tasks');const quick=p.getByPlaceholder('记一件事');
 await quick.fill('核实批次');await quick.press('Enter');await p.locator('.sx-row').first().click();
 const task=(await (await p.request.get(host.origin+'/api/tasks')).json()).tasks[0].item;
 await click('写下工作要求');const body=p.locator('[name=briefBody]');
 await body.fill('仅核实批次');await click('保存新版');await p.locator('.td-doc').waitFor();
 await click('更多操作');await click('外发与往来');await p.getByLabel('收件人',{exact:true}).fill('sample@example.org');
 await click('预览邮件');await click('确认发送');await p.getByRole('button',{name:'收取回信'}).first().waitFor();
 assert.equal(sent,1);
 if(concurrent){
  await p.getByRole('button',{name:'核对两份内容'}).waitFor();
  if(concurrent==='summary')assert.equal(host.management.tasks.detail(workspaceId,task.id).item.summary,'另一窗口补充信息');
  else assert.equal(host.management.collaboration.view(workspaceId,task.id).facts.at(-1).kind,'accepted');
  return;
 }
 await p.locator('.td-doc').click();await body.waitFor();
 assert.equal(await body.inputValue(),'仅核实批次');
 assert.equal(await p.getByText(/保存基准已变化/).count(),0);
 assert(await p.getByRole('button',{name:'保存新版',exact:true}).isEnabled());
 await p.keyboard.press('Escape');
 await checkReplyContrast(p,'light');
 await click('空间菜单');await click('设置');
 await p.getByRole('button',{name:/外观与显示/}).click();
 await p.getByRole('button',{name:/深色/}).click();await p.keyboard.press('Escape');
 await p.setViewportSize({width:390,height:844});
 await checkReplyContrast(p,'dark');
});

test('R002 leaving a self outcome draft returns directly to its task, including resume and confirm',async t=>{
 const {p,btn,row,enter}=await setup(t);
 await enter('自办抽检');await row('自办抽检').click();await btn('完成').click();
 await p.getByPlaceholder('写下实际结果').fill('抽检记录已核对。');await btn('记录完成').click();
 const more=btn('更多操作'),body=p.locator('[name=knowledgeBody]');
 async function extract(){await more.click();await btn('提炼知识').click();await body.waitFor()}
 async function returned(){
  await body.waitFor({state:'hidden'});await btn('更正并恢复').waitFor();
  assert.equal(await p.locator('dialog[open]').count(),0);
  await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='更多操作',null,{timeout:2500});
  await p.getByText('抽检记录已核对。',{exact:true}).first().waitFor();
 }
 await btn('更正并恢复').waitFor();await extract();await body.fill('逐项核对原始记录。');
 await p.keyboard.press('Escape');await returned();await extract();
 assert.equal(await body.inputValue(),'逐项核对原始记录。');
 await p.locator('[name=knowledgeName]').fill('抽检核对');await p.getByLabel('方法适用范围').fill('抽检');
 await btn('确认为知识').click();await returned();
});

// Both the source Host and the CI child process expose the same formal directory.
async function formalAssets(p,host){
 const response=await p.request.get(host.origin+'/api/knowledge');
 assert.equal(response.status(),200);
 const directory=await response.json();
 assert.equal(directory.contract,'aurora.knowledge-directory/1');
 assert.equal(directory.nextOffset,null);
 return directory.items;
}

for(const loss of ['confirmed','unknown','withdrawn'])test('七组 7 · 提炼确认回执 '+loss,async t=>{
 const {p,btn,host,post}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'纸袋记录'});
 const path='/api/tasks/'+item.id+'/self-completions';
 const completed=await post(path,{action:'complete',expectedRevision:1,note:'纸袋每批单独计数。'});
 await p.goto(host.origin+'/?view=tasks');await btn('任务范围').click();await btn('全部任务').click();
 await p.locator('.sx-row').filter({hasText:item.name}).first().click();
 await btn('更多操作').click();await btn('提炼知识').click();
 const body=p.locator('[name=knowledgeBody]');
 const text='每批先登记批号，再独立核对。';
 await body.fill(text);await p.locator('[name=knowledgeName]').fill('纸袋核对');
 await p.getByLabel('方法适用范围').fill('纸袋');
 const ops=[],lookups=[];
 p.on('request',r=>{if(r.url().includes('/api/operations/'))lookups.push(r.url().split('/').at(-1))});
 await p.route('**/api/knowledge/*/confirm',async route=>{
  const input=route.request().postDataJSON();
  ops.push(input.operationId);
  if(loss==='unknown')return route.abort();
  if(loss==='withdrawn'){
   await post(path,{action:'correct',completionId:completed.record.id,expectedRevision:completed.item.revision,reason:'原记录错误'});
   return route.continue();
  }
  const saved=await route.fetch();
  assert.ok(saved.ok());
  return route.abort();
 });
 const reads=loss==='withdrawn'?null:p.waitForResponse(r=>r.url().includes('/api/operations/'),{timeout:3500});
 await btn('确认为知识').click();
 if(reads)await reads;
 if(loss==='confirmed')await body.waitFor({state:'hidden'});
 else{
  if(loss==='unknown')await btn('核对知识原结果').waitFor();
  else await p.getByText(/所选准确来源|准确来源.*变化|版本或来源已变化|资格已变化|原稿.*保留/).first().waitFor();
  assert.equal(await body.inputValue(),text);
 }
 assert.equal(ops.length,1);
 assert.deepEqual(lookups,reads?ops:[]);
 assert.equal((await formalAssets(p,host)).length,Number(loss==='confirmed'));
});

test('续补 X51-D · 选段与旧摘要冲突，未授权字段留在本地',async t=>{
 const {p,btn,host,post,queue,seen}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'核对采样'});
 const path='/api/tasks/'+item.id+'/self-completions';
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').filter({hasText:item.name}).first().click();
 await btn('完成').click();await p.getByPlaceholder('写下实际结果').fill('已核对样本。');
 await btn('记录完成').click();await btn('更正并恢复').waitFor();
 const {current}=await (await p.request.get(host.origin+path)).json();
 await btn('更多操作').click();await btn('提炼知识').click();
 const body=p.locator('[name=knowledgeBody]');await body.waitFor();
 assert.equal(await body.inputValue(),'已核对样本。');
 await p.getByText('适用与分类',{exact:true}).click();
 const summary=p.locator('[name=summary]');
 await summary.fill('仅供直营门店，旧摘要独有');
 const original='不提供的邻文只改这个段落其余保留';
 await body.fill(original);await body.evaluate(el=>el.setSelectionRange(6,12));
 queue.push(['aurora_search_sources',{query:'self:'+current.id+':'+current.taskRevision,offset:'0'}],
  ['aurora_prepare_draft',{kind:'knowledge',summary:'检查',tags:'核对',scope:'样本',conditions:'',title:'抽样方法',text:'建议内容'}]);
 await btn('推敲提炼稿').click();await btn('智能提炼').click();await btn('确认范围').click();
 await p.getByLabel('编辑提炼建议').fill('仅供加盟店');

 await btn('填回本人稿').click();
 const warning=p.getByRole('status').filter({hasText:'摘要与正文的适用范围可能冲突'});
 assert.equal(await warning.count(),1);
 assert.equal(await summary.inputValue(),'仅供直营门店，旧摘要独有');
 assert.equal(await body.inputValue(),'不提供的邻文仅供加盟店其余保留');
 assert.ok(seen.every(x=>!x.includes('旧摘要独有')&&!x.includes('不提供的邻文')));
 assert.equal((await formalAssets(p,host)).length,0);
 assert.ok(await warning.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+8,r.y+8)===el}));
 if(process.env.SHOTS)await p.screenshot({path:join(process.env.SHOTS,'scope2.png')});
 await btn('撤销调整').click();assert.equal(await body.inputValue(),original);
 assert.equal(await warning.count(),0);
 await body.fill('仅供直营门店。');assert.equal(await warning.count(),0);
 await summary.fill('仅限直营店、加盟店，旧摘要独有');
 await body.fill('仅限直营店、经销商。');assert.equal(await warning.count(),1);
 await body.fill('仅限直营店、加盟店。');assert.equal(await warning.count(),0);
 await body.fill('仅适用于乙区。');assert.equal(await warning.count(),1);
 await summary.fill('仅限乙区');assert.equal(await warning.count(),0);
 await p.getByLabel('方法适用范围').fill('乙区');
 await btn('确认为知识').click();await body.waitFor({state:'hidden'});
 assert.equal((await formalAssets(p,host)).length,1);
});

test('续补 X38-D · 拒绝后重开无提示，保留主动提炼入口，无模型请求',async t=>{
 const {p,btn,host,post,seen}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'拒绝正式化'});
 await post('/api/tasks/'+item.id+'/self-completions',{action:'complete',expectedRevision:1,note:'抽样先核对数量'});
 async function open(){
  await p.goto(host.origin+'/?view=tasks');await btn('任务范围').click();await btn('全部任务').click();
  await p.locator('.sx-row').filter({hasText:item.name}).first().click();
  await btn('更多操作').click();await btn('提炼知识').waitFor();
 }
 await open();await btn('不转正式知识').click();await btn('忽略提示').waitFor({state:'hidden'});
 await open();await btn('提炼知识').click();await p.locator('[name=knowledgeBody]').waitFor();
 assert.equal(await p.getByText(/成果提到/).count(),0);
 assert.equal((await formalAssets(p,host)).length,0);
 assert.equal(seen.length,0);
});

async function sampleDelivery({p,host,post,workspaceId},kind,text,accept=true){
 const {item}=await post('tasks',{name:'核对样品',initialBrief:{body:'核实样品规格。',references:[],providedBy:''}});
 const base='tasks/'+item.id,path=base+'/collaboration';
 const {handoff}=await post(path+'/prepare',{expectedRevision:item.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,
  kind:'initial',predecessorId:null,recipient:'试点组',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 const revisions=async()=>{
  const v=await (await p.request.get(host.origin+'/api/'+path)).json();return {expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision};
 };
 for(const fact of ['sent','accepted','started'])await post(path+'/facts',{...await revisions(),handoffId:handoff.id,kind:fact,evidence:'合成记录 '+fact,
  occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const raw=Buffer.from(text);
 const meta={workspaceId,operationId:randomUUID(),name:'附件.txt',mediaType:'text/plain',representation:{kind:'text',coverage:'full'},
  sizeBytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')};
 const upload=await p.request.post(host.origin+'/api/contents',{headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream',
  'X-Aurora-Content':Buffer.from(JSON.stringify(meta)).toString('base64url')},data:raw});
 assert(upload.ok(),await upload.text());
 const receive=post(base+'/deliveries',{...await revisions(),title:'样品交付',kind:'final',summary:'仅为摘要',done:'核实样品',notDone:'',evidence:'',limits:'',
  source:{author:'试点组',occurredAt:null},basis:{kind:'handoff',handoffId:handoff.id},materials:[{kind,contentId:(await upload.json()).content.id,required:true}],replaces:null});
 if(!accept){
  await assert.rejects(receive,/INVALID_INPUT/);
  return {item};
 }
 const {delivery}=await receive;
 await post(base+'/deliveries/'+delivery.id+'/1/reviews',{...await revisions(),decision:'accepted',note:'',completeTask:true,previousReviewId:null,
  correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]});
 return {item,delivery,base,raw};
}

const trialRecord='只有试行组在连续两次复核一致后才归档。本次处理17份。';
const writtenRecord='有书面授权才可复用样稿。';
async function extractionTrial(t,source){
 const ui=await writingHost(t),{p,host,post,workspace,btn}=ui;
 const note=source==='notice'?'已完成，请查收！':source==='file'?'仅附件内的文字':source==='self'?trialRecord:writtenRecord;
 let item,open,record;
 if(source==='self'){
  ({item}=await post('/api/tasks',{name:'试行核对'}));
  ({record}=await post('/api/tasks/'+item.id+'/self-completions',{action:'complete',expectedRevision:1,note}));
  open=async()=>{await btn('更多操作').click();await btn('提炼知识').click()};
 }else{
  const sample=await sampleDelivery({p,host,post:(url,data)=>post('/api/'+url,data),workspaceId:workspace.id},
   source==='file'?'file':'body',note,source!=='notice');
  item=sample.item;record=sample.delivery;
  open=()=>btn('提炼知识').click();
 }
 await post('/api/tasks',{name:'其他工作禁用标记'});
 await p.goto(host.origin+'/?view=tasks');await btn('任务范围').click();await btn('全部任务').click();
 await p.locator('.sx-row').filter({hasText:item.name}).first().click();
 const body=p.locator('[name=knowledgeBody]');
 if(source==='body'||source==='self'){await open();await body.waitFor();assert.equal(await body.inputValue(),note)}
 return {...ui,item,record,note,open,body,formal:async()=>(await formalAssets(p,host)).length};
}
for(const source of ['file','notice'])test('A-01 X21-D.'+(source==='file'?'01':'02')+' · 无实质正文不得派发',async t=>{
 const {seen,host,item,record,p,formal,btn,body}=await extractionTrial(t,source);
 if(source==='notice'){
  assert.equal(record,undefined);
  assert.equal((await (await p.request.get(host.origin+'/api/tasks/'+item.id+'/deliveries')).json()).deliveries.length,0);
 }else{
  const url=host.origin+'/api/tasks/'+item.id+'/deliveries/'+record.id+'/1';
  const evidence=await (await p.request.get(url)).json();
  assert.equal(evidence.body,null);
  await btn('更正验收记录').waitFor();
 }
 assert.equal(await btn('提炼知识').count(),0);
 assert.equal(await body.count(),0);
 assert.equal(seen.length,0);assert.equal(await formal(),0);
});
function propose(queue,text,title='试行组归档'){
 queue.push(['aurora_search_sources',{query:'@primary',offset:'0'}],
  ['aurora_prepare_draft',{kind:'knowledge',title,text,scope:'核对',conditions:'按原件',tags:'核对',summary:'记录'}]);
}
for(const committed of [false,true])test('A-01 X26-D.04 · 提炼回执中断，已送达='+committed,async t=>{
 const {btn,queue,seen,p,body,note,formal}=await extractionTrial(t,'self');
 const sends=[],reads=[];
 propose(queue,'试行组连续两次复核一致才归档。');
 p.on('request',r=>{
  if(r.url().endsWith('/api/assistant/reconcile'))reads.push(r.postDataJSON().operationId);
 });
 await p.route('**/api/assistant/send',async route=>{
  sends.push(route.request().postDataJSON().operationId);
  if(committed)assert.ok((await route.fetch()).ok());
  await route.abort();
 });
 await btn('推敲提炼稿').click();await btn('智能提炼').click();await btn('确认范围').click();
 await p.getByRole('button',{name:'智能提炼',disabled:false}).waitFor();
 assert.equal(sends.length,1);assert.deepEqual(reads,sends);
 assert.equal(seen.length,committed?2:0);
 assert.equal(await p.getByLabel('编辑提炼建议').count(),Number(committed));
 assert.equal(await body.inputValue(),note);assert.equal(await formal(),0);
});
test('A-01 X27-D.02 · 标题有场景而正文漏掉，按正文独立审读',async t=>{
 const {btn,queue,seen,p,body,note,formal}=await extractionTrial(t,'self');
 propose(queue,'连续两次复核一致才归档。');
 const reply=p.waitForResponse(r=>r.url().endsWith('/api/assistant/send'));
 await btn('推敲提炼稿').click();await btn('智能提炼').click();await btn('确认范围').click();
 const visible=await p.getByLabel('编辑提炼建议').inputValue();
 const candidate=(await (await reply).json()).turns.at(-1).suggestions[0];
 const alone=text=>text.includes('试行组')&&text.includes('连续两次复核一致')&&text.includes('归档');
 assert.ok(seen[1].includes(note));assert.equal(candidate.text,visible);
 assert.ok(alone(candidate.title+visible));assert.equal(alone(visible),false);
 assert.equal(await body.inputValue(),note);assert.equal(await formal(),0);
 t.diagnostic(JSON.stringify({title:candidate.title,kind:candidate.kind,text:visible,...candidate.method}));
});

test('A-01 X46-D X47-D · 正式决定只绑定原稿和本人权限',async t=>{
 const {btn,p,host,note,body,formal}=await extractionTrial(t,'self');
 await p.getByLabel('方法适用范围').fill('试行组');
 const wait=p.waitForRequest(r=>r.url().endsWith('/confirm'));
 await btn('确认为知识').click();
 const request=await wait,input=request.postDataJSON();
 await body.waitFor({state:'hidden'});
 const send=async data=>p.request.post(request.url(),{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data});
 const change=await send({...input,snapshot:{...input.snapshot,body:'改为直接归档'}});
 assert.equal(change.status(),409);
 const escalate=await send({...input,id:randomUUID(),operationId:randomUUID(),scope:'team',mandatory:true});
 assert.ok([400,403].includes(escalate.status()),String(escalate.status()));
 const result=await (await p.request.get(request.url().replace(/confirm$/,'versions/1'))).json();
 assert.equal(result.version.snapshot.body,note);
 assert.equal(await formal(),1);assert.equal((await formalAssets(p,host))[0].currentVersion,1);
});

for(const source of ['self','body'])test('A-02 '+(source==='self'?'X28-D':'X29-D')+' · 手改、局部填回、撤销和放弃重开',async t=>{
 const {note,record,queue,seen,open,body,btn,p,formal}=await extractionTrial(t,source);
 const prefix='禁用左邻文',suffix='禁用右邻文',draft=prefix+note+suffix;
 const offered=source==='self'?'试行组连续两次复核一致才归档。':'复用样稿前须取得书面授权。';
 const own=source==='self'?'只有试行组连续两次复核一致后才可归档。':'仅在取得书面授权后才可复用样稿。';
 await body.fill(draft);
 await body.evaluate((el,[a,b])=>el.setSelectionRange(a,b),[prefix.length,prefix.length+note.length]);
 propose(queue,offered,source==='self'?'试行组归档':'样稿复用');
 await btn('推敲提炼稿').click();await btn('智能提炼').click();await btn('确认范围').click();
 const suggestion=p.getByLabel('编辑提炼建议');
 assert.equal(await suggestion.inputValue(),offered);
 const primary=JSON.parse(JSON.parse(seen[1]).messages.find(m=>m.role==='tool').content);
 assert.equal(primary.text,note);
 assert.equal(primary.key,(source==='self'?'self:':'delivery:')+record.id+':'+(source==='self'?2:1));
 for(const raw of seen)assert.doesNotMatch(raw,/禁用左邻文|禁用右邻文|其他工作禁用标记/);
 await suggestion.fill(own);
 assert.equal(await body.inputValue(),draft);assert.equal(await formal(),0);
 await btn('填回本人稿').click();
 assert.equal(await body.inputValue(),prefix+own+suffix);assert.equal(await formal(),0);
 await btn('撤销调整').click();
 assert.equal(await body.inputValue(),draft);assert.equal(await formal(),0);
 await body.fill('主动放弃的未确认版本');
 await btn('放弃本稿').click();await btn('确认放弃并保留原成果').click();
 await body.waitFor({state:'hidden'});await open();
 assert.equal(await body.inputValue(),note);assert.equal(await formal(),0);
 assert.equal(seen.length,2);
 t.diagnostic(JSON.stringify({source,version:source==='self'?record.taskRevision:record.version,offered,own,undo:draft,reopened:note,requests:seen.length,formal:await formal()}));
});

test('A-02 X49-D · 已有明确范围的本人稿正式生效一次，核对不另行审批',async t=>{
 const {p,btn,host,post,seen,queue}=await writingHost(t);
 const {item}=await post('/api/tasks',{name:'试行组复核'});
 await post('/api/tasks/'+item.id+'/self-completions',{action:'complete',expectedRevision:1,note:trialRecord});
 await p.goto(host.origin+'/?view=tasks');await btn('任务范围').click();await btn('全部任务').click();
 const row=p.locator('.sx-row').filter({hasText:item.name}).first();
 await row.waitFor();
 const actions=[];
 await p.exposeFunction('trackAction',text=>actions.push(text));
 await p.evaluate(()=>{
  document.addEventListener('click',e=>{
   const el=e.target.closest('button,.sx-row')??e.target;
   window.trackAction(el.getAttribute('aria-label')||el.innerText.split('\n')[0]);
  },true);
  document.addEventListener('input',e=>window.trackAction('输入 '+e.target.tagName),true);
 });
 const writes=[];
 p.on('request',r=>{if(r.url().endsWith('/confirm'))writes.push(r.postDataJSON().operationId)});
 await row.click();await btn('更多操作').click();await btn('提炼知识').click();
 const text='只有试行组连续两次复核一致后才归档。';
 propose(queue,text);
 await btn('推敲提炼稿').click();await btn('智能提炼').click();await btn('确认范围').click();
 await btn('填回本人稿').click();
 assert.equal(await p.locator('[name=knowledgeBody]').inputValue(),text);
 assert.equal(writes.length,0);
 const saved=p.waitForResponse(r=>r.url().endsWith('/confirm'));
 await btn('确认为知识').click();
 const receipt=await (await saved).json();
 await p.locator('[name=knowledgeBody]').waitFor({state:'hidden'});
 assert.equal(writes.length,1);assert.equal(receipt.operationId,writes[0]);assert.equal(receipt.version.version,1);
 assert.equal(receipt.version.snapshot.body,text);assert.equal(seen.length,2);
 assert.equal(actions.filter(x=>x==='确认为知识').length,1);
 assert.equal(actions.filter(x=>x==='确认范围').length,1);
 assert.equal(actions.filter(x=>x.startsWith('输入')).length,0);
 t.diagnostic(JSON.stringify({actions,requests:seen.length,writes:writes.length,version:receipt.version.version,scope:receipt.version.snapshot.scope}));
});

test('L09/11 · 例外仅翻译记忆类别和停用标记，保留同名原话且不自动恢复',async t=>{
 const {p,btn,writes}=await setup(t);
 const original='设置 · 方法线索 · 已停用';
 await p.route('**/api/assistant/owner-memories',r=>r.fulfill({json:[
  {key:'m',name:'已停用 · 方法线索 · '+original,qualification:'仅加盟店',stopped:true}
 ]}));
 await btn('切换为英文').click();await btn('Workspace menu').click();await btn('Settings').click();
 for(const name of [/^Models & permissions/,/^Exceptions/])await p.getByRole('button',{name}).first().click();
 const select=p.getByLabel('Adjust target');
 await select.selectOption('m');
 assert.equal(await select.locator('option:checked').innerText(),'Disabled · Method · '+original);
 assert.equal(await p.getByLabel('Your correction').inputValue(),'仅加盟店');
 assert.equal(await btn('Save exception').isDisabled(),true);
 assert.equal(await p.getByLabel('Resume using this experience').isChecked(),false);
 assert.ok(!writes.some(r=>/policy-save|assistant\/send/.test(r)));
});

async function caseDiscussion(t,grant=true){
 const ui=await writingHost(t),{p,btn,post,workspace,actor,host,seen,answer}=ui;
 const id=actor.id,conversation=randomUUID();
 const {item}=await post('/api/cases',{name:'渠道续约评估'});
 if(grant){
  const view=await post('/api/assistant/create',{actorId:id,conversation,target:{kind:'workspace',object:workspace.id,version:1,part:'compose',record:randomUUID()}});
  await post('/api/assistant/policy-save',{actorId:id,conversation,revision:0,change:{type:'grant',operation:randomUUID(),modelRevision:view.model.revision,
   range:view.range,grant:{mode:'workspace',future:true,knowledge:true,business:true,memory:true}}});
 }
 await p.goto(host.origin+'/');await btn('Case').click();
 await p.locator('.sc-row').filter({hasText:item.name}).first().click();
 await btn('梳理本案').click();
 const prompt=p.getByLabel('本项要求'),confirm=btn('确认范围并发送');
 const ask=async text=>{await prompt.fill(text);await btn('发送').click();};
 async function another(){
  const n=seen.length;
  await p.locator('.aa-scope summary').click();await btn('另起讨论').click();
  await p.locator('.aa-scope details:not([open])').waitFor();
  await p.getByText('想从哪里开始？',{exact:true}).waitFor();
  assert.equal(await prompt.inputValue(),'');assert.equal(seen.length,n);
 }
 const reply=p.getByText(answer,{exact:true});
 await ask('首轮独有问题');
 if(grant){await confirm.or(reply).first().waitFor();assert.equal(await confirm.isVisible(),false,'持续授权覆盖本案');}
 else await confirm.click();
 await reply.waitFor();assert.equal(seen.length,1);
 return {...ui,ask,another,prompt,confirm,reply};
}

test('G3 同案另起讨论有效持续授权只需发送，不携带旧对话，主动改范围仍核对',async t=>{
 const {p,btn,seen,ask,another,prompt,confirm,reply}=await caseDiscussion(t);
 await another();await ask('续约前先核对什么？');
 await confirm.or(reply).first().waitFor();
 assert.equal(await confirm.isVisible(),false,'同案相同授权范围不应重复询问');
 await reply.waitFor();assert.equal(seen.length,2);assert.doesNotMatch(seen[1],/首轮独有问题|已按要求整理/);
 await another();await p.locator('.aa-scope summary').click();await btn('资料与范围').click();
 await p.getByLabel('本对话临时资料').fill('仅本次附件');await btn('保存范围').click();
 await ask('含附件');await confirm.waitFor();await btn('取消').click();
 assert.equal(await prompt.inputValue(),'含附件');assert.equal(seen.length,2);
});

test('G3 同案未开持续授权，另起讨论不能沿用上次核对',async t=>{
 const {seen,ask,another,confirm}=await caseDiscussion(t,false);
 await another();await ask('第二轮');await confirm.waitFor();assert.equal(seen.length,1);
});

test('G3 同案另起讨论发送前撤权，保稿且不发往模型',async t=>{
 const {p,actor,post,seen,ask,another,prompt}=await caseDiscussion(t);
 await another();
 await post('/api/assistant/policy-save',{actorId:actor.id,conversation:'',revision:1,change:{type:'revoke'}});
 await ask('保留这条问题');await p.getByText('模型或资料范围已变化，请重新核对后发送。').waitFor();
 assert.equal(await prompt.inputValue(),'保留这条问题');assert.equal(seen.length,1);
});

test('G3 同案暂停后另起讨论不诱导重批，恢复后 Host 重新核实同一范围且不重复确认',async t=>{
 const {actor,post,seen,ask,another,p,confirm,reply}=await caseDiscussion(t);
 const policy=(revision,type)=>post('/api/assistant/policy-save',{actorId:actor.id,conversation:'',revision,change:{type}});
 const paused=await policy(1,'pause');
 await another();await ask('暂停中');
 await p.getByText('当前没有读取或操作权限。').waitFor();
 assert.equal(await confirm.isVisible(),false);
 await policy(paused.revision,'resume');await another();await ask('恢复后');
 await reply.waitFor();
 assert.equal(await confirm.isVisible(),false);assert.equal(seen.length,2);
});

test('G3 同案复用核对后、实际提交时撤权，Host 拒绝且不重试',async t=>{
 const {actor,post,p,seen,ask,another,prompt}=await caseDiscussion(t);
 await another();let submissions=0;
 await p.route('**/api/assistant/send',async route=>{
  if(++submissions===1)await post('/api/assistant/policy-save',{actorId:actor.id,conversation:'',revision:1,change:{type:'revoke'}});
  await route.continue();
 });
 const response=p.waitForResponse(r=>r.url().endsWith('/api/assistant/send'));
 await ask('保留问题');assert.equal((await response).ok(),false);
 await p.locator('.aa-warning').waitFor();
 assert.equal(await prompt.inputValue(),'保留问题');assert.equal(seen.length,1);assert.equal(submissions,1);
});

test('F1 覆盖未来资料，换案和窗口重开均不重复确认',async t=>{
 const {p,host,btn,post,ask,reply,confirm,seen}=await caseDiscussion(t);
 const {item}=await post('/api/cases',{name:'新增餐厅菜单'});
 for(const question of ['列三项准备工作','核对刚才的建议']){
  await p.goto(host.origin+'/');await btn('Case').click();
  await p.locator('.sc-row').filter({hasText:item.name}).first().click();await btn('梳理本案').click();
  const sent=p.waitForResponse(r=>r.url().endsWith('/assistant/send'),{timeout:8000});
  await ask(question);assert.ok((await sent).ok());assert.equal(await confirm.isVisible(),false);
  await reply.first().waitFor();
  await p.evaluate(()=>sessionStorage.clear());
 }
 assert.equal(seen.length,3);
 for(const body of seen.slice(1)){
  assert.match(body,/新增餐厅菜单/);assert.doesNotMatch(body,/首轮独有问题/);
 }
});

test('F1 续问可复用上轮按需查阅的同版原件，改选不要求重核',async t=>{
 const {post,p,seen,ask,queue,confirm}=await caseDiscussion(t);
 const {item}=await post('/api/cases',{name:'外地门店'});
 const result=await post('/api/cases/'+item.id+'/records',{action:'create',expectedRevision:item.revision,
  kind:'feedback',content:'客流增加，营业时长也有变化。',detail:'周末观察',factAt:'2026-12-04T10:30:00+08:00'});
 const key='memory:'+item.id+':'+result.records[0].id+':1';
 queue.push(['aurora_search_sources',{query:'@experience',offset:'0'}],['aurora_search_sources',{query:key,offset:'0'}]);
 const sent=()=>p.waitForResponse(r=>r.url().endsWith('/assistant/send'));
 const initial=sent();await ask('找过往观察');
 const view=await (await initial).json();
 assert.ok(view.authorized.includes(key)&&view.turns.at(-1).sources.some(s=>s.key===key));
 assert.ok(!view.catalog.some(s=>s.key===key));
 const next=sent();await ask('改为周末试营，请调整建议');
 assert.ok((await next).ok());assert.equal(await confirm.isVisible(),false);
 assert.match(seen.at(-1),/改为周末试营/);
});

test('G3 failed policy read before an explicit control reports no submission and recovers in place without replay',async t=>{
 const {p,post,host,actor}=await writingHost(t);
 const {revision,modelRevision,processorKey}=await post('/api/assistant/policy',{actorId:actor.id,conversation:''});
 await post('/api/assistant/policy-save',{actorId:actor.id,conversation:'',revision,
  change:{type:'continuity',risk:false,requests:4,workspace:true,assist:false,modelRevision,processorKey}});
 let saves=0;p.on('request',r=>{if(r.url().endsWith('/api/assistant/policy-save'))saves++});
 let available=true;
 await p.route('**/api/assistant/task-help',route=>available?route.fulfill({json:{items:[{
  key:'selected',title:'结算依据',version:1,evidence:'共用额度',method:'先核余量',boundary:'仅本季度',impact:1
 }]}}):route.abort());
 await post('/api/tasks',{name:'季度结算',priority:'high',initialBrief:{body:'按协议结算',references:[],providedBy:''}});
 await p.goto(host.origin+'/?view=tasks');await p.locator('.sx-row').filter({hasText:'季度结算'}).first().click();await p.getByText('按协议结算',{exact:true}).first().waitFor();await p.locator('.td-meta').first().click();
 const panel=p.locator('.td-memory details').first();
 await p.route('**/api/assistant/policy',route=>route.abort());
 for(const action of ['本次不用','停用']){
  await panel.locator('summary').click();
  const failed=p.waitForEvent('requestfailed',r=>r.url().endsWith('/api/assistant/task-help'));
  available=false;
  await panel.getByText(action,{exact:true}).click();
  await p.getByRole('alert').filter({hasText:'操作未提交'}).first().waitFor({timeout:2500});
  await failed;assert.equal(await p.getByText(/先核余量/).count(),0);
  available=true;
  await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await panel.locator('summary').waitFor({timeout:2500});
  assert.equal(saves,0);
 }
});

for(const mode of ['mirror','host-mirror','edited'])test('R8 reopened delivery editor after acceptance '+mode,async t=>{
 const changed=mode==='edited';
 const {p,host,btn}=await setup(t);
 const {origin}=host,w=(await (await p.request.get(origin+'/api/management')).json()).workspace.id;
 const sha=b=>createHash("sha256").update(b).digest("hex"),op=randomUUID,get=async path=>(await p.request.get(origin+'/api/'+path)).json();
 const post=async(path,data)=>{
  const r=await p.request.post(origin+'/api/'+path,{headers:{Origin:origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:op(),...data}});
  assert.ok(r.ok(),path+':'+(await r.text()).slice(0,120));return r.json();
 };
 const cas=(await post('cases',{name:'区域分析'})).item;
  const {item:first}=await post('tasks',{name:'销售分析',caseId:cas.id,initialBrief:{body:'按渠道拆分销售并汇报总量。',providedBy:'',references:[],materials:[]}})

 async function sendVersion(task,version){
  const url='tasks/'+task.id+'/collaboration'
  const prepared=await post(url+'/prepare',{expectedRevision:task.revision,expectedCollaborationRevision:0,expectedBriefVersion:version,kind:'initial',predecessorId:null,recipient:'合成经办',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''})
  const handoffId=prepared.handoff.id
  for(const kind of ['sent','accepted','started']){
   const v=await get(url)
   await post(url+'/facts',{expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,handoffId,kind,evidence:'隔离模拟经办回执',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''})
  }
  const v=await get(url)
  return {expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,basis:{kind:'handoff',handoffId}}
 }
 const assigned=await sendVersion(first,1)
 const bytes=Buffer.from('本月全区销售总额96万元。')
 const meta={workspaceId:w,operationId:op(),name:'报告.md',sizeBytes:bytes.length,sha256:sha(bytes),mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}}
 const res=await p.request.post(origin+'/api/contents',{headers:{Origin:origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(meta)).toString('base64url')},data:bytes})
 assert.equal(res.status(),201)
 const file=(await res.json()).content
 const root='tasks/'+first.id+'/deliveries'
 const r=await post(root,{expectedRevision:first.revision,expectedCollaborationRevision:0,title:'报告',kind:'final',summary:'提交',done:'执行',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},...assigned,materials:[{kind:'body',contentId:file.id,required:true}],replaces:null})
 const review=await post(root+'/'+r.delivery.id+'/1/reviews',{expectedRevision:r.item.revision,expectedCollaborationRevision:assigned.expectedCollaborationRevision,decision:'supplement',note:'请按渠道拆分销售数据',completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]})

 const open=async()=>{
  await p.goto(origin+'/?view=tasks');await p.locator('.sx-row').filter({hasText:first.name}).first().click();
  await p.locator('.td-doc').click();await p.locator('[name=briefBody]').waitFor();
 };
 if(mode==='host-mirror'){
  const current=await get('tasks/'+first.id+'/brief');
  await post('tasks/'+first.id+'/brief/draft',{expectedDraftRevision:0,baseVersion:1,
   baseTaskRevision:current.item.revision,body:current.current.body,references:[],reason:'',providedBy:''});
 }
 await open();
 const spark=btn('辅助编写工作要求');
 assert.ok(await spark.isEnabled());
 if(changed)await p.locator('[name=briefBody]').fill('本人仍在编写的分渠道要求');
 else {await spark.click();await p.getByLabel('继续讨论',{exact:true}).waitFor()}
 await p.goto(origin+'/?view=tasks');
 const collab='tasks/'+first.id+'/collaboration'
 const rev=async()=>{const v=await get(collab);return {expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision}}
 assert(review.gap.id)
 await post('tasks/'+first.id+'/gaps/'+review.gap.id+'/communications',{expectedRevision:(await rev()).expectedRevision,kind:'sent',evidence:'隔离合成回执，不实际发送',occurredAt:null})
 {
  const bytes=Buffer.from('本月线上36万元，线下60万元，销售总额96万元。')
 const meta={workspaceId:w,operationId:op(),name:'报告.md',sizeBytes:bytes.length,sha256:sha(bytes),mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}}
 const res=await p.request.post(origin+'/api/contents',{headers:{Origin:origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(meta)).toString('base64url')},data:bytes})
 assert.equal(res.status(),201)
 const file=(await res.json()).content

 const rr=await post(root,{...await rev(),title:'报告',kind:'final',summary:'补件',done:'执行',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},basis:assigned.basis,materials:[{kind:'body',contentId:file.id,required:true}],replaces:{deliveryId:r.delivery.id,version:1},respondsTo:review.gap.id})
 const accepted=await post(root+'/'+rr.delivery.id+'/'+rr.delivery.version+'/reviews',{...await rev(),decision:'accepted',note:'已收到分渠道销售数，采用本次补件',completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]})

 assert.equal(accepted.record.decision,'accepted');
 }
 const before=await get('tasks/'+first.id+'/brief');
 await open();
 const body=p.locator('[name=briefBody]');
 if(changed){
  await btn('核对两份内容').waitFor();
  assert.equal(await body.inputValue(),'本人仍在编写的分渠道要求');
  assert.ok(await spark.isDisabled());
 }else{
  await spark.click({timeout:3500});await p.getByLabel('继续讨论',{exact:true}).waitFor();
  assert.equal(await btn('核对两份内容').count(),0);
  assert.equal(await body.inputValue(),before.current.body);
 }
 const after=await get('tasks/'+first.id+'/brief');
 assert.deepEqual(after.current,before.current);
 assert.equal(after.item.revision,before.item.revision);
});
