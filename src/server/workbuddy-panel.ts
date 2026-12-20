import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';

const modes=['desk','find','note','link','current','clear','plan','cases','knowledge','draft','report'] as const;
export type Proposal={ref:string;mode:typeof modes[number];text:string;date:string;reply?:string;missing?:boolean};
export const resource={uri:'ui://aurora/workbench.html',mimeType:'text/html;profile=mcp-app',name:'Aurora 工作台'};
export function panelContent(){
  return {...resource,text:readFileSync(new URL('../workbuddy/panel.html',import.meta.url),'utf8')};
}
const properties={
  mode:{type:'string',enum:modes},
  text:{type:'string',maxLength:12000,description:'draft 或 report 为完整候选正文，其他仅关键词、标题或每行一项的任务（最多 800）。'},
  reply:{type:'string',description:'仅 draft，用户给出的随机回传码，逐字保留，未提供请省略。'},
  missing:{type:'boolean',description:'仅 report，需要补选文件原件时为 true，禁止用摘要代替原件。'},
  date:{type:'string',maxLength:24,description:'保留用户的星期或实际日期，不自行推断日期。'},
};
export const panelTools=[
  {name:'aurora_panel',description:'用户明确调用 Aurora 时打开本机工作台。desk 专用入口，find 仅查这次，note 记一项独立任务，link 选择关联，current 查看当前工作，clear 解除，plan 预览一组任务。明确要求起草任务说明书时按用户本次对话提供的内容自主起草，mode=draft，text 给候选全文。用户要求登记报告时 mode=report。工具不提供本机资料，不从文件、历史或其他工具补取。只提出请求，未查询或保存，请用户在面板继续，勿声称已办妥。',
   inputSchema:{type:'object',properties,required:['mode'],additionalProperties:false},
   _meta:{workbuddy:{ui:{launchSurface:'panel'}},ui:{resourceUri:resource.uri,visibility:['model','app']},'ui/resourceUri':resource.uri},
   annotations:{readOnlyHint:true,openWorldHint:false}},
  {name:'aurora_local_view',description:'仅打开本机确认页，不读取或办理业务。',
   inputSchema:{type:'object',properties:{...properties,ref:{type:'string'}},required:['mode','ref'],additionalProperties:false},
   _meta:{ui:{visibility:['app']}},annotations:{destructiveHint:false,openWorldHint:false}},
];

export function proposal(args:Record<string,unknown>,fromPanel:boolean):Proposal|undefined{
  const {mode,text='',date='',reply,missing}=args;
  const suggestion=mode==='draft'||mode==='report';
  if(reply!==undefined&&(mode!=='draft'||typeof reply!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(reply)))return;
  if(missing!==undefined&&(mode!=='report'||typeof missing!=='boolean'))return;
  if(suggestion&&(date||typeof text!=='string'||(!text.trim()&&!missing)))return;
  if(!modes.some(m=>m===mode)||typeof text!=='string'||text.length>(suggestion?12000:800)||typeof date!=='string'||date.length>24||
     Object.keys(args).some(k=>!Object.hasOwn(properties,k)&&!(fromPanel&&k==='ref')))return;
  const ref=fromPanel?args.ref:randomUUID();
  if(typeof ref!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(ref))return;
  return {ref,mode:mode as Proposal['mode'],text,date,...(reply?{reply}:{}),...(missing?{missing}: {})};
}

// Untrusted even when invoked by an app. The only effect is opening a fixed
// local confirmation page. The child has no MCP return channel or supplied paths.
export async function requestLocalView(intent:Proposal,epoch?:string){
  const {spawn}=await import('node:child_process');
  const python=process.env.AURORA_SEMANTICA_PYTHON;
  const child=spawn(process.execPath,[fileURLToPath(import.meta.url),'--local-view',...(process.argv[2]==='--installed'?[process.argv[3]!,epoch!]:[])],{
    detached:true,stdio:['pipe','ignore','ignore'],env:{
      HOME:process.env.HOME,PATH:'/usr/bin:/bin',AURORA_DATA_DIR:process.env.AURORA_DATA_DIR,
      AURORA_SEMANTICA_PYTHON:python&&isAbsolute(python)?python:undefined,
    },
  });
  child.stdin.on('error',()=>{});
  child.stdin.end(JSON.stringify(intent));
  await new Promise<void>((ok,fail)=>{child.once('error',fail);child.once('spawn',ok);});
  child.unref();
}
