import {startLocalHost} from '../src/server/local-host.ts';
import {mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
const dir=mkdtempSync('/workspace/scratch/i06f-independent-2bc6208/out/probe-old-data-');
const h=await startLocalHost({dataDir:dir,port:0});const b=Buffer.from('独立输入');
try {
 const i={workspaceId:h.workspace.id,operationId:randomUUID(),name:'x.txt',sizeBytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),mediaType:'text/plain',representation:{kind:'text',coverage:['full']}};
 const headers={Origin:h.origin,'X-Aurora-Request':'1','Content-Type':'application/octet-stream','X-Aurora-Content':Buffer.from(JSON.stringify(i)).toString('base64url')};
 const r=await fetch(h.origin+'/api/contents',{method:'POST',headers,body:b});console.log(JSON.stringify({status:r.status,body:await r.text(),operation:h.contents.operation(h.workspace.id,i.operationId),published:readdirSync(join(dir,'contents'))},null,2));
} finally {await h.close();rmSync(dir,{recursive:true,force:true});console.log('RESOURCE_CLOSED');}
