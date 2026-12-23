import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {composeDispatch} from '../../src/server/dispatch-mime.ts';
import {deliverDispatch} from '../../src/server/dispatch-deliver.ts';

const sample=async()=>{
 const from='one@qq.com',to='two@example.org',secret=randomBytes(16).toString('hex');
 const prepared=await composeDispatch({operationId:randomUUID(),from,to,subject:'协作说明书',text:'请回复原邮件',files:[]});
 return {from,to,secret,...prepared};
};
test('A05 Gmail uses only frozen bytes and a single recipient; the provider id stays distinct',async()=>{
 const input=await sample();
 let calls=0;
 const request:typeof fetch=async(url,options)=>{
  calls++;
  assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send?fields=id,threadId');
  assert.equal(options?.redirect,'error');
  const data=JSON.parse(String(options?.body));
  assert.deepEqual(Buffer.from(data.raw,'base64url'),input.raw);
  return Response.json({id:'abc',threadId:'def'});
 };
 const r=await deliverDispatch({...input,provider:'gmail'},{request});
 assert.equal(r.state,'accepted');assert.equal(r.reference,'abc');assert.equal(r.thread,'def');assert.equal(calls,1);
});
test('A13 missing proof after submission is unknown; never retry, never expose a credential',async()=>{
 const input=await sample();
 for(const fixture of ['disconnect','missing','limited'] as const){
  let calls=0;
  const request:typeof fetch=async()=>{
   calls++;
   if(fixture==='disconnect')throw Error(input.secret);
   if(fixture==='limited')return new Response('',{status:429,headers:{'Retry-After':'30'}});
   return Response.json({});
  };
  const r=await deliverDispatch({...input,provider:'gmail'},{request});
  assert.equal(calls,1);assert.equal(r.state,fixture==='limited'?'rejected':'unknown');
  if(fixture==='limited')assert.equal(r.retrySeconds,30);
  assert.ok(!JSON.stringify(r).includes(input.secret));
 }
});
test('A05 A13 QQ positive final SMTP response only; no implicit resubmission',async()=>{
 const input=await sample();
 for(const fixture of ['ok','disconnect','reject'] as const){
  let calls=0,closed=0;
  const result=await deliverDispatch({...input,provider:'qq'},{smtp:config=>{
   assert.equal(config.host,'smtp.qq.com');assert.equal(config.secure,true);
   return {close(){closed++;},async sendMail({raw,envelope}){
    calls++;assert.deepEqual(raw,input.raw);assert.deepEqual(envelope,{from:input.from,to:[input.to]});
    if(fixture==='disconnect')throw Error(input.secret);
    if(fixture==='reject')throw Object.assign(Error(input.secret),{responseCode:550,command:'RCPT TO'});
    return {accepted:[input.to],response:'250 OK'};
   }};
  }});
  assert.equal(calls,1);assert.equal(closed,1);
  assert.equal(result.state,fixture==='ok'?'accepted':fixture==='reject'?'rejected':'unknown');
  assert.ok(!JSON.stringify(result).includes(input.secret));
 }
});

test('A13 QQ failures before submission differ from a lost final reply, even when the SDK labels a reset CONN',async()=>{
 const input=await sample();
 for(const [code,command,expected] of [
  ['ENOTFOUND','CONN','rejected'],['ECONNREFUSED','CONN','rejected'],['ETLS','CONN','rejected'],
  ['EAUTH','AUTH LOGIN','rejected'],['ETIMEDOUT','CONN','unknown'],['ECONNRESET','CONN','unknown'],
  ['ECONNRESET','DATA','unknown'],['ESOCKET','DATA','unknown'],
 ] as const){
  const result=await deliverDispatch({...input,provider:'qq'},{smtp:()=>({
   close(){},async sendMail(){throw Object.assign(Error('transport'),{code,command});},
  })});
  assert.equal(result.state,expected,code+' '+command);
 }
});
