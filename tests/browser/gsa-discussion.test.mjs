import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {DatabaseSync} from 'node:sqlite';
import {mailHost} from './mail-host.mjs';

test('T04/05/06 unified Pi discussion, private generation, tree edits, recovery, Case and standalone task',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-t04-'))),path=join(dir,'ref'),seen=[];
 writeFileSync(path,randomUUID(),{mode:0o600});

 let hold,queue=[],answer='已按要求整理。';
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const p of req)parts.push(p);
  seen.push(Buffer.concat(parts).toString());
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  if(hold)await hold;
  const call=queue.shift(),calls=call?[call]:[];
  if(call?.[0]==='aurora_propose_gsa_patch'){
   const system=JSON.parse(seen.at(-1)).messages.map(m=>m.content).filter(x=>typeof x==='string').join(' ');
   const match=system.match(/"draftId":"([a-f0-9-]+)","revision":([0-9]+)/);
   if(match)Object.assign(call[1],{draftId:match[1],expectedRevision:match[2]});
  }
  const delta=calls.length?{tool_calls:calls.map(([name,args],index)=>({index,id:'call_'+seen.length+'_'+index,type:'function',function:{name,arguments:JSON.stringify(args)}}))}:{content:answer};
  for(const [chunk,finish_reason] of [[{role:'assistant',...delta},null],[{},calls.length?'tool_calls':'stop']])
   res.write('data: '+JSON.stringify({id:'message',object:'chat.completion.chunk',model:'sample',choices:[{index:0,delta:chunk,finish_reason}]})+'\n\n');
  res.end('data: [DONE]\n\n');
 });
 await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
 Object.assign(process.env,{AURORA_COMPATIBLE_BASE_URL:'http://127.0.0.1:'+provider.address().port+'/v1',AURORA_COMPATIBLE_CONTEXT_WINDOW:'32768',AURORA_COMPATIBLE_MODEL:'sample',AURORA_COMPATIBLE_CREDENTIAL_FILE:path});
 delete process.env.AURORA_OPENAI_CREDENTIAL_FILE;
 const host=await mailHost(join(dir,'workspace'));
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 t.after(async()=>{await browser.close();await host.close();provider.closeAllConnections();provider.close();rmSync(dir,{recursive:true,force:true});});
 const evidence=process.env.AURORA_T06_EVIDENCE??process.env.AURORA_T05_EVIDENCE??process.env.AURORA_T04_EVIDENCE;
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 const page=await context.newPage();page.setDefaultTimeout(6000);
 const {workspace,actor}=await (await page.request.get(host.origin+'/api/management')).json();
 const post=async(path,data)=>{
  const r=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,operationId:randomUUID(),...data}});
  assert(r.ok(),await r.text());return r.json();
 };
 const {provider:providerId,route}=(await (await page.request.get(host.origin+'/api/workspace/model')).json()).routes[1];
 await post('/api/workspace/model/save',{actorId:actor.id,expectedRevision:0,provider:providerId,model:'sample',route});
 const click=name=>page.getByRole('button',{name,exact:true}).first().click();
 const events=[],errors=[];
 if(evidence){
  const cdp=await context.newCDPSession(page),frames=[];
  cdp.on('Page.screencastFrame',({data,metadata,sessionId})=>{
   void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
   const name='frame-'+frames.length+'.jpg';
   writeFileSync(join(evidence,name),Buffer.from(data,'base64'));
   frames.push([metadata.timestamp,name]);
  });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:85,everyNthFrame:1});
  t.after(()=>writeFileSync(join(evidence,'frames.json'),JSON.stringify(frames)));
 }
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST')events.push(new URL(r.url()).pathname)});
 const snap=async name=>{
  if(!evidence)return;
  await page.waitForTimeout(250);
  await page.screenshot({path:join(evidence,name+'.png')});
 };
 const result=async name=>{
  const r=await page.request.get(host.origin+'/api/'+name);
  assert.ok(r.ok());return r.json();
 };
 const count=async()=>[(await result('management')).cases.length,(await result('tasks')).tasks.length];
 const patch=(p,keys=[])=>queue.push(['aurora_propose_gsa_patch',{patch:JSON.stringify(p),sources:JSON.stringify(keys)}]);
 const input=page.locator('#vh'),more=page.getByPlaceholder('继续补充…');
 const wait=async text=>page.getByText(text,{exact:true}).first().waitFor();
 const done=async()=>page.getByRole('button',{name:'停止',exact:true}).waitFor({state:'hidden'});
 const send=async text=>{await more.fill(text);await more.press('Enter')};
 const postAssistant=async(action,data)=>{
  const r=await page.request.post(host.origin+'/api/assistant/'+action,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,actorId:actor.id,conversation:'',...data}});
  assert.ok(r.ok(),await r.text());return r.json();
 };
 try{
  await page.goto(host.origin);await input.waitFor();await snap('home');
  const intent='下个月先选一家门店试试老客召回，尽量少打扰客户。';
  await click('切换为英文');await wait('No recent items');await click('Switch to Chinese');
  await input.fill(intent);await input.press('Enter');
  await wait('本轮资料使用');assert.equal(seen.length,0);
  await page.getByRole('checkbox',{name:'在本讨论后续回合沿用此范围'}).check();
  await snap('grant');
  answer='先筛选试点门店。门店和提升幅度尚未确定。';
  const strategy=['小范围试点并减少打扰','核对执行并通过对照判断是否值得扩大'];
  const actions=[
   ['核对四组客群范围，排除近期已触达者','自做','核对可用资料，列出范围与未确认项。'],
   ['拟定候选方案，预留 20% 对照组','运营同事','待 A1 确定范围。提交分组方案，触达另行审批。'],
   ['核对门店执行及未触达情况','店长','外部审批与试点后，索取按组汇总的执行回执。'],
   ['复盘次月回流差异，提出下一步建议','自做','次月快照可用后核对 A3，缺项列为判断限制。']
  ].map(([title,assignee,brief])=>({title,assignee,brief,due:''}));
  Object.assign(actions[0],{mode:'self',dayOffset:1});
  Object.assign(actions[1],{mode:'handoff',recipient:'运营',dayOffset:2,deliverable:'分组方案'});
  Object.assign(actions[2],{mode:'handoff',recipient:'店长',condition:'审批与试点后'});
  Object.assign(actions[3],{mode:'self',condition:'次月快照可用后核对 A3'});
  patch({outline:{goal:'验证单店召回能否带来额外回流',criterion:'次月按原分组比较回流率，单列实际触达和重复打扰情况。',strategies:strategy.map((title,i)=>({title,actions:actions.slice(2*i,2*i+2)}))},questions:['试点门店待定']});
  await click('授权本讨论并发送');await wait(answer);await done();
  assert.deepEqual(await count(),[0,0]);assert.equal(events.filter(x=>x==='/api/assistant/send').length,1);
  await wait('草稿已保存 · V2');
  await click('查看更改');await wait('与前版相比 · V1');await snap('saved-diff');await click('关闭');
  await snap('first');
  const constraints=[];
  for(const text of ['四个客群','名单交运营','触达前我审批']){
   constraints.push(text);patch({constraints});answer='已补充意见 · '+text;
   await send(text);await wait(answer);await done();await snap('turn'+constraints.length);
  }
  await more.fill('暂未发出');
  const generate=page.getByRole('button',{name:'确认讨论，生成初稿'});
  assert.equal(await generate.isDisabled(),true);
  await click('稍后继续');await page.locator('.gs-recent button').first().click();
  await wait('已补充意见 · 触达前我审批');assert.equal(await more.inputValue(),'暂未发出');
  await more.fill('');await snap('discussion');
  const formal=async()=>{
   const db=new DatabaseSync(join(dir,'workspace','aurora.sqlite'),{readOnly:true});
   try{
    const counts=['cases','tasks','goals','case_strategies','handoffs'].map(t=>db.prepare('SELECT count(*) n FROM '+t).get().n);
    const calendar=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('aurora.wh.personal:')));
    return {counts,calendar};
   }finally{db.close()}
  };
  const original=await formal();
  assert.deepEqual(original.counts,[0,0,0,0,0]);
  await generate.click();await wait('稍后提交');assert.deepEqual(await count(),[0,0]);
  await snap('preview');
  await historyJourney({page,more,patch,send,click,wait,snap,seen,postAssistant,reply:text=>{answer=text}});
  assert.equal(events.filter(x=>x==='/api/assistant/review').length,5);
  await scheduleJourney({page,click,wait,snap,postAssistant});
  assert.deepEqual(await formal(),original);
  // A cancelled follow-up must not lock the last valid review after clearing
  // the held input. Querying versions never replays it.
  await click('继续讨论');
  let resume;hold=new Promise(r=>{resume=r});
  const dispatchedFollowUp=new Promise(r=>provider.once('request',r));
  try{await send('本轮停止');await wait('停止');await dispatchedFollowUp;await click('停止');}
  finally{resume();hold=undefined}
  await done();await wait('本轮已停止');assert.equal(await more.inputValue(),'本轮停止');
  await more.fill('');await click('稍后继续');await page.locator('.gs-recent button').first().click();await wait('稍后提交');
  const before=seen.length;
  await page.getByRole('button',{name:/^版本 /}).click();await wait('草稿版本');
  await snap('after-stop');await page.keyboard.press('Escape');
  assert.deepEqual(await formal(),original);
  await reviewJourney({page,actions,strategy,click,wait,snap,events,postAssistant,evidence});
  assert.deepEqual(await formal(),original);
  await click('稍后提交');await page.locator('.gs-recent button').first().click();await wait('稍后提交');
  assert.equal(seen.length,before);
  await click('继续讨论');await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390&&document.querySelector('.gs-wrap').scrollWidth<=390));
  await snap('narrow');
  await page.setViewportSize({width:1440,height:900});
  const id=new URL(page.url()).searchParams.get('draft');
  const ref=await page.request.post(host.origin+'/api/gsa/drafts',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{action:'locate',draftId:id}});
  const {conversation}=await ref.json(),v=await postAssistant('view',{conversation});
  assert.deepEqual(v.planning.content.constraints,constraints);
  const policy=await postAssistant('policy',{});
  await postAssistant('policy-save',{revision:policy.revision,conversation,change:{type:'grant',operation:randomUUID(),range:v.range,modelRevision:v.model.revision,
   grant:{mode:'workspace',future:true,business:true,knowledge:false}}});
  await page.reload();await wait('部分资料或原案已不可读');await snap('restricted');
  await click('首页');patch({single:{title:'联系李经理',due:'2099-01-02'}});answer='可作为独立任务。';
  await input.fill('明天联系李经理');await input.press('Enter');await wait(answer);await done();
  await click('查看更改');
  await page.getByRole('dialog').getByText(/独立任务.*→.*联系李经理/).waitFor();
  const snapshot=page.getByRole('dialog').locator('details');
  await snapshot.locator('summary').click();
  assert.match(await snapshot.innerText(),/联系李经理.*2099-01-02/s);
  await snap('single-diff');await click('关闭');
  await click('核对任务与日期');await snap('single');assert.deepEqual(await count(),[0,0]);
  await click('确认新建独立任务');await wait('返回列表');
  const tasks=(await result('tasks')).tasks;assert.equal(tasks.length,1);
  assert.equal(tasks[0].item.caseId,null);assert.equal(tasks[0].item.dueDate,'2099-01-02');
  await click('Case');const name=page.getByPlaceholder('新建 Case，输入名称');
  await name.fill('春季回访');await name.press('Enter');
  const note=page.getByPlaceholder('在本案记一件事');await note.fill('核对旧口径');await note.press('Enter');
  await page.locator('.sc-row').getByText('核对旧口径').waitFor();
  await snap('case');await click('讨论新意图');await wait('核对旧口径 · 在办');await snap('coverage');
  const item=(await result('management')).cases[0],key='case:'+item.id;
  queue.push(['aurora_search_sources',{query:key,offset:'0'}]);patch({questions:['预算待定']},[key]);answer='本案已安排核对旧口径，预算待定。';
  await send('还要补什么？');await wait(answer);await done();await snap('case-dialogue');
  assert.deepEqual(await count(),[1,2]);
  await page.locator('.gs-answer summary').click();await snap('source');
  const other=await context.newPage();await other.goto(page.url());await other.getByText(answer,{exact:true}).waitFor();
  await other.getByPlaceholder('继续补充…').fill('另一窗口意见');await other.getByRole('button',{name:'稍后继续'}).click();
  await other.locator('#vh').waitFor();await other.close();
  const callsBefore=seen.length;
  await send('本页保留的意见');await wait('另一窗口已更新讨论');await snap('concurrent');
  await click('载入最新版');await page.getByText('另一窗口已更新讨论').waitFor({state:'hidden'});
  assert.equal(await more.inputValue(),'本页保留的意见');
  assert.equal(seen.length,callsBefore);
  await page.route('**/api/assistant/send',async r=>{await r.fetch();await r.abort()},{times:1});
  answer='已核对补充范围。';await send('本页保留的意见');
  await wait('核对进度');await snap('disconnected');
  const dispatchedCount=seen.length;
  await click('核对进度');await wait(answer);assert.equal(await more.inputValue(),'');
  assert.equal(seen.length,dispatchedCount);await snap('reconnected');
  await click('首页');let release;hold=new Promise(resolve=>{release=resolve});
  const dispatched=new Promise(resolve=>provider.once('request',resolve));
  await input.fill('暂停核对');await input.press('Enter');await wait('停止');await dispatched;
  await click('停止');release();hold=undefined;await done();await snap('stop');
  assert.deepEqual(await count(),[1,2]);assert.deepEqual(errors,[]);
  assert.equal(await more.inputValue(),'暂停核对');
  await click('首页');await input.waitFor();await snap('recent');
  const recent=page.locator('.gs-recent button span');
  await recent.filter({hasText:'暂停核对'}).waitFor();
  assert.equal(await recent.first().innerText(),'暂停核对');
  assert.equal(await recent.nth(1).innerText(),'还要补什么？');
  await click('Case');await name.fill('初夏回访');await name.press('Enter');await note.waitFor();await click('首页');
  const cases=(await result('management')).cases,keys=cases.map(c=>'focus:'+c.id);
  for(const key of keys)queue.push(['aurora_search_sources',{query:key,offset:'0'}]);
  patch({cases:cases.map(c=>c.id)},keys);answer='请确认回访所属的案子。';
  await input.fill('回访还缺哪些步骤？请拟稿');await input.press('Enter');await wait('这次讨论属于哪一案？');await done();
  await click('查看更改');
  await page.getByRole('dialog').getByText(/归属候选.*→.*初夏回访/).waitFor();
  await snapshot.locator('summary').click();
  assert.match(await snapshot.innerText(),/春季回访/);assert.match(await snapshot.innerText(),/初夏回访/);
  await snap('case-diff');await click('关闭');
  await snap('choices');
  await page.locator('.gs-panel button').filter({hasText:'春季回访'}).click();
  await wait('核对旧口径 · 在办');assert.equal(await more.inputValue(),'回访还缺哪些步骤？请拟稿');
  assert.deepEqual(await count(),[2,2]);assert.deepEqual(errors,[]);
  await click('首页');answer='核对是否已有安排。';
  const oldKey='task:'+tasks[0].item.id;
  queue.push(['aurora_search_sources',{query:oldKey,offset:'0'}]);
  patch({outline:{goal:'核查回访',strategies:[{title:'核查一次',actions:[{title:'联络李经理',assignee:'本人',brief:'询问回访情况',due:''}]}]},
   matches:[{action:'联络李经理',key:oldKey,reason:'同为联系李经理，需核对是否同一次'}]},[oldKey]);
  await input.fill('核查现有回访，请拟稿');await input.press('Enter');await wait(answer);await done();await generate.click();await wait('稍后提交');
  await click('查看影响');await wait('同为联系李经理，需核对是否同一次');await snap('impact-choice');
  await click('只读参考');await wait('保留原归属，不改写或重派。');
  const chosen=page.locator('.gi-impact button[aria-pressed=true]');
  await chosen.hover();
  assert.ok(await chosen.evaluate(el=>getComputedStyle(el).color!==getComputedStyle(el).backgroundColor));
  await snap('impact-reference');
  await click('返回审阅');await click('查看影响');await wait('另建不同工作');await click('另建不同工作');
  await wait('新建任务');await click('放弃草稿');await click('确认放弃');await input.waitFor();
  assert.equal(await recent.filter({hasText:'核查现有回访'}).count(),0);assert.deepEqual(await count(),[2,2]);await snap('impact-discard');
  // Lose the response after the real Host transaction. A refresh must only query.
  delete actions[1].due;
  Object.assign(actions[1],{dueOffset:3,acceptance:'核对四组各 20% 对照并保留触达前审批。'});
  const submissionOutline={goal:'试点确认',criterion:'按组比较',strategies:strategy.map((title,i)=>({title,actions:actions.slice(2*i,2*i+2)}))};
  patch({outline:submissionOutline});answer='方案待审阅。';
  await input.fill('规划复购试点安排');await input.press('Enter');await wait(answer);await done();
  await generate.click();await click('查看影响');await wait('提交影响');
  const submittedBefore=await formal(),callsBeforeCommit=seen.length;
  const draftURL=page.url();
  const {reviewModes}=await import('./gsa-acceptance.mjs');
  await reviewModes(browser,draftURL,evidence);
  assert.deepEqual(await formal(),submittedBefore);
  assert.equal(seen.length,callsBeforeCommit);
  let firstSubmission;
  await snap('submit-review');
  await page.route('**/api/assistant/submit',async route=>{
   const response=await route.fetch();assert.equal(response.status(),200);firstSubmission=await response.json();await route.abort();
  },{times:1});
  await click('确认提交');await wait('提交结果待核');await snap('submit-offline');
  assert.deepEqual((await formal()).calendar,submittedBefore.calendar);
  const {stopSecond,repairCalendar}=await import('./gsa-calendar.mjs');
  await stopSecond(page);
  await page.reload();await click('查询原回执');await wait('已提交到 Case');
  await page.locator('.sc-row').first().waitFor();
  await page.locator('.gi-receipt summary').click();await snap('submit-receipt');
  assert.equal(await page.locator('.gi-receipt li').count(),4);
  await page.setViewportSize({width:390,height:844});await snap('submit-narrow');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390&&document.querySelector('.sc-body').scrollWidth<=390));
  await page.setViewportSize({width:1440,height:900});
  const after=await formal();
  assert.deepEqual(after.counts,submittedBefore.counts.map((n,i)=>n+[1,4,1,2,0][i]));
  await repairCalendar({page,receipt:firstSubmission,click,snap,wait,host,result});
  await page.goto(draftURL);await wait('已提交到 Case');
  assert.equal(events.filter(x=>x==='/api/assistant/submit').length,1);
  assert.equal(seen.length,callsBeforeCommit);
  await click('讨论新意图');
  patch({outline:{goal:'试点确认',strategies:[{title:'追加策略',actions:[{title:'核对人数',assignee:'本人',brief:'补充',due:''}]}]}});
  answer='已准备追加。';await send('再加核对人数的任务');await wait(answer);await done();
  await generate.click();await click('查看影响');await click('确认提交');await wait('已提交到 Case');
  const banner=page.locator('.gi-receipt');
  assert.match(await banner.innerText(),/V2/);
  const afterAppend=seen.length;
  await page.goto(draftURL);await wait('已提交到 Case');await banner.locator('summary').click();
  assert.match(await banner.innerText(),/V1/);
  assert((await banner.innerText()).includes(firstSubmission.operationId));
  assert.equal(await banner.locator('li').count(),4);await snap('submit-first');
  await page.reload();await wait('已提交到 Case');assert.match(await banner.innerText(),/V1/);
  await click('返回 Case');await page.locator('.sc-row').getByText('试点确认',{exact:true}).first().click();
  await wait('已提交到 Case');assert.match(await banner.innerText(),/V2/);
  assert.equal(events.filter(x=>x==='/api/assistant/submit').length,2);assert.equal(seen.length,afterAppend);
  const firstTask=firstSubmission.bindings.find(n=>n.kind==='action').id;
  const plan=page.locator('.gp-history');
  await page.goto(host.origin+'/cases/'+firstSubmission.caseId+'#gsa');
  await click('查看确认方案');await plan.getByText('当时确认',{exact:true}).first().waitFor();
  await plan.getByRole('button',{name:'V1',exact:true}).click();
  await plan.getByText('按组比较',{exact:true}).first().waitFor();
  await click('本人讨论');await plan.getByText('规划复购试点安排',{exact:true}).waitFor();await snap('case-original');
  await click('本案星图');await page.locator('dialog .sc-node').first().waitFor();
  assert.equal(await page.locator('dialog .sc-node[data-kind=task]').count(),5);
  const exitScreen=page.getByRole('button',{name:'退出原生全屏',exact:true});
  if(await exitScreen.isVisible())await exitScreen.click();
  await page.locator('.sc-map[open] .sc-node').first().waitFor();await snap('case-star');await click('退出星图');
  await click('查看日历');await page.locator('nav button[aria-current=page]').filter({hasText:'日历'}).waitFor();
  await page.goto(draftURL);await wait('已提交到 Case');await click('去任务办理');
  await page.waitForURL(u=>u.pathname==='/tasks/'+firstTask);
  await page.goto(host.origin+'/tasks/'+firstTask+'#gsa');
  await page.locator('.td-reader button.td-meta').filter({hasText:'试点确认'}).first().waitFor();
  await click('任务来源');await page.locator('.td-reader .gp-history').getByText('自做',{exact:true}).first().waitFor();
  await snap('case-task');
  await click('改分工');await page.getByLabel('拟接收人',{exact:true}).fill('合成运营');await click('保存分工');
  await wait('拟外发 · 合成运营');await snap('duty-edited');
  await page.reload();await wait('拟外发 · 合成运营');await click('改分工');await click('保存分工');
  await wait('本人自做');await snap('duty-reverted');
  await page.locator('.td-reader button.td-meta').filter({hasText:'试点确认'}).click();await wait('已提交到 Case');
  await click('任务');await click('任务范围');await page.locator('.six-layer').getByText('拟外发',{exact:true}).first().click();
  await page.locator('.sx-row').getByText(actions[1].title).waitFor();
  assert.equal(await page.locator('.sx-row').count(),2);
  await snap('case-modes');
  await click('任务范围');await page.locator('.six-layer').getByText('自做',{exact:true}).first().click();
  await page.locator('.sx-row').getByText(actions[0].title).waitFor();assert.equal(await page.locator('.sx-row').count(),2);
  await click('返回未结束任务');await click('知识');await page.locator('nav button[aria-current=page]').filter({hasText:'知识'}).waitFor();await snap('case-knowledge');
  await click('首页');await input.fill('试点确认');
  await page.getByRole('option').filter({hasText:'试点确认'}).filter({hasText:'Case'}).first().click();
  await wait('已提交到 Case');await page.setViewportSize({width:390,height:844});await click('查看确认方案');
  await plan.getByText('当时确认',{exact:true}).first().waitFor();await snap('case-original-narrow');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390&&document.querySelector('.sc-body').scrollWidth<=390));
  await page.setViewportSize({width:1440,height:900});
  assert.equal(seen.length,afterAppend);
  const {handleActions}=await import('./gsa-handling.mjs');
  await handleActions({page,host,receipt:firstSubmission,post,click,wait,snap,result});
  await page.setViewportSize({width:1440,height:900});
  await page.goto(host.origin+'/cases/'+firstSubmission.caseId+'#gsa');await click('查看确认方案');
  await plan.getByRole('button',{name:'V1',exact:true}).click();
  await plan.getByText('按组比较',{exact:true}).first().waitFor();
  assert.equal(await plan.getByText('已完成',{exact:true}).count(),2);
  await snap('duty-case');
  assert.equal(seen.length,afterAppend);
  // Simulate a busy observation stream, never an unavailable write API.
  await page.route('**/api/personal-link',r=>r.fulfill({status:503}));
  async function revoke(){
   const p=await postAssistant('policy',{});
   await postAssistant('policy-save',{revision:p.revision,change:{type:'revoke'}});
  }
  await revoke();await wait('原依据待核，暂不显示受限内容。');await snap('case-revoked');
  assert.equal(await plan.getByText('按组比较',{exact:true}).count(),0);
  await click('首页');await input.fill('独立讨论年度需求');await input.press('Enter');
  answer='首轮建议已记录';patch({questions:['人数待定']});
  await click('允许本次并发送');await wait(answer);await done();
  const afterFirst=seen.length;
  await more.fill('初步考虑四人');assert.equal(seen.length,afterFirst);
  patch({questions:['时间待定']});answer='已更新人数';
  await click('允许本次并发送');await wait(answer);await done();
  assert.equal(seen.length,afterFirst+2);
  await wait('时间待定');await snap('once');
  await page.getByRole('button',{name:'查看更改'}).last().click();
  await page.getByRole('dialog').getByText(/人数待定.*时间待定/).waitFor();await snapshot.locator('summary').click();assert.match(await snapshot.innerText(),/时间待定/);await snap('question-diff');await click('关闭');
  let inFlight=0,peak=0;
  await page.route('**/api/assistant/view',async r=>{
   peak=Math.max(peak,++inFlight);
   try{
    const response=await r.fetch();
    await new Promise(resolve=>setTimeout(resolve,2250));
    await r.fulfill({response});
   }finally{inFlight--}
  });
  await revoke();await page.getByText('部分资料或原案已不可读',{exact:true}).waitFor({timeout:11000});
  assert.equal(peak,1);
  assert.equal(await page.getByText(answer,{exact:true}).count(),0);
  assert.equal(await page.getByText('时间待定',{exact:true}).count(),0);
  assert.equal(seen.length,afterFirst+2);await snap('revoked');
  await page.unroute('**/api/assistant/view');
  await click('首页');await input.fill('核对交互额度');await input.press('Enter');await wait('本轮资料使用');
  await page.locator('summary').filter({hasText:'本轮上限'}).click();
  const cap=page.getByRole('spinbutton');
  assert.equal(await cap.inputValue(),'300000');
  await cap.fill('1000001');assert.ok(await page.getByRole('button',{name:'允许本次并发送'}).isDisabled());
  await cap.fill('1');await click('允许本次并发送');await done();
  await page.getByText('剩余额度不足以发出下一次请求。',{exact:false}).first().waitFor();
  assert.equal(seen.length,afterFirst+2);await snap('budget');
  assert.equal(await more.inputValue(),'核对交互额度');
  await click('首页');await input.fill('整理新安排');await input.press('Enter');await wait('本轮资料使用');
  await page.getByRole('checkbox',{name:'在本讨论后续回合沿用此范围'}).check();
  answer='建议先明确范围。';await click('授权本讨论并发送');await wait(answer);await done();
  await wait('尚未写入草稿，可继续补充。');await snap('no-write');
  patch({outline:{goal:'敏感建议须隐藏',criterion:'核对分类',strategies:[{title:'梳理',actions:[{title:'分类核对',brief:'核对现有项目',due:'',assignee:'本人'}]}]}});
  answer='首版供参考。';await send('先给个草稿');await wait(answer);await done();
  await generate.click();await click('查看影响');await wait('提交影响');
  const before409=await formal(),n409=seen.length;
  await page.route('**/api/assistant/submit',async r=>{await revoke();await r.continue()},{times:1});
  assert.ok(await page.getByRole('button',{name:'确认提交',exact:true}).isEnabled());
  const denied=page.waitForResponse(host.origin+'/api/assistant/submit');
  await click('确认提交');assert.equal((await denied).status(),409);
  await wait('部分资料或原案已不可读');
  assert.equal(await page.getByText(/敏感建议须隐藏|首版供参考/).count(),0);
  assert.match(await page.locator('main').innerText(),/整理新安排/);await snap('submit-revoked');
  assert.deepEqual(await formal(),before409);assert.equal(seen.length,n409);
  const initialTotals=await count();
  for(const lose of [false,true]){
   const title=lose?'复核材料':'联系对方';
   await click('首页');await input.fill('明天'+title);await input.press('Enter');await wait('本轮资料使用');
   patch({single:{title,dayOffset:1,due:''}});answer='建议独立办理。';
   await click('允许本次并发送');await wait(answer);await done();
   const requests=seen.length;
   await click('核对任务与日期');
   const day=page.getByLabel('本人安排',{exact:true}),due=page.getByLabel('截止日期',{exact:true});
   assert.match(await day.inputValue(),/^20/);assert.equal(await due.inputValue(),'');
   await day.fill('2000-02-03');assert.ok(await page.getByRole('button',{name:'确认新建独立任务'}).isDisabled());
   await click('取消');await click('核对任务与日期');assert.notEqual(await day.inputValue(),'2000-02-03');
   await day.fill('2099-01-31');if(lose)await due.fill('2099-02-05');
   if(!lose){await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'确认新建独立任务'}).scrollIntoViewIfNeeded();await snap('solo-narrow');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390));await page.setViewportSize({width:1440,height:900});}
   else{await snap('solo-dates');await page.route('**/api/assistant/single',async r=>{
    const committed=await r.fetch();assert.equal(committed.status(),200);await r.abort();
   },{times:1})}
   await click('确认新建独立任务');
   if(lose){
    await wait('补办安排');await snap('solo-missing');await page.reload();await click('补办安排');
   }
   await wait('已安排 · 2099-01-31');await page.reload();await wait('已安排 · 2099-01-31');
   if(!lose)await snap('solo-placed');
   const [task]=(await result('tasks')).tasks.filter(x=>x.item.name===title);
   assert.equal(task.item.caseId,null);assert.equal(task.item.dueDate,lose?'2099-02-05':null);
   assert.equal(seen.length,requests);
   assert.deepEqual(await count(),[initialTotals[0],initialTotals[1]+(lose?2:1)]);
  }
  assert.equal(events.filter(x=>x==='/api/assistant/single').length,3);
  await click('首页');await input.fill('明天核对试点');await input.press('Enter');await wait('本轮资料使用');
  patch({single:{title:'仅在授权内可见',dayOffset:1,due:''}});answer='可以单独创建。';
  await click('允许本次并发送');await wait(answer);await done();await click('核对任务与日期');
  const beforeSolo=await formal(),beforeCalls=seen.length;
  await page.route('**/api/assistant/single',async r=>{await revoke();await r.continue()},{times:1});
  const blockedSolo=page.waitForResponse(host.origin+'/api/assistant/single');
  await click('确认新建独立任务');assert.equal((await blockedSolo).status(),409);
  await wait('部分资料或原案已不可读');
  assert.equal(await page.getByText(/仅在授权内可见/).count(),0);await snap('solo-revoked');
  assert.deepEqual(await formal(),beforeSolo);assert.equal(seen.length,beforeCalls);
  assert.deepEqual(errors,[]);
  if(evidence)writeFileSync(join(evidence,'events.json'),JSON.stringify({events,runtime:(await result('health')).runtime.commit,time:new Date(),browser:browser.version()},null,2));
 }catch(e){
  console.log('Diagnostic',errors,await page.locator('body').innerText().then(s=>s.slice(-480)).catch(()=>null),events.slice(-12));
  throw e;
 }finally{await context.close()}
});

async function reviewJourney({page,actions,strategy,click,wait,snap,events,postAssistant,evidence}){
 const groups=page.locator('.gr-group'),rows=page.locator('.gr-action'),dialog=page.getByRole('dialog');
 const first=page.getByRole('button',{name:'修改策略 S1',exact:true});
 await first.waitFor();
 await wait('次月按原分组比较回流率，单列实际触达和重复打扰情况。');
 assert.equal(await groups.count(),2);
 for(const [i,x] of actions.entries()){
  const section=groups.nth(Math.floor(i/2));
  assert.ok((await section.innerText()).includes(strategy[Math.floor(i/2)]));
  const line=await section.locator('.gr-action').nth(i%2).innerText();
  for(const label of ['A'+(i+1),x.title,x.assignee])assert.ok(line.includes(label),label);
 }
 const ref=await page.request.post(new URL('/api/gsa/drafts',page.url()).href,{headers:{Origin:new URL(page.url()).origin,'X-Aurora-Request':'1'},
  data:{action:'locate',draftId:new URL(page.url()).searchParams.get('draft')}});
 const {conversation}=await ref.json(),read=()=>postAssistant('view',{conversation});
 const start=await read(),offset=events.length,writes=()=>events.slice(offset).filter(x=>x==='/api/assistant/review').length;
 await first.focus();await page.keyboard.press('Enter');await click('删除策略');
 await wait('删除策略并改挂行动');
 for(const [i,x] of actions.slice(0,2).entries()){
  assert.ok((await dialog.innerText()).includes('A'+(i+1)));
  assert.ok((await dialog.innerText()).includes(x.title));
 }
 await snap('impact');await click('取消');await dialog.waitFor({state:'hidden'});
 assert.ok(await first.evaluate(e=>e===document.activeElement));
 assert.equal(writes(),0);
 assert.deepEqual((await read()).planning,start.planning);
 await page.setViewportSize({width:390,height:844});await snap('tree-narrow');
 await first.click();await click('删除策略');
 const dest=page.getByLabel('所属策略',{exact:true});
 await dest.selectOption({index:1});await snap('transfer-narrow');
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 assert.equal((await read()).draftRevision,start.draftRevision);assert.equal(writes(),0);
 const old=await page.context().newPage();old.setDefaultTimeout(6000);
 await old.goto(page.url());await old.getByRole('button',{name:'修改目标',exact:true}).click();
 await old.getByLabel('判断标准',{exact:true}).fill('旧窗口未保存');
 const endpoint='**/api/assistant/review';
 let release;
 const held=new Promise(r=>release=r);
 await old.route(endpoint,async route=>{await held;await route.continue()});
 const pending=old.waitForRequest(endpoint);
 await old.getByRole('button',{name:'保存修改'}).click();
 await pending;
 try{await click('修改目标');await page.getByLabel('判断标准',{exact:true}).fill('次月按原分组比较回流率，另核对重复打扰情况。');
 await click('保存修改');await dialog.waitFor({state:'hidden'});
 }finally{release()}
 await old.getByText('另一窗口已更新。你的修改已另存为副本。',{exact:true}).waitFor();
 await old.getByRole('button',{name:/^版本 /}).click();
 await old.getByRole('button',{name:/旧窗口副本/}).first().click();
 await old.getByRole('dialog').getByText(/旧窗口未保存/).first().waitFor();
 assert.ok((await old.getByRole('dialog').innerText()).includes('另核对重复打扰情况'));
 if(evidence)await old.screenshot({path:join(evidence,'review-conflict.png')});
 await old.keyboard.press('Escape');
 await old.getByText('次月按原分组比较回流率，另核对重复打扰情况。',{exact:true}).waitFor();
 await old.close();
 await first.click();await page.getByLabel('策略说明',{exact:true}).fill('在一家门店验证');
 await click('保存修改');await wait('在一家门店验证');
 await rows.nth(1).click();await snap('action-narrow');await dest.selectOption({index:1});await click('保存草稿');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await groups.first().locator('.gr-action').count(),1);
 const moved=await read(),nodes=moved.planning.content.nodes;
 const a2=start.planning.content.nodes.find(n=>n.title===actions[1].title);
 assert.deepEqual(nodes.find(n=>n.nodeId===a2.nodeId),{...a2,parent:nodes.find(n=>n.title===strategy[1]).nodeId});
 // Move the same action back via keyboard before the atomic group transfer.
 const a2row=rows.filter({hasText:actions[1].title});
 await a2row.focus();await page.keyboard.press('Enter');await dest.selectOption({value:a2.parent});
 assert.equal(await dest.inputValue(),a2.parent);
 await page.getByRole('button',{name:'保存草稿',exact:true}).press('Enter');await dialog.waitFor({state:'hidden'});
 assert.deepEqual((await read()).planning.content.nodes.find(n=>n.nodeId===a2.nodeId),a2);
 await first.click();await click('删除策略');await dest.selectOption({index:1});await click('改挂并删除策略');
 await dialog.waitFor({state:'hidden'});assert.equal(await groups.count(),1);assert.equal(await rows.count(),4);
 assert.equal(writes(),5);await snap('moved-narrow');
 await click('＋ 策略');await page.getByLabel('策略',{exact:true}).fill('另行复核');await page.getByLabel('首项行动').fill('查漏');
 await click('保存草稿');await wait('另行复核');
 await click('＋ 行动');await page.getByLabel('任务名称',{exact:true}).fill('重复触达核查');await click('保存草稿');
 await dialog.waitFor({state:'hidden'});assert.equal(await rows.count(),6);
 await rows.filter({hasText:'重复触达核查'}).click();await click('移除此行动');await click('确认移除');
 await dialog.waitFor({state:'hidden'});assert.equal(await rows.count(),5);
 assert.ok(await page.evaluate(()=>document.querySelector('.sx-main-area').scrollWidth<=innerWidth));
 const end=await read();assert.equal(end.draftRevision,start.draftRevision+8);assert.ok(end.planning.generated);
 const bottom=rows.last();
 await bottom.click();await dialog.waitFor();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 const scroll=()=>page.locator('.sx-main-area').evaluate(e=>e.scrollTop);
 await bottom.evaluate(e=>e.scrollIntoView({block:'center'}));
 const y=await scroll();assert.ok(y>0);
 await click('继续讨论');await click('查看初稿');await bottom.waitFor();
 assert.equal(await scroll(),y);assert.ok(await bottom.evaluate(e=>document.activeElement===e));
 // Drop only the HTTP response after a real commit. Recovery must be read-only.
 await page.route(endpoint,async route=>{await route.fetch();await route.abort('failed')});
 await bottom.click();await page.getByLabel('任务名称',{exact:true}).fill('核查遗漏');
 await click('保存草稿');await wait('回执待核对');await wait('请核对最新草稿。不会自动重发，编辑框中未保存的修改不会恢复。');await snap('receipt-narrow');
 await page.unroute(endpoint);
 await click('核对进度');await wait('核查遗漏');
 assert.equal(writes(),9);
 assert.equal((await read()).draftRevision,end.draftRevision+1);
 await page.reload();await wait('稍后提交');assert.equal(await rows.count(),5);await snap('restored-narrow');
 await page.setViewportSize({width:1440,height:900});await snap('edited');
}

async function historyJourney({page,more,patch,send,click,wait,snap,seen,postAssistant,reply}){
 const rows=page.locator('.gr-action'),dialog=page.getByRole('dialog');
 const ref=await page.request.post(new URL('/api/gsa/drafts',page.url()).href,{headers:{Origin:new URL(page.url()).origin,'X-Aurora-Request':'1'},
  data:{action:'locate',draftId:new URL(page.url()).searchParams.get('draft')}});
 const {conversation}=await ref.json(),read=()=>postAssistant('view',{conversation});
 const start=await read(),original=start.draftRevision;
 const [,,a1,a2]=start.planning.content.nodes;
 const versions=()=>page.getByRole('button',{name:/^版本 /});
 const select=async n=>{await versions().click();await dialog.getByRole('button',{name:new RegExp('^V'+n+' ')}).click()};
 const restore=async()=>{await click('恢复为新版本');await dialog.waitFor({state:'hidden'});await rows.first().waitFor()};
 await rows.nth(1).click();await page.getByLabel('负责人',{exact:true}).fill('李经理');await snap('owner');
 await click('保存草稿');await wait('李经理');
 await click('继续讨论');await more.fill('留待我发送');
 assert.ok(await versions().isDisabled());await snap('held');await more.fill('');
 reply('核查已追加，负责人保持原样。');patch({add:{kind:'action',title:'重复触达核查',parent:a2.parent}});
 const other=await page.context().newPage();
 other.setDefaultTimeout(6000);
 await other.goto(page.url());await other.locator('.gr-action').nth(1).click();
 await other.getByLabel('负责人',{exact:true}).fill('旧窗负责人');
 let release;
 const endpoint='**/api/assistant/review',held=new Promise(r=>{release=r});
 await other.route(endpoint,async r=>{await held;await r.continue()});
 const submitting=other.waitForRequest(endpoint);
 await other.getByRole('button',{name:'保存草稿'}).click();await submitting;
 try{await send('增加一项重复触达核查');await wait('核查已追加，负责人保持原样。');}
 finally{release()}
 await other.getByText('另一窗口已更新。你的修改已另存为副本。',{exact:true}).waitFor();
 await other.getByRole('button',{name:/^版本 /}).click();
 await other.getByRole('button',{name:/旧窗口副本/}).first().click();
 const copy=other.getByRole('dialog');
 await copy.getByText(/旧窗负责人/).first().waitFor();
 assert.ok((await copy.innerText()).includes('重复触达核查'));await other.close();
 const added=await read();
 assert.equal(added.planning.content.nodes[3].assignee,'李经理');assert.equal(added.planning.content.nodes.length,start.planning.content.nodes.length+1);
 assert.equal(added.planning.content.nodes.at(-1).title,'重复触达核查');
 assert.ok(!seen.join('').includes('留待我发送'));
 reply('请核对要改回的负责人。');patch({edit:{nodeId:a2.nodeId,assignee:'运营'}});
 await send('把刚才那项改回运营');await wait('仅改 A2 负责人');await wait('建议待本人选择');await snap('rewrite');
 assert.equal((await read()).planning.content.nodes[3].assignee,'李经理');
 await click('仅改 A2 负责人');await wait('已按你的选择修改。');
 const applied=await read();assert.equal(applied.planning.content.nodes[3].assignee,'运营');
 reply('请选定一项。');patch({choices:[a1,a2].map(n=>({nodeId:n.nodeId,assignee:'店长'}))});
 await page.setViewportSize({width:390,height:844});
 await send('把那一项交给店长');await wait('你想改哪一项？');
 await snap('ambiguity');
 await click('保留原值');await wait('已保留原值。');
 assert.deepEqual((await read()).planning.content,applied.planning.content);
 const calls=seen.length;
 await select(original+1);await dialog.getByText(/李经理/).first().waitFor();await snap('version-narrow');
 await dialog.locator('summary').click();await snap('version-expanded');await click('取消');await dialog.waitFor({state:'hidden'});
 await page.setViewportSize({width:1440,height:900});
 await select(original+1);await snap('version');await restore();
 assert.equal(await rows.count(),4);await wait('李经理');await snap('recovered');
 await page.reload();await wait('李经理');
 await versions().click();await snap('history');
 await dialog.getByRole('button',{name:new RegExp('^V'+original+' ')}).click();await restore();
 assert.deepEqual((await read()).planning.content,start.planning.content);
 assert.equal(seen.length,calls);
}

async function scheduleJourney({page,click,wait,snap,postAssistant}){
 const rows=page.locator('.gr-action'),dialog=page.getByRole('dialog');
 const ref=await page.request.post(new URL('/api/gsa/drafts',page.url()).href,{headers:{Origin:new URL(page.url()).origin,'X-Aurora-Request':'1'},
  data:{action:'locate',draftId:new URL(page.url()).searchParams.get('draft')}});
 const {conversation}=await ref.json(),read=()=>postAssistant('view',{conversation});
 const start=await read(),nodes=start.planning.content.nodes;
 assert.equal(nodes.filter(n=>n.day).length,2);assert.equal(nodes[5].condition,'审批与试点后');assert.equal(nodes[6].condition,'次月快照可用后核对 A3');
 const field=name=>dialog.getByLabel(name,{exact:true});
 await rows.nth(1).click();await field('拟交给（可稍后指定）').fill('李经理');
 await field('我的日历安排').fill('2020-01-01');await field('任务截止日').fill('2020-01-02');
 for(const date of ['我的日历安排','任务截止日'])assert.equal(await field(date).evaluate(el=>el.validity.rangeUnderflow),true);
 await click('保存草稿');assert.equal((await read()).draftRevision,start.draftRevision);
 const year=new Date().getFullYear()+1,day=year+'-03-01',due=year+'-03-04';
 await field('我的日历安排').fill(day);await field('任务截止日').fill(due);await snap('work-dates');
 await dialog.getByText(/开始条件与前提/).click();await dialog.getByRole('checkbox',{name:/A1 ·/}).check();
 await dialog.locator('summary').last().click();await field('提交时').selectOption('task');
 await click('保存草稿');await wait('请补齐工作要求、交付要求和验收方法。');await snap('work-missing');
 await field('验收方法').fill('四组完整，保留 20% 对照');await snap('work-brief');
 await click('保存草稿');await dialog.waitFor({state:'hidden'});
 await page.reload();await rows.nth(1).waitFor();
 const saved=(await read()).planning.content.nodes[3];
 assert.equal(saved.scope,'task');assert.equal(saved.day,day);assert.equal(saved.due,due);
 assert.equal(saved.recipient,'李经理');assert.equal(saved.assignee,nodes[3].assignee);
 assert.deepEqual(saved.dependencies,[nodes[2].nodeId]);await snap('work-review');
 await click('查看影响');await wait('提交影响');
 const impact=page.locator('.gi-impact');
 assert.match(await impact.innerText(),/随任务保存/);assert.match(await impact.innerText(),/仅保留个人稿/);
 assert.ok((await impact.innerText()).includes(due));await snap('impact-full');
 await page.setViewportSize({width:390,height:844});await snap('impact-narrow');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390&&document.querySelector('.gs-wrap').scrollWidth<=390));
 await click('放弃草稿');await snap('impact-cancel');
 const peer=await page.context().newPage();
 await peer.goto(page.url());
 await peer.getByRole('button',{name:'继续讨论'}).click();
 const unsent=peer.getByPlaceholder('继续补充…');
 await unsent.fill('另一窗口正在输入，不能放弃');
 await click('确认放弃');await wait('另一窗口正在编辑，请先处理那里的内容。');await snap('impact-blocked');
 assert.equal(await unsent.inputValue(),'另一窗口正在输入，不能放弃');
 assert.equal((await read()).draftRevision,start.draftRevision+1);
 await peer.close();await click('取消');
 await click('稍后提交');await page.locator('.gs-recent button').first().click();await wait('稍后提交');
 assert.equal(await impact.count(),0);await rows.nth(2).click();
 assert.equal(await field('我的日历安排').inputValue(),'');
 await dialog.locator('summary').first().click();await field('待核条件').scrollIntoViewIfNeeded();
 assert.equal(await field('待核条件').inputValue(),'审批与试点后');
 assert.equal(await field('提交时').inputValue(),'private');await snap('work-conditions');
 await click('取消');await page.getByRole('button',{name:/^版本 /}).click();
 await dialog.getByRole('button',{name:new RegExp('^V'+start.draftRevision+' ')}).click();
 await dialog.getByText(day,{exact:false}).first().waitFor();
 assert.ok((await dialog.innerText()).includes(day));await snap('work-restore');
 await click('恢复为新版本');await dialog.waitFor({state:'hidden'});
 assert.deepEqual((await read()).planning.content,start.planning.content);
 await page.setViewportSize({width:1440,height:900});
}
