import {mkdtempSync,rmSync} from 'node:fs';import {randomUUID} from 'node:crypto';
import {openWorkspaceStore} from '/workspace/OptraCall-Aurora/src/server/storage.ts';
import {followupPreparation} from '/workspace/OptraCall-Aurora/src/client/material-preparation.ts';
import {materialSelections} from '/workspace/OptraCall-Aurora/src/client/material-api.ts';
const dir=mkdtempSync('/workspace/artifacts/refs-preparation/review-candidate-01/reviewer/capacity-'),s=openWorkspaceStore(dir),w=s.workspace.id,r=s.forActor({kind:'local',id:'cold-reviewer',name:'独立合成复核者'});
try{const g=(await r.goals.confirm({workspaceId:w,operationId:randomUUID(),action:'create',name:'64范围准确来源',purpose:'准确目标正文',criterion:'原标准',period:'',scope:'',reason:'',details:{kind:'qualitative',direction:null,target:null,unit:'',owner:'',caliber:'',source:'',confirmedBy:'',confirmedAt:null,sources:[]}})).definition;
const materials=Array.from({length:64},(_,i)=>({reference:{kind:'goal_definition' as const,workspaceId:w,goalId:g.id,version:1},range:{kind:'summary' as const,text:'合法独立摘要 '+i}}));
const source=await r.createTaskWithMaterials({workspaceId:w,operationId:randomUUID(),name:'合法64材料已完成任务',initialBrief:{body:'原要求正文',references:[],providedBy:'',materials}}),done=r.selfCompletions.write({workspaceId:w,operationId:randomUUID(),taskId:source.id,expectedRevision:source.revision,action:'complete',note:'独立本地完成'}).item,b=r.briefs.view(w,done.id).current!,prepared=followupPreparation(done,b,true);
let result;try{await r.createTaskWithMaterials({workspaceId:w,operationId:randomUUID(),name:'新后续',followupOf:done.id,initialBrief:{body:prepared.initialBody!,references:[],providedBy:'',materials:prepared.materials}});result='saved';}catch(e){result=(e as {code:string}).code;}
console.log(JSON.stringify({sourceMaterials:b.materials?.length,preparedMaterials:prepared.materials?.length,clientValid:materialSelections(prepared.materials,w),serverResult:result,ordinarySourceUnchanged:r.briefs.view(w,source.id).current?.materials?.length,taskCount:r.list('task',w).length}));
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
