import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

test('T04 discussion through the unified Pi adapter, read-only generation, recovery, Case and standalone task',async t=>{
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
 const evidence=process.env.AURORA_T04_EVIDENCE;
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
  const action={title:'筛选门店',due:'',assignee:'自做',brief:'按历史覆盖范围筛选'};
  patch({outline:{goal:'老客户召回试点',strategies:[{title:'小范围验证',actions:[action,{...action,title:'整理名单',assignee:'运营',brief:'按获准范围分组'}]}]},questions:['试点门店待定']});
  await click('授权本讨论并发送');await wait(answer);await done();
  assert.deepEqual(await count(),[0,0]);assert.equal(events.filter(x=>x==='/api/assistant/send').length,1);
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
  await generate.click();await wait('稍后提交');assert.deepEqual(await count(),[0,0]);
  await snap('preview');const before=seen.length;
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
  await click('首页');patch({single:{title:'联系李经理',due:'2027-01-02'}});answer='可作为独立任务。';
  await input.fill('明天联系李经理');await input.press('Enter');await wait(answer);await done();
  await click('核对任务与日期');await snap('single');assert.deepEqual(await count(),[0,0]);
  await click('确认新建独立任务');await wait('返回列表');
  const tasks=(await result('tasks')).tasks;assert.equal(tasks.length,1);
  assert.equal(tasks[0].item.caseId,null);assert.equal(tasks[0].item.dueDate,'2027-01-02');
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
  await input.fill('回访还缺哪些步骤？');await input.press('Enter');await wait('这次讨论属于哪一案？');await done();
  await snap('choices');
  await page.locator('.gs-panel button').filter({hasText:'春季回访'}).click();
  await wait('核对旧口径 · 在办');assert.equal(await more.inputValue(),'回访还缺哪些步骤？');
  assert.deepEqual(await count(),[2,2]);assert.deepEqual(errors,[]);
  // Simulate a busy observation stream, never an unavailable write API.
  await page.route('**/api/personal-link',r=>r.fulfill({status:503}));
  async function revoke(){
   const p=await postAssistant('policy',{});
   await postAssistant('policy-save',{revision:p.revision,change:{type:'revoke'}});
  }
  await revoke();await click('首页');await input.fill('独立讨论年度需求');await input.press('Enter');
  answer='首轮建议已记录';patch({questions:['人数待定']});
  await click('允许本次并发送');await wait(answer);await done();
  const afterFirst=seen.length;
  await more.fill('初步考虑四人');assert.equal(seen.length,afterFirst);
  patch({questions:['时间待定']});answer='已更新人数';
  await click('允许本次并发送');await wait(answer);await done();
  assert.equal(seen.length,afterFirst+2);
  await wait('时间待定');await snap('once');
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
  assert.deepEqual(errors,[]);
  if(evidence)writeFileSync(join(evidence,'events.json'),JSON.stringify({events,runtime:(await result('health')).runtime.commit,time:new Date(),browser:browser.version()},null,2));
 }catch(e){
  console.log('Diagnostic',errors,await page.locator('main').first().innerText().then(s=>s.slice(-480)),events.slice(-12));
  throw e;
 }finally{await context.close()}
});
