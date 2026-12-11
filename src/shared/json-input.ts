/** JSON.parse owns grammar; this bounded lexical pass rejects duplicate decoded members. */
export function parseStrictJson(bytes:Uint8Array):unknown {
 if(bytes[0]===239&&bytes[1]===187&&bytes[2]===191)throw new SyntaxError('UTF8 BOM');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),value:unknown=JSON.parse(text);
 const stack:({kind:'object';keys:Set<string>;expectKey:boolean}|{kind:'array'})[]=[];
 for(const match of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],]/gu)){
  const token=match[0];
  if(token==='{')stack.push({kind:'object',keys:new Set(),expectKey:true});
  else if(token==='[')stack.push({kind:'array'});
  else if(token==='}'||token===']')stack.pop();
  else {const frame=stack.at(-1);if(frame?.kind==='object'){
   if(token===',')frame.expectKey=true;
   else if(frame.expectKey){const key=JSON.parse(token) as string;if(frame.keys.has(key))throw new SyntaxError('Duplicate JSON member');frame.keys.add(key);frame.expectKey=false;}
  }}
 }
 return value;
}
