import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {webcrypto} from 'node:crypto';
import {Ajv2020} from 'ajv/dist/2020.js';
import {verifyOpen} from '../server/legacy-dispatch/open-task.ts';

const json=name=>JSON.parse(readFileSync(new URL('../../receiver/protocol/'+name,import.meta.url),'utf8'));
const {a,b,raw}=json('public-vector.json');
const encoder=new TextEncoder();
function sorted(x){
 if(Array.isArray(x))return x.map(sorted);
 if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,sorted(v)]));
 return x;
}
const jcs=x=>JSON.stringify(sorted(x));

test('OT1 fixed public vector and independent WebCrypto producer/consumer',async()=>{
 const validate=new Ajv2020().compile(json('ot1.schema.json'));
 const envelope=JSON.parse(raw),{body,signature}=envelope;
 assert(validate(envelope),JSON.stringify(validate.errors));
 const api=webcrypto.subtle;
 const key=await api.importKey('spki',Buffer.from(a.key,'base64url'),'Ed25519',false,['verify']);
 const proof=x=>encoder.encode('aurora.open-task/1\n'+jcs(x));
 const sha=async bytes=>Buffer.from(await api.digest('SHA-256',bytes)).toString('hex');
 assert(await api.verify('Ed25519',key,Buffer.from(signature,'base64url'),proof(body)));
 const {orderHash,...rest}=body;
 assert.equal(await sha(encoder.encode(jcs(rest))),orderHash);
 assert.deepEqual(verifyOpen(Buffer.from(raw),a,b),body);
 for(const bad of [raw+' ',raw.replace('12 件','13 件'),raw.replace('{"body":','{"body":1,"body":')])
  assert.throws(()=>verifyOpen(Buffer.from(bad),a,b));
 assert.throws(()=>verifyOpen(Buffer.from(raw),b,a));
 const keys=await api.generateKey('Ed25519',true,['sign','verify']);
 const bytes=await api.exportKey('spki',keys.publicKey);
 const sender={...a,key:Buffer.from(bytes).toString('base64url')};
 const event={...body,from:{email:sender.email,fingerprint:await sha(bytes)},type:'progress',seq:3,payload:{text:'完成核对'}};
 const reverse={body:event,signature:Buffer.from(await api.sign('Ed25519',keys.privateKey,proof(event))).toString('base64url')};
 assert(validate(reverse));
 assert.deepEqual(verifyOpen(Buffer.from(jcs(reverse)),sender,b),event);
 assert(!validate({...reverse,body:{...event,payload:{...event.payload,command:'invalid'}}}));
});

import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {startLocalHost} from '../../src/server/local-host.ts';
import {nativeMail} from '../server/legacy-dispatch/mail-native.ts';

test('OP05 independent resident consumer verifies an order and returns only to the signed issuer',async t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'ot1-reference-'));
 const h=await startLocalHost({dataDir:root,port:0,modelEnvironment:{},cloudEnvironment:{}});
 const worker=new Worker(`
  const {parentPort}=require('node:worker_threads');
  parentPort.on('message',({title,brief})=>{
   if(title==='合计'&&brief==='12 + 8')parentPort.postMessage('按说明书核对，合计为 '+(12+8)+' 件。');
  });
 `,{eval:true});
 t.after(async()=>{await worker.terminate();await h.close();rmSync(root,{force:true,recursive:true});});
 const api=webcrypto.subtle,keys=await api.generateKey('Ed25519',true,['sign','verify']);
 const sha=async bytes=>Buffer.from(await api.digest('SHA-256',bytes)).toString('hex');
 const sign=async data=>Buffer.from(await api.sign('Ed25519',keys.privateKey,encoder.encode(data))).toString('base64url');
 const key=Buffer.from(await api.exportKey('spki',keys.publicKey)).toString('base64url');
 const peer={email:'resident@example.org',key},from='issuer@example.org';
 const incoming=[],sent=[],id=()=>crypto.randomUUID();
 const mail={me:async()=>from,send:async(m,check)=>{await check?.();sent.push(m);},
  list:async()=>incoming.map((row,i)=>({subject:row.subject,id:String(i)})),
  read:async i=>({id:i,subject:incoming[i].subject,from:peer.email,to:[from],attachments:[{id:'part',name:incoming[i].name,size:incoming[i].bytes.length}]}),
  download:async i=>incoming[i].bytes};
 const w=h.workspace.id,r=h.management,s=nativeMail(root,'sender',w,r,h.contents,mail,()=>from,mail.me,()=>{});
 t.after(()=>s.close());
 const sender=JSON.parse((await s.command({action:'card'})).code);
 await s.command({action:'bind',name:'常驻核算器',code:JSON.stringify(peer),confirmed:true,role:'sender'});
 await s.tick();
 const hello=JSON.parse(sent[0].files[0].bytes);
 const source=id(),target=hello.event.route.source,delegate=id(),at=Date.now();
 const publicKey=await api.importKey('spki',Buffer.from(sender.key,'base64url'),'Ed25519',false,['verify']);
 assert(await api.verify('Ed25519',publicKey,Buffer.from(hello.signature,'base64url'),encoder.encode(JSON.stringify(['aurora.native-mail/2',sender.key,from,key,peer.email,hello.event]))));
 const data=JSON.stringify({role:'receiver',protocol:'OT1',paused:['codex','qoder'],at,delegate,validUntil:at+604800000});
 const event={route:{source,target},kind:'availability',id:id(),seq:0,data,hash:await sha(encoder.encode(data))};
 const signature=await sign(JSON.stringify(['aurora.native-mail/2',key,peer.email,sender.key,from,event]));
 incoming.push({subject:'Aurora AM1 '+event.id+' 0 availability',name:'aurora-am1.txt',bytes:Buffer.from(JSON.stringify({event,signature}))});
 await s.tick();
 const p=(await s.command({action:'view'})).peers[0];
 assert(p.delegated);
 const task=r.createTask({workspaceId:w,operationId:id(),name:'合计',initialBrief:{body:'12 + 8',references:[],providedBy:''}}).id;
 const v=r.collaboration.view(w,task);
 await s.command({action:'send',task,binding:p.binding,revision:p.revision,
  order:{task,version:1,tool:'delegate',confirmed:true,files:[],materials:[],revision:v.item.revision,collaboration:v.revision,schedule:{hours:2,runMinutes:30},output:''}});
 const order=sent.at(-1),envelope=JSON.parse(order.files[0].bytes),o=envelope.body;
 assert.equal(order.to,peer.email);
 assert.equal(o.type,'order');assert.equal(o.relation,target);assert.equal(o.epoch,source);
 assert.equal(o.capabilityRevision,delegate);assert(o.payload.startBefore>Date.now());
 assert(await api.verify('Ed25519',publicKey,Buffer.from(envelope.signature,'base64url'),encoder.encode('aurora.open-task/1\n'+jcs(o))));
 let seq=0;
 async function emit(type,payload){
  const body={...o,from:o.to,to:o.from,relation:source,epoch:target,type,payload,eventId:id(),seq:++seq,createdAt:Date.now()};
  const signature=await sign('aurora.open-task/1\n'+jcs(body));
  incoming.push({subject:'Aurora OT1 '+body.eventId,name:'aurora-ot1.json',bytes:Buffer.from(jcs({body,signature}))});
 }
 await emit('claimed',{text:''});
 const result=once(worker,'message');
 worker.postMessage({title:o.payload.title,brief:o.payload.brief});
 await emit('started',{text:''});
 const [body]=await result;
 await emit('progress',{text:'已复算两项。'});
 await emit('delivery',{kind:'final',title:'合计',body,summary:'核算结果',attachments:[]});
 const missing=incoming.splice(2,1)[0];
 await s.tick();assert.equal(r.deliveries.list(w,task).deliveries.length,0);
 incoming.push(missing);
 await s.tick();await s.tick();
 const entries=r.deliveries.list(w,task).deliveries;
 assert.equal(entries.length,1);assert(!entries[0].review);
 assert.equal((await r.deliveries.detail(w,task,entries[0].id,entries[0].version)).body.text,body);
 assert.equal(JSON.parse(sent.at(-1).files[0].bytes).body.type,'received');
});
