import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {catalogFor,share,resolveScope,authorize,validateProof,type Sharing} from './legacy-dispatch/device-access.ts';
import type {Source} from './legacy-dispatch/agent-mail-resources.ts';
import type {Access} from '../../src/shared/agent-mail-access.ts';

function source(kind:Source['kind']='mdn'):Source{
 return {kind,id:randomUUID(),revision:randomUUID(),label:'公开',enabled:true,files:[],location:'/private',identity:'sensitive'};
}
function create(){
 const a:Sharing={key:randomUUID(),agents:['codex']},items=[source(),source('wiki')];
 const c=()=>catalogFor(a,items);
 const grant=()=>({mode:'research',resources:[items[0]!.id],query:'CSV',confirmed:true,share:false,serial:c().serial} as Access);
 return {a,c,items,grant};
}
test('DA01 only opt-in names on this peer, no implicit or future sharing',()=>{
 const {a,c,items}=create(),x=items[0]!;
 assert.deepEqual(c().resources,[]);
 share(a,x,true);assert.equal(c().resources.length,1);
 assert.doesNotMatch(JSON.stringify(c()),/private|sensitive|identity|location/);
 assert.equal(catalogFor({key:randomUUID(),agents:a.agents},items).resources.length,0);
 x.revision=randomUUID();assert.equal(c().resources.length,0);
});
test('DA02 / DA03 a refresh does not renew a grant or invalidate unrelated items',()=>{
 const {a,c,items,grant}=create(),x=items[0]!;
 share(a,x,true);const g=authorize(a,items,grant(),'codex');
 share(a,items[1]!,true);
 assert.equal(resolveScope(a,items,g,'codex').initial.length,1);
 assert.throws(()=>resolveScope(a,items,g,'qoder'));
 assert.throws(()=>resolveScope({...a,key:randomUUID()},items,g,'codex'));
 share(a,x,false);share(a,x,true);
 assert.throws(()=>resolveScope(a,items,g,'codex'));
 assert.equal(c().resources.length,2);
});
test('DA04 / DA08 no mixed scopes, changed query, or delivery to an unapproved peer',()=>{
 const {a,items,grant}=create();share(a,items[0]!,true);
 const file=source('file');items.push(file);share(a,file,true);
 assert.throws(()=>authorize(a,items,{...grant(),resources:[items[0]!.id,file.id]},'codex'));
 const g=authorize(a,items,grant(),'codex');
 assert.throws(()=>validateProof(a,{...g,choice:{...g.choice,share:true}},'codex'));
 assert.throws(()=>validateProof(a,{...g,choice:{...g.choice,query:'other'}},'codex'));
});

import {mkdtempSync,writeFileSync,renameSync,rmSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {selectedPath} from './legacy-dispatch/agent-mail-resources.ts';
import {directory,reconcile} from './legacy-dispatch/device-directory.ts';
import {delegation,newActivity,decisionKey,verifyReleased,type DeviceJob} from './legacy-dispatch/device-delegation.ts';
import {digest} from '../../src/server/market-protocol.ts';
import type {Packet} from './legacy-dispatch/device-transfer.ts';
import {recordDisclosure} from './legacy-dispatch/agent-mail-access.ts';

test('DA02 heartbeat invalidates even same-name, same-byte replacements and the renewal is explicit',async t=>{
 const dir=mkdtempSync(join(realpathSync(homedir()),'aurora-source-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'quarter.csv');writeFileSync(file,'store,purchased\nA,1');
 const x=selectedPath(source('file'),file),a=create().a,b=create().a;
 const stopped:string[]=[];
 const d=directory(dir,{sources:[x]},()=>[a,b],()=>[],p=>stopped.push(p.key),()=>{});
 for(const p of [a,b])await d.command(p,{action:'share',allow:true,selection:x.id,revision:x.revision,serial:0});
 assert.ok(d.update(a,1).current);
 renameSync(file,file+'.old');writeFileSync(file,'store,purchased\nA,1');
 assert.deepEqual(d.update(a,1).delta?.resources,[]);
 assert.deepEqual(stopped,[a.key,b.key]);
 const snapshot=d.inspect(x.id).snapshot;
 writeFileSync(file,'store,purchased\nA,0');
 await assert.rejects(d.command(a,{action:'renewSource',selection:x.id,revision:x.revision,confirmed:true,snapshot}));
 await d.command(a,{action:'renewSource',selection:x.id,revision:x.revision,confirmed:true,snapshot:d.inspect(x.id).snapshot});
 assert.equal(d.update(a,1).catalog?.resources.length,1);
 assert.equal(d.update(b,1).delta?.resources.length,0);
});
test('DA08 legacy, stale and offline catalogs are not fresh authority',()=>{
 const {a,c}=create();
 const book={...a,catalog:{...c(),at:Date.now()-90000000,serial:2}};
 assert.throws(()=>reconcile(book,{catalog:{...c(),serial:1}}));
 reconcile(book,{current:true});assert.ok(book.catalog.at>Date.now()-1000);
 reconcile(book,{});assert.equal(book.catalog,undefined);
});
test('DA07 extra grant tracks the exact addition and cannot be replayed',async()=>{
 const {a,items,grant}=create();
 for(const x of items)share(a,x,true);
 const permit=authorize(a,items,grant(),'codex');
 const p={permit,tool:'codex',job:permit.job,authorizationId:randomUUID(),handoff:randomUUID()} as Packet;
 const j={key:p.job,peer:a.key,task:'',name:'',sum:'',raw:'',updated:1,detail:'',status:'running',activity:newActivity(a,items,p)} as DeviceJob;
 const {tools,check}=delegation('',j,a,p,()=>items,()=>{},()=>{},()=>[]);
 const extra=tools().session.tools.find(x=>x.name==='request_access')!;
 const ask=()=>extra.run({index:1,reason:'核对术语'},new AbortController().signal);
 const result=ask();assert.equal(j.activity!.pending?.resource,items[1]!.id);
 assert.notEqual(j.activity!.pending?.reason,"核对术语");
 j.activity!.pending!.allow=true;await result;
 check();share(a,items[1]!,false);assert.throws(check);
});
test('DA05 device cannot claim local approval or substitute bytes, destination or release kind',async()=>{
 const data=Buffer.from('a,b\n1,2'),sha=digest(data),file={id:randomUUID(),name:'Aurora-example.csv',at:'',stage:false,size:data.length,sha};
 const offer={request:randomUUID(),until:Date.now()+10000,allow:true,final:true,file};
 const j={peer:'one',task:'task',sum:'hash',activity:{offer}} as DeviceJob;
 const raw=JSON.stringify({kind:'final',title:'隔离计算成果',summary:'已核对批准的单件文件',body:'本次仅交回已独立核准的文件。请核对原件。',
  files:[{name:'result.csv',base64:data.toString('base64'),sizeBytes:data.length,sha256:sha}]});
 await assert.rejects(verifyReleased(j,raw));
 j.decisions={[offer.request]:decisionKey(j,true)};
 await verifyReleased(j,raw);
 file.stage=true;
 await assert.rejects(verifyReleased(j,raw));file.stage=false;
 await assert.rejects(verifyReleased(j,raw.replace('final','stage')));
 await assert.rejects(verifyReleased(j,raw.replace(data.toString('base64'),'YWJj')));
 await assert.rejects(verifyReleased({...j,task:'other'},raw));
});
test('DA05 fixed summary disclosure history survives switching channels',t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'aurora-diff-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const row=Array(10).fill(20);
 recordDisclosure(root,[row],row);
 assert.throws(()=>recordDisclosure(root,[],[...row.slice(0,9),21]));
});


test('DA02 revocation of one executor does not revoke the other, including after re-enable',()=>{
 const {a,items,grant}=create();a.agents.push('qoder');share(a,items[0]!,true);
 const c=authorize(a,items,grant(),'codex'),q=authorize(a,items,grant(),'qoder');
 delete a.seals?.codex;
 assert.throws(()=>validateProof(a,c,'codex'));
 authorize(a,items,grant(),'codex');
 assert.throws(()=>validateProof(a,c,'codex'));
 validateProof(a,q,'qoder');
});

test('DA01/02 adjacent change, missing serial, duplicate receipt and local removal',async()=>{
 const {a,items}=create(),book={...a,catalog:catalogFor(a,items)};
 const d=directory('',{sources:items},()=>[a],()=>[],()=>{},()=>{});
 const x=items[0]!,op={selection:x.id,revision:x.revision};
 await d.command(a,{action:'share',...op,allow:true,serial:0});
 const change=d.update(a,0);
 assert.ok(change.delta);
 reconcile(book,change);
 assert.equal(book.catalog.resources.length,1);
 assert.throws(()=>reconcile(book,change));
 await d.command(a,{action:'removeSource',...op,confirmed:true});
 assert.equal(items.length,1);
 assert.equal(d.update(a,0).catalog?.resources.length,0);
 reconcile(book,d.update(a,1));assert.equal(book.catalog.resources.length,0);
});

import {downloadResult} from './legacy-dispatch/device-delegation.ts';
import {part,width} from './legacy-dispatch/device-transfer.ts';

test('DA05/07 original receipt resumes exactly at a verified boundary, corrupt bytes never imported',async()=>{
 const raw='甲'.repeat(width*2+3),hash=digest(raw),j={received:true} as DeviceJob;
 const read=async(index:number)=>part(raw,index);
 const get=(load:typeof read)=>downloadResult(j,hash,load,()=>{},()=>false);
 await assert.rejects(get(async index=>{if(index===1)throw Error('offline');return read(index);}));
 assert.equal(j.download?.raw.length,width);
 await assert.rejects(get(async index=>({...part(raw,index),bytes:'x'.repeat(width)})));
 const restored=JSON.parse(JSON.stringify(j));
 const calls:number[]=[];
 assert.equal(await downloadResult(restored,hash,async i=>{calls.push(i);return read(i);},()=>{},()=>false),raw);
 assert.deepEqual(calls,[1,2]);
 j.stop=true;await assert.rejects(get(read));
});

test('DA02 / DA07 a changed executor login or guest cannot reuse the previous preflight',()=>{
 const {a,items,grant}=create();share(a,items[0]!,true);
 const host={...a,rights:{machine:'v1',accounts:{codex:'account'}}};
 const g=authorize(host,items,grant(),'codex');
 host.rights.accounts.codex='changed';
 assert.throws(()=>resolveScope(host,items,g,'codex'));
 host.rights.accounts.codex='account';host.rights.machine='v2';
 assert.throws(()=>resolveScope(host,items,g,'codex'));
});

import {X509Certificate} from 'node:crypto';
import {identity,signOrder,verifyOrder} from './legacy-dispatch/device-link.ts';
test('DA03 the exact job, timing, audience and material bytes require the original paired sender',t=>{
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'aurora-order-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const sender=identity(dir),cert=new X509Certificate(sender.cert).raw;
 const data={workspace:'one',handoff:'h',body:'a',files:['first'],expiresAt:50,plan:{runMinutes:30},permit:{peer:'mini',job:'j'}};
 const raw=JSON.stringify(data),signature=signOrder(sender,raw);
 verifyOrder(cert,raw,signature);
 assert.throws(()=>verifyOrder(new X509Certificate(identity(dir).cert).raw,raw,signature));
 for(const key of Object.keys(data))assert.throws(()=>verifyOrder(cert,JSON.stringify({...data,[key]:'other'}),signature));
});

import {activity} from './legacy-dispatch/device-delegation.ts';
test('DA05 private calculation results and error states stay on receiver',()=>{
 const {grant}=create();
 const payload=activity({choice:{...grant(),mode:'analysis',compute:{engine:'node',local:true,visibility:'local'}},labels:['input'],history:['隔离计算受阻','隔离计算完成','stderr']});
 assert.doesNotMatch(JSON.stringify(payload),/受阻|完成|stderr/);
});

import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {deviceDirectory,pendingDeviceJob,unsettledDevice} from '../../src/server/device-eligibility.ts';
test('DA08 legacy readers cannot dispatch or return protected jobs, new occupancy guards still count them',t=>{
 const root=mkdtempSync(join(realpathSync(tmpdir()),'aurora-device-'));
 const dir=deviceDirectory(root,root,'workspace');mkdirSync(dir,{mode:0o700});
 const db=new DatabaseSync(join(dir,'private.sqlite'));
 t.after(()=>{db.close();rmSync(root,{recursive:true,force:true});});
 db.exec('CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL);CREATE TABLE enhanced(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
 db.prepare('INSERT INTO enhanced VALUES(?,?)').run('job',JSON.stringify({status:'running',task:'a'}));
 assert.equal(db.prepare('SELECT * FROM records').all().length,0);
 assert.equal(pendingDeviceJob(root,root,'workspace','b'),false);
 assert.equal(pendingDeviceJob(root,root,'workspace','a'),true);
 assert.equal(unsettledDevice(root,root,'workspace'),true);
});

import {encodePacket,decodePacket} from './legacy-dispatch/device-transfer.ts';
import {validPlan} from '../../src/server/agent-mail-schedule.ts';
test('DA08 old schedule parser cannot accept the signed enhanced envelope',()=>{
 const p={plan:{priority:'normal',runMinutes:30},permit:{}} as Packet;
 const raw=encodePacket(p);
 assert.equal(validPlan(JSON.parse(raw).plan),false);
 assert.deepEqual(decodePacket(raw),p);
 assert.throws(()=>decodePacket(JSON.stringify(p)));
});
test('DA05 plain text does not qualify as CSV merely because the model may read it',t=>{
 const dir=mkdtempSync(join(realpathSync(homedir()),'aurora-text-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'sample.md');writeFileSync(path,'example');
 const a=create().a;
 const items=[selectedPath(source('file'),path),selectedPath(source('output'),dir),source('guest')];
 for(const x of items)share(a,x,true);
 assert.throws(()=>authorize(a,items,{mode:'analysis',confirmed:true,query:'',serial:3,resources:items.map(x=>x.id),
  share:false,compute:{engine:'python',visibility:'model',local:true}},'codex'),/CSV/);
});

import {directorySignals} from './legacy-dispatch/device-directory.ts';
test('DA02 a pending heartbeat wakes only for its own changed revision or shutdown',async()=>{
 const notices=directorySignals(),a=create().a,b=create().a;
 const first=notices.wait(a),other=notices.wait(b);
 notices.changed([a,b]);share(a,source(),true);notices.changed([a,b]);
 assert.equal(await first,true);
 notices.close();assert.equal(await other,false);
});
