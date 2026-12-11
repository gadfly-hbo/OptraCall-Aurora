import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inspectKnowledgeDelivery} from '../../src/server/knowledge-delivery-validation.ts';
const root=new URL('../fixtures/knowledge-delivery-packages/',import.meta.url);
const read=(path:string)=>readFileSync(new URL(path,root));
test('KC2-01/02/03 approved minimum ships actual10-byte body and valid fixed declaration without synthetic receipt facts',()=>{
 const out=inspectKnowledgeDelivery(read('normal-minimal/manifest.json'));
 assert.equal(out.structure,'valid');assert.equal(out.items.length,1);
 const body=read('normal-minimal/content/example.md');assert.equal(body.toString(),'# Example\n');assert.equal(body.length,10);assert.equal(createHash('sha256').update(body).digest('hex'),out.items[0]!.item!.snapshot.body.sha256);assert.equal(out.checks.knowledge,'not_requested');assert.equal(out.checks.payload,'not_checked');
});
test('KC2-01 three synthetic definitions/rules/field mappings remain distinct exact declarations, not real operational conclusions',()=>{
 const out=inspectKnowledgeDelivery(read('normal-three/manifest.json'));assert.equal(out.structure,'valid');assert.deepEqual(out.items.map(i=>i.item!.item_id),['synthetic-definition','synthetic-rule','synthetic-field-mapping']);assert(out.items.every(i=>i.fingerprint&&i.item!.item_version===1));assert.equal(out.checks.source,'unverified');assert.equal(out.checks.semantics,'not_requested');
});
import {inspectKnowledgeSemantics,knowledgeDeliveryManifestDigest,knowledgeDeliveryItemFingerprint} from '../../src/server/knowledge-delivery-validation.ts';
import {canonicalJson} from '../../src/shared/canonical-json.ts';
import {KNOWLEDGE_DELIVERY_LIMITS} from '../../src/shared/knowledge-delivery-contracts.ts';
import type {KnowledgeDeliveryManifest} from '../../src/shared/knowledge-delivery-contracts.ts';
import {fixtureZip,buildKnowledgeDeliveryFixtures} from '../fixtures/knowledge-delivery-packages-builder.ts';
import {readdirSync,lstatSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
interface PackageExpected {structure:'valid'|'partial';itemStates:string[];semanticStates?:string[];future:string;manifest_jcs_sha256:string;manifest_bytes_sha256:string;items:{index:number;namespace:string;item_id:string;item_version:number;fingerprint:string|null}[];files:Record<string,{size_bytes:number;sha256:string}>;zip:{path:string;size_bytes:number;sha256:string}}
const expected=JSON.parse(read('expected.json').toString()) as {packages:Record<string,PackageExpected>;repacked:{path:string;sha256:string;manifest_jcs_sha256:string};execution:Record<string,string>};
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const manifest=(id:string)=>JSON.parse(read(id+'/manifest.json').toString()) as KnowledgeDeliveryManifest;
function paths(base:URL,prefix=''):string[]{return readdirSync(base).flatMap(name=>{const path=prefix+name,url=new URL(name,base),stat=lstatSync(url);assert(!stat.isSymbolicLink());return stat.isDirectory()?paths(new URL(name+'/',base),path+'/'):(assert(stat.isFile()),[path]);}).sort();}
test('KC2-02/03/10 every declared payload exists with exact immutable bytes/length/digest and no hidden directory additions',()=>{
 for(const [id,e]of Object.entries(expected.packages)){
  const m=manifest(id),actual=paths(new URL(id+'/',root));assert.deepEqual(actual,Object.keys(e.files).sort(),id);assert.deepEqual(actual,[...m.files.map(f=>f.path),'manifest.json'].sort(),id);
  for(const [path,record]of Object.entries(e.files)){const b=read(id+'/'+path);assert.equal(b.length,record.size_bytes,id+'/'+path);assert.equal(sha(b),record.sha256,id+'/'+path);}
  for(const f of m.files){const b=read(id+'/'+f.path);assert.equal(b.length,f.size_bytes);assert.equal(sha(b),f.sha256);assert(b.length<=KNOWLEDGE_DELIVERY_LIMITS.fileBytes);}
  assert.equal(sha(read(id+'/manifest.json')),e.manifest_bytes_sha256);assert.equal(knowledgeDeliveryManifestDigest(m),e.manifest_jcs_sha256);
 }
});
test('KC2-03/05/08 each actual package has its independently fixed expected rows and item JCS; malformed rows are not silently dropped',()=>{
 for(const [id,e]of Object.entries(expected.packages)){const raw=read(id+'/manifest.json'),before=raw.slice(),out=inspectKnowledgeDelivery(raw);assert.equal(out.structure,e.structure,id);assert.deepEqual(out.items.map(i=>i.state),e.itemStates,id);assert.equal(out.items.length,e.items.length,id);assert.deepEqual(raw,before);
  for(const [index,row]of out.items.entries()){const item=e.items[index]!;assert.equal(row.index,item.index);assert.equal(row.fingerprint,item.fingerprint,id+'/'+index);if(row.item){assert.equal(row.item.namespace,item.namespace);assert.equal(row.item.item_id,item.item_id);assert.equal(row.item.item_version,item.item_version);assert.equal(knowledgeDeliveryItemFingerprint(row.item),item.fingerprint);}}
  assert.deepEqual(out.checks,{payload:'not_checked',dependencies:'not_checked',source:'unverified',knowledge:'not_requested',semantics:'not_requested'});
 }
});
test('KC2-02/06/07 semantic payloads use the actual declared digest/schema and retain unsupported/candidate/inference/cycles without executing material',()=>{
 const fetch=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error('No fixture network');};try{
  for(const [id,e]of Object.entries(expected.packages)){const m=manifest(id),results:string[]=[];for(const item of m.items)for(const ref of item.snapshot.semantics??[]){const f=m.files.find(f=>f.sha256===ref.sha256);assert(f);const raw=read(id+'/'+f.path),before=raw.slice(),out=inspectKnowledgeSemantics(raw,{sourceIds:(item.snapshot.sources??[]).map(s=>s.source_id)});results.push(out.structure);assert.equal(out.activation,'not_requested');assert.equal(out.source,'unverified');assert.deepEqual(raw,before);assert.equal(JSON.parse(raw.toString()).schema_id,ref.schema_id);assert.equal(JSON.parse(raw.toString()).schema_version,ref.schema_version);}
   assert.deepEqual(results,e.semanticStates??[],id);
  }
  const types=manifest('normal-three').items.flatMap(item=>(item.snapshot.semantics??[]).map(r=>JSON.parse(read('normal-three/'+manifest('normal-three').files.find(f=>f.sha256===r.sha256)!.path).toString()).objects[0].type));assert.deepEqual(types,['metric','rule','field_mapping']);assert.equal(calls,0);assert.equal((globalThis as unknown as Record<string,unknown>).__kc2Executed,undefined);
 }finally{globalThis.fetch=fetch;}
});
test('KC2-05 same exact producer/package/item/version can have two individually valid but conflicting formal snapshots; no fake history result is emitted',()=>{
 const a=manifest('normal-minimal'),b=manifest('same-version-different');assert.equal(a.producer_id,b.producer_id);assert.equal(a.package_id,b.package_id);assert.equal(a.package_version,b.package_version);const x=a.items[0]!,y=b.items[0]!;assert.deepEqual([x.namespace,x.item_id,x.item_version],[y.namespace,y.item_id,y.item_version]);assert.notEqual(knowledgeDeliveryItemFingerprint(x),knowledgeDeliveryItemFingerprint(y));assert.notEqual(knowledgeDeliveryManifestDigest(a),knowledgeDeliveryManifestDigest(b));for(const id of ['normal-minimal','same-version-different']){const out=inspectKnowledgeDelivery(read(id+'/manifest.json'));assert.equal(out.structure,'valid');assert.equal(out.checks.knowledge,'not_requested');}
});
test('KC2-07 declared exact missing body/semantic targets keep their purpose and scope, without claiming an unavailable local dependency lookup ran',()=>{
 for(const scope of ['body','semantics']){const id='missing-'+scope+'-dependency',m=manifest(id),d=m.items[0]!.snapshot.dependencies![0]!;assert.equal(d.required_for,scope);assert.equal(d.strength,'required');assert.equal(d.item_version,7);assert.match(d.expected_fingerprint!,/^[a-f0-9]{64}$/);assert(d.scope);assert(!m.items.some(i=>i.namespace===d.namespace&&i.item_id===d.item_id&&i.item_version===d.item_version));const out=inspectKnowledgeDelivery(read(id+'/manifest.json'));assert.equal(out.items[0]!.state,'valid');assert.equal(out.checks.dependencies,'not_checked');assert(expected.packages[id]!.future.includes(scope==='body'?'正文':'语义'));}
 const normal=manifest('normal-three');for(const i of normal.items)for(const d of i.snapshot.dependencies??[]){const target=normal.items.find(t=>t.namespace===d.namespace&&t.item_id===d.item_id&&t.item_version===d.item_version);assert(target);assert.equal(knowledgeDeliveryItemFingerprint(target),d.expected_fingerprint);}
});
test('KC2-08 URL-only material cannot masquerade as a readable body or original; independent good/bad selections remain separate',()=>{
 const link=manifest('link-only'),item=link.items[0]!;assert.equal(item.snapshot.body,undefined);assert.equal(item.snapshot.sources![0]!.representation,'link');assert.equal(item.snapshot.sources![0]!.sha256,undefined);assert.equal(link.files.length,1);assert(link.files[0]!.path.endsWith('link.json'));assert.equal(inspectKnowledgeDelivery(read('link-only/manifest.json')).items[0]!.state,'invalid');
 const partial=inspectKnowledgeDelivery(read('partial-items/manifest.json'));assert.deepEqual(partial.items.map(i=>i.state),['valid','blocked']);assert(partial.items[1]!.issues.some(i=>i.code==='MISSING_DECLARED_FILE'&&i.scope==='body'));assert.equal(partial.checks.knowledge,'not_requested');
});
test('KC2-09 concurrent local revision and lost-ACK expectations are explicit unexecuted receiver-side fixtures, never producer success/authority fields',()=>{
 const s=JSON.parse(read('receiver-scenarios.json').toString());assert.equal(s.synthetic,true);assert.equal(s.executed,false);const concurrent=s.scenarios.find((s:{id:string})=>s.id==='concurrent-local-baseline');assert.notEqual(concurrent.request.selections[0].localBaseline.revision,concurrent.observedLocalKnowledge.revision);const unknown=s.scenarios.find((s:{id:string})=>s.id==='lost-ack-unknown');assert.deepEqual(unknown.request,unknown.retryRequest);assert.equal(unknown.requestDigest,unknown.retryRequestDigest);assert.match(unknown.expected,/original operation/);assert.match(unknown.expected,/remains unknown/);
 for(const id of Object.keys(expected.packages)){const m=manifest(id),raw=m as unknown as Record<string,unknown>;assert.equal(raw.actor,undefined);assert.equal(raw.workspace,undefined);assert.equal(raw.receipt_id,undefined);assert(!m.files.some(f=>f.path==='receiver-scenarios.json'));}
 const forged={...manifest('normal-minimal'),operation_id:unknown.request.operationId};assert.equal(inspectKnowledgeDelivery(Buffer.from(JSON.stringify(forged))).structure,'invalid');assert.equal(expected.execution.knowledge_reception,'not_run');assert.equal(expected.execution.professional_quality,'not_evaluated');
});
test('KC2-04 actual stored and DEFLATE repacks have distinct bytes while the immutable package/manifest/versions are unchanged',()=>{
 const base=manifest('normal-three'),files=new Map(Object.keys(expected.packages['normal-three']!.files).map(path=>[path,read('normal-three/'+path)]));const original=read('archives/normal-three.zip'),repacked=read(expected.repacked.path);assert(original.equals(fixtureZip(files)));assert(repacked.equals(fixtureZip(files,8,true)));assert.notEqual(sha(original),sha(repacked));assert.equal(sha(repacked),expected.repacked.sha256);assert.equal(original.readUInt32LE(0),0x04034b50);assert.equal(original.readUInt16LE(8),0);assert.equal(repacked.readUInt16LE(8),8);assert.equal(knowledgeDeliveryManifestDigest(base),expected.repacked.manifest_jcs_sha256);assert.equal(base.package_version,1);assert(base.items.every(i=>i.item_version===1));assert(original.length<=KNOWLEDGE_DELIVERY_LIMITS.zipBytes);assert(repacked.length<=KNOWLEDGE_DELIVERY_LIMITS.zipBytes);
});
test('KC2-10 fixture generator check regenerates every committed artifact exactly using existing Node only and performs no write or product operation',()=>{
 const before=new Map(paths(root).map(path=>[path,sha(read(path))]));for(const [path,b]of buildKnowledgeDeliveryFixtures()){assert.equal(sha(b),before.get(path),path);}const log=execFileSync(process.execPath,['--v8-pool-size=1','scripts/generate-knowledge-delivery-fixtures.mjs','--check'],{cwd:fileURLToPath(new URL('../../',import.meta.url)),encoding:'utf8'});assert.match(log,/no product\/knowledge operation executed/);const after=new Map(paths(root).map(path=>[path,sha(read(path))]));assert.deepEqual(after,before);
});
test('KC2-09 exact frozen receiver fixtures bind workspace, package, selections, local versions, scopes, bytes and original operation to a reproducible request digest',()=>{
 const all=JSON.parse(read('receiver-scenarios.json').toString());
 for(const id of ['concurrent-local-baseline','lost-ack-unknown']){
  const scenario=all.scenarios.find((s:{id:string})=>s.id===id),r=scenario.request;
  assert.equal(typeof r.workspaceId,'string','workspace must be frozen, not implied');
  assert.equal(r.intent,'receive_knowledge');assert.equal(r.package.manifestDigest,expected.packages['normal-three']!.manifest_jcs_sha256);assert.equal(r.package.transport.sha256,expected.packages['normal-three']!.zip.sha256);assert.equal(r.selections.length,2);
  for(const selection of r.selections){const exact=manifest('normal-three').items.find(i=>i.namespace===selection.external.namespace&&i.item_id===selection.external.item_id&&i.item_version===selection.external.item_version);assert(exact);assert.equal(knowledgeDeliveryItemFingerprint(exact),selection.external.fingerprint);assert(selection.scopes.includes('body'));assert.equal(selection.semanticActivation,'not_requested');assert(selection.materialDigests.includes(exact.snapshot.body.sha256));}
  const revised=r.selections.find((s:{action:string})=>s.action==='revise'),seed=scenario.precondition.localKnowledge;assert.equal(revised.targetId,seed.id);assert.equal(revised.localBaseline.version,seed.version);assert.equal(revised.localBaseline.revision,seed.revision);assert.equal(revised.localBaseline.fingerprint,seed.fingerprint);assert.equal(revised.localBaseline.workspaceId,r.workspaceId);
  assert.match(scenario.requestDigest,/^[a-f0-9]{64}$/);assert.equal(scenario.digestAction,'fixture.knowledge.receive');assert.equal(all.executed,false);
 }
});

import {knowledgeFingerprint} from '../../src/server/knowledge.ts';
import {requestDigest} from '../../src/server/reliable-operations.ts';
test('KC2-09 frozen request hashes change with exact selection/local baseline/scope and unknown recovery retains the original complete request',()=>{
 const all=JSON.parse(read('receiver-scenarios.json').toString());
 for(const id of ['concurrent-local-baseline','lost-ack-unknown']){const s=all.scenarios.find((s:{id:string})=>s.id===id),r=s.request,seed=s.precondition.localKnowledge;
  assert.equal(seed.fingerprint,knowledgeFingerprint(seed.workspaceId,seed.id,seed.version,seed.snapshot));assert.equal(s.requestDigest,requestDigest(r.workspaceId,s.precondition.actor,{action:s.digestAction,input:r}));
  const create=r.selections.find((i:{action:string})=>i.action==='new');assert.equal(create.localBaseline,null);assert(s.precondition.absentLocalIds.includes(create.targetId));
  for(const changed of [(()=>{const v=structuredClone(r);v.selections[0].localBaseline.revision++;return v})(),(()=>{const v=structuredClone(r);v.selections[0].scopes=['body'];return v})(),(()=>{const v=structuredClone(r);v.selections[0].external.item_version++;return v})()]){assert.equal(changed.operationId,r.operationId);assert.notEqual(requestDigest(r.workspaceId,s.precondition.actor,{action:s.digestAction,input:changed}),s.requestDigest);}
  if(id==='lost-ack-unknown'){assert.deepEqual(s.retryRequest,r);assert.equal(s.retryRequestDigest,s.requestDigest);assert.deepEqual(s.recoveryQueries,[{workspaceId:r.workspaceId,operationId:r.operationId},{workspaceId:r.workspaceId,operationId:r.operationId}]);}
  else{const observed=s.observedLocalKnowledge;assert.equal(observed.id,seed.id);assert.equal(observed.fingerprint,knowledgeFingerprint(observed.workspaceId,observed.id,observed.version,observed.snapshot));assert.notEqual(observed.fingerprint,seed.fingerprint);assert.equal(s.expectedAffectedSelection.index,r.selections[0].index);assert.equal(s.independentSelection.index,create.index);}
 }
});
