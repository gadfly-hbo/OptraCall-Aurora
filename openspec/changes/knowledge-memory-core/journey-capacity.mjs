// Isolated spaces. Measure the actual candidate and connector paths separately
// from generation. Output sizes and cumulative CPU-side work are not disk IO.
import {randomUUID as key} from 'node:crypto';
import {tmpdir,userInfo} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,realpathSync,rmSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
import {personalSession} from '../../../src/server/workbuddy-personal-space.ts';
import {openWorkspaceStore} from '../../../src/server/storage.ts';
import {assistantAccess} from '../../../src/server/assistant-tools.ts';
import {collectSources,digest} from '../../../src/server/assistant-sources.ts';

const {uid,username}=userInfo(),actor={kind:'local',id:'local:'+uid,name:username};
const root=realpathSync(mkdtempSync(join(tmpdir(),'aurora-capacity-')));
const base=join(root,'.aurora-workbuddy-personal');
const bytes=x=>Buffer.byteLength(JSON.stringify(x));
try{
 await personalSession(base)({action:'list'});
 for(const side of ['D','W']){
  const dir=side==='D'?join(root,'local'):join(base,'space');
  let count=0,target,operationBytes=0;
  for(const n of [100,1000,10000]){
   const store=openWorkspaceStore(dir);
   let started;
   try{
    const api=store.forActor(actor),workspaceId=store.workspace.id;
    const op=()=>({workspaceId,operationId:key()});
    while(count<n){
     const request={...op(),name:count<2?'续约额度':'独立区域 '+count};
     const c=api.createCase(request);
     operationBytes+=bytes(request);
     if(!count){
      const record={...op(),caseId:c.id,expectedRevision:c.revision,action:'create',kind:'decision',content:'核对季度额度',detail:'仅新城',person:'本人',factAt:'2026-12-04T10:30:00+08:00'};
      api.caseRecords.write(record);
      operationBytes+=bytes(record);
     }
     if(++count===2)target=c.id;
    }
    if(side==='D'){
     if(n===100)api.assistant.policy.save(0,{type:'grant',grant:{mode:'workspace',business:true,knowledge:true,future:true},operation:key(),range:'',modelRevision:1},digest('isolated'),'case:'+target);
     const thread=api.assistant.create(key(),{kind:'case',object:target,version:1});
     started=performance.now();
     const ctx=await collectSources({...assistantAccess(api),processor:()=>'isolated'},workspaceId,thread);
     ctx.verifyAccess();
     const rows=ctx.eligible.filter(x=>x.key.startsWith('memory:'));
     assert.ok(JSON.stringify(rows).includes('核对季度额度'));
     report(rows);
    }
   }finally{store.close()}
   function report(rows){
    console.log(JSON.stringify({side,n,elapsedMs:performance.now()-started,returned:rows.length,returnedBytes:bytes(rows),operationBytes,dbBytes:statSync(join(dir,'aurora.sqlite')).size}));
   }
   if(side==='W'){
    started=performance.now();
    const result=await personalSession(base,{conversation:key(),turn:key(),model:true})({op:'discover',name:'季度额度'});
    assert.ok(result.items.some(i=>i.kind==='decision'));
    report(result.items);
   }
  }
 }
}finally{rmSync(root,{recursive:true,force:true})}
