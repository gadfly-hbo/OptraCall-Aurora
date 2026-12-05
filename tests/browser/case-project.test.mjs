import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { startLocalHost } from '../../src/server/local-host.ts';

async function builtHost(dataDir) {
  const child = spawn(process.execPath, ['dist/server/main.mjs'], { env: { ...process.env, AURORA_DATA_DIR: dataDir, AURORA_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = new Promise(resolve => child.once('exit', resolve));
  const origin = await new Promise((resolve, reject) => {
    let output = '', errors = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Built screenshot host readiness timeout')); }, 10_000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('Built screenshot host exited before ready: ' + errors)); });
    child.stderr.on('data', chunk => { errors += chunk; });
    child.stdout.on('data', chunk => { output += chunk; for (const line of output.split('\n').slice(0, -1)) {
      try { const event = JSON.parse(line); if (event.event === 'listening') { clearTimeout(timer); resolve(event.origin); } } catch { /* wait for complete listening event */ }
    } });
  });
  return { origin, async close() { child.kill('SIGTERM'); let timer; try { await Promise.race([exited, new Promise((_, reject) => { timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Built host stop timeout')); }, 5000); })]); } finally { clearTimeout(timer); } } };
}

async function fixture(t, options = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'aurora-cp-browser-'));
  const bundled = process.env.AURORA_BROWSER_BUNDLED === '1';
  const host = await (bundled ? builtHost(dataDir) : startLocalHost({ dataDir, port: 0 }));
  let browser;
  const errors = [];
  t.after(async () => { await browser?.close(); await host.close(); rmSync(dataDir, { recursive: true, force: true }); assert.deepEqual(errors, [], 'the real product must have no uncaught browser errors'); });
  const executablePath = process.env.AURORA_BROWSER_EXECUTABLE ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Asia/Shanghai', colorScheme: 'dark', ...options });
  const page = await context.newPage(); page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  async function shot(name) {
    const directory = process.env.AURORA_SCREENSHOT_DIR;
    if (directory) {
      await page.waitForFunction(() => { const sidebar = document.querySelector('.sidebar'); if (!sidebar) return true; const bounds = sidebar.getBoundingClientRect(); return window.innerWidth > 760 || sidebar.classList.contains('is-open') ? Math.abs(bounds.left) < .1 : bounds.right <= .1; });
      await page.waitForFunction(() => document.querySelectorAll('.notice-toast').length === 0);
      mkdirSync(directory, { recursive: true }); await page.screenshot({ path: join(directory, `${name}.png`), fullPage: true });
      const health = await (await page.request.get(host.origin + '/api/health')).json();
      const build = JSON.parse(readFileSync('dist/build.json', 'utf8'));
      for (const file of ['app.js', 'app.css']) {
        const response = await page.request.get(host.origin + '/assets/' + file);
        assert.equal(createHash('sha256').update(await response.body()).digest('hex'), build.client[file]);
      }
      writeFileSync(join(directory, `${name}.json`), JSON.stringify({ capturedAt: new Date().toISOString(), timezone: 'Asia/Shanghai', url: page.url(), viewport: page.viewportSize(), fullPage: true,
        browser: browser.version(), host: bundled ? 'production bundle' : 'TypeScript source host', health, build,
        theme: await page.locator('html').getAttribute('data-theme'), data: 'Synthetic only; created through the real product UI and persisted by HTTP/SQLite; no injected styles or fixture DB seeds.',
        sha256: createHash('sha256').update(readFileSync(join(directory, `${name}.png`))).digest('hex') }, null, 2) + '\n');
    }
  }
  async function createCase(name = '提升新客 30 日复购') {
    await page.goto(host.origin + '/cases');
    await page.getByRole('button', { name: '新建 Case', exact: true }).first().click();
    await page.locator('input[name=name]').fill(name);
    await page.locator('dialog summary').click();
    await page.locator('textarea[name=background]').fill('首购客户增长稳定，但第二次购买不足。持续查明原因、调整触达体验，并观察真实复购结果。');
    await page.locator('textarea[name=expectedOutcome]').fill('找到可验证的留存改进方向，并使新客 30 日复购率达到 22%。');
    await page.locator('input[name=owner]').fill('林悦');
    await page.locator('select[name=priority]').selectOption('high');
    await page.getByRole('button', { name: '创建 Case', exact: true }).click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    await page.getByRole('heading', { name, exact: true }).waitFor();
    return page.url().split('/').at(-1);
  }
  return { dataDir, host, browser, context, page, createCase, shot };
}

test('browser I02B: real decisions/feedback summary remain exact across correction, history and reload', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('决定与反馈的合成事项');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录决定', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('先完成小范围验证，再决定是否扩大投入');
  await page.locator('dialog [name=detail]').fill('保持其他议题决定独立。');
  await page.getByRole('button', { name: '保存决定', exact: true }).click();
  await page.locator('.case-record[data-kind=decision]').getByText('先完成小范围验证，再决定是否扩大投入', { exact: true }).waitFor();
  await page.getByRole('button', { name: '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('已收到本轮观察，业务效果仍待验证。');
  await page.locator('dialog [name=factAt]').fill('2026-12-04T10:30');
  await page.locator('dialog [name=detail]').fill('合成观察记录 · 固定期间');
  await shot('i02b-feedback-form-1440-light');
  await page.getByRole('button', { name: '保存并设为当前摘要', exact: true }).click();
  const summary = page.locator('.record-summary');
  await summary.getByText('采用反馈 v1', { exact: true }).waitFor();
  await shot('i02b-records-1440-light');
  await page.getByRole('button', { name: '概览', exact: true }).click();
  await page.getByRole('heading', { name: /当前有效决定/ }).waitFor(); await shot('i02b-overview-1440-light');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.locator('.case-record[data-kind=feedback]').getByRole('button', { name: '更正', exact: true }).click();
  await page.locator('dialog [name=content]').fill('更正后的观察内容，摘要不能自动替换。');
  await page.locator('dialog [name=reason]').fill('更正登记文本');
  await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  await summary.getByText(/来源已有 v2/).waitFor();
  assert.equal(await summary.getByText('已收到本轮观察，业务效果仍待验证。', { exact: true }).count(), 1);
  await page.reload(); await summary.getByText('采用反馈 v1', { exact: true }).waitFor();
  await summary.getByRole('button', { name: '查看采用的准确反馈', exact: true }).click();
  await page.locator('dialog').getByText('已收到本轮观察，业务效果仍待验证。', { exact: true }).waitFor();
  await shot('i02b-exact-reader-v1');
  await page.keyboard.press('Escape');
  assert.equal(await summary.getByRole('button', { name: '查看采用的准确反馈', exact: true }).evaluate(el => el === document.activeElement), true);
  await page.locator('.case-record[data-kind=feedback]').getByRole('button', { name: '不再采用', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('来源需要进一步核对');
  await page.getByRole('button', { name: '确认不再采用', exact: true }).click();
  await summary.getByText(/来源反馈已不再采用/).waitFor();
  await shot('i02b-summary-preserves-v1');
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('i02b-records-1024-light');
  await page.setViewportSize({ width: 390, height: 844 }); await shot('i02b-records-390-light');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.locator('select[name=theme]').selectOption('dark');
  await page.getByRole('button', { name: '应用外观', exact: true }).click();
  await shot('i02b-records-390-dark');
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('i02b-records-1024-dark');
  await page.setViewportSize({ width: 1440, height: 1000 }); await shot('i02b-records-1440-dark');
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.summary.record.version, 1); assert.equal(view.summary.currentState, 'inactive');
});

for (const recordKind of ['decision', 'feedback']) test(`browser I02B: unknown ${recordKind} save stays recoverable across closed/round states and navigation`, async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('原操作跨轮次恢复的合成事项');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: recordKind === 'decision' ? '记录决定' : '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('原轮次的准确观察');
  await page.locator('dialog [name=factAt]').fill('2026-12-03T14:00');
  await page.locator('dialog [name=detail]').fill('合成丢确认回执');
  const pattern = `**/api/cases/${caseId}/records`;
  await page.route(pattern, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fetch(); await route.abort('failed');
  });
  await page.getByRole('button', { name: recordKind === 'decision' ? '保存决定' : '保存观察', exact: true }).click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).waitFor();
  await shot(`i02b-unknown-${recordKind}`);
  await page.unroute(pattern); await page.keyboard.press('Escape'); await page.reload();
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('原轮次收尾'); await page.getByRole('button', { name: '确认结束', exact: true }).click();
  if (recordKind === 'feedback') {
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('开展下一轮'); await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  } else { await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor(); }
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name: /核对记录保存结果/ }).first().click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.item.round, recordKind === 'feedback' ? 2 : 1); if (recordKind === 'decision') assert.equal(view.item.status, 'closed'); assert.equal(view.records.length, 1); assert.equal(view.records[0].round, 1);
  assert.equal(await page.getByRole('button', { name: /核对记录保存结果/ }).count(), 0);
});

test('browser I02B: concurrent correction shows both texts, rebased draft survives reopen, and an explicit old summary stays exact', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('准确基准冲突与摘要选择');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('原始观察 v1'); await page.locator('dialog [name=factAt]').fill('2026-12-04T10:30');
  await page.locator('dialog [name=detail]').fill('原始来源'); await page.getByRole('button', { name: '保存并设为当前摘要', exact: true }).click();
  const card = page.locator('.case-record[data-kind=feedback]');
  await card.getByRole('button', { name: '更正', exact: true }).click();
  await page.locator('dialog [name=content]').fill('我的尚未提交更正'); await page.locator('dialog [name=detail]').fill('我的来源');
  await page.locator('dialog [name=reason]').fill('明确保留我的更正稿');
  const path = `${host.origin}/api/cases/${caseId}/records`, before = await (await page.request.get(path)).json();
  const external = await page.request.post(path, { headers: { Origin: host.origin, 'X-Aurora-Request': '1' }, data: {
    workspaceId: before.item.workspaceId, operationId: randomUUID(), expectedRevision: before.item.revision,
    action: 'correct', recordId: before.records[0].id, expectedVersion: 1, content: '其他窗口先保存的版本', detail: '另一份来源',
    factAt: '2026-12-03T12:00:00+08:00', reason: '另一个窗口的更正',
  } }); assert.equal(external.status(), 201);
  await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  await page.getByRole('button', { name: '读取当前基准与差异', exact: true }).click();
  await page.locator('dialog').getByText('其他窗口先保存的版本', { exact: true }).waitFor();
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '我的尚未提交更正'); await shot('i02b-conflict-preserves-both');
  await page.getByRole('button', { name: '已核对，继续使用我的稿件', exact: true }).click(); await page.keyboard.press('Escape');
  await card.getByRole('button', { name: '更正', exact: true }).click();
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '我的尚未提交更正');
  assert.equal(await page.locator('dialog [name=detail]').inputValue(), '我的来源');
  await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  await card.getByText('我的尚未提交更正', { exact: true }).waitFor();
  await card.getByRole('button', { name: '设为当前摘要', exact: true }).click();
  await page.getByRole('button', { name: '确认采用为当前摘要', exact: true }).click();
  await page.locator('.record-summary').getByText('采用反馈 v3', { exact: true }).waitFor();
  await card.getByRole('button', { name: '版本记录', exact: true }).click(); await page.getByRole('button', { name: 'v1', exact: true }).click();
  await page.locator('dialog').getByText('原始观察 v1', { exact: true }).waitFor();
  await page.getByRole('button', { name: '设此准确反馈为当前摘要', exact: true }).click();
  await page.getByRole('button', { name: '确认采用为当前摘要', exact: true }).click();
  await page.locator('.record-summary').getByText('采用反馈 v1', { exact: true }).waitFor();
  const after = await (await page.request.get(path)).json(); assert.equal(after.summary.record.version, 1);
  assert.equal(after.summary.latestVersion, 3); assert.equal(after.summaryChanges.length, 3);
});

test('browser I02B: closed fact entry and round-isolated drafts remain usable without restoring new-decision submission', async t => {
  const { page, host, createCase } = await fixture(t); const caseId = await createCase('原轮次草稿与事实准入');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录决定', exact: true }).click();
  await page.locator('dialog [name=content]').fill('旧轮未提交决定'); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '记录决定', exact: true }).click();
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '旧轮未提交决定'); await page.keyboard.press('Escape');
  const recordsPattern = `**/api/cases/${caseId}/records`;
  const oldSnapshot = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  await page.route(recordsPattern, route => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(oldSnapshot) }) : route.continue());
  await page.getByRole('button', { name: '结束 Case', exact: true }).click(); await page.locator('dialog [name=reason]').fill('先结束原轮次');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '记录决定', exact: true }).isDisabled(), true);
  await page.unroute(recordsPattern); await page.getByRole('button', { name: '核对记录更新', exact: true }).click();
  await page.getByRole('button', { name: '补录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('结束后的原要求事实补录'); await page.locator('dialog [name=factAt]').fill('2026-12-03T09:10');
  await page.locator('dialog [name=detail]').fill('旧轮观察记录'); await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.locator('.case-record[data-kind=feedback]').getByText('结束后的原要求事实补录', { exact: true }).waitFor();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click(); await page.locator('dialog [name=reason]').fill('开启新的推进轮');
  await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click(); await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '记录决定', exact: true }).click(); assert.equal(await page.locator('dialog [name=content]').inputValue(), '');
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.item.round, 2); assert.equal(view.records.length, 1); assert.equal(view.records[0].round, 1);
});

test('browser I02B: device storage failure preserves input and blocks an untrackable write until repaired', async t => {
  const { page, host, createCase } = await fixture(t); const caseId = await createCase('合成存储故障的原稿保全');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录反馈', exact: true }).first().click();
  await page.locator('dialog [name=content]').fill('不能丢失的观察输入'); await page.locator('dialog [name=factAt]').fill('2026-12-02T08:20');
  await page.locator('dialog [name=detail]').fill('合成来源');
  await page.evaluate(() => { window.syntheticRecordSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Synthetic quota failure', 'QuotaExceededError'); }; });
  let posts = 0; const pattern = `**/api/cases/${caseId}/records`;
  await page.route(pattern, route => { if (route.request().method() === 'POST') posts++; return route.continue(); });
  await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.locator('dialog').getByText(/尚未发出新的保存/).waitFor(); assert.equal(posts, 0);
  assert.equal(await page.locator('dialog [name=content]').inputValue(), '不能丢失的观察输入');
  const before = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json(); assert.equal(before.records.length, 0);
  await page.evaluate(() => { Storage.prototype.setItem = window.syntheticRecordSetItem; delete window.syntheticRecordSetItem; });
  await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.locator('.case-record[data-kind=feedback]').getByText('不能丢失的观察输入', { exact: true }).waitFor(); assert.equal(posts, 1);
});

test('browser I02B: a stale second window cannot erase another unknown original operation', async t => {
  const { page, context, host, createCase } = await fixture(t);
  const caseId = await createCase('两窗口原操作分别保全');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  const second = await context.newPage(); await second.goto(page.url());
  for (const window of [page, second]) {
    await window.getByRole('button', { name: '记录反馈', exact: true }).first().click();
    await window.locator('dialog [name=content]').fill(window === page ? '第一窗口已提交但回执未知' : '第二窗口过时稿件');
    await window.locator('dialog [name=factAt]').fill('2026-12-04T10:30');
    await window.locator('dialog [name=detail]').fill('合成双窗口来源');
  }
  const pattern = `**/api/cases/${caseId}/records`;
  await page.route(pattern, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fetch(); await route.abort('failed');
  });
  await page.getByRole('button', { name: '保存观察', exact: true }).click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).waitFor();
  await second.getByRole('button', { name: '保存观察', exact: true }).click();
  await second.getByRole('button', { name: '读取当前基准与差异', exact: true }).waitFor();
  await second.close(); await page.unroute(pattern); await page.keyboard.press('Escape'); await page.reload();
  await page.getByRole('button', { name: /核对记录保存结果.*第一窗口已提交/ }).click();
  await page.getByRole('button', { name: '核对原操作', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const view = await (await page.request.get(`${host.origin}/api/cases/${caseId}/records`)).json();
  assert.equal(view.records.length, 1); assert.equal(view.records[0].content, '第一窗口已提交但回执未知');
  assert.equal(await page.getByRole('button', { name: /核对记录保存结果/ }).count(), 0);
});

test('browser I02B: replacement/withdrawal trace exact originals and long plain records remain safe in narrow windows', async t => {
  const { page, host, createCase, shot } = await fixture(t); const caseId = await createCase('合成决定关系与准确原文');
  await page.getByRole('button', { name: '决策与反馈', exact: true }).click();
  await page.getByRole('button', { name: '记录决定', exact: true }).click();
  const originalText = '<img src=x onerror="window.syntheticRecordExecuted=true"> ' + '保留原文及准确版本。'.repeat(28);
  await page.locator('dialog [name=content]').fill(originalText); await page.locator('dialog [name=person]').fill('合成决定人'.repeat(25));
  await page.getByRole('button', { name: '保存决定', exact: true }).click();
  await page.locator('.case-record[data-kind=decision]').getByRole('button', { name: '以新决定替代', exact: true }).click();
  await page.locator('dialog [name=content]').fill('替代原选择的新决定'); await page.locator('dialog [name=reason]').fill('有新的经营依据');
  await page.getByRole('button', { name: '保存替代决定', exact: true }).click();
  const path = `${host.origin}/api/cases/${caseId}/records`, view = await (await page.request.get(path)).json();
  const old = view.records.find(r => r.state === 'replaced'), current = view.records.find(r => r.state === 'active');
  assert.ok(old && current);
  await page.locator(`[data-record-id="${old.id}"]`).getByRole('button', { name: '版本记录', exact: true }).click();
  await page.getByRole('button', { name: '查看替代决定 v1', exact: true }).click();
  await page.locator('dialog').getByText('替代原选择的新决定', { exact: true }).waitFor();
  await page.getByRole('button', { name: '查看被替代的准确决定 v1', exact: true }).click();
  await page.locator('dialog').getByText(originalText, { exact: true }).waitFor(); assert.equal(await page.locator('dialog img').count(), 0);
  assert.equal(await page.evaluate(() => window.syntheticRecordExecuted), undefined);
  await page.keyboard.press('Escape');
  const card = page.locator(`[data-record-id="${current.id}"]`);
  await card.getByRole('button', { name: '撤回', exact: true }).click(); await page.locator('dialog [name=reason]').fill('不再采用这项选择');
  await page.getByRole('button', { name: '确认撤回决定', exact: true }).click(); await card.getByText('已撤回', { exact: true }).waitFor();
  await card.getByRole('button', { name: '更正', exact: true }).click(); await page.locator('dialog [name=content]').fill('撤回后的纯登记纠错');
  await page.locator('dialog [name=reason]').fill('只更正，不恢复有效性'); await page.getByRole('button', { name: '保存更正版本', exact: true }).click();
  await card.getByText('撤回后的纯登记纠错', { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot('i02b-long-plain-record-390');
  const after = await (await page.request.get(path)).json(); assert.equal(after.records.find(r => r.id === current.id).state, 'withdrawn');
  const history = await (await page.request.get(`${path}/${old.id}`)).json(); assert.equal(history.versions.find(r => r.version === 1).content, originalText);
});

function caseStatusCommitted(label) {
  return [...document.querySelectorAll('.status-tools button')].some(button => button.textContent === label && button.classList.contains('active') && button.disabled);
}

test('browser: a pending status request is not mistaken for a committed selection before closing', async t => {
  const { page, host, createCase } = await fixture(t); const caseId = await createCase('状态保存后再结束的合成事项');
  let release, arrived;
  const held = new Promise(resolve => { release = resolve; });
  const received = new Promise(resolve => { arrived = resolve; });
  await page.route(`**/api/cases/${caseId}/status`, async route => {
    arrived(); await held;
    if (!page.isClosed()) await route.continue();
  });
  await page.getByRole('button', { name: '待观察', exact: true }).click();
  await received;
  try {
    assert.equal(await page.evaluate(caseStatusCommitted, '待观察'), false, 'busy disables both buttons before any status commit');
    const before = await (await page.request.get(`${host.origin}/api/cases/${caseId}`)).json();
    assert.equal(before.item.status, 'active');
  } finally { release(); }
  await page.waitForFunction(caseStatusCommitted, '待观察');
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('dialog [name=reason]').fill('已核状态保存后结束');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor();
  const after = await (await page.request.get(`${host.origin}/api/cases/${caseId}`)).json();
  assert.equal(after.item.status, 'closed');
});

test('browser: real C/P save, reload, close/reopen, responsive light/dark and keyboard focus', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  await page.goto(host.origin + '/cases');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light', 'first use stays light even when system is dark');
  await shot('empty-cases-1440');
  const caseId = await createCase();
  await shot('case-overview-1440-light');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  assert.equal(await page.locator('input[name=name]').evaluate(element => element === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog').count(), 0);
  await page.getByRole('button', { name: '项目 0', exact: true }).click();
  await page.getByRole('button', { name: '新建项目', exact: true }).first().click();
  await page.locator('input[name=name]').fill('首购后触达体验改版');
  await page.locator('dialog summary').click();
  await page.locator('textarea[name=scope]').fill('交付一套可试点的首购后触达方案与组件。');
  await page.locator('textarea[name=expectedDelivery]').fill('形成可验证的触达方案，并保留试点反馈。');
  await page.locator('input[name=dueDate]').fill('2026-12-18');
  await page.getByRole('button', { name: '创建项目', exact: true }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  await page.getByRole('heading', { name: '首购后触达体验改版', exact: true }).waitFor();
  const projectId = page.url().split('/').at(-1);
  await page.reload(); await page.getByRole('heading', { name: '首购后触达体验改版', exact: true }).waitFor();
  await shot('project-1440-light');
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('project-1024-light');
  await page.setViewportSize({ width: 390, height: 844 }); await shot('project-390-light');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'narrow view must not overflow horizontally');
  await page.getByRole('button', { name: '打开导航', exact: true }).click();
  await page.getByRole('button', { name: '关闭导航', exact: true }).click();
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.locator('select[name=theme]').selectOption('dark');
  await page.getByRole('button', { name: '应用外观', exact: true }).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await shot('project-390-dark');
  await page.setViewportSize({ width: 1024, height: 900 }); await shot('project-1024-dark');
  await page.setViewportSize({ width: 1440, height: 1000 }); await shot('project-1440-dark');
  await page.reload(); await page.getByRole('heading', { name: '首购后触达体验改版', exact: true }).waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.getByRole('button', { name: '结束项目', exact: true }).click();
  await page.locator('select[name=outcome]').selectOption('terminated');
  await page.locator('textarea[name=reason]').fill('本轮试点结束，保留项目事实。');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '恢复项目', exact: true }).waitFor();
  await page.getByRole('button', { name: '恢复项目', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('依据复盘开始第二轮。');
  await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.goto(`${host.origin}/cases/${caseId}`); await page.getByRole('button', { name: '待观察', exact: true }).click();
  await page.waitForFunction(caseStatusCommitted, '待观察');
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('有在途项目，明确结束本轮验证。'); await shot('close-case-1440-dark');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).waitFor();
  const project = await (await page.request.get(`${host.origin}/api/projects/${projectId}`)).json();
  assert.equal(project.item.status, 'active', 'closing Case must not close Project');
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('明确开启新一轮验证。');
  await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '历史', exact: true }).click();
  await page.getByText('有在途项目，明确结束本轮验证。', { exact: true }).first().waitFor();
  await shot('case-history-1440-dark');
  await page.goto(host.origin + '/cases'); await shot('cases-1440-dark');
});

test('browser: conflict keeps draft and applies only explicitly edited fields against reviewed current revision', async t => {
  const { page, context, host, createCase, shot } = await fixture(t);
  const id = await createCase('并发核验事项');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('我保留的名称输入');
  const other = await context.newPage(); other.setDefaultTimeout(6000);
  await other.goto(`${host.origin}/cases/${id}`);
  await other.getByRole('button', { name: '编辑事项', exact: true }).click();
  await other.locator('textarea[name=background]').fill('另一窗口已保存的新背景');
  await other.getByRole('button', { name: '保存修改', exact: true }).click();
  await other.locator('dialog').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '采用当前修订作为保存基准', exact: true }).waitFor();
  assert.equal(await page.locator('input[name=name]').inputValue(), '我保留的名称输入');
  await shot('conflict-1440-light');
  await page.getByRole('button', { name: '采用当前修订作为保存基准', exact: true }).click();
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('heading', { name: '我保留的名称输入', exact: true }).waitFor();
  const current = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(current.item.background, '另一窗口已保存的新背景');
});

test('browser: lost response after real commit preserves pending operation across reload and resolves without duplicate writes', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const id = await createCase('丢确认核验事项');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('已提交但确认丢失');
  await page.route(`**/api/cases/${id}/update`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  assert.equal(await page.locator('input[name=name]').inputValue(), '已提交但确认丢失');
  await shot('unknown-save-1440-light');
  await page.reload(); await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const detail = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(detail.item.revision, 2); assert.equal(detail.item.name, '已提交但确认丢失');
  assert.equal(detail.events.filter(event => event.action === 'updated').length, 1);
});

test('browser: explicit/system/invalid appearance preferences persist independently of business changes', async t => {
  const { page, host, createCase } = await fixture(t);
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.locator('select[name=theme]').selectOption('system');
  await page.getByRole('button', { name: '应用外观', exact: true }).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await createCase('外观与业务分别保存');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('aurora.theme'))), 'system');
  await page.evaluate(() => localStorage.setItem('aurora.theme', '"invalid"'));
  await page.emulateMedia({ colorScheme: 'dark' }); await page.reload();
  await page.getByRole('heading', { name: '外观与业务分别保存', exact: true }).waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
});

test('browser: failed refresh keeps readable detail and offers an explicit retry; narrow navigation traps and returns focus', async t => {
  const { page, createCase } = await fixture(t);
  const id = await createCase('读取失败保全事项');
  await page.route(`**/api/cases/${id}`, route => route.abort('failed'), { times: 1 });
  await page.getByRole('button', { name: '待观察', exact: true }).click();
  await page.getByRole('button', { name: '重试读取', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: '读取失败保全事项', exact: true }).isVisible(), true);
  assert.equal(await page.getByText('首购客户增长稳定，但第二次购买不足。持续查明原因、调整触达体验，并观察真实复购结果。', { exact: true }).isVisible(), true);
  await page.getByRole('button', { name: '重试读取', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('[role=alert]') && [...document.querySelectorAll('.status-tools button')].some(button => button.textContent === '待观察' && button.disabled));
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = page.getByRole('button', { name: '打开导航', exact: true });
  await trigger.click(); await page.keyboard.press('Tab');
  assert.equal(await page.locator('.sidebar').evaluate(element => element.contains(document.activeElement)), true);
  await page.keyboard.press('Escape');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
});

test('browser: persisted long plain text wraps in detail and narrow directory without HTML execution', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const name = 'Name'.repeat(50);
  const id = await createCase(name);
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  const background = '<img src=x onerror="window.injected=true">' + 'LongUnbrokenText'.repeat(80) + '\n第二段背景';
  await page.locator('textarea[name=background]').fill(background);
  const owner = 'Owner'.repeat(40);
  await page.locator('input[name=owner]').fill(owner);
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  await page.reload(); await page.getByText(background, { exact: true }).waitFor();
  assert.equal(await page.locator('.purpose img').count(), 0);
  assert.equal(await page.evaluate(() => window.injected), undefined);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('long-case-390-light');
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name, exact: true }).first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: '卡片视图', exact: true }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(`${host.origin}/cases/${id}`);
  await page.getByRole('button', { name: '历史', exact: true }).click();
  await page.locator('.history-entry summary').first().click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: '项目 0', exact: true }).click();
  await page.getByRole('button', { name: '新建项目', exact: true }).first().click();
  const projectName = 'Project'.repeat(28);
  await page.locator('input[name=name]').fill(projectName);
  await page.getByRole('button', { name: '创建项目', exact: true }).click();
  await page.getByRole('heading', { name: projectName, exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('long-project-390-light');
  await page.goto(host.origin + '/cases?type=projects');
  await page.getByRole('button', { name: projectName, exact: true }).first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: '卡片视图', exact: true }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('long-project-cards-390-light');
  const detail = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(detail.item.background, background);
  assert.equal(detail.item.owner.name, owner);
});

test('browser: directory cards and Project list retain required priority, due date and recent change', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const id = await createCase('目录字段核验');
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name: '卡片视图', exact: true }).click();
  const card = page.locator('.root-card').first();
  assert.match(await card.innerText(), /高/);
  assert.match(await card.innerText(), /最近变化/);
  await shot('case-cards-1440-light');
  await page.goto(`${host.origin}/cases/${id}`);
  await page.getByRole('button', { name: '项目 0', exact: true }).click();
  await page.getByRole('button', { name: '新建项目', exact: true }).first().click();
  await page.locator('input[name=name]').fill('日期与最近变化');
  await page.locator('dialog summary').click();
  await page.locator('input[name=dueDate]').fill('2026-12-18');
  await page.getByRole('button', { name: '创建项目', exact: true }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  await page.goto(host.origin + '/cases?type=projects');
  assert.match(await page.locator('tbody tr').first().innerText(), /2026\/12\/18/);
  assert.equal(await page.getByRole('columnheader', { name: '最近变化', exact: true }).count(), 1);
  assert.ok(await page.locator('tbody .time-column time').first().getAttribute('datetime'));
  await page.getByRole('button', { name: '卡片视图', exact: true }).click();
  assert.match(await card.innerText(), /2026\/12\/18/);
  assert.match(await card.innerText(), /最近变化/);
  await shot('project-cards-1440-light');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('project-cards-390-light');
});

test('browser: duplicate Case/Project names warn without blocking distinct durable identities', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const caseId = await createCase('同名 Ｃａｓｅ');
  await page.goto(host.origin + '/cases');
  await page.getByRole('button', { name: '新建 Case', exact: true }).first().click();
  await page.locator('input[name=name]').fill('同名 Case');
  assert.equal(await page.locator('dialog [role=status]').filter({ hasText: '已有同名事项' }).count(), 1);
  await shot('duplicate-case-1440-light');
  await page.getByRole('button', { name: '创建 Case', exact: true }).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  assert.notEqual(page.url().split('/').at(-1), caseId);
  const ids = [];
  for (let i = 0; i < 2; i++) {
    await page.goto(`${host.origin}/cases/${caseId}`);
    await page.getByRole('button', { name: /^项目 \d+$/ }).click();
    await page.getByRole('button', { name: '新建项目', exact: true }).first().click();
    await page.locator('input[name=name]').fill('同名 Project');
    if (i === 1) { assert.equal(await page.locator('dialog [role=status]').filter({ hasText: '已有同名项目' }).count(), 1); await shot('duplicate-project-1440-light'); }
    await page.getByRole('button', { name: '创建项目', exact: true }).click();
    await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
    ids.push(page.url().split('/').at(-1));
  }
  assert.notEqual(ids[0], ids[1]);
  const data = await (await page.request.get(host.origin + '/api/management')).json();
  assert.equal(data.cases.length, 2); assert.equal(data.projects.length, 2);
});

test('browser: round-bound drafts isolate old input while UNKNOWN keeps its exact original operation across rounds', async t => {
  const { page, host, createCase } = await fixture(t);
  const caseId = await createCase('轮次草稿核验');
  await page.getByRole('button', { name: '项目 0', exact: true }).click();
  await page.getByRole('button', { name: '新建项目', exact: true }).first().click();
  await page.locator('input[name=name]').fill('轮次草稿项目');
  await page.getByRole('button', { name: '创建项目', exact: true }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  const projectId = page.url().split('/').at(-1);
  const workspaceId = (await (await page.request.get(host.origin + '/api/workspace')).json()).workspace.id;
  async function command(path, fields) {
    const response = await page.request.post(host.origin + path, { headers: { Origin: host.origin, 'X-Aurora-Request': '1' }, data: { workspaceId, operationId: crypto.randomUUID(), ...fields } });
    assert.equal(response.status(), 200); return (await response.json()).item;
  }
  await page.getByRole('button', { name: '结束项目', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('只属于第一轮的普通草稿');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await command(`/api/projects/${projectId}/close`, { expectedRevision: 1, outcome: 'terminated', reason: '另一窗口结束第一轮' });
  await command(`/api/projects/${projectId}/reopen`, { expectedRevision: 2, reason: '另一窗口重开第二轮' });
  await page.reload(); await page.getByText('第 2 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '结束项目', exact: true }).click();
  assert.equal(await page.locator('textarea[name=reason]').inputValue(), '');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '编辑项目', exact: true }).click();
  await page.locator('input[name=name]').fill('已提交的第二轮名称');
  await page.route(`**/api/projects/${projectId}/update`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await command(`/api/projects/${projectId}/close`, { expectedRevision: 4, outcome: 'completed', reason: '另一窗口结束第二轮' });
  await command(`/api/projects/${projectId}/reopen`, { expectedRevision: 5, reason: '第三轮开始' });
  await page.reload(); await page.getByText('第 3 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '编辑项目', exact: true }).click();
  assert.equal(await page.locator('input[name=name]').inputValue(), '已提交的第二轮名称');
  assert.equal(await page.locator('input[name=name]').isDisabled(), true);
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  const detail = await (await page.request.get(`${host.origin}/api/projects/${projectId}`)).json();
  assert.equal(detail.item.round, 3); assert.equal(detail.item.revision, 6);
  assert.equal(detail.events.filter(event => event.action === 'updated').length, 1);
  assert.equal(detail.item.caseId, caseId);
  await page.getByRole('button', { name: '编辑项目', exact: true }).click();
  await page.locator('input[name=name]').fill('从未提交的第三轮输入');
  await page.route(`**/api/projects/${projectId}/update`, route => route.abort('failed'), { times: 1 });
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await command(`/api/projects/${projectId}/close`, { expectedRevision: 6, outcome: 'terminated', reason: '结束第三轮' });
  await command(`/api/projects/${projectId}/reopen`, { expectedRevision: 7, reason: '第四轮开始' });
  await page.reload(); await page.getByText('第 4 轮推进', { exact: true }).waitFor();
  await page.getByRole('button', { name: '编辑项目', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.getByText('原操作未提交。旧输入仍保留，请关闭后重新打开当前表单。', { exact: false }).waitFor();
  assert.equal(await page.locator('input[name=name]').isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: '保存修改', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: '采用当前修订作为保存基准', exact: true }).count(), 0);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '编辑项目', exact: true }).click();
  assert.equal(await page.locator('input[name=name]').inputValue(), '已提交的第二轮名称');
  assert.equal(await page.locator('input[name=name]').isDisabled(), false);
});

test('browser: pending lifecycle and edit receipts stay reachable after refresh changes available actions', async t => {
  const { page, host, createCase, shot } = await fixture(t);
  const id = await createCase('生命周期待核入口');
  async function drop(action) { await page.route(`**/api/cases/${id}/${action}`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 }); }
  async function recover(label) {
    await page.reload();
    await page.getByRole('button', { name: label, exact: false }).waitFor();
    await shot(`pending-${label.includes('结束') ? 'close' : 'reopen'}-1440-light`);
    await page.getByRole('button', { name: label, exact: false }).click();
    await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
    await page.locator('dialog').waitFor({ state: 'detached' });
  }
  await drop('close');
  await page.getByRole('button', { name: '结束 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('结束已落盘但确认丢失');
  await page.getByRole('button', { name: '确认结束', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await recover('核对结束 Case 原结果');
  await drop('reopen');
  await page.getByRole('button', { name: '重新推进 Case', exact: true }).click();
  await page.locator('textarea[name=reason]').fill('重开已落盘但确认丢失');
  await page.getByRole('button', { name: '确认重开新一轮', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await recover('核对重新推进 Case 原结果');
  await drop('update');
  await page.getByRole('button', { name: '编辑事项', exact: true }).click();
  await page.locator('input[name=name]').fill('编辑确认丢失后又被结束');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  const workspaceId = (await (await page.request.get(host.origin + '/api/workspace')).json()).workspace.id;
  const response = await page.request.post(`${host.origin}/api/cases/${id}/close`, { headers: { Origin: host.origin, 'X-Aurora-Request': '1' }, data: { workspaceId, operationId: crypto.randomUUID(), expectedRevision: 4, outcome: 'terminated', reason: '另一窗口结束第二轮' } });
  assert.equal(response.status(), 200);
  await recover('核对编辑 Case 原结果');
  const detail = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(detail.item.revision, 5); assert.equal(detail.item.status, 'closed');
  assert.equal(detail.events.filter(event => event.action === 'closed').length, 2);
  assert.equal(detail.events.filter(event => event.action === 'reopened').length, 1);
  assert.equal(detail.events.filter(event => event.action === 'updated').length, 1);
});

test('browser: pending creation stays reachable from directory and after its parent closes', async t => {
  const { page, host } = await fixture(t);
  await page.goto(host.origin + '/cases');
  await page.route('**/api/cases', async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '新建 Case', exact: true }).first().click();
  await page.locator('input[name=name]').fill('创建回执待核');
  await page.getByRole('button', { name: '创建 Case', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: '核对新建 Case 原结果', exact: false }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').at(-1);
  await page.getByRole('button', { name: '项目 0', exact: true }).click();
  await page.getByRole('button', { name: '新建项目', exact: true }).first().click();
  await page.locator('input[name=name]').fill('父级结束后仍可核对');
  await page.route('**/api/projects', async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '创建项目', exact: true }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).waitFor();
  const workspaceId = (await (await page.request.get(host.origin + '/api/workspace')).json()).workspace.id;
  const response = await page.request.post(`${host.origin}/api/cases/${id}/close`, { headers: { Origin: host.origin, 'X-Aurora-Request': '1' }, data: { workspaceId, operationId: crypto.randomUUID(), expectedRevision: 1, outcome: 'terminated', reason: '另一窗口结束父Case' } });
  assert.equal(response.status(), 200);
  await page.reload();
  await page.getByRole('button', { name: '核对新建项目原结果', exact: false }).click();
  await page.getByRole('button', { name: '核对原结果并重试', exact: true }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  const data = await (await page.request.get(host.origin + '/api/management')).json();
  assert.equal(data.cases.length, 1); assert.equal(data.projects.length, 1);
  assert.equal(data.cases[0].status, 'closed'); assert.equal(data.projects[0].status, 'active');
});

test('browser: UNKNOWN quick status remains reachable after ordinary in-app navigation', async t => {
  const { page, host, createCase } = await fixture(t);
  const id = await createCase('状态待核导航');
  await page.route(`**/api/cases/${id}/status`, async route => { await route.fetch(); await route.abort('failed'); }, { times: 1 });
  await page.getByRole('button', { name: '待观察', exact: true }).click();
  await page.getByRole('button', { name: /核对原结果并重试|核对原推进状态结果/ }).waitFor();
  await page.locator('.primary-nav').getByRole('button', { name: 'Case', exact: true }).click();
  const recovery = page.getByRole('button', { name: /核对原结果并重试|核对原推进状态结果/ });
  assert.equal(await recovery.count(), 1);
  await recovery.click();
  const detail = await (await page.request.get(`${host.origin}/api/cases/${id}`)).json();
  assert.equal(detail.item.status, 'observing'); assert.equal(detail.item.revision, 2);
  assert.equal(detail.events.filter(event => event.action === 'status_changed').length, 1);
});
