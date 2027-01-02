import {uuid} from './cloud-knowledge.ts';

export function plannedAction(key:string){
 const [kind,decision,node,...rest]=key.split(':');
 if(kind==='solo')return uuid(decision)&&node===undefined&&!rest.length;
 return (kind==='self'||kind==='prepare')&&uuid(decision)&&uuid(node)&&!rest.length;
}
export interface DailyFacts {
 next:string;
 choices:string[];
 completed:string[];
 rounds:{id:string;version:number;title:string}[];
 delivery?:{id:string;version:number};
}
export interface DailyItem {task:string;action:string}
export interface DayPlan {date:string;items:DailyItem[]}
export type DayChange={kind:'daily';date:string}&(
 |{add:DailyItem[]}|{item:DailyItem;move:'up'|'remove'});
export function workDay(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function roundKey(key:string){
 const [kind,id,v]=key.split(':');
 return kind==='accept'||kind==='feedback'?id+':'+v:'';
}
export function actionName(key:string,facts?:DailyFacts){
 const id=roundKey(key);
 const d=id&&facts?.rounds.find(x=>x.id+':'+x.version===id);
 const label=d?d.title+(facts!.rounds.some(x=>x!==d&&x.title===d.title&&x.version===d.version)?' · '+d.id.slice(0,8):'')+' · ':'';
 const [action,ref,version]=key.split(':');
 switch(action){
  case 'solo':
  case 'self':return '本人自做';
  case 'prepare':return '准备交接';
  case 'adopt':return '保存采用知识 v'+version+' 的说明书';
  case 'brief':return '保存说明书 V'+ref;
  case 'send':return '交接说明书 V'+ref;
  case 'feedback':return label+'传达补充意见 · 交付 v'+version;
  case 'accept':return label+'验收通过 · 交付 v'+version;
  case 'answer':return '答复原询问';
  case 'follow':return '发出跟进询问';
  default:return '待核对';
 }
}
export function sameAction(a:DailyItem,b:DailyItem){return a.task===b.task&&a.action===b.action;}
const id='[a-f0-9-]{36}',number='[1-9][0-9]*';
const format=new RegExp('^(?:adopt:'+id+':'+number+':'+number+'|brief:'+number+'|send:'+number+':'+number+'|(?:feedback|accept|follow):'+id+':'+number+'|answer:'+id+')$','u');
export function validDay(value:unknown):value is DayPlan{
 const plan=value as DayPlan;
 return !!plan&&Object.keys(plan).length===2&&typeof plan.date==='string'&&/^\d{4}-\d\d-\d\d$/u.test(plan.date)&&
  Array.isArray(plan.items)&&plan.items.every(x=>x&&Object.keys(x).length===2&&typeof x.task==='string'&&/^[a-f0-9-]{36}$/u.test(x.task)&&
   typeof x.action==='string'&&(format.test(x.action)||uuid(x.task)&&plannedAction(x.action)))&&new Set(plan.items.map(x=>x.task+':'+x.action)).size===plan.items.length;
}
export function changeDay(days:DayPlan[],change:DayChange,today=workDay()){
 if(change.date!==today)throw Error('Work day has changed');
 const items=[...(days.find(d=>d.date===today)?.items??[])];
 if('add' in change){
  for(const item of change.add)if(!items.some(x=>sameAction(x,item)))items.push(item);
 }else{
  const i=items.findIndex(x=>sameAction(x,change.item));
  if(i<0)throw Error('Daily item changed');
  const [row]=items.splice(i,1);
  if(change.move==='up')items.splice(Math.max(0,i-1),0,row!);
 }
 const next={date:today,items};
 if(!validDay(next))throw Error('Invalid daily item');
 // Explicitly adding a plan to today moves any future placement. Past days stay read-only.
 const other=days.filter(x=>x.date!==today);
 if(!('add'in change))return [next,...other];
 const moved=change.add.filter(x=>plannedAction(x.action));
 return [next,...other.map(d=>d.date<today||!moved.length?d:{
  ...d,items:d.items.filter(x=>!moved.some(y=>sameAction(x,y)))
 })];
}
