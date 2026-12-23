import assert from 'node:assert/strict';
import {existsSync, realpathSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test, type TestContext} from 'node:test';
import {createMailTransport, MailTransportError} from './legacy-dispatch/agent-mail-transport.ts';

const previous = process.env.HOME;
// Exercise the process boundary under a disposable HOME, without account or network access.
function mailbox(t: TestContext, replies: string, version = '1.0.19') {
 const home = mkdtempSync(join(tmpdir(), 'synthetic-mailbox-'));
 process.env.HOME = home;
 t.after(() => {
  if (previous === undefined) delete process.env.HOME;
  else process.env.HOME = previous;
  rmSync(home, {recursive: true, force: true});
 });
 const dir = join(home, 'Library/Application Support/OptraCall-Aurora-Tools/agent-mail-1.0.19/node_modules/@tencent-qqmail',
  `agently-cli-${process.platform}-${process.arch}`, 'bin');
 mkdirSync(dir, {recursive: true});
 const log = join(home, 'invocations');
 writeFileSync(join(dir, 'agently-cli'), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
const emit = data => console.log(JSON.stringify(data));
const ok = data => emit({ok:true,data});
const arg = flag => args[args.indexOf(flag)+1];
if (args[0] === '--version') console.log('agently-cli version ${version}');
else {
 fs.appendFileSync(${JSON.stringify(log)},JSON.stringify({args,cwd:process.cwd()})+'\\n');
 ${replies}
}
`, {mode: 0o700});
 return {
  mail: createMailTransport(),
  calls: (): {args:string[];cwd:string}[] => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(s => JSON.parse(s)) : [],
 };
}

const identity = `ok({scopes:['mail:read','mail:send'],aliases:[{email:'other@example.org'},{email:'owner@example.org',is_primary:true}]})`;
test('mail identity requires the pinned CLI and one primary sender', async t => {
 const {mail, calls} = mailbox(t, identity);
 assert.equal(await mail.me(), 'owner@example.org');
 assert.deepEqual(calls().map(c => c.args), [['+me']]);
 const ambiguous = mailbox(t, "ok({scopes:['mail:read','mail:send'],aliases:[{email:'a@example.org'},{email:'b@example.org'}]})");
 await assert.rejects(ambiguous.mail.me(), MailTransportError);
 const drift = mailbox(t, identity, '1.0.20');
 await assert.rejects(drift.mail.me(), MailTransportError);
 assert.deepEqual(drift.calls(), []);
});

const limits = {
 max_attachment_count: 2, max_attachment_size_bytes:'8', max_total_attachments_size_bytes:'10',
};
const account = `if(args[0]==='+me') ok({scopes:['mail:read','mail:send'],aliases:[{email:'owner@example.org',is_primary:true}],constraints:${JSON.stringify(limits)}});`;
const letter = {to:'peer@example.org',subject:'Aurora · N-01',body:'合成稿\n\n换行\n',
 files:[{name:'说明书.md',bytes:Buffer.from('报告')},{name:'首购分组.csv',bytes:Uint8Array.of(0,255,10,0)}]};

test('direct mail carries only confirmed bytes, one address, plain body, isolated files and no secret arguments', async t => {
 const {mail,calls} = mailbox(t, account + `
 else {
  const assert=require('node:assert/strict');
  assert.equal(fs.statSync('.').mode & 0o077,0);
  assert.equal(args.includes('--body'),false);
  assert.equal(fs.readFileSync(arg('--body-file'),'utf8'),'合成稿\\n\\n换行\\n');
  const paths=args.flatMap((v,i)=> v==='--attachment' ? [args[i+1]]:[]);
  assert.deepEqual(paths.map(p=>require('node:path').basename(p)),['说明书.md','首购分组.csv']);
  for(const p of [arg('--body-file'),...paths]) {
   assert(!require('node:path').isAbsolute(p));
   assert(!(fs.statSync(p).mode & 0o077));
  }
  assert.equal(fs.readFileSync(paths[0],'utf8'),'报告');
  assert.deepEqual([...fs.readFileSync(paths[1])],[0,255,10,0]);
  ok({queued:true});
 }`);
 await mail.me();
 await mail.send(letter);
 const outbound = calls().filter(c => c.args[0] === 'message');
 assert.equal(outbound.length,1);
 const args = outbound[0]!.args;
 assert.deepEqual(args.slice(0,2),['message','+send']);
 assert.equal(args[args.indexOf('--subject')+1],letter.subject);
 assert.equal(args[args.indexOf('--to')+1],letter.to);
 assert.equal(args[args.indexOf('--body-format')+1],'plain');
 assert.equal(args.filter(a => a === '--to').length,1);
 assert.ok(args.includes('--confirmed'));
 assert.ok(!args.some(a => ['--cc','--bcc',letter.body].includes(a)));
 assert.ok(!existsSync(outbound[0]!.cwd));
});

const blocked = (err:unknown) => err instanceof MailTransportError && err.notSubmitted;
test('account limits, missing constraints, paths and ambiguous recipients fail before submission',async t => {
 const {mail,calls} = mailbox(t,account+" else emit({queued:true});");
 for (const files of [
  [...letter.files,{name:'a.md',bytes:new Uint8Array()}],
  [{name:'a.md',bytes:new Uint8Array(9)}],
  [letter.files[0]!,{name:'b.md',bytes:new Uint8Array(5)}],
  ...['../a.md','a/b.md','a\\b.md','a\n.md','.hidden.md','稿件\u202Etxt.md'].map(name => [{name,bytes:Buffer.from('x')}]),
 ]) await assert.rejects(mail.send({...letter,files}),blocked);
 for (const to of ['x@example.org,y@example.org','x@example.org\nBcc: a@example.org','x@.example.org','a..b@example.org']) {
  await assert.rejects(mail.send({...letter,to}),blocked);
 }
 await assert.rejects(mail.send({...letter,subject:'Subject\rBcc:b@example.org'}),blocked);
 await assert.rejects(mail.send({...letter,body:'甲'.repeat(400_000)}),blocked);
 await assert.rejects(mail.send({...letter,subject:'甲'.repeat(1400)}),blocked);
 assert.ok(calls().every(c => c.args[0] === '+me'));
 const missing = mailbox(t,identity);
 await assert.rejects(missing.mail.send(letter),blocked);
 assert.ok(missing.calls().every(c => c.args[0] === '+me'));
});
test('a lost, conflicting or incomplete send receipt stays unknown without retry or details',async t => {
 for (const result of [
  "console.error('mail-body-private');process.exit(2)",
  "emit({ok:false,queued:true})",
  "emit({ok:true,queued:false,data:{queued:true}})",
  "ok({error:'conflict',queued:true})",
  "emit({queued:true,confirmation_required:true})",
  "ok({message:'mail-body-private'})",
 ]) {
  const {mail,calls} = mailbox(t,account+' else { '+result+' }');
  await assert.rejects(mail.send(letter), (err:unknown) => err instanceof MailTransportError &&
   !err.notSubmitted && err.code === 'unknown' && !String(err.stack).includes('mail-body-private'));
  const sent = calls().filter(c=> c.args[1] === '+send');
  assert.equal(sent.length,1);
  assert.ok(!existsSync(sent[0]!.cwd));
 }
});

test('list projects summaries over the full window, dedupes overlap and rejects pagination gaps',async t => {
 const {mail,calls} = mailbox(t,`
  if(args.includes('--cursor')) ok({data:[{message_id:'msg_a',subject:'甲'},{message_id:'msg_b',subject:'乙'}],pagination:{has_more:false}});
  else ok({data:[{message_id:'msg_a',subject:'甲',snippet:'private'}],pagination:{has_more:true,next_cursor:'next/+='}});
 `);
 assert.deepEqual(await mail.list('sent',Date.UTC(2026,11,17,1,2,3,456)),[
  {id:'msg_a',subject:'甲'},{id:'msg_b',subject:'乙'}
 ]);
 assert.equal(calls().length,2);
 for (const {args} of calls()) {
  assert.deepEqual(args.slice(0,2),['message','+list']);
  assert.equal(args[args.indexOf('--dir')+1],'sent');
  assert.equal(args[args.indexOf('--after')+1],'2026-12-17T01:02:03Z');
 }
 const second = calls()[1]!.args;
 assert.equal(second[second.indexOf('--cursor')+1],'next/+=');
 for (const response of [
  "ok({data:[],pagination:{has_more:true}})",
  "ok({data:[],pagination:{has_more:true,next_cursor:'loop'}})",
  "ok({data:[{message_id:'msg_x',subject:'a'},{message_id:'msg_x',subject:'b'}],pagination:{has_more:false}})",
 ]) {
  const broken = mailbox(t,response);
  await assert.rejects(broken.mail.list('inbox',0),MailTransportError);
  assert.ok(broken.calls().length <= 2);
 }
});

const attachment = {attachment_id:'att_1',filename:'交付.csv',size:'4'};
const message = {
 message_id:'msg_1',rfc_message_id:'<m1@example.org>',from:{email:'peer@example.org'},to:[{email:'owner@example.org'}],
 subject:'Re: Aurora · N-01',body_format:'HTML',body:'【交付】\n原文',created_at:'2026-12-17T05:30:00Z',
 attachment_count:1,has_attachments:true,attachments:[attachment],
};
const readResponse = (fields:object) => `ok(${JSON.stringify({...message,...fields})})`;
test('read preserves message bytes and unknown reply evidence, rejects mismatched or unsafe metadata',async t => {
 const {mail,calls} = mailbox(t,readResponse({}));
 assert.deepEqual(await mail.read('msg_1'),{
  id:'msg_1',messageId:'<m1@example.org>',from:'peer@example.org',to:['owner@example.org'],
  subject:message.subject,body:message.body,bodyFormat:'HTML',time:Date.UTC(2026,11,17,5,30),
  attachments:[{id:'att_1',name:'交付.csv',size:4}],references:[],replyTo:null,
 });
 assert.deepEqual(calls().map(c=>c.args),[['message','+read','--id','msg_1']]);
 await assert.rejects(mail.read('--id'),MailTransportError);
 assert.equal(calls().length,1);
 for (const fields of [
  {message_id:'msg_2'},{attachments:[]},{attachments:[{...attachment,filename:'../unsafe'}]},
  {attachments:[{...attachment,size:'26214401'}]},{attachments:[{filename:'a.pdf',size:1,download_url:'https://example.org/'}]},
 ]) {
  const invalid = mailbox(t,readResponse(fields));
  await assert.rejects(invalid.mail.read('msg_1'),MailTransportError);
  assert.equal(invalid.calls().length,1);
 }
});

test('download binds the named attachment to its recorded size without following paths or links',async t => {
 const download = (effect:string) => mailbox(t,`
  if(args[1]==='+read') ${readResponse({})};
  else {
   ${effect}
   ok({filename:'交付.csv',saved_to:process.cwd()+'/交付.csv',size:4});
  }
 `);
 const saved = download("fs.writeFileSync('交付.csv',Buffer.from([1,255,0,10]))");
 await saved.mail.read('msg_1');
 assert.deepEqual([...await saved.mail.download('msg_1','att_1')],[1,255,0,10]);
 const downloaded = saved.calls().filter(c=> c.args[0] === 'attachment');
 assert.deepEqual(downloaded.map(c=>c.args),[['attachment','+download','--msg','msg_1','--att','att_1','--output','.']]);
 assert.ok(!existsSync(downloaded[0]!.cwd));
 await assert.rejects(saved.mail.download('msg_1','att_x'),MailTransportError);
 assert.equal(saved.calls().filter(c=>c.args[0] === 'attachment').length,1);
 for(const effect of [
  "fs.writeFileSync('交付.csv','1')",
  "fs.writeFileSync('wrong.csv','1234')",
  "fs.symlinkSync(process.execPath,'交付.csv')",
  "fs.writeFileSync('source','1234');fs.linkSync('source','交付.csv')",
 ]) {
  const bad = download(effect);
  await assert.rejects(bad.mail.download('msg_1','att_1'),MailTransportError);
  assert.ok(!existsSync(bad.calls().at(-1)!.cwd));
 }
});

test('insufficient scopes and unverifiable reply routes are never sent',async t => {
 for (const scope of ['mail:read','mail:send']) {
  const {mail,calls} = mailbox(t,`ok({scopes:['${scope}'],aliases:[{is_primary:true,email:'owner@example.org'}]})`);
  await assert.rejects(mail.me(),{code:'auth',missing:scope==='mail:read'?'send':'read'});
  await assert.rejects(mail.send({...letter,files:[]}),{code:'auth',notSubmitted:true});
  assert.ok(calls().every(c=>c.args[0] === '+me'));
 }
 const {mail,calls} = mailbox(t,account);
 await assert.rejects(mail.send({...letter,replyTo:'msg_1',files:[]}),blocked);
 assert.deepEqual(calls(),[]);
});

test('M01 product reads only private local mail workspace selection and blocks invalid fallback',async t=>{
 const {productMailWorkspace}=await import('./legacy-dispatch/agent-mail-transport.ts');
 const {chmodSync,realpathSync}=await import('node:fs');
 const root=realpathSync(mkdtempSync(join(tmpdir(),'product-mail-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 mkdirSync(join(root,'launcher'),{mode:0o700});
 const file=join(root,'launcher/mail-workspace');
 assert.equal(productMailWorkspace(root,{}),'default');
 writeFileSync(file,'codex\n',{mode:0o600});
 assert.equal(productMailWorkspace(root,{}),'codex');
 assert.equal(productMailWorkspace(root,{AURORA_MAIL_WORKSPACE:'default'}),'default');
 chmodSync(file,0o644);
 assert.equal(productMailWorkspace(root,{}),'invalid');
 chmodSync(file,0o600);
 writeFileSync(file,'other');
 assert.equal(productMailWorkspace(root,{}),'invalid');
 await assert.rejects(createMailTransport('invalid').me(),new MailTransportError('unconfigured'));
});

test('M05 wait for the last market check before submitting any bytes',async t=>{
 const {mail,calls}=mailbox(t,account+`else ok({queued:true});`);
 await mail.me();
 let finished=false;
 const check=async()=>{
  await new Promise(resolve=>setTimeout(resolve,25));
  finished=true;throw Error('withdrawn');
 };
 await assert.rejects(mail.send(letter,check),blocked);
 assert(finished);
 assert.equal(calls().filter(x=>x.args.includes('+send')).length,0);
});

test('RC02 Tencent throttling pauses polling across commands, without submitting or relogging',async t=>{
 const {mail,calls}=mailbox(t,"emit({ok:false,error:{code:429}});process.exitCode=7;");
 for(const check of [()=>mail.me(),()=>mail.list('inbox',0)])await assert.rejects(check,{code:'throttled'});
 assert.equal(calls().length,1);
});

test('Q4 switching clients cannot bypass a provider cooldown, even when CLI exits zero',async t=>{
 const {mail,calls}=mailbox(t,"emit({ok:false,error:{code:429,retry_after:3600}});");
 await assert.rejects(mail.me(),{code:'throttled'});
 await assert.rejects(createMailTransport('invalid').me(),{code:'unconfigured'});
 await assert.rejects(createMailTransport().me(),{code:'throttled'});
 assert.equal(calls().length,1);
});

test('Q3 preflight exhaustion is unsent but a launched send with 429 remains ambiguous',async t=>{
 const {mail,calls}=mailbox(t,"if(args[0]==='+me'){"+identity+"}else{emit({ok:false,error:{code:429}});process.exitCode=1;}");
 const packet={to:'a@example.org',subject:'task',body:'hello',files:[]};
 await assert.rejects(mail.send(packet),{code:'unknown',notSubmitted:false});
 await assert.rejects(createMailTransport().send(packet),{code:'throttled',notSubmitted:true});
 assert.equal(calls().filter(x=>x.args.includes('+send')).length,1);
});

test('Q2 interrupted pagination continues without declaring a partial inbox complete',async t=>{
 let at=Date.now();
 t.mock.method(Date,'now',()=>at);
 const {mail,calls}=mailbox(t,`
  const i=Number(arg('--cursor'))||0;
  ok({data:[{message_id:'msg_'+i,subject:String(i)}],pagination:{has_more:i<7,next_cursor:String(i+1)}});
 `);
 await assert.rejects(mail.list('inbox',0),{code:'throttled'});
 at+=61000;
 assert.equal((await mail.list('inbox',0)).length,8);
 assert.equal(calls().length,8);
});

test('Q4 streaming provider rejection stops both watch and other clients',async t=>{
 const {mail,calls}=mailbox(t,`
  if(args[1]==='+watch'){
   process.stderr.write('{"error":{"code":');
   setTimeout(()=>console.error('429,"retry_after":150}}'),15);
  }else ${identity};
 `);
 await mail.watch!(AbortSignal.timeout(5000),()=>{});
 await assert.rejects(createMailTransport().me(),{code:'throttled'});
 assert.equal(calls().length,1);
});

test('Q3 no automatic identity retry after zero, explicit recheck can confirm a raised limit',async t=>{
 let at=Date.now();
 t.mock.method(Date,'now',()=>at);
 const {mail,calls}=mailbox(t,`
  const attempts=fs.readFileSync(process.env.HOME+'/invocations','utf8').trim().split('\\n').length;
  ok({scopes:['mail:read','mail:send'],aliases:[{email:'owner@example.org',is_primary:true}],rate_limits:{requests_per_minute:attempts===1?0:10}});
 `);
 await mail.me();
 assert(mail.delay?.()?.suspended);
 await assert.rejects(mail.me(true),{code:'throttled'});
 at+=61000;
 await assert.rejects(createMailTransport().me(),{code:'throttled'});
 assert.equal(await createMailTransport().me(true),'owner@example.org');
 assert.equal(mail.delay?.(),undefined);
 assert.equal(calls().length,2);
});

const multiline=JSON.stringify({ok:false,error:{code:429,type:'quota',message:'wait',retry_after:150}},null,2);
for(const stream of ['stdout','stderr','watch'])test('Q4 multiline provider envelope on '+stream,async t=>{
 assert.equal(multiline.split('\n').length,9);
 const {mail,calls}=mailbox(t,`
  const msg=${JSON.stringify(multiline)};
  if(args[1]==='+watch'){
   console.error('watch diagnostic');
   process.stderr.write(msg.slice(0,33));
   setTimeout(()=>process.stderr.write(msg.slice(33)),10);
  }else if('${stream}'==='stderr'){
   process.stderr.write(msg);process.exitCode=7;
  }else process.stdout.write(msg);
 `);
 const start=Date.now();
 if(stream==='watch')await mail.watch!(AbortSignal.timeout(3000),()=>{});
 else await assert.rejects(mail.me(),{code:'throttled'});
 const delay=mail.delay?.();
 assert(delay?.provider&&delay.until>=start+150000);
 await assert.rejects(createMailTransport().me(),{code:'throttled'});
 assert.equal(calls().length,1);
});

test('Q4 multiline data containing a nested 429 is not a provider rejection',async t=>{
 const {mail}=mailbox(t,`
  console.log(JSON.stringify({ok:true,data:{scopes:['mail:read','mail:send'],
   aliases:[{email:'other@example.org',is_primary:true}],nested:{error:{code:429}}}},null,2));
 `);
 assert.equal(await mail.me(),'other@example.org');
 assert.equal(mail.delay?.(),undefined);
});

test('Q4 watch emits one wake per complete event and stops on a multiline error without waiting for exit',async t=>{
 const {mail}=mailbox(t,`
  const msg=${JSON.stringify(multiline)};
  console.log(JSON.stringify({ok:true,data:{error:{code:429}}},null,2));
  process.stdout.write(msg.slice(0,-1));
  setTimeout(()=>process.stdout.write('}'),12);
  setInterval(()=>{},1000);
 `);
 let wakes=0;
 const stop=AbortSignal.timeout(5000);
 await mail.watch!(stop,()=>{wakes++;});
 assert(!stop.aborted);
 assert.equal(wakes,2);
 assert(mail.delay?.()?.provider);
});

test('Q4 zero exit with only a multiline stderr rejection cools other clients',async t=>{
 const {mail,calls}=mailbox(t,`process.stderr.write(${JSON.stringify(multiline)});`);
 await assert.rejects(mail.me(),{code:'throttled'});
 await assert.rejects(createMailTransport().me(),{code:'throttled'});
 assert.equal(calls().length,1);
});

test('Q4 watch preserves quoted braces across chunks and consumes the next rejection once',async t=>{
 const {mail}=mailbox(t,`
  const msg=JSON.stringify({ok:true,data:{text:'quoted } brace'}},null,2);
  const at=msg.indexOf('}')+1;
  process.stdout.write(msg.slice(0,at));
  setTimeout(()=>console.log(msg.slice(at)),15);
  setTimeout(()=>console.log(${JSON.stringify(multiline)}),45);
 `);
 let wakes=0;
 await mail.watch!(AbortSignal.timeout(5000),()=>{wakes++;});
 assert(mail.delay?.()?.provider);
 assert.equal(wakes,2);
});

test('Q4 watch ignores nested error fields even after exceeding its frame buffer',async t=>{
 const {mail}=mailbox(t,`
  console.log(JSON.stringify({ok:true,data:{text:'x'.repeat(80000),nested:[{error:{code:429}}]}},null,2));
 `);
 let wakes=0;
 await mail.watch!(AbortSignal.timeout(5000),()=>{wakes++;});
 assert.equal(mail.delay?.(),undefined);
 assert.equal(wakes,1);
});

test('Q4 watch coalesces one rejection on both output streams',async t=>{
 const {mail}=mailbox(t,`
  const text=${JSON.stringify(multiline)};
  process.stdout.write(text);process.stderr.write(text);
 `);
 let wakes=0;
 await mail.watch!(AbortSignal.timeout(5000),()=>{wakes++;});
 assert(mail.delay?.()?.provider);
 assert.equal(wakes,1);
});

test('PL02 shared cooldown and occupied CLI workspace block interactive reauthorization',async t=>{
 const {mail,calls}=mailbox(t,"emit({ok:false,error:{code:429,retry_after:300}})");
 process.env.HOME=realpathSync(process.env.HOME!);
 const {mailLogin}=await import('./legacy-dispatch/agent-mail-transport.ts');
 const {mailboxOwner}=await import('./legacy-dispatch/mailbox-owner.ts');
 const host=mailboxOwner('完整端');
 host.acquire('workspace:default');
 try{await assert.rejects(mailLogin('default'),/完整端/);}finally{host.release();}
 assert.equal(calls().length,0);
 await assert.rejects(mail.me(true),/throttled/);
 await assert.rejects(mailLogin('default'),/throttled/);
 assert.deepEqual(calls().map(x=>x.args),[['+me']]);
});
