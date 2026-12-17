import assert from 'node:assert/strict';
import {createPrivateKey,createPublicKey,randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {contract,digest,type MarketEvent,type SignedEvent} from '../../src/server/market-protocol.ts';
import {deviceKey,fingerprint} from '../../src/server/agent-mail-signature.ts';

test('device identity uses matching Ed25519 PKCS8 and SPKI keys with one canonical public fingerprint',()=>{
 const key=deviceKey(),bytes=Buffer.from(key.publicKey,'base64url');
 const privateKey=createPrivateKey({format:'der',type:'pkcs8',key:Buffer.from(key.privateKey,'base64url')});
 assert.equal(privateKey.asymmetricKeyType,'ed25519');
 assert.ok(createPublicKey(privateKey).export({format:'der',type:'spki'}).equals(bytes));
 assert.equal(fingerprint(key.publicKey),digest(bytes));
 assert.notEqual(fingerprint(deviceKey().publicKey),fingerprint(key.publicKey));
 for(const invalid of [key.publicKey+'=',key.privateKey,key.publicKey+'AA',''])assert.throws(()=>fingerprint(invalid));
});

import type {Handoff} from '../../src/shared/collaboration-contracts.ts';
import {sealGrant,verifyGrant} from '../../src/server/agent-mail-signature.ts';
const route={repo:'owner/market',repositoryId:'R_market',login:'owner',publisher:73,anchor:'a'.repeat(40)};
const instant=Date.UTC(2026,11,17)+350;
const stamp=(n:number)=>new Date(Math.floor(n/1000)*1000).toISOString();
function request(){
 const book=deviceKey(),mini=deviceKey(),authorizationId=randomUUID();
 const job=randomUUID(),workspaceId=randomUUID(),actor={kind:'local' as const,id:'local:1',name:'合成'};
 const source=Buffer.from([0,255,10]);
 const file={name:'测试.bin',sha256:digest(source),sizeBytes:source.length,base64:source.toString('base64')};
 const raw={title:'材料核对',body:'仅核对选材',version:2,references:[],materials:[],files:[file]};
 const data=JSON.stringify(raw);
 const h:Handoff={id:randomUUID(),taskId:job,workspaceId,caseId:null,projectId:null,kind:'initial',sequence:1,
  predecessorId:null,recipient:'owner',actor,visibility:'restricted',preparedAt:stamp(instant),publicSummary:'',note:'',
  snapshot:{task:{id:job,code:'T1',name:raw.title,caseId:null,projectId:null},
   brief:{workspaceId,taskId:job,id:randomUUID(),version:2,body:raw.body,actor,references:[],providedBy:'',reason:'',savedAt:stamp(instant),caseId:null},
   references:[],contents:[{id:randomUUID(),operationId:randomUUID(),workspaceId,actor,name:file.name,sizeBytes:file.sizeBytes,sha256:file.sha256,
    mediaType:'application/octet-stream',representation:{kind:'original_bytes'},savedAt:stamp(instant)}]}};
 const event:MarketEvent={contract,operation:randomUUID(),job,handoff:h.id,kind:'publish',target:73,message:raw.title,attempt:0,digest:digest(data)};
 return {book,mini,authorizationId,job,data,raw,h,event};
}
function publication(tool:'codex'|'qoder'='codex'){
 const f=request(),{book,mini,h,data,event,authorizationId}=f;
 const packet=sealGrant(book,mini.publicKey,route,tool,instant,authorizationId).seal(h,data,event,route.anchor);
 const row:SignedEvent={verified:true,sha:'b'.repeat(40),parent:route.anchor,actor:73,at:stamp(instant),login:'owner',event:{...event,digest:digest(packet)}};
 return {...f,packet,row,grant:verifyGrant(packet,row,route,book.publicKey,mini.publicKey)};
}
test('grant binds the verified market, the exact original files, one tool and two distinct device keys',()=>{
 for(const tool of ['codex','qoder'] as const){
  const {book,mini,authorizationId,h,row,grant,packet,data}=publication(tool);
  assert.equal(grant.authorizationId,authorizationId);assert.equal(grant.tool,tool);
  assert.equal(grant.head,row.sha);assert.equal(grant.job,h.taskId);assert.equal(grant.handoff,h.id);
  assert.equal(grant.confirmedAt,instant);assert.equal(grant.expiresAt,instant+7_200_000);
  assert.equal(grant.digest,digest(packet));assert.equal(grant.device,fingerprint(mini.publicKey));
  const {mailAuthorization,...base}=JSON.parse(packet);
  assert.equal(JSON.stringify(base),data);assert.equal(mailAuthorization.digest,digest(data));
  assert.ok(!packet.includes(book.privateKey)&&!packet.includes(mini.privateKey));
  const verify=(bytes:string)=>verifyGrant(bytes,{...row,event:{...row.event,digest:digest(bytes)}},route,book.publicKey,mini.publicKey);
  assert.throws(()=>verifyGrant(packet,row,route,mini.publicKey,book.publicKey));
  assert.throws(()=>verifyGrant(packet,row,route,book.publicKey,deviceKey().publicKey));
  assert.throws(()=>verifyGrant(packet,{...row,verified:false},route,book.publicKey,mini.publicKey));
  assert.throws(()=>verifyGrant(packet,{...row,parent:'c'.repeat(40)},route,book.publicKey,mini.publicKey));
  assert.throws(()=>verifyGrant(packet,row,{...route,repositoryId:'another'},book.publicKey,mini.publicKey));
  assert.throws(()=>verify(data));
  for(const fields of [{tool:tool==='qoder'?'codex':'qoder'},{v:2},{target:75},{signature:'a'.repeat(86)},{autoReceive:true}]){
   assert.throws(()=>verify(JSON.stringify({...base,mailAuthorization:{...mailAuthorization,...fields}})));
  }
  assert.throws(()=>verify(packet.replace('仅核对选材','修改要求')));
  assert.throws(()=>verify(packet.replace('{"title":','{"title":"伪造","title":')));
 }
});
test('signing rejects a mismatched keypair, open offers, a second account or material substituted before signing',()=>{
 const {book,mini,h,data,event,raw,authorizationId}=request();
 const sign=(key=book,receiver=mini.publicKey)=>sealGrant(key,receiver,route,'codex',instant,authorizationId);
 assert.throws(()=>sign({...book,publicKey:deviceKey().publicKey}).seal(h,data,event,route.anchor));
 assert.throws(()=>sign(book,book.publicKey).seal(h,data,event,route.anchor));
 for(const target of [null,74])assert.throws(()=>sign().seal(h,data,{...event,target},route.anchor));
 for(const item of [{body:'changed'},{version:1},{files:[]},{files:[{...raw.files[0],base64:'AAAA'}]}]){
  const replaced=JSON.stringify({...raw,...item});
  assert.throws(()=>sign().seal(h,replaced,{...event,digest:digest(replaced)},route.anchor));
 }
});

import {sealResult,verifyResult} from '../../src/server/agent-mail-signature.ts';
const outcome=JSON.stringify({title:'结果',summary:'已核对',kind:'final',body:'完成',files:[]});
const started=instant+2300,ended=instant+4200;
function executed(tool:'codex'|'qoder'='codex'){
 const {grant,row:source,mini}=publication(tool);
 const rows=[source];
 function add(kind:MarketEvent['kind'],at:number,data?:string){
  const event:MarketEvent={...source.event,operation:randomUUID(),attempt:1,target:null,kind,
   message:tool+' · '+kind,digest:data?digest(data):null};
  const r={...source,sha:digest(event.operation).slice(0,40),parent:rows.at(-1)!.sha,event,at:stamp(at)};
  rows.push(r);return r;
 }
 const claim=add('claim',instant+1100).sha;
 add('start',started);add('progress',ended);
 const data=sealResult(mini,grant.authorizationId,grant.handoff,outcome,claim,started,ended);
 const row=add('deliver',ended,data);
 return {grant,mini,rows,row,claim,data};
}
test('a signed result accepts GitHub second precision and an expired but timely executed grant, only on its own chain',()=>{
 for(const tool of ['codex','qoder'] as const){
  const {data,row,rows,mini,grant}=executed(tool);
  verifyResult(data,row,rows,grant,mini.publicKey);
  const {mailResult,...original}=JSON.parse(data);
  assert.equal(JSON.stringify(original),outcome);
  assert.equal(mailResult.claim,rows[1]!.sha);
  assert.equal(mailResult.digest,digest(outcome));
  assert.equal(mailResult.endedAt,ended);
  for(const mutate of [
   (r:SignedEvent[])=>{r[1]!.event.message='external · claim';},
   (r:SignedEvent[])=>{r[2]!.event.message='external · start';},
   (r:SignedEvent[])=>{r[2]!.at=stamp(ended);},
   (r:SignedEvent[])=>{r[0]!.event.digest='c'.repeat(64);},
   (r:SignedEvent[])=>{r[1]!.verified=false;},
   (r:SignedEvent[])=>{r[1]!.actor=99;},
   (r:SignedEvent[])=>{r[1]!.event.handoff=randomUUID();},
   (r:SignedEvent[])=>{r[3]!.parent=grant.head;},
   (r:SignedEvent[])=>{r.splice(2,1);},
  ]) {
   const changed=structuredClone(rows);mutate(changed);
   assert.throws(()=>verifyResult(data,row,changed,grant,mini.publicKey));
  }
  assert.throws(()=>verifyResult(data,{...row,sha:'e'.repeat(40)},rows,grant,mini.publicKey));
  assert.throws(()=>verifyResult(data,row,rows,grant,deviceKey().publicKey));
 }
});
test('result verification rejects a substitute device, operation, clock, claim and content even under a newly hashed delivery',()=>{
 const {data,rows,mini,grant,claim}=executed();
 function rejected(bytes:string,receiver=mini.publicKey){
  const changed=structuredClone(rows),row=changed.at(-1)!;
  row.event.digest=digest(bytes);
  assert.throws(()=>verifyResult(bytes,row,changed,grant,receiver));
 }
 const other=deviceKey();
 rejected(sealResult(other,grant.authorizationId,grant.handoff,outcome,claim,started,ended),other.publicKey);
 rejected(sealResult(mini,randomUUID(),grant.handoff,outcome,claim,started,ended));
 rejected(sealResult(mini,grant.authorizationId,randomUUID(),outcome,claim,started,ended));
 rejected(sealResult(mini,grant.authorizationId,grant.handoff,outcome,'e'.repeat(40),started,ended));
 rejected(sealResult(mini,grant.authorizationId,grant.handoff,outcome,claim,started,ended+1500));
 rejected(sealResult(mini,grant.authorizationId,grant.handoff,outcome,claim,instant,ended));
 rejected(data.replace('完成','换稿'));rejected(outcome);
 const tampered=JSON.parse(data);tampered.mailResult.signature='a'.repeat(86);
 rejected(JSON.stringify(tampered));
 for(const end of [started-1,started+1_800_001])assert.throws(()=>sealResult(mini,grant.authorizationId,grant.handoff,outcome,claim,started,end));
});
