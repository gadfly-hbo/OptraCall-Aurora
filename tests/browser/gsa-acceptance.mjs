import assert from 'node:assert/strict';
import {join} from 'node:path';
import {writeFileSync} from 'node:fs';

// Open the existing draft as the same owner in a fresh browser context for
// each device preference. Never seed business content or model replies here.
export async function reviewModes(browser,url,evidence){
 const modes=[];
 for(const [theme,width,height] of [['light',1440,960],['dark',1024,768],['system',390,844]]){
  const context=await browser.newContext({viewport:{width,height},colorScheme:'dark'});
  try{
   const tab=await context.newPage();tab.setDefaultTimeout(6000);
   const events=[],errors=[];
   tab.on('pageerror',e=>errors.push(e.message));
   tab.on('request',r=>{if(r.method()==='POST')events.push(new URL(r.url()).pathname)});
   await tab.addInitScript(theme=>localStorage.setItem('aurora.device',JSON.stringify({theme})),theme);
   await tab.goto(url);const actions=tab.locator('.gr-action');
   await actions.first().waitFor();
   assert.equal(await actions.count(),4);assert.equal(await tab.locator('.gr-group').count(),2);
   const check=async expected=>{
    await tab.waitForFunction(v=>document.documentElement.dataset.theme===v,expected);
    assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   };
   await check(theme==='light'?'light':'dark');
   await actions.first().focus();await tab.keyboard.press('Tab');
   assert(await actions.nth(1).evaluate(el=>document.activeElement===el));
   await tab.keyboard.press('Enter');const dialog=tab.getByRole('dialog');
   await dialog.waitFor();assert(await dialog.evaluate(el=>el.contains(document.activeElement)));
   if(evidence)await tab.screenshot({path:join(evidence,'mode-'+theme+'.png')});
   await tab.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   if(theme==='system'){await tab.emulateMedia({colorScheme:'light'});await check('light')}
   assert.deepEqual(errors,[]);
   assert(!events.some(path=>/\/assistant\/(send|review|submit|generate)$/.test(path)));
   modes.push({theme,width,height,events});
  }finally{await context.close()}
 }
 if(evidence)writeFileSync(join(evidence,'modes.json'),JSON.stringify(modes,null,2));
}
