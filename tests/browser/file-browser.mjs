import assert from 'node:assert/strict';
import {after} from 'node:test';
import {chromium} from 'playwright';

// Only for sequential fixtures in one Node test file. Never share a context or Host.
export function fileBrowser(launch,reuse){
  let browser,options,busy=false;
  function idle(){
    assert.ok(browser.isConnected(),'browser disconnected');
    assert.equal(browser.contexts().length,0,'browser context leaked');
  }
  return {
    async open(input){
      if(!reuse)return launch(input);
      assert.ok(!busy,'browser fixture overlap');
      if(browser)assert.deepEqual(input,options,'changed launch options');
      busy=true;
      if(!browser){
        options=structuredClone(input);
        browser=await launch(input);
      }
      idle();
      return browser;
    },
    async release(current){
      if(!current)return; // Fixture initialization failed before launch.
      if(!reuse)return current.close();
      assert.ok(busy&&current===browser,'unexpected browser release');
      // Include popups and any additional contexts created by the same case.
      await Promise.all(browser.contexts().map(context=>context.close()));
      idle();
      busy=false;
    },
    async stop(){
      if(browser)await browser.close();
    }
  };
}

const fixture=fileBrowser(options=>chromium.launch(options),process.env.AURORA_VERIFY_REUSE==='1');
export const {open:openBrowser,release:closeBrowser}=fixture;
after(()=>fixture.stop());

// Register before asynchronous setup. A failed observation or crashed browser
// must not strand the Host, a synthetic provider or another pending fixture.
export function afterFixture(t,...steps){
  t.after(async()=>{
    const errors=[];
    for(const [i,step] of steps.entries()){
      try{await step()}catch(error){
        errors.push(error);
        // node:test can report only the primary failure. Record the failing
        // operation separately without copying private exception text.
        const label=step.name||'step '+(i+1);
        try{t.diagnostic?.('fixture cleanup failed: '+label)}catch(e){errors.push(e)}
      }
    }
    if(errors.length===1)throw errors[0];
    if(errors.length)throw new AggregateError(errors,'fixture cleanup failed');
  });
}
