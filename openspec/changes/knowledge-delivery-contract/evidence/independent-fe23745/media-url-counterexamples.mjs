import {readFileSync,writeFileSync} from 'node:fs';
import {inspectKnowledgeDelivery} from '/workspace/OptraCall-Aurora/src/server/knowledge-delivery-validation.ts';
const fresh=()=>JSON.parse(readFileSync('/workspace/OptraCall-Aurora/tests/fixtures/knowledge-delivery-contract/manifest.json','utf8'));
const examples=[];
for(const media of ['plain','application/','application/json\r\nX-Fake: yes','application/\u0000']){const x=fresh();x.files.push({...x.files[0],path:'evidence/source.bin',media_type:media});const r=inspectKnowledgeDelivery(new TextEncoder().encode(JSON.stringify(x)));examples.push({field:'files[1].media_type',value:media,structure:r.structure,issues:r.issues});}
for(const url of ['https://\u0000','https://[invalid-host','https://#fragment']){const x=fresh();x.items[0].snapshot.sources=[{source_id:'url-source',representation:'link',url}];const r=inspectKnowledgeDelivery(new TextEncoder().encode(JSON.stringify(x)));let nativeUrl;try{nativeUrl=new URL(url).href;}catch{nativeUrl='REJECTED';}examples.push({field:'sources[0].url',value:url,structure:r.structure,itemState:r.items[0].state,issues:r.items[0].issues,nativeUrl});}
writeFileSync('/workspace/artifacts/kc1-cold-review/media-url-counterexamples.json',JSON.stringify({node:process.version,examples},null,2)+'\n');
console.log(JSON.stringify(examples,null,2));
