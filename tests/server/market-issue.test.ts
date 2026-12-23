import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {issueAddress,issueBody,verifiedPublication,type Issue} from './legacy-dispatch/market-issue.ts';
import {contract,type SignedEvent} from '../../src/server/market-protocol.ts';

const job=randomUUID(),anchor='0'.repeat(40),repo='owner/private';
const row:SignedEvent={sha:'1'.repeat(40),parent:anchor,at:new Date().toISOString(),verified:true,actor:11,login:'owner',
 event:{contract,job,handoff:randomUUID(),operation:randomUUID(),message:'work',target:null,kind:'publish',attempt:0,digest:'2'.repeat(64)}};
const body=issueBody(repo,row,'f'.repeat(40),'a'.repeat(64));
const issue:Issue={number:7,author:{databaseId:11,login:'owner'},body,state:'OPEN',lastEditedAt:null};
test('market issue permits only original publisher, active signed handoff and canonical private repo link',()=>{
 const url='https://github.com/'+repo+'/issues/7';
 assert.deepEqual(issueAddress(url),{repo,number:7});
 for(const value of [url+'/extra','http://github.com/'+repo+'/issues/7',url+'#attack',url.replace('github.com','github.com.evil'),url.replace('private','..')])
  assert.throws(()=>issueAddress(value));
 const route={login:'owner',publisher:11,repo,repositoryId:'R_x',anchor};
 assert.equal(verifiedPublication(issue,route,[row]).sha,row.sha);
 for(const bad of [{...issue,author:{databaseId:12,login:'owner'}},{...issue,state:'CLOSED'},{...issue,author:{databaseId:11,login:'another'}},{...issue,lastEditedAt:'today'},{...issue,body:body.replace(job,randomUUID())}])
  assert.throws(()=>verifiedPublication(bad,route,[row]));
 const replacement={...row,sha:'3'.repeat(40),parent:row.sha,event:{...row.event,kind:'replace' as const,operation:randomUUID(),handoff:randomUUID()}};
 assert.throws(()=>verifiedPublication(issue,route,[row,replacement]));
 assert.equal(verifiedPublication(issue,route,[row,replacement],true).sha,row.sha);
 assert.throws(()=>verifiedPublication(issue,route,[{...row,verified:false}]));
});

import {ensureIssue,type IssuePort} from './legacy-dispatch/market-issue.ts';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('publish only once, recover lost response from original, block stale and changed issues',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'market-issue-'));
 t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const route={login:'owner',publisher:11,repo,repositoryId:'R_x',anchor};
 let attempts=0,visible:Issue|null=null;
 const port:IssuePort={
  async issue(){return issue;},async findIssue(){return visible;},
  async portable(){return {revision:'f'.repeat(40),hash:'a'.repeat(64)};},
  async createIssue(_,text){attempts++;assert.equal(text,body);throw Error('unknown');},async comment(){}
 };
 const create=(head=row.sha)=>ensureIssue(port,route,[row],head,dir);
 await assert.rejects(create(anchor));assert.equal(attempts,0);
 await assert.rejects(create(),/unknown/);await assert.rejects(create());assert.equal(attempts,1);
 visible=issue;assert.equal(await create(),7);
 visible={...issue,state:'CLOSED'};await assert.rejects(create());assert.equal(attempts,1);
 visible=null;port.createIssue=async()=>7;
 assert.equal(await ensureIssue(port,route,[row],row.sha,tmpdirForSuccess()),7);
 function tmpdirForSuccess(){return mkdtempSync(join(dir,'other-'));}
});
