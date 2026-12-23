import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {composeDispatch,readDispatch} from '../../src/server/dispatch-mime.ts';

const sample=()=>({from:'first@example.org',to:'second@example.org',subject:'〔协作 K7M4〕网页小游戏 · v3',text:'是否承接？\n请回复原邮件。',operationId:randomUUID(),
 files:[{name:'任务说明书 v3.md',data:Buffer.from('# 说明书\n中文 & Markdown\r\n')},{name:'数据例子.txt',data:Buffer.from('附录\r\n')}]});
test('A05 A09 bounded local MIME roundtrip preserves Unicode and exact bytes, replies stay linked',async()=>{
 const i=sample(),packet=await composeDispatch(i),mail=await readDispatch(packet.raw);
 assert.equal(mail.subject,i.subject);assert.equal(mail.from?.address,i.from);assert.equal(mail.to?.[0]?.address,i.to);
 assert.equal(mail.text?.trimEnd().replaceAll('\r\n','\n'),i.text);
 assert.equal(mail.messageId,packet.messageId);
 assert.equal(mail.attachments.length,2);
 for(const [n,f] of i.files.entries()){
  const original=mail.attachments[n]!;
  assert.equal(original.filename,f.name);assert.deepEqual(Buffer.from(original.content as ArrayBuffer),f.data);
 }
 const response=await composeDispatch({...sample(),from:i.to,to:i.from,subject:'Re: '+i.subject,text:'已完成，见原仓库。',files:[],reply:{parent:packet.messageId,references:[packet.messageId]}});
 const received=await readDispatch(response.raw);
 assert.equal(received.inReplyTo,packet.messageId);assert.equal(received.references,packet.messageId);assert.equal(received.attachments.length,0);
});
test('A05 A06 reject injected headers, mixed recipients, local file references, duplicate names and oversized encoded mail',async()=>{
 const i=sample();
 for(const change of [{subject:'Hi\r\nBcc: other@example.org'},{to:i.from},{to:i.to+',test@example.org'},{files:[...i.files,...i.files]},
  {files:[{name:'../pass.txt',data:Buffer.from('x')}]},{reply:{parent:'\n<invalid>',references:[]}},
  {files:[{name:'large.txt',data:Buffer.alloc(16*1024**2,65)}]}]){
  await assert.rejects(composeDispatch({...i,...change}));
 }
 await assert.rejects(readDispatch(Buffer.alloc(20*1024**2+1)));
});

test('A18 exact local body and part limits, including final MIME line wrapping',async()=>{
 const msg=sample(),cap=20*1024**2;
 const file=(size:number)=>({name:'report.txt',data:Buffer.alloc(size,65)});
 const packet=(size:number)=>composeDispatch({...msg,files:[file(size)]});
 await assert.rejects(packet(0));await packet(1);
 const files=Array.from({length:50},(_,n)=>({...file(1),name:n+'.txt'}));
 const text='a'.repeat(1024**2);
 await composeDispatch({...msg,text,files});
 await assert.rejects(composeDispatch({...msg,text:text+'a',files}));
 await assert.rejects(composeDispatch({...msg,files:[...files,file(1)]}));
 const fixed=(await packet(57)).raw.length-78;
 const encoded=(n:number)=>4*Math.ceil(n/3)+2*Math.ceil(n/57);
 let max=57*Math.floor((cap-fixed)/78);
 while(fixed+encoded(max+1)<=cap)max++;
 const last=await packet(max);
 assert.equal(last.raw.length,fixed+encoded(max));
 assert.ok(last.raw.length<=cap&&fixed+encoded(max+1)>cap);
 await assert.rejects(packet(max+1));
});
