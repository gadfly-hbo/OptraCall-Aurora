import {build} from '/workspace/OptraCall-Aurora/node_modules/esbuild/lib/main.js';
import {writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const out=[];
for(const [entry,platform,target,external] of [['src/server/main.ts','node','node25',[]],['src/client/index.ts','browser','es2023',['react','react-dom']],['src/client/app.tsx','browser','es2023',[]]]){
 const result=await build({entryPoints:[entry],outfile:'/workspace/artifacts/kc2-final-cold-review/virtual.js',bundle:true,platform,target,external,format:'esm',write:false,metafile:true,logLevel:'silent',define:{__AURORA_BUILD_COMMIT__:'"d146b1567b25005d2afdb2ef12af964e9b363c5b"','process.env.NODE_ENV':'"production"'}});
 const inputs=Object.keys(result.metafile.inputs);if(inputs.some(x=>/knowledge-delivery|packages-builder|generate-knowledge/.test(x)))throw Error('Fixture or delivery validation became production reachable');
 out.push({entry,count:inputs.length,inputs,outputHash:createHash('sha256').update(result.outputFiles[0].contents).digest('hex')});
}
writeFileSync('/workspace/artifacts/kc2-final-cold-review/graph.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out.map(({entry,count})=>({entry,count,deliveryFixturesReachable:false}))))
