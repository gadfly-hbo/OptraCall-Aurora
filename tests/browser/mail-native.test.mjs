import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

// MM02–06/11 AM01/02/10 were the signed card, permission, order and discovery
// paths. A17 rejects even an authenticated stale window. Files now use A05/A07.
test('A17 MM02–06/11 AM01/02/10 stale bindings and device orders cannot reopen trust or execute',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-native-retired-'));
 const h=await mailHost(dir);
 let browser;
 t.after(async()=>{try{await browser?.close();}finally{await h.close();rmSync(dir,{recursive:true,force:true});}});
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
 const p=await browser.newPage();
 p.setDefaultTimeout(6000);
 const {workspace}=await (await p.request.get(h.origin+'/api/workspace')).json();
 const requests=[];
 p.on('request',r=>{if(r.method()==='POST'||new URL(r.url()).pathname.startsWith('/api/agent-mail'))requests.push(r.method());});
 const headers={origin:h.origin,'x-aurora-request':'1'};
 const create=await p.request.post(h.origin+'/api/tasks',{headers,data:{workspaceId:workspace.id,operationId:randomUUID(),
  name:'旧助手不再接单',initialBrief:{body:'提交小游戏',references:[],providedBy:''}}});
 assert.equal(create.status(),201);
 const {item}=await create.json();
 const facts=h.origin+'/api/tasks/'+item.id+'/collaboration';
 const before=await (await p.request.get(facts)).json();
 for(const action of ['check','card','bind','sync','order','start','enable','discover','continue']){
  const response=await p.request.post(h.origin+'/api/agent-mail'+(action==='check'?'':'/native'),{headers,
   data:{workspaceId:workspace.id,operationId:randomUUID(),taskId:item.id,action,confirmed:true,role:'sender',peer:'agent@example.org'}});
  assert.equal(response.status(),410,action);
 }
 await p.goto(h.origin+'/tasks/'+item.id+'?tab=dispatch');
 await p.getByRole('button',{name:'外发任务',exact:true}).click();
 const group=p.getByRole('group',{name:'外发方式'});
 assert.deepEqual(await group.getByRole('button').allTextContents(),['邮件外发','人工交接']);
 for(const width of [390,1024,1440]){
  await p.setViewportSize({width,height:844});
  for(const mode of ['人工交接','邮件外发']){
   const choice=group.getByRole('button',{name:mode});
   await choice.focus();await p.keyboard.press('Enter');
   assert.equal(await choice.getAttribute('aria-pressed'),'true');
   assert.doesNotMatch(await p.getByRole('dialog').innerText(),/我的设备|接单对象|允许回传|交换名片|agent@example.org|启动执行/);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
 }
 await p.keyboard.press('Escape');
 await p.getByRole('dialog').waitFor({state:'hidden'});
 assert.deepEqual(requests,[]);
 assert.deepEqual(await (await p.request.get(facts)).json(),before);
});
