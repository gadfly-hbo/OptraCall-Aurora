import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

async function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'aurora-old-wb-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 const base=join(home,'.aurora-workbuddy-personal'),run=personalSession(base);
 const file=join(base,'space','receipts.json');
 async function learn(conditions){
  const {id}=await run({action:'task',key:key(),name:'渠道结算'});
  const v=await run({action:'taskView',id});
  const {reportId}=await run({action:'report',key:key(),id,rev:v.item.revision,version:v.current.version,
    collab:v.chat.revision,title:'核验渠道结算',text:conditions,reportVersion:0});
  const agent=personalSession(base,{conversation:key(),turn:key(),model:true});
  await agent({op:'discover',name:'渠道结算'});
  await agent({op:'inspect',id:reportId});
  return agent({op:'learn',id:reportId,name:'同名结算',conditions,sample:'单份报告',observation:'当次记录',
   hypothesis:'原因待核',unknown:'新约',counter:'合作条件改变',advice:'核对原协议'});
 }
 const a=await learn('甲'),b=await learn('乙');
 await run({action:'experience',key:key(),id:a.id,version:1,change:'correct',conditions:'仅加盟店'});
 await run({action:'experience',key:key(),id:a.id,version:2,change:'archive'});
 await run({action:'experience',key:key(),id:a.id,version:3,change:'retire'});
 const view=(id,version)=>personalSession(base)({action:'kView',id,version});
 const read=()=>readFileSync(file,'utf8');
 const replace=entries=>writeFileSync(file,JSON.stringify(Object.fromEntries(entries)));
 return {a,b,view,read,replace,entries:Object.entries(JSON.parse(read())),base};
}
test('B2-01 插件回执换序不能复活旧内容，按版本读回初判和纠正，不重写存量',async t=>{
 const {a,b,view,read,replace,entries,base}=await fixture(t);
 replace(entries.reverse());
 const prior=read();
 const old=await view(a.id,1);
 assert.equal(old.current,4);
 assert.equal(old.conditions,'甲');
 assert.deepEqual(old.history.versions.map(x=>x.version),[4,3,2,1]);
 assert.equal((await view(a.id,2)).conditions,'仅加盟店');
 assert.ok((await view(a.id,3)).archived);
 assert.ok((await view(a.id,4)).retired);
 assert.equal((await view(b.id,1)).conditions,'乙');
 assert.equal(read(),prior);
 const {items}=await personalSession(base,{conversation:key(),turn:key(),model:true})({op:'decision',name:'同名结算'});
 assert.deepEqual(items.filter(x=>x.kind==='experience').map(x=>x.id),[b.id]);
});
for(const damage of ['gap','duplicate'])test('B2-01 插件版本不明只隔离受影响的记录 '+damage,async t=>{
 const {a,b,view,read,replace,entries,base}=await fixture(t);
 const target=([,row])=>row.result?.lesson?.id===a.id&&row.result.lesson.version===2;
 const [,row]=entries.find(target);
 replace(damage==='gap'?entries.filter(x=>!target(x)):[...entries,[key(),row]]);
 const prior=read();
 await assert.rejects(view(a.id,2));
 await assert.rejects(view(a.id,1));
 assert.equal((await view(b.id,1)).conditions,'乙');
 assert.equal(read(),prior);
 const {items}=await personalSession(base,{conversation:key(),turn:key(),model:true})({op:'discover',name:'渠道结算'});
 assert.ok(!items.some(x=>x.id===a.id||x.id===row.result.lesson.sources[0].id));
 assert.ok(items.some(x=>x.id===b.id));
 const before=JSON.parse(prior),after=JSON.parse(read());
 const newlyViewed=Object.keys(after).filter(k=>!Object.hasOwn(before,k));
 assert.equal(newlyViewed.length,1);
 assert.deepEqual(after[newlyViewed[0]].result,{seen:{id:b.id,version:1}});
 delete after[newlyViewed[0]];
 assert.deepEqual(after,before);
});
