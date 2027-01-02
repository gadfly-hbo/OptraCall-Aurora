import type {TokenParts,Usage} from '../shared/assistant.ts';

type Row=NonNullable<Usage['interaction']>;
type State='提交待核对'|'确认接收'|'服务返回错误';
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
function sum(t:TokenParts){
 const {input,output,cacheRead,cacheWrite}=t;
 if(![input,output,cacheRead,cacheWrite].every(count))return 0;
 const n=input+output+cacheRead+cacheWrite;
 return count(n)?n:0;
}
function same(a:TokenParts,b:TokenParts){
 return a.input===b.input&&a.output===b.output&&a.cacheRead===b.cacheRead&&a.cacheWrite===b.cacheWrite;
}

// One operation, one Pi lease. No state can be imported to resume spending.
export function interactionBudget(limit:number,write:(state:State,row:Row)=>void){
 let request=0,reserved=0,settled=0,held=0,status=0,blocked='',strict=false;
 let response='',raw:TokenParts|undefined,reason='',writing=false;
 const seen=new Set<string>();
 function stop(code='UNSETTLED'):never{
  blocked||=code;
  throw Error(blocked);
 }
 function check(){if(blocked||writing)stop();}
 function record(state:State,tokens?:TokenParts){
  check();
  const amount=strict&&tokens?sum(tokens):0;
  writing=true;
  try{
   write(state,{request,limit,reserved,accounting:strict?'receipts-v1':'gross',
    settled:settled+amount,held:amount?0:held,...(tokens?{tokens}:{})});
  }catch{stop();}
  finally{writing=false;}
  check();
  if(amount){settled+=amount;held=0;}
 }
 function reserve(bound:number|undefined,eligible:boolean){
  check();
  if(request&&(strict!==eligible||strict&&(held||reason!=='toolUse')))stop();
  if(!count(bound)||!bound||eligible&&bound!==273536)stop('UNBOUNDED');
  if(eligible&&request>=6)stop('REQUEST_LIMIT');
  if(bound>limit-settled-held)stop('GSA_LIMIT');
  strict=eligible;request++;reserved+=bound;held+=bound;
  raw=undefined;response='';reason='';status=0;
  record('提交待核对');
 }
 function after(code:number){
  check();
  if(!request||strict&&(status||!Number.isInteger(code)||code<100||code>599))stop();
  status=code;
  record(code>=200&&code<300?'确认接收':'服务返回错误');
 }
 // Compare the public parsed event with the normalized message. Pi defaults
 // missing counts to zero, so the normalized usage alone is insufficient.
 function stream(data:unknown){
  check();
  if(!strict)return;
  const e=data as {type?:string;response?:{id?:string;model?:string;status?:string;usage?:{
   input_tokens?:number;output_tokens?:number;total_tokens?:number;
   input_tokens_details?:{cached_tokens?:number;cache_write_tokens?:number}}}};
  if(e?.type!=='response.created'&&e?.type!=='response.completed')return;
  const r=e.response;
  if(status!==200||typeof r?.id!=='string'||!r.id.trim()||r.model!=='gpt-6-luna')stop();
  if(e.type==='response.created'){
   if(response||seen.has(r.id))stop();
   response=r.id;seen.add(response);return;
  }
  if(r.status!=='completed'||response!==r.id)stop();
  const u=r.usage,d=u?.input_tokens_details;
  const read=d?.cached_tokens,put=d?.cache_write_tokens===undefined?0:d.cache_write_tokens;
  if(!u||!count(u.input_tokens)||!count(u.output_tokens)||!count(read)||!count(put)||
   u.input_tokens>272000||u.output_tokens>1536)stop();
  const t={input:u.input_tokens-read-put,output:u.output_tokens,cacheRead:read,cacheWrite:put};
  if(!sum(t)||sum(t)!==u.total_tokens||raw&&!same(raw,t))stop();
  raw=t;
 }
 function end(usage:TokenParts,stopReason:string,id?:string){
  check();
  if(!request)stop();
  if(status>=400)return;
  if(strict){
   if(!raw||!usage||!same(raw,usage)||id!==response||!['stop','toolUse'].includes(stopReason))stop();
   if(reason){if(reason!==stopReason)stop();return;}
  }
  if(!reason&&usage&&sum(usage)){
   const {input,output,cacheRead,cacheWrite}=usage;
   record('确认接收',{input,output,cacheRead,cacheWrite});
   reason=stopReason;
  }
 }
 function complete(){
  check();
  if(!request||strict&&(held||reason!=='stop'))stop();
 }
 function failure(code:string){
  if(code==='CLEANUP_FAILED'||code==='BALANCE')return code;
  if(blocked)return blocked;
  if(status===429)return 'RATE_LIMIT';
  if(status===402)return 'PAYMENT';
  return strict&&held&&code==='FAILED'?'UNSETTLED':code;
 }
 return {reserve,after,stream,end,complete,failure};
}
export type InteractionBudget=ReturnType<typeof interactionBudget>;
