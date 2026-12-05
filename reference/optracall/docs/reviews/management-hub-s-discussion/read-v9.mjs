import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = '/workspace/OptraCall';
const out = path.join(root, 'docs/reviews/management-hub-s-discussion');
const demo = path.join(root, 'docs/prototypes/management-hub-v9');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const snapshot = async () => {
  const files = (await readdir(demo)).map(name => path.join(demo, name));
  files.push(...['docs/OptraCall_产品讨论稿_v0.5.md', 'docs/OptraCall_功能模块清单_v0.1.md', 'openspec/changes/management-hub-assistant-a-v9/spec.md'].map(name => path.join(root, name)));
  return Object.fromEntries(await Promise.all(files.map(async p => [path.relative(root, p), hash(await readFile(p))])));
};
const before = await snapshot();
const browser = await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const context = await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'light'});
const page = await context.newPage();
const errors = [], observations = [];
page.on('pageerror', error => errors.push(String(error)));
await context.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:3007' ? route.continue() : route.abort());
const shot = async (file, note) => { await page.screenshot({path:path.join(out,file),fullPage:true}); observations.push({file,note,actuallyViewed:false}); };
let report;
try {
  const response = await page.goto('http://127.0.0.1:3007/#management');
  const loaded = hash(await response.body());
  await page.locator('.asset-strategy-card').waitFor();
  await shot('01-strategy-directory.png','正常战略页：当前采用v2、关联目标2、推进中的Case数量和三个入口。');
  await page.locator('[data-action="management-receive-strategy"]').click();
  const intakeFields = await page.locator('form[data-form="management-save-strategy"]').evaluate(form => [...form.elements].filter(el=>el.name).map(el=>({name:el.name,value:el.type==='checkbox'?el.checked:el.value,required:el.required})));
  await shot('02-strategy-intake.png','接收弹窗默认期间2027年、负责人林悦；外部已确认勾选；本次只阅读不提交。');
  await page.keyboard.press('Escape');
  await page.locator('[data-action="management-strategy-history"]').click();
  await shot('03-strategy-history.png','版本记录：v2当前采用/v1历史；标题期间使用当前战略，历史行只有日期/原因。');
  await page.locator('[data-action="asset-open"][data-version="1"]').click();
  await shot('04-strategy-v1-reader.png','准确v1阅读器：旧正文缺失时提示缺失，未拿v2正文替代；元数据未知也不补当前值。');
  await page.keyboard.press('Escape');
  await page.locator('[data-action="management-revise-strategy"]').click();
  const revisionFields = await page.locator('form[data-form="management-save-strategy"]').evaluate(form => [...form.elements].filter(el=>el.name).map(el=>({name:el.name,value:el.type==='checkbox'?el.checked:el.value})));
  await shot('05-strategy-revision.png','修订弹窗沿当前方案及资产正文预填；保存为v3；不提交。');
  await page.keyboard.press('Escape');
  await page.locator('.asset-strategy-relations [data-action="management-tab"]').click();
  await shot('06-related-goals-tab.png','关联目标按钮只切目标与进展页签，显示全部目标，无所选战略筛选。');
  const after = await snapshot();
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Frozen input changed during discussion reading');
  report = {scope:'S讨论前的小量正常入口实际阅读，非新版实现或生产验收；无业务提交/模型/外部服务调用。',url:'http://127.0.0.1:3007/#management',htmlSha256:loaded,htmlBytes:(await readFile(path.join(demo,'index.html'))).length,sourceFiles:63,documents:3,sourceBefore:before,sourceAfter:after,sourceStable:true,intakeFields,revisionFields,observations,errors};
} finally { await context.close(); await browser.close(); }
await writeFile(path.join(out,'read-observations.json'),JSON.stringify({...report,browserClosed:true},null,2)+'\n');
console.log(JSON.stringify({sourceStable:report.sourceStable,htmlSha256:report.htmlSha256,screenshots:observations.length,errors,browserClosed:true}));
