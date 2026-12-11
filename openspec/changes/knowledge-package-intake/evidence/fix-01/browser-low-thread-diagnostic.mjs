// Local environment diagnostic only: public Chromium launch options. No product,
// vendor, fetch, assertion or timeout changes. Normal CI remains unchanged.
if(process.argv.some(v=>/\/tests\/browser\/[^/]+\.test\.mjs$/u.test(v))){
 const {chromium}=await import('/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs');
 const launch=chromium.launch.bind(chromium);
 chromium.launch=options=>launch({...options,args:[...(options?.args??[]),'--renderer-process-limit=1','--disable-gpu','--in-process-gpu','--single-process','--no-zygote','--num-raster-threads=1','--js-flags=--single-threaded']});
}
