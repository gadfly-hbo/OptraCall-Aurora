import {guest,verifyGuest} from './agent-mail-guest.ts';
import {candidateFiles,manifest,type Files} from './agent-mail-development.ts';
import {digest,ensure} from '../../../src/server/market-protocol.ts';
import type {Project} from '../../../src/shared/agent-mail-development.ts';
type Outcome={environment?:string;ok:boolean;red:boolean;output:string};
export function iterate(p:Project,base:Files,edit:boolean,run:(files:Files,signal:AbortSignal)=>Promise<Outcome>){
 let files={...base},failed=false,passing=false;
 const results:{environment?:string;label:string;tree:string;output:string}[]=[];
 async function check(changes:unknown,signal:AbortSignal){
  ensure(results.length<8);
  const next=candidateFiles(p,files,changes);
  const diff=Object.keys(next).filter(k=>next[k]!==files[k]);
  ensure(edit||!diff.length);
  if(edit)ensure(failed?diff.every(k=>k.startsWith('src/')):diff.length&&diff.every(k=>k.startsWith('tests/')));
  passing=false;
  const outcome=await run(next,signal);signal.throwIfAborted();
  const label=outcome.ok?'通过':outcome.red?'断言失败':'检查失败';
  results.push({...(outcome.environment?{environment:outcome.environment}:{}),label,tree:digest(JSON.stringify(manifest(next))),output:outcome.output});
  files=next;
  passing=outcome.ok&&(!edit||failed&&p.write.some(n=>n.startsWith('src/')&&next[n]!==base[n]));
  if(edit&&!failed&&outcome.red&&!outcome.ok)failed=true;
  return {label,passing,failed,output:outcome.output};
 }
 return {check,finish(){
  ensure(results.length&&(!edit||passing));
  return {files,results};
 }};
}

// No Git metadata, dependency cache or host paths enter the VM. Each check starts clean.
const program=String.raw`
import pathlib,json,subprocess,sys,os
files=json.loads(pathlib.Path('/input/1.csv').read_bytes())
for name,body in files.items():
    p=pathlib.Path(name)
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_text(body)
def run(args):
    return subprocess.run(['python3','-B',*args],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=17)
compiled=run(['-m','compileall','-q','src','tests'])
tested=run(['-m','unittest','discover','-s','tests/orders']) if compiled.returncode==0 else compiled
for name,body in files.items():
    p=pathlib.Path(name)
    if p.is_symlink() or not p.is_file() or p.read_bytes()!=body.encode(): sys.exit(3)
print(tested.stdout.decode('utf8','replace')[:6000])
sys.exit(tested.returncode)
`;
export async function checkGuest(dir:string,identity:string,files:Files,guard:()=>void,signal:AbortSignal){
 const input=Buffer.from(JSON.stringify(files)).toString('base64');
 ensure(verifyGuest(dir,identity)===identity);
 const vm=guest(dir,identity,'python',[input],guard);
 try{
  const suites=[...new Set(Object.keys(files).filter(n=>n.startsWith('tests/')).map(n=>n.slice(0,n.lastIndexOf('/'))))];
  ensure(suites.length===1);
  const r=await vm.run(program.replace('tests/orders',suites[0]!),'',signal);
  const output=r.output.trim();
  const ran=/Ran [1-9]\d* tests? in /.test(output);
  const environment='Alpine 3.25.1 arm64 · Python 3.14 标准库 · 离线客体 '+identity.split('-').at(-1)+
   ' · python3 -B -m compileall -q src tests · 编译成功后 python3 -B -m unittest discover -s '+suites[0];
  return {environment,ok:r.code===0&&ran&&output.endsWith('OK'),red:r.code===1&&ran&&output.includes('AssertionError')&&/FAILED \(failures=\d+\)$/.test(output),output};
 }finally{await vm.close();}
}
