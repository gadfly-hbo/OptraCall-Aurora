import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createGoalManagementClient,goalManagementReceipt} from '/workspace/OptraCall-Aurora/src/client/goal-management-api.ts';
import type {GoalManage} from '/workspace/OptraCall-Aurora/src/shared/goal-management-contracts.ts';
// GG10 requires a management acknowledgement to bind the original selected
// observation. The server does not implement no-op summary changes at all.
test('independent GG10 summary select cannot accept a recordless unchanged receipt',async()=>{
 const w=randomUUID(),id=randomUUID(),op=randomUUID(),input:GoalManage={workspaceId:w,operationId:op,goalId:id,goalVersion:1,expectedRevision:4,kind:'summary',action:'select',reason:'明确选择原观察',data:{observationId:randomUUID()},sources:[]};
 const receipt={contract:'aurora.goal-management/1',workspaceId:w,operationId:op,item:{id,workspaceId:w,code:'GOAL-001',revision:4,currentVersion:1,tracking:'active',round:1,archived:false,updatedAt:new Date().toISOString()},record:null,changed:false};
 const accepts=goalManagementReceipt(receipt,input);console.log('INDEPENDENT_NOOP_RECEIPT '+JSON.stringify({input,receipt,accepts}));
 // A response without any selected-observation identity cannot prove the exact
 // explicit selection; treating it as success lets the form release its pending
 // operation and remove its only current draft.
 assert.equal(accepts,false,'recordless unchanged summary receipt cannot acknowledge an exact selection');
 const client=createGoalManagementClient(async()=>new Response(JSON.stringify(receipt),{headers:{'Content-Type':'application/json'}}));
 await assert.rejects(()=>client.manage(input));
});
