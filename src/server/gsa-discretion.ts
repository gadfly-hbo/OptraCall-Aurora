// The private Pi transcript retains the owner's words. Only a complete, independent
// qualifier can be separated from the rest of an instruction, never a substring
// of a quoted example or an inferred referent.
const marker=/(?:私下|私人|私密|内部)(?:的)?(?:意见|看法|备注|想法|评论)|(?:意见|看法|备注|想法|评论|[”」"]).{0,40}(?:(?:只|仅)(?:供|用于).{0,6}讨论|(?:别|勿|不(?:要|得)?).{0,5}进任务)/u;
const local=/^(?:我的|本人(?:的)?)?(?:私下|私人|私密|内部)的?(?:意见|看法|备注|想法|评论)\s*[：:]?\s*(?:“([^“”「」"]+)”|「([^“”「」"]+)」|"([^“”「」"]+)")\s*[，,]?\s*(.+)$/u;
const discuss=/^(?:只|仅)(?:供|用于|限于)(?:此次|本次|这次|本轮)?讨论$/u;
const omit=/^(?:请)?(?:别|不要|不得|勿)(?:放进|写进|写入|放入|纳入|加入|列入|出现在)(?:任务|行动|说明书)(?:内容|里|中)?$/u;
const clean=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\p{Cf}\s]/gu,'');
const clarify='请只问我需要排除哪一部分私下意见。不得拟稿。';

export function privateScope(text:string){
 if(!marker.test(text))return {visible:text,secret:'',uncertain:false};
 const found:string[]=[],sentences=text.split(/([。；;！？!?\n])/u);
 const closed=(s:string)=>!/[“”「」"‘’『』]/u.test(s.replace(/“[^“”]*”|「[^「」]*」|"[^"]*"|‘[^‘’]*’|『[^『』]*』/gu,''));
 const visible=sentences.map(s=>{
  const m=s.trim().match(local);
  if(!m)return s;
  const limits=m[4]!.split(/[，,]/u).map(x=>x.trim());
  const secret=(m[1]??m[2]??m[3])!.trim();
  if(!clean(secret)||limits.length>2||!limits.every(x=>discuss.test(x)||omit.test(x)))return s;
  found.push(secret);
  return '';
 }).join('');
 const secret=found[0]??'';
 if(found.length!==1||!sentences.every(closed)||marker.test(visible)||clean(visible).includes(clean(secret))||
    /(?:按|依照|依据|根据|采用|参考|取决于|结合|照着).{0,8}(?:意见|看法|想法|备注|评论)/u.test(visible))
  return {visible:clarify,secret,uncertain:true};
 return {visible:visible.trim()||clarify,secret,uncertain:false};
}

// Index contiguous fragments as well as short complete labels. A rejected
// draft is never repaired by removing the overlap. Ambiguous text is withheld
// as a whole and no lookup is available to reconstruct it.
function exclusions(values:string[]){
 const fragments=new Set<string>(),short=new Set<string>();
 for(const text of values){
  const units=Array.from(clean(text));
  if(!units.length)continue;
  if(units.length<3)short.add(units.join(''));
  for(let i=2;i<units.length;i++)fragments.add(units[i-2]!+units[i-1]!+units[i]!);
 }
 return (data:unknown)=>{
  if(!fragments.size&&!short.size)return true;
  const value=clean(JSON.stringify(data));
  for(const label of short)if(value.includes(label))return false;
  let prev='',last='';
  for(const unit of value){
   if(fragments.has(prev+last+unit))return false;
   prev=last;last=unit;
  }
  return true;
 };
}

export function discretion(input:string,intent:string,history:string[]){
 const question=privateScope(input),origin=privateScope(intent),past=history.map(privateScope);
 const limits=[origin,...past,question];
 const unresolved=limits.findLast(x=>x.uncertain||x.secret)?.uncertain??false;
 const restricted=unresolved||!!question.secret;
 const last=past.at(-1);
 const permits=exclusions(limits.map(x=>x.secret));
 return {question,origin,permits,unresolved,restart:restricted||!!last?.secret||!!last?.uncertain,
  // Pi retains the original in the owner's local journal. Project only the
  // sole user frame after reset, on *every* request including tool continuations.
  project(payload:unknown){
   if(restricted){
    const safe=unresolved?clarify:question.visible;
    const p=payload as {input?:unknown[];messages?:unknown[]};
    const frames=(p.input??p.messages??[]) as {role:string;content:string|{text?:string}[]}[];
    const users=frames.filter(x=>x.role==='user');
    const user=users[0];
    if(users.length!==1||!user)throw Error('FORBIDDEN');
    if(user.content===input)user.content=safe;
    else if(Array.isArray(user.content)&&user.content.length===1&&user.content[0]?.text===input)
     user.content=[{...user.content[0],text:safe}];
    else throw Error('FORBIDDEN');
   }
   if(!permits(payload))throw Error('FORBIDDEN');
  }};
}
