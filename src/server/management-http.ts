import type {WorkspaceSearchQuery,WorkspaceRenameInput} from '../shared/workspace-hub-contracts.ts';
import type {CaseMaterialInput} from '../shared/case-material-contracts.ts';
import type {MaterialRef,MaterialRange,MaterialQuery} from '../shared/material-contracts.ts';
import type {GoalConfirm,GoalManage,GoalDirectoryQuery} from '../shared/goal-management-contracts.ts';
import {parseStrictJson} from './json-input.ts';
import {ContentError} from './content-errors.ts';
import type {KnowledgeWriteInput,KnowledgeQuery} from '../shared/knowledge-contracts.ts';
import type {SelfCompletionInput} from '../shared/self-completion-contracts.ts';
import type {StrategyWrite,CaseReferenceInput,TaskStrategyInput} from '../shared/case-strategy-contracts.ts';
import type {GoalLinkInput} from '../shared/goal-contracts.ts';
import type {CasePlanningInput} from '../shared/case-planning-contracts.ts';
import type { BriefDraftInput,BriefSaveInput } from '../shared/brief-contracts.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { WorkspaceInfo } from '../shared/contracts.ts';
import type { LocalActor, CreateCaseInput, CreateProjectInput, EditRootInput, CloseRootInput, LifecycleInput, CaseStatusInput } from '../shared/root-contracts.ts';
import type { ManagementDirectory, ManagementDetail } from '../shared/management-contracts.ts';
import type { CaseRecordCommand } from '../shared/case-record-contracts.ts';
import type { ProjectRecordCommand } from '../shared/project-record-contracts.ts';
import type { TaskCaseInput,TaskUpdateInput,TaskLifecycleInput,TaskOrganizeInput,TaskDirectory } from '../shared/task-contracts.ts';
import type { CreateTaskInput } from '../shared/root-contracts.ts';
import { RootCommandError } from './root-commands.ts';
import type { RootCommands } from './root-commands.ts';

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(JSON.stringify(body));
}
class RequestError extends Error {
  status: number; code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}
async function body(request: IncomingMessage,maxBytes=128*1024,strict=false): Promise<Record<string, unknown>> {
  if (request.headers.origin !== `http://${request.headers.host}` || request.headers['x-aurora-request'] !== '1'
    || (request.headers['sec-fetch-site'] !== undefined && request.headers['sec-fetch-site'] !== 'same-origin')) throw new RequestError(403, 'INVALID_ORIGIN');
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/iu.test(request.headers['content-type'] ?? '')) throw new RequestError(415, 'INVALID_MEDIA_TYPE');
  const chunks: Buffer[] = []; let length = 0;
  if (Number(request.headers['content-length']) > maxBytes) throw new RequestError(413, 'BODY_TOO_LARGE');
  for await (const chunk of request) {
    length += (chunk as Buffer).length;
    if (length > maxBytes) throw new RequestError(413, 'BODY_TOO_LARGE');
    chunks.push(chunk as Buffer);
  }
  try {
    const bytes=Buffer.concat(chunks),value:unknown=strict?parseStrictJson(bytes):JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch { throw new RequestError(400, 'INVALID_INPUT'); }
}

// The independent UI keeps its existing routes. Never hand a route the Host's root object.
export function managementAccess(root:RootCommands){
  function pick<T,K extends keyof T>(source:T,...keys:K[]):Pick<T,K>{
    const methods={} as Pick<T,K>;
    for(const key of keys)methods[key]=source[key];
    return Object.freeze(methods);
  }
  return Object.freeze({
    ...pick(root,'closeRoot','closures','createCase','createProject','createTaskWithMaterials','decisionMap','events','get','list','mailbox','operationResult','reopenRoot','setCaseStatus','update','workspaceHub','workspaceSearch'),
    briefs:pick(root.briefs,'agreementUsage','caseAgreementUsage','history','saveMaterialDraft','saveMaterialVersion','version','view'),
    caseMaterials:pick(root.caseMaterials,'view','write'),
    casePlanning:pick(root.casePlanning,'history','view','writeWithMaterials'),
    caseRecords:pick(root.caseRecords,'history','view','writeWithMaterials'),
    goals:pick(root.goals,'caseView','confirm','detail','directory','history','link','list','manage','nameMatches','record','records','version'),
    knowledge:{...pick(root.knowledge,'confirm','directory','get','history','nameMatches','original','search','version'),
      management:pick(root.knowledge.management,'view')},
    localSettings:pick(root.localSettings,'read','save'),
    materials:pick(root.materials,'directory','read','usage','versions'),
    projectRecords:pick(root.projectRecords,'history','view','write'),
    selfCompletions:pick(root.selfCompletions,'caseFacts','view','write'),
    strategies:pick(root.strategies,'assign','forTask','goal','history','reference','view','write'),
    tasks:pick(root.tasks,'associate','detail','history','organize','restore','terminate','update'),
    workspaceSettings:pick(root.workspaceSettings,'read','rename'),
  });
}

export async function handleManagementRequest(request: IncomingMessage, response: ServerResponse, context: {
  commands: ReturnType<typeof managementAccess>; workspace: WorkspaceInfo; actor: LocalActor;
}): Promise<boolean> {
  const pathname = request.url?.split('?', 1)[0] ?? '';
  const localSettings=pathname==='/api/workspace/local-settings';
  const workspaceMatch=localSettings||pathname==='/api/workspace/preferences'||pathname==='/api/workspace/rename'||pathname==='/api/workspace/search'||pathname==='/api/workspace/hub';
  const materialsMatch=pathname==='/api/materials'||pathname==='/api/materials/source'||pathname==='/api/materials/versions'||pathname==='/api/materials/usage';
  const knowledgeMatch=/^\/api\/knowledge(?:\/([0-9a-f-]{36})(?:\/(confirm|versions)(?:\/([1-9][0-9]*)(?:\/originals\/([0-9a-f-]{36}))?)?)?)?$/u.exec(pathname);
  const knowledgeNameMatch=pathname==='/api/knowledge/name-check',knowledgeSearchMatch=pathname==='/api/knowledge/search';
  const match = /^\/api\/(cases|projects)(?:\/([0-9a-f-]{36})(?:\/(update|status|close|reopen))?)?$/u.exec(pathname);
  const caseMaterialsMatch=/^\/api\/cases\/([0-9a-f-]{36})\/materials$/u.exec(pathname);
  const planningMatch=/^\/api\/cases\/([0-9a-f-]{36})\/planning(?:\/([0-9a-f-]{36}))?$/u.exec(pathname);
  const selfMatch=/^\/api\/(tasks|cases)\/([0-9a-f-]{36})\/self-completions$/u.exec(pathname);
  const strategyMatch=/^\/api\/cases\/([0-9a-f-]{36})\/(gsa|strategies|task-references)(?:\/([0-9a-f-]{36}))?$/u.exec(pathname);
  const goalGSAMatch=/^\/api\/goals\/([0-9a-f-]{36})\/gsa\/([1-9][0-9]*)$/u.exec(pathname);
  const taskStrategyMatch=/^\/api\/tasks\/([0-9a-f-]{36})\/strategy$/u.exec(pathname);
  const goalManagementMatch=/^\/api\/goals\/([0-9a-f-]{36})\/(detail|manage|records)(?:\/([0-9a-f-]{36}))?$/u.exec(pathname);
  const goalMatch=/^\/api\/goals(?:\/([0-9a-f-]{36})(?:\/versions\/([1-9][0-9]*))?)?$/u.exec(pathname);
  const caseGoalMatch=/^\/api\/cases\/([0-9a-f-]{36})\/goal$/u.exec(pathname);
  const operationMatch = /^\/api\/operations\/([0-9a-f-]{36})$/u.exec(pathname);
  const recordMatch = /^\/api\/cases\/([0-9a-f-]{36})\/records(?:\/([0-9a-f-]{36}))?$/u.exec(pathname);
  const projectRecordMatch = /^\/api\/projects\/([0-9a-f-]{36})\/records(?:\/([0-9a-f-]{36}))?$/u.exec(pathname);
  const caseUsageMatch=/^\/api\/cases\/([0-9a-f-]{36})\/brief-uses$/u.exec(pathname);
  const briefUsageMatch=/^\/api\/projects\/([0-9a-f-]{36})\/brief-uses$/u.exec(pathname);
  const briefMatch=/^\/api\/tasks\/([0-9a-f-]{36})\/brief(?:\/(draft|save|versions)(?:\/([1-9][0-9]*))?)?$/u.exec(pathname);
  const taskMatch = /^\/api\/tasks(?:\/([0-9a-f-]{36})(?:\/(update|organize|associate|terminate|restore|history))?)?$/u.exec(pathname);
  if (!workspaceMatch && !caseMaterialsMatch && !materialsMatch && !goalManagementMatch && pathname!=='/api/goals/directory' && pathname!=='/api/goals/name-check' && !knowledgeMatch && !knowledgeNameMatch && !knowledgeSearchMatch && !selfMatch && !goalGSAMatch && !strategyMatch && !taskStrategyMatch && !goalMatch && !caseGoalMatch && !caseUsageMatch && !planningMatch && !match && !operationMatch && !recordMatch && !projectRecordMatch && !taskMatch && !briefMatch && !briefUsageMatch && pathname !== '/api/management' && pathname !== '/api/mail' && pathname !== '/api/decision-map') return false;
  const { commands: c, workspace, actor } = context;
  try {
    if(localSettings){
      if(new URLSearchParams(request.url?.split('?')[1]).size)throw new RequestError(400,'INVALID_INPUT');
      if(request.method==='GET')json(response,200,c.localSettings.read(workspace.id));
      else if(request.method==='POST')json(response,200,c.localSettings.save(await body(request,16384,true) as unknown as import('../shared/local-settings.ts').SaveSettings));
      else throw new RequestError(405,'METHOD_NOT_ALLOWED');
      return true;
    }
    if(pathname==='/api/workspace/hub'){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');if(new URLSearchParams(request.url?.split('?')[1]).size)throw new RequestError(400,'INVALID_INPUT');json(response,200,c.workspaceHub(workspace.id));return true;}
    if(pathname==='/api/workspace/search'){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');const q=new URLSearchParams(request.url?.split('?')[1]);if(new Set(q.keys()).size!==q.size||[...q.keys()].some(k=>!['q','type','body','history','offset','limit'].includes(k)))throw new RequestError(400,'INVALID_INPUT');const value:Record<string,unknown>=Object.fromEntries(q);for(const k of ['body','history'])if(q.has(k)){if(!['0','1'].includes(q.get(k)!))throw new RequestError(400,'INVALID_INPUT');value[k]=q.get(k)==='1';}for(const k of ['offset','limit'])if(q.has(k)){if(!/^(0|[1-9][0-9]*)$/u.test(q.get(k)!))throw new RequestError(400,'INVALID_INPUT');value[k]=Number(q.get(k));}json(response,200,c.workspaceSearch(workspace.id,value as Partial<WorkspaceSearchQuery>));return true;}
    if(workspaceMatch){if(new URLSearchParams(request.url?.split('?')[1]).size)throw new RequestError(400,'INVALID_INPUT');if(pathname==='/api/workspace/preferences'){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');json(response,200,c.workspaceSettings.read(workspace.id));}else{if(request.method!=='POST')throw new RequestError(405,'METHOD_NOT_ALLOWED');json(response,200,c.workspaceSettings.rename(await body(request,16384,true) as unknown as WorkspaceRenameInput));}return true;}
    if(materialsMatch){
      const query=new URLSearchParams(request.url?.split('?')[1]);if(new Set(query.keys()).size!==query.size)throw new RequestError(400,'INVALID_INPUT');
      if(pathname==='/api/materials'){
        if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');if([...query.keys()].some(k=>!['kind','q','archived','offset','limit','caseId'].includes(k)))throw new RequestError(400,'INVALID_INPUT');
        const filters:Record<string,string|number>=Object.fromEntries(query);for(const key of ['offset','limit'])if(query.has(key)){if(!/^(0|[1-9][0-9]*)$/u.test(query.get(key)!))throw new RequestError(400,'INVALID_INPUT');filters[key]=Number(query.get(key));}
        json(response,200,c.materials.directory(workspace.id,filters as Partial<MaterialQuery>));return true;
      }
      if(pathname==='/api/materials/usage'){if(request.method!=='GET'||query.size!==1||!query.has('ref'))throw new RequestError(400,'INVALID_INPUT');let ref:unknown;try{ref=parseStrictJson(Buffer.from(query.get('ref')!));}catch{throw new RequestError(400,'INVALID_INPUT');}json(response,200,c.materials.usage(workspace.id,ref as MaterialRef));return true;}
      if(pathname==='/api/materials/versions'){if(request.method!=='GET'||!query.has('ref')||[...query.keys()].some(k=>!['ref','before'].includes(k))||query.has('before')&&!/^[1-9][0-9]*$/u.test(query.get('before')!))throw new RequestError(400,'INVALID_INPUT');let ref:unknown;try{ref=parseStrictJson(Buffer.from(query.get('ref')!));}catch{throw new RequestError(400,'INVALID_INPUT');}json(response,200,c.materials.versions(workspace.id,ref as MaterialRef,query.has('before')?Number(query.get('before')):undefined));return true;}
      let reference:unknown,range:unknown;
      if(request.method==='GET'){
        if(!query.has('ref')||[...query.keys()].some(k=>!['ref','range'].includes(k)))throw new RequestError(400,'INVALID_INPUT');
        try{reference=parseStrictJson(Buffer.from(query.get('ref')!));range=query.has('range')?parseStrictJson(Buffer.from(query.get('range')!)):undefined;}catch{throw new RequestError(400,'INVALID_INPUT');}
        if(range&&typeof range==='object'&&'kind'in range&&range.kind==='summary')throw new RequestError(400,'INVALID_INPUT');
      }else if(request.method==='POST'){
        if(query.size)throw new RequestError(400,'INVALID_INPUT');const payload=await body(request,1024*1024,true);if(Object.keys(payload).some(k=>!['reference','range'].includes(k)))throw new RequestError(400,'INVALID_INPUT');reference=payload.reference;range=payload.range;
      }else throw new RequestError(405,'METHOD_NOT_ALLOWED');
      const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);
      try{json(response,200,await c.materials.read(workspace.id,reference as MaterialRef,range as MaterialRange|undefined,controller.signal));}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}return true;
    }
    if(knowledgeMatch||knowledgeNameMatch||knowledgeSearchMatch){
      const id=knowledgeMatch?.[1],action=knowledgeMatch?.[2],number=knowledgeMatch?.[3],contentId=knowledgeMatch?.[4],query=new URLSearchParams(request.url?.split('?')[1]);
      if(new Set(query.keys()).size!==query.size)throw new RequestError(400,'INVALID_INPUT');
      if(request.method==='GET'){
        if(knowledgeNameMatch){if(query.size!==2||[...query.keys()].some(k=>!['name','excludeId'].includes(k)))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.knowledge.nameMatches(workspace.id,query.get('name')!,query.get('excludeId')!));}
        else if(!id){const allowed=['q','category','tag','owner','body','offset','limit','archive','sort','provision','extended'];if([...query.keys()].some(k=>!allowed.includes(k))||query.has('body')&&!['0','1'].includes(query.get('body')!))throw new RequestError(400,'INVALID_INPUT');
          const filters:Partial<KnowledgeQuery>={};for(const k of ['q','category','tag','owner'] as const)if(query.has(k))filters[k]=query.get(k)!;
          for(const k of ['offset','limit'] as const)if(query.has(k)){if(!/^(0|[1-9][0-9]*)$/u.test(query.get(k)!))throw new RequestError(400,'INVALID_INPUT');filters[k]=Number(query.get(k));}if(query.has('body'))filters.body=query.get('body')==='1';
          if(query.has('extended')){if(query.get('extended')!=='1')throw new RequestError(400,'INVALID_INPUT');filters.extended=true;}
          if(query.has('provision'))filters.provision=query.get('provision')! as NonNullable<KnowledgeQuery['provision']>;
          if(query.has('archive'))filters.archive=query.get('archive')! as KnowledgeQuery['archive'];if(query.has('sort'))filters.sort=query.get('sort')! as KnowledgeQuery['sort'];
          json(response,200,knowledgeSearchMatch?c.knowledge.search(workspace.id,filters):c.knowledge.directory(workspace.id,filters));
        }else if(action==='versions'&&!number){if([...query.keys()].some(k=>k!=='before')||query.has('before')&&!/^[1-9][0-9]*$/u.test(query.get('before')!))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.knowledge.history(workspace.id,id,query.has('before')?Number(query.get('before')):undefined));}
        else {
          const outbound=action==='versions'&&number&&!contentId&&query.size===1&&query.get('purpose')==='outbound';
          if(query.size&&!outbound)throw new RequestError(400,'INVALID_INPUT');
          if(outbound&&c.knowledge.management.view(workspace.id,id,Number(number)).restricted)throw new RequestError(409,'OUTBOUND_BLOCKED');
          if(action==='versions'&&number&&contentId){const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);try{const original=await c.knowledge.original(workspace.id,id,Number(number),contentId,controller.signal);if(!response.destroyed){response.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(original.content.name)}`,'Content-Length':original.bytes.byteLength,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"});response.end(original.bytes);}}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}}
          else if(action==='versions'&&number)json(response,200,c.knowledge.version(workspace.id,id,Number(number)));
          else if(!action)json(response,200,{contract:'aurora.knowledge/1',item:c.knowledge.get(workspace.id,id)});
          else throw new RequestError(405,'METHOD_NOT_ALLOWED');
        }
      }else if(request.method==='POST'&&id&&action==='confirm'&&!number){
        if(query.size)throw new RequestError(400,'INVALID_INPUT');const payload=await body(request,32*1024*1024,true);if(Object.hasOwn(payload,'id'))throw new RequestError(400,'INVALID_INPUT');
        const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);
        try{const receipt=await c.knowledge.confirm({...payload,id} as unknown as KnowledgeWriteInput,controller.signal);json(response,receipt.expectedRevision===0?201:200,receipt);}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}
      }else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;
    }
    if(pathname==='/api/decision-map'){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');if(new URLSearchParams(request.url?.split('?')[1]).size)throw new RequestError(400,'INVALID_INPUT');json(response,200,c.decisionMap(workspace.id));return true;}
    if(selfMatch){const type=selfMatch[1]!,id=selfMatch[2]!;if(request.method==='GET')json(response,200,type==='cases'?c.selfCompletions.caseFacts(workspace.id,id):c.selfCompletions.view(workspace.id,id));else if(request.method==='POST'&&type==='tasks'){const input=await body(request);if(Object.hasOwn(input,'taskId'))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.selfCompletions.write({...input,taskId:id} as unknown as SelfCompletionInput));}else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;}
    if(goalGSAMatch){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');const q=new URLSearchParams(request.url?.split('?')[1]);if([...q.keys()].some(k=>!['versions','status'].includes(k)||q.getAll(k).length!==1))throw new RequestError(400,'INVALID_INPUT');const filter=q.size?{versions:q.get('versions')??'exact',status:q.get('status')??'open'}:undefined;if(filter&&(!['exact','all'].includes(filter.versions)||!['open','closed','all'].includes(filter.status)))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.strategies.goal(workspace.id,goalGSAMatch[1]!,Number(goalGSAMatch[2]),filter as import('../shared/case-strategy-contracts.ts').GoalGSAQuery|undefined));return true;}
    if(strategyMatch){const caseId=strategyMatch[1]!,action=strategyMatch[2]!,id=strategyMatch[3];if(request.method==='GET'&&action==='gsa'&&!id)json(response,200,c.strategies.view(workspace.id,caseId));else if(request.method==='GET'&&action==='strategies'&&id)json(response,200,c.strategies.history(workspace.id,caseId,id));else if(request.method==='POST'&&!id&&['strategies','task-references'].includes(action)){const input=await body(request);if(Object.hasOwn(input,'caseId'))throw new RequestError(400,'INVALID_INPUT');json(response,200,action==='strategies'?c.strategies.write({...input,caseId} as unknown as StrategyWrite):c.strategies.reference({...input,caseId} as unknown as CaseReferenceInput));}else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;}
    if(taskStrategyMatch){const taskId=taskStrategyMatch[1]!;if(request.method==='GET')json(response,200,c.strategies.forTask(workspace.id,taskId));else if(request.method==='POST'){const input=await body(request);if(Object.hasOwn(input,'taskId'))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.strategies.assign({...input,taskId} as unknown as TaskStrategyInput));}else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;}
    if(pathname==='/api/goals/directory'||pathname==='/api/goals/name-check'||goalManagementMatch){const query=new URLSearchParams(request.url?.split('?')[1]);
      if(pathname==='/api/goals/name-check'){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');if(!query.has('name')||[...query.keys()].some(k=>!['name','excludeId'].includes(k)||query.getAll(k).length!==1))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.goals.nameMatches(workspace.id,query.get('name')!,query.has('excludeId')?query.get('excludeId')!:undefined));return true;}
      if(pathname==='/api/goals/directory'){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');const allowed=['q','owner','tracking','archived','offset','limit'];if([...query.keys()].some(k=>!allowed.includes(k)||query.getAll(k).length!==1))throw new RequestError(400,'INVALID_INPUT');const q=Object.fromEntries(query);for(const k of ['offset','limit'])if(Object.hasOwn(q,k)&&!/^\d+$/u.test(q[k]!))throw new RequestError(400,'INVALID_INPUT');json(response,200,await c.goals.directory(workspace.id,{...q,...(q.offset!==undefined?{offset:Number(q.offset)}:{}),...(q.limit!==undefined?{limit:Number(q.limit)}:{})} as Partial<GoalDirectoryQuery>));return true;}
      const id=goalManagementMatch![1]!,action=goalManagementMatch![2]!,recordId=goalManagementMatch![3];if(request.method==='GET'){
        const allowed=action==='detail'?['version']:action==='records'&&!recordId?['before']:[];if([...query.keys()].some(k=>!allowed.includes(k)||query.getAll(k).length!==1)||[...query.values()].some(v=>! /^[1-9][0-9]*$/u.test(v)))throw new RequestError(400,'INVALID_INPUT');
        if(action==='detail'&&!recordId)json(response,200,await c.goals.detail(workspace.id,id,query.has('version')?Number(query.get('version')):undefined));else if(action==='records')json(response,200,recordId?await c.goals.record(workspace.id,id,recordId):c.goals.records(workspace.id,id,query.has('before')?Number(query.get('before')):undefined));else throw new RequestError(405,'METHOD_NOT_ALLOWED');
      }else if(request.method==='POST'&&action==='manage'&&!recordId){if(query.size)throw new RequestError(400,'INVALID_INPUT');const input=await body(request,2*1024*1024,true);if(Object.hasOwn(input,'goalId'))throw new RequestError(400,'INVALID_INPUT');const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);try{json(response,200,await c.goals.manage({...input,goalId:id} as unknown as GoalManage,controller.signal));}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}}
      else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;
    }
    if(goalMatch){const id=goalMatch[1],version=goalMatch[2];if(request.method==='GET')json(response,200,!id?c.goals.list(workspace.id):version?c.goals.version(workspace.id,id,Number(version)):c.goals.history(workspace.id,id));else if(request.method==='POST'&&!id){const input=await body(request,2*1024*1024,true);const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);try{json(response,200,await c.goals.confirm(input as unknown as GoalConfirm,controller.signal));}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}}else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;}
    if(caseGoalMatch){const caseId=caseGoalMatch[1]!;if(request.method==='GET')json(response,200,c.goals.caseView(workspace.id,caseId));else if(request.method==='POST'){const payload=await body(request);if(Object.hasOwn(payload,'caseId'))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.goals.link({...payload,caseId} as unknown as GoalLinkInput));}else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;}
    if(pathname==='/api/mail'){
      if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');
      if(new URLSearchParams(request.url?.split('?')[1]).size)throw new RequestError(400,'INVALID_INPUT');
      json(response,200,c.mailbox(workspace.id));return true;
    }
    if(caseUsageMatch){if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');const query=new URLSearchParams(request.url?.split('?')[1]);if(query.size!==2||!query.get('recordId')||!/^[1-9][0-9]*$/u.test(query.get('version')??''))throw new RequestError(400,'INVALID_INPUT');json(response,200,c.briefs.caseAgreementUsage(workspace.id,caseUsageMatch[1]!,query.get('recordId')!,Number(query.get('version'))));return true;}
    if(caseMaterialsMatch){const caseId=caseMaterialsMatch[1]!;if(new URLSearchParams(request.url?.split('?')[1]).size)throw new RequestError(400,'INVALID_INPUT');if(request.method==='GET')json(response,200,c.caseMaterials.view(workspace.id,caseId));else if(request.method==='POST'){const payload=await body(request,2*1024*1024,true);if(Object.hasOwn(payload,'caseId'))throw new RequestError(400,'INVALID_INPUT');const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);try{json(response,200,await c.caseMaterials.write({...payload,caseId} as unknown as CaseMaterialInput,{signal:controller.signal}));}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}}else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;}
    if(planningMatch){
      const caseId=planningMatch[1]!,recordId=planningMatch[2];
      if(request.method==='GET')json(response,200,recordId?c.casePlanning.history(workspace.id,caseId,recordId):c.casePlanning.view(workspace.id,caseId));
      else if(request.method==='POST'&&!recordId){const payload=await body(request,2*1024*1024,true);if(Object.hasOwn(payload,'caseId'))throw new RequestError(400,'INVALID_INPUT');const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);try{json(response,200,await c.casePlanning.writeWithMaterials({...payload,caseId} as unknown as CasePlanningInput,{signal:controller.signal}));}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}}
      else throw new RequestError(405,'METHOD_NOT_ALLOWED');return true;
    }
    if(briefUsageMatch){
      if(request.method!=='GET')throw new RequestError(405,'METHOD_NOT_ALLOWED');
      const query=new URLSearchParams(request.url?.split('?')[1]);
      if(query.size!==2||!query.get('recordId')||!/^[1-9][0-9]*$/u.test(query.get('version')??''))throw new RequestError(400,'INVALID_INPUT');
      json(response,200,c.briefs.agreementUsage(workspace.id,briefUsageMatch[1]!,query.get('recordId')!,Number(query.get('version'))));return true;
    }
    if(briefMatch){
      const id=briefMatch[1]!,action=briefMatch[2],version=briefMatch[3];
      if(request.method==='GET'&&!action)json(response,200,c.briefs.view(workspace.id,id));
      else if(request.method==='GET'&&action==='versions'&&version)json(response,200,c.briefs.version(workspace.id,id,Number(version)));
      else if(request.method==='GET'&&action==='versions'){
        const before=new URLSearchParams(request.url?.split('?')[1]).get('before');
        if(before!==null&&!/^[1-9][0-9]*$/u.test(before))throw new RequestError(400,'INVALID_INPUT');
        json(response,200,c.briefs.history(workspace.id,id,before===null?undefined:Number(before)));
      }
      else if(request.method==='POST'&&(action==='draft'||action==='save')&&!version){
        const payload=await body(request,1024*1024);if(Object.hasOwn(payload,'id')||Object.hasOwn(payload,'taskId'))throw new RequestError(400,'INVALID_INPUT');
        const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);
        try{json(response,200,action==='draft'?await c.briefs.saveMaterialDraft({...payload,id} as unknown as BriefDraftInput,{signal:controller.signal}):await c.briefs.saveMaterialVersion({...payload,id} as unknown as BriefSaveInput,{signal:controller.signal}));}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}
      }else throw new RequestError(405,'METHOD_NOT_ALLOWED');
      return true;
    }
    if(taskMatch){
      const id=taskMatch[1],action=taskMatch[2];
      if(request.method==='GET'){
        if(!id){const directory:TaskDirectory={contract:'aurora.tasks/1',workspace,actor,tasks:c.list('task',workspace.id).map(t=>c.tasks.detail(workspace.id,t.id))};json(response,200,directory);}
        else if(!action)json(response,200,c.tasks.detail(workspace.id,id));
        else if(action==='history')json(response,200,c.tasks.history(workspace.id,id,new URLSearchParams(request.url?.split('?')[1]).get('cursor')??undefined));
        else throw new RequestError(405,'METHOD_NOT_ALLOWED');
      }else if(request.method==='POST'&&action!=='history'&&(!id||action)){
        const payload=await body(request,!id?1024*1024:128*1024);if(Object.hasOwn(payload,'id'))throw new RequestError(400,'INVALID_INPUT');
        const input={...payload,id};
        const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);
        try{const item=!id?await c.createTaskWithMaterials(payload as unknown as CreateTaskInput,{signal:controller.signal}):action==='update'?c.tasks.update(input as unknown as TaskUpdateInput):action==='associate'?c.tasks.associate(input as unknown as TaskCaseInput):action==='organize'?c.tasks.organize(input as unknown as TaskOrganizeInput):action==='terminate'?c.tasks.terminate(input as unknown as TaskLifecycleInput):action==='restore'?c.tasks.restore(input as unknown as TaskLifecycleInput):(()=>{throw new RequestError(405,'METHOD_NOT_ALLOWED');})();
        json(response,id?200:201,{contract:'aurora.task-mutation/1',item});}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}
      }else throw new RequestError(405,'METHOD_NOT_ALLOWED');
      return true;
    }
    if (projectRecordMatch) {
      const projectId = projectRecordMatch[1]!, recordId = projectRecordMatch[2];
      if (request.method === 'GET') json(response, 200, recordId ? c.projectRecords.history(workspace.id, projectId, recordId) : c.projectRecords.view(workspace.id, projectId));
      else if (request.method === 'POST' && !recordId) {
        const payload = await body(request);
        if (Object.hasOwn(payload, 'projectId')) throw new RequestError(400, 'INVALID_INPUT');
        json(response, 201, c.projectRecords.write({ ...payload, projectId } as unknown as ProjectRecordCommand));
      } else throw new RequestError(405, 'METHOD_NOT_ALLOWED');
      return true;
    }
    if (recordMatch) {
      const caseId = recordMatch[1]!, recordId = recordMatch[2];
      if (request.method === 'GET') {
        json(response, 200, recordId ? c.caseRecords.history(workspace.id, caseId, recordId) : c.caseRecords.view(workspace.id, caseId));
      } else if (request.method === 'POST' && !recordId) {
        const payload=await body(request,2*1024*1024,true);if(Object.hasOwn(payload,'caseId'))throw new RequestError(400,'INVALID_INPUT');const controller=new AbortController(),cancel=()=>{if(!response.writableEnded)controller.abort();};request.once('aborted',cancel);response.once('close',cancel);try{json(response,201,await c.caseRecords.writeWithMaterials({...payload,caseId} as unknown as CaseRecordCommand,{signal:controller.signal}));}finally{request.removeListener('aborted',cancel);response.removeListener('close',cancel);}
      } else throw new RequestError(405, 'METHOD_NOT_ALLOWED');
      return true;
    }
    if (operationMatch) {
      if (request.method !== 'GET') throw new RequestError(405, 'METHOD_NOT_ALLOWED');
      const item = c.operationResult(workspace.id, operationMatch[1]!);
      if(item&&'contract' in item&&item.contract==='aurora.gsa-objects/1')throw new RootCommandError('FORBIDDEN');
      json(response, 200, { contract: 'aurora.operation/1', workspaceId:workspace.id, operationId:operationMatch[1]!, state: item ? 'committed' : 'not_found', item }); return true;
    }
    const tasks = () => c.list('task', workspace.id);
    const counts = (rootId: string, kind: 'case' | 'project') => {
      const selected = tasks().filter(task => kind === 'case' ? task.caseId === rootId : task.projectId === rootId);
      return { total: selected.length, done: selected.filter(task => task.status === 'done').length, review: selected.filter(task => task.status === 'review').length,
        unfinished: selected.filter(task => !['done', 'terminated'].includes(task.status)).length };
    };
    if (request.method === 'GET' && pathname === '/api/management') {
      const cases = c.list('case', workspace.id), projects = c.list('project', workspace.id);
      const projection: ManagementDirectory = { contract: 'aurora.management/1', workspace, actor, cases, projects,
        taskCounts: Object.fromEntries([...cases, ...projects].map(item => [item.id, counts(item.id, item.kind)])) };
      json(response, 200, projection); return true;
    }
    const kind = match?.[1] === 'cases' ? 'case' : 'project';
    const id = match?.[2], action = match?.[3];
    if (request.method === 'GET' && id && !action) {
      const item = c.get(kind, workspace.id, id);
      const caseId = item.kind === 'case' ? item.id : item.caseId;
      const detail: ManagementDetail = { contract: 'aurora.detail/1', item,
        parent: item.kind === 'project' ? (() => { try { return c.get('case', workspace.id, item.caseId); } catch { return null; } })() : null,
        projects: c.list('project', workspace.id).filter(project => project.caseId === caseId), taskSummary: counts(id, kind),
        events: c.events(workspace.id, caseId, item.kind === 'project' ? id : undefined), closures: c.closures(kind, workspace.id, id),
        ...(item.kind === 'project' ? { milestoneSummary: (() => { try { const nodes = c.projectRecords.view(workspace.id, item.id).milestones;
          return { total: nodes.length, unfinished: nodes.filter(n => n.state === 'pending').length }; } catch { return null; } })() } : {}) };
      json(response, 200, detail); return true;
    }
    if (request.method !== 'POST' || pathname === '/api/management' || (id && !action) || (!id && action)) {
      response.setHeader('Allow', 'GET, POST'); throw new RequestError(405, 'METHOD_NOT_ALLOWED');
    }
    const payload = await body(request);
    if (Object.hasOwn(payload, 'id')) throw new RequestError(400, 'INVALID_INPUT');
    let item;
    if (!id) item = kind === 'case' ? c.createCase(payload as unknown as CreateCaseInput) : c.createProject(payload as unknown as CreateProjectInput);
    else if (action === 'update') item = c.update(kind, { ...payload, id } as unknown as EditRootInput);
    else if (action === 'close') item = c.closeRoot(kind, { ...payload, id } as unknown as CloseRootInput);
    else if (action === 'reopen') item = c.reopenRoot(kind, { ...payload, id } as unknown as LifecycleInput);
    else if (action === 'status' && kind === 'case') item = c.setCaseStatus({ ...payload, id } as unknown as CaseStatusInput);
    else throw new RequestError(404, 'NOT_FOUND');
    json(response, id ? 200 : 201, { contract: 'aurora.mutation/1', item }); return true;
  } catch (error) {
    const known = error instanceof RootCommandError || error instanceof RequestError || !!(knowledgeMatch||materialsMatch||briefMatch||recordMatch||planningMatch||caseMaterialsMatch)&&error instanceof ContentError;
    const code = known ? error.code : 'INTERNAL_ERROR';
    const status = error instanceof RequestError ? error.status : error instanceof RootCommandError
      ? ({ PROJECT_RETIRED:409, INVALID_INPUT: 400, FORBIDDEN: 403, NOT_FOUND: 404, PARENT_CLOSED: 409, INVALID_STATE: 409, REVISION_CONFLICT: 409, OPERATION_CONFLICT: 409, STORAGE_UNKNOWN: 503 }[error.code]) : (knowledgeMatch||materialsMatch||briefMatch||recordMatch||planningMatch||caseMaterialsMatch)&&error instanceof ContentError?(error.code==='CONTENT_MISSING'?404:error.code==='ABORTED'?408:409):500;
    if (!response.headersSent && !response.destroyed) json(response, status, { contract: 'aurora.error/1', error: { code, message: 'The management request could not be completed.' },
      ...(error instanceof RootCommandError && error.current ? { current: error.current } : {}) });
    request.resume(); return true;
  }
}
