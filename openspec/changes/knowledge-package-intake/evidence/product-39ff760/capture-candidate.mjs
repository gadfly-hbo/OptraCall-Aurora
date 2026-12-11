import {chromium} from '/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs';
import {mailHost} from '/workspace/OptraCall-Aurora/tests/browser/mail-host.mjs';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const repo='/workspace/OptraCall-Aurora',build=JSON.parse(readFileSync(join(repo,'dist/build.json'),'utf8'));
const source=execFileSync('git',['-c','core.preloadIndex=false','-c','index.threads=1','rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim();
if(build.commit!==source)throw Error('Product build commit does not match fixed HEAD');
const tracked=execFileSync('git',['-c','core.preloadIndex=false','-c','index.threads=1','status','--porcelain','--untracked-files=no'],{cwd:repo,encoding:'utf8'}).trim();
if(tracked)throw Error('Tracked candidate changes must be fixed before product capture');
const out=mkdtempSync('/workspace/artifacts/kc3-product-'+source.slice(0,7)+'-'),dataDir=join(out,'data');mkdirSync(dataDir);
const flags=['--renderer-process-limit=1','--disable-gpu','--in-process-gpu'],host=await mailHost(dataDir);let browser;
const sha=b=>createHash('sha256').update(b).digest('hex');
const record={sourceCommit:source,build,at:new Date().toISOString(),timezone:'Asia/Shanghai',browserFlags:flags,synthetic:true,actualHost:host.origin,dataDir,screenshots:[],events:[],errors:[],formalKnowledgeBefore:null,formalKnowledgeAfter:null};
try{
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:flags});
 const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai',acceptDownloads:true});page.setDefaultTimeout(8000);page.on('pageerror',e=>record.errors.push(e.message));
 async function shot(name,state){await page.screenshot({path:join(out,name)});const geometry=await page.evaluate(()=>({viewport:{width:innerWidth,height:innerHeight},dialog:[...document.querySelectorAll('dialog[open]')].map(e=>({class:e.className,rect:e.getBoundingClientRect().toJSON(),footer:e.querySelector('.dialog-footer')?.getBoundingClientRect().toJSON(),body:e.querySelector('.dialog-body')?{scrollHeight:e.querySelector('.dialog-body').scrollHeight,clientHeight:e.querySelector('.dialog-body').clientHeight}:null}))}));record.screenshots.push({name,state,sha256:sha(readFileSync(join(out,name))),url:page.url(),geometry});}
 await page.goto(host.origin+'/knowledge');await page.getByRole('heading',{name:'知识资产',exact:true}).waitFor();record.formalKnowledgeBefore=(await page.request.get(host.origin+'/api/knowledge').then(r=>r.json())).totalReadable;
 await shot('01-directory-light-1440.png','实际知识页：规范包入口与独立正式知识目录');
 await page.getByRole('button',{name:'接收规范包',exact:true}).click();const original=readFileSync(join(repo,'tests/fixtures/knowledge-delivery-packages/archives/normal-three.zip'));await page.getByLabel('选择规范知识 ZIP',{exact:true}).setInputFiles({name:'normal-three.zip',mimeType:'application/zip',buffer:original});await page.getByText('规范包预检完成',{exact:true}).waitFor();
 await shot('02-preflight-light-1440.png','真实规范包预检：三条合成知识声明，仅核材料与准确依赖');
 await Promise.all([page.waitForURL(/package=/,{waitUntil:'commit'}),page.getByRole('button',{name:'保存所选材料',exact:true}).click()]);await page.getByText('材料已保存；尚未正式接收知识或启用语义。',{exact:true}).waitFor();
 const receiptUrl=page.url(),operationId=new URL(receiptUrl).searchParams.get('package');const operation=await page.request.get(host.origin+`/api/knowledge-packages/operations/${operationId}`).then(r=>r.json());
 record.events.push({action:'save_materials',operationId,status:operation.status,receiptId:operation.receipt.receiptId,materialCount:operation.receipt.materials.length,actualActor:operation.receipt.actor,recordedAt:operation.receipt.recordedAt,knowledge:operation.receipt.knowledge,semantics:operation.receipt.semantics});
 await shot('03-saved-materials-light-1440.png','真实可靠材料回执：尚未正式接收知识或启用语义');
 await page.reload();await page.getByText('材料已保存；尚未正式接收知识或启用语义。',{exact:true}).waitFor();record.events.push({action:'reload_exact_operation',operationId,url:page.url()});
 const downloading=page.waitForEvent('download');await page.getByRole('link',{name:'下载运输原包',exact:true}).click();const download=await downloading,downloadPath=await download.path();if(sha(readFileSync(downloadPath))!==sha(original))throw Error('Actual original download differs');copyFileSync(downloadPath,join(out,'verified-transport.zip'));record.events.push({action:'download_original',sizeBytes:original.length,sha256:sha(original),suggestedFilename:download.suggestedFilename()});
 await page.getByRole('button',{name:'关闭详情',exact:true}).click();await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('[name=theme]').selectOption('dark');await page.getByRole('button',{name:'应用外观',exact:true}).click();await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'接收规范包',exact:true}).click();await page.getByLabel('选择规范知识 ZIP',{exact:true}).setInputFiles({name:'missing-body-dependency.zip',mimeType:'application/zip',buffer:readFileSync(join(repo,'tests/fixtures/knowledge-delivery-packages/archives/missing-body-dependency.zip'))});await page.getByText('规范包预检完成',{exact:true}).waitFor();await page.getByText('部分材料受阻',{exact:true}).scrollIntoViewIfNeeded();await shot('04-blocked-body-dark-390.png','深色窄屏：准确必要依赖缺失，正文受阻，原材料与选择保持');
 await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'外观',exact:true}).click();await page.locator('[name=theme]').selectOption('light');await page.getByRole('button',{name:'应用外观',exact:true}).click();await page.goto(receiptUrl);await page.getByText('材料已保存；尚未正式接收知识或启用语义。',{exact:true}).waitFor();
 const originalId=operation.receipt.materials[0].content.id;unlinkSync(join(dataDir,'contents',originalId,'payload'));await page.getByRole('link',{name:'下载运输原包',exact:true}).click();await page.getByRole('alert').filter({hasText:'原准确材料字节当前缺失'}).waitFor();await page.getByRole('alert').filter({hasText:'原准确材料字节当前缺失'}).scrollIntoViewIfNeeded();await shot('05-missing-original-light-1440.png','自有合成故障注入：原件缺失，历史回执保持，错误响应不作为原件');record.events.push({action:'synthetic_original_loss',contentId:originalId,originalReceiptPreserved:true,errorShown:true});
 record.formalKnowledgeAfter=(await page.request.get(host.origin+'/api/knowledge').then(r=>r.json())).totalReadable;if(record.formalKnowledgeBefore!==0||record.formalKnowledgeAfter!==0)throw Error('Material actions created unexpected formal knowledge');if(record.errors.length)throw Error('Product page errors observed');
 writeFileSync(join(out,'capture.json'),JSON.stringify(record,null,2)+'\n');writeFileSync('/workspace/artifacts/kc3-preparation/latest-capture-path.txt',out+'\n');console.log(JSON.stringify({out,source,build,images:record.screenshots.map(x=>({name:x.name,sha256:x.sha256})),formalKnowledgeCount:record.formalKnowledgeAfter},null,2));
}catch(e){record.failure=String(e);writeFileSync(join(out,'capture-failed.json'),JSON.stringify(record,null,2)+'\n');throw e;}
finally{await browser?.close();await host.close();}
