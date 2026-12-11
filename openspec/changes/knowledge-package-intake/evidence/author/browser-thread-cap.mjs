// Cloud-only validation adapter. No application/SDK source is changed.
// Keep existing assertions, timeouts, executable selection and real browser IO.
// The normal CI runs without this import or these local renderer/GPU limits.
if(process.argv.some(value=>/\/tests\/browser\/[^/]+\.test\.mjs$/u.test(value))){
 const {chromium}=await import('/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs');
 const launch=chromium.launch.bind(chromium);
 chromium.launch=options=>launch({...options,args:[...(options?.args??[]),'--renderer-process-limit=1','--disable-gpu','--in-process-gpu']});
}
