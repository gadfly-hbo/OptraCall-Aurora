import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PassThrough} from 'node:stream';
import {setImmediate as tick} from 'node:timers/promises';
import {serveWorkBuddy} from '../../src/server/workbuddy-host.ts';

test('WB-C an Apps client can open an Aurora panel but cannot fetch data or issue writes',async()=>{
 const input=new PassThrough(),output=new PassThrough(),rows=[];
 output.on('data',s=>rows.push(JSON.parse(s)));
 const server=serveWorkBuddy(input,output);
 let seq=0;
 async function call(method,params={},notification=false){
  input.write(JSON.stringify({jsonrpc:'2.0',id:notification?undefined:++seq,method,params})+'\n');
  await tick();
  return rows.at(-1);
 }
 try{
  await call('initialize',{protocolVersion:'2025-11-25',capabilities:{extensions:{'io.modelcontextprotocol/ui':{}}},clientInfo:{name:'test',version:'1'}});
  await call('notifications/initialized',{},true);
  const {result}=await call('tools/list');
  const panel=result.tools.find(t=>t.name==='aurora_panel');
  assert.equal(panel?._meta?.workbuddy.ui.launchSurface,'panel');
  assert.deepEqual(result.tools.filter(t=>t._meta?.ui.visibility.includes('app')&&!t._meta.ui.visibility.includes('model')).map(t=>t.name),['aurora_local_view']);
  const page=await call('resources/read',{uri:panel._meta.ui.resourceUri});
  assert.match(page.result.contents[0].text,/任务信箱/);
  assert.ok((await call('resources/read',{uri:'file:///untrusted'})).error);
  const request=await call('tools/call',{name:'aurora_panel',arguments:{mode:'note',text:'联系房东',date:'周五'}});
  assert.equal(request.result.structuredContent.mode,'note');
  assert.match(request.result.content[0].text,/本机/);
  for(const args of [{mode:'note',approved:true},{mode:'desk',root:'secret'},{mode:'save'},{mode:'note',text:'a'.repeat(4000)}]){
   assert.ok((await call('tools/call',{name:'aurora_panel',arguments:args})).error);
  }
  assert.ok((await call('tools/call',{name:'createTask',arguments:{}})).error);
 }finally{input.end();await server.done;}
});

import {randomUUID} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,existsSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localDesk,localDate} from '../../src/server/workbuddy-desk.ts';
import {startDesk} from '../../src/server/workbuddy-browser.ts';
import {openWorkBuddy} from '../../src/server/workbuddy-runtime.ts';

function directory(t){
 const base=realpathSync(mkdtempSync(join(tmpdir(),'wb-local-')));
 t.after(()=>rmSync(base,{recursive:true,force:true}));
 return base;
}
const suggestion={ref:randomUUID(),mode:'note',text:'联系房东',date:'周五'};

test('WB-C local calendar keeps Friday, rolls to next week, and leaves uncertain input unset',()=>{
 assert.equal(localDate('周五',new Date(2026,11,25,23,56)),'2026-12-25');
 assert.equal(localDate('周五',new Date(2026,11,26,0,11)),'2027-01-01');
 assert.equal(localDate('下周五',new Date(2026,11,27)),'2027-01-01');
 assert.equal(localDate('改天'),'');
});

test('WB-C a loopback page cannot be framed or used as a business API without local authority',async t=>{
 const base=directory(t),s=await startDesk(base,suggestion);
 t.after(s.close);
 const url=new URL(s.url),key=url.hash.slice(1);
 const page=await fetch(url.origin);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 const html=await page.text();
 assert.ok(!html.includes(key)&&!html.includes(suggestion.text));
 for(const [origin,token] of [[url.origin,''],['https://example.org',key],['null',key]]){
  const r=await fetch(url.origin+'/local',{method:'POST',headers:{origin,authorization:'Bearer '+token,'content-type':'application/json'},body:'{"action":"enter"}'});
  assert.equal(r.status,403);
 }
 assert.ok(!existsSync(join(base,'space')));
});

test('WB-C no unconfirmed write, stale corrections and late saves rejected, replay keeps one receipt',async t=>{
 const base=directory(t),first=localDesk(base,suggestion),second=localDesk(base,suggestion);
 const note={action:'note',suggest:true,key:randomUUID(),name:'周五回电',date:'2027-01-01'};
 await assert.rejects(first(note));
 assert.ok(!existsSync(join(base,'space')));
 const init=await first({action:'enter'});
 assert.equal(init.tasks.length,0);
 const created=await first(note);
 await second({action:'enter'});
 assert.equal((await second({...note,key:randomUUID()})).id,created.id);
 const {id,revision}=created,edit={action:'correct',id,revision,name:'更正后',date:''};
 await second(edit);
 await assert.rejects(first({...edit,name:'旧窗口'}));
 const current=await first({action:'refresh'});
 assert.deepEqual(current.tasks.map(t=>[t.id,t.name,t.caseId]),[[id,'更正后',null]]);
 const item={kind:'task',id};
 const detail=await first({action:'read',item});
 const draft={action:'draft',id,revision:detail.revision,version:detail.currentVersion,draft:0,body:'保留人工修改'};
 await first(draft);
 await assert.rejects(second({...draft,body:'过时输入'}));
 const link=await first({action:'link',item,assets:[]});
 await second({action:'unlink',id:link.id});
 await assert.rejects(first({action:'link',item,replace:link.id,assets:[]}));
 assert.equal((await first({action:'read',item})).body,draft.body);
 const busy=openWorkBuddy(join(base,'space'));
 try{await assert.rejects(first({action:'read',item}));}finally{await busy.close();}
 await first({action:'close'});
 await assert.rejects(first({action:'read',item}));
 assert.equal((await second({action:'refresh'})).links.length,0);
 const manual=await second({...note,key:randomUUID(),name:'另一条手工记录',suggest:false});
 assert.notEqual(manual.id,created.id);
 assert.equal((await second({action:'refresh'})).tasks.length,2);
});

test('WB-C never silently recreates or adopts a different root after the original was selected',async t=>{
 const base=directory(t),root=join(base,'space');
 await localDesk(base,suggestion)({action:'enter'});
 renameSync(root,root+'-moved');
 await assert.rejects(localDesk(base,suggestion)({action:'enter'}));
 assert.equal(existsSync(root),false);
 await openWorkBuddy(root).close();
 await assert.rejects(localDesk(base,suggestion)({action:'enter'}));
});

test('WB-C ordinary visits leave current attention untouched, only the first desk entry announces it',async t=>{
 const base=directory(t),root=join(base,'space');
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const {createHash}=await import('node:crypto');
 const h=await startLocalHost({dataDir:root,port:0,modelEnvironment:{},cloudEnvironment:{}});
 try{
  const c=h.management,op=()=>({workspaceId:h.workspace.id,operationId:randomUUID()});
  const task=c.createTask({...op(),name:'盘点结果',initialBrief:{body:'核验',references:[],providedBy:''}});
  const bytes=Buffer.from('核验记录');
  const f=await h.contents.save({...op(),name:'记录.md',mediaType:'text/markdown',sizeBytes:bytes.length,
   sha256:createHash('sha256').update(bytes).digest('hex'),representation:{kind:'text',coverage:'full'}},bytes);
  await c.deliveries.receive({...op(),taskId:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,
   title:'待核验',kind:'final',summary:'',done:'',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
   basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:f.content.id,required:true}],replaces:null});
 }finally{await h.close();}
 const visit=mode=>localDesk(base,{...suggestion,mode})({action:'enter'});
 assert.equal((await visit('find')).notify,false);
 assert.equal((await visit('desk')).notify,true);
 const reopened=await visit('desk');
 assert.equal(reopened.notify,false);
 assert.equal(reopened.tasks.filter(t=>t.needs).length,1);
});
