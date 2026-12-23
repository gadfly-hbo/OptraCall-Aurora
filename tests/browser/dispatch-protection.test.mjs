import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';

test('A13 an old open drawer cannot copy or download after an ambiguous send',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'dispatch-drawer-'));
 const host=await mailHost(dir);
 let browser;
 t.after(async()=>{try{await browser?.close();}finally{await host.close();rmSync(dir,{recursive:true,force:true});}});
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({executablePath});
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 page.setDefaultTimeout(5000);
 let downloads=0;
 page.on('download',()=>downloads++);
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{window.copyAttempt=true;}}}));
 const {workspace}=await (await page.request.get(host.origin+'/api/workspace')).json();
 const post=async(path,data)=>{
  const res=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},
   data:{workspaceId:workspace.id,operationId:crypto.randomUUID(),...data}});
  assert.ok(res.ok(),await res.text());
  return res.json();
 };
 const {item}=await post('/api/tasks',{name:'复核交接',initialBrief:{body:'本轮准确要求',references:[],providedBy:''}});
 const path='/api/tasks/'+item.id+'/collaboration';
 const {handoff}=await post(path+'/prepare',{expectedRevision:item.revision,expectedCollaborationRevision:0,
  expectedBriefVersion:1,kind:'initial',predecessorId:null,recipient:'合成协作者',visibility:'restricted',
  publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''});
 const button=name=>page.getByRole('button',{name,exact:true}).first();
 await page.goto(host.origin+'/tasks/'+item.id+'?tab=dispatch');
 await button('查看交接版').click();
 await button('复制准确材料').waitFor();
 const original=await (await page.request.get(host.origin+path)).json();
 // Another window has just submitted the same task. Leave its outcome unknown.
 const db=new DatabaseSync(join(dir,'aurora.sqlite'));
 try{
  const key=crypto.randomUUID();
  db.prepare("INSERT INTO agent_mail_records VALUES(?,?,'thread',?,?,?)").run(workspace.id,'fixture',key,item.id,
   JSON.stringify({mode:'direct',handoffId:handoff.id,entries:[{key,status:'unknown'}]}));
 }finally{db.close();}
 for(const name of ['复制准确材料','导出 Markdown 材料']){
  const response=page.waitForResponse(r=>r.url().endsWith('/'+handoff.id+'/export'));
  await button(name).click();
  const denied=await response;
  assert.equal(denied.status(),409);
  assert.equal((await denied.json()).error.code,'MAIL_IN_FLIGHT');
  await page.getByText(/原委托仍在处理或结果待核/).waitFor();
 }
 assert.equal(await page.evaluate(()=>!!window.copyAttempt),false);
 assert.equal(downloads,0);
 assert.deepEqual(await (await page.request.get(host.origin+path)).json(),original);
});
