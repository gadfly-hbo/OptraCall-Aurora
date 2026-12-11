/** RFC 8785 JSON canonicalization for already parsed JSON. Never applies toJSON,
 * Unicode normalization, locale sorting or the older BE02 request digest. */
export function canonicalJson(value:unknown):string {
 const active=new Set<object>();let nodes=0;
 function string(s:string){if(/[\uD800-\uDFFF]/u.test(s))throw new TypeError('Invalid JSON Unicode');return JSON.stringify(s);}
 function visit(x:unknown,depth:number):string{
  if(++nodes>100000||depth>64)throw new TypeError('JSON structure limit');
  if(x===null)return 'null';if(typeof x==='string')return string(x);
  if(typeof x==='boolean')return JSON.stringify(x);
  if(typeof x==='number'){if(!Number.isFinite(x))throw new TypeError('Invalid JSON number');return JSON.stringify(x);}
  if(typeof x!=='object'||active.has(x))throw new TypeError('Not JSON');
  const array=Array.isArray(x),proto=Object.getPrototypeOf(x);if(proto!==(array?Array.prototype:Object.prototype)&&!(proto===null&&!array))throw new TypeError('Not a JSON container');
  if(Object.getOwnPropertySymbols(x).length)throw new TypeError('Not JSON');
  const fields=Object.getOwnPropertyDescriptors(x),keys=Object.keys(fields);
  if(keys.some(k=>!('value' in fields[k]!)||!fields[k]!.enumerable&&!(array&&k==='length')))throw new TypeError('Not JSON data');
  active.add(x);try{
   if(array){if(keys.length!==x.length+1||Array.from({length:x.length},(_,i)=>String(i)).some(k=>!Object.hasOwn(fields,k)))throw new TypeError('Sparse or extended JSON array');return '['+Array.from({length:x.length},(_,i)=>visit(fields[String(i)]!.value,depth+1)).join(',')+']';}
   return '{'+keys.sort().map(k=>string(k)+':'+visit(fields[k]!.value,depth+1)).join(',')+'}';
  }finally{active.delete(x);}
 }
 return visit(value,0);
}
