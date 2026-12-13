import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chmodSync,linkSync,mkdirSync,mkdtempSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {hostCredential} from '../../src/server/host-credential.ts';

test('O01/IN05 Host credential binds provider and origin, rejects link, unsafe permissions and malformed data without disclosure',t=>{
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'pi-access-')));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'test'),value=randomUUID(),url='https://api.openai.com/v1';
 const ref=hostCredential(path,'openai',url);
 const check=()=>ref.read('openai',url);
 assert(!ref.available());
 assert.throws(check,/^Error: CREDENTIAL$/);
 writeFileSync(path,value,{mode:0o600});
 assert(ref.available());assert.equal(check()===value,true);assert.equal(JSON.stringify(ref),'{}');
 for(const [p,d] of [['other',url],['openai',url+'/'],['openai','http://127.0.0.1:4000']] as const)
  assert.throws(()=>ref.read(p,d),/^Error: CREDENTIAL$/);
 chmodSync(path,0o644);assert(!ref.available());chmodSync(path,0o600);
 chmodSync(dir,0o755);assert.throws(check,/^Error: CREDENTIAL$/);chmodSync(dir,0o700);
 linkSync(path,path+'2');assert.throws(check,/^Error: CREDENTIAL$/);rmSync(path+'2');
 symlinkSync(path,path+'3');assert(!hostCredential(path+'3','openai',url).available());
 mkdirSync(join(dir,'next'));symlinkSync(dir,join(dir,'next','alias'));
 assert(!hostCredential(join(dir,'next','alias','test'),'openai',url).available());
 for(const raw of ['',value+'\n'+value,'x'.repeat(65536),'\u0000']){
  writeFileSync(path,raw);assert.throws(check,/^Error: CREDENTIAL$/);
 }
});
