// This can only further restrict the current owner's private proposal tool.
// Selection, private material, owner, model and source grants are checked separately.
const deferred=/(?:先别|暂不|先不执行|不执行|不要执行|别执行|不生效|不要生效|未决定|没决定|不确定|保持不变|不变更|仅限本次|只限本次|只限这次|仅本次|仅这次|只在本次|只在这次|暂时不要|先不改|不要改|不用改|不要调整|不修改)/u;
export function postponesChanges(input:string){return deferred.test(input);}

const onlyRead=/^(?:只|仅)供参考|(?:只|仅)[^,。.!?;:、]{0,10}(?:对比|问|答复|读|看|解释|咨询|了解|知道|听|回答|讨论|查|搜|检索|核对|核实|核查|确认|分析|聊|说|给建议|提建议)/u;
const question=/[?]|能不能|什么|哪里|哪些|哪个|多少|是否|如何|怎么|怎样|吗|为何|何时|何处|几份|谁|是不是|有没有|对不对/u;
const inquiry=/(?:讲一下|讲讲|讲解|查询|搜|核实|检索|问|答复|告诉|解释|查查|看一下|看看|查一下|说说|了解|咨询|查下|确认一下|分析一下)|^(?:核查|核对|检查|查|读|重读|查看|看下|看一看|看|分析|介绍|说明|说一下|确认下|讲讲)/u;
const request=/(?:起草|拟稿|拟定|草拟|修订|改稿|起.{1,24}稿|把.{0,8}稿.{0,12}改|改到.{1,10}(?:份|稿|版)里|提建议|(?:加|新增|增加).{0,10}(?:项|任务)|(?:拟|写|给|做|新增|增补|追加|整理|准备|制定|生成|设计|更新|补充|调整).{0,24}(?:稿|草案|方案|规划|计划|行动|安排))/u;
function predicate(clause:string){
 return clause.replace(/^(?:我想|想要|我只想|请|你|您|希望|再|先|帮我|给我先|帮忙|麻烦|劳烦|烦请|替我|现在|重新|继续|一下|就|直接|还|仅|只|能否|能|可以|本轮|这轮|这次)+/u,'').replace(/^(?:在.{1,12}?(?:上|里|下)|按.{1,12}?变化)/u,'');
}
const refusal=/(?:不要|不得|不准|不许|不能|不必|不用|不再|不想|不同意|不允许|不需要|不希望|暂不|先不|不|(?<![分区识特类性个差])别|勿|禁止|无需|拒绝)/u;
const draft=/(?:稿|原文|草案|方案|计划|版本|提案|建议|内容|文档|起草|写|拟|动笔|修订|生成|保[存留]|落盘|留痕|存|入库|记录)/u;
const external=/^(?:实际|正式|直接|对外|立即|代我|替我)*(?:(?:向|给|对).{1,12}?)?(?:执行|生效|提交|发布|发出|外发|发送给|发送|发货|发邮件|发通知|发消息|交给|发给|联系|触达|排期|办理|下单|付款|采购|通知)/u;
const change=/^(?:再|先|直接|实际)?(?:改动|修改|调整|变更|改|更新|动|碰|调)/u;
const unclear=/^(?:它|这|那|原有|任何|现有|一下|了|动|东西|什么|当前|之前|一切|全部|所有|原来|本次|本轮|啊|呀|吧|哦|哈|呢|嘛|啦|哟|噢|一动|一改|一碰)/u;

function limitedToBusiness(clause:string,tail:string){
 if(refusal.test(tail))return false;
 // One negation can govern more than one verb. Only a complete list of
 // external actions qualifies, never just an external prefix.
 const transfer=tail.replace(/^(?:将|把)(?:这份|那份|当前|该|本次|这个|最终)?(?:草稿|稿子|草案|方案|计划|提案|文稿|审阅稿|初稿|稿件)/u,'');
 if(external.test(transfer))return transfer.split(/或者|以及|并且|同时|而且|[、或及和并且再]/u).every(operation=>{
  const verb=operation.replace(external,'');
  if(verb===operation)return false;
  if(!verb||/^(?:这份|那份|当前|该|本次|这个|最终)?(?:草稿|稿子|草案|方案|计划|提案|文稿|审阅稿|初稿|稿件)$/u.test(verb))return true;
  // Only recipient-bearing verbs can be followed by an unstructured address.
  return /(?:联系|发给|交给|触达|通知|发送给)$/u.test(operation.slice(0,-verb.length))&&
   /^[\p{Letter}\p{Number}·]{1,16}$/u.test(verb)&&!draft.test(verb)&&!change.test(verb);
 });
 if(draft.test(clause))return false;
 // A specific resource restriction does not ask to change the draft.
 if(!/(?:改|存|动笔|编辑|调整|更新|变更|删|清空|撤|抹|重做|修正|撤回|撤销|建|加|记|保留|动它)/u.test(tail)){
  if(/^(?:让.{1,12}着|(?:凭|靠|根据).{1,16}就.{1,12}|[共合轮混复借挪占重]用|[转拨移挪分调借]给.{1,8})$/u.test(tail)&&!unclear.test(tail))return true;
  if(/^.{1,14}[与和及、].{1,14}都(?:不|别)动$/u.test(clause)&&!unclear.test(clause))return true;
 }
 if(/都(?:不|别)动$/u.test(clause))return false;
 if(/^重复(?:做|处理|办理)/u.test(tail))return true;
 const subject=clause.replace(/^(?:但|现在|先|暂时|目前|请|还是|这次|仍然|暂)*/u,'')
  .replace(/(?:先|暂时|暂|保持|维持)?不(?:动|变|改|调整|修改|变更)$/u,'');
 if(subject&&subject!==clause&&!unclear.test(subject)&&/不(?:动|变|改|调整|修改|变更)$/u.test(clause))return true;
 const object=tail.replace(change,'');
 return change.test(tail)&&!!object&&!unclear.test(object);
}

export function allowsDraft(input:string){return check(input,false);}
export function explicitlyDrafts(input:string){
 // Local separation needs an independent owner instruction, not a reported wish.
 return check(input,true);
}
function check(input:string,explicit:boolean){
 // Parallel limits must each pass, with or without a comma.
 const text=input.normalize('NFKC').replace(/\s+/gu,'')
  .replace(/(?:并且|而且|同时|以及|也|且|又|和|或|并|、)(?=(?:暂时?|先|仍然)?(?:不|别|勿|拒绝|禁止|无需))/gu,',');
 if(!text)return false;
 // Quoted examples cannot supply the positive request. A read alone never implies a change.
 const own=text.replace(/“[^”]*”|「[^」]*」|"[^"]*"|‘[^’]*’|『[^』]*』/gu,'');
 const split=/[,。.!?;:]|但是?|不过/u;
 // A verb inside a search object is not an instruction. A separate imperative may
 // follow a question, but an interrogative does not authorize its own answer.
 const clauses=own.split(/[,。.!;:、]|(?<=\?)|但是?|不过/u).map(predicate);
 // For a local exception require the request to lead its own sentence.
 // A comma or colon in reported speech cannot start that sentence.
 const instructions=explicit?own.split(/[。.!;\n]|(?<=\?)/u).map(s=>predicate(s.split(/[,:、]/u)[0]!)):clauses;
 const asks=instructions.some(s=>(!explicit||/^(?:今天)?(?:直接)?(?:请|帮我)?(?:起草|拟|草拟|修订|写|制定|生成|调整|改稿|准备|设计|更新|补充|整理|新增|追加)/u.test(s))&&!question.test(s)&&!refusal.test(s)&&(
  !inquiry.test(s)&&request.test(s)||
  /(?:再|并|后)(?:请|帮我)?(?:起草|拟|写|修订|提建议|分组|安排|预留|规划|追加|新增)/u.test(s)
 ));
 // A named scope or the owner's own decision can accompany an explicit
 // drafting request. A read-only instruction to the assistant still vetoes it.
 const access=asks?text.replace(/(?:只|仅)看《[^》]{1,60}》|我(?:只|仅)看[^,。.!?;:、]{1,16}(?:决定|定.{1,6}(?=[,。.!?;:、]|$))/gu,
  s=>draft.test(s)?s:''):text;
 if(explicit&&!asks||onlyRead.test(access))return false;
 if(!asks&&(clauses.some(s=>question.test(s)||inquiry.test(s))||own!==text&&draft.test(text)))return false;
 return text.split(split).every(clause=>{
  const resource=asks&&!draft.test(clause);
  const part=(resource?clause.replace(/能不能/gu,'').replace(/给别组/gu,'给其他组'):clause)
   .replace(/暂不排期$/u,'').replace(/不知道|不确定性/gu,'');
  // Inspect every veto, including ones following a conjunction or a business restriction.
  const negatives=[...part.matchAll(new RegExp(refusal,'gu'))];
  if(!negatives.length)return !deferred.test(part);
  return negatives.every(m=>{
   const tail=part.slice(m.index+m[0].length);
   if(asks&&limitedToBusiness(part,tail))return true;
   if(m[0]!=='不'||deferred.test(part)||external.test(tail)||change.test(tail))return false;
   if(request.test(predicate(part))&&m.index>0&&/^(?:增加|涉及|含|依赖|超)/u.test(tail)&&!refusal.test(tail))return true;
   return !!tail&&!draft.test(tail)&&!/(?:改|变更|更新|动它|动笔|碰|调整)/u.test(tail);
  });
 });
}
