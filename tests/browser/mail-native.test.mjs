import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {startLocalHost} from '../../src/server/local-host.ts';
import {digest} from '../../src/server/market-protocol.ts';
import {seal,subject} from '../../src/server/mail-native-wire.ts';
import {deviceKey} from '../../src/server/agent-mail-signature.ts';

test('MM02–06/11 AM01/02/10 explicit mail trust, required file, keyboard, responsive, no implicit execution',async t=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-native-ui-'));
 let sends=0,self;
 const peers=new Map(),events=[];
 function peer(email,name,paused=[]){
  const key=deviceKey(),card={email,key:key.publicKey};
  peers.set(email,{card,key,paused,nonce:randomUUID()});
  return post('bind',{name,role:'sender',confirmed:true,code:JSON.stringify(card)});
 }
 const h=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{},mailTransport:{
  me:async()=>'sender@example.org',send:async(m,check)=>{
   await check?.();
   if(m.subject.endsWith(' order'))sends++;
   if(!m.subject.endsWith(' hello'))return;
   const {card,key,paused,nonce}=peers.get(m.to);
   const at=Date.now();
   const data=JSON.stringify({at,role:'receiver',paused,...(card.email==='qinghe@example.org'?{protocol:'OT1',delegate:randomUUID(),validUntil:at+7*86400000}:{})});
   const e={id:randomUUID(),kind:'availability',hash:digest(data),seq:0,data,
    route:{source:nonce,target:JSON.parse(m.files[0].bytes).event.route.source}};
   events.push({subject:subject(e),bytes:Buffer.from(seal(key,card,self,e)),from:m.to});
  },list:async()=>events.map((e,i)=>({id:String(i),subject:e.subject})),
  read:async id=>({from:events[id].from,to:[self.email],subject:events[id].subject,attachments:[{id:'1',size:events[id].bytes.length,name:'aurora-am1.txt'}]}),
  download:async id=>events[id].bytes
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
 await post('check');self=JSON.parse((await post('card')).code);
 browser=await chromium.launch({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 const initial=await browser.newPage();
 initial.setDefaultTimeout(4500);
 await initial.goto(h.origin+'/tasks/'+task.id+'?tab=dispatch');
 await initial.getByRole('button',{name:'外发任务',exact:true}).click();
 await initial.getByRole('button',{name:'交给 Agent',exact:true}).click();
 const popup=initial.waitForEvent('popup');
 await initial.getByRole('link',{name:'管理接单对象'}).click();
 const settings=await popup;
 await settings.getByRole('heading',{name:'邮箱协作对象'}).waitFor();
 await peer('agent@example.org','Mac mini');
 await peer('qinghe@example.org','青禾数据',['qoder']);
 await peer('a-very-long-public-research-address-for-the-test@example.org','北辰研究',['codex']);
 await post('sync');
 assert((await post('sync')).peers.every(x=>x.ready));
 await settings.close();await initial.bringToFront();
 await initial.getByRole('button',{name:'Mac mini · Codex'}).waitFor({timeout:9000});
 assert(await initial.getByRole('button',{name:'发送并执行'}).isDisabled());
 await initial.close();
 for(const width of [1440,1024,390]){
  const p=await browser.newPage({viewport:{width,height:844}});
  p.setDefaultTimeout(4500);
  await p.addInitScript(theme=>localStorage.setItem('aurora.device',JSON.stringify({theme})),width===390?'dark':'light');
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  await p.goto(h.origin+'/tasks/'+task.id+'?tab=dispatch');
  await button('外发任务').click();
  assert.equal(await button('我的设备').count(),0);
  await p.getByRole('button',{name:'交给 Agent',exact:true}).click();
  assert(await button('发送并执行').isDisabled());
  assert(await button('青禾数据 · Qoder').isDisabled());
  await button('青禾数据 · 交给对方').click();
  assert(await button('发送并执行').isDisabled());
  assert.equal(await p.getByLabel('搜索接单对象').count(),0);
  await button('更换对象').click();
  assert(await button('本机 · Codex').isDisabled());
  assert(await button('本机 · Qoder').isDisabled());
  await button('Mac mini · Codex').click();
  assert(await button('发送并执行').isDisabled());
  await p.getByLabel('添加文件').setInputFiles({name:'销售.csv',mimeType:'text/csv',buffer:Buffer.from('x,y\n1,2\n')});
  await button('移除').waitFor();
  const selected=button('Mac mini · Qoder');
  await selected.click();
  await p.mouse.move(1,1);
  assert(await selected.evaluate(e=>{
   const style=getComputedStyle(e);
   return e.getAttribute('aria-pressed')==='true'&&style.color!==style.backgroundColor;
  }));
  assert.equal(await button('移除').count(),0);
  assert(await button('发送并执行').isDisabled());
  await p.getByLabel('添加文件').setInputFiles({name:'销售.csv',mimeType:'text/csv',buffer:Buffer.from('x,y\n1,2\n')});
  await button('移除').waitFor();
  assert(await button('发送并执行').isEnabled());
  await p.getByLabel('允许回传').selectOption('result.csv');
  assert(await p.locator('dialog[open]').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await button('更换对象').click();await button('青禾数据 · Codex').click();
  assert(await button('发送并执行').isDisabled());
  assert.equal(await button('移除').count(),0);
  assert.equal(await p.getByLabel('允许回传').inputValue(),'');
  await p.evaluate(()=>{
   const read=File.prototype.arrayBuffer;
   File.prototype.arrayBuffer=function(){return new Promise(resolve=>{window.release=()=>resolve(read.call(this));});};
  });
  await p.getByLabel('添加文件').setInputFiles({name:'销售.csv',mimeType:'text/csv',buffer:Buffer.from('a,1')});
  await p.waitForFunction(()=>!!window.release);
  await button('更换对象').click();await button('Mac mini · Codex').click();
  await p.evaluate(()=>window.release());
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await button('移除').count(),0);
  assert(await button('发送并执行').isDisabled());
  await button('更换对象').click();await button('青禾数据 · Codex').click();
  await button('更换对象').click();const search=p.getByLabel('搜索接单对象');
  await search.fill('mini');await search.fill('');
  assert.equal(await p.locator('.mm-list [aria-pressed=true]').count(),0);
  await search.fill('none');
  await button('改用邮件直发').click();
  await p.locator('form[data-channel]').waitFor();
  assert.equal(await p.locator('form[data-channel]').getAttribute('data-channel'),'direct');
  await p.keyboard.press('Escape');
  await p.locator('dialog[open]').waitFor({state:'hidden'});
  assert.equal(sends,0);
  await p.goto(h.origin+'/settings');
  await button('外部协作').click();
  await p.getByText('邮件自主接单',{exact:true}).first().waitFor();
  await p.getByLabel('搜索协作对象').fill('qinghe@');
  assert.equal(await p.getByText('agent@example.org',{exact:true}).count(),0);
  await p.getByText('qinghe@example.org',{exact:true}).first().waitFor();
  assert.equal(await button('我的设备').count(),0);
  await p.close();
 }
});
