import {digest} from './assistant-source-key.ts';
import type {DatabaseSync} from 'node:sqlite';
import type {Policy} from '../shared/assistant.ts';
import {outcomeRight,originOf} from './memory-outcomes.ts';
import {createHash} from 'node:crypto';
import {checksum} from './memory-schema.ts';
import {retainedExcerpt,namedDelivery,currentCaseMemory,mayRecall,origins,recalledRecord} from './case-memory.ts';

// The year-only contract cannot encode a second expiry. A unit in a
// metric (e.g. a monthly average) is not itself a deadline.
export function annualScope(quote:string){
 if(!quote.startsWith('今年')||quote.length<=2||quote.length>800)return false;
 if(/[?？\n“”「」『』"]|是否|假如|如果|本次|这次|暂时|他说|她说|对方说|客户说|转述|别人/u.test(quote))return false;
 return !/(?:[上下本这首末]|[一二三四五六七八九十两0-9]+)(?:月|季|周|天|日|个月|星期)/u.test(quote)&&
  !/截至|截止|到期|为止|有效期|期间|期内|阶段内|结束|完成前|试点期|试行期|[上下前后]半年|(?:仅|只)(?:在|到|限)[^，。！？]{1,32}内/u.test(quote);
}

type Scope={population:string;measure:string;baseline:string;window:string};
type Comparison=Scope&{observation:string;position:'support'|'counter'|'unknown'};
export function summarizeEvidence(scope:Scope,evidence:Comparison[]){
  const groups=new Map<string,Set<string>>();
  const unmatched=new Set<string>();
  for(const e of evidence){
   if(e.population!==scope.population||e.measure!==scope.measure||e.window!==scope.window||e.baseline!==scope.baseline){
    unmatched.add(e.observation);continue;
   }
   const group=groups.get(e.observation)??new Set<string>();
   group.add(e.position);
   groups.set(e.observation,group);
  }
  let supports=0,counters=0,conflict=false;
  for(const positions of groups.values()){
   if(positions.size>1)conflict=true;
   else if(positions.has('support'))supports++;
   else if(positions.has('counter'))counters++;
  }
  return {supports,counters,unmatched:unmatched.size,state:conflict||supports&&counters?'contested':supports||counters?'partial':'waiting'};
 }

function observation(w:string,actor:string,content:string){
 return checksum(w,actor,'observation',content.normalize('NFKC').replace(/\s+/gu,''));
}
function progress(db:DatabaseSync,w:string,actor:string,p:Policy,parent:string,exclude:readonly string[]){
 const [,,id,revision]=parent.split(':');
 const findings=new Map<string,{state:string;coverage:string;finding:string;source:string}>();
 const scopes=new Map<string,Scope>(),items:Comparison[]=[];
 const evidence=new Map<string,{source:string;quote:string;position:string;effective:string|undefined;known:string|undefined;recorded:string|undefined}[]>();
 const rows=db.prepare("SELECT id,version FROM memory_links WHERE workspace_id=? AND actor_id=? AND target=? AND revision=? AND relation='answer'").all(w,actor,id!,revision!);
 for(const row of rows){
  const hit=readInsights(db,w,actor,p,'','',exclude,'memory:insight:'+row.id+':'+row.version,true)[0];
  if(!hit)continue;
  const value=JSON.parse(hit.text);
  if(value.kind==='finding'||value.kind==='hypothesis'){
   const source=original(db,w,actor,p,value.source,exclude);
   const part={...(source?{effective:source.fact_at,known:source.recorded_at,recorded:hit.recorded}:{}),state:value.kind==='finding'?'partial':'hypothesis',coverage:value.condition,
    finding:value.quote,source:value.source,...(value.ownerCorrection?{ownerCorrection:value.ownerCorrection}:{})};
   findings.set(JSON.stringify({...part,recorded:undefined}),part);
  }
  const e=value.comparison as Comparison|undefined;
  if(!e)continue;
  const {population,measure,baseline,window}=e;
  const scope={population,measure,baseline,window};
  const scopeId=JSON.stringify(scope);
  scopes.set(scopeId,scope);
  const record=original(db,w,actor,p,value.source,exclude);
  if(record){
   const parts=evidence.get(scopeId)??[];
   parts.push({source:value.source,quote:value.quote,position:e.position,effective:record.fact_at,
    known:record.recorded_at,recorded:hit.recorded,...(value.ownerCorrection?{ownerCorrection:value.ownerCorrection}:{})});
   evidence.set(scopeId,parts);
  }
  // Links may have been learned after the comparison was recorded.
  // Ambiguous or cyclic lineage cannot supply independent corroboration.
  let source=value.source;
  const seen=new Set<string>();
  while(!seen.has(source)){
   seen.add(source);
   const parents=origins(db,w,actor,source);
   if(!parents.length){
    if(source===value.source)items.push(e);
    else{
     const root=original(db,w,actor,p,source,exclude);
     if(root)items.push({...e,observation:observation(w,actor,root.content)});
    }
    break;
   }
   if(parents.length!==1)break;
   source=parents[0]!;
  }
 }
 return [...findings.values(),...[...scopes.values()].map(scope=>({...scope,...summarizeEvidence(scope,items),evidence:evidence.get(JSON.stringify(scope))}))];
}
const names={choice:'本案决定，不推断长期偏好',finding:'已核实的局部结果',alternative:'当时未选方案与原因',agreement:'本人年度约定',observation:'个案观察',method:'方法线索',question:'待核问题',hypothesis:'待验证假设',counter:'待核反例',support:'待核支持'};
export type Kind=keyof typeof names;
type Span={field:'content'|'detail';start:number;length:number};
type Inference={origins?:string[];method:string;boundary:string;counter?:string;revisit?:string;bases:string[]};
export type Insight={attachment?:{content:string;key:string;limit:string};commission?:string;handoff?:string[];review?:true;retells?:string;revises?:string;statement?:{caseId:string;quote:string};inference?:Inference;comparison?:Comparison;agreement?:{quote:string;year:number};delivery?:{quote:string;condition:string;hash:string};source:string;kind:Kind;excerpt:Span;condition?:Span;turn:string;target?:string;qualification?:string;changedBy?:string};
export type Change={relearn?:"allow"|"case";key:string;action:'stop'|'correct'|'archive'|'restore'|'delete';qualification:string};
export type Learning={risks?:Map<string,string>;epoch:number;items:Map<string,Insight>;changes:Map<string,Change>};
type Row={kind?:string;fact_at?:string;recorded_at?:string;content:string;detail:string;name:string;case_id:string};
export function sourceKey(key:string,caseId:string){
 return key.startsWith('record:')&&caseId?'memory:'+caseId+':'+key.slice(7):key;
}
function original(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,exclude:readonly string[],retained=false){
 if(!/^memory:[a-f0-9-]{36}:[a-f0-9-]{36}:[1-9]\d*$/u.test(source)||
    !(currentCaseMemory(db,w,actor,p,source,exclude)||retained&&retainedExcerpt(db,w,actor,p,source,exclude)))return;
 const [,id,ref,v]=source.split(':');
 return db.prepare(`SELECT r.content,r.detail,r.case_id,c.name,t.kind,r.fact_at,r.recorded_at FROM case_record_versions r
  JOIN case_records t ON t.id=r.record_id AND t.workspace_id=r.workspace_id
  JOIN cases c ON c.workspace_id=r.workspace_id AND c.id=r.case_id
  WHERE r.workspace_id=? AND r.actor_id=? AND r.case_id=? AND r.record_id=? AND r.version=?`)
  .get(w,actor,id!,ref!,v!) as Row|undefined;
}
function span(row:Row,text:string){
 if(!text?.trim()||text.length>800)return;
 for(const field of ['content','detail'] as const){
  const start=row[field].indexOf(text);
  if(start!==-1)return {field,start,length:text.length};
 }
}
// Only the typed pointer to an independently retained, actor-owned original
// survives the turn. Inferences are labelled separately by the authorized tool.
export function selectInsight(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,kind:string,
 quote:string,condition:string,exclude:readonly string[],body?:string,pending=false){
 if(!Object.hasOwn(names,kind)||kind==='agreement'||kind==='alternative'&&!condition.trim())return;
 if(source.startsWith('memory:outcome:')){
  if(kind==='choice'||kind==='finding'&&(pending||source.includes(':supplement:')||!condition.trim()))return;
  const o=outcomeRight(db,w,actor,p,source,exclude,pending);
  if(!o||!body||(o.hash?createHash('sha256').update(body).digest('hex')!==o.hash:o.text!==body))return;
  const row={name:o.name,content:body,detail:'',case_id:''};
  const excerpt=span(row,quote),limit=span(row,condition);
  if(!excerpt||condition&&!limit)return;
  return {source,kind:kind as Kind,excerpt,...(limit?{condition:limit}:{}),
   ...(o.hash?{delivery:{quote,condition,hash:o.hash}}:{})};
 }
 const row=original(db,w,actor,p,source,exclude);
 if(!row||row.detail.includes('依据 · '))return;
 if(kind==='choice'&&(row.kind!=='decision'||quote!==row.content||condition!==row.detail))return;
 if(kind==='finding'&&(row.kind!=='feedback'||!condition.trim()))return;
 // Fully read originals can anchor a method by exact version and range.
 // This does not expand the excerpt limit or persist a copy of the body.
 const excerpt=kind==='method'&&quote===body&&body===row.content&&body.length>800
  ?{field:'content' as const,start:0,length:body.length}:span(row,quote);
 if(excerpt&&(kind==='support'||kind==='counter')&&condition.trim().startsWith('{')){
  try{
   const {population,measure,baseline,window}=JSON.parse(condition);
   if(![population,measure,baseline,window].every(s=>typeof s==='string'&&s.trim()===s&&s.length<=100&&span(row,s)))return;
   const comparison:Comparison={population,measure,baseline,window,observation:observation(w,actor,row.content),position:kind};
   return {source,kind,excerpt,comparison} as Omit<Insight,'turn'>;
  }catch{return}
 }
 const limit=span(row,condition);
 if(!excerpt||condition&&!limit)return;
 return {source,kind:kind as Kind,excerpt,...(limit?{condition:limit}:{})};
}
// A first-person statement is tied to the originating Case. It never
// changes an existing decision record, an approval or an external status.
export function statementCase(db:DatabaseSync,w:string,actor:string,p:Policy,note:Insight,exclude:readonly string[]){
 const id=note.statement?.caseId;
 if(!id||!mayRecall(p)||!p.grant?.memory||
    ['case:'+id,'focus:'+id,note.source].some(k=>exclude.includes(k)||p.limits[k]||p.grant?.excluded?.includes(k)))return;
 const row=db.prepare('SELECT name FROM cases WHERE workspace_id=? AND creator_id=? AND id=?').get(w,actor,id);
 return row?{name:String(row.name),case_id:id,content:note.statement!.quote,detail:'本人原话，仅代表当时情境'}:undefined;
}
// A conflicting reference from the same series rules out automatic
// attribution. An overlap is only a discovery cue, never proof of identity.
export function conflictingReferences(left:string,right:string,focus:string,selected?:string){
 function references(text:string){
  const groups=new Map<string,Set<string>>();
  for(const [id,series] of text.toLowerCase().matchAll(/(?<![a-z0-9])([a-z]{2,}[-_]?)\d{2,}(?![a-z0-9])/gu)){
   const ids=groups.get(series!)??new Set<string>();
   ids.add(id);groups.set(series!,ids);
  }
  return groups;
 }
 // An explicit subject overrides incidental references elsewhere in its source.
 const targets=references(right);
 for(const [series,ids] of references(focus))targets.set(series,ids);
 const selection=selected===undefined?undefined:references(selected);
 for(const [series,ids] of references(left)){
  const goal=targets.get(series);
  if(!goal)continue;
  if(![...ids].some(id=>goal.has(id)))return true;
  if(!selection)continue;
  const chosen=selection.get(series)??ids;
  if(goal.size!==1||chosen.size!==1||![...chosen].every(id=>goal.has(id)))return true;
 }
 return false;
}
type Hit={recorded?:string;reusable?:boolean;stopped?:boolean;key:string;title:string;text:string;link:string;score:number;priority:boolean};
export function readInsights(db:DatabaseSync,w:string,actor:string,p:Policy,query:string,conversation:string,
 exclude:readonly string[],exact?:string,parentOnly=false,subject?:{kind:string;quote:string},limit=6,ownerList:false|'active'|'all'=false,results=false,poolOffset?:number):Hit[]{
 if(!mayRecall(p))return [];
 const rows=db.prepare(`SELECT v.id,v.version,v.data,v.recorded FROM memory_versions v
  WHERE v.workspace_id=? AND v.actor_id=? AND json_type(v.data,'$.insight')='object'
  AND (json_extract(v.data,'$.blocked') IS NULL OR (?=1 AND json_extract(v.data,'$.blocked')='stop')) AND NOT EXISTS (SELECT 1 FROM memory_versions n
  WHERE n.workspace_id=v.workspace_id AND n.actor_id=v.actor_id AND n.id=v.id AND n.version>v.version)
  AND NOT EXISTS (SELECT 1 FROM assistant_turns t WHERE t.conversation=? AND t.operation_id=json_extract(v.data,'$.insight.turn'))`+
  (exact?' AND v.id=?':'')+' ORDER BY v.recorded DESC,v.rowid DESC').iterate(w,actor,Number(ownerList==='all'),conversation,...(exact?[exact.split(':')[2]??'']:[]));
 const terms=new Set([...query.toLowerCase().matchAll(/(?=(\p{Script=Han}{2}))|[a-z0-9]{2,}/gu)].map(m=>m[1]??m[0]));
 const found:Hit[]=[];
 for(const row of rows){
  const key='memory:insight:'+row.id+':'+row.version;
  const data=JSON.parse(String(row.data)),note:Insight=data.insight;
  // Discovery is scoped separately from exact reads and the owner's management list.
  if(poolOffset!==undefined&&(!p.grant?.memory||data.archived||note.agreement||note.statement||note.kind==='choice'))continue;
  if(data.blocked&&!restorable(db,w,actor,p,key,exclude))continue;
  if(exact&&exact!==key||!exact&&data.archived||exclude.includes(key)||p.limits[key]||p.grant?.excluded?.includes(key))continue;
  if(parentOnly&&data.archived)continue;
  if(!attachmentValid(db,w,actor,p,note,exclude))continue;
  if(note.inference&&(!p.grant?.memory||note.inference.bases.some(k=>!currentCaseMemory(db,w,actor,p,k,exclude))))continue;
  if(note.revises&&(!p.grant?.memory||!currentCaseMemory(db,w,actor,p,note.revises,exclude)))continue;
  const checkParent=note.target&&(!parentOnly||note.kind==='hypothesis');
  const parent=checkParent?readInsights(db,w,actor,p,'','',exclude,note.target!,true)[0]:undefined;
  if(checkParent&&!parent)continue;
  const o=outcomeRight(db,w,actor,p,note.source,exclude);
  const owner=note.agreement;
  if(owner&&(!p.grant?.memory||owner.year!==new Date().getFullYear()||ownerList!=='all'&&!annualScope(owner.quote)))continue;
  const source=note.statement?statementCase(db,w,actor,p,note,exclude):owner?{name:'本人约定',content:owner.quote,detail:'',case_id:''}:o?{name:o.name,content:o.text,detail:'',case_id:''}:original(db,w,actor,p,note.source,exclude,true);
  if(o?.hash!==note.delivery?.hash)continue;
  if(!source)continue;
  const take=(s:Span)=>source[s.field].slice(s.start,s.start+s.length);
  const quote=note.delivery?.quote??take(note.excerpt),condition=note.delivery?.condition??(note.condition?take(note.condition):'');
  if(subject){
   if(note.kind===subject.kind&&quote===subject.quote)found.push({key,title:'',text:'',link:'',score:0,priority:false});
   if(found.length===2)break;
   continue;
  }
  // Only an authorized original may extend the match beyond a quoted
  // question. A title, earlier answer or derived method is not evidence
  // that a new result concerns the same business object.
  const subjectRecord=results&&(note.kind==='question'||note.kind==='hypothesis')&&
   !note.statement&&!note.attachment&&!o?recalledRecord(db,w,actor,p,note.source,exclude):undefined;
  const originalData=subjectRecord?JSON.parse(subjectRecord.text):undefined;
  const method=note.inference;
  const hay=results?[quote,condition,originalData?.observation,originalData?.context,
   method?.method,method?.boundary,method?.counter,method?.revisit,note.qualification].join(' ').toLowerCase():
   ([note.inference?.method,note.inference?.boundary,note.inference?.counter,note.inference?.revisit].join(' ')+' '+source.name+' '+quote+' '+condition+' '+(note.qualification??'')+' '+(parent?.title??'')).toLowerCase();
  const priority=!!note.revises||!!note.statement||!!note.qualification||note.kind==='counter'||!!note.inference?.counter&&[...terms].some(t=>note.inference!.counter!.toLowerCase().includes(t));
  const score=[...terms].filter(t=>hay.includes(t)).length;
  if(poolOffset!==undefined){
   if(poolOffset>0){poolOffset--;continue;}
  }else if(!ownerList&&!exact&&!score)continue;
  if(results&&!method&&conflictingReferences(query,hay,quote+' '+condition))continue;
  if(results&&score===1&&![...terms].some(t=>quote.toLowerCase().includes(t)||t.length>=3&&hay.includes(t)))continue;
  found.push({key,recorded:String(row.recorded),reusable:note.kind==='method'||note.kind==='agreement',...(data.blocked?{stopped:true}:{}),priority,title:names[note.kind]+' · '+source.name,text:JSON.stringify({original:originalData,comparison:parentOnly?note.comparison:note.comparison&&{...note.comparison,observation:undefined},progress:!parentOnly&&['question','hypothesis'].includes(note.kind)?progress(db,w,actor,p,key,exclude):undefined,year:owner?.year,statedAt:note.statement?row.recorded:undefined,kind:note.kind,quote,condition,
   revises:note.revises,retells:note.retells,caseOnly:note.kind==='choice'?source.case_id:undefined,inference:note.inference,source:note.source,detail:source.detail,ownerCorrection:note.qualification,target:note.target,review:o?.review?.decision==='supplement'?'supplement':undefined}),link:owner?'/':o?'/tasks/'+o.origin.taskId:'/cases/'+source.case_id,score});
  if(poolOffset!==undefined&&found.length===limit)break;
 }
 if(poolOffset!==undefined)return found;
 // Active corrections and counterexamples retain a place regardless
 // of age. Other matches stay in Core, accessible by a narrower query.
 return found.sort((a,b)=>(results?b.score-a.score:0)||Number(b.priority)-Number(a.priority)||Number(!!b.reusable)-Number(!!a.reusable)||b.score-a.score).slice(0,limit);
}
// An explicit owner instruction can restore a stopped item, but never
// supplies authority to retrieve its old text or revive withdrawn evidence.
export function restorable(db:DatabaseSync,w:string,actor:string,p:Policy,key:string,exclude:readonly string[]){
 if(!mayRecall(p)||exclude.includes(key)||p.limits[key]||p.grant?.excluded?.includes(key))return false;
 const [,,id,v]=key.split(':');
 if(!id||!v)return false;
 const row=db.prepare('SELECT data,version FROM memory_versions WHERE workspace_id=? AND actor_id=? AND id=? ORDER BY version DESC LIMIT 1').get(w,actor,id);
 if(!row||String(row.version)!==v)return false;
 const data=JSON.parse(String(row.data)),note:Insight|undefined=data.insight;
 if(!note||data.blocked!=='stop'&&!data.archived||data.blocked&&data.blocked!=='stop')return false;
 if(note.inference&&(!p.grant?.memory||note.inference.bases.some(k=>!currentCaseMemory(db,w,actor,p,k,exclude))))return false;
 if(note.revises&&(!p.grant?.memory||!currentCaseMemory(db,w,actor,p,note.revises,exclude)))return false;
 if(note.target&&!currentCaseMemory(db,w,actor,p,note.target,exclude))return false;
 if(!attachmentValid(db,w,actor,p,note,exclude))return false;
 if(note.statement)return !!statementCase(db,w,actor,p,note,exclude);
 return note.agreement?!!p.grant?.memory&&note.agreement.year===new Date().getFullYear()&&annualScope(note.agreement.quote):
  currentCaseMemory(db,w,actor,p,note.source,exclude);
}

// Derive only from a current authorized original, never a title, task or
// assistant paraphrase. Retain this opaque marker only for a requested block.
export function bodyMarker(db:DatabaseSync,w:string,actor:string,p:Policy,source:string,exclude:readonly string[]){
 const o=outcomeRight(db,w,actor,p,source,exclude);
 if(o)return checksum(w,actor,'outcome-body',o.hash??createHash('sha256').update(o.text).digest('hex'));
 const r=original(db,w,actor,p,source,exclude);
 return r?checksum(w,actor,'case-body',r.kind,r.content,r.detail):undefined;
}
export function marker(w:string,actor:string,source:string){
 const origin=originOf(source);
 if(origin)return checksum(w,actor,'derived',source);
 const [,id,record,version]=source.split(':');
 if(source.startsWith('owner:'))return checksum(w,actor,source);
 return checksum(w,actor,'record',id,record,Number(version));
}

function attachmentValid(db:DatabaseSync,w:string,actor:string,p:Policy,note:Insight,exclude:readonly string[]){
 const a=note.attachment;
 if(!a)return true;
 if([a.key,a.limit].some(k=>exclude.includes(k)||p.limits[k]||p.grant?.excluded?.includes(k)))return false;
 const current=namedDelivery(db,w,actor,p,note.source,exclude);
 return !!current&&digest(current)===a.content;
}
