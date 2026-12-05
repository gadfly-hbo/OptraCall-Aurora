import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { startLocalHost } from '/workspace/OptraCall-Aurora/src/server/local-host.ts';
const dataDir=mkdtempSync('/workspace/scratch/aurora-i01-review-repair/health-');
const host=await startLocalHost({dataDir,port:0});
const original=DatabaseSync.prototype.exec;
DatabaseSync.prototype.exec=function(sql:string){original.call(this,sql);if(sql==='COMMIT')throw new Error('independent synthetic lost COMMIT acknowledgement');};
try {
  const c=host.management;
  try{c.createCase({workspaceId:host.workspace.id,operationId:c.newOperationId(),name:'合成未知结果'});}catch(e){console.log('commandError',e.code);}
  try{c.list('case',host.workspace.id);}catch(e){console.log('readError',e.code);}
  const response=await fetch(host.origin+'/api/health');console.log('healthStatus',response.status);console.log('health',JSON.stringify(await response.json()));
}finally{DatabaseSync.prototype.exec=original;await host.close();}
