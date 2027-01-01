import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {GSA_DRAFT_SCHEMA,gsaDrafts,validDraftStore} from '../../src/server/gsa-drafts.ts';

const owner={workspaceId:randomUUID(),actorId:'local:901',generation:''};
const initial={intent:'  明天\n先联系李经理。 ',constraints:['周末除外'],questions:['预算？']};

test('04 personal draft survives reopening but cannot cross actor, workspace or restore generation',t=>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-gsa-')),file=join(dir,'trial.sqlite');
 let db=new DatabaseSync(file);
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
 db.exec(GSA_DRAFT_SCHEMA);
 let generation='';
 const bind=(scope=owner)=>gsaDrafts(db,scope,()=>generation);
 const id=bind().create(randomUUID(),null,initial);
 db.close();db=new DatabaseSync(file);
 const current=bind();
 assert.deepEqual(current.read(id).content,initial);
 for(const scope of [{...owner,actorId:'local:902'},{...owner,workspaceId:randomUUID()}]){
  assert.throws(()=>bind(scope).read(id),/NOT_FOUND/);
  assert.throws(()=>bind(scope).save(id,1,initial),/NOT_FOUND/);
 }
 generation=randomUUID();
 assert.throws(()=>current.read(id),/REVISION_CONFLICT/);
 assert.throws(()=>current.save(id,1,initial),/REVISION_CONFLICT/);
 assert.throws(()=>bind({...owner,generation}).read(id),/NOT_FOUND/);
});

test('03 stale window keeps a private conflict, restore advances head, discard blocks further editing',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(GSA_DRAFT_SCHEMA);
 const drafts=gsaDrafts(db,owner,()=>''),conversation=randomUUID(),target={caseId:randomUUID(),version:2};
 const id=drafts.create(conversation,target,initial);
 const next={...initial,questions:[]},late={...initial,intent:'另一窗口'};
 assert.deepEqual(drafts.save(id,1,next),{status:'saved',revision:2});
 const result=drafts.save(id,1,late);
 assert.equal(result.status,'conflict');
 assert.deepEqual(drafts.read(id).content,next);
 assert.deepEqual(drafts.conflicts(id),[{base:1,content:late}]);
 assert.throws(()=>drafts.restore(id,1,1),/REVISION_CONFLICT/);
 assert.equal(drafts.restore(id,2,1),3);
 assert.deepEqual(drafts.read(id),{conversation,target,revision:3,content:initial});
 assert.deepEqual(drafts.read(id,2).content,next);
 assert.throws(()=>drafts.discard(id,2),/REVISION_CONFLICT/);
 drafts.discard(id,3);
 assert.throws(()=>drafts.save(id,3,initial),/NOT_FOUND/);
 assert.throws(()=>drafts.read(id),/NOT_FOUND/);
 assert.deepEqual(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'gsa_%'").all(),[]);
});

test('04/17 invalid fields or damaged revision cannot silently replace the original',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(GSA_DRAFT_SCHEMA);
 const drafts=gsaDrafts(db,owner,()=>''),id=drafts.create(randomUUID(),null,initial);
 const spoof={...initial,actorId:'local:902'};
 assert.throws(()=>drafts.save(id,1,spoof),/INVALID_INPUT/);
 assert.throws(()=>drafts.save(id,9,initial),/REVISION_CONFLICT/);
 assert.equal(drafts.read(id).revision,1);
 db.prepare('UPDATE gsa_revisions SET content=?').run(JSON.stringify({...initial,intent:'被改动'}));
 assert.throws(()=>drafts.read(id),/INVALID_STATE/);
 assert.throws(()=>drafts.save(id,1,initial),/INVALID_STATE/);
});

test('04 revision and head commit together, and a rewound head is not a valid restore',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(GSA_DRAFT_SCHEMA);
 const drafts=gsaDrafts(db,owner,()=>''),id=drafts.create(randomUUID(),null,initial);
 db.exec("CREATE TRIGGER stop_head BEFORE UPDATE ON gsa_drafts BEGIN SELECT RAISE(ABORT,'interrupted'); END");
 assert.throws(()=>drafts.save(id,1,initial),/interrupted/);
 assert.equal(drafts.read(id).revision,1);
 db.exec('DROP TRIGGER stop_head');
 assert.equal(drafts.save(id,1,initial).revision,2);
 db.exec('UPDATE gsa_drafts SET head=1');
 assert.throws(()=>drafts.read(id),/INVALID_STATE/);
});

test('04 malformed owner or changed binding must not expose a valid revision under another identity',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(GSA_DRAFT_SCHEMA);
 assert.throws(()=>gsaDrafts(db,{...owner,actorId:''},()=>''),/INVALID_INPUT/);
 const drafts=gsaDrafts(db,owner,()=>''),id=drafts.create(randomUUID(),null,initial);
 db.prepare('UPDATE gsa_drafts SET conversation=?').run(randomUUID());
 assert.throws(()=>drafts.read(id),/INVALID_STATE/);
});

test('03 stable nodes, provenance and manual edits survive later proposals and reject invalid references',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(GSA_DRAFT_SCHEMA);
 const drafts=gsaDrafts(db,owner,()=>''),conversation=randomUUID(),id=drafts.create(conversation,null,initial);
 const source={turn:randomUUID(),sources:['case:one'],range:'range-1'};
 const propose=(revision:number,patch:unknown)=>drafts.propose(conversation,id,revision,patch,source);
 assert.throws(()=>drafts.propose(randomUUID(),id,1,{questions:[]},source),/REVISION_CONFLICT/);
 assert.throws(()=>propose(1,{add:{kind:'goal',title:'目标',parent:null,nodeId:randomUUID()}}),/INVALID_INPUT/);
 assert.equal(propose(1,{add:{kind:'goal',title:'目标',parent:null}}),2);
 const goal=drafts.read(id).content.nodes![0]!.nodeId;
 assert.equal(propose(2,{add:{kind:'strategy',title:'分组',parent:goal}}),3);
 assert.throws(()=>propose(3,{add:{kind:'action',title:'无归属',parent:randomUUID()}}),/INVALID_INPUT/);
 const strategy=drafts.read(id).content.nodes![1]!.nodeId;
 assert.equal(propose(3,{add:{kind:'action',title:'核对',parent:strategy}}),4);
 const current=drafts.read(id).content;
 const action=current.nodes![2]!;
 assert.throws(()=>propose(4,{edit:{nodeId:action.nodeId,dependencies:[action.nodeId]}}),/INVALID_INPUT/);
 action.assignee='李经理';
 drafts.save(id,4,current);
 assert.throws(()=>propose(5,{edit:{nodeId:action.nodeId,assignee:'运营'}}),/REVISION_CONFLICT/);
 assert.equal(propose(5,{questions:['门店？']}),6);
 const detail=drafts.bound(conversation);
 assert.deepEqual(detail.content.nodes,current.nodes);
 assert.deepEqual(detail.history.at(-1)?.sources,source.sources);
 assert.deepEqual(detail.history.at(-1)?.manual,[action.nodeId+'.assignee']);
 assert.equal(detail.history.at(-1)?.turn,source.turn);
});

test('03 initial instructions permit additions, never implicit removal',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(GSA_DRAFT_SCHEMA);
 const drafts=gsaDrafts(db,owner,()=>''),conversation=randomUUID(),id=drafts.create(conversation,null,initial);
 const p={turn:randomUUID(),sources:[],range:'range-1'};
 assert.throws(()=>drafts.propose(conversation,id,1,{constraints:[]},p),/REVISION_CONFLICT/);
 drafts.propose(conversation,id,1,{constraints:[...initial.constraints,'四个客群']},p);
 assert.deepEqual(drafts.read(id).content.constraints,[...initial.constraints,'四个客群']);
});

test('04 a corrupt ancestor blocks reads and writes even with an intact head',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(GSA_DRAFT_SCHEMA);
 const drafts=gsaDrafts(db,owner,()=>''),id=drafts.create(randomUUID(),null,initial);
 drafts.save(id,1,{...initial,questions:[]});
 db.exec("UPDATE gsa_revisions SET content='{}' WHERE revision=1");
 assert.throws(()=>drafts.read(id),/INVALID_STATE/);
 assert.throws(()=>drafts.save(id,2,initial),/INVALID_STATE/);
});

test('T05 05/07 shuffled tree groups by stable parent, rejects orphan and cyclic dependencies, handles 500 nodes',async()=>{
 const {reviewTree}=await import('../../src/shared/gsa.ts');
 const {validContent,reviewChange}=await import('../../src/server/gsa-content.ts');
 const node=(kind:'action'|'strategy'|'goal',parent:string|null)=>({kind,parent,nodeId:randomUUID(),title:'同名',assignee:'',due:'',brief:'',dependencies:[] as string[]});
 const g=node('goal',null),s=node('strategy',g.nodeId),other=node('strategy',g.nodeId);
 const a=node('action',s.nodeId),b=node('action',other.nodeId);
 const content={...initial,nodes:[g,s,other,a,b,...Array.from({length:495},()=>node('action',other.nodeId))]};
 let seed=345;
 for(let r=0;r<12;r++){
  const list=content.nodes;
  for(let j=list.length-1;j>0;j--){
   seed=(1664525*seed+1013904223)>>>0;
   const k=seed%(j+1);
   [list[k],list[j]]=[list[j]!,list[k]!];
  }
  assert.ok(validContent(content));
  const tree=reviewTree(list);
  assert.equal(tree.goal.nodeId,g.nodeId);assert.equal(tree.groups.length,2);
  for(const row of tree.groups)assert.deepEqual(row.actions,list.filter(n=>n.parent===row.strategy.nodeId));
 }
 a.dependencies.push(b.nodeId);b.dependencies.push(a.nodeId);
 assert.equal(validContent(content),false);
 b.dependencies.pop();assert.equal(validContent(content),true);
 assert.throws(()=>reviewChange(content,{type:'remove',nodeId:b.nodeId},false),/INVALID_INPUT/);
 assert.throws(()=>reviewChange(content,{type:'add',parent:s.nodeId,title:'超限',brief:''},false),/INVALID_INPUT/);
 assert.throws(()=>reviewChange(content,{type:'edit',nodeId:g.nodeId,title:'改动',brief:'',parent:null},true),/INVALID_INPUT/);
 const moved=reviewChange(content,{type:'transfer',nodeId:s.nodeId,to:other.nodeId,children:[a.nodeId]},false);
 assert.deepEqual(moved.nodes?.find(n=>n.nodeId===a.nodeId),{...a,parent:other.nodeId});
 assert.equal(a.parent,s.nodeId);
 a.parent=randomUUID();assert.equal(validContent(content),false);
});

test('T06 field comparison is stable across reorder, identical values, competing versions and ambiguous titles',async()=>{
 const {suggestion}=await import('../../src/server/gsa-merge.ts');
 const {patchContent}=await import('../../src/server/gsa-content.ts');
 const a={title:'核查',assignee:'运营',due:'',brief:'保留'};
 const base=patchContent(initial,{outline:{goal:'试点',strategies:[{title:'核对',actions:[a,{...a,title:'拟定'}]}]}});
 const nodeId=base.nodes![3]!.nodeId;
 const current=patchContent(base,{edit:{nodeId,assignee:'李经理'}});
 current.nodes!.reverse();
 const proposed={edit:{nodeId,assignee:'店长'}};
 const v=suggestion(base,current,[],proposed,false);
 assert.deepEqual(v.changed,[]);assert.equal(v.options[0]?.nodeId,nodeId);
 assert.equal(v.options[0]?.before.length,64);
 assert.deepEqual(suggestion(base,current,[],{edit:{nodeId,assignee:'李经理'}},false).options,[]);
 const duplicate=patchContent(current,{edit:{nodeId,title:'核查'}});
 assert.equal(suggestion(duplicate,duplicate,[],proposed,false).options.length,2);
 const same=suggestion(duplicate,duplicate,[],{edit:{nodeId,assignee:'李经理'}},false);
 assert.deepEqual(same.options,[]);
 assert.deepEqual(same.changed,[]);
 for(const patch of [{...proposed,authorized:true},{edit:{...proposed.edit,approved:true}},
  {choices:[proposed.edit,{nodeId:randomUUID(),assignee:'甲'}]},{edit:{nodeId:base.nodes![0]!.nodeId,title:'改目标'}}])
  assert.throws(()=>suggestion(base,current,[],patch,true),/INVALID_INPUT/);
});

test('T07 restoring an absent day is an owner change, also after reopening',t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-02T12:00:00Z')});
 const dir=mkdtempSync(join(tmpdir(),'aurora-gsa-day-')),file=join(dir,'state.sqlite');
 let db=new DatabaseSync(file);
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
 db.exec(GSA_DRAFT_SCHEMA);
 const bind=()=>gsaDrafts(db,owner,()=>'');
 const c=randomUUID(),d=bind(),id=d.create(c,null,initial);
 const propose=(n:number,patch:object)=>bind().propose(c,id,n,patch,{turn:randomUUID(),sources:[],range:'local'},
  {question:'3'.repeat(64),linked:false,base:bind().read(id).content});
 const action={title:'核查',mode:'self',assignee:'本人',brief:'',due:''};
 propose(1,{outline:{goal:'试点',strategies:[{title:'复核',actions:[action]}]}});
 const nodeId=d.read(id).content.nodes![2]!.nodeId;
 d.generate(c,2,'local');propose(3,{edit:{nodeId,day:'2028-05-03'}});
 d.restore(id,4,3);
 db.close();db=new DatabaseSync(file);
 const restored=bind().bound(c).history.at(-1)!;
 assert.deepEqual(restored.changed,[nodeId+'.day']);
 assert.ok(restored.manual.includes(nodeId+'.day'));
 propose(5,{edit:{nodeId,day:'2028-05-06'}});
 const result=bind().bound(c);
 assert.equal(result.content.nodes![2]!.day,undefined);
 assert.equal(result.history.at(-1)!.pending?.options[0]?.field,'day');
 assert.equal(validDraftStore(db,owner.workspaceId),true);
});
