import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectBoundaries } from '../../scripts/check-boundaries.mjs';

test('client cannot reach host storage or Node resources, including dynamic imports', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurora-boundaries-'));
  try {
    await mkdir(join(root, 'src/client'), { recursive: true });
    await mkdir(join(root, 'src/server'), { recursive: true });
    await writeFile(join(root, 'src/server/storage.ts'), 'export const value = 1;');
    await writeFile(join(root, 'src/client/api.ts'), "import { value } from '../server/storage.ts';\nexport const read = () => import('node:fs');\n");
    const problems = await inspectBoundaries(root);
    assert.equal(problems.length, 2);
    assert.ok(problems.some((p) => p.includes('server')));
    assert.ok(problems.some((p) => p.includes('node:fs')));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('shared contracts stay browser-safe; only future approved Pi adapter can import Runtime', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurora-boundaries-'));
  try {
    await mkdir(join(root, 'src/shared'), { recursive: true });
    await mkdir(join(root, 'src/server'), { recursive: true });
    await writeFile(join(root, 'src/shared/contracts.ts'), "import type { Stats } from 'node:fs';\n");
    await writeFile(join(root, 'src/server/shortcut.ts'), "import sdk from '@mariozechner/pi-coding-agent';\n");
    const problems = await inspectBoundaries(root);
    assert.equal(problems.length, 2);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('relative same-layer and shared imports pass; computed imports fail closed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurora-boundaries-'));
  try {
    await mkdir(join(root, 'src/shared'), { recursive: true });
    await mkdir(join(root, 'src/client'), { recursive: true });
    await writeFile(join(root, 'src/shared/contracts.ts'), 'export type A = string;');
    await writeFile(join(root, 'src/client/api.ts'), "import type { A } from '../shared/contracts.ts';\nimport { createContext } from 'react';\n");
    assert.deepEqual(await inspectBoundaries(root), []);
    await writeFile(join(root, 'src/client/api.ts'), 'export const load = (name: string) => import(name);');
    assert.equal((await inspectBoundaries(root)).length, 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('server cannot bypass source boundaries through absolute paths or module URLs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurora-boundaries-'));
  try {
    await mkdir(join(root, 'src/server'), { recursive: true });
    const source = join(root, 'src/server/escape.ts');
    for (const target of ['/tmp/outside-aurora.ts', 'file:///tmp/outside-aurora.ts', 'data:text/javascript,export default 1']) {
      await writeFile(source, `import value from ${JSON.stringify(target)};`);
      assert.ok((await inspectBoundaries(root)).length > 0, `unchecked module target: ${target}`);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('I03B: only the reviewed Markdown leaf can import Marked/CJK; arbitrary clients and subpaths remain closed',async()=>{
 const root=await mkdtemp(join(tmpdir(),'aurora-markdown-boundary-'));try{await mkdir(join(root,'src/client'),{recursive:true});const leaf=join(root,'src/client/markdown.tsx');await writeFile(leaf,"import{Marked}from'marked';import cjk from'marked-cjk-friendly';");assert.deepEqual(await inspectBoundaries(root),[]);
 for(const target of ['marked','marked-cjk-friendly','marked/internal','node:fs','../server/storage.ts']){await writeFile(join(root,'src/client/other.ts'),`import x from ${JSON.stringify(target)};`);assert((await inspectBoundaries(root)).some(p=>p.includes('other.ts')),target);}
 await writeFile(join(root,'src/client/other.ts'),'');await writeFile(leaf,"import x from 'marked/internal';");assert((await inspectBoundaries(root)).some(p=>p.includes('marked/internal')));
 }finally{await rm(root,{recursive:true,force:true});}
});

test('IN07 exact SDK may load only in the Host adapter, credentials and registration stay inside the Host',async()=>{
  const root=await mkdtemp(join(tmpdir(),'aurora-in07-'));
  try{
    const dir=join(root,'src/server/pi'),feature=join(root,'src/server/feature.ts');
    await mkdir(dir,{recursive:true});
    for(const name of ['sdk','credentials','domain','host','port'])await writeFile(join(dir,name+'.ts'),'export {};');
    await writeFile(join(dir,'sdk.ts'),"export const load=()=>import('@earendil-works/pi-coding-agent');");
    await writeFile(feature,"import type { SessionRef } from './pi/port.ts';");
    assert.deepEqual(await inspectBoundaries(root),[]);
    for(const code of [
      "import {createAgentSession} from '@earendil-works/pi-coding-agent';",
      "export * from '@earendil-works/pi-agent-core';",
      "import('@earendil-works/pi-ai');",
      "const pi=require('@earendil-works/pi-coding-agent/dist/core/sdk.js');",
      "import * as sdk from './pi/sdk.ts';",
      "import './pi/credentials.ts';",
      "import './pi/host.ts';",
      "import './pi/domain.ts';",
      "import {createRequire} from 'node:module';",
      "import '/tmp/pi-test.mjs';",
    ]){
      await writeFile(feature,code);
      assert.ok((await inspectBoundaries(root)).length>0,code);
    }
    await writeFile(feature,"import type { SessionRef } from './pi/port.ts';");
    assert.deepEqual(await inspectBoundaries(root),[]);
    await writeFile(join(dir,'sdk.ts'),"import '@earendil-works/pi-ai';");
    assert.ok((await inspectBoundaries(root)).length>0);
  }finally{await rm(root,{recursive:true,force:true});}
});
