// Local-only public launch limits; preserve normal multi-process browser
// contexts, product/network, assertions and original timeouts. CI unchanged.
if(process.argv.some(v=>/\/tests\/browser\/[^/]+\.test\.mjs$/u.test(v))){
 const {chromium}=await import('/workspace/OptraCall-Aurora/node_modules/playwright/index.mjs');
 const launch=chromium.launch.bind(chromium);
 chromium.launch=options=>launch({...options,args:[...(options?.args??[]),'--renderer-process-limit=1','--disable-gpu','--in-process-gpu','--no-zygote','--num-raster-threads=1','--js-flags=--single-threaded']});
}
