import assert from 'node:assert/strict';
import {randomUUID as key} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {personalSession} from '../../src/server/workbuddy-personal-space.ts';

function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb-e-')));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 mkdirSync(join(home,'Downloads'));
 const base=join(home,'.aurora-workbuddy-personal'),run=personalSession(base);
 const get=(action,id)=>run({action,id});
 const read=id=>get('taskView',id);
 const ref=async id=>{
  const v=await read(id);
  return {id,rev:v.item.revision,version:v.current?.version??0,collab:v.chat.revision,draft:v.draft?.revision??0};
 };
 const cmd=async(action,id,a={})=>run({action,key:key(),...await ref(id),...a});
 const group=async(action,id,a={})=>run({action,id,key:key(),rev:(await get('caseView',id)).item.revision,...a});
 const create=async(action,name)=>(await run({action,key:key(),name})).id;
 return {home,base,run,cmd,get,group,create,read,ref};
}
const note={name:'晚高峰客流可能来自换乘',conditions:'地铁口',sample:'两个时段',observation:'进店少',hypothesis:'可能通勤换乘',unknown:'周末',counter:'目的型商圈',advice:'分开记录路过和进店'};
async function journey(t){
 const f=fixture(t),{run,cmd,create,base}=f;
 const agent=(op,a={},conversation='one',turn=key())=>personalSession(base,{conversation,turn,model:true})({op,...a});
 const confirm=async({draftId:id,revision})=>{
  const {stamp}=await run({action:'kCompare',id,revision});
  return run({action:'kConfirm',id,revision,stamp,key:key()});
 };
 const save=(body,target,from)=>run({action:'kSave',key:key(),name:'门店选址评估标准',body,target,from});
 let k;
 for(const body of ['初版','周边人口','地铁口客流分时采样'])k=await confirm(await save(body,k));
 const view=k=>run({action:'kView',id:k.id,version:k.version});
 const id=await create('task','杭州地铁口');
 await cmd('publish',id,{body:'核验杭州',materials:[{reference:(await view(k)).reference,range:{kind:'full'},purpose:'正式依据'}]});
 const {draft:_,...task}=await f.ref(id);
 const report=await run({action:'report',...task,key:key(),title:'地铁口客流实测',text:'晚高峰两个时段观察进店少',reportVersion:0});
 const from={kind:'report',taskId:id,reportId:report.reportId,version:1};
 const discover=(conversation='one',name='南京地铁口客流很大，可以签约吗')=>agent('discover',{name},conversation);
 const hit=(await discover()).items.find(x=>x.kind==='report');
 assert.equal(hit.id,report.reportId);
 await agent('inspect',{id:hit.id});
 const learn=()=>agent('learn',{id:hit.id,...note});
 const exp=await learn();
 return {...f,save,k,confirm,view,id,agent,discover,exp,learn,from};
}

export {fixture,journey,note};
