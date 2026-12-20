import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

test('W6 read first, scope and opt-in progress stay separate across navigation',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'aurora-pia-'))),path=join(dir,'ref'),seen=[];
 writeFileSync(path,randomUUID(),{mode:0o600});

 let hold,queue=[],answer='已按要求整理。';
 const provider=createServer(async(req,res)=>{
  const parts=[];for await(const p of req)parts.push(p);
  seen.push(Buffer.concat(parts).toString());
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  if(hold)await hold;
  const calls=queue.splice(0,1);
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
 const page=await browser.newPage({viewport:{width:1440,height:940}});page.setDefaultTimeout(5000);
 const {workspace,actor}=await (await page.request.get(host.origin+'/api/management')).json();
 const post=async(path,data)=>{
  const r=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:workspace.id,operationId:randomUUID(),...data}});
  assert(r.ok(),await r.text());return r.json();
 };
 const {provider:providerId,route}=(await (await page.request.get(host.origin+'/api/workspace/model')).json()).routes[1];
 await post('/api/workspace/model/save',{actorId:actor.id,expectedRevision:0,provider:providerId,model:'sample',route});
 const click=name=>page.getByRole('button',{name,exact:true}).first().click();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const get=async path=>(await page.request.get(host.origin+path)).json();
 const a=(await post('/api/tasks',{name:'南京报价',summary:'门店',owner:{kind:'person',name:'陈可'}})).item,b=(await post('/api/tasks',{name:'杭州反馈',summary:'门店'})).item;
 const hidden=(await post('/api/tasks',{name:'另一个范围',initialBrief:{body:'已准备的任务',references:[],providedBy:''}})).item;
 await page.goto(host.origin+'/mail?folder=drafts&q=门店');
 await page.locator('.mail-thread-item').nth(1).waitFor();
 assert.equal(seen.length,0);
 await click('梳理工作');
 await click('确认范围');
 await page.getByText(answer,{exact:true}).first().waitFor();
 assert.equal(seen.length,1);
 const policy=await postPolicy();
 async function postPolicy(){
  return (await page.request.post(host.origin+'/api/assistant/policy',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,actorId:actor.id,conversation:''}})).json();
 }
 assert(!policy.grant.keys.includes('task:'+hidden.id));
 assert(seen[0].includes('aurora_recommend_action'));
 assert(!seen[0].includes('aurora_prepare_draft'));
 await page.getByLabel('搜索信箱任务').fill('南京');
 await page.getByText(/范围已变化/).first().waitFor();
 assert.equal(await page.getByText(answer,{exact:true}).count(),0);
 await click('回看原范围');
 await page.getByText(answer,{exact:true}).first().waitFor();
 assert.equal(seen.length,1);
 const advise=(task,reason)=>{
  const key='task:'+task;
  queue.push(['aurora_search_sources',{query:key,offset:'0'}],['aurora_recommend_action',{key,action:'brief:2',reason}]);
 };
 advise(a.id,'评审在即，请先更新报价');advise(b.id,'预留反馈时间');
 answer='只办这两件。';
 await page.getByLabel('梳理要求').fill('今天只办两件');await click('追问');
 await page.getByText(answer,{exact:true}).waitFor();
 assert.equal(seen.length,6);
 await page.getByText('评审在即，请先更新报价',{exact:true}).waitFor();
 assert.equal(await page.getByText(/今日安排/).count(),0);
 await click('按这个安排');
 await click('提前');
 await page.getByRole('article').filter({hasText:'预留反馈时间'}).count().then(n=>assert.equal(n,0));
 await page.locator('.dw-row').first().getByText(/杭州/).waitFor();
 assert.match(await page.locator('.dw-row').first().innerText(),/杭州/);
 await click('提前');await page.locator('.dw-row').first().getByText(/南京/).waitFor();await click('继续办理');
 await page.getByRole('heading',{name:'南京报价',summary:'门店',owner:{kind:'person',name:'陈可'}}).last().waitFor();
 const draft=await post('/api/tasks/'+a.id+'/brief/draft',{expectedDraftRevision:0,baseVersion:1,baseTaskRevision:a.revision,
  body:'核对月租 10 万，押金 30 万',references:[],materials:[],reason:'报价变化',providedBy:''});
 await page.reload();await page.getByText('今日安排 0/2').waitFor();
 await post('/api/tasks/'+a.id+'/brief/save',{expectedRevision:a.revision,expectedVersion:1,draftRevision:draft.draft.revision});
 await page.reload();await click('今日安排 1/2');
 await click('继续下一项');
 await page.locator('.mail-envelope').getByText('杭州反馈').waitFor();
 await page.goto(host.origin+'/tasks');
 await click('先说梳理条件');
 await page.getByLabel('梳理要求').fill('只看陈可的任务');await click('开始梳理');
 await page.locator('.task-table tbody tr:only-child').getByText('南京报价').first().waitFor();
 await click('任务看板');
 assert.equal(await page.locator('.task-kanban-card').count(),1);
 await click('恢复原筛选');
 await page.locator('.task-kanban-card').nth(1).waitFor();
 await click('任务列表');
 await page.locator('tr').filter({hasText:'杭州反馈'}).getByText('加入今日',{exact:true}).click();
 await page.getByText('保存说明书 V2 · 已加入').first().waitFor();
 await click('今日安排 1/2');await click('移出今日');
 await page.getByText('今日安排 0/1',{exact:true}).waitFor();
 await page.clock.install();
 await page.setViewportSize({width:390,height:844});
 await page.goto(host.origin+'/mail?folder=drafts');await click('今日安排 0/1');
 await page.getByRole('button',{name:'继续办理'}).waitFor();
 assert(await page.locator('.dw-panel').isVisible());
 await page.clock.fastForward(86400000);
 await page.getByText(/昨日未办 · 杭州/).waitFor();
 assert.equal(await page.locator('.dw-row').count(),0);
 await click('带入今天');await page.getByText('今日安排　0/1 已办理',{exact:true}).waitFor();
 assert.equal(seen.length,6);
 assert.equal((await get('/api/tasks')).tasks.length,3);
 assert.notEqual(a.id,b.id);
 assert.deepEqual(errors,[]);
});

test('W6 multiple v1 reports keep distinct labels, leave the narrow action clear and open the selected feedback',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-rounds-')),app=await mailHost(dir);
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();await app.close();rmSync(dir,{recursive:true,force:true});});
 const page=await browser.newPage({viewport:{width:1440,height:940}});page.setDefaultTimeout(5000);
 const origin=app.origin,click=name=>page.getByRole('button',{name,exact:true}).first().click();
 const {workspace}=await (await page.request.get(origin+'/api/management')).json();
 const {item}=await (await page.request.post(origin+'/api/tasks',{headers:{Origin:origin,'X-Aurora-Request':'1'},
  data:{workspaceId:workspace.id,operationId:randomUUID(),name:'方案核验',initialBrief:{body:'核对两份测算',references:[],providedBy:''}}})).json();
 const titles=['报价凭证','运营测算','渠道明细'];
 for(const title of titles){
  await page.goto(origin+'/tasks/'+item.id+'?tab=delivery');
  await click('＋ 导入已有成果');
  const field=label=>page.getByLabel(label,{exact:true}).first();
  await field('核对依据').selectOption('local:1');
  await field('交付名称').fill(title);
  await field('成果摘要').fill('合成摘要');
  await field('成果正文').fill(title+'正文');
  await click('导入并校验本地材料');await page.getByRole('dialog').waitFor({state:'hidden'});
 }
 await page.goto(origin+'/mail');
 for(const title of titles){
  await click('加入今日');
  await page.locator('.dw-add button').filter({hasText:'传达补充意见'}).filter({hasText:title}).click();
  await page.locator('.dw-add button').nth(1).waitFor({state:'hidden'});
 }
 await click('今日安排 0/3');
 await page.setViewportSize({width:390,height:844});
 const proceed=page.getByRole('button',{name:'继续办理',exact:true});
 await proceed.waitFor();
 assert.equal(await page.locator('.ai-fab').count(),0);
 await proceed.click({trial:true});
 await page.setViewportSize({width:1440,height:940});
 for(const title of titles)assert.equal(await page.locator('.dw-row').filter({hasText:title}).count(),1);
 await page.locator('.dw-row').filter({hasText:titles[0]}).getByRole('button',{name:/查看原任务/}).click();
 await page.locator('.delivery-card:only-of-type').getByText(titles[0],{exact:true}).waitFor();
 assert.equal(await page.locator('.delivery-card').count(),1);
 await page.reload();
 await page.locator('.delivery-card:only-of-type').getByText(titles[0],{exact:true}).waitFor();
});
