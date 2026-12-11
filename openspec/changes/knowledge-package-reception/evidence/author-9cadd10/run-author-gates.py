from pathlib import Path
import subprocess,json,os,hashlib,time
repo=Path('/workspace/OptraCall-Aurora');out=Path('/workspace/artifacts/kc4-author-9cadd10');head=subprocess.check_output(['git','-c','core.preloadIndex=false','-c','index.threads=1','rev-parse','HEAD'],cwd=repo).decode().strip();assert head=='9cadd10521cbb67a0f9f491c7f2a625168140eaa'
assert subprocess.check_output(['git','-c','core.preloadIndex=false','-c','index.threads=1','diff','HEAD','--name-only'],cwd=repo)==b''
env={**os.environ,'GOMAXPROCS':'2','UV_THREADPOOL_SIZE':'1','NODE_OPTIONS':'--v8-pool-size=1','GIT_CONFIG_COUNT':'2','GIT_CONFIG_KEY_0':'core.preloadIndex','GIT_CONFIG_VALUE_0':'false','GIT_CONFIG_KEY_1':'index.threads','GIT_CONFIG_VALUE_1':'1'}
record={'head':head,'tree':subprocess.check_output(['git','rev-parse','HEAD^{tree}'],cwd=repo).decode().strip(),'commands':[],'status':'running','startedAt':time.time()}
def save(): (out/'author-gates.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')
commands=[('typecheck',['bash','scripts/run-with-node.sh','npm','run','typecheck']),('boundaries',['bash','scripts/run-with-node.sh','npm','run','check:boundaries']),('node26-core',['bash','scripts/run-with-node.sh','node','--test','--test-concurrency=1',*[str(p.relative_to(repo)) for pattern in ['tests/server/*.test.ts','tests/client/*.test.ts','tests/engineering/*.test.mjs'] for p in sorted(repo.glob(pattern))]]),('node25-core',['/workspace/artifacts/kc4-preparation/node25/node-v25.9.0-linux-x64/bin/node','--test','--test-concurrency=1',*[str(p.relative_to(repo)) for pattern in ['tests/server/*.test.ts','tests/client/*.test.ts','tests/engineering/*.test.mjs'] for p in sorted(repo.glob(pattern))]]),('build',['bash','scripts/run-with-node.sh','npm','run','build']),('smoke',['bash','scripts/run-with-node.sh','npm','run','smoke']),('audit',['bash','scripts/run-with-node.sh','npm','audit','--audit-level=high'])]
save()
for name,cmd in commands:
 start=time.time();print('START '+name,flush=True)
 with (out/(name+'.log')).open('wb') as f:r=subprocess.run(cmd,cwd=repo,env=env,stdout=f,stderr=subprocess.STDOUT)
 record['commands'].append({'name':name,'command':cmd,'exitCode':r.returncode,'seconds':round(time.time()-start,3),'logSHA256':hashlib.sha256((out/(name+'.log')).read_bytes()).hexdigest()});save();print('END '+name+' '+str(r.returncode),flush=True)
 if r.returncode:record['status']='failed';save();raise SystemExit(r.returncode)
record['status']='passed';save()
