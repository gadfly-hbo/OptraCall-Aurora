import type {Priority} from '../shared/root-contracts.ts';
import {ensure} from './market-protocol.ts';

export const maxWindow=86_400_000;
export const legacyWindow=7_200_000;
const rank={high:0,normal:1,low:2};
export type Plan=Readonly<{priority:Priority;runMinutes:number;access?:string}>;
export type Schedule=Readonly<{expiresAt:number;plan:Plan}>;
export function validPlan(x:unknown):x is Plan{
 const p=x as Plan;
 return !!p&&Object.keys(p).sort().join(',')===(p.access===undefined?'priority,runMinutes':'access,priority,runMinutes')&&
  (p.access===undefined||typeof p.access==='string'&&/^[A-Za-z0-9_-]{128,8192}$/.test(p.access))&&typeof p.priority==='string'&&
  Object.hasOwn(rank,p.priority)&&[30,60,120,240,480].includes(p.runMinutes);
}
export function validWindow(start:number,end:unknown,plan?:Plan):end is number{
 return Number.isSafeInteger(start)&&start>0&&typeof end==='number'&&Number.isSafeInteger(end)&&
  (plan===undefined?end===start+legacyWindow:validPlan(plan)&&end>start&&end-start<=maxWindow);
}
export function budget(plan?:Plan){return (plan?.runMinutes??30)*60000;}
export function schedule(x:unknown,at:number,priority:Priority):Schedule{
 const value=x as {hours:number;until:number;runMinutes:number};
 ensure(value&&typeof value==='object'&&Object.keys(value).length===2);
 const relative=Object.hasOwn(value,'hours');
 ensure(relative?[2,12,24].includes(value.hours):Object.hasOwn(value,'until'));
 const expiresAt=relative?at+value.hours*3600000:value.until;
 const plan=Object.freeze({priority,runMinutes:value.runMinutes});
 ensure(validWindow(at,expiresAt,plan));
 return {plan,expiresAt};
}
type Order={plan?:Plan;confirmedAt:number;authorizationId:string};
export function compareJobs(a:Order,b:Order){
 return rank[a.plan?.priority??'normal']-rank[b.plan?.priority??'normal']||
  a.confirmedAt-b.confirmedAt||a.authorizationId.localeCompare(b.authorizationId,'en');
}
