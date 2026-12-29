import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gmailHints,qqHints,type Round} from '../../src/server/dispatch-inbox.ts';
import {associate} from '../../src/server/dispatch-replies.ts';

const at='2026-12-22T00:00:00.000Z';
const round:Round={account:'a',task:'one',operation:'11111111',from:'me@example.org',to:'peer@example.org',
 at,subject:'〔协作 11111111〕说明 · v1',messageId:'<one@example.org>',thread:'t1'};
const fields={From:round.to,To:round.from,Subject:'Re: '+round.subject,'Message-ID':'<reply@example.org>','In-Reply-To':round.messageId};
const headers=Buffer.from(Object.entries(fields).map(([k,v])=>k+': '+v).join('\r\n')+'\r\n\r\n');
test('A09 Gmail requests only selected headers, excludes trash and reports unfinished coverage',async()=>{
 const seen:URL[]=[];
 const result=await gmailHints('test',[round],async(input,options)=>{
  const url=new URL(String(input));seen.push(url);
  assert.equal(options?.redirect,'error');
  assert.equal(url.searchParams.has('access_token'),false);
  if(seen.length===1)return Response.json({messages:[{id:'m1'}],nextPageToken:'next'});
  if(url.searchParams.has('pageToken')){
   assert.equal(url.searchParams.get('pageToken'),'next');
   return new Response(null,{status:503});
  }
  return Response.json({id:'m1',threadId:'t1',labelIds:['SPAM'],internalDate:String(Date.parse(at)),
   payload:{headers:Object.entries(fields).map(([name,value])=>({name,value}))}});
 });
 assert.equal(seen.length,3);
 assert.match(seen[0]!.searchParams.get('q')!,/after:.*-in:trash.*11111111/u);
 assert.equal(seen[0]!.searchParams.get('includeSpamTrash'),'true');
 assert.equal(seen[1]!.searchParams.get('format'),'metadata');
 assert.doesNotMatch(seen[1]!.searchParams.get('fields')!,/body|snippet|parts/);
 assert.equal(result.partial,true);
 const hints=associate([round],result.items);
 assert.equal(hints.length,1);assert.equal(hints[0]?.junk,true);assert.equal(hints[0]?.matched,false);
 assert.equal(associate([round],result.items.map(h=>({...h,junk:false})))[0]?.matched,true);
});
test('A13 bounded Gmail header pagination resumes a short page, stops repeated cursors and respects retry time',async()=>{
 for(const repeated of [false,true]){
  let lists=0;
  const scan=await gmailHints('test',[round],async input=>{
   const url=new URL(String(input));
   if(url.searchParams.has('q')){
    lists++;
    assert.ok(lists<=2);
    assert.equal(url.searchParams.get('pageToken'),lists===1?null:'continuation');
    return Response.json({messages:[{id:'m'+lists}],...((lists===1||repeated)?{nextPageToken:'continuation'}:{})});
   }
   return Response.json({id:url.pathname.split('/').at(-1),threadId:'t1',internalDate:String(Date.parse(at)),labelIds:['INBOX'],
    payload:{headers:Object.entries(fields).map(([name,value])=>({name,value}))}});
  });
  assert.equal(lists,2);assert.equal(scan.items.length,2);assert.equal(scan.partial,repeated);
 }
 const start=Date.now();
 await assert.rejects(gmailHints('test',[round],async()=>new Response(null,{status:429,headers:{'Retry-After':'90'}})),
  e=>e instanceof Error&&e.message==='RATE_LIMIT'&&'retryAt' in e&&typeof e.retryAt==='string'&&Date.parse(e.retryAt)>=start+90000);
});

test('A10 do not trust subject, forwarded mail, mismatched parties, conflicting threads, or changed versions',async()=>{
 const other={...round,operation:'22222222',thread:'t2',messageId:'<two@example.org>',subject:'〔协作 22222222〕说明 · v2'};
 const item={at,key:'k',junk:false,from:round.to,to:[round.from],subject:'Re: '+round.subject,
  messageId:'<reply@example.org>',references:[round.messageId],thread:'t1',automatic:false};
 const find=(input:typeof item)=>associate([round,other],[input,input]);
 assert.equal(find(item).length,1);assert.equal(find(item)[0]?.operation,round.operation);
 assert.equal(find(item)[0]?.matched,true);
 for(const v of [{subject:'Fwd: '+round.subject},{subject:'Re: '+other.subject},{from:'other@example.org'},
  {at:'2025-01-01T00:00:00Z'},{references:[],thread:''},{thread:''},{automatic:true},{thread:'t2'}]){
  const hints=find({...item,...v});
  assert.ok(hints.length);assert.ok(hints.every(h=>!h.matched));
 }
 assert.equal(find({...item,subject:'unrelated',references:[],thread:'unrelated'}).length,0);
 assert.equal(find({...item,to:['someone@example.org']}).length,0);
 assert.ok(associate([round],[item,{...item,key:'another'}]).every(h=>!h.matched));
 // A task-scoped scan cannot rule out another assignment outside the query.
 const mixed={...item,references:[round.messageId,other.messageId]};
 assert.equal(associate([round],[mixed])[0]?.matched,false);
 assert.equal(associate([round],[{...item,references:[other.messageId]}],new Set([other.messageId]))[0]?.matched,false);
 assert.equal(associate([round,{...other,from:'second@example.org'}],[{...item,references:[other.messageId]}])[0]?.matched,false);
 assert.equal(associate([round],[{...item,references:[round.messageId,round.messageId]}])[0]?.matched,true);
 assert.equal(associate([round],[{...item,from:other.from},item])[0]?.matched,false);
});
test('A12 QQ uses read-only folders, UID and UIDVALIDITY and never asks for message source',async()=>{
 let closed=false,folder='';
 const client={
  async connect(){},close(){closed=true;},
  async list(){return [{path:'spam',specialUse:'\\Junk'}];},
  async mailboxOpen(path:string,o:unknown){folder=path;assert.deepEqual(o,{readOnly:true});return {readOnly:true,uidValidity:folder==='spam'?2n:1n};},
  async search(q:Record<string,unknown>,o:unknown){assert.ok(q.since&&q.or);assert.deepEqual(o,{uid:true});return [77];},
  async fetchOne(uid:string,q:Record<string,unknown>,o:unknown){
   assert.equal(String(uid),'77');assert.deepEqual(o,{uid:true});assert.deepEqual(Object.keys(q).sort(),['headers','internalDate','uid']);
   return {seq:1,uid:77,internalDate:new Date(at),headers};
  },
 };
 const result=await qqHints(client,[round]);
 assert.equal(result.partial,false);assert.equal(closed,true);assert.equal(result.items.length,2);
 assert.notEqual(result.items[0]?.key,result.items[1]?.key);assert.equal(result.items[1]?.junk,true);
 const subset=await qqHints({...client,list:async()=>[]},[round]);
 assert.equal(subset.partial,true);assert.equal(subset.items.length,1);
});

test('A12 explicit read checks QQ UID validity, Gmail spam moves, exact identity and same-name part digests',async()=>{
 const {decodeOriginal,gmailOriginal,qqOriginal}=await import('../../src/server/dispatch-original.ts');
 const {createTransport}=await import('nodemailer');
 const h={source:{kind:'gmail' as const,id:'m1'},key:'k',junk:false,at,from:fields.From,to:[fields.To],subject:fields.Subject,
  messageId:fields['Message-ID'],references:[fields['In-Reply-To']],automatic:false,thread:'t1'};
 const {message}=await createTransport({streamTransport:true,buffer:true}).sendMail({
  from:h.from,to:h.to,subject:h.subject,messageId:h.messageId,inReplyTo:round.messageId,references:[round.messageId],
  text:'完成。\n> 原文',attachments:['first','second'].map(content=>({filename:'成果.txt',content})),
 });
 assert.ok(Buffer.isBuffer(message));
 const raw=Buffer.from(message);
 let gets=0;
 const moved=async()=>{gets++;return Response.json({id:'m1',threadId:'t1',labelIds:['SPAM']});};
 await assert.rejects(gmailOriginal(h,'test',moved));
 assert.equal(gets,1);
 const original=await gmailOriginal(h,'test',async url=>Response.json({id:'m1',threadId:'t1',labelIds:['INBOX'],
  internalDate:String(Date.parse(at)),...(String(url).includes('format=raw')?{raw:raw.toString('base64url')}:{})}));
 assert.deepEqual(original,raw);
 const q={...h,source:{kind:'qq' as const,uid:2,validity:'77'}};
 let reads=0;
 const mock={async connect(){},close(){},async mailboxOpen(){return {readOnly:true,uidValidity:78n};},
  async fetchOne(){reads++;return {seq:1,uid:2,internalDate:at,source:raw,size:raw.length};}};
 await assert.rejects(qqOriginal(q,mock));assert.equal(reads,0);
 const bytes=await qqOriginal({...q,source:{...q.source,validity:'78'}},mock);
 assert.deepEqual(bytes,raw);
 const parsed=await decodeOriginal({...q,references:[round.messageId,round.messageId]},bytes);
 assert.equal(parsed.files.length,2);assert.equal(parsed.files[0]?.name,parsed.files[1]?.name);
 assert.notEqual(parsed.files[0]?.sha256,parsed.files[1]?.sha256);
 assert.doesNotMatch(JSON.stringify(parsed),/first|second|base64|raw|html/u);
 await assert.rejects(decodeOriginal({...h,messageId:'<wrong@example.org>'},bytes));
});

test('A12 QQ underreported RFC822.SIZE requires stable bounded bytes, unchanged UID and timestamp',async()=>{
 const {qqOriginal}=await import('../../src/server/dispatch-original.ts');
 const input={source:{kind:'qq' as const,uid:9,validity:'4'},key:'q',at,junk:false,thread:'',automatic:false,
  from:round.to,to:[round.from],messageId:'<test@example.org>',references:[round.messageId],subject:round.subject};
 const bytes=Buffer.alloc(8535,65);
 const base={uid:9,seq:2,internalDate:at,size:8506,source:bytes};
 function fake(second:Partial<typeof base>={},first=base){
  let reads=0;
  return {async connect(){},close(){},mailboxOpen:async()=>({readOnly:true,uidValidity:4n}),
   get reads(){return reads;},
   async fetchOne(_id:unknown,query:unknown){
    assert.deepEqual(query,{uid:true,source:{start:0,maxLength:20*1024**2+1},size:true,internalDate:true});
    return ++reads===1?first:{...first,...second};
   }};
 }
 const stable=fake();
 assert.deepEqual(await qqOriginal(input,stable),bytes);assert.equal(stable.reads,2);
 for(const change of [{source:Buffer.alloc(8535,66)},{uid:8},{size:8512},{internalDate:'2026-12-23T00:00:00.000Z'}]){
  await assert.rejects(qqOriginal(input,fake(change)));
 }
 await assert.rejects(qqOriginal(input,fake({},{...base,size:9000})));
});

test('A11 a possible bounce, automatic reply and a normal reply remain distinct without trusting any notice',async()=>{
 const item={at,key:'notice',junk:false,from:round.to,to:[round.from],subject:'Re: '+round.subject,
  messageId:'<notice@example.org>',references:[round.messageId],thread:'t1',automatic:true};
 const hint=(from:string)=>associate([round],[{...item,from}])[0]!;
 assert.match(hint('mailer-daemon@example.org').reason,/疑似退信/);
 assert.equal(hint('postmaster@example.org').matched,false);
 assert.equal(hint(round.to).matched,false);
 assert.match(hint(round.to).reason,/自动/);
 assert.equal(associate([round],[{...item,automatic:false}])[0]?.matched,true);
});

test('F19 service sent identity is account scoped, conflicting references and impossible times stay pending',()=>{
 const sent={key:'s',source:{kind:'gmail' as const,id:'sid'},sent:true,at,from:round.from,to:[round.to],subject:round.subject,
  messageId:'<rewritten@example.org>',thread:round.thread,references:[],junk:false,automatic:false};
 const reply={key:'r',at,from:round.to,to:[round.from],subject:'Re: '+round.subject,thread:round.thread,
  messageId:'<reply@example.org>',references:[sent.messageId],junk:false,automatic:false};
 const row={...round,serviceId:'sid'};
 const check=(h:typeof reply,s=sent)=>associate([row],[s,h]).find(x=>x.from===round.to)?.matched;
 assert.equal(check(reply),true);
 assert.equal(check({...reply,references:['<unrelated@example.org>']}),false);
 assert.equal(check({...reply,thread:''}),true);
 assert.equal(check({...reply,thread:'different'}),false);
 assert.equal(check({...reply,thread:''},{...sent,sent:false}),false);
 assert.equal(check({...reply,thread:''},{...sent,source:{kind:'gmail',id:'other'}}),false);
 assert.equal(check(reply,{...sent,to:['different@example.org']}),false);
 assert.equal(check({...reply,at:'Invalid'}),false);
 assert.equal(check({...reply,messageId:round.messageId}),false);
 assert.equal(check({...reply,key:''}),false);
 assert.equal(associate([{...row,closed:true}],[sent,reply])[0]?.matched,false);
});

test('F19 contradictory service rows never fall back to the thread, in either order',()=>{
 const sent={key:'sent',source:{kind:'gmail' as const,id:'sid'},sent:true,at,from:round.from,to:[round.to],
  subject:round.subject,messageId:'<service@example.org>',thread:round.thread,references:[],junk:false,automatic:false};
 const reply={key:'r',at,from:round.to,to:[round.from],subject:'Re: '+round.subject,thread:round.thread,
  messageId:'<reply@example.org>',references:['<wrong@example.org>'],junk:false,automatic:false};
 for(const conflict of [{...sent,sent:false},{...sent,source:{kind:'gmail' as const,id:'other'}},{...sent,subject:'different'}]){
  for(const copies of [[sent,conflict],[conflict,sent]]){
   const item=associate([{...round,serviceId:'sid'}],[...copies,reply])[0]!;
   assert.equal(item.matched,false);
  }
 }
});

test('E07 QQ sent header is comparison evidence, not a substitute for the ledger',()=>{
 const r={...round,thread:''};
 const sent={sent:true,key:'s',from:r.from,to:[r.to],subject:r.subject,at,messageId:'<server@example.org>',thread:'',references:[],junk:false,automatic:false,
  source:{kind:'qq' as const,folder:'Sent',uid:5,validity:'3'}};
 const reply={...sent,sent:false,key:'r',messageId:'<reply@example.org>',from:r.to,to:[r.from],subject:'Re: '+r.subject,references:[sent.messageId],
  source:{...sent.source,folder:'INBOX',uid:8}};
 const match=(change:Partial<typeof reply>,copy=sent)=>associate([r],[copy,{...reply,...change}])[0]!;
 const weak=match({});
 assert.equal(weak.matched,false);assert.equal(weak.comparison?.server,'different');
 assert.equal(weak.comparison?.reference,'sent');assert.equal(weak.blocked,false);
 assert.equal(match({references:[r.messageId]}, {...sent,messageId:r.messageId}).matched,true);
 assert.equal(match({references:[r.messageId]}).matched,false);
 for(const change of [{automatic:true},{junk:true,from:'wrong@example.org'},{at:'2020-01-01T00:00:00Z'},
   {subject:reply.subject+' v2'},{references:[r.messageId,sent.messageId]}])assert.equal(match(change).blocked,true);
 assert.equal(match({junk:true}).matched,false);
 assert.equal(associate([r],[sent,{...sent,key:'s2'},reply])[0]?.blocked,true);
});

test('E08 QQ identifies unqueried and failed folders without losing inbox headers',async()=>{
 let path='';
 const scan=await qqHints({connect:async()=>{},close(){},list:async()=>[{specialUse:'\\Junk',path:'Junk'},{specialUse:'\\Sent',path:'Sent'}],
  mailboxOpen:async p=>{path=p;if(path==='Junk')throw Error();return {readOnly:true,uidValidity:1n};},
  search:async()=>path==='Sent'?[]:[1],fetchOne:async()=>({uid:1,seq:1,internalDate:new Date(at),headers})},[round],()=>{},true);
 assert.equal(scan.partial,true);assert.equal(scan.items.length,1);
 assert.match(scan.scope!,/收件箱已查/);assert.match(scan.scope!,/垃圾邮件未查完/);assert.match(scan.scope!,/已发已查/);
});

test('E09 only empty lines in plain prose can be confirmed, no normalization of substantive edits',async()=>{
 const {bodyDifference}=await import('../../src/server/dispatch-feedback.ts');
 assert.equal(bodyDifference('同一份','同一份'),'exact');
 assert.equal(bodyDifference('甲\n\n乙','甲\n乙'),'spacing');
 for(const s of ['甲\n乙','甲|乙','甲,乙','甲\t乙','    x','```','~~~','<pre>','+ 1','> 1'])
  assert.equal(bodyDifference('说明\n\n'+s,'说明\n'+s),s==='甲\n乙'?'spacing':'conflict');
 for(const s of ['10元','-1元','1万元','1 元','1元。','1元\n新增'])
  assert.equal(bodyDifference('1元',s),'conflict');
});
