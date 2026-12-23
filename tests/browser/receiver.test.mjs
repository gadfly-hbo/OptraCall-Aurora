import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mailHost} from './mail-host.mjs';

// A17 replaces the former helper onboarding and quota paths. Even a stale
// same-origin tab with the correct workspace cannot rearm the receiver.
test('A01/A17 local task bookmarks survive, receiver enrollment and wake are gone',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'dispatch-retired-'));
 const host=await mailHost(dir);
 let browser;
 t.after(async()=>{try{await browser?.close();}finally{await host.close();rmSync(dir,{recursive:true,force:true});}});
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({executablePath});
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 const {workspace}=await (await page.request.get(host.origin+'/api/workspace')).json();
 const before=await page.request.post(host.origin+'/api/tasks',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
  data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),name:'核对原任务',initialBrief:{body:'交付准确版本',references:[],providedBy:''}}});
 assert.equal(before.status(),201);
 const {item}=await before.json();
 const path='/api/tasks/'+item.id+'/collaboration';
 const post=async(action,data)=>{
  const r=await page.request.post(host.origin+path+'/'+action,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),...data}});
  assert.ok(r.ok(),await r.text());return r.json();
 };
 const {handoff}=await post('prepare',{expectedRevision:item.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,
  kind:'initial',predecessorId:null,recipient:'协作者',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 const prepared=await (await page.request.get(host.origin+path)).json();
 await post('facts',{expectedRevision:prepared.item.revision,expectedCollaborationRevision:prepared.revision,
  handoffId:handoff.id,kind:'sent',evidence:'合成的历史转交',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 const original=await (await page.request.get(host.origin+path)).json(),requests=[];
 page.on('request',r=>{if(r.method()!=='GET'&&/\/api\/(?:market|agent-mail|my-devices)/.test(r.url()))requests.push(r.url());});
 await page.goto(host.origin+'/tasks?tab=market');
 const tab=page.locator('.task-center-tabs button.active');
 await tab.filter({hasText:/外部协作\s*1$/}).waitFor();
 assert.match(await tab.innerText(),/外部协作\s*1/);
 await page.locator('.task-table').getByText('核对原任务',{exact:true}).waitFor();
 assert.equal(await page.getByText('任务市场',{exact:false}).count(),0);
 await page.getByRole('searchbox',{name:'搜索任务'}).fill('核对');
 assert.deepEqual(requests,[]);
 for(const width of [1440,1024,390]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 await page.setViewportSize({width:1440,height:940});
 await page.clock.install();
 await page.goto(host.origin+'/tasks/'+item.id+'?tab=dispatch');
 await page.getByRole('button',{name:'查看交接版'}).first().waitFor();
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.clock.fastForward(60000);
 await page.getByRole('button',{name:'查看待处理事项'}).click();
 await page.clock.fastForward(60000);
 await page.keyboard.press('Escape');
 await page.goto(host.origin+'/settings#mail-collaborators');
 await page.getByText('我的邮箱',{exact:true}).first().waitFor();
 await page.getByText('联系人',{exact:true}).first().waitFor();
 await page.clock.fastForward(60000);
 assert.deepEqual(requests,[]);
 assert.doesNotMatch(await page.locator('.ol-body').innerText(),/Agent Mail|交给 Agent|更多方式|任务市场|自主接单/);
 const results=await page.evaluate(async workspaceId=>{
  const statuses=[];
  for(const [url,action] of [['agent-mail/native','bind'],['agent-mail/device','enable'],['agent-mail/native','view'],['market','check']]){
   const r=await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},
    body:JSON.stringify({workspaceId,action,operationId:crypto.randomUUID()})});
   statuses.push(r.status);
  }
  return statuses;
 },workspace.id);
 assert.deepEqual(results,[410,410,410,410]);
 assert.deepEqual(await (await page.request.get(host.origin+path)).json(),original);
});
