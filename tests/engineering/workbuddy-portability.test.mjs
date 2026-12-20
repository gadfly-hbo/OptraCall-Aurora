import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir,userInfo} from 'node:os';
import {randomUUID} from 'node:crypto';
import {copyFileSync,renameSync,mkdtempSync,realpathSync,rmSync,existsSync,writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import {startDesk} from '../../src/server/workbuddy-browser.ts';
import {startLocalHost} from '../../src/server/local-host.ts';
import {generation} from '../../src/server/workspace-generation.ts';

function fixture(t){
 const home=realpathSync(mkdtempSync(join(tmpdir(),'wb-g-'))),desktop=join(home,'desktop'),base=join(home,'profile');
 const servers=[];
 t.after(()=>{for(const s of servers)s.close();rmSync(home,{recursive:true,force:true});});
 const independent=(dataDir=desktop)=>startLocalHost({dataDir,port:0,modelEnvironment:{},cloudEnvironment:{}});
 async function open(){
  const s=await startDesk(base,{mode:'desk',ref:randomUUID(),text:'',date:''},undefined,{desktop});
  servers.push(s);
  const url=new URL(s.url);
  const post=(path,body,headers={})=>fetch(url.origin+path,{method:'POST',headers:{origin:url.origin,authorization:'Bearer '+url.hash.slice(1),
   'Content-Type':'application/json','X-Aurora-Request':'1',...headers},body});
  const call=async(action,args={})=>{
   const res=await post('/local',JSON.stringify({action,...args}));const v=await res.json();
   if(!res.ok)throw Error(v.code);return v;
  };
  const transfer=(op,bytes,token)=>post('/api/workspace/backup/'+op,bytes,{
   ...(op!=='export'?{'Content-Type':'application/octet-stream'}:{}),
   ...(token?{'X-Aurora-Preview':token,'X-Aurora-Confirm':'replace'}:{})});
  return {call,transfer};
 }
 return {desktop,base,independent,open};
}
test('WB-G desktop first, busy is not empty, refuse and re-enter, no forced takeover',async t=>{
 const {desktop,base,independent,open}=fixture(t);
 const host=await independent(),w=host.workspace.id;
 const {call}=await open();
 try{
  assert.equal((await call('enter')).choose,true);
  await assert.rejects(call('enter',{slot:'desktop'}),/SPACE_BUSY/);
  assert.equal(existsSync(join(base,'space')),false);
  host.management.createTask({workspaceId:w,name:'在办任务',operationId:randomUUID()});
 }finally{await host.close();}
 const v=await call('enter',{slot:'desktop'});
 assert.equal(v.workspaceId,w);assert.equal(v.tasks[0].name,'在办任务');
 const again=await independent();
 try{await assert.rejects(call('refresh'),/SPACE_BUSY/);}finally{await again.close();}
 assert.equal((await call('refresh')).workspaceId,w);
 await call('disconnect');
 await assert.rejects(call('refresh'));
 const separate=await open();
 assert.equal((await separate.call('enter')).choose,true);
 const b=await separate.call('enter',{slot:'personal'});
 assert.notEqual(b.workspaceId,w);assert.equal(b.tasks.length,0);
 assert.ok(existsSync(join(desktop,'aurora.sqlite')));
});

test('WB-G pure export, stale preview rejection, restore invalidates old requests and approvals, mixed history stays put',async t=>{
 const {base,open,independent}=fixture(t),root=join(base,'space');
 const {call,transfer}=await open(),v=await call('enter'),w=v.workspaceId;
 const personal=JSON.stringify({contract:'aurora.personal/1',workspaceId:w,actorId:'local:'+userInfo().uid,revision:1,
  pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'});
 const work=(op,args)=>call('work',{key:randomUUID(),op,...args});
 const {tasks:[id]}=await work('group',{name:'杭州',rows:[{name:'客流',linked:true}]});
 const task=await work('taskView',{id});
 await work('report',{id,rev:task.item.revision,collab:task.chat.revision,version:task.current.version,title:'原件',text:'调研文字',source:'本人',file:{name:'原件.bin',bytes:'AP8='}});
 const exportFile=async()=>{
  const out=await transfer('export',personal);
  assert.equal(out.status,200);return Buffer.from(await out.arrayBuffer());
 };
 const older=await exportFile();
 const unopened=await open(),old=await open();await old.call('enter');
 const preview=await (await transfer('preview',older)).json();assert.ok(preview.incoming.contents>=2);
 await work('kSave',{name:'方法',body:'明确保存',from:{kind:'manual'}});
 assert.notEqual((await transfer('restore',older,preview.token)).status,200);
 assert.equal(generation(root).dir,root);
 const key=(await call('assist',{op:'start',id,rev:task.item.revision,collab:task.chat.revision,version:task.current.version,draft:0})).key;
 const bytes=await exportFile();
 assert.ok(!bytes.includes(Buffer.from(key)));
 const ok=await (await transfer('preview',bytes)).json();
 assert.equal(ok.personalDrafts.incoming.length,1);
 assert.equal(ok.personalDrafts.incoming[0].name,'方法');
 assert.equal(ok.personalDrafts.incoming[0].revision,1);
 assert.equal((await transfer('restore',bytes,ok.token)).status,200);
 assert.ok(existsSync(join(root,'aurora.sqlite')));
 await assert.rejects(old.call('refresh'));
 await assert.rejects(unopened.call('enter'),/SPACE_CHANGED/);
 const current=await open(),next=await current.call('enter');
 assert.equal(next.workspaceId,w);assert.deepEqual(next.pending,[]);assert.deepEqual(next.allowed,[]);
 assert.equal(next.notebook.drafts.length,1);
 await assert.rejects(current.call('assist',{op:'receive',id,key,text:'迟到'}));
 const desktop=await independent(root);
 try{assert.equal(desktop.workspace.id,w);assert.equal(desktop.management.get('task',w,id).name,'客流');}finally{await desktop.close();}
 const dir=generation(root).dir,history=join(dir,'pi-sessions');
 mkdirSync(history,{recursive:true,mode:0o700});writeFileSync(join(history,'owned'),'保留原历史');
 for(const which of ['export','preview']){
  const r=await current.transfer(which,which==='export'?personal:bytes);
  assert.equal((await r.json()).error,'SESSION_VALIDATOR_REQUIRED');
 }
 assert.equal(generation(root).dir,dir);assert.equal(readFileSync(join(history,'owned'),'utf8'),'保留原历史');
});

test('WB10 A→B 杭州交接和决定保留 V3，南京 V4 在独立 Host 接续草稿、确认 V5 后仍可追溯',async t=>{
 const {knowledgeNotebook}=await import('../../src/server/knowledge-notebook.ts');
 const {reports}=await import('../../src/server/space-reports.ts');
 const {base,independent,open}=fixture(t);
 const {call}=await open(),{workspaceId:w}=await call('enter');
 const run=(op,args={})=>call('work',{op,key:randomUUID(),...args});
 const read=id=>run('taskView',{id}),view=id=>run('caseView',{id});
 async function bind(id){
  const v=await read(id);
  return {id,rev:v.item.revision,collab:v.chat.revision,version:v.current.version,draft:v.draft?.revision??0};
 }
 async function revise(body,target,from){
  const d=await run('kSave',{name:'选址标准',scope:'门店',body,target,from});
  const {stamp}=await run('kCompare',d);
  return run('kConfirm',{...d,stamp});
 }
 const v3=await revise('分时客流',await revise('第二版',await revise('第一版')));
 const {id:hz,tasks:[id,flow]}=await run('group',{name:'杭州商圈',rows:['投资测算','客流调研','配送评估'].map(name=>({name,linked:true}))});
 const materials=[{reference:(await run('kView',v3)).reference,range:{kind:'full'}}];
 await run('editDraft',{...await bind(id),materials,body:'投资'});
 const proposal=await call('assist',{op:'start',...await bind(id),materials});
 const body='测算投资并核对税费';
 await call('assist',{op:'receive',id,key:proposal.key,text:body});
 await call('assist',{op:'publish',...await bind(id),key:proposal.key,materials,body});
 const pre={...await bind(id),recipient:'王经理',keys:[(await read(id)).current.materials[0].key]};
 assert.equal(pre.version,2);
 const {handoff}=await run('prepare',{...pre,stamp:(await run('preview',pre)).stamp});
 for(const kind of ['sent','received','accepted','started'])await run('fact',{...await bind(id),kind,handoff,evidence:'合成凭据'});
 const incoming=async extra=>run('receive',{...await bind(id),handoff,title:'测算',text:'投资报告',source:'王经理',...extra});
 const first=await incoming({missing:'税费表'});
 await run('review',{...await bind(id),...first,decision:'supplement',complete:false,note:'补税费表'});
 const gap=(await run('delivery',{id,...first})).gaps[0];
 const second=await incoming({previous:first,gap:gap.id,text:'税费表已补'});
 assert.equal(second.version,2);
 await run('review',{...await bind(id),...second,decision:'accepted',complete:true,note:''});
 assert.equal((await read(id)).item.status,'done');
 const report=async task=>run('report',{...await bind(task),title:'客流报告',source:'本人',text:'早班样本',file:{name:'表.bin',bytes:'AP8='}});
 const r=await report(flow);
 await run('self',{...await bind(flow),note:'已整理'});
 const c=await view(hz),standard=c.standards[0];
 const decision={id:hz,rev:c.item.revision,text:'暂缓签约',detail:'降租 15% 后复看',basis:{taskId:flow,...r},standard};
 await assert.rejects(run('decision',{...decision,standard:{...standard,taskId:flow}}));
 await run('decision',decision);
 const v4=await revise('对照周末客流',v3,{kind:'report',taskId:flow,...r});
 const ref=(await run('kView',v4)).reference;
 assert.equal(ref.version,4);
 const {id:nj,tasks:[taskId]}=await run('group',{name:'南京河西',rows:[{name:'南京调研',linked:true}]});
 await run('publish',{...await bind(taskId),body:'开展调研',materials:[{reference:ref,range:{kind:'metadata'}}]});
 const result=await report(taskId);
 const d=await run('kSave',{name:'选址标准',body:'增加晚班样本',scope:'门店',target:v4,from:{kind:'report',taskId,...result}});
 const host=await independent(join(base,'space')),owner='local:'+userInfo().uid;
 try{
  assert.equal(host.workspace.id,w);
  await assert.rejects(call('refresh'),/SPACE_BUSY/);
  const before=await knowledgeNotebook(host.management,host.contents,w,owner).read(d.draftId,d.revision);
  assert.equal(before.input.snapshot.body,'增加晚班样本');
  assert.equal((await reports(host.contents,w,owner).get(taskId,result.version,result.reportId)).text,'早班样本');
  await host.management.knowledge.confirm(before.input);
  await host.management.caseRecords.writeWithMaterials({workspaceId:w,operationId:randomUUID(),caseId:nj,
   expectedRevision:host.management.get('case',w,nj).revision,action:'create',kind:'decision',content:'南京继续调研',
   person:'本人',detail:'晚班',factAt:new Date().toISOString(),materials:[{reference:ref,range:{kind:'metadata'}}]});
 }finally{await host.close();}
 assert.equal((await view(nj)).records[0].content,'南京继续调研');
 assert.equal((await run('kView',{id:v4.id,version:5})).reference.version,5);
 assert.equal((await read(taskId)).current.materials[0].reference.version,4);
 assert.equal((await view(hz)).records[0].materials[0].reference.version,3);
 assert.equal((await run('snapshot',{id,handoff})).snapshot.materials[0].reference.version,3);
});

test('WB-G copied database with identical id requires a new local choice',async t=>{
 const {base,open}=fixture(t);
 const v=await (await open()).call('enter');
 const path=join(base,'space','aurora.sqlite');
 copyFileSync(path,path+'.copy');renameSync(path+'.copy',path);
 const n=await open();
 await assert.rejects(n.call('enter'),/SPACE_CHANGED/);
 await n.call('forget');
 await assert.rejects(n.call('enter'),/SPACE_CHANGED/);
 assert.equal((await (await open()).call('enter')).workspaceId,v.workspaceId);
});

test('WB09-03 同名复看节点在两端轮流处理后不重提醒，过期稍后提醒失效',async t=>{
 const {base,independent,open}=fixture(t);
 const {call}=await open(),{workspaceId:w}=await call('enter');
 const run=(op,args={})=>call('work',{op,key:randomUUID(),...args});
 const {id}=await run('group',{name:'南京',rows:[{name:'南京调研',linked:true}]});
 const view=()=>run('caseView',{id});
 for(let i=0;i<2;i++)await run('node',{id,rev:(await view()).item.revision,round:1,text:'复看',date:'2026-01-01'});
 const {due}=await call('refresh');
 assert.equal(due.length,2);
 const [a,b]=due;assert.notEqual(a.node,b.node);
 await run('nodeDone',{id,rev:(await view()).item.revision,node:a.node,version:a.version,round:1});
 const host=await independent(join(base,'space'));
 try{
  const c=host.management;
  const pending=()=>c.casePlanning.view(w,id).milestones.filter(n=>n.state==='pending').map(n=>n.id);
  assert.deepEqual(pending(),[b.node]);
  c.casePlanning.write({workspaceId:w,caseId:id,operationId:randomUUID(),expectedRevision:c.get('case',w,id).revision,expectedRound:1,action:'complete_node',recordId:b.node,expectedVersion:b.version});
  assert.deepEqual(pending(),[]);
 }finally{await host.close();}
 assert.deepEqual((await call('enter')).due,[]);
 await assert.rejects(call('reminder',{id,node:b.node,version:b.version,round:1,choice:'later'}));
 assert.deepEqual((await (await open()).call('enter')).due,[]);
});
