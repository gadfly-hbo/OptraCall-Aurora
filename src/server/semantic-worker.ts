import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,join} from 'node:path';

import {sha256} from './build-identity.ts';
declare const __AURORA_WORKER_HASH__:string;

export function runSemanticWorker(python:string,input:string,signal:AbortSignal):Promise<unknown>{
 signal.throwIfAborted();
 if(!isAbsolute(python))throw Error('unconfigured interpreter');
 const script=fileURLToPath(new URL('../../scripts/semantica/worker.py',import.meta.url));
 const checked=typeof __AURORA_WORKER_HASH__==='string'?readFileSync(script):undefined;
 if(checked&&sha256(checked)!==__AURORA_WORKER_HASH__)throw Error('Worker build changed');
 const scratch=mkdtempSync(join(tmpdir(),'aurora-sem-job-'));
 return new Promise((resolve,reject)=>{
  // Run the same bytes we checked, even if the checkout changes during startup.
  const entry=checked?join(scratch,'worker.py'):script;
  if(checked)writeFileSync(entry,checked,{flag:'wx',mode:0o600});
  const child=spawn(python,['-I','-B',entry],{stdio:['pipe','pipe','ignore'],detached:true,
   cwd:scratch,env:{TMPDIR:scratch,PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1'}});
  let stopped=false,bytes=0;
  const chunks:Buffer[]=[];
  const stop=()=>{
   if(stopped)return;
   stopped=true;
   if(child.pid)try{process.kill(-child.pid,'SIGKILL');}catch{child.kill('SIGKILL');}
  };
  const timer=setTimeout(stop,45000);
  signal.addEventListener('abort',stop,{once:true});
  child.once('error',()=>{stopped=true;});
  child.stdin.on('error',stop);
  child.stdout.on('error',stop);
  child.stdout.on('data',(chunk:Buffer)=>{
   bytes+=chunk.length;
   if(bytes>16*1024*1024)stop();else chunks.push(chunk);
  });
  child.once('close',code=>{
   clearTimeout(timer);signal.removeEventListener('abort',stop);
   try{
    if(stopped||code!==0||signal.aborted)throw Error('worker stopped');
    resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
   }catch(error){reject(error);}
  });
  if(signal.aborted)stop();else child.stdin.end(input);
 }).finally(()=>rmSync(scratch,{recursive:true,force:true}));
}
