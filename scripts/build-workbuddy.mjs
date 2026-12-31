import { build, transformSync } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {buildIdentity,checkInputs} from './build-identity.mjs';
import {banner,binding,buddyAssets,inventory} from '../src/server/build-identity.ts';

// Preserve the relative contract paths used by knowledge-delivery-validation.
export async function buildWorkBuddy(dir,personal=false,identity=personal?buildIdentity('workbuddy'):undefined) {
  const options = {
    bundle: true, platform: 'node', target: 'node25', format: 'esm', metafile: true,
    banner: {js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"},
  };
  // The transport and offline workspace must boot without loading a process launcher.
  // Keep the worker's relative URL inside dist, even in a standalone distribution.
  const entry='./semantica/index.mjs';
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
      // Two printable digits carry 13 bits (91² > 8192). No quotes,
      // backslash or '<' in the offline script and JSON transport.
      const alphabet=' !#$%&()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~';
      // Group localized text with adjacent ASCII in the same DEFLATE
      // window. The two reserved delimiters never occur in the source.
      if(/[\x01\x02]/u.test(packed.code))throw Error('Reserved panel delimiter');
      const runs=[];
      // The program is ASCII after extraction. CJK runs take two bytes per
      // character in UTF-16LE. Keep both in the same offline gzip stream.
      const program=packed.code.replace(/[^\x00-\x7f]+/gu,text=>{runs.push(text);return '\x01'});
      // The high bit is free in the ASCII stream. Use it for repeated
      // identifiers across the 32 KiB DEFLATE window. Keep a single gzip.
      const scores=new Map(),word=/[a-zA-Z_0-9$]{3,}/g;
      for(const token of program.match(word)??[])scores.set(token,(scores.get(token)??0)+token.length-1);
      const words=[...scores].sort((a,b)=>b[1]-a[1]).slice(0,128).map(([token])=>token);
      const codes=new Map(words.map((token,i)=>[token,String.fromCharCode(128+i)]));
      const binary=Buffer.from(program.replace(word,token=>codes.get(token)??token),'latin1');
      const dictionary=Buffer.from(words.join('\x02'));
      const bytes=gzipSync(Buffer.concat([binary,dictionary,Buffer.from(runs.join('\x02'),'utf16le')]),{level:9,memLevel:6});
      let data='',bits=0,buffer=0;
      for(const byte of bytes){
        buffer|=byte<<bits;bits+=8;
        if(bits>=13){
          const v=buffer&8191;
          data+=alphabet[v%91]+alphabet[Math.floor(v/91)];
          buffer>>>=13;bits-=13;
        }
      }
      if(bits)data+=alphabet[buffer%91]+alphabet[Math.floor(buffer/91)];
      const loader=`
        const encoded='${data}',alphabet='${alphabet}',panelBytes=new Uint8Array(${bytes.length});
        let buffer=0,bits=0,n=0;
        for(let i=0;i<encoded.length;i+=2){
          buffer|=(alphabet.indexOf(encoded[i])+91*alphabet.indexOf(encoded[i+1]))<<bits;
          bits+=13;
          while(bits>=8&&n<panelBytes.length){panelBytes[n++]=buffer;buffer>>>=8;bits-=8}
        }
        const stream=new Blob([panelBytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        new Response(stream).arrayBuffer().then(data=>{
          const script=document.createElement('script');
          const words=new TextDecoder().decode(data.slice(${binary.length},${binary.length+dictionary.length})).split('\\x02');
          let program='';
          for(const byte of new Uint8Array(data,0,${binary.length}))program+=byte<128?String.fromCharCode(byte):words[byte-128];
          const runs=new TextDecoder('utf-16le',{ignoreBOM:true}).decode(data.slice(${binary.length+dictionary.length})).split('\\x02');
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
  if(personal){
    const assets=inventory(dir,buddyAssets);
    const seal=binding(identity.buildId,assets);
    options.banner.js=banner(seal)+options.banner.js;
    options.define={__AURORA_BUDDY_SEAL__:JSON.stringify(seal),__AURORA_BUDDY_ASSETS__:JSON.stringify(assets)};
  }
  const result=await build({...options,entryPoints:[personal?'src/server/workbuddy-personal.ts':'src/server/workbuddy-host.ts'],
    outfile:join(dir,'dist/server/workbuddy.mjs'),
    plugins:[{name:'optional-index',setup(b){
      b.onResolve({filter:/^\.\/semantic-index\.ts$/},()=>({path:entry,external:true}));
    }}]});
  const index=personal?null:await build({...options,entryPoints:['src/server/semantic-index.ts'],
    outfile:join(dir,'dist/server',entry)});
  if(personal)checkInputs(identity);
  return Object.keys({...result.metafile.inputs,...index?.metafile.inputs});
}

if (import.meta.main) {
  const dir='dist/workbuddy-personal';
  const identity=buildIdentity('workbuddy');
  const inputs=await buildWorkBuddy(dir,true,identity);
  const files=inventory(dir,[...buddyAssets,'dist/server/workbuddy.mjs']);
  await writeFile(join(dir,'build.json'),JSON.stringify({identity,files}));
  console.log('WorkBuddy local runtime · dist/workbuddy-personal · bundled sources', inputs.length);
}
