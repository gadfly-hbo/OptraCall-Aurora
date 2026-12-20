// Only stand-alone paragraphs deliberately marked in the saved version can be left out.
// The recipient body is derived again by Host; no arbitrary replacement text is accepted.
export function handoffBody(body:string){
 const lines=body.split(/\r?\n/u);
 const marked=(s:string)=>/^\s*【内部背景】\s*\S/u.test(s);
 const removed=lines.filter(marked);
 return {removed,body:removed.length?lines.filter(s=>!marked(s)).join('\n').trim():body};
}
