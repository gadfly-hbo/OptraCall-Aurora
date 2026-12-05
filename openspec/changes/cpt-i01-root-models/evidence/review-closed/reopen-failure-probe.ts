import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,mkdirSync,renameSync,rmdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {openWorkspaceStore} from '/workspace/OptraCall-Aurora/src/server/storage.ts';
const dir=mkdtempSync('/workspace/scratch/aurora-i01-review-repair/reopen-failure-');
openWorkspaceStore(dir).close();const path=join(dir,'aurora.sqlite'),saved=path+'.saved',before=readFileSync(path);
const close=DatabaseSync.prototype.close;let pending=true;
DatabaseSync.prototype.close=function(){close.call(this);if(pending){pending=false;renameSync(path,saved);mkdirSync(path);}};
try{openWorkspaceStore(dir);console.log('unexpected success');}
catch(e){console.log(JSON.stringify({name:e.name,message:e.message,code:e.code,cause:e.cause?.message}));}
finally{DatabaseSync.prototype.close=close;rmdirSync(path);renameSync(saved,path);assert.deepEqual(readFileSync(path),before);}
const db=new DatabaseSync(path);db.close();try{db.close();}catch(e){console.log('nativeDoubleClose',e.code,e.message);}
