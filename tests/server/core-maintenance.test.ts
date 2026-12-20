import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {once} from 'node:events';
import {startLocalHost} from '../../src/server/local-host.ts';

test('B07b maintenance drains accepted work, rejects new writes, resumes on cancel and excludes other owners',async t=>{
 const dataDir=mkdtempSync(join(tmpdir(),'aurora-maintenance-'));
 const host=await startLocalHost({dataDir,port:0}),w=host.workspace.id;
 t.after(async()=>{await host.close();rmSync(dataDir,{recursive:true,force:true});});
 const headers={Origin:host.origin,'X-Aurora-Request':'1','Content-Type':'application/json'};
 const body=()=>JSON.stringify({workspaceId:w,operationId:randomUUID(),name:'在途'});
 const url=host.origin+'/api/cases';
 const write=()=>fetch(url,{method:'POST',headers,body:body()});
 const pending=request(url,{method:'POST',headers});
 const response=once(pending,'response');
 const original=body();
 pending.write(original.slice(0,-1));
 await once(pending,'socket');
 await fetch(host.origin+'/api/health');
 const cancel=host.beginUpdate();
 assert.equal(cancel.ready(),false);
 assert.equal((await write()).status,503);
 assert.equal((await fetch(host.origin+'/api/health')).status,200);
 await assert.rejects(startLocalHost({dataDir,port:0}));
 pending.end('}');
 const [result]=await response;result.resume();assert.equal(result.statusCode,201);
 assert.equal(cancel.ready(),true);
 cancel.resume();
 assert.equal(cancel.ready(),false);
 assert.equal((await write()).status,201);
 const slot=join(dataDir,'agent-mail-runner','active');
 mkdirSync(slot,{recursive:true});
 const again=host.beginUpdate();
 assert.equal(again.ready(),false);
 rmSync(slot,{recursive:true});
 assert.equal(again.ready(),true);
 await Promise.all([host.close(),host.close()]);
 assert.equal(again.ready(),false);
 const reopened=await startLocalHost({dataDir,port:0});
 try{assert.equal(reopened.workspace.id,w);assert.equal(reopened.management.list('case',w).length,2);}
 finally{await reopened.close();}
});
