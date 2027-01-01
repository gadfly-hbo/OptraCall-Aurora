import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mailBrowser} from './mail-browser.mjs';

async function start(t){
 const errors=[],requests=[];
 const {host,browser:b}=await mailBrowser(t,'five-',()=>{assert.deepEqual(errors,[]);assert(!requests.some(r=>r.includes('/assistant/send')))});
 const ctx=await b.newContext({viewport:{width:1360,height:860}}),p=await ctx.newPage();
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST')requests.push(new URL(r.url()).pathname)});
 await p.goto(host.origin+'/');await p.getByPlaceholder('想做什么？').waitFor();
 const btn=n=>p.getByRole('button',{name:n,exact:true}).last(),click=n=>btn(n).click(),fill=(n,x)=>p.getByLabel(n,{exact:true}).last().fill(x);
 const tasks=async()=> (await (await p.request.get(host.origin+'/api/tasks')).json()).tasks.map(t=>t.item);
 return {p,btn,click,fill,tasks,host,requests};
}

test('G01-08 independent goal and two cases keep the same exact version',async t=>{
 const {p,click,fill,btn,host}=await start(t);
 await click('Case');
 const name=p.getByPlaceholder('新建 Case，输入名称');
 await name.fill('年度经营计划');await name.press('Enter');await p.getByPlaceholder('在本案记一件事').waitFor();
 await p.getByRole('navigation',{name:'主要导航'}).getByText('Case').click();
 await click('Case 菜单');await click('按目标查看');await click('新建目标');
 await fill('目标名称','客单提升');await fill('清晰定义','提高客单');await click('稍后完善');
 await p.reload();await p.getByRole('button',{name:/客单提升.*目标草稿/}).click();
 assert.equal(await p.getByLabel('清晰定义',{exact:true}).inputValue(),'提高客单');
 await fill('判断标准','达到 100');await click('建立目标');await click('新建 Case');
 const input=p.getByPlaceholder('新建 Case，输入名称').last();assert.equal(await input.inputValue(),'客单提升');
 await input.fill('杭州会员');await click('确认创建');await btn('主目标 客单提升 V1').click();
 await click('关联已有 Case');await p.getByRole('dialog').last().getByText('年度经营计划').click();await click('确认关联');
 await p.getByRole('dialog').last().getByText('年度经营计划').waitFor();
 const cases=(await (await p.request.get(host.origin+'/api/management')).json()).cases;
 assert.equal(cases.length,2);
 const goals=await Promise.all(cases.map(async c=>(await (await p.request.get(host.origin+'/api/cases/'+c.id+'/goal')).json()).definition));
 assert.equal(goals[0].name,'客单提升');assert.equal(goals[0].id,goals[1].id);assert.equal(goals[1].version,1);
});

test('H01-08 home routes, IME, Enter and draft resume',async t=>{
 const {p,click,fill,tasks}=await start(t);
 assert.deepEqual(await p.getByRole('navigation',{name:'主要导航'}).locator('button').allTextContents(),['首页','任务','日历','Case','知识']);
 const input=p.getByPlaceholder('想做什么？');await input.fill('明天核对库存');
 await input.dispatchEvent('keydown',{key:'Enter',isComposing:true});assert.equal((await tasks()).length,0);
 await p.getByText('新建任务「明天核对库存」').click();await p.getByRole('button',{name:'返回列表'}).waitFor();
 const rows=await tasks();assert.equal(rows.length,1);assert.equal(rows[0].dueDate,null);assert.equal(rows[0].caseId,null);
 await click('首页');await input.fill('库存');await input.press('ArrowDown');await input.press('Enter');await p.getByRole('button',{name:'返回列表'}).waitFor();
 assert.equal((await tasks()).length,1);
 await click('首页');await input.fill('减少积压');await p.getByText('新建目标「减少积压」').click();
 assert.equal(await p.getByLabel('目标名称',{exact:true}).inputValue(),'减少积压');
 await fill('清晰定义','周转');await click('稍后完善');await click('首页');await input.fill('积压');await p.getByText('目标草稿').click();
 assert.equal(await p.getByLabel('清晰定义',{exact:true}).inputValue(),'周转');
 await click('稍后完善');await click('首页');
 await p.route('**/api/decision-map',r=>r.fulfill({status:403}));
 await input.fill('积压');await p.getByText('部分结果未核全').waitFor();
 assert.equal(await p.locator('.vfound').count(),0);
});

test('D01-11 today round trip, schedule move, undo and return to lens',async t=>{
 const {p,click,btn,tasks}=await start(t);
 await p.setViewportSize({width:390,height:844});
 assert((await p.locator('.vhome>.sx-mobile').boundingBox()).y<44);
 await p.setViewportSize({width:1360,height:860});
 await click('日历');await click('今日安排');
 const quick=p.getByPlaceholder('记一件事');
 await quick.fill('核对补货单');await quick.press('Enter');
 await p.locator('.sx-today').getByText('核对补货单').waitFor();
 await click('打开今日日历');await click('安排任务');await p.getByPlaceholder('输入任务名称').fill('电话回访');await click('新建');
 await p.locator('.vline').getByText('电话回访').waitFor();
 await click('今日安排');assert.deepEqual(await p.locator('.sx-today button:first-child').allTextContents(),['核对补货单','电话回访']);
 await click('打开今日日历');await click('周');
 const label=p.locator('.vweek .vtoday').getByText('电话回访'),dst=p.locator('.vweek .vslot:not(.vtoday)').last();
 if(await dst.getAttribute('data-date')>await p.locator('.vweek .vtoday').getAttribute('data-date')){
  await label.dragTo(dst);await btn('撤销').waitFor();assert.equal(await label.count(),0);await click('撤销');await label.waitFor();
 }
 await click('月');await click('年');assert.equal(await p.locator('.vyear .vsmall').count(),12);
 await click('日');await click('调整安排 · 电话回访');await click('移出安排');await click('今日安排');
 assert.equal(await p.locator('.sx-today').count(),1);assert.equal((await tasks()).length,2);
 await click('日历');await click('周');await p.locator('.vweek').getByText('核对补货单',{exact:true}).click();
 await click('打开任务');await click('返回日历');await p.locator('.vweek').waitFor();
 await p.setViewportSize({width:390,height:844});
 await click('月');assert.equal(await p.locator('.vmonth .sx-icon:visible').count(),0);
 for(const lens of ['年','日','周']){await click(lens);assert(await p.locator('#vx').evaluate(e=>e.scrollWidth<=e.clientWidth+1))}
 assert((await tasks()).every(x=>x.dueDate===null));
});

test('D04/12 recovery schedules only the committed ID and advances its ordered action',async t=>{
 const {p,click,tasks}=await start(t);
 await click('日历');await click('今日安排');
 const quick=p.getByPlaceholder('记一件事');
 await quick.fill('第一件');await quick.press('Enter');await p.locator('.sx-today').getByText('第一件').waitFor();
 await p.route('**/api/mail',r=>r.abort());
 await quick.fill('第二件');await quick.press('Enter');
 await p.getByText(/任务已建，安排待重试/).waitFor();
 await p.unroute('**/api/mail');await p.reload();await click('重试安排');
 await p.locator('.sx-today').getByText('第二件').waitFor();
 assert.equal((await tasks()).length,2);
 await click('提前一位');await click('打开今日日历');
 assert.deepEqual(await p.locator('.vline strong').allInnerTexts(),['第二件','第一件']);
 await click('调整安排 · 第一件');await click('移出安排');await p.getByRole('button',{name:'撤销'}).waitFor();
 const other=await p.context().newPage();other.setDefaultTimeout(5000);await other.goto(p.url());await other.getByRole('button',{name:'调整安排 · 第二件'}).click();
 await other.getByRole('button',{name:'移出安排'}).click();await other.getByRole('button',{name:'撤销'}).waitFor();await click('撤销');
 await p.getByText(/任务或安排已变化/).waitFor();await p.reload();await p.locator('.vempty').waitFor();
});

test('G01 separate windows cannot overwrite an edited personal goal draft',async t=>{
 const {p,click,fill}=await start(t);
 await p.getByPlaceholder('想做什么？').fill('周转');await p.getByText('新建目标「周转」').click();
 await fill('清晰定义','初稿');await click('稍后完善');
 const other=await p.context().newPage();other.setDefaultTimeout(5000);await other.goto(p.url());
 for(const page of [p,other])await page.getByRole('button',{name:/周转.*目标草稿/}).click();
 await fill('清晰定义','甲稿');await other.getByLabel('清晰定义',{exact:true}).fill('乙稿');
 await p.reload();await p.getByRole('button',{name:/周转.*目标草稿/}).click();
 assert.equal(await p.getByLabel('清晰定义',{exact:true}).inputValue(),'甲稿');
});

test('G05/09 racing revision rejects stale shortcut and leaves both original Cases on V1',async t=>{
 const {p,host}=await start(t);
 const {confirmedGoalFields}=await import('./goal-fixture.mjs');
 const {workspace}=await (await p.request.get(host.origin+'/api/management')).json();
 const post=(url,data)=>p.request.post(host.origin+'/api/'+url,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),...data}});
 const input={action:'create',name:'周转率',purpose:'提高周转',criterion:'季度核对',scope:'',period:''};
 const original=await post('goals',confirmedGoalFields(input));
 const {definition:g}=await original.json(),mainGoal={goalId:g.id,version:1};
 const cases=[];
 for(const name of ['A','B','C'])cases.push((await (await post('cases',{name,...(name==='C'?{}:{mainGoal})})).json()).item);
 const link=(i,version,expectedRevision,quick=false)=>post('cases/'+cases[i].id+'/goal',{goalId:version?g.id:null,version,expectedRevision,...(quick?{unboundOnly:true}:{})});
 const view=async i=>(await p.request.get(host.origin+'/api/cases/'+cases[i].id+'/goal')).json();
 assert.equal((await link(0,1,1,true)).status(),409);
 const revision=await post('goals',confirmedGoalFields({...input,action:'revise',goalId:g.id,expectedRevision:1,criterion:'月度核对'}));
 assert.equal((await revision.json()).definition.version,2);
 assert.equal((await link(2,1,1,true)).status(),409);
 assert.equal((await post('cases',{name:'不得空建',mainGoal:{...mainGoal,requireCurrent:true}})).status(),409);
 assert.equal((await view(0)).definition.version,1);assert.equal((await view(1)).definition.version,1);
 assert((await link(0,2,1)).ok());assert.equal((await view(0)).definition.version,2);
 assert((await link(0,null,2)).ok());assert.equal((await view(0)).definition,null);assert.equal((await view(1)).definition.version,1);
 assert.equal((await (await p.request.get(host.origin+'/api/management')).json()).cases.length,3);
});

test('H06 ArrowUp retains explicit creation intent while search is in flight',async t=>{
 const {p,tasks}=await start(t);
 const q=p.getByPlaceholder('想做什么？');
 await p.route('**/api/decision-map',async route=>{await new Promise(r=>setTimeout(r,680));await route.continue().catch(()=>{})},{times:1});
 await q.fill('复访');await q.press('ArrowUp');
 await p.locator('[role=option][aria-selected=true]').getByText('新建目标「复访」').waitFor();
 await q.press('Enter');
 assert.equal(await p.getByLabel('目标名称',{exact:true}).inputValue(),'复访');
 assert.equal((await tasks()).length,0);
});

test('01 switching tasks from a Case keeps the selected task open until explicit return',async t=>{
 const {p,click,tasks}=await start(t);
 await click('Case');
 const name=p.getByPlaceholder('新建 Case，输入名称');
 await name.fill('会员复购');await name.press('Enter');
 const note=p.getByPlaceholder('在本案记一件事');
 for(const label of ['核对明细','复查口径']){
  await note.fill(label);await note.press('Enter');
  await p.locator('.sc-row').getByText(label,{exact:true}).waitFor();
 }
 const before=await tasks(),second=before.find(x=>x.name==='复查口径');
 const source=p.url();
 await p.locator('.sc-row').getByText('核对明细',{exact:true}).click();
 await p.locator('.td-reader h2').getByText('核对明细',{exact:true}).waitFor();
 await p.locator('.sx-row').getByText('复查口径',{exact:true}).click();
 assert.equal(new URL(p.url()).pathname,'/tasks/'+second.id);
 await p.locator('.td-reader h2').getByText('复查口径',{exact:true}).waitFor();
 assert.equal(await p.locator('.sx-row[aria-pressed=true] span').innerText(),'复查口径');
 await click('返回列表');await note.waitFor();
 assert.equal(p.url(),source);
 await click('任务');
 await p.locator('.sx-row').getByText('复查口径',{exact:true}).click();
 await p.locator('.td-reader').getByRole('button',{name:'会员复购',exact:true}).click();
 await note.waitFor();assert.equal(p.url(),source);
 assert.deepEqual(await tasks(),before);
});

test('08 switching language keeps the same tagline in the navigation and Goals',async t=>{
 const {p,click,host}=await start(t);
 const slogan=p.locator('.sx-rail .brand>div>span');
 assert.equal(await slogan.innerText(),'持续做出更好的决策');
 await click('切换为英文');
 assert.equal(await slogan.innerText(),'Better Decisions, Continuously.');
 await p.goto(host.origin+'/goals');
 const label=p.locator('.page-heading .eyebrow');
 assert.equal(await label.textContent(),'GOALS · Better Decisions, Continuously.');
 await click('Switch to Chinese');
 assert.equal(await label.textContent(),'GOALS · 持续做出更好的决策');
});

test('01 calendar and task search can switch independent tasks without losing the calendar',async t=>{
 const {p,click,tasks}=await start(t);
 await click('日历');await click('今日安排');
 const quick=p.getByPlaceholder('记一件事');
 for(const label of ['回访会员','核实订单']){
  await quick.fill(label);await quick.press('Enter');
  await p.locator('.sx-today').getByText(label,{exact:true}).waitFor();
 }
 const items=await tasks();
 await click('打开今日日历');await click('周');
 const calendar=p.url();
 await p.locator('.vweek').getByText('回访会员',{exact:true}).click();
 await click('打开任务');
 const current=label=>p.locator('.td-reader h2').getByText(label,{exact:true}).waitFor();
 await current('回访会员');
 await click('搜索任务');await p.getByLabel('搜索关键词').fill('订单');
 await p.locator('.sx-hit').filter({hasText:'核实订单'}).click();
 await current('核实订单');
 assert.equal(new URL(p.url()).pathname,'/tasks/'+items.find(x=>x.name==='核实订单').id);
 await click('返回日历');await p.locator('.vweek').waitFor();
 assert.equal(p.url(),calendar);
 await click('任务');
 await p.locator('.sx-row').getByText('核实订单',{exact:true}).click();await current('核实订单');
 await p.keyboard.press('Escape');
 assert.equal(await p.locator('.sx-reader:visible').count(),0);
 assert.equal(await p.locator('.sx-row:visible').count(),1);
});

test('01 narrow linked task opens from search and closes back to the filtered list',async t=>{
 const {p,click,tasks,host}=await start(t);
 await click('Case');
 const name=p.getByPlaceholder('新建 Case，输入名称');
 await name.fill('会员复购');await name.press('Enter');
 const note=p.getByPlaceholder('在本案记一件事');
 await note.fill('核对明细');await note.press('Enter');
 await p.locator('.sc-row').getByText('核对明细',{exact:true}).waitFor();
 const [task]=await tasks();
 await p.setViewportSize({width:390,height:844});
 await p.goto(host.origin+'/?view=tasks');
 await click('搜索任务');await p.getByLabel('搜索关键词').fill('明细');
 await p.locator('.sx-hit').filter({hasText:'核对明细'}).click();
 await p.locator('.td-reader h2').getByText('核对明细',{exact:true}).waitFor();
 assert.equal(await p.locator('.sx-paper:visible').count(),0);
 await click('返回列表');
 await p.locator('.sx-row').getByText('核对明细',{exact:true}).waitFor();
 assert.equal((await tasks())[0].caseId,task.caseId);
 assert.equal(new URL(p.url()).pathname,'/');
});

test('T04 A01/16 no implicit creation on multiline, composition, repeat or a missing search hit',async t=>{
 const {p,tasks,requests}=await start(t);
 const q=p.getByPlaceholder('想做什么？');
 await q.fill('老客户召回');await q.press('Shift+Enter');await p.keyboard.insertText('四组');
 assert.equal(await q.inputValue(),'老客户召回\n四组');
 for(const init of [{isComposing:true},{repeat:true},{keyCode:229}])await q.dispatchEvent('keydown',{key:'Enter',...init});
 await q.fill('甲'.repeat(201));await p.getByText(/请缩短/).waitFor();
 assert.equal((await q.inputValue()).length,201);
 await p.route('**/api/decision-map',async r=>{await new Promise(done=>setTimeout(done,350));await r.continue().catch(()=>{})});
 await q.fill('没有同名结果');await q.press('ArrowDown');await q.press('Enter');
 await p.waitForResponse('**/api/decision-map');
 await p.locator('[role=option]').first().waitFor();
 assert.equal(requests.filter(x=>x==='/api/tasks').length,0);
 await q.fill('老客户召回');await q.press('Enter');
 await p.getByText('没有可用模型',{exact:true}).waitFor();
 assert.equal(requests.filter(x=>x==='/api/assistant/create').length,1);
 assert.equal((await tasks()).length,0);
 await p.reload();await p.getByText('没有可用模型',{exact:true}).waitFor();
 assert.equal(await p.getByPlaceholder('继续补充…').inputValue(),'老客户召回');
 assert.equal((await tasks()).length,0);
});
