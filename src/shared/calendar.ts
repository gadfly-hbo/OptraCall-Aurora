import {plannedAction,sameAction,validDay,workDay,type DayPlan,type DailyItem} from './daily.ts';

export function localDate(s:string){return new Date(s+'T12:00:00')}
export function realDate(s:string){return /^\d{4}-\d\d-\d\d$/.test(s)&&workDay(localDate(s))===s}
export function shift(s:string,days:number){
 const d=localDate(s);d.setDate(d.getDate()+days);return workDay(d)
}
export function monthShift(s:string,n:number){
 const d=localDate(s),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);
 return shift(workDay(d),Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate())-1)
}
export function monday(s:string){return shift(s,-((localDate(s).getDay()+6)%7))}
export type CalendarChange={kind:'calendar';item:DailyItem;today:string;absent:string[];restore?:boolean;before:DayPlan[];after:DayPlan[]};
export const itemsAt=(days:DayPlan[],date:string)=>days.find(d=>d.date===date)?.items??[];

/** A compare-and-set on just the affected days, evaluated inside the personal lock. */
export function move(days:DayPlan[],item:DailyItem,from:string|null,to:string|null,today=workDay()):CalendarChange{
 // The calendar's add sheet and due-date rows may have no source date.
 // Include any existing active placement in both the CAS and its inverse.
 if(!from&&to&&plannedAction(item.action))
  from=days.find(d=>d.date>=today&&d.items.some(x=>sameAction(x,item)))?.date??null;
 if(from===to)throw Error('Same day');
 const dates=[from,to].filter((x):x is string=>x!==null);
 const before=dates.map(date=>({date,items:itemsAt(days,date)}));
 const after=before.map(({date,items})=>{
  if(!realDate(date)||date<today)throw Error('Invalid plan date');
  const found=items.some(x=>sameAction(x,item));
  if(date===from&&!found)throw Error('Original item has changed');
  const next=date===from?items.filter(x=>!sameAction(x,item)):found?items:[...items,item];
  if(!validDay({date,items:next}))throw Error('Invalid action');
  return {date,items:next}
 });
 return {kind:'calendar',item,today,absent:dates.filter(date=>!days.some(x=>x.date===date)),before,after}
}
export function inverse(cmd:CalendarChange):CalendarChange{return {...cmd,restore:!cmd.restore,before:cmd.after,after:cmd.before}}
export function applyMove(days:DayPlan[],cmd:CalendarChange,today=workDay()){
 if(cmd.today!==today||cmd.before.length!==cmd.after.length)throw Error('Work day has changed');
 const next=[...days];
 cmd.before.forEach((day,i)=>{
  const actual=itemsAt(days,day.date),after=cmd.after[i]!;
  if(!realDate(day.date)||day.date<today||!validDay(after)||day.date!==after.date||
    day.items.length!==actual.length||!day.items.every((item,j)=>sameAction(item,actual[j]!)))throw Error('Plan has changed');
  const index=next.findIndex(x=>x.date===day.date);
  if(cmd.restore&&cmd.absent.includes(day.date)&&!after.items.length){if(index>=0)next.splice(index,1);return}
  if(index<0)next.push(after);else next[index]=after
 });
 return next
}
