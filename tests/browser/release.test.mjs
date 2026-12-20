import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';
import {releaseScenario} from './release-scenario.mjs';

test('RELEASE offline restart keeps the original goal and exact knowledge in a strategy Task across locales', {timeout:60000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-rc-'));
 let host,browser;
 t.after(async()=>{try{await browser?.close();}finally{await host?.close();rmSync(dir,{recursive:true,force:true});}});
 host=await mailHost(dir);
 const {task,solo,c,workspaceId,reference,body,time}=await releaseScenario(host.origin);
 await host.close();host=null;
 host=await mailHost(dir);
 const {origin}=host;
 const read=async path=>{const r=await fetch(origin+path);assert.equal(r.status,200);return r.json();};
 assert.equal((await read('/api/workspace')).workspace.id,workspaceId);
 const brief=(await read('/api/tasks/'+task.id+'/brief')).current;
 assert.equal(brief.caseId,c.id);
 assert.deepEqual(brief.materials[0].reference,reference);
 assert.equal(brief.materials[0].range.kind,'metadata');
 assert(!JSON.stringify(brief).includes(body));
 assert.equal((await read('/api/tasks/'+solo.id)).item.caseId,null);
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({headless:true,executablePath});
 for(const [locale,timezoneId,width] of [['zh-CN','Asia/Shanghai',1440],['en-US','America/Los_Angeles',390]]){
  const p=await browser.newPage({locale,timezoneId,viewport:{width,height:844}});
  p.setDefaultTimeout(7000);
  const errors=[],outside=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',route=>{
   const target=new URL(route.request().url());
   if(target.origin===origin)return route.continue();
   outside.push(target.origin);return route.abort();
  });
  await p.goto(origin+'/starmap');
  const node=p.locator('[data-node="task:'+task.id+'"]');
  const plus=p.getByRole('button',{name:'放大星图',exact:true});
  await plus.scrollIntoViewIfNeeded();
  assert(await plus.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),'zoom hit area must be clear');
  await plus.click();
  assert.equal(await p.locator('.sg-zoom span').textContent(),'120%');
  assert.equal(await p.locator('.ai-fab').isVisible(),false);
  if(width===390){
   await p.getByRole('button',{name:'全屏',exact:true}).click();
   await p.waitForFunction(()=>!!document.fullscreenElement);
   const separated=await p.locator('.sg-stage').evaluate(stage=>{
    const box=q=>stage.querySelector(q).getBoundingClientRect();
    const canvas=box('.sg-canvas');
    return canvas.height>0&&canvas.top>=box('.sg-stage-top').bottom&&
     canvas.bottom<=Math.min(box('.sg-zoom').top,box('.sg-stage-caption').top);
   });
   assert(separated,'full screen graph must leave space for counts and zoom');
   await p.setViewportSize({width:320,height:568});
   const row=p.locator('.sg-object-list button').filter({hasText:solo.name});
   await row.scrollIntoViewIfNeeded();
   assert(await row.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }));
   await p.keyboard.press('Escape');
   await p.waitForFunction(()=>!document.fullscreenElement);
   await p.locator('.sg-page-full').waitFor({state:'detached'});
   assert.equal(await p.locator('.sg-zoom span').textContent(),'120%');
   await p.setViewportSize({width,height:844});
  }
  await node.focus();await p.keyboard.press('Enter');
  await p.getByRole('heading',{name:task.name,exact:true}).waitFor();
  assert.match(await p.locator('.sg-page').innerText(),/提升新客首次体验/);
  await p.keyboard.press('Escape');
  await p.goto(origin+'/knowledge?asset='+reference.id+'&version=1');
  const reader=p.getByRole('dialog');
  await reader.getByText(body,{exact:true}).waitFor();
  const stamp=await reader.locator('.knowledge-metadata').innerText();
  const expected=new Intl.DateTimeFormat('zh-CN',{timeZone:timezoneId,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZoneName:'shortOffset'}).format(new Date(time));
  assert(stamp.includes(expected),stamp);
  assert(await reader.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  await p.keyboard.press('Escape');
  await reader.waitFor({state:'hidden'});
  assert.equal(await p.locator('.ai-fab').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await p.close();
 }
});
