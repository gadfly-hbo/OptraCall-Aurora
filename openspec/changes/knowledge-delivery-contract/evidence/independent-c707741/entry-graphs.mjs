import {build} from '/workspace/OptraCall-Aurora/node_modules/esbuild/lib/main.js';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const graphs=[];
for(const [entry,platform]of [['src/server/main.ts','node'],['src/client/index.ts','browser'],['src/client/app.tsx','browser']]){
 const r=await build({absWorkingDir:'/workspace/OptraCall-Aurora',entryPoints:[entry],outfile:'/workspace/artifacts/kc1-cold-review/final-c707/unused/'+entry.replace(/\.[^.]+$/,'.js'),bundle:true,platform,target:platform==='node'?'node25':'es2023',format:'esm',write:false,metafile:true,define:{__AURORA_BUILD_COMMIT__:'"c707741bc627b496f892806ac7fc455a5d8c9be3"','process.env.NODE_ENV':'"production"'}});
 const inputs=Object.keys(r.metafile.inputs);assert(!inputs.some(x=>/knowledge-delivery|node_modules\/ajv|node_modules\/ajv-formats/.test(x)),entry+' unexpectedly consumes KC1');graphs.push({entry,inputs,outputBytes:r.outputFiles.reduce((a,b)=>a+b.contents.byteLength,0)});console.log('PASS '+entry+': '+inputs.length+' inputs, no KC1/Ajv production reachability');
}
writeFileSync('/workspace/artifacts/kc1-cold-review/final-c707/entry-graphs.json',JSON.stringify({node:process.version,write:false,graphs},null,2)+'\n');
