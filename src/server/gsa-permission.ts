// This can only further restrict the current owner's private proposal tool.
// Selection, private material, owner, model and source grants are checked separately.
const deferred=/(?:先别|暂不|先不执行|不执行|不要执行|别执行|不生效|不要生效|未决定|没决定|不确定|保持不变|不变更|仅限本次|只限本次|只限这次|仅本次|仅这次|只在本次|只在这次|暂时不要|先不改|不要改|不用改|不要调整|不修改)/u;
export function postponesChanges(input:string){return deferred.test(input);}

const onlyRead=/(?:只|仅)(?:是|想|需|需要|要|作|做|帮忙|帮我|请你|希望|给我)*(?:问|读|看|解释|咨询|了解|知道|听|回答|讨论|查|搜|检索|核对|核实|确认|分析|聊|说|给建议)/u;
const query=/(?:^|[,。.!?;:])(?:请|再|现在|先|帮我|麻烦|重新|只|仅)*(?:问|答|查|搜|核查|核实|核对|检索|说说|解释|看看|读|重读|检查|告诉|了解|咨询)|[?]|(?:什么|哪里|哪些|多少|是否|如何|怎么|吗|为何)/u;
const request=/(?:起草|拟稿|拟定|草拟|修订|改稿|提建议|交给|分组|预留|(?:再加|新增|增加).{0,10}(?:项|任务)|(?:拟|写|给|做|新增|增补|追加|整理|准备|制定|生成|设计|更新|补充|调整).{0,24}(?:稿|草案|方案|规划|计划|行动|安排))/u;
const refusal=/(?:不要|不得|不准|不许|不能|不必|不用|不再|不想|不同意|不允许|不需要|不希望|暂不|先不|不|(?<![分区识特类性个差])别|勿|禁止|无需|拒绝)/u;
const draft=/(?:稿|原文|草案|方案|计划|版本|提案|建议|内容|文档|起草|写|拟|动笔|修订|生成|保[存留]|落盘|留痕|存|入库|记录)/u;
const external=/^(?:实际|正式|直接|对外|立即|代我|替我)*(?:执行|生效|提交|发布|发出|外发|发送|发给|联系|触达|排期|办理|下单|付款|采购|通知)/u;
const change=/^(?:再|先|直接|实际)?(?:改动|修改|调整|变更|改|更新|动|碰|调)/u;
const unclear=/^(?:它|这|那|原有|任何|现有|一下|了|动|东西|什么|当前|之前|一切|全部|所有|原来|本次|本轮|啊|呀|吧|哦|哈|呢|嘛|啦|哟|噢|一动|一改|一碰)/u;

function limitedToBusiness(clause:string,tail:string){
 if(draft.test(clause)||refusal.test(tail))return false;
 if(external.test(tail)||/^重复(?:做|处理|办理)/u.test(tail))return true;
 const subject=clause.replace(/^(?:但|现在|先|暂时|目前|请|还是|这次|仍然|暂)*/u,'')
  .replace(/(?:先|暂时|暂|保持|维持)?不(?:动|变|改)$/u,'');
 if(subject&&subject!==clause&&!unclear.test(subject)&&/不(?:动|变|改)$/u.test(clause))return true;
 const object=tail.replace(change,'');
 return change.test(tail)&&!!object&&!unclear.test(object);
}

export function allowsDraft(input:string){
 const text=input.normalize('NFKC').replace(/\s+/gu,'');
 if(!text||onlyRead.test(text))return false;
 // Quoted examples cannot supply the positive request. A read alone never implies a change.
 const own=text.replace(/“[^”]*”|「[^」]*」|"[^"]*"|‘[^’]*’|『[^』]*』/gu,'');
 const split=/[,。.!?;:、]|但是?|不过/u;
 const asks=own.split(split).some(s=>!refusal.test(s)&&request.test(s));
 if(!asks&&(query.test(own)||own!==text&&request.test(text)))return false;
 return text.split(split).every(clause=>{
  const part=clause.replace(/暂不排期$/u,'').replace(/不知道|不确定性/gu,'');
  // Inspect every veto, including ones following a conjunction or a business restriction.
  const negatives=[...part.matchAll(new RegExp(refusal,'gu'))];
  if(!negatives.length)return !deferred.test(part);
  return negatives.every(m=>{
   const tail=part.slice(m.index+m[0].length);
   if(asks&&limitedToBusiness(part,tail))return true;
   if(m[0]!=='不'||deferred.test(part)||external.test(tail)||change.test(tail))return false;
   if(request.test(part)&&m.index>0&&/^(?:增加|涉及|含|依赖|超)/u.test(tail)&&!refusal.test(tail))return true;
   return !!tail&&!draft.test(tail)&&!/(?:改|变更|更新|动它|动笔|碰|调整)/u.test(tail);
  });
 });
}
