import type {Access} from '../../../src/shared/agent-mail-access.ts';
import {verifyChart,verifyWorkbook} from './agent-mail-artifact.ts';
import {ensure} from '../../../src/server/market-protocol.ts';
export function sandboxPlan(x:Access){
 const c=x.compute;
 ensure(c&&Object.keys(c).sort().join()==='engine,local,visibility'&&c.local===true&&
  ['python','node','shell'].includes(c.engine)&&['local','aggregate','model'].includes(c.visibility)&&
  (c.visibility==='aggregate'||!x.share)&&!x.query);
 return c;
}

// Reject even small changes to a single published count, including the totals.
export function checkDifferences(previous:number[][],counts:number[]){
 ensure(counts.length===10&&counts.every(Number.isSafeInteger));
 for(const old of previous)ensure(old.length===counts.length&&old.every((n,i)=>n===counts[i]||Math.abs(n-counts[i]!)>=10));
}

// The only local rollup. No free-form dimensions, filters, labels or overlapping subgroups.
export function rollup(raw:string){
 const lines=raw.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
 ensure(lines.shift()==='store,purchased');
 const groups=['A','B','C','D'].map(group=>({group,n:0,k:0}));
 for(const line of lines){
  ensure(/^[A-D],[01]$/.test(line));
  const g=groups[line.charCodeAt(0)-65]!;
  g.n++;g.k+=Number(line[2]);
 }
 ensure(groups.every(g=>g.n>=10));
 groups.push({group:'total',n:lines.length,k:groups.reduce((n,g)=>n+g.k,0)});
 return groups.map(({group,n,k})=>[group,n,k,Math.round(k*10000/n)/100]);
}
export async function decodeProduct(name:string,value:string){
 ensure(['report.md','result.csv','chart.png','result.xlsx'].includes(name)&&typeof value==='string');
 const b=Buffer.from(value,'base64');
 ensure(b.length>0&&b.length<=500000&&b.toString('base64')===value);
 if(name.endsWith('.xlsx'))await verifyWorkbook(b);
 else if(name.endsWith('.png'))verifyChart(b);
 else ensure(!new TextDecoder('utf-8',{fatal:true}).decode(b).includes('\0'));
 return b;
}

import {digest} from '../../../src/server/market-protocol.ts';
import {readSource,saveArtifact,inspectDirectory} from './agent-mail-resources.ts';
import {guest,verifyGuest} from './agent-mail-guest.ts';
import type {accessService} from './agent-mail-access.ts';
import type {ToolSession} from './agent-mail-tools.ts';

type Rights=ReturnType<ReturnType<typeof accessService>['resolve']>;
// A failed disclosure consumes the attempt without granting either output channel.
export function totalsGate(raw:string,disclose:(counts:number[])=>void){
 const rows=rollup(raw);
 let attempted=false,approved=false;
 return {
  read(){
   ensure(!attempted);attempted=true;
   disclose(rows.flatMap(row=>[Number(row[1]),Number(row[2])]));
   approved=true;return rows;
  },
  exportRows(){ensure(approved);return rows;}
 };
}

export function calculation(root:string,notice:string,rights:Rights,policy:()=>void){
 const {initial,choice}=rights,c=sandboxPlan(choice);
 const vm=initial.find(x=>x.kind==='guest'),out=initial.find(x=>x.kind==='output');
 const input=initial.find(x=>['folder','file','dataset','privateData'].includes(x.kind));
 ensure(input&&vm&&out&&input.files.length>0&&initial.length===3);
 ensure(c.visibility==='model'?['folder','file'].includes(input.kind):input.files.length===1&&
  (input.kind==='dataset'||input.kind==='privateData'&&c.visibility==='local'));
 const names=input.files.map(f=>f.name.normalize('NFC').toLowerCase());
 ensure(new Set(names).size===names.length&&names.every(n=>n.endsWith('.csv')));
 verifyGuest(vm.location,vm.identity);
 const guard=()=>{policy();rights.check();};
 function snapshot(){
  guard();ensure(inspectDirectory(out!.location)===out!.identity);
  const data=names.map((_,i)=>readSource(input!,i));
  ensure(data.reduce((n,s)=>n+Buffer.byteLength(s),0)<=400000);
  return data;
 }
 const data=snapshot(),visible=c.visibility==='model';
 const summary=c.visibility==='aggregate'?totalsGate(data[0]!,rights.disclose):undefined;
 const machine=guest(vm.location,vm.identity,c.engine,data.map(s=>Buffer.from(s).toString('base64')),guard);
 const audit=(x:string)=>rights.log(notice.slice(0,8)+' · '+x);
 let ran=false,complete=false,failed=false;
 let selected:{name:string;sha256:string;sizeBytes:number;base64:string}|undefined;
 function retain(file:string,b:Buffer,share:boolean){
  snapshot();
  const name=saveArtifact(root,notice,b,file.split('.')[1]!,out);
  rights.retain(name,b,true,out!.id);
  if(share)selected={name:file,sha256:digest(b),sizeBytes:b.length,base64:b.toString('base64')};
 }
 const session:ToolSession={guard,trace:audit,close:machine.close,tools:[{
  name:'run_guest',description:'在本单隔离 Linux 中用 '+c.engine+' 运行代码，工作目录 /task。file 留空，或填写要保存的一个完整文件 result.xlsx、result.csv、report.md 或 chart.png。禁止联网和新增依赖。每次最多45秒，输出32 KiB。'+(visible?'可根据输出纠正。':'原始行、文件、错误和日志不返回模型。'),
  properties:{code:{type:'string'},file:{type:'string'}},required:['code','file'],
  async run({code,file},signal){
   ensure(typeof code==='string'&&typeof file==='string'&&(visible?!failed:!ran));
   snapshot();ran=true;
   try{
    const r=await machine.run(code,file,signal);
    signal.throwIfAborted();snapshot();
    if(r.file){
     const checked=await decodeProduct(file,r.file);
     signal.throwIfAborted();retain(file,checked,false);
    }
    complete=r.code===0&&(!file||!!r.file);
    audit(complete?'隔离计算完成':'隔离计算未完成');
    if(visible)return JSON.stringify({exit:r.code,output:r.output,saved:r.file?file:''});
   }catch(e){
    failed=true;audit('隔离计算受阻');
    if(visible)throw e;
   }
   return '本机计算已提交。日志、文件和完成情况仅在接单端核对。';
  }
 }]};
 if(summary)session.tools.push({name:'approved_totals',description:'仅取得已审核的门店 A–D 与合计，列为店、访客、首购人数、首购率百分数（两位）。不可更改分组或重复查询。',properties:{},required:[],async run(){
  snapshot();const approved=summary.read();
  audit('核准汇总已读');return JSON.stringify(approved);
 }});
 const instructions=[
  '本单必须实际调用 aurora MCP 的 run_guest，参数 code 是完整 '+c.engine+' 代码，file 是成果文件名或空字符串。工作目录 /task。输入 /input/1.csv 至 /input/'+data.length+'.csv 只读。客体无网络。可使用 Python xlsxwriter。不得安装新依赖。',
  visible?'根据工具的输出自行复核、纠错。成果默认只留 Mini，用户核准后才能逐件分享。':'仅可在客体处理本机 CSV。只允许一次脚本提交。模型不能读取行、日志或脚本输出。任何脚本成果仅留 Mini。',
  summary?'另须调用 approved_totals 获取已核准汇总。CSV 固定字段 store,purchased，A–D 每行一名访客，1 为首购。市场自动回传只含固定说明和 Host 汇总 CSV，报告仅留本机。':'',
  '不要在正文中嵌入二进制或交付协议。首行仅写【交付】或【阶段交付】，次行起写核对报告，区分实际证据与未核项。'
 ].filter(Boolean).join('\n');
 function process(text:string){
  snapshot();
  const approved=summary?.exportRows();
  ensure(ran&&(approved||complete&&!failed)&&/^【(?:阶段)?交付】\r?\n\S/u.test(text.trim())&&Buffer.byteLength(text)<=90000);
  const stage=text.trim().startsWith('【阶段交付】');
  const body=text.trim().slice(text.trim().indexOf('\n')+1)+'\n\n隔离计算 · Alpine 3.25.1 · '+c.engine+' · '+(summary?'仅核准汇总，脚本状态和产物只在接单端核对':visible?'获准模型读取':'仅本机');
  if(approved)retain('result.csv',Buffer.from(['store,visitors,purchased,percent',...approved.map(row=>row.join(','))].join('\n')+'\n'),choice.share);
  const name=saveArtifact(root,notice,Buffer.from(body),'md',out);
  rights.retain(name,body,stage,out!.id);
  if(!choice.share)return null;
  ensure(summary&&selected);
  return JSON.stringify({contract:'aurora.delivery/1',title:'隔离计算成果',summary:'按核准范围仅回传固定汇总',kind:stage?'stage':'final',body:'按门店 A–D 核准的访客数、首购人数、首购率（%）及合计。脚本产物与日志仅留 Mini。',files:[selected]});
 }
 return {calculated:true,session,instructions,process,status:()=>ran?'隔离计算 · 已请求':'隔离计算 · 未运行'};
}
