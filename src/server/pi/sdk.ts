import {join} from 'node:path';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import type {Context,Runtime} from './domain.ts';
import type {Route} from './routes.ts';
import {InvalidPlanField,InvalidDraftReference,type ModelSnapshot,type TurnResult} from './port.ts';
import type {ModelRoute} from '../../shared/model-settings.ts';

export interface BoundModel extends ModelSnapshot {connection:Route;credential:string}
type Pi=typeof import('@earendil-works/pi-coding-agent');
type Tools=NonNullable<Parameters<Pi['createAgentSession']>[0]>['customTools'];
export interface NativeSession {
 interaction?:import('../gsa-budget.ts').InteractionBudget;
 verify?():void;before?(payload:unknown,bound?:number):void;meter?(usage:import('../../shared/assistant.ts').TokenParts):void;after?(status:number):void;
 manager:ReturnType<Pi['SessionManager']['create']>;
 systemPrompt:string;
 tools?:Tools;
}
async function load(dir:string){
 const pi=await import('@earendil-works/pi-coding-agent');
 if(pi.VERSION!=='1.10.0')throw Error('VERSION');
 const models=await pi.ModelRuntime.create({authPath:join(dir,'auth.json'),modelsStorePath:join(dir,'models'),
  modelsPath:null,refreshOnCreate:false,allowModelNetwork:false});
 return {pi,models};
}
let catalog:Promise<ModelRoute['models']>|undefined;
async function officialModels(){
 const dir=mkdtempSync(join(tmpdir(),'aurora-catalog-'));
 try{
  const {models}=await load(dir);
  return models.getModels('openai').filter(m=>m.baseUrl==='https://api.openai.com/v1'&&m.input.includes('text')&&
   ['openai-responses','openai-completions'].includes(m.api)).map(({id,name})=>({id,name}));
 }finally{rmSync(dir,{recursive:true,force:true});}
}
export async function listRoutes(routes:Route[]):Promise<ModelRoute[]>{
 const official=await (catalog??=officialModels().catch(error=>{catalog=undefined;throw error;}));
 return routes.map(({provider,label,baseUrl,route,customModel,credential})=>({provider,label,baseUrl,route,
  available:credential.available(),models:customModel?[{id:customModel,name:customModel}]:official}));
}
function failure(status:number,detail=''){
 if(/insufficient_quota|billing quota|current quota|run out of credits/i.test(detail))return Error('BALANCE');
 if(/organization must be verified|verify your organization/i.test(detail))return Error('ORGANIZATION');
 if(/model_not_found|does not have access to model|model .+ does not exist/i.test(detail))return Error('MODEL');
 if(/reasoning.summary|reasoning summaries/i.test(detail))return Error('SUMMARY');
 if(/unsupported_parameter|unsupported_value|unknown parameter|invalid_request_error/i.test(detail))return Error('PARAMETER');
 if(status===401||status===403)return Error('AUTH');
 if(status===429||status===402)return Error('QUOTA');
 if(status===400||status===404||status===422)return Error('MODEL');
 return Error(status===0||status>=500||status===408?'NETWORK':'FAILED');
}

/** Only Host constructs sessions. Never load interactive Pi resources, user defaults or shell tools. */
export async function openRuntime(config:BoundModel,ctx:Context,native?:NativeSession):Promise<Runtime>{
 const dir=mkdtempSync(join(tmpdir(),'aurora-model-'));
 const {provider,model:id,connection}=config;
 let session:Awaited<ReturnType<Pi['createAgentSession']>>['session']|undefined;
 let unsubscribe:(()=>void)|undefined,aborting:Promise<void>|undefined,status=0;
 const abort=()=>{if(session&&!aborting){aborting=session.abort();void aborting.catch(()=>{});}};
 async function close(){
  ctx.signal.removeEventListener('abort',abort);
  if(session){
   if(session.isStreaming)abort();
   await aborting;await session.waitForIdle();
   unsubscribe?.();session.dispose();session=undefined;
  }
  rmSync(dir,{recursive:true,force:true});
 }
 try{
  const {pi,models}=await load(dir);
  ctx.signal.throwIfAborted();
  if(connection.customModel){
   models.registerProvider(provider,{baseUrl:connection.baseUrl,api:'openai-completions',apiKey:'runtime-only',
    models:[{id:connection.customModel,name:connection.customModel,reasoning:false,input:['text'],
     contextWindow:connection.enforcedWindow??8192,maxTokens:1024,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}}]});
  }
  const model=models.getModel(provider,id);
  if(!model||model.provider!==connection.provider||model.baseUrl!==connection.baseUrl||model.id!==id)throw Error('MODEL');
  await models.setRuntimeApiKey(provider,config.credential);
  const auth=(await models.getAuth(model))?.auth;
  if(auth?.apiKey!==config.credential||(auth.baseUrl&&auth.baseUrl!==connection.baseUrl))throw Error('CREDENTIAL');
  const interaction=native?.interaction;
  const eligible=connection.route==='official'&&!connection.customModel&&provider==='openai'&&
   connection.baseUrl==='https://api.openai.com/v1'&&id==='gpt-6-luna'&&model.api==='openai-responses'&&model.contextWindow===272000;
  const cwd=native?.manager.getCwd()??dir;
  const settingsManager=pi.SettingsManager.inMemory({cacheWarming:'off',defaultProjectTrust:'never',
   retry:{enabled:false,provider:{maxRetries:0,timeoutMs:45000}},compaction:{enabled:!!native&&!native.meter&&!interaction}});
  let providerFailure:Error|undefined;
  const systemPrompt=native?.systemPrompt??'Reply only OK. Connection check. No tools.';
  const resourceLoader=new pi.DefaultResourceLoader({cwd,agentDir:dir,settingsManager,
   noExtensions:true,disabledBuiltinExtensions:['mcp'],noSkills:true,noPromptTemplates:true,noThemes:true,noContextFiles:true,
   systemPrompt,
   appendSystemPromptOverride:()=>[],
   extensionFactories:[api=>{
    api.on('before_agent_start',()=>({systemPrompt}));
    if(interaction&&eligible)api.on('provider_stream_event',event=>{
     try{interaction.stream(event.data);}catch{ctx.cancel();}
    });
    api.on('message_end',({message})=>{
     if(message.role==='assistant'&&interaction&&!ctx.signal.aborted){
      try{interaction.end(message.usage,message.stopReason,message.responseId);}catch{ctx.cancel();}
     }
     if(message.role==='assistant'&&native?.meter)native.meter(message.usage);
     if(message.role!=='assistant'||!message.errorMessage)return;
     providerFailure=failure(status,message.errorMessage);
     return {message:{...message,errorMessage:providerFailure.message}};
    });
    api.on('after_provider_response',event=>{
     status=event.status;native?.after?.(status);
     try{interaction?.after(status);}catch{ctx.cancel();}
    });
    api.on('before_provider_request',event=>{
     // Recheck every native provider round, including follow-up after a tool.
     // Extension errors alone need not abort dispatch. Cancel the owner as well.
     if(native?.verify){
      try{
       ctx.signal.throwIfAborted();
       native.verify();
       const window=connection.customModel?connection.enforcedWindow:model.contextWindow;
       const output=model.api==='openai-responses'?1536:model.maxTokens;
       // A compatible endpoint must also fit the actual serialized request
       // within its declared window. Never rely on Pi's output clamp alone.
       const oversized=(interaction||native.meter&&connection.customModel)&&window&&
        Buffer.byteLength(JSON.stringify(event.payload),'utf8')+output>window;
       const bound=window&&!oversized?window+output:undefined;
       native.before?.(event.payload,bound);
       interaction?.reserve(bound,eligible);
      }catch{ctx.cancel();return {};}
     }
     if(model.api==='openai-responses'&&event.payload&&typeof event.payload==='object')
      return {...event.payload,max_output_tokens:native?1536:160,store:false};
     return event.payload;
    });
   }]});
  await resourceLoader.reload();
  ctx.signal.throwIfAborted();
  const customTools=native?.tools??[],tools=customTools.map(t=>t.name);
  if(tools.some(name=>!/^aurora_[a-z0-9_]+$/u.test(name)))throw Error('FORBIDDEN');
  const opened=await pi.createAgentSession({cwd,agentDir:dir,modelRuntime:models,model,settingsManager,resourceLoader,
   sessionManager:native?.manager??pi.SessionManager.inMemory(cwd),thinkingLevel:model.reasoning&&model.thinkingLevelMap?.off===null?'minimal':'off',
   noTools:tools.length?'builtin':'all',tools,customTools});
  session=opened.session;
  if(opened.modelFallbackMessage||session.model?.id!==id||session.model?.provider!==provider||
   session.getActiveToolNames().sort().join()!==tools.sort().join())throw Error('MODEL');
  unsubscribe=session.subscribe(e=>{
   if(e.type==='message_update'&&e.assistantMessageEvent.type==='text_delta')ctx.emit({type:'text',text:e.assistantMessageEvent.delta});
   if(e.type==='tool_execution_start')ctx.emit({type:'tool',name:e.toolName});
  });
  ctx.signal.addEventListener('abort',abort,{once:true});ctx.signal.throwIfAborted();
  return {close,async turn(text):Promise<TurnResult>{
   if(!session||!ctx.isCurrent())throw Error('CANCELLED');
   native?.verify?.();
   status=0;providerFailure=undefined;
   const before=session.messages.at(-1);
   try{await session.prompt(text,{expandPromptTemplates:false});await session.waitForIdle();}
   catch{throw failure(status);}
   const last=session.messages.at(-1);
   if(!last||last===before||last.role!=='assistant'||last.stopReason!=='stop'||!ctx.isCurrent())throw providerFailure??failure(status);
   const response=last.content.flatMap(part=>part.type==='text'?[part.text]:[]).join('');
   if(!response.trim())throw Error('FAILED');
   const {input,output,cacheRead,cacheWrite}=last.usage;
   return {text:response,usage:{input,output,cacheRead,cacheWrite}};
  }};
 }catch(error){
  await close();
  throw Error(error instanceof Error&&['CREDENTIAL','MODEL','VERSION','FORBIDDEN'].includes(error.message)?error.message:'FAILED');
 }
}

export async function volatileManager(dir:string){
 const {SessionManager}=await import('@earendil-works/pi-coding-agent');
 return SessionManager.inMemory(dir);
}
export async function nativeManager(dir:string,conversation:string,file?:string){
 const {SessionManager,parseSessionEntries,CURRENT_SESSION_VERSION}=await import('@earendil-works/pi-coding-agent');
 if(!file)return SessionManager.create(dir,dir,{id:conversation});
 // Pi can skip malformed JSONL or rewrite older headers on open. Establish eligibility first.
 const raw=readFileSync(file,'utf8'),entries=parseSessionEntries(raw),header=entries[0];
 if(!raw.endsWith('\n')||entries.length!==raw.split('\n').length-1||header?.type!=='session'||
    header.version!==CURRENT_SESSION_VERSION||header.id!==conversation||header.cwd!==dir||header.parentSession)throw Error('HISTORY');
 const ids=new Set<string>();
 for(const entry of entries.slice(1)){
  if(entry.type==='session'||!entry.id||ids.has(entry.id)||entry.parentId!==null&&!ids.has(entry.parentId))throw Error('HISTORY');
  ids.add(entry.id);
 }
 return SessionManager.open(file,dir,dir);
}

export function contextTool(read:()=>Promise<string>,ctx:Context):NonNullable<Tools>[number]{
 return {name:'aurora_read_context',label:'读取当前资料',description:'读取当前对话已选定且仍获准的管理资料。',
  parameters:{type:'object',properties:{},additionalProperties:false} as NonNullable<Tools>[number]['parameters'],
  async execute(_call,_params,signal){
   if(!ctx.isCurrent()||signal?.aborted)throw Error('CANCELLED');
   let text:string;
   try{text=await read();}catch{throw Error('资料不可用');}
   if(!ctx.isCurrent()||signal?.aborted)throw Error('CANCELLED');
   return {content:[{type:'text',text}],details:{}};
  }};
}

/** Only registered management tools, with server-supplied descriptors. No provider or file capability. */
export function managementTool(tool:import('./port.ts').ManagementTool,ctx:Context):NonNullable<Tools>[number]{
 const fields=Object.keys(tool.fields).sort();
 const properties=Object.fromEntries(fields.map(name=>[name,{type:'string',description:tool.fields[name],...(tool.allowed?.[name]?{enum:tool.allowed[name]}:{})}]));
 return {name:tool.name,label:tool.name,description:tool.description,
  ...(tool.preferStrictParameters?{constrainedSampling:{type:'json_schema',strict:'prefer'} as const}:{}),
  parameters:{type:'object',properties,required:fields,additionalProperties:false} as unknown as NonNullable<Tools>[number]['parameters'],
  // Validate before Pi's schema coercion. The management contract is
  // string-only. Preserve the actual submitted arguments on rejection.
  prepareArguments(args:unknown){
   if(!args||typeof args!=='object'||Array.isArray(args)||
      Object.values(args).some(value=>typeof value!=='string'))throw Error('参数错误');
   return args as Record<string,string>;
  },
  async execute(_call,params,signal){
   if(!ctx.isCurrent()||signal?.aborted)throw Error('CANCELLED');
   const data=params as Record<string,string>;
   if(!data||Object.keys(data).sort().join()!==fields.join()||fields.some(k=>typeof data[k]!=='string'))throw Error('参数错误');
   let text:string;
   try{text=await tool.run(data,signal??ctx.signal);}catch(error){
    if(signal?.aborted||!ctx.isCurrent())throw Error('CANCELLED');
    if(error instanceof InvalidPlanField){
     const hint=error.message==='expectedRevision'?'原样填写当前草稿数据的 revision，不加一。':
      error.message==='nodeId'?'只能使用当前稿可用节点的稳定标识。':
      error.message==='constraints'?'逐条保留旧约束再追加，未改时省略。':'只列本轮已按键实读的资料，无则填 []。';
     throw Error('参数错误，未执行。'+error.message+' '+hint);
    }
    if(error instanceof InvalidDraftReference)throw Error('参数错误，未执行。摘要或条件可用完整文字，引用正文时该字段只能填 @text。');
    if(error instanceof Error&&error.name==='RootCommandError'&&'code' in error){
     if(error.code==='INVALID_INPUT'){
      if(tool.name==='aurora_propose_gsa_patch')throw Error('参数错误，未执行。先核对 patch 与 sources 为完整 JSON 字符串，再核对行动的 title、assignee、brief、due。day 非空必须有 mode，只有 handoff 可填 recipient。未排期或无截止分别留空。');
      if(tool.name==='aurora_search_sources')throw Error('参数错误，未执行。查询须为文本，起点为非负整数字符串。');
      if(tool.name==='aurora_prepare_draft')throw Error('参数错误，未执行。核对候选类型、非空标题和正文。无稿可直接回答。');
      if(tool.name==='aurora_cite_source')throw Error('参数错误，未执行。仅接受已完整读取的 knowledge: 或 memory: 原件键。');
      if(tool.name==='aurora_derive_method'||tool.name==='aurora_qualify_method')throw Error('本次未执行。核对已读原件及引文，方法和边界各 1–600 字。附加依据仅限其他已读观察或原文方法的经验键。');
      if(tool.name==='aurora_record_finding'||tool.name==='aurora_compare_result')throw Error('未执行。核对问题键、已读反馈和范围原文。');
      if(tool.name==='aurora_keep_evidence'||tool.name==='aurora_case_insight'){
       const hint=data.key==='@owner'?'核对本轮本人完整原话和用途。'+(tool.name==='aurora_keep_evidence'?tool.description:''):
        data.kind==='finding'?'目标须为已读的独立问题或假设键。结果与覆盖范围 condition 各取同一反馈的连续原文。':
        ['support','counter'].includes(data.kind??'')?'目标须为已读的独立问题或假设键。':
        data.kind==='revision'?'修订线索需要本案新记录与已读旧原件。':
        data.kind==='retelling'?'未建立同源关系。须为不同原件，且本案原文有可核实的转述出处。':'核对已读原件、用途和原文片段。';
       throw Error('本次参数被拒绝，未执行。'+hint);
      }
     }
     if(error.code==='REVISION_CONFLICT')throw Error('依据或许可已变化。停用旧依据，只能在当前许可内重新核实。');
     if(error.code==='FORBIDDEN')throw Error('当前范围不允许此操作，停止该操作。');
    }
    throw Error('操作未确认。仅可按原操作查询已有结果，禁止重发、推定成功或要求用户代查内部回执。');
   }
   if(!ctx.isCurrent()||signal?.aborted)throw Error('CANCELLED');
   return {content:[{type:'text',text}],details:{}};
  }};
}
