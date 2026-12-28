import {nativeRound} from './buddy-outbox.ts';
import {consequences} from './memory-impact.ts';
import { mkdirSync,lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { checkWorkspaceLocation, inspectWorkBuddySpace } from './workbuddy-workspace.ts';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {readPolicy} from './assistant-policy.ts';
import {outcomeFact} from './knowledge-impact.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import type { KnowledgeWriteInput } from '../shared/knowledge-contracts.ts';
import type { CreateTaskInput } from '../shared/root-contracts.ts';
import { openCoreStore, originalWorkspaceId, prepareWorkspaceRoot } from './core-storage.ts';
import {caseWork,type WorkLog} from './workbuddy-cases.ts';
import { deskRecords } from './workbuddy-records.ts';
import { regular } from './workspace-generation.ts';

export { emptyKnowledgeSnapshot } from '../shared/knowledge-contracts.ts';

const leaseName = 'host-lease.sqlite';
const markerName = 'workbuddy-workspace';
const businessFiles = new Set([markerName, 'aurora.sqlite', 'contents', 'staging', 'native', 'derived']);

// The marker prevents accidental adoption of an independent workspace. It is
// local bookkeeping, never a credential or permission to connect another Host.
function pureRoot(root: string, uid: number, locked: boolean) {
  // Only our own BEGIN IMMEDIATE may introduce a lease journal. Opening
  // SQLite on a pre-existing journal could change it even before validation.
  const names = readdirSync(root);
  const journal = leaseName + '-journal';
  if (!locked && names.includes(journal)) throw new Error('Workspace busy or lease recovery required.');
  const entries = names.filter(name => name !== leaseName && name !== journal && name !== '.DS_Store');
  if (entries.length === 0) return false;
  if (!entries.includes(markerName) || entries.some(name => !businessFiles.has(name))) {
    throw new Error('Expected a dedicated WorkBuddy workspace.');
  }
  const marker = join(root, markerName);
  const stat = regular(marker);
  if (stat.uid !== uid || stat.size !== 36) throw new Error('Invalid WorkBuddy workspace marker.');
  return true;
}

/** Internal, trusted local composition. No HTTP, MCP, model or external actor input. */
export function openWorkBuddy(dataDir: string) {
  checkWorkspaceLocation(dataDir);
  const root = prepareWorkspaceRoot(dataDir);
  const { uid } = userInfo();
  const owner = lstatSync(root);
  if (uid < 0 || owner.uid !== uid || (owner.mode & 0o077) !== 0) {
    throw new Error('Expected a private workspace directory for the current user.');
  }
  // Check before creating a lock in an unrelated directory, then recheck
  // under the same SQLite transaction used by the independent application.
  const file = join(root, leaseName);
  const existing = pureRoot(root, uid, false);
  if (existing) {
    const stat = regular(file);
    if (stat.uid !== uid || stat.size !== 0) throw new Error('Unverified workspace lease.');
  } else {
    // Reserve a new space exclusively. A lease without a marker can be
    // another Host's first launch or a previous interrupted initialization.
    if (lstatSync(file, {throwIfNoEntry:false})) throw new Error('Workspace busy or not initialized.');
    writeFileSync(file, '', {flag:'wx', mode:0o600});
  }
  const lease = new DatabaseSync(file);
  try {
    lease.exec('BEGIN IMMEDIATE');
    const marker = join(root, markerName);
    if (pureRoot(root, uid, true) !== existing ||
        (existing && originalWorkspaceId(root) !== readFileSync(marker, 'utf8'))) {
      throw new Error('WorkBuddy workspace identity mismatch.');
    }
    return mount(root,lease,!existing);
  } catch (error) {
    lease.close();
    throw error;
  }
}

/** Host-only preview. Never pass the confirmation closure to MCP or an Agent. */
export function reviewWorkBuddySpace(root: string) {
  const {identity,lease} = inspectWorkBuddySpace(root);
  lease.close();
  return {
    workspaceId: identity.id,
    generation: identity.token || "original",
    open() {
      const current = inspectWorkBuddySpace(root);
      try {
        if (!isDeepStrictEqual(identity,current.identity)) throw Error('空间已更换，请重新选择。');
        return mount(root,current.lease,false);
      } catch (error) {
        current.lease.close();
        throw error;
      }
    },
  };
}

function mount(root: string, lease: DatabaseSync, initialize: boolean) {
  const {uid,username} = userInfo();
  const store = openCoreStore(root);
  try {
    const workspace = store.workspace;
    const actor={kind:'local' as const,id:'local:'+uid,name:username};
    const commands=store.forActor(actor);
    if (initialize) writeFileSync(join(root,markerName), workspace.id, {flag:'wx', mode:0o600, flush:true});
    const receptions=store.receptionsForActor(actor);
    // Only existing Core readers, on the leased generation. Never take paths,
    // a workspace or actor from the knowledge form.
    function readBasis<T,>(read:(db:DatabaseSync)=>T){
      if(!store.available)throw Error('MATERIAL_UNAVAILABLE');
      const db=new DatabaseSync(join(store.dataDir,'aurora.sqlite'),{readOnly:true});
      try{return read(db);}finally{db.close();}
    }
    const basis=(o:Outcome)=>readBasis(db=>outcomeFact(db,workspace.id,actor.id,o));
    const policy=()=>readBasis(db=>readPolicy(db,workspace.id,actor.id));
    async function semantic(q:string){
      const python=process.env.AURORA_SEMANTICA_PYTHON;
      if(!python)return {state:'not_connected' as const,items:[]};
      const {createSemanticIndex}=await import('./semantic-index.ts');
      const dir=join(store.dataDir,'derived');
      if(!lstatSync(dir,{throwIfNoEntry:false}))mkdirSync(dir,{mode:0o700});
      const st=lstatSync(dir);
      if(!st.isDirectory()||st.uid!==uid||(st.mode&0o077))throw Error('FORBIDDEN');
      const index=createSemanticIndex({dir,w:workspace.id,actor:actor.id,python,
       current:()=>store.available,knowledge:commands.knowledge,receptions});
      const request={workspaceId:workspace.id,query:{q,body:true},history:true};
      try{
       const found=await index.run({...request,action:'search'});
       return ['missing','stale'].includes(found.state)?await index.run({...request,action:'rebuild'}):found;
      }finally{await index.close();}
    }
    const access={semantic,receptions,basis,policy,native:(id:string,round:string)=>readBasis(db=>nativeRound(db,workspace.id,id,round))};
    const writes = new Set<Promise<unknown>>();
    let closing: Promise<void> | undefined;
    function active() {
      if (closing || !store.available) throw new Error('WorkBuddy workspace closed.');
      return commands;
    }
    return Object.freeze({
      workspace: Object.freeze(workspace),
      entrusted(input:Record<string,unknown>,check:()=>void){
        active();check();return store.personalInbox(actor)(input);
      },
      async outbox(input:Record<string,unknown>,check:()=>void){
        const pending=store.outboxForActor(actor,active())(input,'personal',check);
        writes.add(pending);
        try{return await pending;}finally{writes.delete(pending);}
      },
      caseEvidence(id:string){
        return active().caseRecords.view(workspace.id,id).records.filter(r=>r.actor.id===actor.id&&
         r.state==='active'&&!r.materials?.length&&!r.detail.includes('依据 · '));
      },
      consequences(id:string,version:number,advice?:string){
        return readBasis(db=>{
          const facts=consequences(db,workspace.id,actor.id,id,version);
          // A prior text match rules out automatic credit. Never infer impact
          // (or even acceptance of a particular phrase) from a handoff.
          const prior=advice&&version>1&&db.prepare(
            'SELECT 1 FROM brief_documents d JOIN brief_versions b ON b.workspace_id=d.workspace_id AND b.document_id=d.id '+
            'WHERE d.workspace_id=? AND d.task_id=? AND b.actor_id=? AND b.version=? AND instr(b.body,?)>0'
          ).get(workspace.id,id,actor.id,version-1,advice);
          return {...facts,effect:prior?'existingText':'unknown'};
        });
      },
      lessonUses(){return active().memory.lessonUses(workspace.id)},
      lessons(){return active().memory.lessonHistory(workspace.id)},
      changeReceipt(operation:string,digest:string){return active().memory.changeReceipt(workspace.id,operation,digest)},
      deletionEpoch(){return active().memory.deletionEpoch(workspace.id)},
      deleteLesson(operation:string,id:string,version:number,relearn:'prevent'|'allow'|'case',verifiedBodies:string[]){
        active().memory.control(workspace.id,operation,{action:'delete',id,expected:version,lessonOnly:true,...(relearn==='prevent'?{}:{relearn})},verifiedBodies);
      },
      saveLesson(operation:string,lesson:import('./legacy-experience.ts').Lesson,expected:number,changeDigest?:string){
        if(lesson.agreementYear!==undefined)return active().memory.save(workspace.id,operation,{
          id:lesson.id,expected,personal:true,author:'owner',kind:'method',text:lesson.name,lesson,at:lesson.at,...(changeDigest?{changeDigest}:{})});
        const {caseId,taskId}=lesson.sources[0]!;
        return active().memory.save(workspace.id,operation,{id:lesson.id,expected,...(caseId!==undefined?{caseId}:{taskId}),
          kind:'situation',text:lesson.name,lesson,at:lesson.at,...(changeDigest?{changeDigest}:{})});
      },
      work(input:Record<string,unknown>,log:WorkLog,save:()=>void){
        const pending=caseWork(active(),store.contentsForActor(actor),workspace.id,actor,input,log,save,access);
        writes.add(pending);
        const settled=()=>writes.delete(pending);
        void pending.then(settled,settled);
        return pending;
      },
      desk() { return deskRecords(active(),workspace.id,access); },
      createTask(input: CreateTaskInput) { return active().createTask(input); },
      task(id: string) { return active().get('task', workspace.id, id); },
      confirmKnowledge(input: KnowledgeWriteInput) {
        const pending = active().knowledge.confirm(input);
        writes.add(pending);
        const settled = () => writes.delete(pending);
        void pending.then(settled, settled);
        return pending;
      },
      knowledgeVersion(id: string, version: number) {
        return active().knowledge.version(workspace.id, id, version);
      },
      close() {
        // Reject new commands immediately. An accepted write retains its own result.
        return closing ??= Promise.allSettled(writes).then(() => {
          store.close();
          lease.close();
        });
      },
    });
  } catch (error) {
    store.close();
    throw error;
  }
}
