import { build, transformSync } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Preserve the relative contract paths used by knowledge-delivery-validation.
export async function buildWorkBuddy(dir,personal=false) {
  const options = {
    bundle: true, platform: 'node', target: 'node25', format: 'esm', metafile: true,
    banner: {js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"},
  };
  // The transport and offline workspace must boot without loading a process launcher.
  // Keep the worker's relative URL inside dist, even in a standalone distribution.
  const entry='./semantica/index.mjs';
  const result=await build({...options,entryPoints:[personal?'src/server/workbuddy-personal.ts':'src/server/workbuddy-host.ts'],
    outfile:join(dir,'dist/server/workbuddy.mjs'),
    plugins:[{name:'optional-index',setup(b){
      b.onResolve({filter:/^\.\/semantic-index\.ts$/},()=>({path:entry,external:true}));
    }}]});
  const index=personal?null:await build({...options,entryPoints:['src/server/semantic-index.ts'],
    outfile:join(dir,'dist/server',entry)});
  const ui = join(dir, 'dist/workbuddy');
  await mkdir(ui,{recursive:true});
  for (const name of personal?['setup.html','setup.js','desk.css']:['panel.html','setup.html','setup.js','desk.html','desk.css','desk.js','knowledge.js','assist.js']) {
    await copyFile(join('src/workbuddy',name),join(ui,name));
  }
  if(personal){
    // Keep the self-contained Apps resource within one small stdio response.
    // Only immutable bundled markup, styles and script are compressed. No remote code or eval.
    const source=await readFile('src/workbuddy/personal.html','utf8');
    const css=source.match(/<style>([\s\S]+?)<\/style>/)[1];
    const markup=source.match(/<body>([\s\S]+?)<script>/)[1];
    const shell=source.replace(css,'').replace(markup,'<div id="message">正在连接…</div>');
    const html=shell.replace(/<script>([\s\S]+)<\/script>/,(_,script)=>{
      const mount='document.querySelector("#message").outerHTML='+JSON.stringify(markup)+';';
      const packed=transformSync(mount+'document.querySelector("style").textContent='+JSON.stringify(transformSync(css,{loader:'css',minify:true,target:'chrome120',charset:'utf8'}).code)+';\n'+script,{format:'iife',minify:true,target:'es2022',charset:'utf8',legalComments:'inline'});
      // Five printable digits per four bytes. Exclude quotes, backslash and
      // '<' so the embedded payload cannot end the script or grow in JSON.
      const alphabet='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&_>()[]{}@%$#';
      // Group localized text with adjacent ASCII in the same DEFLATE
      // window. The two reserved delimiters never occur in the source.
      if(/[\x01\x02]/u.test(packed.code))throw Error('Reserved panel delimiter');
      const runs=[];
      // The program is ASCII after extraction. CJK runs take two bytes per
      // character in UTF-16LE. Keep both in the same offline gzip stream.
      const program=packed.code.replace(/[^\x00-\x7f]+/gu,text=>{runs.push(text);return '\x01'});
      const bytes=gzipSync(Buffer.concat([Buffer.from(program),Buffer.from(runs.join('\x02'),'utf16le')]),{level:9,memLevel:7});
      const padded=Buffer.alloc(Math.ceil(bytes.length/4)*4);
      bytes.copy(padded);
      let data='';
      for(let i=0;i<padded.length;i+=4){
        let v=padded.readUInt32BE(i),block='';
        for(let j=0;j<5;j++){block=alphabet[v%85]+block;v=Math.floor(v/85);}
        data+=block;
      }
      const loader=`
        const encoded='${data}', view=new DataView(new ArrayBuffer(encoded.length/5*4));
        for(let i=0;i<encoded.length;i+=5){
          let v=0;
          for(let j=0;j<5;j++)v=v*85+'${alphabet}'.indexOf(encoded[i+j]);
          view.setUint32(i/5*4,v);
        }
        const panelBytes=new Uint8Array(view.buffer,0,${bytes.length});
        const stream=new Blob([panelBytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        new Response(stream).arrayBuffer().then(data=>{
          const script=document.createElement('script');
          const program=new TextDecoder().decode(data.slice(0,${program.length}));
          const runs=new TextDecoder('utf-16le',{ignoreBOM:true}).decode(data.slice(${program.length})).split('\\x02');
          let cursor=0;
          script.textContent=program.replace(/\\x01/g,()=>runs[cursor++]);
          document.body.append(script);
        }).catch(()=>document.querySelector('#message').textContent='面板加载失败，请更新 WorkBuddy 并重新打开。');
      `;
      return '<script>'+transformSync(loader,{minify:true,charset:'utf8',format:'iife',target:'es2022'}).code+'</script>';
    });
    if(html===shell||Buffer.byteLength(JSON.stringify(html))>63000)throw Error('Check personal Apps resource size');
    await writeFile(join(ui,'panel.html'),html);
  }else{
    const semantic=join(dir,'dist/scripts/semantica');
    await mkdir(semantic,{recursive:true});
    await copyFile('scripts/semantica/worker.py',join(semantic,'worker.py'));
  }
  const contracts = 'contracts/knowledge-delivery/0.1.0';
  // Each isolated entry resolves the same pinned schemas two levels up.
  for(const base of [dir,join(dir,'dist')]){
    await mkdir(join(base,contracts),{recursive:true});
    for(const name of ['manifest.schema.json','semantics.schema.json','compatibility.json']){
      await copyFile(join(contracts,name),join(base,contracts,name));
    }
  }
  return Object.keys({...result.metafile.inputs,...index?.metafile.inputs});
}

if (import.meta.main) {
  const inputs = await buildWorkBuddy('dist/workbuddy-personal',true);
  console.log('WorkBuddy local runtime · dist/workbuddy-personal · bundled sources', inputs.length);
}
