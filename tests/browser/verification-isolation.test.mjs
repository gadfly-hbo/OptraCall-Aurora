import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {openBrowser,closeBrowser} from './file-browser.mjs';

test('sequential fixtures at one exact origin cannot inherit browser state or routing',async t=>{
  const server=createServer((_,res)=>res.end('clean'));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const options={headless:true,executablePath:process.env.AURORA_BROWSER_EXECUTABLE||undefined};
  const first=await openBrowser(options);
  try{
    const c=await first.newContext(),p=await c.newPage();
    await c.route(origin+'/**',r=>r.fulfill({body:'intercepted'}));
    await p.goto(origin);
    assert.equal(await p.locator('body').innerText(),'intercepted');
    await p.evaluate(()=>{document.cookie='fixture=1';localStorage.setItem('fixture','1')});
    assert.equal((await c.cookies()).length,1);
    await first.newContext(); // Deliberately left to the fixture cleanup.
  }finally{await closeBrowser(first)}
  const next=await openBrowser(options);
  try{
    assert.equal(next===first,process.env.AURORA_VERIFY_REUSE==='1');
    assert.equal(next.contexts().length,0);
    const p=await next.newPage();
    await p.goto(origin);
    assert.equal(await p.locator('body').innerText(),'clean');
    assert.deepEqual(await p.evaluate(()=>[document.cookie,localStorage.getItem('fixture')]),['',null]);
  }finally{await closeBrowser(next)}
});

test('disconnect still fails and releases the listening socket and temporary directory',async t=>{
  const {mkdtempSync,existsSync,rmSync}=await import('node:fs');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const {chromium}=await import('playwright');
  const {afterFixture,fileBrowser}=await import('./file-browser.mjs');
  const pool=fileBrowser(opts=>chromium.launch(opts),true);
  const dir=mkdtempSync(join(tmpdir(),'browser-disconnect-'));
  const server=createServer((_,res)=>res.end('ready'));
  t.after(async()=>{
    if(server.listening)server.close();
    rmSync(dir,{recursive:true,force:true});
    await pool.stop();
  });
  let finish,browser;
  afterFixture({after(fn){finish=fn}},
    ()=>pool.release(browser),
    ()=>new Promise(resolve=>server.close(resolve)),
    ()=>rmSync(dir,{recursive:true,force:true}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await pool.open({headless:true,executablePath:process.env.AURORA_BROWSER_EXECUTABLE||undefined});
  await browser.close();
  await assert.rejects(finish(),/browser disconnected/);
  assert.equal(server.listening,false);
  assert.equal(existsSync(dir),false);
});
