import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,realpathSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {chromium} from 'playwright';
import {buildPackage} from '../../scripts/package-workbuddy.mjs';

// Use package bytes for the setup HTTP endpoint, connector, UI and all writes.
// Only capture the OS browser-open request and simulate the Apps parent.
test('WB2-A package setup, handshake, three independent starts, backup and reconnect in an Apps frame',{timeout:90000},async t=>{
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb2-ui-')));
 mkdirSync(join(home,'.workbuddy'));
 const source=process.env.WB2_PACKAGE||join(home,'包');
 const output=process.env.WB2_SHOTS;
 const env={HOME:home,TMPDIR:home,PATH:'/usr/bin:/bin'};
 const browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const page=await browser.newPage({viewport:{width:819,height:772}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(12000);
 const shot=async name=>{if(output)await page.screenshot({path:join(output,name+'.png')})};
 let setup,child;
 t.after(async()=>{
  child?.stdin.end();setup?.kill();
  await browser.close();rmSync(home,{recursive:true,force:true});
 });
 if(!process.env.WB2_PACKAGE)await buildPackage(source,process.env.AURORA_TEST_PACKAGE_NODE);
 const capture=`import cp from 'node:child_process';import {syncBuiltinESMExports} from 'node:module';
 const original=cp.execFile;
 cp.execFile=(program,args,...rest)=>program==='/usr/bin/open'?console.log(args[0]):original(program,args,...rest);
 syncBuiltinESMExports();`;
 setup=spawn(join(source,'node'),['--no-warnings','--import','data:text/javascript,'+encodeURIComponent(capture),join(source,'dist/server/workbuddy.mjs'),'--setup'],{env,cwd:home});
 const url=(await createInterface({input:setup.stdout})[Symbol.asyncIterator]().next()).value;
 await page.goto(url);
 const button=(p,name)=>p.getByRole('button',{name,exact:true});
 const wait=(p,text)=>p.getByText(text,{exact:true}).first().waitFor();
 await wait(page,'为 WorkBuddy 添加 Aurora');
 await shot('install');
 const brand=page.locator('.setup .product-brand');
 assert.equal(await brand.count(),1);
 assert.equal(await brand.locator('strong').textContent(),'OptraCall Aurora');
 assert.equal(await brand.locator('small').textContent(),'持续做出更好的决策');
 const identity=await brand.innerHTML();
 await button(page,'安装并连接 WorkBuddy').click();
 await wait(page,'等待连接');
 await page.getByText(/已安装配套技能/).waitFor();
 const config=JSON.parse(await page.locator('textarea').inputValue()).mcpServers.aurora_personal;
 await page.locator('#merge').check();
 const append=await page.locator('textarea').inputValue();
 const merged=JSON.parse('{"aurora":{"original":true}'+append+'}');
 assert.equal(merged.aurora.original,true);
 assert.deepEqual(merged.aurora_personal,config);
 await page.locator('#merge').uncheck();
 await page.locator('summary').first().click();await shot('waiting');
 let counter=0,lines;
 const ask=async(method,params={})=>{
  const id=++counter;
  child.stdin.write(JSON.stringify({id,jsonrpc:'2.0',method,params})+'\n');
  const frame=JSON.parse((await lines.next()).value);
  assert.equal(frame.id,id);assert.ok(frame.result);return frame.result;
 };
 async function start(){
  child=spawn(config.command,config.args,{cwd:home,env});
  lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  await ask('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'Apps test',version:'1'},capabilities:{extensions:{'io.modelcontextprotocol/ui':{}}}});
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  await ask('tools/list');
 }
 const stop=async()=>{const exited=once(child,'exit');child.stdin.end();assert.equal((await exited)[0],0);child=undefined};
 await start();
 await page.locator('summary').first().click();
 await button(page,'检查连接').click();
 await wait(page,'已连接');await shot('connected');
 await page.exposeFunction('requestTool',params=>ask('tools/call',params));
 async function panel(incompatible=false){
  const result=await ask('tools/call',{name:'aurora_panel',arguments:{}});
  const resource=await ask('resources/read',{uri:'ui://aurora/personal.html'});
  await page.goto('about:blank');
  await page.evaluate(({html,result,incompatible})=>{
   const frame=document.createElement('iframe');
   frame.style.cssText='width:100%;height:100vh;border:none;display:block';
   document.body.style.margin='0';
   window.commands=[];
   addEventListener('message',async e=>{
    if(e.source!==frame.contentWindow)return;
    const {id,method,params}=e.data;
    if(method==='ui/notifications/initialized'){
     e.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:result},'*');
    }else if(id){
     if(method==='tools/call')window.commands.push(params.arguments.action);
     const reply=method==='tools/call'?await window.requestTool(params):{protocolVersion:incompatible?'unsupported':params.protocolVersion};
     incompatible=false;
     e.source.postMessage({jsonrpc:'2.0',id,result:reply},'*');
    }
   });
   frame.srcdoc=html;document.body.append(frame);
  },{html:resource.contents[0].text,result,incompatible});
  return page.frameLocator('iframe');
 }
 let f=await panel(true);
 await wait(f,'面板版本不兼容');await shot('unsupported');
 assert.deepEqual(await page.evaluate(()=>window.commands),[]);
 await button(f,'重新连接').click();
 await wait(f,'在 WorkBuddy 里使用 Aurora');await shot('first');
 await button(f,'进入任务').click();await f.locator('dialog').waitFor({state:'hidden'});
 await shot('empty');
 assert.equal(await f.locator('header .product-brand').innerHTML(),identity);
 assert.equal(await f.locator('header svg.logo').count(),0);
 for(const [tab,name] of [['任务','预约看店'],['Case','南京开店'],['知识','进店口径']]){
  await button(f,tab).click();
  if(tab==='任务'){
   const quick=f.getByPlaceholder('记一件事');
   await f.locator('#panel:not([inert]) #quick').waitFor();
   await quick.fill(name);
   await quick.dispatchEvent('keydown',{key:'Enter',isComposing:true});
   assert.equal(await f.locator('.item').count(),0);
   await quick.evaluate(input=>{
    for(let i=0;i<2;i++)input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
   });
   await wait(f,'已创建。');
   assert.equal(await f.locator('.item').count(),1);
   await button(f,'筛选').click();await f.locator('dialog').getByRole('button',{name:'关注',exact:true}).click();
   await wait(f,'没有匹配的记录');await button(f,'关注 ×').click();
  }else{
  await f.locator('#new').click();await f.locator('#name').fill(name);
  if(tab==='知识')await f.locator('#note').fill('分别统计进店和路过');
  await button(f,tab==='知识'?'保存为草稿':'创建').click();
  }
  await f.locator('.item').first().waitFor();await f.locator('.item').first().click();
  await wait(f,name);await shot('record-'+tab);
 }
 await wait(f,'分别统计进店和路过');
 await button(f,'更多').click();await button(f,'本机数据').click();await button(f,'创建本机备份').click();
 await f.getByText(/本机备份已创建/).waitFor();
 await button(f,'更多').click();await button(f,'本机数据').click();await button(f,'选择备份恢复').click();
 await button(f,'预览影响').click();await wait(f,'恢复前核对');await shot('preview');
 await button(f,'确认替换').click();await f.getByText(/已恢复，原状已备份/).waitFor();
 await stop();await start();f=await panel();
 await wait(f,'预约看店');await button(f,'Case').click();await wait(f,'南京开店');
 await button(f,'知识').click();await f.locator('.item').click();await wait(f,'分别统计进店和路过');
 await page.setViewportSize({width:390,height:700});await shot('reopened');
 await button(f,'← 返回列表').click();await f.locator('#new').click();await f.locator('#name').fill('未提交的输入');
 await f.locator('#note').fill('新连接不能接受旧表单');
 await stop();await start();
 await button(f,'保存为草稿').click();await f.getByText(/面板已过期/).waitFor();
 assert.equal(await f.locator('#note').inputValue(),'新连接不能接受旧表单');await shot('stale');
 await stop();assert.deepEqual(errors,[]);
});
