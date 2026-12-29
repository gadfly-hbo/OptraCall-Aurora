import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID as key,createHash} from 'node:crypto';
import {startLocalHost} from '../../src/server/local-host.ts';
import type {TeamGrant,TeamAuthority} from '../../src/server/team.ts';

async function setup(t:TestContext){
 const dataDir=mkdtempSync(join(tmpdir(),'aurora-team-'));
 const grants=new Map<object,TeamGrant>();
 const blocked=new Set<string>();
 const combinations=new Set<string>();
 const deniedProjection=new Set<string>();
 const team:TeamAuthority={project:(handle,ref)=>grants.get(handle)?.issuer==='compute-authorized'&&!deniedProjection.has(ref),
  clear:(_,op,mode,proof)=>!blocked.has(op)&&(mode!=='apply'||proof.owner==='publisher'&&!proof.visible.some(ref=>combinations.has(ref))),resolve:k=>grants.get(k),background:()=>[],reserve:()=>false};
 const host=await startLocalHost({dataDir,port:0,team,modelEnvironment:{},cloudEnvironment:{}});
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const r=host.management,w=host.workspace.id,op=()=>({workspaceId:w,operationId:key()});
 const task=r.createTask({...op(),name:'核算'});
 const draft=r.briefs.saveDraft({...op(),id:task.id,expectedDraftRevision:0,baseVersion:1,baseTaskRevision:task.revision,body:'核查',references:[],reason:'',providedBy:''});
 const saved=r.briefs.save({...op(),id:task.id,expectedRevision:task.revision,expectedVersion:1,draftRevision:draft.draft!.revision});
 const bytes=Buffer.from('终版，季度共用。');
 const c=(await host.contents.save({...op(),name:'正文.md',mediaType:'text/markdown',representation:{kind:'text',coverage:'full'},sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},bytes)).content;
 const initial={...op(),taskId:task.id,expectedRevision:saved.item.revision,expectedCollaborationRevision:0,title:'原始',kind:'final',summary:'季度共用。底价保密。共同交付额度的证据核对适用约束及各项例外应以版本为准。',done:'',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},basis:{kind:'local-assessment',briefVersion:saved.current!.version},materials:[{kind:'body',contentId:c.id,required:true}],replaces:null} as const;
 const receive=(rev:number,summary:string,replaces:{deliveryId:string;version:number}|null)=>r.deliveries.receive({...initial,materials:[...initial.materials],operationId:key(),expectedRevision:rev,summary,replaces});
 const d=await receive(saved.item.revision,initial.summary,null);
 const version=d.delivery.id;
 const grant:TeamGrant={workspace:w,generation:'',actor:'member',epoch:key(),issuer:'admin',audience:'north',purpose:'sign',until:Date.now()+60000,rights:['discover','use','read'],sources:[{delivery:version,version:1,part:'季度共用。',rights:['read','discover','use']}]};
 function bind(g:TeamGrant=grant){const k={};grants.set(k,g);return {k,port:host.team!(k)};}
 const input={...op(),taskId:task.id,deliveryId:version,version:1,expectedRevision:d.item.revision,expectedCollaborationRevision:0,decision:'accepted',note:'',completeTask:true,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]} as const;
 const accept=()=>r.acceptance.write({...input,opinions:[]});
 return {host,dataDir,team,grants,grant,bind,accept,input,receive,blocked,combinations,deniedProjection};
}
test('T5-01…04 trusted scope, only accepted selection, no membership replay or hidden signals',async t=>{
 const {host,grants,grant,bind,accept}=await setup(t);
 assert.equal(typeof host.team,'function','Host must offer a restricted member capability');
 assert.throws(()=>host.team!({role:'admin'}));
 const {port,k}=bind();
 assert.deepEqual(port.page().items,[]);
 await accept();
 const p=port.page();
 assert.equal(p.items.length,1);
 assert.equal(p.items[0]!.text,'季度共用。');
 const read=bind({...grant,rights:['read']}).port;
 assert.deepEqual(read.page().items,[]);
 assert.equal(read.read(p.items[0]!.ref)?.text,'季度共用。');
 const hidden=bind({...grant,sources:[{...grant.sources[0]!,part:'底价保密。',rights:['read']},...grant.sources]}).port;
 assert.deepEqual(hidden.page(),p);
 assert.deepEqual(bind({...grant,rights:['discover']}).port.page().items,[]);
 assert.deepEqual(bind({...grant,excluded:true}).port.page().items,[]);
 await assert.rejects(port.ask('核算'));
 grants.delete(k);assert.throws(()=>port.page());
 grants.set(k,{...grant,epoch:key()});assert.throws(()=>port.page());
 assert.throws(()=>bind({...grant,workspace:key()}));
});
test('T5-02…06 rejected original, correction and late withdrawal never cross a revoked boundary',async t=>{
 const {host,bind,grant,grants,input,receive}=await setup(t);
 const {port,k}=bind({...grant,sources:[...grant.sources,{...grant.sources[0]!,version:2,part:'各自核额。'}]});
 const review=host.management.acceptance;
 const no=await review.write({...input,opinions:[],decision:'rejected',completeTask:false,note:'退回更正'});
 assert.deepEqual(port.page().items,[]);
 const replacement=await receive(no.item.revision,'各自核额。',{deliveryId:input.deliveryId,version:1});
 assert.deepEqual(port.page().items,[]);
 const next={...input,operationId:key(),version:2,expectedRevision:replacement.item.revision,opinions:[]};
 const yes=await review.write(next);
 assert.equal(port.page().items[0]?.text,'各自核额。');
 const searching=port.search('核额');grants.delete(k);
 await assert.rejects(searching);
 const newer=bind({...grant,sources:[{...grant.sources[0]!,version:2,part:'各自核额。'}]}).port;
 assert.equal(newer.page().items.length,1);
 await review.write({...next,operationId:key(),expectedRevision:yes.item.revision,previousReviewId:yes.record.id,
  correctionReason:'新增证据',decision:'rejected',completeTask:false,note:'重核',stateEffect:'reopen'});
 assert.deepEqual(newer.page().items,[]);
});
test('T5-03 exact authorized pagination, coverage and component input',async t=>{
 const {accept,grant,bind}=await setup(t);await accept();
 const sources=Array.from({length:20},(_,i)=>({...grant.sources[0]!,part:'共同交付额度的证据核对适用约束及各项例外应以版本为准。'.slice(0,i+2)}));
 const a=bind({...grant,issuer:'compute-authorized',sources}).port,b=bind({...grant,issuer:'compute-authorized',sources:[{...grant.sources[0]!,part:'底价保密。',rights:[]},...sources]}).port;
 for(const offset of [0,16,19,20])assert.deepEqual(a.page(offset),b.page(offset));
 assert.equal(a.page().more,true);assert.equal(a.page(16).items.length,4);
 assert.deepEqual(await a.search('共同'),await b.search('共同'));
});
test('T5-04 uncertain dispatch remains held after a second wake',async t=>{
 const {accept,grant,host}=await setup(t);await accept();
 const {member}=await import('../../src/server/team.ts');
 const {DatabaseSync}=await import('node:sqlite');
 const {teamJournal}=await import('../../src/server/team.ts');
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('CREATE TABLE root_operations(id TEXT PRIMARY KEY,workspace_id TEXT,actor_id TEXT,request_digest TEXT,result_json TEXT,created_at TEXT)');
 const rights:TeamGrant['rights']=['discover','use','process','learn','retain'];
 const g={...grant,rights,sources:[{...grant.sources[0]!,rights}]};
 const current=()=>member({...teamJournal(db,host.workspace.id),accepted:()=>true},host.workspace.id,()=>'',{resolve:()=>g,background:()=>[],reserve:()=>true},{});
 const a=current(),item=a.items('learn')[0]!;
 assert(item);a.begin(item,a.check);
 assert.equal(current().items('learn').length,0);
 assert.equal(current().items('discover')[0]?.kind,'shared');
});
async function contributed(t:TestContext){
 const ctx=await setup(t);
 const r=ctx.host.management,workspaceId=ctx.grant.workspace;
 const op=()=>({workspaceId,operationId:key()});
 const c=r.createCase({...op(),name:'私人经历'});
 const method='先核合同是否约定共用，再汇总核额。';
 const input={...op(),caseId:c.id,expectedRevision:c.revision,action:'create' as const,kind:'feedback' as const,
  factAt:'2026-10-12T00:00:00Z',content:'唯一门店乙，底价五万。',detail:method};
 const saved=r.caseRecords.write(input);
 const note=saved.records[0]!;
 const owner={...ctx.grant,actor:note.actor.id,management:{view:'own' as const,withdraw:'own' as const},rights:[...ctx.grant.rights,'contribute' as const]};
 const share={op:key(),record:note.id,version:1,mode:'license' as const,text:method,
  audience:owner.audience,purpose:owner.purpose,recipients:['member'],until:owner.until,
  basis:'本人授权',rights:ctx.grant.rights,condition:'仅用于核额'};
 const grant={...owner,consent:share};
 const p=ctx.bind(grant).port;
 assert.equal(typeof p.contribute,'function','capability holder can submit an exact, attributed method');
 return {...ctx,p,owner,share,grant,method,op,input,saved};
}
test('T5-07…12 named revocable method, independent delivery, private amendment, withdrawal, stale handles',async t=>{
 const {p,owner,share,bind,grants,method,host,op,input,saved}=await contributed(t);
 const reader={...owner,actor:'member',rights:share.rights};
 const {port,k}=bind(reader);
 assert.throws(()=>port.contribute(share));
 assert.throws(()=>p.contribute({...share,text:'额外底价'}));
 const a=p.contribute(share);
 assert.deepEqual(p.contribute(share),a);
 assert.equal(port.page().items[0]?.text,method);
 assert.doesNotMatch(JSON.stringify(port.page()),/乙|底价|私人|local:|record/);
 assert.equal(bind({...reader,actor:'new'}).port.page().items.length,0);
 const independent={...share,op:key(),recipients:'team' as const,mode:'snapshot' as const,retention:local(share.until),basis:'独立留存至约定日期'};
 const q=bind({...owner,consent:independent}).port;
 assert.throws(()=>bind(owner).port.contribute(independent));
 const b=q.contribute(independent);
 assert.deepEqual(q.contribute(independent),b);
 assert.notEqual(a.ref,b.ref);
 const other=bind({...reader,actor:'new'}).port;
 assert.equal(other.page().items[0]?.ref,b.ref);
 const request=port.search('共用');
 const id=key();assert.deepEqual(p.withdraw(id,a.ref),p.withdraw(id,a.ref));
 await assert.rejects(request);
 assert.equal(port.read(a.ref),undefined);
 assert.throws(()=>p.withdraw(key(),b.ref));
 assert.equal(p.outbox().length,2);
 host.management.caseRecords.write({caseId:input.caseId,content:input.content,factAt:input.factAt,...op(),expectedRevision:saved.item.revision,action:'correct',recordId:share.record,
  expectedVersion:1,reason:'改稿',detail:'私有改稿'});
 assert.equal(other.read(b.ref)?.text,method);
 grants.delete(k);assert.throws(()=>port.read(b.ref));
});
test('T5-07/08/10/11 negative combination clearance, audience expiry and local support',async t=>{
 const {bind,grant,share,p,blocked,accept}=await contributed(t);await accept();
 const reader=bind({...grant,actor:'member',rights:share.rights}).port;
 const common=reader.page().items[0]!.ref;
 blocked.add(share.op);assert.throws(()=>p.contribute(share));blocked.clear();
 const a=p.contribute(share);
 blocked.add(share.op);assert.equal(reader.read(a.ref),undefined);blocked.clear();
 const send=(supports:string[][])=>{
  const consent={...share,op:key(),supports};
  return bind({...grant,consent}).port.contribute(consent).ref;
 };
 const both=send([[common,a.ref]]),either=send([[common],[a.ref]]);
 assert(reader.read(both));assert(reader.read(either));
 assert.equal(bind({...grant,actor:'member',sources:[]}).port.read(both),undefined);
 p.withdraw(key(),a.ref);
 assert.equal(reader.read(both),undefined);
 assert(reader.read(either));assert(reader.read(common));
 assert.throws(()=>bind({...grant,until:Date.now()-1}));
 assert.throws(()=>bind({...grant,generation:'restored'}));
 assert.throws(()=>bind({...grant,actor:'supervisor'}).port.contribute({...share,op:key()}));
 const expired={...share,op:key(),until:Date.now()-1};
 assert.throws(()=>bind({...grant,consent:expired}).port.contribute(expired));
});
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
test('T5-13…16 approved publication, applicable time, immutable reference, exception, archive and retirement',async t=>{
 const {host,grant,bind,grants}=await setup(t);
 const knowledge=host.management.knowledge,workspaceId=grant.workspace,id=key();
 const now=Date.now(),switchAt=now+1000000;
 const reader=(day:number,audience=grant.audience)=>bind({...grant,audience,standard:{rule:'额度',day}}).port;
 const publish=async(n:number,body:string,from:number,replaces:string|null)=>{
  const k=await knowledge.confirm({workspaceId,id,operationId:key(),expectedRevision:n,expectedVersion:n,baseVersion:n,
   reason:'更正',snapshot:{...emptyKnowledgeSnapshot(),name:'额度',body}});
  const approval={op:key(),id,version:n+1,revision:n+1,fingerprint:k.version.fingerprint,rule:'额度',from,
   until:switchAt+1000000,replaces,audience:grant.audience,purpose:grant.purpose,basis:'已批准正式使用'};
  const issuer={...grant,actor:'publisher',approval,rights:[...grant.rights,'publish' as const]};
  const {port,k:token}=bind(issuer);
  assert.equal(typeof port.publish,'function','exact approved revision needs a formal receipt');
  assert.throws(()=>reader(now).publish(approval));
  assert.throws(()=>port.publish({...approval,from:from+1}));
  const receipt=port.publish(approval);
  assert.deepEqual(port.publish(approval),receipt);
  grants.delete(token);assert.throws(()=>port.publish(approval));
  return receipt;
 };
 assert.equal(reader(now).page().items.length,0);
 const old=await publish(0,'先核合计。',now-1000,null);
 const next=await publish(1,'新口径。'+'核对全部授权条件。'.repeat(32)+'例外仅限独立合同。',switchAt,old.ref);
 assert.equal(reader(switchAt-1).page().items[0]?.ref,old.ref);
 assert.equal(reader(switchAt).page().items[0]?.ref,next.ref);
 assert.equal(reader(switchAt+1,'south').page().items.length,0);
 assert.match(reader(switchAt+1).read(next.ref)!.text,/例外仅限独立合同。$/);
 assert.equal(reader(now).page().items[0]?.version,1);
 const manage=(action:'retire'|'archive'|'restore')=>knowledge.management.write({workspaceId,id,operationId:key(),
  expectedRevision:knowledge.get(workspaceId,id).revision,expectedVersion:2,baseVersion:2,action,text:'批准变更'});
 manage('archive');assert.equal(reader(switchAt).read(next.ref)?.ref,next.ref);
 manage('retire');assert.equal(reader(switchAt).page().items.length,0);
 manage('restore');assert.equal(reader(switchAt).page().items.length,0);
});
test('T5-11/13 only retained support can sustain a publication. Blocking it stops new use',async t=>{
 const {host,grant,bind,share,p,blocked,combinations,dataDir}=await contributed(t);
 const id=key(),now=Date.now(),workspaceId=grant.workspace;
 const k=await host.management.knowledge.confirm({workspaceId,id,operationId:key(),expectedRevision:0,
  expectedVersion:0,baseVersion:0,reason:'准确版',snapshot:{...emptyKnowledgeSnapshot(),name:'范围',body:share.text}});
 const permission=p.contribute(share);
 const approval={op:key(),id,version:1,revision:1,fingerprint:k.version.fingerprint,rule:'额度',from:now-1,
  until:grant.until,replaces:null,audience:grant.audience,purpose:grant.purpose,basis:'批准',requires:[permission.ref]};
 const publish=(decision:typeof approval)=>bind({...grant,actor:'publisher',approval:decision,
  rights:['publish']}).port.publish(decision);
 assert.throws(()=>publish(approval));
 const consent={...share,op:key(),mode:'snapshot' as const,retention:local(share.until),basis:'团队独立留存和发布',recipients:'team' as const,
  rights:[...share.rights,'formal' as const]};
 const shared=bind({...grant,consent}).port.contribute(consent);
 const good={...approval,op:key(),requires:[shared.ref]};
 const receipt=publish(good);
 const read=bind({...grant,actor:'member',standard:{rule:'额度',day:now}}).port;
 assert.equal(read.read(receipt.ref)?.kind,'standard');
 assert.throws(()=>publish({...good,op:key()}));
 combinations.add(permission.ref);
 assert(read.read(permission.ref));
 assert.equal(read.read(receipt.ref),undefined);
 combinations.clear();
 const file=join(dataDir,'team-copies',shared.ref+'.'+share.until);
 renameSync(file,file+'.isolated');
 assert.equal(read.read(receipt.ref),undefined);
 assert.throws(()=>bind({...grant,consent}).port.contribute(consent));
 renameSync(file+'.isolated',file);
 assert.equal(read.read(receipt.ref)?.kind,'standard');
 blocked.add(consent.op);
 assert.equal(read.read(receipt.ref),undefined);
});
test('T5-16/17 explicit scoped rebind, cancellation and disconnected exact fallback',async t=>{
 const {host,bind,grant,accept}=await setup(t);await accept();
 const one=bind().port,other=bind({...grant,epoch:key()}).port;
 assert.deepEqual(one.page(),other.page());
 assert.equal(bind({...grant,actor:'outsider',sources:[]}).port.page().items.length,0);
 const previous=process.env.AURORA_SEMANTICA_PYTHON;
 try{
  delete process.env.AURORA_SEMANTICA_PYTHON;
  const exact=await bind({...grant,issuer:'compute-authorized'}).port.search('共用');
  assert.equal(exact.component,'not_connected');assert.deepEqual(exact.items,one.page().items);
  await assert.rejects(one.search('共用',AbortSignal.abort()));
 }finally{if(previous!==undefined)process.env.AURORA_SEMANTICA_PYTHON=previous;}
 const dir=mkdtempSync(join(tmpdir(),'aurora-no-authority-'));
 const plain=await startLocalHost({dataDir:dir,port:0,cloudEnvironment:{},modelEnvironment:{}});
 try{assert.equal(plain.team,undefined);assert.notEqual(plain.workspace.id,host.workspace.id);}
 finally{await plain.close();rmSync(dir,{recursive:true,force:true});}
});
test('T5-17 discovery alone does not delegate the selected text to another processor',async t=>{
 const {grant,bind,accept}=await setup(t);await accept();
 const a=bind(grant).port;
 const exact=await a.search('共用');
 assert.equal(exact.component,'not_connected');
 assert.equal(exact.items[0]?.text,'季度共用。');
 if(process.env.AURORA_SEMANTICA_PYTHON){
  const result=await bind({...grant,issuer:'compute-authorized'}).port.search('共用');
  assert.equal(result.component,'ready');
  assert.deepEqual(result.items,exact.items);
 }
});
test('T5-17 a query derived from mixed permissions stays on the authorized exact route',async t=>{
 const {bind,grant,accept,deniedProjection}=await setup(t);await accept();
 const port=bind({...grant,issuer:'compute-authorized',sources:[...grant.sources,{...grant.sources[0]!,part:'核对'}]}).port;
 const item=port.page().items.find(x=>x.text==='核对')!;
 deniedProjection.add(item.ref);
 const hit=await port.search(item.text);
 assert.deepEqual(hit.items,[item]);
 assert.equal(hit.component,'not_connected');
});

test('C1-01/02 current personal scope is independent of new submission, membership and self-use',async t=>{
 const {owner,share,p,bind,grants,grant}=await contributed(t);
 const a=p.contribute(share);
 const other={...share,op:key()};
 const b=bind({...owner,consent:other}).port.contribute(other);
 const reader=bind({...grant,actor:'member'}).port;
 const former:TeamGrant={...owner,rights:[],sources:[],epoch:key(),management:{view:[a.ref]}};
 const {port:view,k}=bind(former);
 assert.deepEqual(view.outbox().map(x=>x.ref),[a.ref]);
 assert.doesNotMatch(JSON.stringify(view.outbox()),/底价|record|digest|先核|member/);
 assert.equal(view.read(a.ref),undefined);
 assert.throws(()=>view.contribute(share));
 assert.throws(()=>view.withdraw(key(),a.ref));
 assert(reader.read(a.ref));
 const withdrawOnly={...former,management:{withdraw:[a.ref]}};
 for(const diff of [{actor:'supervisor'},{purpose:'other'},{audience:'other'},{excluded:true},
  {management:{},rights:['contribute'] as TeamGrant['rights']},{generation:'old'},{workspace:key()}]){
  assert.throws(()=>bind({...withdrawOnly,...diff}).port.withdraw(key(),a.ref));
 }
 grants.delete(k);assert.throws(()=>view.outbox());
 const w=bind(withdrawOnly).port;
 assert.throws(()=>w.outbox());
 assert.throws(()=>w.withdraw(key(),b.ref));
 w.withdraw(key(),a.ref);
 assert.equal(reader.read(a.ref),undefined);
 assert(reader.read(b.ref));
 assert.equal(bind(former).port.outbox()[0]?.withdrawn,true);
});
test('C1-03/04 in-flight revocation, exact replay, dependency alternatives and original receipt',async t=>{
 const {share,p,bind,owner,grant,accept,grants}=await contributed(t);
 await accept();
 const reader=bind({...grant,actor:'member'}).port;
 const common=reader.page().items[0]!.ref;
 const a=p.contribute(share);
 const send=(supports:string[][])=>{
  const consent={...share,op:key(),supports};
  return bind({...owner,consent}).port.contribute(consent).ref;
 };
 const both=send([[a.ref,common]]),either=send([[a.ref],[common]]);
 const mgr={...owner,rights:[],sources:[],management:{view:[a.ref],withdraw:[a.ref,both]}};
 const old=bind(mgr);grants.delete(old.k);
 assert.throws(()=>old.port.withdraw(key(),a.ref));
 assert(reader.read(both));assert(reader.read(either));
 const pending=assert.rejects(reader.search('共用'));
 const op=key(),w=bind(mgr).port;
 const receipt=w.withdraw(op,a.ref);
 assert.deepEqual(bind({...mgr,epoch:key()}).port.withdraw(op,a.ref),receipt);
 assert.throws(()=>w.withdraw(op,both));
 assert.throws(()=>w.withdraw(key(),a.ref));
 assert.deepEqual(w.outbox()[0]?.withdrawal,{op,at:receipt.at});
 const readOnly=bind({...mgr,management:{view:[a.ref]}}).port;
 const limited=bind({...mgr,management:{withdraw:[a.ref]}}).port;
 assert.deepEqual(limited.withdraw(op,a.ref),{op,ref:a.ref,newUse:'blocked'});
 assert.deepEqual(readOnly.outbox()[0]?.withdrawal,{op,at:receipt.at});
 assert.throws(()=>readOnly.withdraw(op,a.ref));
 await pending;
 assert.equal(reader.read(both),undefined);assert(reader.read(common));assert(reader.read(either));
});

test('C1-04 session boundary stops initial dispatch, continuation and late result independently',async t=>{
 const {teamService}=await import('../../src/server/pi/team-agent.ts');
 const {teamJournal,fingerprint,member}=await import('../../src/server/team.ts');
 const {DatabaseSync}=await import('node:sqlite');
 const {owner,share}=await contributed(t);
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('CREATE TABLE root_operations(id TEXT PRIMARY KEY,workspace_id TEXT,actor_id TEXT,request_digest TEXT,result_json TEXT,created_at TEXT)');
 const j={...teamJournal(db,owner.workspace),method:()=>share.text};
 const reader={...owner,actor:'member',sources:[],rights:['discover','use','process'] as TeamGrant['rights'],processor:fingerprint('isolated')};
 for(const when of ['initial','continuation','return']){
  const consent={...share,op:key(),rights:reader.rights};
  const writer={...owner,consent};
  let live=true,reservations=0;
  const auth:TeamAuthority={resolve:k=>k===writer?(live?writer:undefined):reader,clear:()=>true,
   background:()=>[],reserve:()=>{reservations++;return true;}};
  const sender=member(j,owner.workspace,()=>'',auth,writer).actions;
  const a=sender.contribute(consent);
  let before:()=>void;
  const sessions={
   bind(_id:unknown,_resume:boolean,scope:{before:()=>void}){before=scope.before;return {};},
   port:{async start(){
    if(when!=='initial')before();
    sender.withdraw(key(),a.ref);
    if(when!=='return')before();
    return {text:'late'};
   }}
  } as unknown as Parameters<typeof teamService>[4];
  const svc=teamService(j,owner.workspace,()=>'',auth,sessions,()=>'isolated',run=>run());
  await assert.rejects(svc.bind(reader).ask('核额'),/authority/);
  assert.equal(reservations,when==='initial'?0:1);
  assert.equal(svc.bind(reader).page().items.length,0);
  live=false;
 }
});

test('C1-02 personal stop, restored self access and withdrawal do not imply one another',async t=>{
 const {host,owner,share,bind,grants}=await contributed(t);
 const consent={...share,recipients:'team' as const};
 const self=bind({...owner,consent});
 const a=self.port.contribute(consent);
 const other=bind({...owner,actor:'member'}).port;
 assert(self.port.read(a.ref));assert(other.read(a.ref));
 const m=host.management.memory,id=key(),w=owner.workspace;
 m.save(w,key(),{id,expected:0,kind:'method',taskId:host.management.createTask({workspaceId:w,operationId:key(),name:'本人核额'}).id,text:share.text});
 assert.equal(m.read(w,{id,version:1})?.text,share.text);
 m.control(w,key(),{id,expected:1,action:'stop'});
 grants.delete(self.k);
 const stopped=bind({...owner,epoch:key(),rights:['contribute']}).port;
 assert.equal(stopped.read(a.ref),undefined);
 assert.equal(m.read(w,{id,version:1}),undefined);
 assert(other.read(a.ref));
 const resumed=bind({...owner,epoch:key()}).port;
 assert(resumed.read(a.ref));
 resumed.withdraw(key(),a.ref);
 assert.equal(other.read(a.ref),undefined);
 assert.equal(m.read(w,{id,version:1}),undefined);
});

import {DatabaseSync} from 'node:sqlite';
import {realpathSync,existsSync,renameSync,readFileSync,readdirSync,linkSync,unlinkSync} from 'node:fs';
const local=(until:number)=>({scope:'local-online' as const,until});
test('C2-01/02 fail before persistence, atomic exact version and minimal receipt',async t=>{
 const {owner,share,bind,host,team,dataDir,grant}=await contributed(t);
 const db=new DatabaseSync(join(dataDir,'aurora.sqlite'),{readOnly:true});t.after(()=>db.close());
 const receipts=()=>db.prepare("SELECT * FROM root_operations WHERE id GLOB 'team/v1/*'").all();
 const send=(consent:NonNullable<TeamGrant['consent']>)=>bind({...owner,consent}).port.contribute(consent);
 const copy={...share,mode:'snapshot' as const,condition:'独立条件-标记',basis:'限定依据-标记'};
 assert.throws(()=>send(copy));
 assert.throws(()=>send({...copy,retention:local(copy.until-1)}));
 assert.throws(()=>send({...copy,retention:{...local(copy.until),scope:'offline' as 'local-online'}}));
 assert.equal(receipts().length,0);
 const valid={...copy,retention:local(copy.until)};
 const clear=team.clear!;
 let checks=0;team.clear=()=>++checks===1;
 assert.throws(()=>send(valid));team.clear=clear;
 assert.equal(receipts().length,0);
 const folder=join(dataDir,'team-copies');
 assert.deepEqual(existsSync(folder)?readdirSync(folder):[],[]);
 const a=send(valid);
 assert.deepEqual(send(valid),a);
 assert.equal(receipts().length,1);
 assert.doesNotMatch(JSON.stringify(receipts()),/标记|先核|底价/);
 const reader=bind({...grant,actor:'member'}).port;
 assert.equal(reader.read(a.ref)?.condition,copy.condition);
 assert.equal(reader.read(a.ref)?.text,share.text);
 assert.equal(readdirSync(folder).length,1);
 assert(!JSON.stringify(host.teamWork).includes(share.text));
});
test('C2-03 U stops supply, R removes only that copy, fault, retry and no resurrection',async t=>{
 const {owner,share,bind,host,dataDir,grant}=await contributed(t);
 const start=Date.now(),u=start+10000,r=u+10000;
 t.mock.timers.enable({apis:['Date'],now:start});
 const send=(until:number,end:number)=>{
  const consent={...share,mode:'snapshot' as const,op:key(),until,retention:local(end)};
  return bind({...owner,consent}).port.contribute(consent);
 };
 const a=send(u,r),b=send(r,r),c=send(r+10000,r+10000);
 const reader=bind({...grant,actor:'member'}).port;
 const folder=join(dataDir,'team-copies');
 const file=(ref:string)=>join(folder,readdirSync(folder).find(x=>x.includes(ref))!);
 const f=file(a.ref),g=file(b.ref),h=file(c.ref);
 assert(readFileSync(f,'utf8').includes(share.text));
 t.mock.timers.setTime(u-1);assert(reader.read(a.ref));
 const pending=assert.rejects(reader.search('先核'));
 t.mock.timers.setTime(u);await pending;
 assert.equal(reader.read(a.ref),undefined);assert(reader.read(b.ref));assert(existsSync(f));
 t.mock.timers.setTime(r-1);assert(existsSync(f));
 const hold=join(dataDir,'held');linkSync(f,hold);
 t.mock.timers.setTime(r);host.teamWork!.wake();await host.teamWork!.idle();
 assert.equal(reader.read(b.ref),undefined);assert(reader.read(c.ref));
 assert(existsSync(f));assert(!existsSync(g));
 assert.equal(bind(owner).port.outbox().find(x=>x.ref===a.ref)?.retention?.local,'unknown');
 unlinkSync(hold);
 host.teamWork!.wake();await host.teamWork!.idle();
 assert(!existsSync(f));assert(existsSync(h));
 assert.equal(reader.read(a.ref),undefined);
});

test('C2-02 controlled content never enters immutable team history',async t=>{
 const {owner,share,bind,dataDir}=await contributed(t);
 const consent={...share,mode:'snapshot' as const,retention:local(share.until)};
 bind({...owner,consent}).port.contribute(consent);
 const db=new DatabaseSync(join(dataDir,'aurora.sqlite'),{readOnly:true});t.after(()=>db.close());
 const rows=db.prepare("SELECT result_json FROM root_operations WHERE id GLOB 'team/v1/*'").all();
 assert.equal(rows.length,1);
 assert.equal(String(rows[0]!.result_json).includes(share.text),false);
});

test('C2-04 reopened older backup requires present authority. Legacy content is sealed, proofs survive',async t=>{
 const {teamJournal,member,fingerprint}=await import('../../src/server/team.ts');
 const {teamCopies}=await import('../../src/server/team-copies.ts');
 const {owner,share,p,host,dataDir,grant,bind}=await contributed(t);
 const now=Date.now(),end=now+15000;
 t.mock.timers.enable({apis:['Date'],now});
 const localCopy={...share,op:key(),mode:'snapshot' as const,retention:local(end),until:end};
 const c=bind({...owner,consent:localCopy}).port.contribute(localCopy);
 const l=p.contribute(share);
 const file=join(dataDir,'aurora.sqlite'),backup=join(dataDir,'before.sqlite');
 const db=new DatabaseSync(file);
 db.prepare('VACUUM INTO ?').run(backup);
 db.close();
 p.withdraw(key(),l.ref);
 const before=new DatabaseSync(backup);t.after(()=>before.close());
 const workspace=owner.workspace;
 const archive=teamJournal(before,workspace);
 const old={...share,op:key(),mode:'snapshot' as const},legacy=key();
 const {text,...terms}=old;
 archive.write(owner,old.op,{share:old},()=>{},()=>({kind:'share',ref:legacy,terms,snapshot:text,proof:fingerprint(old),digest:fingerprint(text)}));
 const copies=teamCopies(realpathSync(dataDir));t.after(()=>copies.close());
 const j={...archive,copies};
 let current=false;
 const actor={...grant,actor:'member',generation:'restore'};
 const auth:TeamAuthority={resolve:()=>actor,reconciled:()=>current,background:()=>[],reserve:()=>false,
  clear:(_,op)=>op!==share.op};
 const restored=()=>member(j,workspace,()=>actor.generation,auth,{});
 assert.throws(restored);
 current=true;
 const read=()=>restored().items('read').map(x=>x.ref);
 assert.deepEqual(read(),[c.ref]);
 auth.legacyArchive=(_,op,proof)=>op===old.op&&proof===fingerprint(old);
 assert(read().includes(legacy));
 delete auth.legacyArchive;
 assert(!read().includes(legacy));
 // Same receipt in a restored workspace without the authorized file cannot recreate it.
 assert.deepEqual(member(archive,workspace,()=>actor.generation,auth,{}).items('read'),[]);
 await host.close();
 t.mock.timers.setTime(end);
 assert.deepEqual(read(),[]);
 const reopened=await startLocalHost({dataDir,port:0,modelEnvironment:{},cloudEnvironment:{}});
 try{
  assert.deepEqual(readdirSync(join(dataDir,'team-copies')),[]);
  assert.deepEqual(read(),[]);
  assert(archive.entries().some(x=>x.event.kind==='share'&&x.event.snapshot===share.text));
  assert(archive.entries().some(x=>x.event.kind==='copy'&&x.event.ref===c.ref));
 }finally{await reopened.close();}
});

test('C2-03 due local copy is disposed without opening a page or asking a user',async t=>{
 const {owner,share,bind,dataDir}=await contributed(t);
 const now=Date.now(),until=now+7000;
 t.mock.timers.enable({apis:['Date','setTimeout'],now});
 const consent={...share,mode:'snapshot' as const,retention:local(until),until};
 const port=bind({...owner,consent}).port;
 port.contribute(consent);
 assert.equal(readdirSync(join(dataDir,'team-copies')).length,1);
 t.mock.timers.tick(7000);
 assert.deepEqual(readdirSync(join(dataDir,'team-copies')),[]);
 assert.equal(port.outbox()[0]?.retention?.local,'absent');
});

test('C2-03 a deadline crossed during collection invalidates the selection and dependent rows',async t=>{
 const {owner,share,team,bind,grant}=await contributed(t);
 const now=Date.now(),u=now+5000;
 t.mock.timers.enable({apis:['Date'],now});
 function submit(until:number,supports?:string[][]){
  const consent={...share,mode:'snapshot' as const,op:key(),until,retention:local(until+1000),...(supports&&{supports})};
  return bind({...owner,consent}).port.contribute(consent).ref;
 }
 const first=submit(u),dependent=submit(u+5000,[[first]]),last=submit(u+5000);
 const reader=bind({...grant,actor:'member'}).port;
 assert.equal(reader.page().items.length,3);
 let calls=0;
 team.clear=()=>{if(++calls===3)t.mock.timers.setTime(u);return true;};
 assert.deepEqual(reader.page().items.map(x=>x.ref),[last]);
 assert.equal(reader.read(dependent),undefined);
});

test('C2-04 personal export excludes the whole team ledger. Restore preserves local withdrawal and rechecks authority',async t=>{
 const {owner,share,p,host,bind,team,grant}=await contributed(t);
 const personal={contract:'aurora.personal/1',workspaceId:host.workspace.id,actorId:owner.actor,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'};
 const post=(action:string,file?:Uint8Array,headers:Record<string,string>={})=>fetch(host.origin+'/api/workspace/backup/'+action,{method:'POST',headers:{
  Origin:host.origin,'X-Aurora-Request':'1','Content-Type':file?'application/octet-stream':'application/json',...headers
 },body:file?new Uint8Array(file):JSON.stringify(personal)});
 const l=p.contribute(share);
 const consent={...share,op:key(),mode:'snapshot' as const,retention:local(share.until),condition:'private-team-only'};
 const s=bind({...owner,consent}).port.contribute(consent);
 const response=await post('export');
 assert.equal(response.status,200);
 const file=Buffer.from(await response.arrayBuffer());
 for(const marker of ['team/v1/',l.ref,s.ref,'private-team-only'])assert(!file.includes(Buffer.from(marker)));
 p.withdraw(key(),l.ref);
 const preview=await post('preview',file);assert.equal(preview.status,200);
 const {token}=await preview.json();
 const restored=await post('restore',file,{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'});
 assert.equal(restored.status,200);
 const actor={...grant,generation:token,actor:'member'};
 assert.throws(()=>bind(actor));
 team.reconciled=(_,generation)=>generation===token;
 const reader=bind(actor).port;
 assert.equal(reader.read(l.ref),undefined);assert.equal(reader.read(s.ref)?.text,share.text);
 assert.equal(bind({...owner,generation:token}).port.outbox().find(x=>x.ref===l.ref)?.withdrawn,true);
});

test('C2-04 legacy inline copies cannot ride a personal export, be copied during restore or replace current history',async t=>{
 const {owner,share,dataDir,host}=await contributed(t);
 const {teamJournal,fingerprint}=await import('../../src/server/team.ts');
 const db=new DatabaseSync(join(dataDir,'aurora.sqlite'));
 const archive=teamJournal(db,owner.workspace);
 const old={...share,mode:'snapshot' as const,text:'legacy-only-body'},ref=key();
 const {text,...terms}=old;
 archive.write(owner,old.op,{share:old},()=>{},()=>({kind:'share',ref,terms,snapshot:text,proof:fingerprint(old),digest:fingerprint(text)}));
 db.close();
 const post=(action:string,body:string|Uint8Array)=>fetch(host.origin+'/api/workspace/backup/'+action,{method:'POST',
  headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':typeof body==='string'?'application/json':'application/octet-stream'},
  body:typeof body==='string'?body:new Uint8Array(body)});
 const response=await post('export',JSON.stringify({contract:'aurora.personal/1',workspaceId:host.workspace.id,actorId:owner.actor,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'}));
 assert.equal(response.status,200);
 const file=Buffer.from(await response.arrayBuffer());
 assert(!file.includes(Buffer.from(text)));
 const preview=await post('preview',file);
 assert.equal(preview.status,409);
 assert.equal((await preview.json()).error,'OPERATIONS_CHANGED');
 const after=new DatabaseSync(join(dataDir,'aurora.sqlite'),{readOnly:true});
 try{assert(teamJournal(after,owner.workspace).entries().some(x=>x.event.kind==='share'&&x.event.snapshot===text));}
 finally{after.close();}
});

test('T5-15/C2-04 personal restore cannot undo local retirement of a published standard',async t=>{
 const {host,owner,team,bind}=await contributed(t);
 const w=owner.workspace,k=host.management.knowledge,id=key(),now=Date.now();
 const v=await k.confirm({workspaceId:w,id,operationId:key(),expectedRevision:0,expectedVersion:0,baseVersion:0,
  reason:'发布核额规则',snapshot:{...emptyKnowledgeSnapshot(),name:'核额规则',body:'按全季合计。'}});
 const approval={op:key(),id,version:1,revision:1,fingerprint:v.version.fingerprint,rule:'额度',from:now-1,
  until:owner.until,audience:owner.audience,purpose:owner.purpose,basis:'正式批准',replaces:null};
 const {ref}=bind({...owner,actor:'publisher',rights:['publish'],approval}).port.publish(approval);
 const reader=(generation='')=>bind({...owner,actor:'member',generation,standard:{rule:'额度',day:now}}).port;
 assert.equal(reader().read(ref)?.kind,'standard');
 const personal={contract:'aurora.personal/1',workspaceId:w,actorId:owner.actor,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'};
 const post=(action:string,file?:Uint8Array,headers:Record<string,string>={})=>fetch(host.origin+'/api/workspace/backup/'+action,{method:'POST',
  headers:{Origin:host.origin,'X-Aurora-Request':'1','Content-Type':file?'application/octet-stream':'application/json',...headers},
  body:file?new Uint8Array(file):JSON.stringify(personal)});
 async function snapshot(){
  const response=await post('export');assert.equal(response.status,200);
  return Buffer.from(await response.arrayBuffer());
 }
 const old=await snapshot();
 const preview=await post('preview',old);assert.equal(preview.status,200);
 const previous=await preview.json();
 k.management.write({workspaceId:w,id,operationId:key(),expectedRevision:1,expectedVersion:1,baseVersion:1,action:'retire',text:'停用'});
 assert.equal(reader().read(ref),undefined);
 const confirm=(file:Buffer,token:string)=>post('restore',file,{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'});
 assert.equal((await confirm(old,previous.token)).status,409);
 const conflict=await post('preview',old);
 assert.equal(conflict.status,409);
 assert.equal((await conflict.json()).error,'OPERATIONS_CHANGED');
 k.management.write({workspaceId:w,id,operationId:key(),expectedRevision:2,expectedVersion:1,baseVersion:1,action:'restore',text:'仅恢复个人'});
 assert.equal(reader().read(ref),undefined);
 assert.equal((await post('preview',old)).status,409);
 const current=await snapshot();
 const ready=await post('preview',current);assert.equal(ready.status,200);
 const {token}=await ready.json();
 assert.equal((await confirm(current,token)).status,200);
 team.reconciled=(_,gen)=>gen===token;
 assert.equal(reader(token).read(ref),undefined);
});
