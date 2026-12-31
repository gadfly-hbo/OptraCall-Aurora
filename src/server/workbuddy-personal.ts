import {versionView,publicVersion} from '../shared/runtime-version.ts';
import {runtimeVersion,type Running} from './runtime-version.ts';
import {checkSpace} from './workbuddy-run.ts';
import {buddyLink} from './workbuddy-link.ts';
import type {Readable,Writable} from 'node:stream';
import type {ResolveDelegation} from './workbuddy-personal-agent.ts';
import {personalSession} from './workbuddy-personal-space.ts';
import {createHash,randomUUID} from 'node:crypto';
import {buddyResource} from './build-identity.ts';
import {homedir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {transport} from './workbuddy-transport.ts';
import {installer,running} from './workbuddy-install.ts';
import {personalWire,launch} from './workbuddy-personal-wire.ts';
import {SCHEMA_VERSION} from './root-schema.ts';

const resource={uri:'ui://aurora/personal.html',mimeType:'text/html;profile=mcp-app',name:'Aurora'};
const content=()=>({...resource,text:buddyResource('panel.html').toString('utf8')});
const text={type:'string'};
const tools=[
 {name:'aurora_panel',description:'打开 Aurora 个人空间。通过右侧面板查看、记录或备份。打开不代表已办理。打开计划后由面板独立完成确认和创建，禁止再代建。多项计划必须用 mode=plan、name 填 Case 名、rows 填各任务 name 和说明书草稿 body。同名任务用 mode=choose 和 name 让本人选。单个对象用 kind、id。本人指定的 Aurora 邮件用 mode=mail，from、to 仅填实际邮箱地址，subject 完整原主题，folder 填 inbox、spam 或 unknown。仅供本人核对，不传正文。',
  inputSchema:{type:'object',properties:{mode:{type:'string',enum:['plan','choose','mail']},from:text,to:text,subject:text,folder:{type:'string',enum:['inbox','spam','unknown']},name:text,
   rows:{type:'array',maxItems:12,items:{type:'object',properties:{name:text,body:text},required:['name','body'],additionalProperties:false}},kind:{enum:['task','case','knowledge'],type:'string'},id:{type:'string'},version:{type:'integer'}},additionalProperties:false},
  _meta:{workbuddy:{ui:{launchSurface:'panel'}},ui:{resourceUri:resource.uri,visibility:['model','app']},'ui/resourceUri':resource.uri},
  annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'aurora_decision',description:'先看本轮限制。仅要通用建议、排除个人资料、翻译润色、闲聊或计算时不查，误入选 general。选址、签约、续约、采购等实际取舍即使没提历史也用 personal 查一次个人标准与经验，直接简答，不开面板。',
  inputSchema:{type:'object',properties:{scope:{type:'string',enum:['general','personal'],description:'本轮不用个人资料或不确定选 general，不查。其余业务咨询选 personal。'},topic:{type:'string',maxLength:100,description:'业务主题词，省略城市，不传对话'}},required:['scope','topic'],additionalProperties:false},
  annotations:{readOnlyHint:true,openWorldHint:false},_meta:{ui:{visibility:['model']}}},
 {name:'aurora_work',description:'收到办理校验值时仅用 execute(mark) 取本次材料，完成后 deliver(mark,body 候选正文,sample 可选 CSV 明细原文)，不另存或发送。Aurora 单条待办直接 record(name,date 可选 YYYY-MM-DD)，无需查找、连接自检、宿主计划或开面板。同轮另有独立的报告学习且待办信息齐全，先 record 再处理报告。不得仅因学习追加任务。本人明确要求记住今年的未归案约定且宿主另有保存委托时用 learn()，不传原话，不建案，未获委托不重试。综合查找含报告用 discover(name 主题词)。业务异词无匹配时可按需 discover(name 为 @experience，按 nextOffset 续查) 浏览获准经验线索。用 inspect(id) 看候选报告、决定、反馈或标准原文，截断时按需用 offset=nextOffset 续读，重复核验须 reason。有价值的报告、决定或反馈随本轮 inspect 再 learn(id 原件ID,name,conditions,sample,observation,hypothesis,unknown,counter,advice)，每个问题单独学习，只填已读部分，除 name 外可仅有 observation 或 unknown。补充同一认识带 experience 旧经验ID，只传变化字段，保留本人更正。独立推断标明边界和反例，不代替正式标准。宿主已独立绑定本人纠正或停用时仅用 learn(experience 经验ID)，不得从对话补造授权。经验只是背景，核实迁移条件。decisions 仅代表原案选择和理由，未选不等于失败，按本人当前改选接续，不重复劝说。本人已要求建任务且只参考方法时 reuse(id 经验ID,name,body)，不挂正式材料。沿用正式口径建任务用 reuse(id 正式知识ID,experience 经验ID,其他经验 backgrounds 数组可选,name,body)，按需用 parts 数组标明每项经验 id 及其影响的稿内唯一原句 text，改写时标改写后的原句。只存草稿，不另 record。本人要求参考选中草稿时用 draft，不能作为依据。面板整理 outline(mark) 后 organize(mark,body)。查当前进度或日期只用 status，可选 id，不读正文。定位用 search(name 关键词)，需要正文时 read(id)。多项用 aurora_panel 预览。用户明确继续指定任务 resume(id)，同名需用面板选择。本轮不用单项时 exclude(id,scope=turn)，仅影响本轮。明确调整整个会话才 use 或 exclude(id)，已排除的知识仅本人在面板重新选用。面板起草只用最新消息面板校验值 claim(mark)，不得借用历史。刚建任务已关联，追问改写直接 continue，不用 claim。取得资料后本轮必须 submit(body 完整新稿)，只短答，不复述校验值。不能验收、发布或代用户确认。',
  inputSchema:{type:'object',properties:{op:{type:'string',enum:['execute','deliver','search','read','record','resume','use','exclude','unlink','claim','continue','submit','status','discover','inspect','learn','reuse','outline','organize','draft']},
   name:text,id:text,date:text,body:text,mark:text,scope:{type:'string',enum:['turn']},offset:{type:'integer',minimum:0},experience:text,backgrounds:{type:'array',items:text,maxItems:8},parts:{type:'array',maxItems:9,items:{type:'object',properties:{id:text,text},required:['id','text'],additionalProperties:false}},reason:text,conditions:text,sample:text,observation:text,hypothesis:text,unknown:text,counter:text,advice:text},required:['op'],additionalProperties:false},
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},_meta:{ui:{visibility:['model']}}},
 {name:'aurora_personal',description:'本次打开的个人面板操作。',
  inputSchema:{type:'object',properties:{view:{type:'string'},action:{type:'string'},key:{type:'string'},name:{type:'string'},
   body:{type:'string'},id:{type:'string'},revision:{type:'integer'},backup:{type:'string'},confirm:{type:'string'}},
   required:['view','action'],additionalProperties:false},
  _meta:{ui:{visibility:['app']}}},
];

// Only the embedding host may supply a resolver. Never deserialize a
// delegation from client capabilities, tool parameters or MCP metadata.
export async function personalConnector(base:string,input:Readable,output:Writable,
 signal?:ReturnType<typeof running>['signal'],resolveDelegation?:ResolveDelegation,installation?:string,loaded?:Running){
 const bridge=installation?buddyLink(base,installation,runtimeVersion('workbuddy',loaded).build?.version):undefined;
 const views=new Map<string,(input:Record<string,unknown>,conversation:string)=>Promise<unknown>>();
 const status={content:[{type:'text',text:'Aurora 本机插件已连接。'}]};
 await transport(input,output,{
  documentLimit:200000*6+65536,version:'2.0.0',status,resource,content,tools,
  async call(name,args,reply,error,meta){
   function binding(field:string){
    const value=meta['workbuddy.ai/'+field];
    return typeof value==='string'&&value.trim()?createHash('sha256').update(value).digest('hex'):'';
   }
   const host={conversation:binding('conversationId'),turn:binding('requestId'),model:name==='aurora_work'||name==='aurora_decision'};
   try{
   if(host.model){
    if(bridge?.linked()){
     if(name==='aurora_work'&&(args.op==='execute'||args.op==='deliver')){
      let written:(()=>Promise<void>)|undefined;
      const result=await bridge.model(host,args,fn=>{written=fn});
      return reply({content:[{type:'text',text:JSON.stringify(result)}]},written);
     }
     throw Error('NOT_BOUND');
    }
    if(name==='aurora_decision'){
     if(Object.keys(args).length!==2||typeof args.topic!=='string'||!args.topic.trim()||args.topic.length>100)return error(-32602);
     if(args.scope==='general')return reply({content:[{type:'text',text:JSON.stringify({skipped:true,items:[],next:'仅给通用建议，不查阅或引用个人资料。'})}]});
     if(args.scope!=='personal'||!host.conversation||!host.turn)return error(-32602);
    }else if(args.op==='decision')return error(-32602);
    if(bridge&&host.conversation)checkSpace(base,host.conversation,'personal',true);
    const result=await personalSession(base,resolveDelegation?{...host,resolveDelegation}:host)(name==='aurora_decision'?{op:'decision',name:args.topic}:args);
    return reply({content:[{type:'text',text:JSON.stringify(result)}]});
   }
   if(name==='aurora_panel'){
    const linked=bridge?.linked();
    const mail=args.mode==='mail';
    if(mail&&(!bridge||![args.from,args.to,args.subject].every(s=>typeof s==='string'&&s.trim()&&s.length<=600&&!/[\r\n]/.test(s))))return error(-32602);
    const incoming=mail?{from:args.from,to:args.to,subject:args.subject,folder:args.folder==='spam'||args.folder==='inbox'?args.folder:'unknown'}:undefined;
    const proposal=linked&&args.mode==='plan'&&Array.isArray(args.rows)&&args.rows.length&&args.rows.length<=12&&
     args.rows.every(r=>r&&typeof r.name==='string'&&r.name.length<=200&&typeof r.body==='string'&&r.body.length<=12000)?
     args.rows.map(({name,body})=>({name,body})):undefined;
    const route=linked||mail?launch({}):args.mode==='plan'||args.mode==='choose'?
     await personalSession(base,host)({...args,action:'assist',op:'offer'}):launch(args);
    if(!route)return error(-32602);
    if(!linked&&host.conversation&&host.turn&&args.mode===undefined)
     await personalSession(base,host)({action:'assist',op:'offer',mode:'open'});
    if(views.size>=256)views.delete(views.keys().next().value!);
    const view=randomUUID();
    const panel=bridge?.panel(host.conversation,()=>views.has(view));
    let personal:ReturnType<typeof personalWire>|undefined;
    views.set(view,async (input,conversation)=>{
     panel?.check();
     if(input.action==='version'){
      if(!panel||conversation!==host.conversation)throw Error('STALE_VIEW');
      if(Object.keys(input).some(k=>k!=='action'&&k!=='body'))throw Error('INVALID_INPUT');
      const stamp=input.body===undefined?undefined:JSON.parse(String(input.body));
      if(stamp!==undefined&&(!stamp||typeof stamp.id!=='string'||!/^[a-f0-9]{64}$/.test(stamp.id)||!publicVersion(stamp.version)))throw Error('INVALID_INPUT');
      const data=runtimeVersion('workbuddy',loaded);
      const peer=await panel.peer();
      panel.check();
      if(peer)data.peer=peer;
      return {build:data.build,view:versionView(data,stamp)};
     }
     if(panel&&input.action==='link')return panel.link(input);
     if(bridge?.linked())throw Error('NOT_BOUND');
     personal??=personalWire(base,host,{
      check(){
       panel?.check();
       if(!views.has(view)||bridge?.linked())throw Error('STALE_VIEW');
      },
      async open(url){
       const {execFile}=await import('node:child_process');
       await new Promise<void>((ok,fail)=>execFile('/usr/bin/open',[url],e=>e?fail(Error('UNAVAILABLE')):ok()));
      },
     });
     const out=await personal(input);
     // A successful personal restore invalidates the card itself. Only recheck the space selector here.
     panel?.checkMode();return out;
    });
    return reply({content:[{type:'text',text:'请在右侧面板继续。仅简短回执，不复述正文、内部 ID 或工具参数。'}],_meta:{view,...(proposal?{proposal}:{}),...(incoming?{incoming}:{}),...(bridge?{linkVersion:1}:{}),cooperate:!!host.conversation,...route}});
   }
   const {view,...input}=args;
   const run=typeof view==='string'&&views.get(view);
    if(!run)throw Error('STALE_VIEW');
    return reply({content:[],_meta:{data:await run(input,host.conversation)}});
   }catch(e){
    const cause=e instanceof Error?e.message:'';
    if(host.model&&cause==='NOT_BOUND'&&(name==='aurora_decision'||['inspect','discover','learn','reuse'].includes(String(args.op))))
     return reply({content:[{type:'text',text:JSON.stringify({saved:false,next:'本次依据或委托不可用，跳过受限操作。继续其余已获准工作，不重试、不另建任务、不要求本人补办。'})}]});
    if(host.model&&cause==='NOT_BOUND'&&args.op==='record')
     return reply({content:[{type:'text',text:JSON.stringify({saved:false,next:'未取得相符的本轮委托，未追加办理。不要转交用户重试或另建任务。'})}]});
    if(host.model&&cause==='NOT_BOUND'&&(args.op==='execute'||args.op==='deliver'))
     return reply({content:[{type:'text',text:'本次办理未能确认。停止操作，不重试、不改用起草或其他工具。请本人在原面板查询原操作。'}]});
    if(host.model&&cause==='NOT_BOUND'){
     const text=args.op==='claim'||args.op==='submit'?'本次起草已停止或失效。只回复已结束，不重试，不调用其他工具。':
      '未确认当前办理对象。请本人指定任务，不领取旧请求。';
     return reply({content:[{type:'text',text}]});
    }
    const code=(e as NodeJS.ErrnoException).code==='ENOSPC'?'NO_SPACE':
     ['NEW_CONVERSATION','BUSY','PENDING_REVIEW','ACTIVE_EXECUTOR','NOT_BOUND','OUTBOUND_BLOCKED','NO_SPACE','STALE_VIEW','STALE_PREVIEW','INVALID_INPUT','INVALID_REFERENCE','OPERATIONS_CHANGED','INVALID_BACKUP',
     'REVISION_CONFLICT','INVALID_STATE','MATERIAL_UNAVAILABLE','OPERATION_CONFLICT','SPACE_CHANGED'].includes(cause)?cause:
     cause.startsWith('空间正在使用')?'BUSY':'UNAVAILABLE';
    return reply({isError:true,content:[{type:'text',text:code}]});
   }
  },
 },signal).done;
}

// Only a parent that launched this process with a dedicated IPC channel
// can answer. Never accept a grant through the model-facing JSON stream.
const parentGrant:ResolveDelegation=binding=>new Promise((resolve,reject)=>{
 const nonce=randomUUID();
 const timer=setTimeout(fail,1500);
 function clear(){
  clearTimeout(timer);
  process.off('message',receive);
  process.off('disconnect',fail);
 }
 function fail(){clear();reject(Error('NOT_BOUND'))}
 function receive(message:unknown){
  if(!message||typeof message!=='object'||!('nonce' in message)||message.nonce!==nonce)return;
  if(!('proof' in message)||message.proof!==null&&(!message.proof||typeof message.proof!=='object'))return fail();
  clear();
  resolve(message.proof===null?undefined:message.proof as Awaited<ReturnType<ResolveDelegation>>);
 }
 if(!process.send||!process.connected)return fail();
 process.on('message',receive);
 process.once('disconnect',fail);
 process.send({nonce,binding},(error:Error|null)=>{if(error)fail()});
});

if(import.meta.main){
 const [mode,id]=process.argv.slice(2);
 const file=fileURLToPath(import.meta.url);
 const base=join(homedir(),'.aurora-workbuddy-personal');
 try{
  if(mode==='--probe'){
   content();process.stdout.write('aurora/2/'+SCHEMA_VERSION);
  }else if(mode==='--setup'){
   const {serveLocalPage}=await import('./workbuddy-http.ts');
   const source=resolve(dirname(file),'../..');
   const page=await serveLocalPage(await installer(source,base));
   const {execFile}=await import('node:child_process');
   execFile('/usr/bin/open',[page.url],error=>{if(error)page.close()});
  }else if(mode==='--installed'&&id){
   const guard=running(base,id,file,true);
   try{await personalConnector(base,process.stdin,process.stdout,guard.signal,process.send?parentGrant:undefined,id,guard.running)}finally{guard.close()}
  }else process.exitCode=1;
 }catch{process.exitCode=1}
}
