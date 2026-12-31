import {spawn} from 'node:child_process';

export async function mailHost(dataDir,port=0){
 if(process.env.AURORA_BROWSER_BUNDLED!=='1'){
  const {startLocalHost}=await import('../../src/server/local-host.ts');
  return startLocalHost({dataDir,port});
 }
 const child=spawn(process.execPath,['dist/server/main.mjs'],{env:{...process.env,AURORA_DATA_DIR:dataDir,AURORA_PORT:String(port)},stdio:['ignore','pipe','pipe']});
 const exited=new Promise(resolve=>child.once('exit',resolve));
 let output='',errors='';
 const origin=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('MAIL built Host readiness timeout'));},10000);
  child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('exit',()=>{clearTimeout(timer);reject(Error('MAIL built Host stopped before ready: '+errors));});child.stderr.on('data',s=>{errors+=s;});
  child.stdout.on('data',s=>{output+=s;for(const line of output.split('\n').slice(0,-1)){try{const e=JSON.parse(line);if(e.event==='listening'){clearTimeout(timer);resolve(e.origin);}}catch{/* Wait for a complete listening event. */}}});
 });
 return {origin,diagnostics(){return {stdout:output,stderr:errors,exitCode:child.exitCode};},async close(){child.kill('SIGTERM');let timer;try{await Promise.race([exited,new Promise((_,reject)=>{timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('MAIL built Host stop timeout'));},5000);})]);}finally{clearTimeout(timer);}}};
}
