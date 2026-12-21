import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,readFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

async function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb2-b-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 mkdirSync(join(home,'Downloads'));
 const base=join(home,'.aurora-workbuddy-personal'),run=personalSession(base);
 const {id}=await run({action:'task',key:key(),name:'南京'});
 const other=await run({action:'task',key:key(),name:'南京'});
 return {run,id,other,home,base};
}
test('WB03-01 / 03 · exact route, stale copy cannot publish over a newer draft',async t=>{
 const {run,id,base,other}=await fixture(t);
 const v=await run({action:'taskView',id});
 const input={action:'editDraft',key:key(),id,rev:v.item.revision,collab:v.chat.revision,version:v.current.version,draft:0,body:'仅第一份'};
 await run(input);
 await run(input);
 await assert.rejects(run({...input,key:key(),body:'旧面板'}),/REVISION_CONFLICT/);
 const position={kind:'task',id,folder:'all',tab:0,scroll:19,caret:3};
 await run({action:'position',...position});
 const fresh=personalSession(base);
 assert.deepEqual((await fresh({action:'board'})).position,position);
 assert.equal((await fresh({action:'taskView',id})).draft.body,input.body);
 assert.ok(!(await fresh({action:'taskView',id:other.id})).draft);
 await assert.rejects(run({action:'taskView',id,root:'/tmp'}));
 await assert.rejects(run({action:'taskView',id:key()}));
});
test('WB03-04 · local draft body search, theme and restore without model',async t=>{
 const {run,base}=await fixture(t);
 await run({action:'knowledge',key:key(),name:'客流',body:'统计实际进店'});
 await run({action:'theme',name:'dark'});
 const fresh=personalSession(base);
 assert.equal((await fresh({action:'board'})).theme,'dark');
 const hits=await fresh({action:'search',name:'进店'});
 assert.equal(hits[0].name,'客流');
 assert.equal((await fresh({action:'kDraft',id:hits[0].id,revision:1})).snapshot.body,'统计实际进店');
});
test('WB03 · attachment segmented, exact bytes, no overwrite or destination injection',async t=>{
 const {run,id,home}=await fixture(t);
 const v=await run({action:'taskView',id});
 const bytes=Buffer.alloc(60000,137);
 const input={action:'report',key:key(),id,rev:v.item.revision,collab:v.chat.revision,version:v.current.version,reportVersion:0,title:'记录',text:'附件'};
 const file={name:'样本.txt',size:bytes.length};
 const chunk={action:'chunk',key:input.key,revision:0,body:bytes.subarray(0,30000).toString('base64')};
 await assert.rejects(run({...input,file}));
 await run(chunk);
 await assert.rejects(run({...input,file}));
 await assert.rejects(run({...chunk,revision:2}));
 await run(chunk);await run({...chunk,revision:1});
 const result=await run({...input,file});
 const arg={id,version:result.version,reportId:result.reportId};
 const report=await run({action:'reportView',...arg});
 const get={action:'download',...arg,fileId:report.originals.find(x=>x.kind==='file').id};
 await assert.rejects(run({...get,path:'/tmp'}));
 for(const name of ['样本.txt','样本 (1).txt']){
  assert.equal((await run(get)).name,name);
  assert.deepEqual(readFileSync(join(home,'Downloads',name)),bytes);
 }
});

test('WB03 · scoped text frames, exact task draft search and upload rejection',async t=>{
 const {run,base,id}=await fixture(t);
 const {personalWire,launch}=await import('../../src/server/workbuddy-personal-wire.ts');
 const first=personalWire(base),second=personalWire(base),k=key();
 assert.equal(launch({kind:'task',id,op:'review'}),undefined);
 assert.equal(launch({kind:'task',id,version:0}),undefined);
 const v=await run({action:'taskView',id});
 const body='河岸样本'+('选址说明。'.repeat(18000));
 const cmd=JSON.stringify({action:'editDraft',id,version:v.current.version,draft:0,rev:v.item.revision,collab:v.chat.revision,key:key(),body});
 for(let i=0;i<cmd.length;i+=9000){
  const part=cmd.slice(i,i+9000);
  assert.equal((await first({action:'piece',key:k,revision:i,body:part})).echo,part);
 }
 const finish={action:'finish',key:k,revision:cmd.length};
 await assert.rejects(second(finish));
 await first(finish);
 await assert.rejects(first(finish));
 let out=await first({action:'taskView',id}),text=out.body;
 assert.ok(out.segmented);
 await assert.rejects(second({action:'next',key:out.next}));
 while(out.next){out=await first({action:'next',key:out.next});text+=out.body}
 assert.equal(JSON.parse(text).draft.body,body);
 assert.ok((await run({action:'search',name:'河岸样本'})).some(h=>h.id===id));
 const chunk={action:'chunk',key:k,revision:0,body:'AAA='};
 await assert.rejects(first({...chunk,body:'%%%'}));
 await first(chunk);
 await first({action:'cancel',key:k});
 await assert.rejects(first({...chunk,revision:1}));
 await assert.rejects(first({...chunk,body:'a'.repeat(48004)}));
});
