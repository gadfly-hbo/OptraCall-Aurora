import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openWorkspaceStore} from '../../src/server/storage.ts';
import {emptyKnowledgeSnapshot} from '../../src/shared/knowledge-contracts.ts';
import {createSemanticIndex} from '../../src/server/semantic-index.ts';
const python=process.env.AURORA_SEMANTICA_PYTHON;
function fixture(t:TestContext){
 const dir=mkdtempSync(join(tmpdir(),'aurora-sem-')),store=openWorkspaceStore(dir),w=store.workspace.id;
 const actor={kind:'local' as const,id:'semantic-test',name:'语义核对'},k=store.forActor(actor).knowledge;
 const open=(executable?:string)=>createSemanticIndex({dir,w,actor:actor.id,knowledge:k,python:executable});
 const index=open(python);
 t.after(async()=>{await index.close();store.close();rmSync(dir,{recursive:true,force:true});});
 return {dir,w,k,index,open};
}
test('SEM disconnected and scope failures stay distinct from a verified empty graph',async t=>{
 const {open,w}=fixture(t),s=open();
 const query={q:'复购率怎么定义'};
 assert.equal((await s.run({workspaceId:w,action:'search',query})).state,'not_connected');
 await assert.rejects(s.run({workspaceId:randomUUID(),action:'search',query}),{code:'FORBIDDEN'});
 await assert.rejects(s.run({workspaceId:w,action:'search',query,python:'/untrusted'}),{code:'INVALID_INPUT'});
 await s.close();
});
test('SEM actual native build, scope, graph reopen, query, stale, retire and cancellation',{skip:!python,timeout:120000},async t=>{
 const {open,w,k,index}=fixture(t);
 const id=randomUUID(),snapshot={...emptyKnowledgeSnapshot(),name:'客户口径',body:'有效购买后 30 天复购，退款订单除外。'.repeat(20),scope:'华东',conditions:'已满观察期',source:'指标手册',semantics:{...emptyKnowledgeSnapshot().semantics,concepts:'再次购买',aliases:'复购率'}};
 const saved=await k.confirm({workspaceId:w,operationId:randomUUID(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''});
 const query={q:'复购率怎么定义'},search={workspaceId:w,action:'search',query},build={...search,action:'rebuild'};
 assert.equal((await index.run(search)).state,'missing');
 const result=await index.run(build);
 assert.equal(result.state,'ready');assert.equal(result.items[0]?.fingerprint,saved.version.fingerprint);
 assert.equal(result.items[0]?.truncated,true);assert.equal(result.items[0]?.excerpt,snapshot.body.slice(0,180));
 assert.equal(result.items[0]?.basis,'aliases');assert.equal(result.items[0]?.conditions,snapshot.conditions);
 await index.close();const restarted=open(python);t.after(()=>restarted.close());
 assert.deepEqual((await restarted.run(search)).items,result.items);
 const stop=new AbortController(),pending=restarted.run(build,stop.signal);stop.abort();
 await assert.rejects(pending,{code:'ABORTED'});
 k.management.write({workspaceId:w,id,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,action:'retire',text:'已停用'});
 const stale=await restarted.run(search);assert.equal(stale.state,'stale');assert.deepEqual(stale.items,[]);
 assert.equal((await restarted.run(build)).total,0);assert.equal(k.version(w,id,1).version.snapshot.body,snapshot.body);
});

test('SEM filters by version, archive and owner before paths, pins pages and rejects stale in-flight reads',{skip:!python,timeout:90000},async t=>{
 const {w,k,index,dir}=fixture(t),id=randomUUID(),base={workspaceId:w,operationId:randomUUID(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,reason:''};
 const first=await k.confirm({...base,snapshot:{...emptyKnowledgeSnapshot(),name:'依据',owner:'甲',body:'不进入派生文件的正文'}}),source={kind:'knowledge' as const,workspaceId:w,id,version:1,fingerprint:first.version.fingerprint};
 const second=await k.confirm({...base,id:randomUUID(),operationId:randomUUID(),snapshot:{...emptyKnowledgeSnapshot(),name:'统计口径',body:'新客满 30 天',owner:'乙',sources:[source]}});
 const req={workspaceId:w,action:'search',query:{q:'统计口径',limit:1}};
 const build=await index.run({...req,action:'rebuild'});
 assert.equal(build.state,'ready');assert.equal(build.total,2);assert.equal(build.nextOffset,1);
 const next=await index.run({...req,watermark:build.watermark,query:{...req.query,offset:1}});
 const edge=[...build.items,...next.items].find(x=>x.basis==='source');
 assert.equal(edge?.from?.id,second.id);assert.equal(edge?.id,id);
 const limited=await index.run({...req,query:{...req.query,owner:'乙'}});
 assert.equal(limited.total,1);assert(!JSON.stringify(limited).includes(first.version.fingerprint));
 const {readdirSync,readFileSync,writeFileSync}=await import('node:fs');
 const file=join(dir,readdirSync(dir).find(s=>s.startsWith('semantic-'))!);
 assert.doesNotMatch(readFileSync(file,'utf8'),/不进入派生文件|统计口径|新客满/);
 const pending=index.run(req);assert.equal((await index.run(req)).state,'busy');
 k.management.write({workspaceId:w,id,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,action:'archive',text:''});
 const stale=await pending;assert.equal(stale.state,'stale');assert.equal(stale.total,null);
 assert.equal((await index.run({...req,action:'rebuild'})).total,1);
 assert.equal((await index.run({...req,watermark:build.watermark,query:{...req.query,offset:1}})).state,'stale');
 assert.equal((await index.run({...req,query:{...req.query,archive:'all'}})).total,2);
 writeFileSync(file,'{');assert.equal((await index.run(req)).state,'failed');
 const closing=index.run({...req,action:'rebuild'});const stopped=assert.rejects(closing,{code:'ABORTED'});await index.close();await stopped;
 assert.equal(readFileSync(file,'utf8'),'{');
});

test('SEM public SHACL rejects missing and ambiguous descriptions and non-knowledge targets',{skip:!python},async()=>{
 const {spawnSync}=await import('node:child_process');
 const result=spawnSync(python!,['-I','-B','-c',`
import runpy
m=runpy.run_path('scripts/semantica/worker.py')
nodes=[{'id':'x','type':'Term'},{'id':'k','type':'Knowledge'},{'id':'l','type':'Knowledge'}]
edge={'source':'x','type':'describes','target':'k'}
m['validate'](nodes,[edge])
for edges in [[],[edge,dict(edge,target='l')],[edge,dict(edge,source='l',type='cites',target='x')]]:
    try:
        m['validate'](nodes,edges)
    except ValueError as e:
        assert str(e)=='shape'
    else:
        raise AssertionError('invalid graph')
`],{encoding:'utf8',timeout:45000});
 assert.equal(result.status,0,result.stderr);
});

test('SEM Host enforces same-origin, strict body and real current/historical version scope',{timeout:90000},async t=>{
 const {startLocalHost}=await import('../../src/server/local-host.ts');
 const dir=mkdtempSync(join(tmpdir(),'aurora-sem-http-')),host=await startLocalHost({dataDir:dir,port:0});
 t.after(async()=>{await host.close();rmSync(dir,{recursive:true,force:true});});
 const w=host.workspace.id,k=host.management.knowledge,id=randomUUID();
 const input={workspaceId:w,id,operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,reason:'',snapshot:{...emptyKnowledgeSnapshot(),name:'天数',body:'三十天',conditions:'首次购买',validFrom:'2026-01-01'}};
 await k.confirm(input);
 await k.confirm({...input,operationId:randomUUID(),expectedRevision:1,expectedVersion:1,baseVersion:1,reason:'另定范围',snapshot:{...input.snapshot,conditions:'再次购买',body:'九十天'}});
 const base={workspaceId:w,action:'search',query:{q:'天数'}};
 const url=host.origin+'/api/knowledge/semantic';
 const post=(payload:unknown,origin=host.origin)=>fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify(payload)});
 assert.equal((await fetch(url)).status,405);
 assert.equal((await post(base,'https://example.invalid')).status,403);
 assert.equal((await post({...base,action:['search']})).status,400);
 assert.equal((await post({...base,workspaceId:randomUUID()})).status,403);
 if(!python){assert.equal((await (await post(base)).json()).state,'not_connected');return;}
 const built=await (await post({...base,action:'rebuild'})).json();
 assert.equal(built.total,1);assert.equal(built.items[0].version,2);
 const check=await (await post({workspaceId:w,action:'status'})).json();
 assert.equal(check.state,'ready');assert.deepEqual(check.items,[]);assert.equal(check.total,null);
 assert.equal(check.builtAt,built.builtAt);assert.match(check.builtAt,/Z$/);assert.match(check.builtBy,/^local:/);
 const versions=await (await post({...base,history:true})).json();
 assert.equal(versions.total,2);
 assert.deepEqual(versions.items.map((x:{excerpt:string})=>x.excerpt).sort(),['三十天','九十天'].sort());
 const health=await (await fetch(host.origin+'/api/health')).json();
 assert.equal(health.integrations.semantica.state,'verified');
});

test('SEM revocation between projection and publication withholds counts and prevents commit',{skip:!python},async t=>{
 const {w,k,dir}=fixture(t);
 const {RootCommandError}=await import('../../src/server/root-commands.ts');
 const {readdirSync}=await import('node:fs');
 await k.confirm({id:randomUUID(),workspaceId:w,operationId:randomUUID(),expectedRevision:0,expectedVersion:0,baseVersion:0,reason:'',snapshot:{...emptyKnowledgeSnapshot(),name:'门店',body:'本地观察'}});
 let readable=true;
 const guarded=createSemanticIndex({w,dir,actor:'semantic-test',python,knowledge:{...k,version(...args){if(!readable)throw new RootCommandError('FORBIDDEN');return k.version(...args);}}});
 t.after(()=>guarded.close());
 const pending=guarded.run({workspaceId:w,action:'rebuild',query:{q:'门店'}});
 readable=false;
 await assert.rejects(pending,{code:'FORBIDDEN'});
 assert(!readdirSync(dir).some(x=>x.startsWith('semantic-')));
});
