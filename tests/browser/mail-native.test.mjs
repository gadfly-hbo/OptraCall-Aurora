import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {startLocalHost} from '../../src/server/local-host.ts';
import {deviceKey} from '../../src/server/agent-mail-signature.ts';

test('AM01/02/10 explicit mail trust, required file, keyboard, responsive, no implicit execution',async t=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-native-ui-'));
 let sends=0;
 const h=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{},mailTransport:{
  me:async()=>'sender@example.org',send:async()=>{sends++;},list:async()=>[]
 }});
 let browser;
 t.after(async()=>{await browser?.close();await h.close();rmSync(dir,{recursive:true,force:true});});
 const w=h.workspace.id;
 const task=h.management.createTask({workspaceId:w,operationId:randomUUID(),name:'区域销售核对',initialBrief:{body:'必需文件：销售.csv\n请交付汇总并按原件验收。',references:[],providedBy:''}});
 async function post(action,fields={}){
  const res=await fetch(h.origin+'/api/agent-mail'+(action==='check'?'':'/native'),{method:'POST',headers:{origin:h.origin,'content-type':'application/json','x-aurora-request':'1'},
   body:JSON.stringify({action,workspaceId:w,operationId:randomUUID(),...fields})});
  assert.equal(res.status,200);return res.json();
 }
 await post('check');await post('card');
 await post('bind',{name:'Mac mini',role:'sender',confirmed:true,code:JSON.stringify({key:deviceKey().publicKey,email:'agent@example.org'})});
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 for(const width of [1440,390]){
  const p=await browser.newPage({viewport:{width,height:844}});
  p.setDefaultTimeout(4500);
  await p.addInitScript(theme=>localStorage.setItem('aurora.device',JSON.stringify({theme})),width===390?'dark':'light');
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  await p.goto(h.origin+'/tasks/'+task.id+'?tab=dispatch');
  await button('外发任务').click();
  assert.equal(await button('我的设备').count(),0);
  await p.getByLabel('交接方式',{exact:true}).selectOption('native');
  await button('Mac mini · Codex').click();
  assert(await button('发送并执行').isDisabled());
  await p.getByLabel('添加文件').setInputFiles({name:'销售.csv',mimeType:'text/csv',buffer:Buffer.from('x,y\n1,2\n')});
  await button('移除').waitFor();
  await button('Mac mini · Qoder').click();
  assert(await button('发送并执行').isEnabled());
  await p.getByLabel('允许回传').selectOption('result.csv');
  assert(await p.locator('dialog[open]').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await p.keyboard.press('Escape');
  await p.locator('dialog[open]').waitFor({state:'hidden'});
  assert.equal(sends,0);
  await p.goto(h.origin+'/settings');
  await button('外部协作').click();
  await p.getByText('邮件自主接单',{exact:true}).first().waitFor();
  assert.equal(await button('我的设备').count(),0);
  await p.close();
 }
});
