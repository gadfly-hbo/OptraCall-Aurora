import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {verifyStandalone} from '../../src/server/standalone-build.ts';
import {sha256} from '../../src/server/build-identity.ts';
import {mkdtempSync,realpathSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {buildPackage} from '../../scripts/package-workbuddy.mjs';
import {installer} from '../../src/server/workbuddy-install.ts';
import {startLocalHost} from '../../src/server/local-host.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {buildIdentity} from '../../scripts/build-identity.mjs';
import {packageSource} from './package-source.mjs';

let prepareSource=source=>buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
if(process.env.AURORA_VERIFY_REUSE==='1'&&!process.env.AURORA_TEST_PACKAGE_NODE){
 const root=mkdtempSync(join(tmpdir(),'link-seed-'));
 after(()=>rmSync(root,{recursive:true,force:true}));
 prepareSource=packageSource(join(root,'package'),prepareSource,()=>{
  const {dirty,buildId}=buildIdentity('workbuddy');
  assert.equal(dirty,false,'shared package requires clean inputs');
  return buildId;
 });
}

async function surfaces(t,conversation=false,intercept,brief,running){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'as1-')));
 const base=join(home,'.aurora-workbuddy-personal'),source=join(home,'package');
 const cleanup=[()=>rmSync(home,{recursive:true,force:true})];
 t.after(async()=>{for(const step of cleanup.reverse())await step()});
 const host=await startLocalHost({running,dataDir:join(home,'work'),port:0,linkDir:join(home,'.aurora-link')});
 cleanup.push(()=>host.close());
 const w=host.workspace.id,r=host.management;
 const ca=r.createCase({workspaceId:w,operationId:randomUUID(),name:'年度设备续约'});
 for(const name of ['复核两家供应商报价','复核仓储设备报价'])r.createTask({workspaceId:w,operationId:randomUUID(),name,caseId:ca.id,
  initialBrief:{body:brief??'统一含税、含安装的报价口径，比较到场总价。',references:[],providedBy:''}});
 r.createTask({workspaceId:w,operationId:randomUUID(),name:'另一案任务'});
 const method={workspaceId:w,id:randomUUID(),operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,
  snapshot:{...emptyKnowledgeSnapshot(),name:'采购报价比较方法',category:'方法知识',summary:'费用分项列出',body:'限制正文'},reason:''};
 await r.knowledge.confirm(method);
 await r.knowledge.confirm({...method,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,reason:'补充安装费',snapshot:{...method.snapshot,summary:'单列安装费用，按含税到场总价比较。'}});
 await prepareSource(source);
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
 const open=()=>ask('tools/call',{name:'aurora_panel',arguments:{},...(conversation?{_meta:{'workbuddy.ai/conversationId':randomUUID()}}:{})});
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
 await buddy.exposeFunction('tool',params=>intercept?.(params)??ask('tools/call',params));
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
 return {home,dir:join(home,"work"),a,b,host,hit,shot,buddy,r,w,ask,open,errors,panel,method,browser,tail:()=>tail};
}
test('S1 packaged connector + real local Host, two browser surfaces', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,ask,open,errors,panel,method,browser,tail}=await surfaces(t);
 await a.goto(host.origin);
 await hit(b,'进入任务');
 await hit(b,'联用本机 Aurora');
 await b.getByText('等待独立端确认',{exact:true}).waitFor();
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
 assert.equal(await b.getByRole('button',{name:'任务列表',exact:true}).count(),1);
 assert.equal(await b.getByRole('button',{name:'切换任务',exact:true}).count(),0);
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
 await hit(b,'知识');
 const query=b.getByPlaceholder('查找获准的方法');
 await query.fill('不存在的知识');
 await b.getByText('无匹配',{exact:true}).waitFor();
 assert.equal(await b.getByRole('button',{name:'当前范围内的引用'}).count(),0);
 await query.fill('报价');
 await shot(buddy,'知识查找');
 await hit(b,'当前范围内的引用');
 await b.getByRole('button',{name:/复核两家供应商报价 · T-/}).click();
 await hit(b,'本单目录');await hit(b,'记录');
 await b.getByText('安装费请单列',{exact:true}).waitFor();
 await hit(b,'本单目录');await hit(b,'说明书');
 await hit(a,'刷新联用');
 await a.getByText('安装费请单列',{exact:true}).waitFor();
 await a.getByText(/采购报价比较方法/).first().waitFor();
 await shot(a,'A2');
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
 // 等 Buddy 收到 V2 缩权再开始下一份草稿，避免把前一次授权切换当作后一次任务移除。
 await b.getByText(/方法或来源已受限/).first().waitFor({timeout:3000});
 await hit(b,'任务列表');
 assert.equal(await b.getByText('另一案任务',{exact:false}).count(),0);
 const filter=b.getByPlaceholder('查找当前范围内的任务');
 await filter.fill('仓储');
 await b.getByText(/复核仓储设备报价/).first().click();
 await hit(b,'任务列表');
 assert.equal(await filter.inputValue(),'仓储');
 await b.getByText(/复核仓储设备报价/).first().click();
 assert.equal(await b.getByText('安装费请单列').count(),0);
 await hit(b,'追加说明');
 await b.locator('textarea:visible').fill('原范围草稿');
 await hit(b,'暂存草稿');
 await b.getByRole('button',{name:'继续草稿',exact:true}).waitFor();
 await hit(a,'调整联用范围');
 await a.getByRole('radio',{name:/指定任务/}).check();
 await hit(a,'保存范围');
 await filter.waitFor();
 assert.equal(await filter.inputValue(),'');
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
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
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
  assert.equal(await b.locator('dialog #error').textContent(),'');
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
  if(n===2){
   await page.goto(url.replace(/\/2$/,'/1'));
   await page.getByText(/这是 V1，已补交 V2/).waitFor();
   assert.equal(await page.getByRole('button',{name:'验收此份交付'}).count(),0);
   await shot(page,'UX2-历史');
   await hit(page,'查看当前 V2');
  }else await page.goto(url);
  await hit(page,'验收此份交付');
  const dialog=page.locator('dialog[open]').last();
  if(n===2)await shot(dialog.page(),'UX2-直接决定');
  await hit(dialog,n===1?'要求补充':'通过并完成');
  if(n===1)await dialog.getByRole('textbox',{name:'验收说明',exact:true}).fill('请核对甲方运费。');
  if(n===1)await shot(page,'S31-decision'+n);
  if(n===1)await hit(dialog,'确认验收结论');
  await dialog.waitFor({state:'hidden'});
  await page.close();
  await hit(b,'管理');await hit(b,'刷新联用');
 }
 await b.getByText(/已通过并完成/).first().waitFor();
 await shot(buddy,'S31-done');
 await hit(b,'去独立端提炼');
 await buddy.waitForFunction(()=>window.requestedLink);
 const original=r.deliveries.list(w,id).deliveries[0].id;
 const review=r.acceptance.view(w,id,original,2).current.id;
 const target=await buddy.evaluate(()=>window.requestedLink);
 assert.equal(new URL(target).origin,host.origin);
 assert.equal(new URL(target).hash,'#linked-task/'+original+'/2/'+review);
 await a.goto('about:blank');await a.goto(target);
 await a.getByText(/已验收交付 V2/).first().waitFor();
 await shot(a,'F21-refine');
 assert.equal(r.deliveries.list(w,id).deliveries.length,2);
 assert.equal(r.get('task',w,id).status,'done');
 assert.deepEqual(errors,[]);
});

test('F14–16 linked mail selection, spam check, handoff and uncertain native reply', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,errors,dir}=await surfaces(t,true);
 const {accounts}=await import('../../src/server/dispatch-accounts.ts');
 const {submission}=await import('../../src/server/dispatch-submission.ts');
 const memory=new Map();
 const {hash}=await import('../../src/server/dispatch-files.ts');
 const book=accounts(r.dispatchDirectory,hash(dir),{
  async add(_,key,v){memory.set(key,v)},async get(_,key){return memory.get(key)},async remove(_,key){memory.delete(key)}
 });
 await book.connect({workspaceId:w,operationId:randomUUID(),expectedRevision:0},'qq',null,
  async()=>({email:'owner@qq.com',identity:'owner@qq.com',read:true,secret:randomUUID()}));
 let sent=0;
 const mail=submission(r,book,{},()=>false,async()=>{sent++;return {state:'accepted'}},(id,to,epoch)=>to===recipient&&!!epoch);
 await a.route('**/api/dispatch/mail/*/*',async route=>{
  const action=route.request().url().split('/').at(-1);
  if(!['preview','confirm','cancel'].includes(action))return route.continue();
  const input=route.request().postDataJSON(),id=route.request().url().split('/').at(-2);
  const result=action==='preview'?await mail.preview(input):action==='confirm'?await mail.confirm({...input,id}):mail.cancel({...input,id});
  await route.fulfill({json:result??{cancelled:true}});
 });
 const task=r.list('task',w).find(x=>x.name==='复核两家供应商报价'),id=task.id,recipient='buddy@agent.example';
 await a.goto(host.origin+'/?view=tasks');
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await a.getByText(task.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByRole('radio',{name:/当前 Case/}).check();
 await a.getByLabel('允许承接与交付').check();
 await a.getByLabel('办理收件地址').fill(recipient);
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await a.getByRole('button',{name:'外发任务'}).waitFor();
 await changeVisibility(b,true);
 await shot(a,'F14-entry');
 await hit(a,'外发任务');
 const recipientChoice=a.getByRole('button',{name:/本机 WorkBuddy/});
 await recipientChoice.waitFor();
 assert.equal(await a.getByLabel('收件人',{exact:true}).inputValue(),'');
 await shot(a,'F14-compose');
 await a.setViewportSize({width:390,height:844});
 await a.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
 await shot(a,'F14-narrow');
 assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await a.setViewportSize({width:1360,height:860});
 const address=a.getByLabel('收件人',{exact:true});
 for(const [target,name] of [['mobile@agent.example','device'],['peer@aurora.example','peer'],['name@example.org','ordinary']]){
  await address.fill(target);await hit(a,'预览邮件');
  const review=a.getByRole('dialog',{name:'邮件预览'});
  await review.waitFor();assert.equal(await review.getByLabel('收件人',{exact:true}).inputValue(),target);
  await shot(a,'F14-'+name);
  await hit(review,'返回修改');await review.waitFor({state:'hidden'});
 }
 assert.equal(sent,0);
 await address.fill('');
 await recipientChoice.click();
 await a.getByRole('button',{name:'确认发送',exact:true}).waitFor();
 await shot(a,'F14-preview');assert.equal(sent,0);
 await hit(a,'确认发送');await a.getByRole('button',{name:'收取回信'}).first().waitFor();
 assert.equal(sent,1);
 await a.getByText('复核仓储设备报价',{exact:true}).first().click();
 await hit(a,'外发任务');
 await a.getByRole('button',{name:'确认发送',exact:true}).waitFor();
 assert.equal(await address.inputValue(),recipient);
 await shot(a,'F14-repeat');
 await a.keyboard.press('Escape');
 assert.equal(sent,1);
 await hit(b,'核对来信');
 const subject=r.dispatchDirectory.sends(w,id)[0].intent.subject;
 await b.getByLabel('发件邮箱').fill('owner@qq.com');await b.getByLabel('收件邮箱').fill(recipient);
 await b.getByLabel('原信主题').fill('Fwd: '+subject);await hit(b,'识别任务');
 await b.getByText(/没有唯一匹配/).waitFor();
 // A foreground recheck observes the sent task underneath an unrelated form.
 await changeVisibility(b,false);
 await b.locator('body:not(.rechecking)').waitFor();
 assert.match(await b.locator('#error').innerText(),/没有唯一匹配/);
 await b.getByLabel('原信主题').fill(subject);
 await b.getByLabel('来源目录').selectOption('spam');await hit(b,'识别任务');
 await shot(buddy,'F15-spam');
 assert.equal(await b.getByRole('button',{name:'承接并办理'}).isDisabled(),true);
 await b.getByLabel(/已通过独立渠道/).check();assert.equal(await b.getByRole('button',{name:'承接并办理'}).isEnabled(),true);
 await buddy.setViewportSize({width:1360,height:860});
 await buddy.waitForFunction(()=>document.querySelector('iframe')?.clientWidth>768);
 await b.locator('#mailList').waitFor();
 await shot(buddy,'F15-ready');
 await buddy.setViewportSize({width:390,height:844});
 await b.getByRole('button',{name:'手工承接'}).waitFor();
 await b.locator('#mailList').waitFor({state:'hidden'});
 await buddy.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
 const takeBox=await b.getByRole('button',{name:'承接并办理'}).boundingBox();
 assert.ok(takeBox&&takeBox.y+takeBox.height<=844&&takeBox.x+takeBox.width<=390);
 await shot(buddy,'F15-narrow');
 await buddy.setViewportSize({width:1360,height:860});
 await b.locator('#mailList').waitFor();await hit(b,'手工承接');
 await hit(b,'提交成果并回复');
 await b.getByLabel('成果正文').fill('甲到场总价 300 元，乙到场总价 330 元，选甲。');
 await b.locator('input[type=file]:visible').setInputFiles({name:'明细.csv',mimeType:'text/csv',buffer:Buffer.from('甲,300')});
 await shot(buddy,'F15-confirm');await hit(b,'确认提交并准备回复');
 await b.getByText('回复原信',{exact:true}).first().waitFor();
 await shot(buddy,'F15-draft');await hit(b,'稍后核对');
 await hit(b,'管理');await hit(b,'刷新联用');
 await b.getByText(/回复结果待核/).first().waitFor();
 assert.equal(await b.getByRole('button',{name:'提交成果并回复'}).count(),0);
 await shot(buddy,'F16-pending');
 await hit(b,'到独立端验收');await buddy.waitForFunction(()=>window.requestedLink);
 const url=await buddy.evaluate(()=>window.requestedLink);
 await a.goto('about:blank');await a.goto(url);await hit(a,'验收此份交付');
 const decision=a.locator('dialog[open]').last();await hit(decision,'要求补充');
 await decision.getByRole('textbox',{name:'验收说明',exact:true}).fill('补充运费。');
 await shot(a,'F16-review');await hit(decision,'确认验收结论');await decision.waitFor({state:'hidden'});
 await hit(b,'管理');await hit(b,'刷新联用');await b.getByText('补充运费。',{exact:true}).waitFor();
 assert.equal(await b.getByRole('button',{name:'提交成果并回复'}).count(),0);
 await shot(buddy,'F16-gap-pending');
 await hit(b,'核对回复');await b.getByLabel('核对依据').fill('核对本轮原信与已发明细一致。');
 await hit(b,'本人核对已发');await b.getByText(/本人已核对发信/).waitFor();
 await b.getByRole('button',{name:'提交成果并回复'}).waitFor();await shot(buddy,'F16-reported');
 assert.equal(r.deliveries.list(w,id).deliveries.length,1);assert.equal(sent,1);assert.deepEqual(errors,[]);
});

test('F17b installed panel retains preview identity and resumes desktop mail', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,dir,errors}=await surfaces(t,true);
 const {accounts}=await import('../../src/server/dispatch-accounts.ts');
 const {hash}=await import('../../src/server/dispatch-files.ts');
 const memory=new Map();
 const book=accounts(r.dispatchDirectory,hash(dir),{
  async add(_,k,v){memory.set(k,v)},async get(_,k){return memory.get(k)},async remove(_,k){memory.delete(k)}
 });
 await book.connect({workspaceId:w,operationId:randomUUID(),expectedRevision:0},'qq',null,
  async()=>({email:'owner@qq.com',identity:'owner@qq.com',read:true,secret:randomUUID()}));
 await buddy.evaluate(()=>addEventListener('message',e=>{if(e.data.method==='ui/open-link')window.reviewLink=e.data.params.url}));
 const task=r.list('task',w).find(x=>x.name==='复核两家供应商报价');
 await a.goto(host.origin+'/?view=tasks');
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await a.getByText(task.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByRole('radio',{name:/指定任务/}).check();
 await a.getByLabel('允许承接与交付').check();
 await a.getByLabel('办理收件地址').fill('buddy@agent.qq.com');
 const grant=a.getByLabel('允许发起邮件外发');
 assert.equal(await grant.isChecked(),false);
 await grant.check();await shot(a,'grant');
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await hit(b,'外发任务');
 await b.locator('#channel').selectOption('owner@qq.com');
 await b.locator('#mailTo').fill('buddy@agent.qq.com');
 await shot(buddy,'relay');
 await hit(b,'到独立端确认');
 await buddy.waitForFunction(()=>window.reviewLink);
 const url=await buddy.evaluate(()=>window.reviewLink);
 assert.equal(new URL(url).origin,host.origin);
 await a.goto(url);
 const review=a.getByRole('dialog',{name:'邮件预览'});
 await review.waitFor();
 assert.match(await review.innerText(),/owner@qq\.com/);
 await shot(a,'desktop');
 await a.goto(host.origin+'/tasks/'+task.id+'#linked-task');
 await review.waitFor({state:'hidden'});
 let confirms=0;
 await a.route('**/api/dispatch/mail/*/confirm',route=>{
  confirms++;
  return route.fulfill({json:{problem:'PREVIEW_EXPIRED'}});
 });
 await a.goto(url);
 await review.waitFor();
 const refreshed=()=>a.waitForResponse(res=>new URL(res.url()).pathname==='/api/dispatch/mail/'+task.id&&res.request().method()==='GET');
 await Promise.all([refreshed(),hit(review,'确认发送')]);
 await a.getByText('预览失效或结果待核，请先核对原记录。').waitFor();
 await review.waitFor({state:'hidden'});
 assert.equal(confirms,1);
 await shot(a,'expired');
 await a.route('**/api/dispatch/mail/*/confirm',route=>{
  confirms++;
  return route.fulfill({json:{operationId:randomUUID(),from:'owner@qq.com',to:'buddy@agent.qq.com',
   subject:'合成回执',at:new Date().toISOString(),state:'accepted',registered:true}});
 });
 await a.goto(url);
 await review.waitFor();
 await Promise.all([refreshed(),hit(review,'确认发送')]);
 await a.getByText('独立端已发送，请在这里查看回信。').waitFor();
 await review.waitFor({state:'hidden'});
 assert.equal(confirms,2);
 assert.equal(r.collaboration.view(w,task.id).handoffs.length,0);
 await hit(b,'关闭');await hit(b,'外发任务');
 await b.locator('#mailTo').fill('buyer@example.org');
 await hit(b,'核对外发内容');await hit(b,'交给 WorkBuddy 确认发送');
 await b.locator('#compose').waitFor();
 await shot(buddy,'native');
 assert.equal(r.collaboration.view(w,task.id).handoffs.length,1);
 assert.deepEqual(errors,[]);
});

test('F08 empty linked case, two tasks in one owner decision, pinned reference, reconnect', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,errors}=await surfaces(t);
 const base=()=>({operationId:randomUUID(),workspaceId:w});
 const g=r.goals.write({...base(),action:'create',name:'控制设备总成本',criterion:'含安装费不超过 10,200 元',purpose:'门店升级',scope:'',period:''}).definition;
 const ca=r.createCase({...base(),name:'二店设备采购',mainGoal:{goalId:g.id,version:g.version}});
 await a.goto(host.origin);
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await hit(a,'Case');await a.getByText(ca.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 const create=a.getByLabel('允许在此 Case 内创建任务');
 assert.equal(await create.isChecked(),false);
 await create.check();await a.getByLabel(/采购报价比较方法/).first().check();
 await shot(a,'授权');
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await b.getByText(g.criterion).waitFor();
 await shot(buddy,'目标');
 await hit(b,'拆解任务');
 await hit(b,'添加一项');
 for(const [i,name] of ['核算落地价','核对交期'].entries()){
  await b.getByLabel('任务名称 '+(i+1)).fill(name);
  await b.getByLabel('任务要求 '+(i+1)).fill(i?'列明交期和施工窗口。':'列出运费、安装费和含税总价。');
 }
 for(const [i,text] of ['列出运费、安装费和含税总价。','列明交期和施工窗口。'].entries()){
  const area=b.getByLabel('任务要求 '+(i+1));
  const toggle=b.locator('dialog details').filter({has:area}).locator('summary').first();
  await toggle.click();assert.ok(await area.isHidden());await toggle.click();
  assert.equal(await area.inputValue(),text);
  await area.fill(text+'核对');await toggle.press('Enter');assert.ok(await area.isHidden());
  await toggle.press('Space');assert.ok(await area.isVisible());assert.equal(await area.inputValue(),text+'核对');
  await area.fill(text);
 }
 await b.getByLabel('引用方法 1').selectOption({index:1});
 await shot(buddy,'计划');
 await hit(b,'前往独立端确认');
 await buddy.waitForFunction(()=>window.requestedLink);
 const url=await buddy.evaluate(()=>window.requestedLink);
 assert.equal(r.list('task',w).filter(x=>x.caseId===ca.id).length,0);
 await a.goto(url);
 await a.getByRole('button',{name:'创建所选项'}).waitFor();
 await shot(a,'本人决定');
 await hit(a,'创建所选项');
 await a.getByText('已全部创建').waitFor();
 await shot(a,'回执');
 await a.reload();
 await a.getByText('已全部创建').waitFor();
 await hit(b,'核对创建结果');
 await b.getByRole('heading',{name:'核算落地价',exact:true}).waitFor();
 await shot(buddy,'双端回读');
 const tasks=r.list('task',w).filter(x=>x.caseId===ca.id);
 assert.equal(tasks.length,2);
 assert.equal(await b.getByRole('heading',{name:'核算落地价'}).count(),1);
 await b.getByText('采购报价比较方法 · V2').first().waitFor();
 await hit(b,'提议修订要求');
 await b.locator('textarea:visible').fill('补充送货时段');
 await hit(b,'提交建议');
 await b.getByText('补充送货时段').waitFor();
 assert.equal(r.briefs.view(w,tasks.find(t=>t.name==='核算落地价').id).current.version,1);
 await shot(buddy,'建议');
 const id=tasks.find(t=>t.name==='核算落地价').id;
 await hit(b,'提议修订要求');
 await b.locator('textarea:visible').fill('请明确税率');
 const d=r.briefs.saveDraft({...base(),id,expectedDraftRevision:0,baseVersion:1,baseTaskRevision:r.get('task',w,id).revision,
  body:'仅核对含税运费。',references:[],reason:'更新要求',providedBy:''});
 r.briefs.save({...base(),id,expectedRevision:d.item.revision,expectedVersion:1,draftRevision:d.draft.revision});
 await hit(b,'提交建议');
 const dialog=b.locator('dialog[open]');
 await dialog.getByText('仅核对含税运费。',{exact:true}).waitFor();
 await dialog.getByText('列出运费、安装费和含税总价。',{exact:true}).waitFor();
 assert.equal(await dialog.locator('textarea').inputValue(),'请明确税率');
 await shot(buddy,'修订比较');
 await hit(b,'提交建议');
 await b.getByText('请明确税率',{exact:true}).waitFor();
 assert.equal(r.briefs.view(w,id).current.version,2);
 r.selfCompletions.write({...base(),taskId:id,expectedRevision:r.get('task',w,id).revision,action:'complete',note:'已核实落地价'});
 await hit(b,'Case');
 await b.getByText('已完成 1 / 2 项任务 · 目标待本人判断',{exact:true}).waitFor();
 assert.equal((await r.goals.detail(w,g.id,g.version)).judgements.length,0);
 await shot(buddy,'任务进度');
 assert.deepEqual(errors,[]);
});

test('F02/F07/F08 desktop invitation and recovery after losing the owner response between rows', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,errors,panel,ask}=await surfaces(t);
 const ca=r.createCase({workspaceId:w,operationId:randomUUID(),name:'核对交期'});
 await a.goto(host.origin);
 await hit(a,'Case');await a.getByText(ca.name,{exact:true}).first().click();
 await hit(a,'管理联用');await hit(a,'邀请 WorkBuddy 联用');
 await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'进入任务');
 // A fresh card queries invitations before it has credentials.
 const fresh=await ask('tools/call',{name:'aurora_panel',arguments:{}});
 const invite=await ask('tools/call',{name:'aurora_personal',arguments:{view:fresh._meta.view,action:'link',body:'{"op":"open"}'}});
 assert.equal(invite._meta.data.invited,true);
 await hit(b,(await b.getByText('响应联用邀请').count())?'响应联用邀请':'联用本机 Aurora');
 await b.getByText("等待独立端确认",{exact:true}).waitFor();
 await hit(a,'管理联用');
 await a.getByLabel('允许在此 Case 内创建任务').check();
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');await hit(b,'拆解任务');await hit(b,'添加一项');
 for(const n of [1,2]){
  await b.getByLabel('任务名称 '+n).fill('核实交期 '+n);
  await b.getByLabel('任务要求 '+n).fill('请确认交付时间');
 }
 await hit(b,'前往独立端确认');
 await buddy.waitForFunction(()=>window.requestedLink);
 await a.goto(await buddy.evaluate(()=>window.requestedLink));
 const fn=r.createTask;
 const stop=t.mock.method(r,'createTask',input=>{
  if(input.name==='核实交期 2')throw Error('STORAGE_UNKNOWN');
  return fn(input);
 });
 let dropped=false;
 await a.route('**/api/personal-link',async route=>{
  if(!dropped&&route.request().postDataJSON().op==='confirmPlan'){
   const response=await route.fetch();
   assert.equal((await response.json()).lines[1].state,'unknown');
   dropped=true;return route.abort();
  }
  return route.continue();
 });
 await hit(a,'创建所选项');await a.getByText('提交结果待核，请先查原计划。').waitFor();
 const listed=()=>r.list('task',w).filter(t=>t.caseId===ca.id);
 assert.equal(listed().length,1);
 const first=listed()[0].id;
 stop.mock.restore();
 await hit(a,'核对创建结果');
 await a.getByText('未创建',{exact:true}).waitFor();
 assert.equal(listed().length,1);
 await shot(a,'只续未办');
 await hit(b,'核对创建结果');await b.getByText('续办未完成项').waitFor();
 await shot(buddy,'中断');
 await hit(a,'仅续办未完成项');await a.getByText('已全部创建').waitFor();
 assert.equal(listed().length,2);
 assert.equal(listed().find(t=>t.name==='核实交期 1').id,first);
 await hit(b,'核对创建结果');await b.getByRole('heading',{name:'核实交期 1'}).waitFor();
 await hit(b,'Case');await b.getByText(/核实交期 2/).first().waitFor();
 await shot(buddy,'恢复');
 assert.notEqual(fresh._meta.view,panel._meta.view);
 assert.deepEqual(errors,[]);
});

test('F08 after Case revision changes only uncreated rows return to the editor', {timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w}=await surfaces(t);
 const ca=r.createCase({workspaceId:w,operationId:randomUUID(),name:'变更核对'});
 await a.goto(host.origin);await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await b.getByText('等待独立端确认',{exact:true}).waitFor();
 await hit(a,'Case');await a.getByText(ca.name,{exact:true}).first().click();await hit(a,'管理联用');
 await a.getByLabel('允许在此 Case 内创建任务').check();
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');await hit(b,'检查结果');
 await hit(b,'拆解任务');await hit(b,'添加一项');
 for(const n of [1,2]){
  await b.getByLabel('任务名称 '+n).fill('采购 '+n);
  await b.getByLabel('任务要求 '+n).fill('核对税价 '+n);
 }
 await hit(b,'前往独立端确认');await buddy.waitForFunction(()=>window.requestedLink);
 await a.goto(await buddy.evaluate(()=>window.requestedLink));
 const fn=r.createTask;
 const fail=t.mock.method(r,'createTask',input=>{
  if(input.name==='采购 2')throw Error('REVISION_CONFLICT');
  return fn(input);
 });
 await hit(a,'创建所选项');await a.getByText('未创建',{exact:true}).waitFor();
 fail.mock.restore();
 r.strategies.write({workspaceId:w,operationId:randomUUID(),caseId:ca.id,expectedCaseRevision:ca.revision,action:'create',name:'新策略'});
 await hit(b,'核对创建结果');
 await b.getByText('采购 2 · 未创建',{exact:true}).waitFor();
 await hit(b,'调整未建项');
 const editor=b.locator('dialog[open]');
 await editor.getByLabel('任务名称 1').waitFor();
 assert.equal(await editor.getByLabel('任务名称 1').inputValue(),'采购 2');
 assert.equal(await editor.getByLabel('任务要求 1').inputValue(),'核对税价 2');
 assert.equal(await editor.getByLabel('任务名称 2').count(),0);
 await shot(buddy,'仅调整未建项');
 await hit(b.locator('dialog[open]'),'取消');
 await editor.waitFor({state:'hidden'});
 await b.getByRole('button',{name:'核对任务计划',exact:true}).waitFor();
 assert.equal(await b.getByText('调整未建项',{exact:true}).count(),0);
 await hit(b,'核对任务计划');
 await editor.getByLabel('任务名称 1').waitFor();
 assert.equal(await editor.getByLabel('任务名称 1').inputValue(),'采购 2');
 await hit(a,'仅续办未完成项');await hit(a,'核对创建结果');
 await a.getByText(/本案已有变化/).waitFor();
 assert.equal(r.list('task',w).filter(t=>t.caseId===ca.id).length,1);
});

test('S42 F11 linked local delivery, precise review, supplement and readback without email or model',{timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,errors,browser}=await surfaces(t);
 const task=r.list('task',w).find(x=>x.name==='复核两家供应商报价'),id=task.id;
 await a.goto(host.origin);
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await hit(a,'任务');await a.getByText(task.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByRole('radio',{name:/指定任务/}).check();
 const local=a.getByLabel('允许提交本机成果与补交');
 assert.equal(await local.isChecked(),false);
 await local.check();
 assert.equal(await a.getByLabel('允许承接与交付').isChecked(),false);
 await shot(a,'授权');
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await hit(b,'本单目录');await hit(b,'成果与验收');
 for(const n of [1,2]){
  if(n===2)await b.getByText('请核对甲方运费。',{exact:true}).first().waitFor();
  await b.getByRole('button',{name:'手工填写'}).waitFor();
  await shot(buddy,'待办'+n);
  await hit(b,'手工填写');
  const report=n===1?'甲方报价 10000 元，低于乙方的 10200 元。':'甲方含运费 10300 元，乙方 10200 元。乙方低 100 元。';
  await b.getByLabel('成果正文').fill(report);
  await b.locator('input[type=file]:visible').setInputFiles({name:'明细.csv',mimeType:'text/csv',buffer:Buffer.from('甲,'+(n===1?'10000':'10300'))});
  await shot(buddy,'送验'+n);
  await hit(b,n===1?'提交验收':'提交补交');
  await b.getByText(/待本人验收/).first().waitFor();
  await hit(b,'查看正文 · V'+n);
  await b.getByText(report,{exact:true}).first().waitFor();
  await hit(b,'关闭');
  await shot(buddy,'回执'+n);
  await hit(b,'去独立端验收');
  await buddy.waitForFunction(()=>window.requestedLink);
  const url=await buddy.evaluate(()=>window.requestedLink);
  await buddy.evaluate(()=>{delete window.requestedLink});
  assert.equal(new URL(url).hash,'#linked-task/'+r.deliveries.list(w,id).deliveries[0].id+'/'+n);
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(5000);
  if(n===2){
   const newer='**/api/tasks/*/deliveries/*/2';
   await page.route(newer,r=>r.fulfill({status:403,json:{problem:'FORBIDDEN'}}));
   const refused=page.waitForResponse(r=>r.url().endsWith('/2')&&r.status()===403);
   await page.goto(url.replace(/\/2$/,'/1'));
   await refused;
   await page.getByText(/历史版本仅供查看/).waitFor();
   assert.equal(await page.getByRole('button',{name:'查看当前 V2'}).count(),0);
   await page.getByRole('button',{name:'查看交付与原件'}).waitFor();
   await shot(page,'UX2-旧版可读新版受限');
   await page.unroute(newer);
   await page.reload();
   await page.getByText(/这是 V1，已补交 V2/).waitFor();
   assert.equal(await page.getByRole('button',{name:'验收此份交付'}).count(),0);
   await shot(page,'UX2-历史');
   await hit(page,'查看当前 V2');
  }else await page.goto(url);
  await hit(page,'验收此份交付');
  const dialog=page.locator('dialog[open]').last();
  await dialog.getByText(report,{exact:true}).waitFor();
  if(n===2)await dialog.getByText('请核对甲方运费。',{exact:true}).waitFor();
  if(n===2)await shot(dialog.page(),'UX2-直接决定');
  await hit(dialog,n===1?'要求补充':'通过并完成');
  if(n===1)await dialog.getByRole('textbox',{name:'验收说明',exact:true}).fill('请核对甲方运费。');
  if(n===1)await shot(page,'验收'+n);
  if(n===1)await hit(dialog,'确认验收结论');
  await dialog.waitFor({state:'hidden'});
  if(n===1){
   await page.getByText('待本机补交 · 无需外发',{exact:true}).waitFor();
   assert.equal(await page.getByText(/待传达|尚无人工传达/).count(),0);
   await shot(page,'已要求补充');
  }
  await page.close();
  await hit(b,'管理');await hit(b,'刷新联用');
 }
 await b.getByText(/已通过并完成/).first().waitFor();
 await b.getByText('回应 V1 补充意见',{exact:true}).waitFor();
 await b.getByText('请核对甲方运费。',{exact:true}).waitFor();
 await shot(buddy,'完成');
 await hit(b,'本单目录');await hit(b,'往来');
 await b.getByText(/本机交付不产生邮件往来/).waitFor();
 assert.equal(r.collaboration.view(w,id).handoffs.length,0);
 assert.equal(r.deliveries.list(w,id).deliveries.length,2);
 assert.equal(r.get('task',w,id).status,'done');
 assert.deepEqual(errors,[]);
});

test('S42 F09 inspect the scope and cancel before granting model access',{timeout:60000},async t=>{
 const {a,b,host,hit,shot,buddy,r,w,errors}=await surfaces(t,true);
 const task=r.list('task',w).find(x=>x.name==='复核两家供应商报价');
 await a.goto(host.origin);
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await hit(a,'任务');await a.getByText(task.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByRole('radio',{name:/指定任务/}).check();
 await a.getByLabel('允许提交本机成果与补交').check();
 await a.getByLabel(/采购报价比较方法/).check();
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await hit(b,'引用方法');await hit(b,'采购报价比较方法 · V2');await hit(b,'引用 V2');
 await hit(b,'交给 WorkBuddy');
 assert.equal(await b.getByRole('checkbox',{name:/采购报价比较方法/}).isChecked(),false);
 await b.getByRole('checkbox',{name:/采购报价比较方法/}).check();
 await b.getByRole('checkbox',{name:/采购报价比较方法/}).uncheck();
 await shot(buddy,'办理范围');
 await hit(b,'取消');
 await hit(b,'手工填写');
 const before='已核对设备含税报价，运输另计。';
 await b.getByLabel('成果正文').fill(before);
 const id=task.id,base=()=>({workspaceId:w,operationId:randomUUID(),id});
 const draft=r.briefs.saveDraft({...base(),expectedDraftRevision:0,baseVersion:1,baseTaskRevision:r.briefs.view(w,id).item.revision,
  body:'新要求，请再核对培训费。',references:[],reason:'调整范围',providedBy:''});
 r.briefs.save({...base(),expectedRevision:draft.item.revision,expectedVersion:1,draftRevision:draft.draft.revision});
 // The background refresh can show V2 behind the still-open V1 form.
 const updated='新要求，请再核对培训费。';
 await b.locator('.s1-pane').getByText(updated,{exact:true}).waitFor();
 const dialog=b.locator('dialog[open]:not([aria-busy])');
 assert.equal(await dialog.getByLabel('成果正文').inputValue(),before);
 await hit(dialog,'提交验收');
 await dialog.getByText('任务已更新 · 核对保留稿',{exact:true}).waitFor();
 await dialog.getByText(updated,{exact:true}).waitFor();
 await shot(buddy,'冲突');
 await hit(b,'稍后核对');
 await hit(b,'管理');await hit(b,'刷新联用');
 await hit(b,'核对保留稿');
 await hit(b,'沿用文字再编辑');
 assert.equal(await b.getByLabel('成果正文').inputValue(),before);
 assert.equal(r.deliveries.list(w,task.id).deliveries.length,0);
 assert.deepEqual(errors,[]);
});

for(const mode of ['immediate','on publish','at reuse','recover at reuse','retire default'])test('S43 F12–13 accepted local outcome, explicit sharing '+mode,{timeout:60000},async t=>{
 const retire=mode==='retire default';
 const immediate=mode==='immediate';
 const later=!immediate&&!retire&&mode!=='on publish',recover=mode==='recover at reuse';
 const {a,b,host,hit,shot,buddy,r,w,errors,method}=await surfaces(t,true);
 const second={...method,id:randomUUID(),operationId:randomUUID(),snapshot:{...method.snapshot,name:'维修分解方法'}};
 if(retire)await r.knowledge.confirm(second);
 const task=r.list('task',w).find(x=>x.name==='复核两家供应商报价');
 await a.goto(host.origin);
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await hit(a,'任务');await a.getByText(task.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByLabel(/采购报价比较方法/).first().check();
 if(retire)await a.getByLabel(/维修分解方法/).first().check();
 await a.getByLabel('允许提交本机成果与补交').check();
 await a.getByLabel('允许在此 Case 内创建任务').check();
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await hit(b,'引用方法');await b.getByText(/采购报价比较方法/).first().click();await hit(b,'引用 V2');
 if(retire){await hit(b,'引用方法');await b.getByText(/维修分解方法/).first().click();await hit(b,'引用 V1')}
 await hit(b,'本单目录');await hit(b,'成果与验收');
 for(const n of [1,2]){
  await hit(b,'手工填写');
  await b.getByLabel('成果正文').fill(n===1?'甲含税到场价 9800。':'甲含税到场价 9800，调试费 300，合计 10100。');
  await b.getByLabel(/本次采纳.*采购报价比较方法/).check();
  await hit(b,n===1?'提交验收':'提交补交');
  await hit(b,'去独立端验收');
  await buddy.waitForFunction(()=>window.requestedLink);
  const url=await buddy.evaluate(()=>{const u=window.requestedLink;delete window.requestedLink;return u});
  await a.goto(url);await a.reload();
  await hit(a,'验收此份交付');
  const dialog=a.locator('dialog[open]').last();
  if(n===2)await shot(dialog.page(),'UX2-直接决定');
  await hit(dialog,n===1?'要求补充':'通过并完成');
  if(n===1)await dialog.getByRole('textbox',{name:'验收说明',exact:true}).fill('补核调试费');
  if(n===1)await hit(dialog,'确认验收结论');await dialog.waitFor({state:'hidden'});
  await a.getByText(n===1?/待本机补交/:/从成果提炼/).first().waitFor();
  await hit(b,'管理');await hit(b,'刷新联用');
 }
 await hit(b,'本单目录');await hit(b,'成果与验收');await b.getByRole('button',{name:'去独立端提炼'}).waitFor();await shot(buddy,'回到来源');
 await hit(b,'去独立端提炼');await buddy.waitForFunction(()=>window.requestedLink);
 await a.goto(await buddy.evaluate(()=>window.requestedLink));await a.reload();
 const d=a.locator('dialog[open]').last();
 await d.getByText('核对原文',{exact:true}).click();
 await d.getByText(/合计 10100/).waitFor();
 const share=d.getByLabel(/允许本案 Buddy/);
 assert.equal(await share.isChecked(),false);
 const input=d.getByLabel(/本次改进/);
 assert.equal(await input.inputValue(),'');
 await input.fill('按含税到场价比较，逐项列明安装费，并加上调试费。');
 await hit(d,'仅留经验');await d.getByText(/仅保留本次经验/).waitFor();
 assert.equal(r.knowledge.version(w,method.id,2).item.currentVersion,2);
 await d.getByLabel('适用范围').fill('设备采购比价');
 await d.getByLabel(/已核对原文/).check();if(!later||recover)await share.check();
 if(retire){
  const target=d.getByRole('combobox'),confirm=d.getByRole('button',{name:/确认发布/});
  assert.match(await target.locator('option:checked').innerText(),/采购报价比较方法/);
  assert.ok(await confirm.isEnabled());
  await changeMethod(a,host,w,method,'retire',2);
  await d.getByText(/原版本已受限/).waitFor({state:'attached',timeout:3000});
  assert.equal(await target.inputValue(),'expired');
  assert.ok(await d.getByLabel(/已核对原文/).isDisabled()&&await share.isDisabled());
  assert.ok(await confirm.isDisabled());
  assert.ok(!await d.getByLabel(/已核对原文/).isChecked()&&!await share.isChecked());
  assert.equal(await input.inputValue(),'按含税到场价比较，逐项列明安装费，并加上调试费。');
  await shot(a,'UX1-提炼失效');
  await target.selectOption({label:'维修分解方法 · V1'});
  assert.ok(await confirm.isDisabled());
  assert.deepEqual(errors,[]);return;
 }
 await shot(a,'提炼');
 let cut=!immediate&&(!later||recover),loss=!immediate&&!later;
 await a.route('**/api/personal-link',async route=>{
  if(loss&&route.request().postDataJSON().op==='reuseMethod'){
   loss=false;await route.fetch();await route.abort();return;
  }
  if(cut&&route.request().postDataJSON().op==='shareMethod'){
   cut=false;if(!recover)await route.fetch();await route.abort();return;
  }
  await route.continue();
 });
 // Sharing advances the grant epoch. The next heartbeat replaces the old menu.
 const priorMenu=mode==='on publish'
  ?await b.getByRole('button',{name:'管理',exact:true}).first().elementHandle():null;
 await hit(d,'确认发布 V3');
 if(later){
  await d.getByText(recover?/授权未完成/:/本案尚未共享/).waitFor();
  await hit(b,'知识');
  await b.getByText(/采购报价比较方法 · V2 · 历史引用/).waitFor();
  assert.doesNotMatch(await b.locator('body').innerText(),/调试费|在新任务复用|V3/);
  await shot(buddy,recover?'授权失败保留历史':'只读历史');
 }else if(!immediate){
 await d.getByText(/授权未完成/).waitFor();await shot(a,'只补授权');
 await d.getByRole('button',{name:/重试授权/}).click();
 await d.getByText(/授权未完成/).waitFor({state:'hidden'});
 }
 await shot(a,recover?'共享未送达':later?'尚未共享':'已发布');
 await hit(d,'在新任务复用');
 await d.getByLabel('任务名称').fill('三店设备比价');
 await d.getByLabel(/新任务要求/).fill('三店设备含税到场价 9300，调试费 200，核对总额。');
 if(later)await d.getByLabel(/允许本案 Buddy/).check();
 await shot(a,recover?'改在复用时授权':later?'另行授权':'新任务');await hit(d,'创建并引用');
 if(later){
  await d.getByText(/任务已创建并引用/).waitFor();
  await hit(d,'完成');
  await d.getByText(/本案 Buddy 已获准使用此版摘要/).waitFor();
  await d.getByText(/联用任务引用 · V3/).waitFor();
  await d.getByText(/联用任务引用 · V3/).click();
  await d.getByRole('button',{name:/三店设备比价.*已引用/}).waitFor();
  assert.doesNotMatch(await d.innerText(),/授权未完成|重试授权/);
  await shot(a,recover?'授权已恢复':'回到原单');
  assert.deepEqual(errors,[]);
  return;
 }
 if(!immediate){
  await d.getByRole('alert').waitFor();
  await a.keyboard.press('Escape');await a.reload();
  await hit(d,'在新任务复用');
 }
 await d.getByText(/任务已创建并引用/).waitFor();
 assert.equal(r.list('task',w).filter(t=>t.name==='三店设备比价').length,1);
 await shot(a,'回查原任务');
 assert.equal(r.knowledge.version(w,method.id,3).item.currentVersion,3);
 if(!immediate){
  assert.ok(priorMenu);
  await priorMenu.waitForElementState('hidden');
  assert.equal(await priorMenu.evaluate(el=>el.isConnected),false);
  await b.locator('#panel:not([inert])').waitFor();
  await hit(b,'管理');await hit(b,'刷新联用');
 }
 await hit(b,'知识');
 await b.locator('#panel:not([inert])').waitFor();
 assert.doesNotMatch(await b.locator('#message').innerText(),/无法核实/);
 await b.getByText(/采购报价比较方法 · V3/).first().waitFor();
 await b.getByText(/采购报价比较方法 · V2 · 历史引用/).waitFor();
 await hit(b,'当前范围内的引用');
 await b.getByText(/三店设备比价.*已引用/).waitFor();
 await shot(buddy,'复用');
 await hit(b,'在新任务复用');
 await b.getByLabel('引用方法 1').waitFor();
 await shot(buddy,'复用计划');
 assert.deepEqual(errors,[]);
});

async function changeMethod(a,host,w,method,action,expectedRevision){
 const resp=await a.request.post(host.origin+'/api/knowledge/'+method.id+'/manage',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:w,operationId:randomUUID(),expectedRevision,expectedVersion:2,baseVersion:2,action,text:'测试变动'}});
  assert.ok(resp.ok(),await resp.text());
}
async function linkedPair(t,intercept,brief){
 const env=await surfaces(t,!!intercept,intercept,brief);
 const {a,b,host,hit,r,w}=env;
 const task=r.list('task',w).find(x=>x.name==='复核两家供应商报价');
 await a.goto(host.origin);
 await hit(b,'进入任务');await hit(b,'联用本机 Aurora');
 await hit(a,'任务');await a.getByText(task.name,{exact:true}).first().click();
 await hit(a,'管理联用');
 await a.getByRole('radio',{name:/指定任务/}).check();
 await a.getByLabel('允许提交本机成果与补交').check();
 await a.getByLabel(/采购报价比较方法/).first().check();
 await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');
 await b.getByText(task.name,{exact:true}).first().waitFor();
 return {...env,task};
}
for(const restart of [false,true])test('UX1 E03–04 visible notes, V1, owner gap, V2, completion without manual reload'+(restart?' after long outage':''),{timeout:60000},async t=>{
 const {a,b,hit,shot,buddy,host,home,w,task,errors}=await linkedPair(t);
 let current=host;
 const prefix=restart?'UX1-restart-':'UX1-';
 const visible=async(p,text)=>p.getByText(text,{exact:true}).first().waitFor({timeout:3000});
 await hit(b,'追加说明');await b.getByLabel('办理说明').fill('请列出运费');await hit(b,'保存说明');
 await visible(a,'请列出运费');
 await hit(a,'追加说明');await a.getByLabel('办理说明').fill('每件 300 元');await hit(a,'保存说明');
 await visible(b,'每件 300 元');
 await hit(b,'本单目录');await hit(b,'成果与验收');
 for(const n of [1,2]){
  if(restart&&n===2){
   const port=Number(new URL(host.origin).port);
   await host.close();
   await b.getByText('请打开独立端',{exact:true}).waitFor();
   // Exceed both original retry windows. Only the Buddy panel may be resumed by hand.
   await new Promise(resolve=>setTimeout(resolve,14000));
   current=await startLocalHost({dataDir:join(home,'work'),port,linkDir:join(home,'.aurora-link')});
   t.after(()=>current.close());
   await hit(b,'重新检查');
   await b.getByText(/需要补交/).first().waitFor();
  }
  const report=n===1?'初交合计 10000 元':'补交合计 10300 元';
  await hit(b,'手工填写');
  await b.getByLabel('成果正文').fill(report);
  await hit(b,n===1?'提交验收':'提交补交');
  const row=a.locator('.sx-row[aria-pressed="true"]');
  await Promise.all([visible(a,report),row.getByText('等你验收',{exact:true}).waitFor({timeout:3000}),
   a.getByRole('button',{name:'验收此份交付',exact:true}).waitFor({timeout:3000})]);
  if(n===2)assert.equal(await a.getByText('初交合计 10000 元',{exact:true}).count(),0);
  await shot(a,prefix+'V'+n);
  await hit(a,'验收此份交付');
  const dialog=a.locator('dialog[open]').last();
  await dialog.getByText(report,{exact:true}).waitFor();
  if(n===2)await shot(dialog.page(),'UX2-直接决定');
  await hit(dialog,n===1?'要求补充':'通过并完成');
  if(n===1)await dialog.getByLabel('验收说明',{exact:true}).fill('请补充甲的运费');
  if(n===1)await hit(dialog,'确认验收结论');await dialog.waitFor({state:'hidden'});
  await b.getByText(n===1?/请补充甲的运费/:/已通过并完成/).first().waitFor({timeout:3000});
  if(n===1)await row.getByText('需要补充',{exact:true}).waitFor({timeout:3000});
  else await row.waitFor({state:'detached',timeout:3000});
  await shot(buddy,prefix+'决定'+n);
 }
 assert.equal(current.management.deliveries.list(w,task.id).deliveries.length,2);
 assert.deepEqual(errors,[]);
});
test('UX1 E02 busy retries only observe, hidden cancels and denial stops',async t=>{
 const {a,b,hit}=await linkedPair(t);
 let status=503,attempts=0;
 const operations=[];
 await a.route('**/api/personal-link',route=>{
  const {op}=route.request().postDataJSON();
  if(op!=='observe'){operations.push(op);return route.continue()}
  attempts++;
  return route.fulfill({status});
 });
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const next=()=>a.waitForResponse(res=>res.url().endsWith('/api/personal-link')&&res.status()===status);
 await changeVisibility(a,true);
 await Promise.all([next(),changeVisibility(a,false)]);
 await next();
 assert.ok(operations.includes('read'));
 const count=operations.length;
 await next();
 await Promise.all([next(),a.evaluate(()=>window.dispatchEvent(new Event('focus')))]);
 await changeVisibility(a,true);
 await wait(2200);
 assert.equal(attempts,4);
 // Explicit focus refreshes once. Another busy response must not repeat lost.
 assert.equal(operations.length,count+1);
 status=403;
 await Promise.all([next(),changeVisibility(a,false)]);
 await wait(2200);
 assert.equal(attempts,5);
 await a.unroute('**/api/personal-link');
 await hit(b,'追加说明');await b.getByLabel('办理说明').fill('订阅中断期间已保存');await hit(b,'保存说明');
 await b.getByText('订阅中断期间已保存',{exact:true}).first().waitFor();
 await changeVisibility(a,true);await changeVisibility(a,false);
 await a.getByText('订阅中断期间已保存',{exact:true}).first().waitFor({timeout:3000});
});
test('UX1 E03 leaving a cached task cancels retries until the task is visible',async t=>{
 const {a,b,hit}=await linkedPair(t);
 await hit(b,'本单目录');await hit(b,'成果与验收');await hit(b,'手工填写');
 await b.getByLabel('成果正文').fill('切回时应读到的原件');await hit(b,'提交验收');
 await a.getByText('切回时应读到的原件',{exact:true}).first().waitFor();
 let probes=0;
 await a.route('**/api/personal-link',route=>{
  if(route.request().postDataJSON().op!=='observe')return route.continue();
  probes++;
  return route.fulfill({status:503});
 });
 await changeVisibility(a,true);
 await Promise.all([a.waitForResponse(res=>res.status()===503),changeVisibility(a,false)]);
 await hit(a,'首页');
 const before=probes;
 await new Promise(resolve=>setTimeout(resolve,2200));
 assert.equal(probes,before);
 await a.unroute('**/api/personal-link');
 await hit(b,'本单目录');await hit(b,'说明书');await hit(b,'追加说明');await b.getByLabel('办理说明').fill('离开时的新说明');
 await hit(b,'保存说明');
 await hit(a,'任务');
 await a.getByText('离开时的新说明',{exact:true}).first().waitFor({timeout:3000});
 await a.getByRole('button',{name:'验收此份交付',exact:true}).waitFor({timeout:3000});
});
test('UX1 E02 recover on restart with scoped task, E01 retire obsolete panel',{timeout:60000},async t=>{
 const {b,home,host,task,open,shot,buddy}=await linkedPair(t);
 await host.close();
 await b.getByText('请打开独立端',{exact:true}).waitFor();
 await shot(buddy,'UX1-离线');
 const next=await startLocalHost({dataDir:join(home,'work'),port:0,linkDir:join(home,'.aurora-link')});
 t.after(()=>next.close());
 await b.getByText(task.name,{exact:true}).first().waitFor({timeout:3000});
 for(let i=0;i<256;i++)await open();
 await b.getByText(/重新调用.*面板/).first().waitFor();
 assert.equal(await b.getByText(task.name,{exact:true}).count(),0);
 await shot(buddy,'UX1-过期');
});
test('UX1 E06/E22 cross-window retirement hides scoped text without losing the owner draft',{timeout:60000},async t=>{
 const {a,b,buddy,host,w,r,hit,method,shot,errors,browser}=await linkedPair(t);
 const n=r.list('task',w).length;
 await hit(b,'引用方法');await b.getByText(/采购报价比较方法/).first().click();await hit(b,'引用 V2');
 await b.getByRole('button',{name:/采购报价比较方法 · V2/}).click();
 const owner=await browser.newPage({viewport:{width:1440,height:900}});
 owner.setDefaultTimeout(5000);
 await owner.goto(host.origin);await hit(owner,'知识');
 await owner.getByText('采购报价比较方法',{exact:true}).first().click();
 await hit(owner,'在新任务复用');
 const dialog=owner.locator('dialog[open]').last();
 await dialog.getByRole('combobox').selectOption({index:1});
 await dialog.getByLabel('任务名称').fill('尚未提交的任务');
 await dialog.getByLabel('新任务要求与验收标准').fill('自写要求');
 const change=(action,revision)=>changeMethod(a,host,w,method,action,revision);
 assert.ok(await dialog.getByRole('button',{name:'创建并引用'}).isEnabled());
 await change('retire',2);
 await Promise.all([dialog.getByRole('alert').filter({hasText:/已停用/}).waitFor({timeout:3000}),
  b.getByText(/方法或来源已受限/).first().waitFor({timeout:3000})]);
 assert.equal(await b.getByText(/单列安装费用/).count(),0);
 assert.ok(await dialog.getByRole('button',{name:'创建并引用'}).isDisabled());
 assert.equal(await dialog.getByLabel('任务名称').inputValue(),'尚未提交的任务');
 await shot(owner,'UX1-停用');await shot(buddy,'UX1-历史');
 await change('restore',3);
 await dialog.getByText(/单列安装费用/).waitFor({timeout:3000});
 assert.equal(await dialog.getByLabel('新任务要求与验收标准').inputValue(),'自写要求');
 assert.equal(r.list('task',w).length,n);
 assert.ok(await dialog.getByRole('button',{name:'创建并引用'}).isEnabled());
 await hit(a,'管理联用');await hit(a,'暂停联用');
 await b.getByText('联用已暂停',{exact:true}).waitFor({timeout:3000});
 assert.equal(await b.getByText(/复核两家供应商报价/).count(),0);
 await shot(buddy,'UX1-暂停');assert.deepEqual(errors,[]);
});

test('UX1 E23 app-only denial is not an unknown write and retains manual fallback',async t=>{
 const {b,hit,buddy,shot}=await linkedPair(t,p=>{
  if(p.arguments.action==='link'&&JSON.parse(p.arguments.body).op==='authorizeMail')
   return {isError:true,content:[{type:'text',text:'NEW_CONVERSATION'}]};
 });
 assert.equal(await b.getByRole('button',{name:/停止办理|查看候选/}).count(),0);
 await hit(b,'交给 WorkBuddy');await hit(b,'授权并办理');
 await b.getByText('请改用新会话',{exact:true}).waitFor();
 await shot(buddy,'UX1-会话');await hit(b,'返回');await hit(b,'手工填写');
 assert.ok(await b.getByLabel('成果正文').isVisible());
});
test('UX1 E03 hidden page stops checking and resumes with an unsubmitted draft', {timeout:60000},async t=>{
 let probes=0;
 const {a,b,hit,buddy}=await linkedPair(t,p=>{
  if(p.arguments.action==='link'&&JSON.parse(p.arguments.body).op==='open')probes++;
 });
 await hit(b,'追加说明');await b.getByLabel('办理说明').fill('尚未保存的说明');
 // Simulate the host iframe's visibility event. Headless Chromium does not
 // consistently propagate CDP lifecycle changes to embedded documents.
 const visibility=hidden=>changeVisibility(b,hidden);
 await visibility(true);
 const before=probes;
 await hit(a,'追加说明');await a.getByLabel('办理说明').fill('另一端已确认');
 await hit(a,'保存说明');await a.getByText('另一端已确认',{exact:true}).first().waitFor();
 await new Promise(resolve=>setTimeout(resolve,1500));
 assert.equal(probes,before);
 await visibility(false);
 await b.getByText('另一端已确认',{exact:true}).first().waitFor({timeout:3000});
 assert.equal(await b.getByLabel('办理说明').inputValue(),'尚未保存的说明');
 await hit(b,'保存说明');await b.getByText('另一端已追加说明，请比较后再保存。').waitFor();
 assert.equal(await b.getByLabel('办理说明').inputValue(),'尚未保存的说明');
 assert.equal(await a.getByText('尚未保存的说明',{exact:true}).count(),0);
});

function changeVisibility(b,hidden){
 return b.locator('body').evaluate((_,value)=>{
  Object.defineProperty(document,'hidden',{configurable:true,value});
  document.dispatchEvent(new Event('visibilitychange'));
 },hidden);
}
test('UX1 E03/E06 retain manual text and CSV without adopting unavailable methods',async t=>{
 const {a,b,buddy,host,w,r,hit,method,shot,task}=await linkedPair(t);
 await hit(b,'引用方法');await b.getByText(/采购报价比较方法/).first().click();await hit(b,'引用 V2');
 await hit(b,'手工填写');
 await b.getByLabel('成果正文').fill('手写核对稿');
 await b.getByLabel(/CSV 明细/).fill('名称,合计\n甲,9800');
 await b.getByLabel(/本次采纳/).check();
 await changeMethod(a,host,w,method,'retire',2);
 await b.getByText(/已保留手写内容，请重新核对/).waitFor({timeout:3000});
 assert.equal(await b.getByLabel('成果正文').inputValue(),'手写核对稿');
 assert.equal(await b.getByLabel(/CSV 明细/).inputValue(),'名称,合计\n甲,9800');
 assert.equal(await b.getByLabel(/本次采纳/).count(),0);
 assert.equal(r.deliveries.list(w,task.id).deliveries.length,0);
 await b.getByLabel('成果正文').fill('手写核对稿，已补税额');
 await b.getByLabel(/CSV 明细/).fill('名称,合计\n甲,10100');
 await hit(a,'追加说明');await a.getByLabel('办理说明').fill('请核实税额');
 await hit(a,'保存说明');await a.getByText('请核实税额',{exact:true}).first().waitFor();
 await b.getByText('请核实税额',{exact:true}).first().waitFor({state:'attached',timeout:3000});
 assert.equal(await b.getByLabel('成果正文').inputValue({timeout:1000}),'手写核对稿，已补税额');
 assert.equal(await b.getByLabel(/CSV 明细/).inputValue(),'名称,合计\n甲,10100');
 assert.equal(await b.getByLabel(/本次采纳/).count(),0);
 await shot(buddy,'UX1-手写稿');
 await hit(b,'取消');
 await b.getByText('请核实税额',{exact:true}).first().waitFor();
});
test('UX1 E06 foreground revalidation hides old task and open method dialog until checked',async t=>{
 let hold=false,release,observed;
 const barrier=new Promise(resolve=>release=resolve),started=new Promise(resolve=>observed=resolve);
 const {a,b,hit,buddy,shot,ask,task}=await linkedPair(t,p=>{
  if(hold&&p.arguments.action==='link'&&JSON.parse(p.arguments.body).op==='open'){
   observed();return barrier.then(()=>ask('tools/call',p));
  }
 });
 await hit(b,'引用方法');await b.getByText(/采购报价比较方法/).first().click();await hit(b,'引用 V2');
 await b.getByRole('button',{name:/采购报价比较方法 · V2/}).click();
 const summary=b.getByText(/单列安装费用/).first();
 await summary.waitFor();
 await changeVisibility(b,true);await hit(a,'管理联用');await hit(a,'暂停联用');
 await a.getByRole('button',{name:'恢复联用'}).waitFor();
 hold=true;
 try{
  await changeVisibility(b,false);
  await Promise.race([started,buddy.waitForTimeout(3000).then(()=>{throw Error('missing check')})]);
  assert.ok(!await summary.isVisible());
  assert.ok(!await b.getByText(task.name,{exact:true}).first().isVisible());
  await shot(buddy,'UX1-核权中');
 }finally{hold=false;release()}
 await b.getByText('联用已暂停',{exact:true}).waitFor({timeout:3000});
 assert.equal(await summary.count(),0);
});

test('E24 linked panel observes the original operation and checks editable text without another launch',async t=>{
 const request=randomUUID(),ops=[];
 let state='claimed';
 const body='到场 10 元',sample='项目,费用\n"运费,含税",10\n安装';
 const brief='比较到场成本，4 字以内。';
 const {b,hit,buddy,shot,r,w,task}=await linkedPair(t,p=>{
  if(p.arguments.action!=='link')return;
  const {op,request:id}=JSON.parse(p.arguments.body);
  ops.push(op);
  if(op==='peekRun')return {_meta:{data:{state,request}}};
  if(op==='collectMail'){
   assert.equal(id,request);
   return {_meta:{data:{candidate:{request,source:brief,body,sample}}}};
  }
 },brief);
 await hit(b,'本单目录');await hit(b,'成果与验收');
 await hit(b,'查询原操作');
 const seen=text=>b.getByText(text,{exact:true}).first().waitFor();
 await seen('已发起，尚未确认取材。请勿重复启动。');
 state='executing';
 await seen('已取材，正在等待候选。停止不会撤回已提供的材料。');
 state='candidate';await hit(b.locator('dialog[open]'),'查询原操作');
 await seen('正文 5 / 4 字，多 1 字');
 await seen('CSV 第 3 行有 1 列，表头为 2 列。');
 assert.equal(await b.getByLabel('成果正文').inputValue(),body);
 const csv=b.getByLabel(/CSV 明细/);
 assert.equal(await csv.inputValue(),sample);
 await shot(buddy,'E24-格式');
 await csv.fill('项目,费用\n"上门""安装\n费",10');
 await b.getByLabel('成果正文').fill('到场 10');
 await seen('正文 4 / 4 字');
 assert.equal(await b.getByText(/CSV 第/).count(),0);
 await shot(buddy,'E24-修订');
 await csv.fill('标题,金额\n"未结束,1');
 await seen('请核对 CSV 引号。');
 assert.ok(!ops.some(op=>['authorizeMail','claimRun','submitLocal'].includes(op)));
 assert.equal(r.deliveries.list(w,task.id).deliveries.length,0);
});

for(const [brief,notice] of [
 ['拟一个标题，10 字以内。正文不限字数。','正文 12 字'],
 ['正文限 10 字。','正文 12 / 10 字，多 2 字']
])test('E24 closing a linked run only reopens the original · '+brief,async t=>{
 const request=randomUUID(),ops=[],body='核对正文'.repeat(3);
 let state='idle';
 const {b,hit,buddy,shot}=await linkedPair(t,p=>{
  if(p.arguments.action!=='link')return;
  const {op,request:id}=JSON.parse(p.arguments.body);
  ops.push(op);
  if(op==='peekRun')return {_meta:{data:state==='idle'?{state}:{state,request}}};
  if(op==='authorizeMail'){state='approved';return {_meta:{data:{pending:true,request}}}}
  if(op==='claimRun'){state='claimed';return {_meta:{data:{mark:randomUUID()}}}}
  if(op==='collectMail'){
   assert.equal(id,request);
   return {_meta:{data:{candidate:{request,body,source:brief,sample:''}}}};
  }
 },brief);
 const dialog=b.locator('dialog[open]');
 await hit(b,'交给 WorkBuddy');await hit(b,'授权并办理');await hit(b,'开始办理');
 await dialog.getByText(/已发起，尚未确认/).waitFor();
 if(brief.startsWith('正文')){
  await buddy.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await hit(b,'查询原操作');
 }
 state='candidate';
 await hit(dialog,'查询原操作');
 await dialog.getByText(notice,{exact:true}).waitFor();
 await hit(dialog,'取消');await dialog.waitFor({state:'hidden'});
 await b.getByRole('button',{name:'查看候选',exact:true}).waitFor();
 assert.equal(await b.getByRole('button',{name:'交给 WorkBuddy'}).count(),0);
 await shot(buddy,'E24-联用返回');
 await hit(b,'查看候选');
 assert.equal(await b.getByLabel('成果正文').inputValue(),body);
 assert.deepEqual(ops.filter(op=>['authorizeMail','claimRun','submitLocal'].includes(op)),['authorizeMail','claimRun']);
});

test('E · runtime versions in settings, personal and linked panel, private copy and revocation', {timeout:60000},async t=>{
 const raw=readFileSync('dist/build.json'),meta=JSON.parse(raw);
 verifyStandalone('dist',meta);
 let unavailable=true;
 const intercept=params=>unavailable&&params.arguments.action==='version'?{isError:true,content:[{text:'TIMEOUT'}]}:undefined;
 const {a,b,buddy,host,hit,shot,errors,ask,panel}=await surfaces(t,false,intercept,undefined,{identity:meta.identity,manifest:sha256(raw)});
 // Keep clipboard tests inside these documents, even if the test runner has system permission.
 const fake=()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{async writeText(text){
  if(!window.allowCopy)throw Error('denied');
  window.copied=text;
 }}});
 await a.addInitScript(fake);
 await a.goto(host.origin);
 await hit(b,'进入任务');
 await b.locator('body').evaluate(fake);
 const query=(view,extra={})=>ask('tools/call',{name:'aurora_personal',arguments:{view,action:'version',...extra}});
 const valid=await query(panel._meta.view);
 assert.deepEqual(valid.content,[]);
 assert.match(valid._meta.data.build.id,/^[a-f0-9]{64}$/);
 assert.equal(valid._meta.data.view.peer,'');
 const mixed=await query(panel._meta.view,{body:JSON.stringify({id:'d'.repeat(64),version:'2.1.0-dev.2+gaaaaaaa'})});
 assert.equal(mixed._meta.data.view.status,'待重新加载');
 assert.ok(mixed._meta.data.view.copy.includes('2.1.0-dev.2+gaaaaaaa'));
 assert.equal((await query(panel._meta.view,{body:JSON.stringify({id:'d'.repeat(64),version:'private'})})).isError,true);
 assert.equal((await ask('tools/call',{name:'aurora_personal',arguments:{view:panel._meta.view,action:'version'},_meta:{'workbuddy.ai/conversationId':'other'}})).isError,true);
 assert.equal((await query(randomUUID())).isError,true);
 assert.equal((await query(panel._meta.view,{key:'forged'})).isError,true);
 await buddy.setViewportSize({width:360,height:790});
 await hit(b,'更多');await hit(b,'暗色');await shot(buddy,'E-more');await hit(b,'版本信息');
 await b.getByText('暂时无法读取，请稍后重新打开。',{exact:true}).waitFor();
 assert.ok((await b.locator('dialog').innerText()).includes(valid._meta.data.build.version));
 await shot(buddy,'E-unavailable');
 unavailable=false;
 await hit(b,'返回');await hit(b,'版本信息');
 await b.getByText(valid._meta.data.build.id.slice(0,12),{exact:true}).waitFor();
 const copy=async(p,name,excluded)=>{
  const d=p.locator('dialog[open]');
  await hit(d,'复制版本信息');
  const field=d.locator('textarea[readonly]');
  const text=await field.inputValue();
  assert.ok(text.includes(name));assert.ok(!text.includes(excluded));
  assert.doesNotMatch(text,/复核|采购|年度|空间|127\.0|[a-f0-9]{24}|[/@]|session|conversation/i);
  assert.ok(await field.evaluate(x=>x.selectionEnd-x.selectionStart===x.value.length));
  assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot(p===a?a:buddy,p===a?'E-desktop-denied':'E-buddy-denied');
  await field.evaluate(()=>window.allowCopy=true);
  await hit(d,'复制版本信息');
  await d.getByText('已复制版本信息',{exact:true}).waitFor();
  assert.equal(await d.evaluate(()=>window.copied),text);
  assert.equal(await field.count(),0);
 };
 await copy(b,'Aurora for Buddy','OptraCall-Aurora');
 await shot(buddy,'E-personal');await hit(b,'返回');await hit(b,'亮色');await hit(b,'关闭');
 await buddy.setViewportSize({width:475,height:840});
 await hit(b,'联用本机 Aurora');
 await b.getByText('等待独立端确认',{exact:true}).waitFor();
 await hit(a,'任务');
 await a.getByText('复核两家供应商报价',{exact:true}).first().click();
 await hit(a,'管理联用');await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');await b.getByText('复核两家供应商报价',{exact:true}).first().waitFor();
 await hit(b,'更多');await hit(b,'版本信息');
 await b.locator('dialog').getByText('OptraCall-Aurora · '+meta.identity.version,{exact:true}).waitFor();
 await b.locator('dialog').getByText('已核能力 · 查看授权任务',{exact:true}).waitFor();
 await shot(buddy,'E-linked');
 await hit(a,'空间菜单');
 await a.getByRole('dialog').getByText('设置',{exact:true}).first().click();
 await shot(a,'E-settings');
 await a.getByRole('dialog').getByText('版本信息',{exact:true}).first().click();
 await a.getByText(meta.identity.buildId.slice(0,12),{exact:true}).waitFor();
 await a.locator('dialog').getByText('Aurora for Buddy · '+valid._meta.data.build.version,{exact:true}).waitFor();
 await shot(a,'E-desktop');
 await copy(a,'OptraCall-Aurora','Aurora for Buddy');
 await shot(a,'E-standalone');await a.keyboard.press('Escape');
 await hit(a,'管理联用');await hit(a,'撤销联用');await hit(a,'确认撤销');
 await b.getByText('联用已撤销',{exact:true}).waitFor();
 await hit(b,'更多');await hit(b,'版本信息');
 assert.doesNotMatch(await b.locator('dialog').innerText(),/OptraCall-Aurora/);
 await b.getByText('授权已撤销',{exact:true}).waitFor();
 await shot(buddy,'E-revoked');
 assert.deepEqual(errors,[]);
});

test('E · a cached web UI keeps its own build, with a narrow English recovery path',async t=>{
 const raw=readFileSync('dist/build.json'),meta=JSON.parse(raw);
 verifyStandalone('dist',meta);
 const {buildKey}=await import('../../src/server/build-identity.ts');
 const {buildId,...fields}=meta.identity;
 Object.assign(fields,{commit:'c'.repeat(40),version:'开发构建 · ccccccc',dirty:false,reasons:['branch'],sequence:null,source:'development'});
 const root=realpathSync(mkdtempSync(join(tmpdir(),'e-web-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const host=await startLocalHost({port:0,dataDir:join(root,'work'),running:{identity:{...fields,buildId:buildKey(fields)},manifest:sha256(raw)}});
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 t.after(async()=>{await browser.close();await host.close()});
 const p=await browser.newPage({viewport:{width:1440,height:920},colorScheme:'dark'});
 p.setDefaultTimeout(6000);
 await p.addInitScript(()=>{
  localStorage.setItem('aurora.device',JSON.stringify({language:'en',theme:'system'}));
  Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(Error('denied'))}});
 });
 await p.goto(host.origin);
 await p.locator('button.sx-space').click();
 const dialog=p.locator('dialog[open]');
 await dialog.getByText('Settings',{exact:true}).click();
 await dialog.getByText('Version information',{exact:true}).click();
 await p.setViewportSize({width:360,height:740});
 await dialog.getByText('Reload pending',{exact:true}).waitFor();
 await dialog.getByRole('button',{name:'Copy version information'}).click();
 const copy=await dialog.locator('textarea').inputValue();
 assert.ok(copy.includes(meta.identity.commit.slice(0,7)));
 assert.match(copy,/ccccccc/);
 assert.doesNotMatch(copy,/Buddy|[a-f0-9]{24}/);
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
 if(process.env.S1_SHOTS)await p.screenshot({path:join(process.env.S1_SHOTS,'E-narrow.png')});
 await p.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 await p.setViewportSize({width:1440,height:920});
 for(const code of [503,404]){
  await p.route('**/api/runtime-version',r=>r.fulfill({status:code}));
  await p.locator('button.sx-space').click();
  await dialog.getByText('Settings',{exact:true}).click();
  await dialog.getByText('Version information',{exact:true}).click();
  await dialog.getByText(code===503?'Unable to read version information. Reopen later.':'The service supplied no build information.',{exact:true}).waitFor();
  assert.ok((await dialog.innerText()).includes(meta.identity.commit.slice(0,7)));
  await p.keyboard.press('Escape');await p.unroute('**/api/runtime-version');
 }
});

test('F · reloaded personal panel drops the linked version after disconnection',{timeout:60000},async t=>{
 const raw=readFileSync('dist/build.json'),meta=JSON.parse(raw);
 verifyStandalone('dist',meta);
 const {a,b,host,hit,buddy,errors,shot}=await surfaces(t,false,undefined,undefined,
  {identity:meta.identity,manifest:sha256(raw)});
 await a.goto(host.origin);
 await hit(b,'进入任务');
 await hit(b,'更多');await hit(b,'版本信息');
 const dialog=b.locator('dialog[open]');
 await dialog.getByRole('button',{name:'复制版本信息'}).waitFor();
 assert.doesNotMatch(await dialog.innerText(),/OptraCall-Aurora/);
 const build=await dialog.getByText(/^[a-f0-9]{12}$/).innerText();
 await buddy.locator('iframe').evaluate(frame=>new Promise(resolve=>{
  frame.addEventListener('load',()=>resolve(),{once:true});
  frame.srcdoc=frame.srcdoc;
 }));
 // Welcome was already acknowledged. The same installed panel goes straight to tasks.
 await b.getByRole('button',{name:'联用本机 Aurora',exact:true}).waitFor();
 await hit(b,'更多');await hit(b,'版本信息');
 await dialog.getByText(build,{exact:true}).waitFor();
 await hit(b,'返回');await hit(b,'关闭');
 await hit(b,'联用本机 Aurora');
 await b.getByText('等待独立端确认',{exact:true}).waitFor();
 await hit(a,'任务');
 await a.getByText('复核两家供应商报价',{exact:true}).first().click();
 await hit(a,'管理联用');await hit(a,'确认联用');await hit(a.locator('dialog[open]'),'完成');
 await hit(b,'检查结果');await b.getByText('复核两家供应商报价',{exact:true}).first().waitFor();
 await hit(b,'更多');await hit(b,'版本信息');
 await dialog.getByText('OptraCall-Aurora · '+meta.identity.version,{exact:true}).waitFor();
 await host.close();
 await dialog.waitFor({state:'hidden',timeout:15000});
 await hit(b,'更多');await hit(b,'版本信息');
 await dialog.getByText('连接已断开',{exact:true}).waitFor();
 assert.doesNotMatch(await dialog.innerText(),/OptraCall-Aurora/);
 await shot(buddy,'F-offline');
 assert.deepEqual(errors,[]);
});
