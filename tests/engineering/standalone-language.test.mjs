import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {parse} from '@babel/parser';
import {english} from '../../src/client/english.ts';

test('L10/L12 system literals have English resources, including nonvisual controls',()=>{
 const client=new URL('../../src/client/',import.meta.url),missing=[];
 const han=s=>/\p{Script=Han}/u.test(s);
 for(const file of readdirSync(client).filter(f=>f.endsWith('.tsx')&&f!=='language-button.tsx')){
  const root=parse(readFileSync(new URL(file,client),'utf8'),{sourceType:'module',plugins:['typescript','jsx']});
  function check(node){
   if(!node||typeof node!=='object')return;
   if(Array.isArray(node)){node.forEach(check);return}
   const report=s=>missing.push(file+':'+node.loc.start.line+' '+s);
   if(node.type==='JSXText'&&han(node.value))report(node.value);
   if(node.type==='JSXAttribute'&&['placeholder','aria-label','title','alt','aria-description'].includes(node.name.name)
      &&node.value?.type==='StringLiteral'&&han(node.value.value))report(node.value.value);
   if(node.type==='CallExpression'&&node.callee.name==='uiText'&&node.arguments[0]?.type==='StringLiteral'){
    const key=node.arguments[0].value.trim();
    if(!english[key]?.trim()||han(english[key]))report(key);
   }
   for(const [k,v] of Object.entries(node))if(!['loc','extra','comments','tokens'].includes(k))check(v);
  }
  check(root.program);
 }
 assert.deepEqual(missing,[]);
});

test('L10 system status and guide labels outside JSX have translations',async()=>{
 const {workParts,levels,topics}=await import('../../src/client/assistant-api.ts');
 const {decisionKinds,decisionRelations}=await import('../../src/shared/decision-map-contracts.ts');
 const {productGuides}=await import('../../src/shared/product-guides.ts');
 const {KNOWLEDGE_CATEGORIES}=await import('../../src/shared/knowledge-contracts.ts');
 const keys=[...Object.values(workParts),...Object.values(levels),...Object.values(topics),
  ...Object.values(decisionKinds).map(k=>k.label),...Object.values(decisionRelations),
  ...productGuides.flatMap(g=>[g.title,g.summary,...g.steps.flatMap(s=>[s.title,s.text])]),...KNOWLEDGE_CATEGORIES];
 const api=readFileSync(new URL('../../src/client/assistant-api.ts',import.meta.url),'utf8');
 for(const m of api.matchAll(/'([^'\n]*\p{Script=Han}[^'\n]*)'/gu))keys.push(m[1]);
 assert.deepEqual(keys.filter(k=>/\p{Script=Han}/u.test(k)&&!english[k]?.trim()),[]);
});
