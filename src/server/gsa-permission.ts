// This can only further restrict the current owner's private proposal tool.
// Selection, private material, owner, model and source grants are checked separately.
const deferred=/(?:先别|暂不|先不执行|不执行|不要执行|别执行|不生效|不要生效|未决定|没决定|不确定|保持不变|不变更|仅限本次|只限本次|只限这次|仅本次|仅这次|只在本次|只在这次|暂时不要|先不改|不要改|不用改|不要调整|不修改)/u;
export function postponesChanges(input:string){return deferred.test(input);}

const onlyRead=/(?:只|仅)(?:是|想|需|需要|要|作|做)?(?:问|读|看|解释|咨询|了解|知道|听|回答|讨论|查|核对|分析|聊聊|查看|说说|给建议)/u;
const refusal=/(?:不要|不得|不准|不许|不能|不必|不用|不再|不想|不同意|不允许|不需要|不希望|暂不|先不|不|(?<![分区识特类性个差])别|勿|禁止|无需|拒绝)/u;
const writing=/(?:起草|草拟|拟定|拟稿|写|拟|动笔|修订|生成|保存|留存|入库|落稿)/u;
const plan=/(?:稿|原文|草案|方案|计划|版本|提案|建议|内容|文档)/u;
const request=/(?:起草|拟稿|拟定|草拟|修订|改稿|(?:拟|写|给|做|新增|增补|追加|整理|准备|制定|生成|设计|更新|补充|调整).{0,24}(?:稿|草案|方案|规划|计划|行动|安排))/u;
const external=/^(?:实际|正式|直接|对外|立即|代我|替我)*(?:执行|生效|提交|发布|发出|外发|发送|发给|联系|触达|排期|办理|下单|付款|采购|通知)/u;
const change=/^(?:再|先|直接|实际)?(?:改动|修改|调整|变更|改|更新|动|碰)/u;

const unclear=/^(?:它|这|那|原有|任何|现有|一下|了|动|东西|什么|当前|之前|一切|全部|所有|原来|本次|本轮)/u;
function limitedToBusiness(clause:string,tail:string){
 if (plan.test(clause)||writing.test(clause)||refusal.test(tail))return false;
 if (external.test(tail))return true;
 if (/^.+(?:先不动|暂不动|维持不变|保持不变)$/u.test(clause))return !unclear.test(clause);
 if (/^(?:其他|其它|其余|别的).+(?:不动|不变|不改)$/u.test(clause))return true;
 // An unspecified object may refer to the draft itself.
 if (change.test(tail)){
  const object=tail.replace(change,'');
  return object.length>0&&!unclear.test(object);
 }
 return false;
}

export function allowsDraft(input:string){
 const text=input.normalize('NFKC').replace(/\s+/gu,'');
 if(!text||onlyRead.test(text))return false;
 // A quotation cannot supply the positive instruction for an exception.
 const own=text.replace(/“[^”]*”|「[^」]*」|"[^"]*"|‘[^’]*’|『[^』]*』/gu,'');
 if(own!==text&&request.test(text)&&!request.test(own))return false;
 const split=/[,。.!?;:、]/u;
 const asks=own.split(split).some(s=>!refusal.test(s)&&request.test(s));
 return text.split(split).every(clause=>{
  const part=clause.replace(/暂不排期$/u,'');
  const negative=refusal.exec(part);
  if (!negative)return !deferred.test(part);
  const tail=part.slice(negative.index+negative[0].length);
  if(asks&&limitedToBusiness(part,tail))return true;
  if(deferred.test(part)||writing.test(tail)||/(?:改|变更|更新|动它|动笔|碰|调整|留稿)/u.test(tail))return false;
  if(plan.test(tail)&&!(negative[0]==='不'&&request.test(part)&&negative.index>0&&/^(?:增加|涉及|含|依赖|超)/u.test(tail)))return false;
  if(change.test(tail)||external.test(tail))return false;
  if(negative[0]!=='不'&&!(asks&&/^重复/u.test(tail)))return false;
  return !/(?:别|勿|不要|暂不|禁止|先不|不得|不许|不用|不必|无需)$/u.test(part);
 });
}
