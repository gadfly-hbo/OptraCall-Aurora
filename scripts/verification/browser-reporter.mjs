import {run} from 'node:test';
import {spec} from 'node:test/reporters';
import {availableParallelism} from 'node:os';
import {relative} from 'node:path';
import {appendFileSync,writeFileSync} from 'node:fs';

// CLI globs sort lexically. Node's files API preserves the measured order.
const [stream,...files]=process.argv.slice(2);
if(!stream||!files.length)throw Error('Expected receipt path and test files');
writeFileSync(stream,'');
// Bound local browser contention. Keep the native Linux Runner default.
const concurrency=process.platform==='darwin'?Math.min(4,Math.max(1,availableParallelism()-1)):true;
const tests=run({files,concurrency});
const fileOf=({entryFile,file})=>{
  const path=entryFile??file; // Node 25 supplies file only.
  return path && relative('tests/browser',path);
};
const record=row=>appendFileSync(stream,JSON.stringify(row)+'\n');
tests.on('test:fail',()=>process.exitCode=1);
tests.on('test:pass',data=>{
  // A skipped suite can have zero skipped cases in the native summary.
  const marked=value=>value===true||typeof value==='string';
  const skip=marked(data.skip),todo=marked(data.todo);
  if(skip||todo)process.exitCode=1;
  else if(data.details.type==='suite')return;
  const name=JSON.stringify([data.classname??'',data.name]);
  record({type:'case',file:fileOf(data),name,skip,todo});
});
tests.on('test:summary',data=>{
  if(!data.success)process.exitCode=1;
  const file=fileOf(data);
  record({type:file?'file':'end',file,...data.counts,success:data.success,ms:data.duration_ms});
});
tests.compose(spec).pipe(process.stdout);
