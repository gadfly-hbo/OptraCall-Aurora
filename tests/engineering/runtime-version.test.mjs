import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {buildKey,sha256} from '../../src/server/build-identity.ts';

const now=Date.UTC(2026,11,30);
const hash='1'.repeat(64);
function sample(product){
 const fields={product,format:1,target:'1.2.3',commit:'a'.repeat(40),tree:'b'.repeat(40),dirty:false,sequence:3,
  source:'main-first-parent',reasons:[],version:'1.2.3-dev.3+gaaaaaaa',lockSha256:hash,node:process.version,esbuild:'0.28.2',platform:process.platform,arch:process.arch};
 return {...fields,buildId:buildKey(fields)};
}
for(const product of ['aurora','workbuddy'])test('E · '+product+' · receipt authority, freshness, identity and rollback',async t=>{
 const {runtimeVersion,retainReceipt}=await import('../../src/server/runtime-version.ts');
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'runtime-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const identity=sample(product);
 const record={product,target:identity.target,commit:identity.commit,platform:identity.platform,arch:identity.arch,
  buildId:identity.buildId,manifest:hash,form:product==='aurora'?'source':'zip',artifact:'2'.repeat(64),
  source:'gadfly-hbo/OptraCall-Aurora',revision:4,stage:'stable',rc:1,checked:now-1000,expires:now+30000};
 const input={identity,manifest:hash};
 let head;
 const trust={dir,head:()=>head};
 const read=()=>runtimeVersion(product,{...input,authority:trust},now);
 function issue(change={}){
  const data={...record,...change};
  head={revision:data.revision,artifact:record.artifact,digest:sha256(JSON.stringify(data))};
  writeFileSync(join(dir,product+'.json'),JSON.stringify(data),{mode:0o600});
  return read();
 }
 assert.equal(read().state,'pending');
 if(product==='workbuddy'&&process.platform!=='darwin'){
  assert.equal(issue().state,'pending');
  assert.equal(issue({stage:'preview'}).release,undefined);
  assert.throws(()=>retainReceipt(input,trust,record,now),/Unverified/);
  return;
 }
 assert.equal(issue().state,'stable');
 assert.equal(retainReceipt(input,trust,record,now).state,'stable');
 assert.throws(()=>retainReceipt(input,trust,{...record,stage:'preview'},now),/Unverified/);
 assert.equal(read().state,'stable');
 assert.equal(runtimeVersion(product,input,now).state,'development');
 assert.equal(issue({stage:'preview'}).release,'1.2.3-rc.1');
 assert.equal(issue({stage:'withdrawn',expires:now-1}).state,'withdrawn');
 assert.equal(issue({expires:now-1}).state,'expired');
 assert.equal(issue({stage:'offline'}).state,'offline');
 for(const stage of ['preview','stable','offline','withdrawn','conflict']){
  const event={...record,stage};
  head={artifact:record.artifact,revision:event.revision,digest:sha256(JSON.stringify(event))};
  assert.equal(retainReceipt(input,trust,event,now).state,stage);
  assert.equal(read().state,stage);
  assert.equal(read().checked,event.checked);
 }
 assert.equal(issue({manifest:'3'.repeat(64)}).state,product==='aurora'?'source':'conflict');
 for(const change of [{source:'untrusted'},{commit:'c'.repeat(40)},{product:'other'},{platform:'other'},{artifact:''},{artifact:'4'.repeat(64)},{checked:now+1},{stage:'partial'},{revision:0},{rc:0},{target:'9.9.9'},{form:'other'}]){
  assert.equal(issue(change).release,undefined,JSON.stringify(change));
 }
 issue();head.revision++;assert.equal(read().release,undefined);
 issue({stage:'withdrawn'});writeFileSync(join(dir,product+'.json'),JSON.stringify(record));
 assert.equal(read().release,undefined);
 assert.equal(read().checked,undefined);
 assert.equal(runtimeVersion(product,undefined,now).state,'unknown');
});

test('E · display the loaded client separately and never copy a peer or raw metadata',async()=>{
 const {versionView}=await import('../../src/shared/runtime-version.ts');
 const {runtimeVersion}=await import('../../src/server/runtime-version.ts');
 const identity=sample('aurora');
 const data=runtimeVersion('aurora',{identity,manifest:hash,changed:()=>true});
 assert.equal(versionView(data).status,'待重新加载');
 assert.equal(versionView({...data,state:'withdrawn'}).note.includes('已撤回'),true);
 const peer={state:'active',version:'2.1.0-dev.7+gbbbbbbb'};
 const ui=versionView({...data,peer,account:'test@example.test',port:10001,raw:'/private/data'}, {version:'1.2.3-dev.2+gccccccc',id:hash});
 assert.equal(ui.title,'构建不同');
 assert.match(ui.peer,/2\.1\.0-dev/);
 assert.match(ui.copy,/gccccccc/);
 assert.match(ui.copy,/gaaaaaaa/);
 assert.doesNotMatch(ui.copy,/private|10001|example|gbbbbbbb|Buddy/);
 for(const state of ['revoked','paused','offline','unknown']){
  const denied=versionView({...data,peer:{...peer,state}});
  assert.doesNotMatch(denied.peer,/gbbbbbbb/);
  assert.equal(denied.capability,'');
 }
 const forged=versionView({...data,peer:{state:'active',version:'private'},build:{...data.build,id:'private',version:'private',arch:'private'}});
 assert.doesNotMatch(JSON.stringify(forged),/private/);
});
