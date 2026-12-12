import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {refsReadingEvidence} from './refs-reading-evidence.mjs';

test('WH author pre-coding actual frozen04 search, reminders, workspace and help navigation',{timeout:90000},async t=>{
 const html=readFileSync(new URL('../../reference/ui/case-gsa-04/candidate/OptraCall-Aurora-侧栏与星图全屏-候选04.html',import.meta.url)),frozenSHA256=createHash('sha256').update(html).digest('hex');
 assert.equal(frozenSHA256,'d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2');
 const server=createServer((req,res)=>{if(req.url!=='/'){res.writeHead(404).end();return;}res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);});let browser;
 t.after(async()=>{try{await browser?.close();}finally{if(server.listening)await new Promise(ok=>server.close(ok));}});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const executablePath=process.env.AURORA_BROWSER_EXECUTABLE??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});page.setDefaultTimeout(8000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const identity={sourceCommit:process.env.GITHUB_SHA??null,frozenSHA256,browser:browser.version(),node:process.version,identity:'WH pre-coding actual unchanged frozen04; prototype-only synthetic state, not product evidence'};
 const shot=name=>refsReadingEvidence(page,'wh-frozen-'+name,identity);
 const action=name=>page.locator(`[data-action="${name}"]:visible`).first();
 await page.goto('http://127.0.0.1:'+server.address().port);await shot('mail-initial-1440');
 await action('open-search').click();await page.locator('#w-global-search-input').waitFor();await shot('search-default-1440');
 await page.locator('#w-global-search-input').fill('任务');await page.locator('[data-w-search-option="includeBody"]').check();await page.locator('[data-w-search-option="includeHistory"]').check();await shot('search-body-history-1440');
 await page.locator('[data-action="w-search-type"][data-value="knowledge"]').click();await shot('search-knowledge-1440');
 await page.setViewportSize({width:390,height:844});await shot('search-390');await action('close-search').click();await page.setViewportSize({width:1440,height:1000});
 await action('notifications').click();await action('inbox-close').waitFor();await shot('reminders-default-1440');
 await page.locator('[data-action="inbox-scope"][data-value="all"]').click();await shot('reminders-all-1440');
 const read=action('inbox-read');if(await read.count())await read.click();
 const hide=action('inbox-hide');if(await hide.count())await hide.click();
 await page.locator('[data-action="inbox-view"][data-value="hidden"]').click();await shot('reminders-hidden-1440');
 const restore=action('inbox-restore');if(await restore.count())await restore.click();
 await page.setViewportSize({width:390,height:844});await shot('reminders-390');await action('inbox-close').click();await page.setViewportSize({width:1440,height:1000});
 await action('workspace-info').click();await page.locator('form[data-form="workspace-save"]').waitFor();await shot('workspace-original-1440');await page.keyboard.press('Escape');
 await action('demo-help').click();await shot('help-guide-1440');
 const guide=action('help-open-guide');if(await guide.count()){await guide.click();await shot('help-exact-guide-1440');}
 const tour=action('help-start-onboarding');if(await tour.count()){await tour.click();await shot('help-onboarding-1440');const skip=action('help-skip-onboarding');if(await skip.count())await skip.click();else await page.keyboard.press('Escape');}
 await page.setViewportSize({width:390,height:844});await shot('help-390');
 await page.setViewportSize({width:1440,height:1000});await page.locator('[data-action="mail-folder"][data-folder="inbox"]').first().click();await page.locator('[data-mail-view-switch]').selectOption('cases');await shot('case-directory-final04-1440');
 await page.locator('.ct-case-card [data-go^="case/"]').first().click();await shot('case-gsa-final04-1440');await page.locator('.ct-page').last().evaluate(e=>e.scrollIntoView({block:'end'}));await page.mouse.wheel(0,620);await shot('case-gsa-lower-final04-1440');
 const end=page.locator('[data-action="close-case"]:visible');const visibleCloseCount=await end.count();if(visibleCloseCount){await end.first().click();await shot('case-close-final04-1440');await page.keyboard.press('Escape');}
 await page.setViewportSize({width:390,height:844});await shot('case-gsa-final04-390');console.log('WH_REMAINING_FROZEN_UI '+JSON.stringify({visibleCloseCount,recommendationVisible:await page.locator('[data-action="home-recommend-collapse"]:visible').count(),note:'Only visible final04 controls operated. Hidden old Home/close modules were not invoked or reactivated.'}));
 await page.setViewportSize({width:1440,height:1000});await page.locator('[data-action="mail-folder"][data-folder="inbox"]').first().click();await page.locator('[data-mail-view-switch]').selectOption('tasks');await shot('task-center-final04-1440');const taskLink=page.locator('[data-go^="task/"]:visible').first(),taskTitle=(await taskLink.innerText()).trim();await taskLink.click();await page.getByRole('heading',{name:taskTitle,exact:true}).waitFor();await shot('task-detail-final04-1440');await page.setViewportSize({width:390,height:844});await shot('task-detail-final04-390');await page.setViewportSize({width:1440,height:1000});await page.locator('[data-go="tasks"]:visible').first().click();await page.getByRole('heading',{name:'任务中心',exact:true}).waitFor();await page.locator('[data-go^="task/"]').filter({hasText:'分析新客流失的主要原因'}).first().click();await page.getByRole('heading',{name:'分析新客流失的主要原因',exact:true}).waitFor();await shot('manual-task-detail-final04-1440');await page.setViewportSize({width:390,height:844});await shot('manual-task-detail-final04-390');
 await page.setViewportSize({width:1440,height:1000});await page.locator('[data-go="knowledge"]:visible').first().click();await page.locator('.kk-page').waitFor();await page.locator('[data-action="k-open"]:visible').first().click();await page.locator('.kk-read').waitFor();await shot('knowledge-reader-final04-1440');await page.locator('[data-action="k-history"]:visible').first().click();await page.locator('.kk-history').waitFor();await shot('knowledge-history-final04-1440');await page.setViewportSize({width:390,height:844});await shot('knowledge-history-final04-390');
 assert.deepEqual(errors,[]);console.log('WH_FROZEN_AUTHOR_READING_OK '+JSON.stringify({...identity,errors,actualDOMActions:true,viewedByAuthor:'pending original PNG inspection after actual run; script alone is not reading completion'}));
});
