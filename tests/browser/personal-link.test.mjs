import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {buildPackage} from '../../scripts/package-workbuddy.mjs';
import {installer} from '../../src/server/workbuddy-install.ts';
import {startLocalHost} from '../../src/server/local-host.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';

async function surfaces(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'as1-')));
 const base=join(home,'.aurora-workbuddy-personal'),source=join(home,'package');
 const cleanup=[()=>rmSync(home,{recursive:true,force:true})];
 t.after(async()=>{for(const step of cleanup.reverse())await step()});
 const host=await startLocalHost({dataDir:join(home,'work'),port:0,linkDir:join(home,'.aurora-link')});
 cleanup.push(()=>host.close());
 const w=host.workspace.id,r=host.management;
 const ca=r.createCase({workspaceId:w,operationId:randomUUID(),name:'年度设备续约'});
 for(const name of ['复核两家供应商报价','复核仓储设备报价'])r.createTask({workspaceId:w,operationId:randomUUID(),name,caseId:ca.id,
  initialBrief:{body:'统一含税、含安装的报价口径，比较到场总价。',references:[],providedBy:''}});
 r.createTask({workspaceId:w,operationId:randomUUID(),name:'另一案任务'});
 const method={workspaceId:w,id:randomUUID(),operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'采购报价比较方法',category:'方法知识',summary:'费用分项列出',body:'限制正文'},reason:''};
 await r.knowledge.confirm(method);
 await r.knowledge.confirm({...method,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,reason:'补充安装费',snapshot:{...method.snapshot,summary:'单列安装费用，按含税到场总价比较。'}});
 await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
 const setup=await installer(source,base);
 const {command,args}=setup('install').config.mcpServers.aurora_personal;
 const child=spawn(command,args,{cwd:home,env:{HOME:home,PATH:'/usr/bin:/bin'}});
 const input=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const ended=once(child,'exit');
 cleanup.push(async()=>{child.stdin.end();await ended});
 let serial=0,tail=Promise.resolve();
 function ask(method,params={}){
  return tail=tail.then(async()=>{
   const id=++serial;
   child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
   const frame=JSON.parse((await input.next()).value);
   assert.equal(frame.id,id);return frame.result;
  });
 }
 await ask('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{extensions:{'io.modelcontextprotocol/ui':{}}}});
 child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
 const open=()=>ask('tools/call',{name:'aurora_panel',arguments:{}});
 const panel=await open();
 assert.equal(panel._meta.linkVersion,1,'Installed connector supports personal linking');
 const resource=await ask('resources/read',{uri:'ui://aurora/personal.html'});
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 cleanup.push(()=>browser.close());
 const errors=[];
 const a=await browser.newPage({viewport:{width:1440,height:900}});
 const buddy=await browser.newPage({viewport:{width:475,height:840}});
 for(const p of [a,buddy]){p.setDefaultTimeout(5000);p.on('pageerror',err=>errors.push(err.message))}
 const shot=async(p,file)=>{if(process.env.S1_SHOTS)await p.screenshot({path:join(process.env.S1_SHOTS,file+'.png')})};
 await buddy.exposeFunction('tool',params=>ask('tools/call',params));
 await buddy.evaluate(({srcdoc,panel})=>{
  const f=document.createElement('iframe');
  document.body.style.margin='0';f.style.cssText='width:100%;height:100vh;border:none;display:block';
  addEventListener('message',async e=>{
   if(e.source!==f.contentWindow)return;
   const {id,method,params}=e.data;
   if(method==='ui/open-link'){window.requestedLink=params.url;e.source.postMessage({jsonrpc:'2.0',id,result:{}},'*');return}
   if(method==='ui/notifications/initialized')e.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:panel},'*');
   else if(id)e.source.postMessage({jsonrpc:'2.0',id,result:method==='tools/call'?await window.tool(params):{protocolVersion:params.protocolVersion}},'*');
  });
  f.srcdoc=srcdoc;document.body.append(f);
 },{srcdoc:resource.contents[0].text,panel});
 const b=buddy.frameLocator('iframe');
 const hit=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
 return {a,b,host,hit,shot,buddy,r,w,ask,open,errors,panel,method,browser,tail:()=>tail};
}
test('S1 packaged connector + real local Host, two browser surfaces', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,ask,open,errors,panel,method,browser,tail}=await surfaces(t);
 await a.goto(host.origin);
 await hit(b,'进入任务信箱');
 await hit(b,'联用本机 Aurora');
 await hit(a,'Case');
 await a.getByText('年度设备续约',{exact:true}).first().click();
 await hit(a,'空间菜单');
 await a.getByRole('dialog').getByText('设置',{exact:true}).first().click();
 await a.getByRole('dialog').getByText('本机 Agent',{exact:true}).first().click();
 assert.equal(await a.getByRole('radio',{name:/当前 Case/}).isChecked(),true);
 await a.keyboard.press('Escape');
 await a.goto(host.origin);
 await hit(a,'任务');
 await a.getByText('复核两家供应商报价',{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByText('采购报价比较方法',{exact:false}).first().waitFor();
 await a.getByLabel(/采购报价比较方法/).first().check();
 await shot(a,'A1');
 await hit(a,'确认联用');
 await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await b.getByText('复核两家供应商报价',{exact:true}).first().waitFor();
 await hit(b,'追加说明');
 await b.locator('textarea:visible').fill('安装费请单列');
 await hit(b,'保存说明');
 await hit(b,'引用方法');
 await b.getByText(/采购报价比较方法/).first().click();
 await hit(b,'引用 V2');
 await b.getByText('安装费请单列',{exact:true}).waitFor();
 await b.getByRole('button',{name:'采购报价比较方法 · V2',exact:true}).waitFor();
 await shot(buddy,'B1');
 await hit(b,'独立端查看');
 await buddy.waitForFunction(()=>window.requestedLink);
 const deepLink=await buddy.evaluate(()=>window.requestedLink);
 assert.equal(new URL(deepLink).origin,host.origin);
 const destination=await browser.newPage();
 await destination.goto(deepLink);
 await destination.getByRole('button',{name:'管理联用'}).waitFor({timeout:5000});
 await destination.getByText('安装费请单列',{exact:true}).waitFor({timeout:5000});
 await destination.close();
 await hit(b,'知识资产');
 await hit(b,'当前范围内的引用');
 await b.getByRole('button',{name:/复核两家供应商报价 · T-/}).click();
 await hit(b,'记录');
 await b.getByText('安装费请单列',{exact:true}).waitFor();
 await hit(b,'说明书');
 await hit(a,'刷新联用');
 await a.getByText('安装费请单列',{exact:true}).waitFor();
 await a.getByText(/采购报价比较方法/).first().waitFor();
 await shot(a,'A2');
 await hit(b,'切换任务');
 assert.equal(await b.getByText('另一案任务',{exact:false}).count(),0);
 await b.getByText(/复核仓储设备报价/).first().click();
 assert.equal(await b.getByText('安装费请单列').count(),0);
 const model=async(name,args)=>ask('tools/call',{name,arguments:args,_meta:{'workbuddy.ai/conversationId':'synthetic','workbuddy.ai/requestId':'s1'}});
 const usePanel=(view,action)=>ask('tools/call',{name:'aurora_personal',arguments:{view,...action}});
 for(const [name,args] of [
  ['aurora_work',{op:'status'}],['aurora_work',{op:'claim'}],['aurora_work',{op:'record',name:'不得写入'}],
  ['aurora_decision',{scope:'personal',topic:'核价'}],['aurora_panel',{mode:'plan',name:'不得创建',rows:[{name:'不可用',body:'私有'}]}]
 ]){
  const result=await model(name,args);
  assert.ok(result?.content);
  assert.doesNotMatch(JSON.stringify(result),/安装费请单列|复核仓储|采购报价|不得创建|限制正文/);
  if(name==='aurora_panel')assert.equal(result._meta.plan,undefined);
 }
 const blocked=await usePanel(panel._meta.view,{action:'chunk',key:randomUUID(),revision:0,body:'不应进入个人库'});
 assert.equal(blocked.isError,true);
 assert.equal(blocked.content[0].text,'NOT_BOUND');
 const stale=await open();
 assert.equal(r.list('task',w).length,3);
 await r.knowledge.confirm({...method,operationId:randomUUID(),expectedRevision:2,expectedVersion:2,
  baseVersion:2,reason:'更新',snapshot:{...method.snapshot,summary:'新版 V3'}});
 await hit(a,'管理联用');
 await hit(a,'调整联用范围');
 const v2=a.getByLabel(/采购报价比较方法.*V2/),v3=a.getByLabel(/采购报价比较方法.*V3/);
 await v3.check();
 await hit(a,'保存范围');
 await hit(a,'调整联用范围');
 assert.ok(await v2.isChecked()&&await v3.isChecked());
 await v2.uncheck();
 assert.ok(await v3.isChecked(),'取消 V2 不应撤销 V3');
 await hit(a,'保存范围');
 await hit(a,'调整联用范围');
 assert.equal(await v2.count(),0);
 assert.ok(await v3.isChecked());
 await hit(a.locator('dialog[open]'),'取消');
 await hit(b,'追加说明');
 await b.locator('textarea:visible').fill('原范围草稿');
 await hit(b,'暂存草稿');
 await hit(a,'调整联用范围');
 await a.getByRole('radio',{name:/指定任务/}).check();
 await hit(a,'保存范围');
 await b.getByPlaceholder('查找当前范围内的任务').waitFor();
 assert.equal(await b.getByText(/复核仓储设备报价/).count(),0);
 await hit(a,'调整联用范围');
 await a.getByRole('radio',{name:/当前 Case/}).check();
 await hit(a,'保存范围');
 await b.getByText('联用中 · 年度设备续约',{exact:true}).waitFor();
 await b.getByText('复核仓储设备报价',{exact:true}).first().waitFor();
 assert.equal(await b.getByRole('button',{name:'继续草稿'}).count(),0);
 await hit(a,'暂停联用');
 await b.getByText('联用已暂停',{exact:true}).waitFor();
 await shot(buddy,'B2');
 await hit(a,'恢复联用');
 await hit(b,'重新检查');
 await b.getByText('复核仓储设备报价',{exact:true}).first().waitFor();
 await hit(a,'撤销联用');await hit(a,'确认撤销');
 await b.getByText('联用已撤销',{exact:true}).waitFor();
 await hit(b,'查看原个人空间');
 await b.getByText('暂无记录',{exact:true}).first().waitFor();
 const denied=await usePanel(stale._meta.view,{action:'list'});
 assert.equal(denied.content[0].text,'STALE_VIEW');
 await tail();assert.deepEqual(errors,[]);
});

test('F18 linked original, supplement and owner decision on the installed panel', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,errors,browser}=await surfaces(t);
 const recipient='buddy@agent.example';
 const task=r.list('task',w).find(x=>x.name==='复核两家供应商报价'),id=task.id;
 const v=r.collaboration.view(w,id);
 const h=await r.collaboration.prepare({id,workspaceId:w,operationId:randomUUID(),expectedRevision:v.item.revision,expectedCollaborationRevision:v.revision,expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient,visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 await r.collaboration.fact({workspaceId:w,id,handoffId:h.handoff.id,operationId:randomUUID(),expectedRevision:h.item.revision,expectedCollaborationRevision:h.revision,kind:'sent',evidence:'合成样本，人工登记转交',occurredAt:null,materialsProvided:true,rightsDisposition:'',priorStateBasis:''});
 await a.goto(host.origin);
 await hit(b,'进入任务信箱');await hit(b,'联用本机 Aurora');
 await hit(a,'任务');await a.getByText(task.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByRole('radio',{name:/指定任务/}).check();
 await a.getByLabel('允许承接与交付').check();
 await a.getByLabel('办理收件地址').fill(recipient);
 assert.ok((await a.getByLabel('办理收件地址').boundingBox()).width>200);
 await shot(a,'S31-grant');
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await b.getByText(/已匹配原任务/).first().waitFor();
 await shot(buddy,'S31-offer');
 await hit(b,'承接任务');
 for(const n of [1,2]){
  if(n===2)await b.getByText('请核对甲方运费。',{exact:true}).waitFor();
  await b.getByRole('button',{name:n===1?'提交成果':'补交成果',exact:true}).waitFor();
  await shot(buddy,'S31-ready'+n);
  await hit(b,n===1?'提交成果':'补交成果');
  if(n===1){
   const long='甲'.repeat(12000)+'尾款';
   await b.getByLabel('成果正文').fill(long);
   await hit(b,'确认提交');
   await b.getByText(/正文超过/).first().waitFor();
   assert.equal(await b.getByLabel('成果正文').inputValue(),long);
   assert.equal(r.deliveries.list(w,id).deliveries.length,0);
   await shot(buddy,'S31-limit');
  }
  await b.getByLabel('成果正文').fill(n===1?'甲方报价 10000 元，低于乙方的 10200 元。':'甲方含运费 10300 元，乙方 10200 元。乙方低 100 元。');
  await b.locator('input[type=file]:visible').setInputFiles({name:'明细.csv',mimeType:'text/csv',buffer:Buffer.from('甲,'+(n===1?'10000':'10300'))});
  await shot(buddy,'S31-submit'+n);
  await hit(b,'确认提交');
  await b.getByText(/待本人验收/).first().waitFor();
  await shot(buddy,'S31-review'+n);
  await hit(b,'到独立端验收');
  await buddy.waitForFunction(()=>window.requestedLink);
  const url=await buddy.evaluate(()=>window.requestedLink);
  await buddy.evaluate(()=>{delete window.requestedLink});
  assert.equal(new URL(url).origin,host.origin);
  assert.equal(new URL(url).hash,'#linked-task/'+r.deliveries.list(w,id).deliveries[0].id+'/'+n);
  const page=await browser.newPage({viewport:{width:1360,height:860}});
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await hit(page,'验收此份交付');
  const dialog=page.locator('dialog[open]').last();
  await hit(dialog,n===1?'要求补充':'通过并完成');
  if(n===1)await dialog.getByRole('textbox',{name:'验收说明',exact:true}).fill('请核对甲方运费。');
  await shot(page,'S31-decision'+n);
  await hit(dialog,'确认验收结论');
  await dialog.waitFor({state:'hidden'});
  await page.close();
  await hit(b,'刷新联用');
 }
 await b.getByText(/已通过并完成/).first().waitFor();
 await shot(buddy,'S31-done');
 assert.equal(r.deliveries.list(w,id).deliveries.length,2);
 assert.equal(r.get('task',w,id).status,'done');
 assert.deepEqual(errors,[]);
});
