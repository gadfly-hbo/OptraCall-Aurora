import type {Policy} from '../shared/assistant.ts';
import type {Outcome} from '../shared/knowledge-contracts.ts';
import {outcomeKey} from '../shared/knowledge-impact.ts';
import {uuid} from '../shared/cloud-knowledge.ts';

// A saved text and dismissal of the offer are independent facts. This is an
// owner-local historical read, not permission for a model, sharing or adoption.
export function savedExperience(policy:Policy,origin:Outcome,valid:(o:Outcome)=>boolean){
 if(!origin||!uuid(origin.taskId)||!uuid(origin.record)||!Number.isSafeInteger(origin.version)||origin.version<1||
    (origin.kind!=='self'&&origin.kind!=='delivery'))return;
 const {kind,taskId,record,version}=origin;
 const exact={kind,taskId,record,version};
 const saved=policy.experiences?.[outcomeKey(exact)];
 if(!saved||typeof saved.text!=='string'||typeof saved.ignored!=='boolean'||!valid(exact))return;
 return {origin:exact,text:saved.text,ignored:saved.ignored};
}

export const lessonFields=['name','conditions','sample','observation','hypothesis','unknown','counter','advice'] as const;
export type LessonOrigin={id:string;version:number;title:string;bodyDigest?:string;start?:number;end?:number;incomplete?:boolean}&(
 {taskId:string;caseId?:never}|{caseId:string;taskId?:never}
);
export type Lesson=Record<typeof lessonFields[number],string>&{
 id:string;version:number;sources:LessonOrigin[];agreementYear?:number;
 at:string;retired:boolean;archived:boolean;change:string;
};

// Receipts are keyed by operation, not ordered by revision. A broken chain
// cannot be used as current or let the same source become a new lesson.
export function indexLessons(rows:Lesson[]){
 const groups=new Map<string,Lesson[]>();
 const sourceIds=new Set<string>();
 for(const row of rows){
  const versions=groups.get(row.id);
  if(versions)versions.push(row);
  else groups.set(row.id,[row]);
  if(Array.isArray(row.sources))for(const source of row.sources)if(uuid(source?.id))sourceIds.add(source.id);
 }
 const latest:Lesson[]=[];
 for(const [id,versions] of groups){
  versions.sort((a,b)=>a.version-b.version);
  if(!uuid(id)||versions.some((v,i)=>v.version!==i+1||
   typeof v.retired!=='boolean'||typeof v.archived!=='boolean'||typeof v.change!=='string'||
   !lessonFields.every(f=>typeof v[f]==='string')||!Array.isArray(v.sources)||
   (v.agreementYear===undefined?!v.sources.length:!Number.isSafeInteger(v.agreementYear)||v.sources.length!==0)||
   v.sources.some(s=>!uuid(s?.id)||!(uuid(s.taskId)&&s.caseId===undefined||uuid(s.caseId)&&s.taskId===undefined)||!Number.isSafeInteger(s.version)||s.version<1))){
   groups.delete(id);
   continue;
  }
  latest.push(versions[versions.length-1]!);
 }
 return {groups,latest,sourceIds,history:rows.filter(x=>groups.has(x.id))};
}
