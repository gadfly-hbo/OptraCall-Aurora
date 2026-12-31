// Operator entry. The real repository has no write adapter.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {mainHead,scope,inspectBuild,githubCI} from './release/source.mjs';
import {rehearse} from './release/rehearse.mjs';
import {candidate} from './release/desk.mjs';
import {review} from './release/review.mjs';

const json=file=>JSON.parse(readFileSync(file,'utf8'));
function run([mode,product,base,commit,...args]){
 if(mode==='rehearse' && !product && process.argv.length===3)return rehearse();
 assert(['plan','preview'].includes(mode),'Use plan or preview. Real registration and publishing unavailable.');
 assert(['aurora','workbuddy'].includes(product),'Invalid product');
 for(const id of [base,commit])assert.match(id,/^[a-f0-9]{40}$/,'Expected full commit');
 const source=scope(product,base,commit,mainHead());
 const gaps=['未接入受控台账和完整占用记录','待核授权来源、验收及发行范围'];
 if(mode==='plan'){
  assert(args.length<=1);
  const packet=args.length?review(source,json(args[0])):null;
  if(!packet)gaps.push('待逐项判断影响、兼容和定级');
  return {status:'draft',source,packet,gaps};
 }
 const [report,dir,reference,zip]=args;
 assert(args.length===(product==='workbuddy'?4:3),'Expected review, directory, retained reference and optional ZIP');
 const packet=review(source,json(report));
 const artifact=inspectBuild(source,dir,json(reference),zip);
 const ci=githubCI(commit);
 const draft=candidate(source,[artifact],ci,packet.private.report);
 return {status:'draft',draft,gaps};
}
try{console.log(JSON.stringify(run(process.argv.slice(2)),null,2));}
catch(error){
 console.error('Release check blocked:',error.code==='ERR_ASSERTION'?error.message.split('\n')[0]:'check source, evidence, build and remote availability');
 process.exitCode=1;
}
