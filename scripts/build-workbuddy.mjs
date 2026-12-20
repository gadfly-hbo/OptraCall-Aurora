import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

// Preserve the relative contract paths used by knowledge-delivery-validation.
export async function buildWorkBuddy(dir) {
  const options = {
    bundle: true, platform: 'node', target: 'node25', format: 'esm', metafile: true,
    banner: {js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"},
  };
  // The transport and offline workspace must boot without loading a process launcher.
  // Keep the worker's relative URL inside dist, even in a standalone distribution.
  const entry='./semantica/index.mjs';
  const result=await build({...options,entryPoints:['src/server/workbuddy-host.ts'],
    outfile:join(dir,'dist/server/workbuddy.mjs'),
    plugins:[{name:'optional-index',setup(b){
      b.onResolve({filter:/^\.\/semantic-index\.ts$/},()=>({path:entry,external:true}));
    }}]});
  const index=await build({...options,entryPoints:['src/server/semantic-index.ts'],
    outfile:join(dir,'dist/server',entry)});
  const ui = join(dir, 'dist/workbuddy');
  await mkdir(ui,{recursive:true});
  for (const name of ['panel.html','setup.html','setup.js','desk.html','desk.css','desk.js','knowledge.js','assist.js']) {
    await copyFile(join('src/workbuddy',name),join(ui,name));
  }
  const semantic=join(dir,'dist/scripts/semantica');
  await mkdir(semantic,{recursive:true});
  await copyFile('scripts/semantica/worker.py',join(semantic,'worker.py'));
  const contracts = 'contracts/knowledge-delivery/0.1.0';
  // Each isolated entry resolves the same pinned schemas two levels up.
  for(const base of [dir,join(dir,'dist')]){
    await mkdir(join(base,contracts),{recursive:true});
    for(const name of ['manifest.schema.json','semantics.schema.json','compatibility.json']){
      await copyFile(join(contracts,name),join(base,contracts,name));
    }
  }
  return Object.keys({...result.metafile.inputs,...index.metafile.inputs});
}

if (import.meta.main) {
  const inputs = await buildWorkBuddy('dist/workbuddy');
  console.log('WorkBuddy local runtime · dist/workbuddy · bundled sources', inputs.length);
}
