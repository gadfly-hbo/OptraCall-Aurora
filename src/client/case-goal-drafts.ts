import {canonicalJson} from '../shared/canonical-json.ts';
import {managementValidation as v} from './management-api.ts';
export interface CaseGoalOrigin {goalId:string;version:number}
export type RootFormMode='create'|'edit'|'correct'|'close'|'reopen';
export type PendingSave={kind:'case'|'project';mode:RootFormMode;subjectId:string;operationId:string;draftName:string|null;goalOrigin?:CaseGoalOrigin};
type ReadStorage=Pick<Storage,'length'|'key'|'getItem'>;
export function parseCaseGoalChoice(value:string):CaseGoalOrigin|null{if(value==='')return null;const [goalId,n,...extra]=value.split(':'),version=Number(n);if(extra.length||!v.id(goalId)||!n||!/^\d+$/u.test(n)||!Number.isSafeInteger(version)||version<1)throw Error('Original accurate Goal choice unreadable');return {goalId,version};}
/** Discover original operations only, without reads of business data or retries. */
export function readPendingSaves(workspaceId:string,storage:ReadStorage=localStorage):{pending:PendingSave[];unavailable:boolean}{
 const found=new Map<string,PendingSave>(),originals=new Map<string,string>(),conflicted=new Set<string>();let unavailable=false;
 const uuid='[0-9a-f-]{36}',pattern=new RegExp(`^aurora\\.draft\\.${workspaceId}\\.(case|project)\\.(create|edit|correct|close|reopen)\\.(${uuid}|new)(?:\\.goal\\.(${uuid})\\.v([1-9][0-9]*))?(?:\\.pending(?:\\.(${uuid}))?)?$`,'u');
 try{for(let i=0;i<storage.length;i++){const key=storage.key(i),match=key&&pattern.exec(key);if(!match)continue;try{const value:unknown=JSON.parse(storage.getItem(key!)??'null');if(!v.record(value)||value.pending===null||value.pending===undefined)continue;const pending=value.pending,kind=match[1] as PendingSave['kind'],mode=match[2] as RootFormMode,subjectId=match[3]!,goalOrigin=match[4]?{goalId:match[4],version:Number(match[5])}:undefined,path=`/api/${kind==='case'?'cases':'projects'}${mode==='create'?'':`/${subjectId}/${mode==='correct'||mode==='edit'?'update':mode}`}`;
 if(!v.record(pending)||pending.path!==path||!v.record(pending.payload)||pending.payload.workspaceId!==workspaceId||!v.id(pending.payload.operationId)||match[6]&&match[6]!==pending.payload.operationId||mode==='create'&&kind==='project'&&pending.payload.caseId!==subjectId||goalOrigin&&(kind!=='case'||mode!=='create'||subjectId!=='new'||!v.id(goalOrigin.goalId)||!Number.isSafeInteger(goalOrigin.version)))throw Error('Original pending scope mismatch');
 if(pending.payload.mainGoal!==undefined&&pending.payload.mainGoal!==null){const g=pending.payload.mainGoal;if(!v.record(g)||Object.keys(g).some(k=>!['goalId','version'].includes(k))||!v.id(g.goalId)||!v.integer(g.version)||g.version<1)throw Error('Original main Goal mismatch');}
 const op=pending.payload.operationId,signature=canonicalJson({pending,kind,mode,subjectId,goalOrigin:goalOrigin??null});if(conflicted.has(op)||originals.has(op)&&originals.get(op)!==signature){conflicted.add(op);found.delete(op);throw Error('Conflicting original Case operation copies');}originals.set(op,signature);found.set(op,{kind,mode,subjectId,operationId:op,draftName:v.str(pending.payload.name)?pending.payload.name:null,...(goalOrigin?{goalOrigin}:{})});
 }catch{unavailable=true;}}}catch{unavailable=true;}
 return {pending:[...found.values()],unavailable};
}
