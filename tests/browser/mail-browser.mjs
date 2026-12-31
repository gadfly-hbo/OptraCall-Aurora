import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mailHost} from './mail-host.mjs';
import {openBrowser,closeBrowser,afterFixture} from './file-browser.mjs';

// The Host and its root always belong to one case, even if launching a
// browser or creating the first page fails. Only the file may own a browser.
export async function mailBrowser(t,prefix,observe=()=>{},{start=mailHost,open=openBrowser}={}){
 const dir=mkdtempSync(join(tmpdir(),prefix));
 let host,browser;
 afterFixture(t,()=>closeBrowser(browser),()=>host?.close(),
  ()=>rmSync(dir,{recursive:true,force:true}),observe);
 host=await start(dir);
 browser=await open({executablePath:process.env.AURORA_BROWSER_EXECUTABLE});
 return {dir,host,browser};
}
