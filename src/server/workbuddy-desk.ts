import {assistance,type Assistance} from './workbuddy-assist.ts';
import {randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,readFileSync,realpathSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {userInfo} from 'node:os';
import {regular} from './workspace-generation.ts';
import {openWorkBuddy,reviewWorkBuddySpace} from './workbuddy-runtime.ts';
import {checkWorkspaceLocation} from './workbuddy-workspace.ts';
import {target,type Target} from './workbuddy-records.ts';
import type {Proposal} from './workbuddy-panel.ts';

type Position={caseId?:string;view:string;folder:string;query:string;filter:string;tab:string;item:Target|null};
type Link={id:string;item:Target;assets:Target[]};
type Choice={id:string;version:number;rev:number;fingerprint:string};
type State=Assistance&{allowed?:Choice[];marks?:Record<string,string[]>;work?:import('./workbuddy-cases.ts').WorkLog;theme?:string;position?:Position;links:Link[];receipts:Record<string,{operation:string;task?:string}>};
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s);
function str(s:unknown,max=200){
  if(typeof s!=='string'||s.length>max)throw Error('Invalid text');
  return s;
}
function number(n:unknown){
  if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)throw Error('Invalid version');
  return n;
}

export function localDate(value:string,now=new Date()){
  if(/^\d{4}-\d\d-\d\d$/.test(value))return value;
  const day=/^(下)?(?:周|星期)([日天一二三四五六])$/.exec(value);
  if(!day&&!['今天','明天','后天'].includes(value))return '';
  const d=new Date(now);
  const delta=day?('一二三四五六日'.indexOf(day[2]==='天'?'日':day[2]!)-(now.getDay()+6)%7):['今天','明天','后天'].indexOf(value);
  d.setDate(d.getDate()+delta+(day?.[1]||delta<0?7:0));
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}

// One trusted browser instance. A proposal is never an actor, workspace path,
// confirmation, authoritative conversation identity or business operation ID.
export function localDesk(base:string,intent:Proposal,root=join(base,'space')){
  const uid=userInfo().uid;
  let preview:ReturnType<typeof reviewWorkBuddySpace>|undefined;
  let closed=false;
  function privateBase(){
    if(!lstatSync(base,{throwIfNoEntry:false})){
      checkWorkspaceLocation(base);
      mkdirSync(base,{mode:0o700});
    }
    const stat=lstatSync(base);
    if(!stat.isDirectory()||realpathSync(base)!==base||stat.uid!==uid||(stat.mode&0o077))throw Error('Unsafe profile');
  }
  async function run(a:Record<string,unknown>){
    if(closed||uid<0||userInfo().uid!==uid)throw Error('Closed');
    if(a.action==='close'){closed=true;preview=undefined;return {};}
    if(a.action==='enter'&&!preview){
      privateBase();
      const binding=join(base,'selected-workspace');
      const existing=lstatSync(binding,{throwIfNoEntry:false});
      if(existing&&(regular(binding).uid!==uid||(existing.mode&0o077)||existing.size!==36))throw Error('Invalid selection');
      if(!existing&&root===join(base,'space')&&!lstatSync(root,{throwIfNoEntry:false})){
        checkWorkspaceLocation(root);
        mkdirSync(root,{mode:0o700});
        await openWorkBuddy(root).close();
      }
      const selected=reviewWorkBuddySpace(root);
      if(existing){
        if(readFileSync(binding,'utf8')!==selected.workspaceId)throw Error('Workspace changed');
      }else writeFileSync(binding,selected.workspaceId,{flag:'wx',mode:0o600,flush:true});
      preview=selected;
    }
    if(!preview)throw Error('Confirm locally first');
    privateBase();
    const space=preview.open();
    try{
      const desk=space.desk(),workspaceId=space.workspace.id;
      const file=join(base,'navigation-'+workspaceId+'-'+preview.generation+'.json');
      // Read and replace under the same root lease, including across local windows.
      const state:State={links:[],receipts:{}};
      if(lstatSync(file,{throwIfNoEntry:false})){
        const stat=regular(file);
        if(stat.uid!==uid||(stat.mode&0o077)||stat.size>4*1024*1024)throw Error('Unsafe preferences');
        Object.assign(state,JSON.parse(readFileSync(file,'utf8')));
      }
      function save(){
        const temp=file+'.'+randomUUID();
        const bytes=JSON.stringify(state);
        if(Buffer.byteLength(bytes)>4*1024*1024)throw Error('Preferences full');
        writeFileSync(temp,bytes,{flag:'wx',mode:0o600,flush:true});
        renameSync(temp,file);
      }
      const assistant=assistance(space,state,save,intent);
      const receipt=state.receipts[intent.ref];
      const selected=(assets:ReturnType<typeof desk.overview>['assets'])=>(state.allowed??[]).filter(p=>
       assets.some(k=>!k.retired&&!k.archived&&!k.blocked&&k.id===p.id&&k.version===p.version&&k.rev===p.rev&&k.fingerprint===p.fingerprint));
      switch(a.action){
        case 'enter':case 'refresh':{
          const {attention:mail,due:nodes,...view}=desk.overview();
          const due=nodes.filter(n=>{
            const seen=state.reminders?.[n.key];
            return !seen||(seen!=='read'&&Number(seen)<=Date.now());
          });
          const attention=[...mail,...due.map(x=>x.key)];
          const entering=a.action==='enter'&&intent.mode==='desk';
          const known=new Set(state.attention);
          const notify=entering&&attention.some(id=>!known.has(id));
          if(entering&&(notify||attention.length!==known.size)){
            state.attention=attention;save();
          }
          const allowed=selected(view.assets);
          const notebook=await space.work({op:'kList',key:randomUUID()},state.work??={},save);
          return {...assistant.overview(),due,reminders:state.reminders??{},notebook,allowed,marks:state.marks??{},workspaceId,name:space.workspace.name,...view,notify,position:state.position,links:state.links,
            intent,theme:state.theme,date:localDate(intent.date),created:receipt?.task};
        }
        case 'discoverLocal':{
          const task=space.task(str(a.taskId)),view=desk.overview();
          const approved=selected(view.assets);
          const body=space.desk().detail({kind:'task',id:task.id});
          const context=[task.name,task.summary,'body'in body?body.body:'',view.cases.find(x=>x.id===task.caseId)?.name].join(' ');
          // Only rank the explicitly selected versions. Suggestions never write a task.
          return approved.map(p=>{
            const item=view.assets.find(x=>x.id===p.id)!;
            const terms=item.name.match(/[\p{Script=Han}]{2}|[a-z0-9]{2,}/giu)??[];
            return {id:p.id,version:p.version,name:item.name,match:terms.find(term=>context.includes(term))??''};
          }).sort((a,b)=>Number(!!b.match)-Number(!!a.match));
        }
        case 'assist':return await assistant.assist(a);
        case 'bundle':case 'checkBundle':case 'resumeBundle':return await assistant.bundle(a);
        case 'reminder':return await assistant.reminder(a);
        case 'receipt':{
          if(!uuid(a.key))throw Error('INVALID_INPUT');
          const result=state.work?.[a.key]?.result;
          return result?{...result,state:'saved'}:{state:'unknown'};
        }
        case 'allowLocal':{
          if(!Array.isArray(a.assets)||a.assets.length>50)throw Error('INVALID_INPUT');
          const view=desk.overview();
          state.jobs={};
          state.allowed=a.assets.map(r=>{
            const k=view.assets.find(k=>k.id===r.id&&k.version===r.version&&k.fingerprint===r.fingerprint);
            if(!k||k.retired||k.archived||k.blocked||r.workspaceId!==workspaceId||r.kind!=='knowledge')throw Error('FORBIDDEN');
            return {id:k.id,rev:k.rev,version:k.version,fingerprint:k.fingerprint};
          });
          save();return {};
        }
        case 'mark':{
          const id=str(a.id),mark=str(a.mark);
          if(!uuid(id)||!['star','read','archive'].includes(mark))throw Error('Invalid mark');
          desk.detail({id,kind:'task'});
          const marks=state.marks??={},next=new Set(marks[id]);
          if(a.set===true)next.add(mark);else next.delete(mark);
          marks[id]=[...next];save();return marks;
        }
        case 'work':return await space.work(a,state.work??={},save);
        case 'read':return desk.detail(target(a.item));
        case 'find':return desk.search(str(a.query));
        case 'theme':{
          if(!['light','dark','system'].includes(str(a.theme)))throw Error('Invalid appearance');
          state.theme=str(a.theme);save();return {};
        }
        case 'position':{
          state.position={view:str(a.view),folder:str(a.folder),filter:str(a.filter),query:str(a.query),
            caseId:str(a.caseId??""),tab:str(a.tab),item:a.item?target(a.item):null};
          save();return {};
        }
        case 'link':{
          const item=target(a.item);
          if(item.kind==='knowledge'||!Array.isArray(a.assets)||a.assets.length>50)throw Error('Invalid association');
          desk.detail(item);
          const assets=a.assets.map(value=>{
            const k=target(value);
            if(k.kind!=='knowledge')throw Error('Invalid asset');
            desk.checkAsset(k);return k;
          });
          const link={id:randomUUID(),item,assets};
          if(a.replace){
            const prior=state.links.findIndex(l=>l.id===a.replace);
            if(prior<0)throw Error('Link changed');
            state.links.splice(prior,1,link);
          }else state.links.push(link);
          save();return link;
        }
        case 'unlink':{
          if(!state.links.some(l=>l.id===a.id))throw Error('Link changed');
          state.links=state.links.filter(l=>l.id!==a.id);save();return {};
        }
        case 'note':{
          if(!uuid(a.key))throw Error('Missing local request');
          const key=intent.mode==='note'&&a.suggest===true?intent.ref:a.key;
          const entry=state.receipts[key]??={operation:randomUUID()};
          if(entry.task)return space.task(entry.task);
          save();
          const task=space.createTask({workspaceId,operationId:entry.operation,name:str(a.name),dueDate:str(a.date)||null});
          entry.task=task.id;save();return task;
        }
        case 'correct':{
          if(!Object.values(state.receipts).some(r=>r.task===a.id))throw Error('Missing receipt');
          return desk.correct(str(a.id),number(a.revision),str(a.name),str(a.date)||null);
        }
        case 'draft':return {revision:desk.draft(str(a.id),number(a.revision),number(a.version),number(a.draft),str(a.body,200000))};
        default:throw Error('Unavailable');
      }
    }finally{await space.close();}
  }
  return run;
}
