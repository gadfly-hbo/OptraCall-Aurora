import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {canonicalJson} from '../../src/shared/canonical-json.ts';
import {readKnowledgePackage,PackageReaderError} from '../../src/server/knowledge-package-reader.ts';
import type {PackageDirectoryEntry} from '../../src/server/knowledge-package-reader.ts';
import {fixtureZip} from '../fixtures/knowledge-delivery-packages-builder.ts';
const base=join(import.meta.dirname,'../fixtures/knowledge-delivery-packages'),sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const zip=(n:string)=>readFileSync(join(base,'archives',n+'.zip'));
async function* directory(n:string):AsyncGenerator<PackageDirectoryEntry>{function* walk(p:string,prefix=''):Generator<PackageDirectoryEntry>{for(const d of readdirSync(p,{withFileTypes:true})){const path=prefix+d.name;if(d.isDirectory())yield* walk(join(p,d.name),path+'/');else yield {path,kind:'file',bytes:readFileSync(join(p,d.name))};}}yield* walk(join(base,n));}
test('KC3-01/02/05 actual normal directory and ZIP bodies preserve raw bytes and identical declared fingerprints without pretending trust/knowledge',async()=>{
 for(const n of ['normal-minimal','normal-three']){const z=await readKnowledgePackage({kind:'zip',bytes:zip(n)}),d=await readKnowledgePackage({kind:'directory',entries:directory(n)});assert.equal(z.inspection.structure,'valid');assert.deepEqual(z.inspection.declaration,d.inspection.declaration);assert(z.inspection.items.every(i=>i.body==='available'));assert.equal(z.inspection.transportSha256,sha(zip(n)));assert.equal(d.inspection.transportSha256,null);assert.deepEqual(z.inspection.checks,{payload:'checked',dependencies:'checked',source:'unverified',knowledge:'not_requested',semantics:'not_requested'});for(const f of z.inspection.files){assert.equal(f.state,'verified');assert.equal(sha(z.payloads.get(f.path)!),f.sha256);assert.deepEqual(z.payloads.get(f.path),d.payloads.get(f.path));}}
});
test('KC3-06 missing exact body/semantic dependencies remain separate; legal cycles do not recurse into invented content',async()=>{
 const body=(await readKnowledgePackage({kind:'zip',bytes:zip('missing-body-dependency')})).inspection;assert(body.items.some(i=>i.body==='blocked'&&i.dependencies.some(d=>d.requiredFor==='body'&&d.state==='missing')));
 const semantics=(await readKnowledgePackage({kind:'zip',bytes:zip('missing-semantics-dependency')})).inspection;assert(semantics.items.every(i=>i.body==='available'));assert(semantics.items.some(i=>i.semantics.some(s=>s.state==='blocked')));
 const cycle=(await readKnowledgePackage({kind:'zip',bytes:zip('legal-semantic-cycle')})).inspection;assert(cycle.items.every(i=>i.body==='available'));assert(cycle.items.every(i=>i.dependencies.every(d=>d.state==='available')));
});
test('KC3-03 actual corrupted stored payload rejects CRC; declared byte hash is not merely trusted',async()=>{
 const bytes=Buffer.from(zip('normal-minimal')),body=readFileSync(join(base,'normal-minimal/content/example.md')),at=bytes.indexOf(body);assert(at>=0);bytes[at]=bytes[at]!^1;
 await assert.rejects(readKnowledgePackage({kind:'zip',bytes}),e=>e instanceof PackageReaderError&&e.code==='CRC_MISMATCH');
});
test('KC3-02/05 actual UTF8, raw CRLF/BOM and explicit Frontmatter identity conflicts keep manifest authority',async()=>{
 for(const [text,expected]of [['\uFEFF# 原样\r\n\r\n正文\r\n','available'],['---\r\nversion_label: 2030\r\nid: a-business-label\r\n---\r\n正文\r\n','available'],['---\nitem_version: 8\n---\n正文','blocked'],['---\nitem_id: wrong\n---\n正文','blocked'],['---\nitem_id: example-definition\nitem_id: conflict\n---\n正文','blocked'],['---\nknowledge_delivery: !!js/function function(){}\n---\n正文','blocked'],['---\na: &a [*a]\n---\n正文','blocked']] as const){const manifest=JSON.parse(readFileSync(join(base,'normal-minimal/manifest.json'),'utf8')),bytes=Buffer.from(text);manifest.files[0].sha256=sha(bytes);manifest.files[0].size_bytes=bytes.length;manifest.items[0].snapshot.body.sha256=sha(bytes);delete manifest.items[0].declared_fingerprint;const payloads=new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))],[manifest.files[0].path,bytes]]),out=await readKnowledgePackage({kind:'zip',bytes:fixtureZip(payloads)});assert.equal(out.inspection.items[0]!.body,expected,text);assert.deepEqual(out.payloads.get(manifest.files[0].path),bytes);}
 const manifest=JSON.parse(readFileSync(join(base,'normal-minimal/manifest.json'),'utf8')),bytes=Buffer.from([0xc0,0xaf]);manifest.files[0].sha256=sha(bytes);manifest.files[0].size_bytes=2;manifest.items[0].snapshot.body.sha256=sha(bytes);delete manifest.items[0].declared_fingerprint;const out=await readKnowledgePackage({kind:'zip',bytes:fixtureZip(new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))],[manifest.files[0].path,bytes]]))});assert.equal(out.inspection.items[0]!.body,'blocked');assert(out.inspection.items[0]!.problems.some(x=>x.code==='BODY_UNREADABLE'));
});
test('KC3-03 transport rejects traversal, symlink attributes, duplicate normalized names, encryption, redundant-header corruption and truncated ZIP',async()=>{
 for(const path of ['../escape','/absolute','a\\b','a/../b','a./b','a//b','a/CON:stream']){await assert.rejects(readKnowledgePackage({kind:'zip',bytes:fixtureZip(new Map([[path,Buffer.from('x')]]))}),PackageReaderError);}
 for(const paths of [['a','a/b'],['É.md','E\u0301.md'],['A.md','a.md']]){await assert.rejects(readKnowledgePackage({kind:'zip',bytes:fixtureZip(new Map(paths.map(p=>[p,Buffer.from('x')])))}),PackageReaderError);}
 const original=zip('normal-minimal');for(const mutate of [(b:Buffer)=>{const at=b.indexOf(Buffer.from([0x50,0x4b,1,2]));b.writeUInt32LE((0o120777*65536)>>>0,at+38);},(b:Buffer)=>{const at=b.indexOf(Buffer.from([0x50,0x4b,1,2]));b.writeUInt16LE(0x801,at+8);b.writeUInt16LE(0x801,6);},(b:Buffer)=>{b[30]=0x78;}]){const b=Buffer.from(original);mutate(b);await assert.rejects(readKnowledgePackage({kind:'zip',bytes:b}),PackageReaderError);}await assert.rejects(readKnowledgePackage({kind:'zip',bytes:original.subarray(0,-10)}),PackageReaderError);
});
test('KC3-02/03 transport repacking changes transport digest but preserves content; undeclared files stay opaque and are not staged payloads',async()=>{
 const first=await readKnowledgePackage({kind:'zip',bytes:zip('normal-three')}),again=await readKnowledgePackage({kind:'zip',bytes:zip('normal-three-repacked')});assert.notEqual(first.inspection.transportSha256,again.inspection.transportSha256);assert.deepEqual(first.inspection.declaration,again.inspection.declaration);
 const all=new Map<string,Buffer>();for await(const entry of directory('normal-minimal'))all.set(entry.path,entry.bytes as Buffer);all.set('unlisted.sh',Buffer.from('throw new Error("must never execute")'));const out=await readKnowledgePackage({kind:'zip',bytes:fixtureZip(all)});assert.deepEqual(out.inspection.undeclaredFiles,['unlisted.sh']);assert.equal(out.payloads.has('unlisted.sh'),false);
});
test('KC3-02/06 all actual KC2 examples retain independently valid entries, link-only and unsupported semantic distinctions',async()=>{
 for(const name of ['same-version-different','unsupported-semantics','link-only','partial-items']){const out=await readKnowledgePackage({kind:'zip',bytes:zip(name)});assert.equal(out.inspection.declaration?.items.length,name==='partial-items'?2:1);if(name==='partial-items'){assert.deepEqual(out.inspection.items.map(x=>x.body),['available','blocked']);assert(out.inspection.items[1]!.problems.some(p=>p.severity==='error'),'bad selected row must retain its actual reason');}if(name==='unsupported-semantics'){assert.equal(out.inspection.items[0]!.body,'available');assert.equal(out.inspection.items[0]!.semantics[0]!.state,'unsupported');}if(name==='link-only')assert.equal(out.inspection.items[0]!.body,'blocked');}
});
test('KC3-03/04 directory paths, links and portable normalized collisions are rejected without filesystem writes',async()=>{
 for(const entries of [[{path:'../escape',kind:'file',bytes:Buffer.from('x')}],[{path:'safe',kind:'symlink',bytes:Buffer.from('x')}],[{path:'A.md',kind:'file',bytes:Buffer.from('x')},{path:'a.md',kind:'file',bytes:Buffer.from('x')}]] as PackageDirectoryEntry[][]){await assert.rejects(readKnowledgePackage({kind:'directory',entries:(async function*(){yield*entries;})()}),PackageReaderError);}
});
test('KC3-04 cancelled reads reject before reading input and never produce success',async()=>{
 const c=new AbortController();c.abort();await assert.rejects(readKnowledgePackage({kind:'zip',bytes:zip('normal-three')},{signal:c.signal}),e=>e instanceof PackageReaderError&&e.code==='ABORTED');
});
test('KC3-04 actual stream limits cover 25MiB payload, 4MiB manifest, 50MiB ZIP, file count and aggregate expansion independently',async()=>{
 const file=Buffer.alloc(25*1024*1024,0x61);const good=await readKnowledgePackage({kind:'directory',entries:(async function*(){yield {path:'large.bin',kind:'file' as const,bytes:file};})()});assert(good.inspection.problems.some(p=>p.code==='MANIFEST_MISSING'));
 await assert.rejects(readKnowledgePackage({kind:'directory',entries:(async function*(){yield {path:'large.bin',kind:'file' as const,bytes:(async function*(){yield file;yield Buffer.from('x');})()};})()}),{code:'LIMIT_EXCEEDED'});
 await assert.rejects(readKnowledgePackage({kind:'directory',entries:(async function*(){yield {path:'manifest.json',kind:'file' as const,bytes:Buffer.alloc(4*1024*1024+1)};})()}),{code:'LIMIT_EXCEEDED'});
 await assert.rejects(readKnowledgePackage({kind:'zip',bytes:Buffer.alloc(50*1024*1024+1)}),{code:'LIMIT_EXCEEDED'});
 await assert.rejects(readKnowledgePackage({kind:'directory',entries:(async function*(){for(let n=0;n<2001;n++)yield {path:'file-'+n,kind:'file' as const,bytes:Buffer.alloc(0)};})()}),{code:'LIMIT_EXCEEDED'});
 await assert.rejects(readKnowledgePackage({kind:'directory',entries:(async function*(){for(let n=0;n<11;n++)yield {path:'file-'+n,kind:'file' as const,bytes:file};})()}),{code:'LIMIT_EXCEEDED'});
});
test('KC3-02/10 malformed selected declaration or wrong self fingerprint retains its exact rejection reason even with independently readable body bytes',async()=>{
 for(const change of ['missing-name','wrong-fingerprint']){const manifest=JSON.parse(readFileSync(join(base,'normal-minimal/manifest.json'),'utf8'));if(change==='missing-name')delete manifest.items[0].snapshot.name;else manifest.items[0].declared_fingerprint='0'.repeat(64);const out=await readKnowledgePackage({kind:'zip',bytes:fixtureZip(new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))],['content/example.md',readFileSync(join(base,'normal-minimal/content/example.md'))]]))});assert.equal(out.inspection.items[0]!.body,'blocked');assert(out.inspection.items[0]!.problems.some(p=>p.severity==='error'),change+' reason must be visible');}
});
test('KC3-06 actual exact required dependency cycles stay legal, missing tail blocks the bounded body closure and wrong expected fingerprint never picks a different target',async()=>{
 const baseManifest=JSON.parse(readFileSync(join(base,'normal-minimal/manifest.json'),'utf8')),original=baseManifest.items[0],body=readFileSync(join(base,'normal-minimal/content/example.md'));
 async function run(items:unknown[]){const manifest={...baseManifest,items};return (await readKnowledgePackage({kind:'zip',bytes:fixtureZip(new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))],['content/example.md',body]]))})).inspection;}
 const nodes=Array.from({length:100},(_,n)=>{const item=structuredClone(original);delete item.declared_fingerprint;item.item_id='dependency-'+n;item.snapshot.dependencies=[{namespace:item.namespace,item_id:'dependency-'+((n+1)%100),item_version:1,required_for:'body',strength:'required',scope:'所需准确v1完整正文'}];return item;});const cycle=await run(nodes);assert(cycle.items.every(i=>i.body==='available'&&i.dependencies.every(d=>d.state==='available')));
 const missing=structuredClone(nodes);missing[99].snapshot.dependencies[0].item_id='absent-exact';const chain=await run(missing);assert(chain.items.every(i=>i.body==='blocked'));
 const wrong=structuredClone(nodes.slice(0,2));wrong[0].snapshot.dependencies[0].expected_fingerprint='f'.repeat(64);wrong[1].snapshot.dependencies=[];const conflict=await run(wrong);assert.equal(conflict.items[0]!.body,'blocked');assert.equal(conflict.items[0]!.dependencies[0]!.state,'fingerprint_conflict');assert.equal(conflict.items[1]!.body,'available');
});
test('KC3-02/03 malformed UTF8 in a redundant local filename cannot hide behind an identical replacement-character central name',async()=>{
 const original=fixtureZip(new Map([['\ufffd',Buffer.from('x')]])),bytes=Buffer.concat([original.subarray(0,30),Buffer.from([0xe3,0x81]),original.subarray(33)]);bytes.writeUInt16LE(2,26);bytes.writeUInt32LE(original.readUInt32LE(original.length-22+16)-1,bytes.length-22+16);await assert.rejects(readKnowledgePackage({kind:'zip',bytes}),{code:'UNSAFE_PATH'});
});
test('KC3-02/10 valid astral Unicode at the body preview boundary never becomes a lone surrogate or breaks the receiver inspection fingerprint',async()=>{
 const manifest=JSON.parse(readFileSync(join(base,'normal-minimal/manifest.json'),'utf8')),text='x'.repeat(1998)+'😀😀',bytes=Buffer.from(text);manifest.files[0].sha256=sha(bytes);manifest.files[0].size_bytes=bytes.length;manifest.items[0].snapshot.body.sha256=sha(bytes);delete manifest.items[0].declared_fingerprint;
 const out=await readKnowledgePackage({kind:'zip',bytes:fixtureZip(new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))],['content/example.md',bytes]]))});assert.equal(out.inspection.items[0]!.bodyPreview,text);assert.doesNotThrow(()=>canonicalJson(out.inspection));assert.equal(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u.test(out.inspection.items[0]!.bodyPreview!),false);assert.deepEqual(out.payloads.get('content/example.md'),bytes);
});
test('KC3-02 every explicitly present Frontmatter identity header is checked without alias precedence or null hiding',async()=>{
 const cases:[string,'available'|'blocked',string|null][]=[
  ['knowledge_delivery: {item_version: 1}\nknowledge-delivery: {item_version: 999}','blocked','FRONTMATTER_CONFLICT'],
  ['knowledge_delivery: {}\nknowledge-delivery: {item_id: wrong}','blocked','FRONTMATTER_CONFLICT'],
  ['knowledge_delivery: {item_id: wrong}\nknowledge-delivery: {}','blocked','FRONTMATTER_CONFLICT'],
  ['knowledge_delivery: {}\nknowledge-delivery: scalar','blocked','FRONTMATTER_INVALID'],
  ['knowledge_delivery: {}\nknowledge-delivery: []','blocked','FRONTMATTER_INVALID'],
  ['knowledge_delivery: {}\nknowledge-delivery: null','blocked','FRONTMATTER_INVALID'],
  ['knowledge_delivery: null\nknowledge-delivery: {}','blocked','FRONTMATTER_INVALID'],
  ['knowledge_delivery: null','blocked','FRONTMATTER_INVALID'],
  ['knowledge-delivery: {item_version: 999}','blocked','FRONTMATTER_CONFLICT'],
  ['knowledge_delivery: {item_version: 1}','available',null],
  ['knowledge-delivery: {item_version: 1}','available',null],
  ['knowledge_delivery: {item_version: 1}\nknowledge-delivery: {item_version: 1}','available',null],
  ['knowledge_delivery: {}\nknowledge-delivery: {}','available',null],
  ['id: arbitrary-business-id\nversion_label: 999','available',null],
 ];
 for(const [header,expected,code]of cases){
  const manifest=JSON.parse(readFileSync(join(base,'normal-minimal/manifest.json'),'utf8')),bytes=Buffer.from('---\n'+header+'\n---\n正文');
  manifest.files[0].sha256=sha(bytes);manifest.files[0].size_bytes=bytes.length;manifest.items[0].snapshot.body.sha256=sha(bytes);delete manifest.items[0].declared_fingerprint;
  const out=await readKnowledgePackage({kind:'zip',bytes:fixtureZip(new Map([['manifest.json',Buffer.from(JSON.stringify(manifest))],['content/example.md',bytes]]))});
  assert.equal(out.inspection.items[0]!.body,expected,header);
  if(code)assert(out.inspection.items[0]!.problems.some(p=>p.code===code),header);
  else assert.equal(out.inspection.items[0]!.problems.length,0,header);
  assert.deepEqual(out.payloads.get('content/example.md'),bytes);
 }
});
