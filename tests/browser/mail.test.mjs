import {chooseDispatch} from './dispatch-controls.mjs';
import {browserEvidence} from './browser-evidence.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {mailHost} from './mail-host.mjs';
import {DatabaseSync} from 'node:sqlite';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {WORKSPACE_SCHEMA,ROOT_SCHEMA,CASE_PROJECT_SCHEMA} from '../../src/server/root-schema.ts';
import {CASE_RECORD_SCHEMA} from '../../src/server/case-record-schema.ts';
import {PROJECT_RECORD_SCHEMA} from '../../src/server/project-record-schema.ts';

async function fixture(t,options={},prepareData){
 const dir=mkdtempSync(join(tmpdir(),'aurora-mail-browser-'));
 if(prepareData){try{await prepareData(dir);}catch(error){rmSync(dir,{recursive:true,force:true});throw error;}}
 const host=await mailHost(dir);
 const browser=await chromium.launch({...(process.env.AURORA_BROWSER_EXECUTABLE?{executablePath:process.env.AURORA_BROWSER_EXECUTABLE}:existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{}),headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai',colorScheme:'dark',...options}),page=await context.newPage();page.setDefaultTimeout(5000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 t.after(async()=>{await browser.close();await host.close();rmSync(dir,{recursive:true,force:true});assert.deepEqual(errors,[]);});
 return {page,host,context};
}
test('browser MAIL ML01–06: default inbox, real independent Task create, exact Brief save and selection survives reload',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/');
 await page.getByRole('heading',{name:'收件箱',exact:true}).waitFor();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();
 assert.equal(await page.locator('dialog [name=caseId]').inputValue(),'');await page.locator('dialog [name=name]').fill('信箱真实独立任务');await page.getByRole('button',{name:'创建任务',exact:true}).click();
 await page.waitForURL(/\/mail\?.*task=/);await page.locator('.mail-envelope h2').getByText('信箱真实独立任务',{exact:true}).waitFor();
 await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.locator('[name=briefBody]').fill('# 真正保存的说明书\n\n保留完整正文与准确版本。');await page.getByRole('button',{name:'保存新版本',exact:true}).click();
 await page.locator('.brief-document').getByText('真正保存的说明书',{exact:true}).waitFor();
 await page.locator('.brief-draft-notice').waitFor({state:'hidden'});
 const url=page.url(),id=new URL(url).searchParams.get('task');const v=await page.request.get(host.origin+`/api/tasks/${id}/brief`).then(r=>r.json());assert.equal(v.current.body,'# 真正保存的说明书\n\n保留完整正文与准确版本。');
 await page.reload();await page.locator('.mail-envelope h2').getByText('信箱真实独立任务',{exact:true}).waitFor();await page.locator('.brief-document').getByText('真正保存的说明书',{exact:true}).waitFor();
 assert.equal(page.url(),url);assert.equal((await page.request.get(host.origin+'/api/tasks').then(r=>r.json())).tasks.length,1);
});

test('browser MAIL ML04: Case-agreement Brief draft preserves exact selection and text on immediate reload before autosave',async t=>{
 const {page,host}=await fixture(t);const mg=await page.request.get(host.origin+'/api/management').then(r=>r.json());
 const post=async(path,input)=>{const r=await page.request.post(host.origin+path,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:mg.workspace.id,operationId:crypto.randomUUID(),...input}});assert(r.ok(),await r.text());return r.json();};
 const ca=(await post('/api/cases',{name:'保稿Case'})).item;
 const agreement=await post(`/api/cases/${ca.id}/planning`,{expectedRevision:ca.revision,expectedRound:ca.round,action:'save_agreement',expectedVersion:0,content:'准确Case共同约定'});
 const reference={kind:'case_agreement',workspaceId:mg.workspace.id,caseId:ca.id,recordId:agreement.record.id,version:1};
 const task=(await post('/api/tasks',{name:'有准确Case约定的信箱任务',caseId:ca.id,references:[reference],initialBrief:{body:'原来已保存的正文',references:[reference],providedBy:''}})).item;
 await page.goto(host.origin+`/mail?folder=drafts&task=${task.id}`);await page.getByRole('button',{name:'编辑说明书',exact:true}).click();
 await page.locator('[name=briefBody]').fill('尚未自动保存到Host的新稿');await page.reload();
 const resume=page.getByRole('button',{name:'继续编辑稿',exact:true});if(await resume.isVisible())await resume.click();else await page.getByRole('button',{name:'编辑说明书',exact:true}).click();
 assert.equal(await page.locator('[name=briefBody]').inputValue(),'尚未自动保存到Host的新稿');
 const saved=await page.request.get(host.origin+`/api/tasks/${task.id}/brief`).then(r=>r.json());assert.equal(saved.current.references[0].version,1);assert.equal(saved.current.references[0].kind,'case_agreement');
});

test('browser MAIL ML05/06: sidebar and theme preferences merge, narrow reader returns to same filtered list, deep links win',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/mail');await page.getByRole('heading',{name:'收件箱',exact:true}).waitFor();
 await page.getByRole('button',{name:'收起左侧栏',exact:true}).click();await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('[name=theme]').selectOption('dark');await page.getByRole('button',{name:'应用外观',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>{const x=JSON.parse(localStorage.getItem('aurora.device'));return {theme:x.theme,collapsed:x.collapsed};}),{theme:'dark',collapsed:true});
 await page.reload();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');assert.equal(await page.locator('.app-shell').evaluate(e=>e.classList.contains('sidebar-collapsed')),true);
 await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('窄屏信箱任务');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/task=/);
 const selected=page.url();await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('.sidebar').getBoundingClientRect().right<=.1);
 assert.equal(await page.locator('.mail-list-pane').isVisible(),false);await page.getByRole('button',{name:'返回列表',exact:true}).click();assert.equal(await page.locator('.mail-list-pane').isVisible(),true);assert.equal(new URL(page.url()).searchParams.get('folder'),'drafts');
 await page.getByRole('button',{name:/窄屏信箱任务/}).click();await page.locator('.mail-envelope h2').getByText('窄屏信箱任务',{exact:true}).waitFor();assert.equal(page.url(),selected);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);const geometry=await page.locator('.mail-reader-content').evaluate(e=>({height:e.clientHeight,bottom:e.getBoundingClientRect().bottom}));assert(geometry.height>100&&geometry.bottom<=844.1);
 await page.goto(host.origin+'/cases');await page.getByRole('heading',{name:'围绕目标，持续推进',exact:true}).waitFor();assert.equal(new URL(page.url()).pathname,'/cases');
 await page.goto(host.origin+'/');await page.waitForURL(/\/cases$/);assert.equal(await page.getByRole('heading',{name:'围绕目标，持续推进',exact:true}).count(),1);
});

test('browser MAIL ML04/07: failed metadata and Brief reads preserve selection, original text and pause new writes',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/mail');await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('保留原定位');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/task=/);await page.locator('.mail-envelope').waitFor();
 const selected=page.url();await page.route('**/api/mail',r=>r.abort('failed'));await page.getByRole('button',{name:'刷新信箱元数据',exact:true}).click();await page.getByRole('alert').filter({hasText:'信箱读取暂时失败'}).waitFor();assert.equal(page.url(),selected);assert.equal(await page.locator('.mail-envelope h2').textContent(),'保留原定位');assert.equal(await page.getByRole('button',{name:'编辑说明书',exact:true}).isDisabled(),true);
 await page.unroute('**/api/mail');await page.getByRole('button',{name:'重试信箱读取',exact:true}).click();await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.locator('[name=briefBody]').fill('读取故障前的普通稿');
 await page.route('**/api/tasks/*/brief',r=>r.abort('failed'));await page.reload();await page.getByRole('alert').filter({hasText:'说明书读取暂时失败'}).waitFor();assert.equal(page.url(),selected);assert.equal(await page.getByRole('button',{name:'编辑说明书',exact:true}).isDisabled(),true);
 await page.unroute('**/api/tasks/*/brief');await page.getByRole('button',{name:'重试说明书读取',exact:true}).click();await page.getByRole('button',{name:'继续编辑稿',exact:true}).click();assert.equal(await page.locator('[name=briefBody]').inputValue(),'读取故障前的普通稿');
});

test('browser MAIL ML03/04: real manual preparation, send and saved v2 keep the exact v1 handoff readable in the inbox',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/mail');await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('信箱手工交接');await page.locator('dialog details summary').click();await page.locator('[name=initialBriefBody]').fill('# 交接准确v1\n\n交付原始结果；验收核对证据。');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/task=/);const id=new URL(page.url()).searchParams.get('task');
 await page.getByRole('button',{name:'外发与往来',exact:true}).click();await page.getByRole('button',{name:'外发任务',exact:true}).click();await chooseDispatch(page,'manual');await page.locator('[name=handoffRecipient]').fill('合成外部研究伙伴');await page.getByText(/准确正文、.*项资料与.*个文件已核对/).waitFor();await page.getByRole('button',{name:'预览材料',exact:true}).click();await page.getByRole('button',{name:'准备手工交接材料',exact:true}).click();await page.getByRole('heading',{name:'准确工作要求与资料',exact:true}).waitFor();await page.getByRole('button',{name:'关闭详情',exact:true}).click();
 await page.getByRole('button',{name:'登记手工交接与进展',exact:true}).first().click();await page.locator('[name=manualFactKind]').selectOption('sent');await page.locator('[name=manualFactEvidence]').fill('合成人工核验，已经提供准确原材料，不是渠道ACK。');await page.locator('[name=materialsProvided]').check();await page.getByRole('button',{name:'记录这一事实',exact:true}).click();await page.locator('dialog').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.locator('[name=briefBody]').fill('# 保存版v2\n\n这不是已发出的v1，也不代表对方采用新版。');await page.getByRole('button',{name:'保存新版本',exact:true}).click();await page.locator('.mail-version-line').getByText('当前保存 v2',{exact:true}).waitFor();
 await page.locator('.mail-version-line').getByRole('button',{name:'交接 1 · v1',exact:true}).click();await page.locator('dialog .brief-markdown').getByText('交接准确v1',{exact:true}).waitFor();assert.equal(await page.locator('dialog').getByText('保存版v2',{exact:true}).count(),0);await page.getByRole('button',{name:'关闭详情',exact:true}).click();
 await page.reload();await page.locator('.mail-version-line').getByText('当前保存 v2',{exact:true}).waitFor();const v=await page.request.get(host.origin+`/api/tasks/${id}/collaboration`).then(r=>r.json());assert.equal(v.handoffs.length,1);assert.equal(v.handoffs[0].briefVersion,1);assert.equal(v.handoffs[0].state.send,'sent');assert.equal(v.facts.filter(f=>f.kind==='sent').length,1);
});

test('browser MAIL ML05: actual 1440/1024/961/960/768/767/390 panels, focus and preference-failure notice stay usable',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/mail');await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('响应式字段和动作可达');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/task=/);
 for(const width of [1440,1024,961,960,768,767,390]){
  await page.setViewportSize({width,height:900});if(width<=960)await page.waitForFunction(()=>document.querySelector('.sidebar').getBoundingClientRect().right<=.1);
  assert.equal(await page.locator('.mail-list-pane').isVisible(),width>767,`list at ${width}`);assert.equal(await page.locator('.mail-reading-pane').isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`no horizontal crop at ${width}`);
  const rect=await page.locator('.mail-reader-content').evaluate(e=>e.getBoundingClientRect().toJSON());assert(rect.width>200&&rect.bottom<=900.1,`reader inside viewport at ${width}`);
  if(width<=960){await page.getByRole('button',{name:'打开导航',exact:true}).click();await page.getByRole('button',{name:'关闭导航',exact:true}).waitFor();await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.workspace-main').inert);assert.equal(await page.getByRole('button',{name:'打开导航',exact:true}).evaluate(e=>e===document.activeElement),true);}
 }
 await page.setViewportSize({width:1440,height:1000});await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='aurora.device')throw Error('synthetic preference failure');return original.call(this,k,v);};});
 await page.getByRole('button',{name:'收起左侧栏',exact:true}).click();await page.getByRole('status').filter({hasText:'侧栏偏好未保存'}).waitFor();assert.equal(await page.locator('.app-shell').evaluate(e=>e.classList.contains('sidebar-collapsed')),true);
});

test('browser MAIL ML04: refreshing new incoming metadata cannot replace the reader or its in-progress draft',async t=>{
 const {page,host}=await fixture(t);const m=await page.request.get(host.origin+'/api/management').then(r=>r.json());
 const create=async name=>{const r=await page.request.post(host.origin+'/api/tasks',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:m.workspace.id,operationId:crypto.randomUUID(),name}});assert(r.ok(),await r.text());return r.json();};
 await create('正在阅读的原任务');await page.goto(host.origin+'/mail?folder=drafts');await page.locator('.mail-envelope h2').getByText('正在阅读的原任务',{exact:true}).waitFor();await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.locator('[name=briefBody]').fill('当前正在编辑的新稿');
 await create('另一窗口刚创建的新任务');await page.getByRole('button',{name:'刷新信箱元数据',exact:true}).click();await page.locator('.mail-thread-item').filter({hasText:'另一窗口刚创建的新任务'}).waitFor();
 assert.equal(await page.locator('.mail-envelope h2').innerText(),'正在阅读的原任务');assert.equal(await page.locator('[name=briefBody]').inputValue(),'当前正在编辑的新稿');
});

// Draft upload also shows a pending button. Only reload after the committed save lost its ACK.
async function loseFormalBriefAck(page,id){
 const path=`/api/tasks/${id}/brief/save`;
 let committed;
 await page.route(`**${path}`,async route=>{
  const response=await route.fetch();
  committed=response.ok()&&(await response.json()).operationId;
  await route.abort('failed');
 },{times:1});
 const lost=page.waitForEvent('requestfailed',r=>r.method()==='POST'&&new URL(r.url()).pathname===path);
 return async()=>{
  const request=await lost;
  assert.ok(committed);
  assert.equal(committed,request.postDataJSON().operationId);
  await page.getByRole('alert').getByText(/上次保存结果待核对/).waitFor();
 };
}

test('browser MAIL ML04: lost Brief save ACK resolves its original committed operation after reload without another save',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/mail');await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('信箱原键恢复');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/task=/);const id=new URL(page.url()).searchParams.get('task');
 const before=await page.request.get(host.origin+`/api/tasks/${id}/brief/versions`).then(r=>r.json());await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.locator('[name=briefBody]').fill('# 保全的完整原文\n\n丢失响应也不重复造版。');
 let saves=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith(`/api/tasks/${id}/brief/save`))saves++;});
 const lost=await loseFormalBriefAck(page,id);await page.getByRole('button',{name:'保存新版本',exact:true}).click();await lost();await page.getByRole('button',{name:'核对说明书原结果',exact:true}).waitFor();await page.reload();await page.getByRole('button',{name:'核对说明书原结果',exact:true}).click();try{await page.locator('.brief-document').getByText('保全的完整原文',{exact:true}).waitFor();}catch(error){console.log('G-old-MAIL-recovery-diagnostic '+JSON.stringify({url:page.url(),saves,document:await page.locator('.mail-document').allTextContents(),versions:await page.request.get(host.origin+`/api/tasks/${id}/brief/versions`).then(r=>r.json())}));await browserEvidence(page,'product-mail-original-recovery-failure',{identity:'existing ML04 regression; synthetic real Host; diagnostic failure only',sourceCommit:process.env.GITHUB_SHA??null});throw error;}
 assert.equal(saves,1);const history=await page.request.get(host.origin+`/api/tasks/${id}/brief/versions`).then(r=>r.json());assert.deepEqual(history.versions.map(x=>x.version),[(before.versions[0]?.version??0)+1,...before.versions.map(x=>x.version)]);
});

test('browser MAIL ML04: original save recovery waits for the current Task read after reopening',{timeout:15000},async t=>{
 const setupStarted=Date.now();let phase='before-fixture',finished=false;console.log('G-MAIL-gate-setup '+JSON.stringify({phase,at:new Date(setupStarted).toISOString(),elapsedMs:0}));t.signal.addEventListener('abort',()=>console.log('G-MAIL-gate-aborted '+JSON.stringify({phase,totalElapsedMs:Date.now()-setupStarted,finished,reason:String(t.signal.reason)})),{once:true});const {page,host}=await fixture(t);const started=Date.now();phase='fixture-ready';console.log('G-MAIL-gate-setup '+JSON.stringify({phase,setupMs:started-setupStarted}));for(const event of ['domcontentloaded','load'])page.on(event,()=>console.log('G-MAIL-gate-navigation-event '+JSON.stringify({event,phase,totalElapsedMs:Date.now()-setupStarted,url:page.url()})));page.on('response',r=>{if(r.request().isNavigationRequest()&&r.url().startsWith(host.origin))console.log('G-MAIL-gate-navigation-response '+JSON.stringify({phase,totalElapsedMs:Date.now()-setupStarted,status:r.status(),url:r.url()}));});const stage=name=>{phase=name;console.log('G-MAIL-gate-stage '+JSON.stringify({phase,elapsedMs:Date.now()-started,url:page.url()}));};const diagnostic=setTimeout(()=>{void(async()=>{if(page.isClosed())return;try{console.log('G-MAIL-gate-pending-diagnostic '+JSON.stringify({phase,elapsedMs:Date.now()-started,url:page.url(),document:await page.locator('.mail-document').allTextContents(),headings:await page.getByRole('heading').allTextContents()}));await browserEvidence(page,'product-mail-original-read-gate-pending',{identity:'old ML04 guard; actual client; synthetic workspace; pending diagnostic only',sourceCommit:process.env.GITHUB_SHA??null,phase});}catch(error){console.log('G-MAIL-gate-diagnostic-unavailable '+String(error));}})();},11000);t.after(()=>clearTimeout(diagnostic));stage('fixture-ready');
 stage('before-mail-navigation');try{await page.goto(host.origin+'/mail');}catch(error){console.log('G-MAIL-gate-navigation-failed '+JSON.stringify({phase,totalElapsedMs:Date.now()-setupStarted,error:String(error)}));throw error;}stage('mail-opened');await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('重开后等待任务核实');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/task=/);stage('task-created');
 const id=new URL(page.url()).searchParams.get('task'),before=await page.request.get(host.origin+`/api/tasks/${id}/brief/versions`).then(r=>r.json());
 const isCurrentTask=url=>new URL(url).pathname===`/api/tasks/${id}`;page.on('request',r=>{if(isCurrentTask(r.url()))console.log('G-MAIL-gate-request '+JSON.stringify({phase,method:r.method(),url:r.url(),resourceType:r.resourceType(),totalElapsedMs:Date.now()-setupStarted}));});page.on('response',r=>{if(isCurrentTask(r.url()))console.log('G-MAIL-gate-response '+JSON.stringify({phase,status:r.status(),url:r.url(),totalElapsedMs:Date.now()-setupStarted}));});page.on('requestfailed',r=>{if(isCurrentTask(r.url()))console.log('G-MAIL-gate-request-failed '+JSON.stringify({phase,url:r.url(),failure:r.failure(),totalElapsedMs:Date.now()-setupStarted}));});
 await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.locator('[name=briefBody]').fill('# 仍按原操作核对\n\n读取就绪后保留完整正文。');
 stage('body-filled');let saves=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith(`/api/tasks/${id}/brief/save`))saves++;});
 const lost=await loseFormalBriefAck(page,id);
 stage('before-save-click');await page.getByRole('button',{name:'保存新版本',exact:true}).click();stage('save-click-returned');await lost();await page.getByRole('button',{name:'核对说明书原结果',exact:true}).waitFor();stage('original-pending-visible');
 let heldHits=0;let release,observed;const heldRequests=[],held=new Promise(resolve=>release=resolve),currentRead=new Promise(resolve=>observed=resolve);t.after(()=>release());
 const holdCurrentTask=scope=>async route=>{const request=route.request();assert.equal(request.method(),'GET');heldHits++;heldRequests.push(request);stage('route-held');console.log('G-MAIL-gate-route '+JSON.stringify({scope,url:request.url(),frame:request.frame().url(),startTimeAtHold:request.timing().startTime}));observed();await held;await route.continue();};
 await page.context().route(`**/api/tasks/${id}`,holdCurrentTask('context'));await page.route(`**/api/tasks/${id}`,holdCurrentTask('page'));console.log('G-MAIL-gate-control-installed '+JSON.stringify({id,pattern:`**/api/tasks/${id}`,scopes:['page','context']}));
 // A request event precedes its asynchronous route callback; wait for the actual hold.
 const oldDocument=await page.evaluate(()=>performance.timeOrigin);stage('before-reload');await page.reload();stage('reload-returned');const newDocument=await page.evaluate(()=>performance.timeOrigin);assert.notEqual(newDocument,oldDocument,'gate check must run in the new document');await currentRead;stage('current-read-held');assert(heldHits>0,'current Task read must actually be held');const recover=page.getByRole('button',{name:'核对说明书原结果',exact:true});await recover.waitFor();stage('recover-visible');
 console.log('ML04-read-gate',JSON.stringify({heldHits,timeOrigin:await page.evaluate(()=>performance.timeOrigin),oldDocument,url:page.url(),dom:await recover.evaluate(e=>({disabled:e.disabled,mail:!!e.closest('[aria-label="任务阅读区"]'),task:!!e.closest('.task-main-column'),html:e.outerHTML})),toolbar:await page.getByRole('button',{name:'编辑说明书',exact:true}).evaluateAll(es=>es.map(e=>({disabled:e.disabled,html:e.outerHTML})))}));assert.equal(await recover.isDisabled(),true,'pending Brief must not offer an action while the current Task read is still unresolved');const guardedRequests=[...heldRequests];
 stage('before-release');release();await recover.click();stage('recovery-click-returned');await page.locator('.brief-document').getByText('仍按原操作核对',{exact:true}).waitFor();stage('original-document-visible');
 assert.equal(saves,1);const history=await page.request.get(host.origin+`/api/tasks/${id}/brief/versions`).then(r=>r.json());assert.deepEqual(history.versions.map(x=>x.version),[(before.versions[0]?.version??0)+1,...before.versions.map(x=>x.version)]);const heldTiming=await Promise.all(guardedRequests.map(async r=>{const response=await r.response();return {url:r.url(),method:r.method(),startTime:r.timing().startTime,status:response?.status()??null};}));console.log('G-MAIL-gate-new-document-proof '+JSON.stringify({newDocument,oldDocument,heldTiming}));assert(heldTiming.some(r=>r.method==='GET'&&r.status===200&&r.startTime>=newDocument),'a request actually held during the guard check must successfully read the current Task in the new document');finished=true;
});
test('browser MAIL ML04 D08: refreshed Task revision immediately revokes old ready state while its own new detail read is unresolved',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/mail');await page.getByRole('button',{name:'撰写任务',exact:true}).first().click();await page.locator('dialog [name=name]').fill('刷新后按本次Task读取资格');await page.getByRole('button',{name:'创建任务',exact:true}).click();await page.waitForURL(/task=/);const id=new URL(page.url()).searchParams.get('task');await page.getByRole('button',{name:'编辑说明书',exact:true}).waitFor();await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.getByRole('button',{name:'退出编辑，保留稿',exact:true}).click();
 const current=await page.request.get(host.origin+`/api/tasks/${id}`).then(r=>r.json()),w=current.item.workspaceId,updated=await page.request.post(host.origin+`/api/tasks/${id}/update`,{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:w,operationId:crypto.randomUUID(),expectedRevision:current.item.revision,summary:'新管理修订'}});assert(updated.ok());let release,observed;const hold=new Promise(r=>release=r),requested=new Promise(r=>observed=r);t.after(()=>release());await page.route(`**/api/tasks/${id}`,async route=>{observed();await hold;await route.continue();});await page.getByRole('button',{name:'刷新信箱元数据',exact:true}).click();await requested;assert.equal(await page.getByRole('button',{name:'编辑说明书',exact:true}).isDisabled(),true);release();await page.getByRole('button',{name:'编辑说明书',exact:true}).click();await page.locator('[name=briefBody]').waitFor();
});

test('browser MAIL ML01/05: typing a search preserves input focus and one history position',async t=>{
 const {page,host}=await fixture(t);const m=await page.request.get(host.origin+'/api/management').then(r=>r.json());await page.request.post(host.origin+'/api/tasks',{headers:{Origin:host.origin,'X-Aurora-Request':'1'},data:{workspaceId:m.workspace.id,operationId:crypto.randomUUID(),name:'alpha 信箱查询'}});
 await page.goto(host.origin+'/mail?folder=drafts');await page.locator('.mail-thread-item').filter({hasText:'alpha 信箱查询'}).waitFor();const historyBefore=await page.evaluate(()=>history.length);
 const search=page.getByRole('textbox',{name:'搜索信箱任务',exact:true});await search.click();await search.pressSequentially('alpha');assert.equal(await search.inputValue(),'alpha');assert.equal(await search.evaluate(e=>e===document.activeElement),true);assert.equal(await page.evaluate(()=>history.length),historyBefore);assert.equal(new URL(page.url()).searchParams.get('q'),'alpha');assert.equal(await page.locator('.mail-thread-item').count(),1);
});

test('browser MAIL ML05: selected dark mode applies the blue-grey production palette rather than inherited old purple tokens',async t=>{
 const {page,host}=await fixture(t);await page.goto(host.origin+'/mail');await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('[name=theme]').selectOption('dark');await page.getByRole('button',{name:'应用外观',exact:true}).click();
 const tokens=await page.locator('html').evaluate(e=>['--canvas','--surface','--line'].map(k=>getComputedStyle(e).getPropertyValue(k).trim()));assert.deepEqual(tokens,['#101722','#172131','#324157']);
});

test('browser MAIL ML01/07: exact-v5 synthetic draft with unknown collaboration cannot be presented as an empty verified inbox',async t=>{
 let oldTask;
 const {page,host}=await fixture(t,{},async dir=>{
  const seedDir=mkdtempSync(join(tmpdir(),'aurora-mail-v5-seed-')),store=openWorkspaceStore(seedDir),w=store.workspace.id;
  try{const c=store.forActor({kind:'local',id:'synthetic-old-mail-author',name:'旧合成记录人'}),a=c.createCase({workspaceId:w,operationId:crypto.randomUUID(),name:'旧合成Case'});oldTask=c.createTask({workspaceId:w,operationId:crypto.randomUUID(),caseId:a.id,name:'历史交接来源尚未核实'});
   const source=new DatabaseSync(join(seedDir,'aurora.sqlite')),old=new DatabaseSync(join(dir,'aurora.sqlite'));
   try{old.exec(WORKSPACE_SCHEMA+';'+ROOT_SCHEMA+CASE_PROJECT_SCHEMA+CASE_RECORD_SCHEMA+PROJECT_RECORD_SCHEMA);for(const {name} of old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*'").all())for(const row of source.prepare(`SELECT * FROM ${name}`).all()){const columns=Object.keys(row);old.prepare(`INSERT INTO ${name} (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`).run(...Object.values(row));}old.exec('PRAGMA application_id=1096110657;PRAGMA user_version=5');}finally{source.close();old.close();}
  }finally{store.close();rmSync(seedDir,{recursive:true,force:true});}
 });
 await page.goto(host.origin+'/mail');await page.getByRole('heading',{name:'协作信息尚未核全',exact:true}).waitFor();assert.equal(await page.getByText('数量尚待核全',{exact:true}).count(),1);assert.equal(await page.getByRole('heading',{name:'当前信箱没有匹配任务',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'收件箱',exact:true}).locator('.mail-folder-count').innerText(),'待核');
 await page.getByRole('button',{name:'查看全部任务',exact:true}).click();await page.locator('.mail-thread-item').filter({hasText:oldTask.name}).waitFor();const detail=await page.request.get(host.origin+`/api/tasks/${oldTask.id}`).then(r=>r.json());assert.equal(detail.externalHistory,'unknown');assert.equal(detail.item.revision,oldTask.revision);
});
