import assert from 'node:assert/strict';
import {test} from 'node:test';
import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

test('BV06 FE06: real React renderer retains CJK Markdown structure and unique anchors without HTML, unsafe links or image loads',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'aurora-markdown-'));try{const output=join(dir,'renderer.mjs');await build({stdin:{contents:`import {createElement} from 'react';import{renderToStaticMarkup}from'react-dom/server';import{MarkdownDocument,markdownOutline}from'./src/client/markdown.tsx';export const render=text=>renderToStaticMarkup(createElement(MarkdownDocument,{text,prefix:'tested'}));export const outline=text=>markdownOutline(text,'tested');`,resolveDir:resolve('.'),loader:'tsx'},outfile:output,bundle:true,platform:'node',format:'esm',banner:{js:"import{createRequire}from'node:module';const require=createRequire(import.meta.url);"}});const {render,outline}=await import(pathToFileURL(output).href);
 const text='# 自定义目的\n\n## 同名\n\n## 同名\n\n中文**重点**保持\n\n- 证据\n- 限制\n\n| 项目 | 值 |\n| --- | --- |\n| 保存 | 准确 |\n\n<script>globalThis.unsafe=true</script>\n\n![远端图片不加载](https://example.com/tracking.png)\n\n[危险](javascript:alert(1)) [凭据](https://user:secret@example.com/) [正常](https://example.com/safe)';
 const html=render(text),toc=outline(text);assert.match(html,/<h1[^>]+>自定义目的<\/h1>/);assert.match(html,/<strong>重点<\/strong>/);assert.match(html,/<ul>/);assert.match(html,/<table/);assert.match(html,/<td[^>]*>准确<\/td>/);assert.match(html,/&lt;script&gt;/);assert(!html.includes('<script>'));assert(!html.includes('<img'));assert(!html.includes('href="javascript:'));assert(!html.includes('href="https://user:'));assert.match(html,/href="https:\/\/example.com\/safe"[^>]+rel="noopener noreferrer"/);assert.equal(toc.length,3);assert.equal(new Set(toc.map(x=>x.id)).size,3);for(const x of toc)assert(html.includes(`id="${x.id}"`));
 }finally{await rm(dir,{recursive:true,force:true});}
});
