import {uuid,record} from './cloud-knowledge.ts';
const v={record,id:uuid,integer:(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>=0,
 instant:(x:unknown)=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x};
export interface ReminderPreference {readAt:string|null;hidden:boolean;snoozedUntil:string|null}
import {validDay,type DayPlan} from './daily.ts';
export interface WorkspacePersonal {days?:DayPlan[];contract:'aurora.personal/1';workspaceId:string;actorId:string;revision:number;pins:string[];notifications:Record<string,ReminderPreference>;recommendation:{collapsed:boolean;hiddenUntil:string|null;hiddenCases?:Record<string,string>};intro:'new'|'skipped'|'seen'}
const nullableTime=(x:unknown)=>x===null||v.instant(x);
export function reminder(x:unknown):x is ReminderPreference{return v.record(x)&&Object.keys(x).length===3&&nullableTime(x.readAt)&&typeof x.hidden==='boolean'&&nullableTime(x.snoozedUntil);}
function recommendation(x:unknown):boolean{return v.record(x)&&Object.keys(x).every(k=>['collapsed','hiddenUntil','hiddenCases'].includes(k))&&typeof x.collapsed==='boolean'&&nullableTime(x.hiddenUntil)&&(x.hiddenCases===undefined||v.record(x.hiddenCases)&&Object.entries(x.hiddenCases).every(([id,at])=>v.id(id)&&v.instant(at)));}
export function validPersonal(x:unknown,w:string,a:string):x is WorkspacePersonal{return v.record(x)&&Object.keys(x).length===('days' in x?9:8)&&(!('days' in x)||Array.isArray(x.days)&&x.days.every(validDay)&&new Set(x.days.map(d=>d.date)).size===x.days.length)&&x.contract==='aurora.personal/1'&&x.workspaceId===w&&x.actorId===a&&v.integer(x.revision)&&Array.isArray(x.pins)&&x.pins.every(v.id)&&new Set(x.pins).size===x.pins.length&&v.record(x.notifications)&&Object.entries(x.notifications).every(([id,p])=>id.length>0&&id.length<1000&&reminder(p))&&recommendation(x.recommendation)&&['new','skipped','seen'].includes(String(x.intro));}

export interface BackupCounts {
 cases:number;tasks:number;goals:number;knowledge:number;versions:number;operations:number;
 drafts:number;contents:number;bytes:number;threads:number;sessions:number;unavailable:number;
 damaged:number;pendingFiles:number;receipts:number;pending:number;pins:number;reminders:number;
}
export interface BackupPreview {
 currentName:string;
 token:string;workspace:{id:string;name:string};createdAt:string;schema:number;
 incoming:BackupCounts;current:BackupCounts;
}
