import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readKnowledgePackage} from './checkout/src/server/knowledge-package-reader.ts';
import {fixtureZip} from './checkout/tests/fixtures/knowledge-delivery-packages-builder.ts';
const base='/workspace/artifacts/kc3-cold-review-8865702/checkout/tests/fixtures/knowledge-delivery-packages/normal-minimal';
const manifest=JSON.parse(readFileSync(base+'/manifest.json','utf8'));
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
for(const [label,text] of [
 ['conflicting-aliases','---\nknowledge_delivery:\n  item_version: 1\nknowledge-delivery:\n  item_version: 999\n---\n正文'],
 ['nonempty-ignored-alias','---\nknowledge_delivery: {}\nknowledge-delivery:\n  item_id: wrong\n---\n正文'],
 ['both-identical','---\nknowledge_delivery:\n  item_version: 1\nknowledge-delivery:\n  item_version: 1\n---\n正文'],
 ['second-scalar','---\nknowledge_delivery: {}\nknowledge-delivery: bad\n---\n正文'],
 ['second-array','---\nknowledge_delivery: {}\nknowledge-delivery: []\n---\n正文'],
 ['second-null','---\nknowledge_delivery: {}\nknowledge-delivery: null\n---\n正文'],
 ['first-null','---\nknowledge_delivery: null\nknowledge-delivery: {}\n---\n正文'],
 ['ordinary-business','---\nid: arbitrary\nversion_label: 999\n---\n正文'],
 ['single-conflict','---\nknowledge-delivery:\n  item_version: 999\n---\n正文'],
] as const){const m=structuredClone(manifest),bytes=Buffer.from(text);m.files[0].sha256=sha(bytes);m.files[0].size_bytes=bytes.length;m.items[0].snapshot.body.sha256=sha(bytes);delete m.items[0].declared_fingerprint;const archive=fixtureZip(new Map([['manifest.json',Buffer.from(JSON.stringify(m))],['content/example.md',bytes]]));writeFileSync('/workspace/artifacts/kc3-cold-review-8865702/'+label+'.zip',archive);const out=await readKnowledgePackage({kind:'zip',bytes:archive});const item=out.inspection.items[0]!;const expected=['both-identical','ordinary-business'].includes(label)?'available':'blocked';assert.equal(item.body,expected,label);if(expected==='blocked')assert(item.problems.some(p=>p.code===(['conflicting-aliases','nonempty-ignored-alias','single-conflict'].includes(label)?'FRONTMATTER_CONFLICT':'FRONTMATTER_INVALID')),label);assert.deepEqual(out.payloads.get('content/example.md'),bytes);console.log(JSON.stringify({label,expected,structure:out.inspection.structure,item}));}
