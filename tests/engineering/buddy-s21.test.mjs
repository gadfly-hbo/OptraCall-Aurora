import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

function fixture(t){
 const pages=[];
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb-d-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 mkdirSync(join(home,'Downloads'));
 const base=join(home,'.aurora-workbuddy-personal'),run=personalSession(base,undefined,{open:url=>pages.push(url),check:()=>{}});
 const get=(action,id)=>run({action,id});
 const read=id=>get('taskView',id);
 const ref=async id=>{
  const v=await read(id);
  return {id,rev:v.item.revision,version:v.current.version,collab:v.chat.revision,draft:v.draft?.revision??0};
 };
 const cmd=async(action,id,a={})=>{const {draft,...v}=await ref(id);return run({action,key:key(),...v,...(action==='publish'?{draft}:{}),...a})};
 const group=async(action,id,a={})=>run({action,id,key:key(),rev:(await get('caseView',id)).item.revision,...a});
 const create=async(action,name)=>(await run({action,key:key(),name})).id;
 return {pages,home,base,run,cmd,get,group,create,read,ref};
}
async function begin(t){
 const f=fixture(t),id=await f.create('task','采购');
 await f.cmd('publish',id,{body:'比较到货价'});
 const send=(a={})=>f.cmd('submitLocal',id,{title:'到货价',text:'10100',...a});
 const page=async(d,decision='accepted',complete=false)=>{
  const k=key();
  const reply=await f.cmd('prepareDecision',id,{...d,key:k,decision,complete});
  assert.deepEqual(reply,{pending:true});
  const u=new URL(f.pages.at(-1));
  return async(action='confirm',note='',origin=u.origin)=>{
   const res=await fetch(u.origin+'/local',{method:'POST',headers:{origin,authorization:'Bearer '+u.hash.slice(1),'content-type':'application/json'},body:JSON.stringify({action,note})});
   if(!res.ok)throw Error('refused '+res.status);
   return res.json();
  };
 };
 return {...f,id,send,page};
}

test('U3 本人报告复用，同键回查，重开核准确正文，不造交接',async t=>{
 const {base,id,cmd,read,ref,run}=await begin(t);
 const r=await cmd('report',id,{title:'原报告',reportVersion:0,text:'10100'});
 const {draft,...v0}=await ref(id);const a={action:'submitLocal',...v0,key:key(),reportId:r.reportId,reportVersion:r.version};
 const d=await run(a);
 const again=personalSession(base);
 assert.deepEqual(await again(a),d);
 assert.deepEqual((await again({action:'localReceipt',id,key:a.key})).result,d);
 await assert.rejects(again({...a,stage:true}));
 await assert.rejects(cmd('submitLocal',id,{reportId:r.reportId,reportVersion:r.version}));
 const v=await read(id);assert.equal(v.deliveries.length,1);assert.equal(v.reports.length,1);
 assert.equal(v.chat.handoffs.length,0);
 const {detail}=await again({action:'delivery',id,...d});
 assert.equal(detail.delivery.basis.kind,'local-assessment');
 assert.equal(detail.body.text,'10100');assert.equal(detail.body.contentId,v.reports[0].originals[0].id);
});

test('U4/U5 非本人入口拒绝、缺口和新版、原决定、原子完成',async t=>{
 const {send,id,read,run,cmd,page,base}=await begin(t);
 const first=await send();
 await assert.rejects(cmd('review',id,{...first,decision:'accepted',complete:true,note:''}));
 await assert.rejects(cmd('confirmDecision',id,{...first,confirmed:true}));
 await assert.rejects(personalSession(base,{model:true,turn:'x',conversation:'c'})({op:'confirmDecision',id,...first}));
 const approve=await page(first,'supplement');
 await assert.rejects(approve('confirm','补运费','http://localhost:7'));
 assert.equal((await read(id)).deliveries[0].review,null);
 await approve('confirm','补运费');
 await assert.rejects(approve('confirm','补运费'));
 const gap=(await run({action:'delivery',id,...first})).gaps[0].id;
 await assert.rejects(send());
 const d=await send({previous:first,gap,text:'含运费 100'});
 assert.equal(d.version,2);assert.equal(d.deliveryId,first.deliveryId);
 await assert.rejects(page(first));
 const accept=await page(d,'accepted',true);
 await accept();
 const v=await read(id);
 assert.equal(v.item.status,'done');assert.equal(v.deliveries.length,2);
 assert.equal(v.deliveries[1].review.decision,'supplement');
 assert.equal(v.deliveries[0].response.gapId,gap);
});

test('U4 阶段、拒绝、并发和取消',async t=>{
 const {id,send,cmd,read,page}=await begin(t);
 const d=await send({stage:true});
 await assert.rejects(page(d,'accepted',true));await assert.rejects(cmd('self',id,{note:'x'}));
 await (await page(d))('close');
 assert.equal((await read(id)).deliveries[0].review,null);
 const p=await page(d),q=await page(d,'rejected');
 const out=await Promise.allSettled([p(),q('confirm','核价不符')]);
 assert.equal(out.filter(x=>x.status==='fulfilled').length,1);
 assert.notEqual((await read(id)).item.status,'done');
});

test('U5 缺件阻断、原件补齐、页过期、拒绝需理由',async t=>{
 const {base,send,run,id,read,cmd,page}=await begin(t);
 const original=Buffer.from('运费,100');
 const first=key();
 await run({action:'chunk',key:first,revision:0,body:original.toString('base64')});
 const d=await send({key:first,file:{name:'运费.csv',size:original.length}});
 const file=(await run({action:'delivery',id,...d})).detail.materials.find(x=>x.material.kind==='file').content;
 const {readdirSync,renameSync}=await import('node:fs');
 const root=join(base,'space');
 const path=readdirSync(root,{recursive:true}).find(x=>x.endsWith(join('contents',file.id,'payload')));
 renameSync(join(root,path),join(base,'held-test-file'));
 await assert.rejects(page(d));
 const wrong=key(),other=Buffer.from('运费,999');
 await run({action:'chunk',key:wrong,revision:0,body:other.toString('base64')});
 const lost=(await run({action:'delivery',id,...d})).detail.materials.find(x=>x.state!=='ready').material.id;
 await assert.rejects(cmd('repairLocal',id,{...d,key:wrong,material:lost,file:{name:'运费.csv',size:other.length}}));
 const old=await page(d,'rejected');
 const material=(await run({action:'delivery',id,...d})).detail.materials.find(x=>x.state!=='ready').material.id;
 const k=key(),b=Buffer.from('运费,100');
 await run({action:'chunk',key:k,revision:0,body:b.toString('base64')});
 await cmd('repairLocal',id,{...d,key:k,material,file:{name:'运费.csv',size:b.length}});
 await assert.rejects(old('confirm','拒绝'));
 const v=await read(id);assert.equal(v.deliveries.length,1);assert.equal(v.deliveries[0].version,1);
 await assert.rejects((await page(d,'rejected'))());
 await (await page(d,'rejected'))('confirm','不符合');
 assert.equal((await read(id)).deliveries[0].review.decision,'rejected');
});

test('U3/U5 文件单交、仅通过本份、改要求不追认旧件',async t=>{
 const {send,id,read,run,page,cmd}=await begin(t);
 const k=key(),bytes=Buffer.from('合成文件');
 await run({action:'chunk',key:k,body:bytes.toString('base64'),revision:0});
 const file=await send({text:'',key:k,file:{name:'成果.txt',size:bytes.length},stage:true});
 await (await page(file))();
 assert.equal((await read(id)).deliveries[0].review.completeTask,false);
 const d=await send();await (await page(d,'supplement'))('confirm','缺少运费');
 const {gaps}=await run({action:'delivery',id,...d});
 await cmd('publish',id,{body:'另计安装费用'});
 await assert.rejects(send({previous:d,gap:gaps[0].id}));
 const n=await send({text:'新要求下重新核对'});
 const v=await read(id);
 assert.equal(n.version,1);assert.notEqual(n.deliveryId,d.deliveryId);
 assert.equal(v.deliveries[0].briefVersion,v.current.version);
 assert.equal(v.deliveries[1].review.decision,'supplement');
});

test('U5 同名不等于原件，未知或不同摘要不得同版补齐',async t=>{
 {
  const {send,run,id,cmd}=await begin(t);
  await assert.rejects(send({missing:'原件.txt',expected:{sizeBytes:3,sha256:createHash('sha256').update('abc').digest('hex')}}));
  const d=await send({missing:'原件.txt'});
  const context=()=>run({action:'delivery',id,...d});
  const material=(await context()).detail.materials.find(x=>x.state!=='ready').material.id;
  const k=key();
  await run({action:'chunk',key:k,revision:0,body:Buffer.from('aaa').toString('base64')});
  await assert.rejects(cmd('repairLocal',id,{...d,key:k,material,file:{name:'原件.txt',size:3}}));
  assert.equal((await context()).canAccept,false);
 }
});
test('U3 提交中断重开可查已保全内容，按原键续办一次',async t=>{
 const {base,run,id,ref}=await begin(t);
 const {draft,...before}=await ref(id);
 const request={action:'submitLocal',key:key(),...before,title:'采购',text:'首段',file:{name:'样本.csv',size:3}};
 const chunk={action:'chunk',key:request.key,revision:0,body:Buffer.from('abc').toString('base64')};
 // Simulate a restarted Host after the material steps, before its delivery receipt.
 const {reviewWorkBuddySpace}=await import('../../src/server/workbuddy-runtime.ts');
 const db=reviewWorkBuddySpace(join(base,'space')).open();
 let snapshot;
 const log={};
 const {createHash}=await import('node:crypto');
 const {action,...args}=request;
 const input={op:action,...args,personal:true,stage:false,file:{name:request.file.name,bytes:chunk.body}};
 try{
  await assert.rejects(db.work(input,log,()=>{
   snapshot=structuredClone(log);
   if(log[request.key]?.steps[2])throw Error('interrupted');
  }),/interrupted/);
 }finally{await db.close()}
 const {readdirSync}=await import('node:fs');
 const ledger=join(base,'space',readdirSync(join(base,'space'),{recursive:true}).find(x=>x.endsWith('receipts.json')));
 const old=JSON.parse(readFileSync(ledger));writeFileSync(ledger,JSON.stringify({...old,...snapshot}));
 const next=personalSession(base);
 const v=await next({action:'taskView',id});
 assert.equal(v.unfinished[0].key,request.key);
 const state=await next({action:'localReceipt',id,key:request.key});
 assert.equal(state.result,null);assert.equal(state.saved.length,1);
 assert.equal(state.saved[0].sha256,createHash('sha256').update('首段').digest('hex'));
 await next(chunk);await next(request);
 assert.equal((await run({action:'taskView',id})).deliveries.length,1);
});
