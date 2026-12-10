import os,subprocess,sys
from pathlib import Path
p=Path('/workspace/artifacts/gcore/independent')
env={k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
env['PATH']='/workspace/OptraCall-Aurora/.local/toolchain/node-v26.14.0-linux-x64/bin:'+env['PATH']
env['TMPDIR']=str(p/'final-tmp');Path(env['TMPDIR']).mkdir(exist_ok=True)
if sys.argv[1]=='browser':env['AURORA_BROWSER_BUNDLED']='1'
cmd={'check':['npm','run','check'],'browser':['npm','run','test:browser']}[sys.argv[1]]
with open(p/('final-'+sys.argv[1]+'.log'),'w') as out:r=subprocess.run(cmd,cwd=p/'final-checkout',env=env,stdout=out,stderr=subprocess.STDOUT)
(p/('final-'+sys.argv[1]+'.exit')).write_text(str(r.returncode))
print((p/('final-'+sys.argv[1]+'.log')).read_text()[-5000:]);sys.exit(r.returncode)
