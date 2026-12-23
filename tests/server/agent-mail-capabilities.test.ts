import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toolServer} from './legacy-dispatch/agent-mail-tools.ts';

test('P53 per-run tool list, identity, invalid origin, expiry and close',async t=>{
 let active=true,count=0;
 const srv=await toolServer([{name:'sample',description:'synthetic',properties:{},required:[],async run(){count++;return 'ok';}}],()=>{assert(active);});
 t.after(()=>srv.close());
 const send=(method:string,headers:Record<string,string>={authorization:'Bearer '+srv.token},params:object={})=>fetch(srv.url,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method,id:1,params})});
 assert.equal((await send('tools/list',{})).status,403);
 assert.equal((await send('tools/list',{authorization:'Bearer '+srv.token,origin:'https://example.org'})).status,403);
 assert.equal((await (await send('tools/list')).json()).result.tools[0].name,'sample');
 const call=(name:string)=>(send('tools/call',undefined,{name,arguments:{}}).then(x=>x.json()));
 assert((await call('other')).error);assert.equal(count,0);
 assert.equal((await call('sample')).result.content[0].text,'ok');
 active=false;assert((await call('sample')).error);assert.equal(count,1);
 await srv.close();await assert.rejects(send('tools/list'));
});

import {deviceKey} from './legacy-dispatch/agent-mail-signature.ts';
import {exchange,openLetter,sealLetter} from './legacy-dispatch/agent-mail-link.ts';
import {validPlan} from '../../src/server/agent-mail-schedule.ts';
import {publicV4,webTarget} from './legacy-dispatch/agent-mail-research.ts';

test('P51 signed private directory is bound to a pairing, generation and purpose',()=>{
 const book=deviceKey(),mini=deviceKey(),a=exchange(),b=exchange(),route='fixture';
 const src={key:mini,peer:book.publicKey,route},dst={key:book,peer:mini.publicKey,route};
 const sealed=sealLetter(src,a,b.publicKey,'directory',{alias:'private data'});
 assert(!sealed.includes('private data'));
 assert.deepEqual(openLetter(dst,b,a.publicKey,'directory',sealed),{alias:'private data'});
 assert.throws(()=>openLetter(dst,b,a.publicKey,'grant',sealed));
 assert.throws(()=>openLetter(dst,exchange(),a.publicKey,'directory',sealed));
 assert.throws(()=>openLetter({...dst,route:'other'},b,a.publicKey,'directory',sealed));
 assert.throws(()=>openLetter({...dst,peer:deviceKey().publicKey},b,a.publicKey,'directory',sealed));
 assert.throws(()=>openLetter(dst,b,a.publicKey,'directory',sealed.slice(0,-5)+'xxxxx'));
 assert(validPlan({runMinutes:30,priority:'normal',access:sealed}));
 assert(!validPlan({runMinutes:30,priority:'normal',access:'plaintext'}));
});
test('P54 reject private networks, credentials, unsafe schemes and search input substitutions',()=>{
 for(const ip of ['127.0.0.1','10.0.0.3','172.21.1.4','192.168.0.5','100.90.0.1','169.254.169.254','::1','224.0.0.8'])assert.equal(publicV4(ip),false);
 assert(publicV4('8.8.8.8'));
 for(const url of ['http://example.org','https://localhost/','https://u@example.org','https://example.org:333/','https://127.0.0.1','file:///etc/hosts'])assert.throws(()=>webTarget(url));
 assert.equal(webTarget('https://developer.mozilla.org/en-US/').hostname,'developer.mozilla.org');
});

import {accessService} from './legacy-dispatch/agent-mail-access.ts';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import type {MailMessage,MailTransport} from './legacy-dispatch/agent-mail-transport.ts';

test('P51–56 two independent paired mailboxes, exact grant, reopen and revocation',async t=>{
 const root=()=>{const path=mkdtempSync(realpathSync(tmpdir())+'/access-');t.after(()=>rmSync(path,{force:true,recursive:true}));return path;};
 const b=root(),m=root(),letters:MailMessage[]=[];
 function channel(address:string):MailTransport{
  return {me:async()=>address,async send(x,check){
   await check?.();letters.push({...x,attachments:[],to:[x.to],id:randomUUID(),from:address,time:Date.now(),messageId:null,references:[],replyTo:null});
  },async list(){return letters.filter(l=>l.to[0]===address).reverse();},async read(id){return letters.find(l=>l.id===id)!;},async download(){throw Error();}};
 }
 const since=Date.now()-10000,keys=[deviceKey(),deviceKey()],pair=(i:number)=>({role:i?'mini' as const:'book' as const,key:keys[i]!,peer:keys[1-i]!.publicKey,route:'R',to:(1-i)+'@example.org',from:i+'@example.org',since});
 const book=accessService(b,channel('0@example.org'),()=>pair(0),()=>['codex']);
 let epoch='one';
 const makeMini=()=>accessService(m,channel('1@example.org'),()=>pair(1),()=>['codex'],()=>epoch);
 const mini=makeMini();
 await book.command({action:'link'});
 await mini.command({action:'addSource',kind:'mdn',label:'Private alias',url:''});
 await mini.command({action:'addSource',kind:'wiki',label:'Extra public',url:''});
 await mini.command({action:'addSource',kind:'web',label:'Extra page',url:'https://developer.mozilla.org/en-US/'});
 await mini.command({action:'catalog'});
 await book.command({action:'refreshAccess'});
 const catalog=book.view()!.catalog;
 assert.equal(catalog.resources[0]?.label,'Private alias');
 assert(!JSON.stringify(letters).includes('Private alias'));
 const id=randomUUID(),job=randomUUID();
 const input:import('../../src/shared/agent-mail-access.ts').Access={serial:catalog.serial,mode:'research',share:true,resources:[catalog.resources[0]!.id],confirmed:true,query:'AbortSignal'};
 assert.throws(()=>book.issue({...input,confirmed:false as never},id,job,'codex'));
 const access=book.issue(input,id,job,'codex');
 assert(!access.includes('AbortSignal'));
 assert.throws(()=>mini.resolve(access,id,job,'qoder'));
 assert.throws(()=>mini.resolve(access,id,randomUUID(),'codex'));
 assert.deepEqual(makeMini().resolve(access,id,job,'codex').choice,input);
 const proof='a'.repeat(64);
 await mini.projectUpdate(id,proof,'pushed','等待准确提交 CI。');
 assert(!JSON.stringify(letters).includes(proof));
 await book.pollProject(randomUUID());
 assert.equal(book.view()!.updates?.length,0);
 await book.pollProject(id);
 assert.deepEqual(book.view()!.updates?.map(r=>[r.id,r.proof,r.phase]),[[id,proof,'pushed']]);
 await assert.rejects(book.projectUpdate(id,proof,'pushed','错误端'));
 await assert.rejects(mini.pollProject(id));
 const privateDir=m+'/agent-mail-runner/'+digest(id);
 mkdirSync(privateDir,{recursive:true});
 const name=newReport(m,id,'local trial');
 mini.resolve(access,id,job,'codex').retain(name,'local trial',false);
 const report=makeMini().view()!.reports![0]!;
 assert.deepEqual(makeMini().report(report.id),{body:'local trial'});
 assert.throws(()=>book.report(report.id));
 assert(!JSON.stringify(mini.view()).includes('local trial'));
 writeFileSync(privateDir+'/'+name,'new content');
 assert.throws(()=>makeMini().report(report.id));
 const second=catalog.resources[1]!.id;
 await Promise.all([true,false].map(async allow=>{
  const ref=randomUUID();
  const rights=mini.resolve(book.issue(input,ref,job,'codex'),ref,job,'codex');
  const decision=rights.ask(second,'need another reference',AbortSignal.timeout(10000));
  await new Promise(resolve=>setImmediate(resolve));
  await book.requests(job,ref,since);
  const pending=book.view()!.pending.find(x=>x.notice===ref)!;
  assert.equal(pending.resource,second);
  await book.command({action:'decide',selection:pending.request,allow});
  await assert.rejects(book.command({action:'decide',selection:pending.request,allow:!allow}));
  assert.equal(await decision,allow);
  await assert.rejects(rights.ask(second,'retry',AbortSignal.timeout(1000)));
  const third=catalog.resources[2]!.id;
  if(!allow){await assert.rejects(rights.ask(third,'retry',AbortSignal.timeout(1000)));return;}
  const later=rights.ask(third,'second reference',AbortSignal.timeout(10000));
  await new Promise(resolve=>setImmediate(resolve));
  await book.requests(job,ref,since);
  const follow=book.view()!.pending.find(x=>x.notice===ref)!;
  assert.equal(follow.sequence,2);assert.equal(follow.resource,third);
  await book.command({action:'decide',selection:follow.request,allow:true});
  assert(await later);
 }));
 assert(!JSON.stringify(letters).includes('need another reference'));
 epoch='two';
 assert.throws(()=>makeMini().resolve(access,id,job,'codex'));
 assert.equal(makeMini().view()!.catalog.at,0);
 epoch='one';
 await mini.command({action:'toggleSource',selection:input.resources[0]});
 assert.throws(()=>makeMini().resolve(access,id,job,'codex'));
});

import {taskTools} from './legacy-dispatch/agent-mail-task-tools.ts';
import {registerSource} from './legacy-dispatch/agent-mail-resources.ts';
test('P54–57 no direct URL argument, no fabricated search results, local reports cannot be published',async t=>{
 const input=await registerSource('mdn','公开来源','');
 const root=mkdtempSync(realpathSync(tmpdir())+'/access-');
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 const handler=taskTools(root,randomUUID(),{choice:{mode:'research',serial:1,resources:[input.id],share:false,confirmed:true,query:'AbortSignal'},
  retain(){},check(){},initial:[input],extra:[],async ask(){return false;},log(){},disclose(){assert.fail();}},()=>{});
 assert.throws(()=>handler.process('【交付】\n未调用工具'));
 assert.deepEqual(handler.session.tools.map(t=>t.name),['search_public','read_page','save_report']);
 const read=handler.session.tools[1]!;
 await assert.rejects(read.run({index:'https://localhost'},new AbortController().signal));
});

import {writeFileSync,mkdirSync,symlinkSync,readFileSync,linkSync} from 'node:fs';
import {readSource,newReport,inspectDirectory} from './legacy-dispatch/agent-mail-resources.ts';
import {digest} from '../../src/server/market-protocol.ts';
test('P55 a registered input snapshot rejects replacement and links, new reports never overwrite',async t=>{
 const dir=mkdtempSync(realpathSync(tmpdir())+'/access-');
 t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const original=dir+'/source.md',body='SYNTHETIC_PRIVATE';
 writeFileSync(original,body);
 const src={...await registerSource('mdn','样例',''),kind:'file' as const,location:dir,identity:inspectDirectory(dir),
  files:[{name:'source.md',hash:digest(body)}]};
 assert.equal(readSource(src,0),body);
 const report={...src,kind:'output' as const};
 const name=newReport(dir,randomUUID(),'A',report);
 const second=newReport(dir,randomUUID(),'B',report);
 assert.notEqual(name,second);
 assert.equal(readFileSync(dir+'/'+name,'utf8'),'A');
 assert.throws(()=>newReport(dir,randomUUID(),'A',{...report,identity:'changed'}));
 writeFileSync(original,'changed');
 assert.throws(()=>readSource(src,0));
 writeFileSync(original,body);linkSync(original,dir+'/linked.md');
 assert.throws(()=>readSource(src,0));
 rmSync(original);symlinkSync(dir+'/linked.md',original);
 assert.throws(()=>readSource(src,0));
});
test('P55 when sharing is disabled keep only a local report, never return CLI output',async t=>{
 const root=mkdtempSync(realpathSync(tmpdir())+'/access-'),id=randomUUID();
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 const path=root+'/agent-mail-runner/'+digest(id);
 mkdirSync(path,{recursive:true});
 const log:string[]=[];
 const input={...await registerSource('mdn','样例',''),kind:'output' as const,location:path,identity:inspectDirectory(path)};
 const handler=taskTools(root,id,{choice:{mode:'custom',serial:1,resources:[input.id],share:false,confirmed:true,query:''},
  retain(){},check(){},initial:[input],extra:[],async ask(){return false;},log(s){log.push(s);},disclose(){assert.fail();}},()=>{});
 assert.equal(handler.process('【交付】\nLOCAL_ONLY'),null);
 assert(!JSON.stringify(log).includes('LOCAL_ONLY'));
});

test('P51/55 unapproved directory and resource aliases stay off the model and market',async()=>{
 const selected=await registerSource('web','PRIVATE_SELECTED','https://developer.mozilla.org/zh-CN/');
 const extra=await registerSource('web','PRIVATE_EXTRA','https://developer.mozilla.org/en-US/');
 const grant=taskTools('unused',randomUUID(),{choice:{mode:'research',serial:1,resources:[selected.id],share:true,confirmed:true,query:''},
  check(){},retain(){},initial:[selected],extra:[extra],async ask(){return false;},log(){},disclose(){assert.fail();}},()=>{});
 assert.doesNotMatch(grant.instructions,/PRIVATE_|https:/);
 assert.doesNotMatch(JSON.stringify(grant.session.tools),/PRIVATE_|https:/);
});
