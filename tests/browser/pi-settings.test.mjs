import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,realpathSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

test('PI0 O01 save a Host route and validate explicitly, reopen pending, cancel, retain input on conflict',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'pi-browser-')));
 const path=join(dir,'ref');writeFileSync(path,randomUUID(),{mode:0o600});
 let requests=0;
 const started=Promise.withResolvers();
 const synthetic=createServer((req,res)=>{req.resume();requests++;if(requests===1){started.resolve();return;}
  res.writeHead(401,{'Content-Type':'application/json'});res.end('{"error":{"message":"private message"}}');});
 await new Promise(resolve=>synthetic.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+synthetic.address().port+'/v1';
 Object.assign(process.env,{AURORA_COMPATIBLE_BASE_URL:url,AURORA_COMPATIBLE_MODEL:'demo',AURORA_COMPATIBLE_CREDENTIAL_FILE:path});
 delete process.env.AURORA_OPENAI_CREDENTIAL_FILE;
 const host=await mailHost(join(dir,'data'));
 let browser;
 t.after(async()=>{await browser?.close();await host.close();synthetic.closeAllConnections();synthetic.close();rmSync(dir,{recursive:true,force:true});});
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(6000);
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(host.origin+'/tasks');await button('设置').click();
 const provider=page.getByRole('combobox',{name:'模型提供方'}),model=page.getByRole('combobox',{name:'模型标识'});
 await provider.selectOption({label:'兼容服务'});await model.selectOption('demo');
 await page.getByText('高级连接选项').click();
 assert.equal(await page.getByLabel('服务地址').inputValue(),url);
 await button('保存模型配置').click();await page.getByText('已保存，尚未校验',{exact:true}).waitFor();
 await page.reload();await page.getByText('已保存，尚未校验',{exact:true}).waitFor();assert.equal(requests,0);
 await button('校验已保存配置').click();
 await button('停止校验').waitFor();
 let timer;
 try{await Promise.race([started.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Provider did not receive request')),10000);})]);}
 finally{clearTimeout(timer);}
 await page.reload();await button('停止校验').waitFor();
 await button('停止校验').click();await page.getByText('已停止',{exact:true}).waitFor();
 await button('校验已保存配置').click();await page.getByText('鉴权失败',{exact:true}).waitFor();
 assert.equal(requests,2);assert(!((await page.content()).includes('private message')));
 await provider.selectOption({label:'OpenAI'});await model.selectOption('gpt-5-mini');
 const view=await page.request.get(host.origin+'/api/workspace/model').then(r=>r.json());
 const {actorId,workspaceId,saved:{provider:p,model:m,route}}=view;
 const changed=await page.request.post(host.origin+'/api/workspace/model/save',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{actorId,workspaceId,provider:p,model:m,route,operationId:randomUUID(),expectedRevision:1}});
 assert.equal(changed.status(),200);
 await button('保存模型配置').click();await button('保留选择并按最新版本编辑').click();
 assert.equal(await model.inputValue(),'gpt-5-mini');
 await button('保存模型配置').click();await page.getByText('已保存，尚未校验',{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.reload();await page.getByText('已保存，尚未校验',{exact:true}).waitFor();
 assert.equal(await model.inputValue(),'gpt-5-mini');assert.equal(await button('校验已保存配置').isDisabled(),true);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('O06 model save with lost ACK reconciles original operation even after another tab saves and never locks controls',async t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'pi-lost-')));
 delete process.env.AURORA_OPENAI_CREDENTIAL_FILE;
 const host=await mailHost(dir);
 let browser;
 t.after(async()=>{await browser?.close();await host.close();rmSync(dir,{recursive:true,force:true});});
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE,headless:true});
 const page=await browser.newPage();page.setDefaultTimeout(4000);
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(host.origin+'/tasks');await button('设置').click();
 const provider=page.getByRole('combobox',{name:'模型提供方'}),model=page.getByRole('combobox',{name:'模型标识'});
 await provider.selectOption({label:'OpenAI'});
 const selection=['gpt-6-luna','gpt-5-mini'];
 for(const [revision,id] of selection.entries()){
  await model.selectOption(id);
  let original;
  await page.route('**/model/save',async route=>{
   original=route.request().postDataJSON();
   const r=await route.fetch();assert.equal(r.status(),200);await route.abort();
  },{times:1});
  await button('保存模型配置').click();await button('刷新状态').waitFor();
  if(revision===1){
   const changed=await page.request.post(host.origin+'/api/workspace/model/save',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{...original,model:'gpt-6-luna',expectedRevision:2,operationId:randomUUID()}});
   assert.equal(changed.status(),200);
  }
  await button('刷新状态').click();await button('核对并重试原保存').waitFor({state:'detached'});
  assert(!await provider.isDisabled());assert(!await model.isDisabled());
  assert.equal(await button('采用最新配置').count(),0);assert.equal(await model.inputValue(),'gpt-6-luna');
  if(revision===1)await page.getByText(/原操作已保存，之后又有更新/).waitFor();
  const view=await page.request.get(host.origin+'/api/workspace/model').then(r=>r.json());
  assert.equal(view.saved.revision,revision===0?1:3);assert.equal(view.latest,null);
 }
});
