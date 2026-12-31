import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {relative} from 'node:path';
import {run} from 'node:test';
import {spec} from 'node:test/reporters';

// Slow first. Retain the original direct globs and process isolation.
const journeys=['tests/engineering/workbuddy2-e.test.mjs','tests/engineering/workbuddy2-e-followup.test.mjs'];
const first=[...journeys,'tests/server/memory-continuation.test.ts',
  'tests/engineering/workbuddy2-a.test.mjs','tests/engineering/macos-launcher.test.mjs'];
export function schedule(files,expected){
  assert.ok(files.length,'empty test inventory');
  assert.deepEqual(files.toSorted(),expected.toSorted(),'incomplete test inventory');
  assert.equal(new Set(files).size,files.length,'duplicate test file');
  assert.ok(journeys.every(f=>files.includes(f)),'incomplete journey inventory');
  return [...first.filter(f=>files.includes(f)),...files.filter(f=>!first.includes(f))];
}
function inventory(){
  return ['server','client','engineering'].flatMap(name=>{
    const dir='tests/'+name;
    const ext=name==='engineering'?'.test.mjs':'.test.ts';
    return readdirSync(dir).filter(f=>!f.startsWith('.')&&f.endsWith(ext)).map(f=>dir+'/'+f);
  });
}

if(import.meta.main){
  const files=schedule(process.argv.slice(2),inventory());
  console.log('Native test files',files.length,'first',files[0]);
  const pending=new Set(files);
  const stream=run({files,concurrency:true,isolation:'process'});
  let tests=0,done=false,failed=false;
  stream.on('test:fail',()=>{failed=true});
  stream.on('test:summary',data=>{
    if(!data.success||data.counts.failed||data.counts.cancelled)failed=true;
    const file=data.entryFile??data.file;
    if(file){
      const path=relative('.',file);
      if(!pending.delete(path))failed=true;
      tests+=data.counts.tests;
      if(first.includes(path))console.log('engineering-file',path,data.counts.tests,Math.round(data.duration_ms),'ms');
    }else{
      if(done||pending.size||!tests||data.counts.tests!==tests)failed=true;
      done=true;
    }
  });
  process.on('exit',()=>{
    if(failed||!done||pending.size){
      console.error('Failed or incomplete native test run', {done,tests,missing:[...pending]});
      process.exitCode=1;
    }
  });
  stream.compose(spec).pipe(process.stdout);
}
