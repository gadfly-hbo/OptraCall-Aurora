import {openWorkspaceStore} from '/workspace/OptraCall-Aurora/src/server/storage.ts';
import {fixtureZip} from '/workspace/OptraCall-Aurora/tests/fixtures/knowledge-delivery-packages-builder.ts';
import {readFileSync,mkdtempSync,writeFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
const out='/workspace/artifacts/kc4-cold-review-9cadd10';
const actor={kind:'local',id:'synthetic:cold-review',name:'独立冷复核合成用户'};
const original=JSON.parse(readFileSync('/workspace/OptraCall-Aurora/tests/fixtures/knowledge-delivery-packages/normal-minimal/manifest.json','utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const dir=mkdtempSync(out+'/probe-data-');
const s=openWorkspaceStore(dir),w=s.workspace.id;
async function build(label,mutate=()=>{}) {
 const m=structuredClone(original);m.package_id=label;m.items[0].item_id=label;mutate(m);
 const body=Buffer.from('# 独立合成正文\r\n保持准确原字节😀\0尾\r\n');m.files[0].sha256=sha(body);m.files[0].size_bytes=body.length;m.items[0].snapshot.body.sha256=sha(body);
 const bytes=fixtureZip(new Map([['manifest.json',Buffer.from(JSON.stringify(m))],[m.files[0].path,body]]));
 const source={kind:'zip',name:label+'.zip',sizeBytes:bytes.length,sha256:sha(bytes)};
 const pre=await s.packagesForActor(actor).inspect({workspaceId:w,source},{kind:'zip',bytes});
 const input={workspaceId:w,operationId:randomUUID(),intent:'receive_knowledge',material:{workspaceId:w,operationId:randomUUID(),intent:'save_materials',source,inspectionDigest:pre.inspectionDigest,selectedPaths:['manifest.json',...pre.inspection.files.map(f=>f.path)]},originOperationId:null,items:pre.inspection.items.map(i=>{const d=pre.inspection.declaration.items[i.index];return {index:i.index,external:d.item&&d.fingerprint?{namespace:d.item.namespace,item_id:d.item.item_id,item_version:d.item.item_version,fingerprint:d.fingerprint}:null,action:'new',id:randomUUID(),baseline:null,scope:'body_declarations',relation:'original',snapshot:null,reason:''}})};
 return {pre,input,bytes,m};
}
const results=[];
for (const [label,edit] of [['control',()=>{}],['long-confirmation',m=>m.items[0].snapshot.external_confirmation={by:'甲'.repeat(201)}],['supplementary-name',m=>m.items[0].snapshot.name='😀'.repeat(101)],['supplementary-tag',m=>m.items[0].snapshot.tags=['😀'.repeat(51)]]]) {
 const p=await build(label,edit);let r;try{r=await s.receptionsForActor(actor).receive(p.input,{kind:'zip',bytes:p.bytes})}catch(e){r={error:String(e)}};
 const result={label,preflightStructure:p.pre.inspection.structure,declarationState:p.pre.inspection.declaration.items[0].state,result:r};results.push(result);
 writeFileSync(out+'/'+label+'.json',JSON.stringify({synthetic:true,sourceCommit:'9cadd10521cbb67a0f9f491c7f2a625168140eaa',input:p.input,inspection:p.pre.inspection,result:r},null,2));
 console.log(label,p.pre.inspection.structure,p.pre.inspection.declaration.items[0].state,r.items?.[0].knowledge.state,r.items?.[0].reason??r.error??'');
}
// A material-only original and an explicitly attributed same-version altered manifest.
const a=await build('material-identity');await s.packagesForActor(actor).save(a.input.material,{kind:'zip',bytes:a.bytes});
const b=await build('material-identity',m=>{m.description='same declared package version with a different formal manifest';});b.input.originOperationId=a.input.material.operationId;
const r=await s.receptionsForActor(actor).receive(b.input,{kind:'zip',bytes:b.bytes});results.push({label:'material-only-same-version-conflict',aDigest:a.pre.inspection.declaration.manifestDigest,bDigest:b.pre.inspection.declaration.manifestDigest,result:r});console.log('material-only-same-version-conflict',r.items[0].knowledge.state);
const db=new DatabaseSync(dir+'/aurora.sqlite',{readOnly:true});
const counts=Object.fromEntries(['knowledge_assets','knowledge_versions','knowledge_package_sources','knowledge_reception_mappings','root_operations'].map(t=>[t,Number(db.prepare('SELECT count(*) n FROM '+t).get().n)]));
console.log(JSON.stringify({dir,counts}));db.close();s.close();writeFileSync(out+'/probe-results.json',JSON.stringify({dir,counts,results},null,2));
