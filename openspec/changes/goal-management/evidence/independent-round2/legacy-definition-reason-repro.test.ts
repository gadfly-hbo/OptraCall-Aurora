import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {preserveUnchangedGoalReason} from '/workspace/OptraCall-Aurora/src/client/goal-definition-drafts.ts';
import type {GoalConfirm} from '/workspace/OptraCall-Aurora/src/shared/goal-management-contracts.ts';
test('independent old b38 revise receipt has no reason and must recover without manufacturing a followup',()=>{
 const golden=JSON.parse(readFileSync('/workspace/OptraCall-Aurora/tests/fixtures/aurora-v21/fixture.json','utf8')),old=golden.goalReceipts.find((g:any)=>g.input.action==='revise'),original=structuredClone(old.input),written=new Map<string,string>();assert(old);assert.equal(Object.hasOwn(old.input,'reason'),false);assert.equal(Object.hasOwn(old.input,'details'),false);
 const storage={getItem:(key:string)=>written.get(key)??null,setItem:(key:string,value:string)=>{written.set(key,value);}};
 assert.doesNotThrow(()=>preserveUnchangedGoalReason(old.input as GoalConfirm,old.receipt,storage),'the actual old operation must not depend on a field its contract never recorded');assert.deepEqual(old.input,original);assert.equal(written.size,0);
});
