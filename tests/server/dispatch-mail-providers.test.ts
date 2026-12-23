import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {checkQQ,type QQConnections} from '../../src/server/dispatch-qq.ts';

function probe(){
 const events:string[]=[];
 const code=randomBytes(8).toString('hex'),email='owner@qq.com';
 const connections:QQConnections={
  smtp(o){
   assert.equal(typeof o.getSocket,'function');assert.equal(o.host,'smtp.qq.com');assert.equal(o.port,465);assert.equal(o.secure,true);
   assert.equal(o.tls.rejectUnauthorized,true);assert.equal(o.forceAuth,true);assert.equal(o.logger,false);
   assert.equal(o.auth.user,email);assert.ok(o.auth.pass===code);
   return {verify:async()=>{events.push('verify');return true;},close(){events.push('close');}};
  },
  imap(o){
   assert.equal(o.host,'imap.qq.com');assert.equal(o.port,993);assert.equal(o.secure,true);
   assert.equal(o.tls.rejectUnauthorized,true);assert.equal(o.logger,false);assert.equal(o.disableAutoIdle,true);
   return {connect:async()=>{events.push('login');},mailboxOpen:async(name,flags)=>{
    assert.equal(name,'INBOX');assert.equal(flags.readOnly,true);events.push('examine');return {readOnly:true};
   },close(){events.push('disconnect');}};
  },
 };
 return {events,connections,code,email};
}
test('A02 QQ send-only never creates IMAP, both capabilities verify without a message or body',async()=>{
 const {events,connections,code,email}=probe();
 assert.deepEqual(await checkQQ(email,code,false,connections),{send:'verified',read:'off'});
 assert.deepEqual(events,['verify','close']);events.length=0;
 assert.deepEqual(await checkQQ(email,code,true,connections),{send:'verified',read:'verified'});
 assert.deepEqual(events,['verify','close','login','examine','disconnect']);
});
test('A02 QQ invalid input, network loss, authentication and disabled read service stay distinct and redacted',async()=>{
 const {events,connections,code,email}=probe();
 for(const [who,key] of [[email,''],['owner@example.com',code],[email+'\r\n',code]] as const)
  await assert.rejects(checkQQ(who,key,true,connections),/INVALID_INPUT/);
 assert.equal(events.length,0);
 for(const [error,expected] of [[{code:'EAUTH'},'credentials'],[{code:'ETIMEDOUT'},'network'],[{response:'IMAP service disabled'},'disabled']] as const){
  const broken={...connections,imap(){throw Object.assign(Error(code),error);}};
  assert.deepEqual(await checkQQ(email,code,true,broken),{send:'verified',read:expected});
 }
 const failing={...connections,smtp(){throw Object.assign(Error(code),{code:'EAUTH'});}};
 assert.deepEqual(await checkQQ(email,code,false,failing),{send:'credentials',read:'off'});
 assert.equal(events.includes('login'),false);
});

test('A03 Gmail send-only, declined read, callback replay, refresh and wrong identity',async()=>{
 const {googleAuthorization,refreshGoogle}=await import('../../src/server/dispatch-gmail.ts');
 const client={clientId:'fake.apps.googleusercontent.com',clientSecret:randomBytes(16).toString('hex')};
 const tokens={access_token:randomBytes(16).toString('hex'),refresh_token:randomBytes(16).toString('hex'),scope:'openid email https://www.googleapis.com/auth/gmail.send'};
 let subject='test-user',calls=0;
 const request:typeof fetch=async(url,options)=>{
  calls++;
  assert.equal(options?.redirect,'error');
  if(url==='https://oauth2.googleapis.com/token'){
   const params=options?.body as URLSearchParams;
   assert.ok(params.get('grant_type')==='refresh_token'||params.get('code_verifier')?.length===43);
   return Response.json(tokens);
  }
  assert.equal(url,'https://openidconnect.googleapis.com/v1/userinfo');
  return Response.json({sub:subject,email:'self@example.com',email_verified:true});
 };
 const session=googleAuthorization(client,48101,true,request);
 const url=new URL(session.url);
 assert.match(url.searchParams.get('scope')!,/gmail.readonly/);
 assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 assert.ok(!url.searchParams.has('client_secret'));
 const state=url.searchParams.get('state')!;
 await assert.rejects(session.finish(new URLSearchParams({code:'invalid',state:'wrong'})),/INVALID_CALLBACK/);
 assert.equal(calls,0);
 const params=new URLSearchParams({code:'test',state});
 const grant=await session.finish(params);
 assert.equal(grant.read,false);assert.equal(grant.email,'self@example.com');
 assert.equal(calls,2);
 await assert.rejects(session.finish(params),/INVALID_CALLBACK/);
 const other=googleAuthorization(client,48102,false,request);
 assert.doesNotMatch(other.url,/gmail.readonly/);
 await assert.rejects(other.finish(new URLSearchParams({error:'access_denied',state:new URL(other.url).searchParams.get('state')!})),/CANCELLED/);
 tokens.scope+=' https://www.googleapis.com/auth/gmail.readonly';
 const check=await refreshGoogle(client,grant,request);
 assert.equal(check.read,false);
 subject='different';
 await assert.rejects(refreshGoogle(client,grant,request),/IDENTITY_MISMATCH/);
});

test('A03 loopback callback ignores stale state and returns only status to browser',async()=>{
 const {authorizeGoogle}=await import('../../src/server/dispatch-gmail.ts');
 const client={clientId:'fixture.apps.googleusercontent.com',clientSecret:randomBytes(16).toString('hex')};
 const credential=randomBytes(32).toString('hex'),controller=new AbortController();
 const request:typeof fetch=async url=>{
  if(url==='https://oauth2.googleapis.com/token')return Response.json({refresh_token:credential,access_token:credential,scope:'openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly'});
  if(url==='https://openidconnect.googleapis.com/v1/userinfo')return Response.json({sub:'owner',email:'first@example.org',email_verified:true});
  assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/me/profile?fields=emailAddress');
  return Response.json({emailAddress:'first@example.org'});
 };
 let start!:(v:string)=>void;
 const launched=new Promise<string>(resolve=>{start=resolve;});
 const auth=authorizeGoogle(client,true,controller.signal,start,request);
 try{
  const redirect=await fetch(await launched,{redirect:'manual'});
  const query=new URL(redirect.headers.get('Location')!).searchParams;
  const callback=query.get('redirect_uri')!;
  assert.equal((await fetch(callback+'?state=invalid&code=none')).status,400);
  const result=await fetch(callback+'?state='+query.get('state')+'&code=fake');
  assert.equal(result.status,200);assert.equal((await result.text()).includes(credential),false);
  assert.equal((await auth).read,true);
 }finally{controller.abort();}
});
