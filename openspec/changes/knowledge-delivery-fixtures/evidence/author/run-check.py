from pathlib import Path
import subprocess,glob,os,json,time
root=Path('/workspace/OptraCall-Aurora');out=Path('/workspace/artifacts/kc2-preparation')
os.chdir(root)
steps=[('typecheck',['npm','run','typecheck']),('boundaries',['npm','run','check:boundaries']),('core',['node','--test','--test-concurrency=1',*glob.glob('tests/server/*.test.ts'),*glob.glob('tests/client/*.test.ts'),*glob.glob('tests/engineering/*.test.mjs')]),('build',['npm','run','build']),('smoke',['npm','run','smoke']),('audit',['npm','audit','--audit-level=high'])]
results=[]
for name,args in steps:
 start=time.time();print('START '+name,flush=True)
 with (out/('full-'+name+'.log')).open('w') as log:r=subprocess.run(['bash','scripts/run-with-node.sh',*args],stdout=log,stderr=subprocess.STDOUT)
 results.append({'name':name,'exit':r.returncode,'seconds':round(time.time()-start,2)});(out/'full-check-results.json').write_text(json.dumps(results,indent=2)+'\n');print(results[-1],flush=True)
 if r.returncode:raise SystemExit(r.returncode)
