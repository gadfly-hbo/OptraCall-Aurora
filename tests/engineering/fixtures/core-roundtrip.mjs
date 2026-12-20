// Run by core-integration.test.mjs in a fresh directory and two separate processes.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {userInfo} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {registerHooks,createRequire} from 'node:module';

const phase=process.argv[2],base=process.cwd(),dir=join(base,'workspace');
const require=createRequire(import.meta.url);
for(const org of ['@earendil-works','@mariozechner']){
 for(const lib of ['pi-coding-agent','pi-agent-core','pi-ai','pi-tui']){
  const spec=org+'/'+lib;
  assert.throws(()=>require.resolve(spec),{code:'MODULE_NOT_FOUND'});
  assert.throws(()=>import.meta.resolve(spec),{code:'ERR_MODULE_NOT_FOUND'});
 }
}
for(const path of ['client','server/pi','server/channel-host.ts','server/device-host.ts','server/market-store.ts',
 'server/market-github.ts','server/model-settings.ts','server/agent-mail-execute.ts','server/local-host.ts']){
 assert.equal(existsSync(join(base,'src',path)),false);
}
const packages=new Set(),sources=new Set();
registerHooks({resolve(name,ctx,next){
 const r=next(name,ctx);
 assert.doesNotMatch(r.url,/^node:(child_process|net|https?|tls)$/);
 if(!r.url.startsWith('node:')){
  const path=realpathSync(fileURLToPath(r.url));
  assert.ok(path.startsWith(base+'/'));
  const local=path.slice(base.length+1);
  if(local.startsWith('node_modules/'))packages.add(local.split('/')[1]);
  else sources.add(local);
 }
 return r;
}});
const {openCoreStore}=await import('./src/server/core-storage.ts');
const {pack,unpack}=await import('./src/server/backup-archive.ts');
const {activate,generation}=await import('./src/server/workspace-generation.ts');
const {emptyKnowledgeSnapshot}=await import('./src/shared/knowledge-contracts.ts');
const actor={kind:'local',id:'local:'+userInfo().uid,name:'本人'};
const store=openCoreStore(dir),w=store.workspace.id,r=store.forActor(actor);
const op=()=>({workspaceId:w,operationId:randomUUID()});
const bytes=Buffer.from('已核对的原报告');
const hash=data=>createHash('sha256').update(data).digest('hex');
for(const key of ['assistant','modelSettings','market','cloud','provision','mailCollaboration'])assert.ok(!(key in r));
assert.ok(!('mailForActor' in store));

async function create(){
 const primary=r.createCase({...op(),name:'南京'});
 const task=r.createTask({...op(),caseId:primary.id,name:'选址',initialBrief:{body:'交付原报告',references:[],providedBy:''}});
 const {content}=await store.contentsForActor(actor).save({...op(),name:'报告.md',sizeBytes:bytes.length,
  sha256:hash(bytes),mediaType:'text/markdown',representation:{kind:'text',coverage:'full'}},bytes);
 const received=await r.deliveries.receive({...op(),taskId:task.id,expectedRevision:task.revision,expectedCollaborationRevision:0,
  title:'选址报告',kind:'final',summary:'',done:'',notDone:'',evidence:'',limits:'',source:{author:null,occurredAt:null},
  basis:{kind:'local-assessment',briefVersion:1},materials:[{kind:'body',contentId:content.id,required:true}],replaces:null});
 const deliveryId=received.delivery.id;
 const review={...op(),taskId:task.id,deliveryId,version:1,expectedRevision:received.item.revision,
  expectedCollaborationRevision:r.collaboration.view(w,task.id).revision,decision:'accepted',note:'已核对原件',
  completeTask:false,previousReviewId:null,correctionReason:null,stateEffect:'keep',supplementAndSend:false,opinions:[]};
 const receipt=await r.acceptance.write(review);
 assert.equal(receipt.record.decision,'accepted');
 const source=r.knowledge.sources.directory(w,{kind:'delivery',q:content.name}).items.find(x=>x.reference.deliveryId===deliveryId).reference;
 assert.equal(source.taskId,task.id);
 const id=randomUUID();
 const snapshot={...emptyKnowledgeSnapshot(),name:'选址依据',body:bytes.toString(),sources:[source],originals:[content.id]};
 const confirmed=await r.knowledge.confirm({...op(),id,expectedRevision:0,expectedVersion:0,baseVersion:0,snapshot,reason:''});
 const reference={workspaceId:w,kind:'knowledge',id,version:1,fingerprint:confirmed.version.fingerprint};
 const other=r.createCase({...op(),name:'杭州'});
 const reuse=await r.createTaskWithMaterials({...op(),name:'选址',caseId:other.id,
  initialBrief:{body:'复用南京报告',references:[],providedBy:'',materials:[{reference,range:{kind:'full'}}]}});
 await r.knowledge.confirm({...op(),id,expectedRevision:1,expectedVersion:1,baseVersion:1,snapshot:{...snapshot,body:'第二版'},reason:'更新'});
 return {w,review,receipt,source,reference,content,reuse,primary,other};
}

async function restore(saved){
 const personal={contract:'aurora.personal/1',workspaceId:w,actorId:actor.id,revision:1,pins:[],notifications:{},recommendation:{collapsed:false,hiddenUntil:null},intro:'seen'};
 const db=join(dir,'aurora.sqlite'),owner={w,actor},file=join(base,'complete.aurora');
 const archive=await pack(dir,db,owner,personal);
 writeFileSync(file,Buffer.concat([...archive.stream()]));
 const token=randomUUID(),target=join(dir,'restored-'+token);
 mkdirSync(target);
 const current=new DatabaseSync(db,{readOnly:true});
 try{await unpack(file,target,current,owner);}finally{current.close();}
 assert.equal(activate(dir,dir,token),true);
 assert.equal(generation(dir).dir,target);
 writeFileSync('expected.json',JSON.stringify({...saved,token}));
}

async function reopen(){
 const {w:original,review,receipt,source,reference,content,reuse,primary,other,token}=JSON.parse(readFileSync('expected.json'));
 assert.equal(w,original);
 assert.equal(store.dataDir,join(dir,'restored-'+token));
 assert.equal(r.get('task',w,review.taskId).caseId,primary.id);
 assert.equal(r.get('task',w,reuse.id).caseId,other.id);
 assert.notEqual(other.id,primary.id);
 assert.deepEqual(await r.acceptance.write(review),receipt);
 assert.equal(r.acceptance.view(w,review.taskId,review.deliveryId,1).history.length,1);
 assert.equal((await r.deliveries.detail(w,review.taskId,review.deliveryId,1)).body.text,bytes.toString());
 assert.equal((await r.knowledge.sources.read(w,source)).body,bytes.toString());
 assert.deepEqual(Buffer.from((await r.knowledge.original(w,reference.id,1,content.id)).bytes),bytes);
 assert.equal(r.knowledge.history(w,reference.id).versions.length,2);
 assert.equal(r.knowledge.version(w,reference.id,1).version.fingerprint,reference.fingerprint);
 assert.deepEqual(r.briefs.version(w,reuse.id,1).version.materials[0].reference,reference);
 // Existing unsettled work blocks handoff even with no device executor installed.
 const ledger=join(dir,'my-devices-'+hash(JSON.stringify([store.dataDir,w])).slice(0,24));
 mkdirSync(ledger,{mode:0o700});
 const path=join(ledger,'private.sqlite'),db=new DatabaseSync(path);
 try{
  db.exec('CREATE TABLE records(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
  db.prepare('INSERT INTO records VALUES(?,?)').run('job',JSON.stringify({task:reuse.id,status:'unknown'}));
 }finally{db.close();}
 const before=hash(readFileSync(path));
 const handoff={...op(),id:reuse.id,expectedRevision:reuse.revision,expectedCollaborationRevision:0,expectedBriefVersion:1,
  kind:'initial',predecessorId:null,recipient:'同事',visibility:'restricted',publicSummary:'',referenceKeys:[],contentIds:[],requirementsConfirmed:true,note:''};
 await assert.rejects(r.collaboration.prepare(handoff),{code:'ACTIVE_EXECUTOR'});
 assert.equal(r.operationResult(w,handoff.operationId),null);
 assert.equal(hash(readFileSync(path)),before);
 assert.equal(r.createCase({...op(),name:'重开后'}).name,'重开后');
}
let saved;
try{if(phase==='create')saved=await create();else await reopen();}
finally{store.close();}
assert.throws(()=>store.forActor(actor),/closed/);
if(saved)await restore(saved);
console.log(JSON.stringify({phase,packages:[...packages].sort(),sources:sources.size,resources:process.getActiveResourcesInfo()}));
