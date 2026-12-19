import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toolServer} from '../../src/server/agent-mail-tools.ts';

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

import {deviceKey} from '../../src/server/agent-mail-signature.ts';
import {exchange,openLetter,sealLetter} from '../../src/server/agent-mail-link.ts';
import {validPlan} from '../../src/server/agent-mail-schedule.ts';
import {publicV4,webTarget} from '../../src/server/agent-mail-research.ts';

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

import {accessService} from '../../src/server/agent-mail-access.ts';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import type {MailMessage,MailTransport} from '../../src/server/agent-mail-transport.ts';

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
 const makeMini=()=>accessService(m,channel('1@example.org'),()=>pair(1),()=>['codex']);
 const mini=makeMini();
 await book.command({action:'link'});
 await mini.command({action:'addSource',kind:'mdn',label:'Private alias',url:''});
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
 await mini.command({action:'toggleSource',id:input.resources[0]});
 assert.throws(()=>makeMini().resolve(access,id,job,'codex'));
});

import {taskTools} from '../../src/server/agent-mail-task-tools.ts';
import {registerSource} from '../../src/server/agent-mail-resources.ts';
test('P54–57 no direct URL argument, no fabricated search results, local reports cannot be published',async t=>{
 const input=await registerSource('mdn','公开来源','');
 const root=mkdtempSync(realpathSync(tmpdir())+'/access-');
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 const handler=taskTools(root,randomUUID(),{choice:{mode:'research',serial:1,resources:[input.id],share:false,confirmed:true,query:'AbortSignal'},
  check(){},initial:[input],extra:[],async ask(){return false;},log(){}},()=>{});
 assert.throws(()=>handler.process('【交付】\n未调用工具'));
 assert.deepEqual(handler.session.tools.map(t=>t.name),['search_public','read_page','save_report']);
 const read=handler.session.tools[1]!;
 await assert.rejects(read.run({index:'https://localhost'},new AbortController().signal));
});
