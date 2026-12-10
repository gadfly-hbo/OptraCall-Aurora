import subprocess,os,json,hashlib,pathlib
root=pathlib.Path('/workspace/OptraCall-Aurora');base='c84a67b49124183d7ec878f88dd2346f1bbf422e';head='e22a253fd3c44b7fad603825e219b1f0e3856d0b'
env={k:v for k,v in os.environ.items() if not k.startswith('GIT_')}
def git(*args):return subprocess.check_output(['git','-C',str(root),*args],env=env)
paths=git('diff','--name-only',base,head).decode().splitlines();out={'base':base,'head':head,'paths':len(paths),'sourceUnchanged':[], 'diffCheck':subprocess.run(['git','-C',str(root),'diff','--check',base,head],capture_output=True,text=True,env=env).stdout,'forbiddenChanged':[p for p in paths if p.startswith(('reference/','node_modules/')) or p in ['package.json','package-lock.json','.github/workflows/ci.yml','docs/engineering-workflow.md']]}
for p in paths:
 content=git('show',head+':'+p);actual=(root/p).read_bytes();out['sourceUnchanged'].append({'path':p,'sha256':hashlib.sha256(content).hexdigest(),'matchesFixed':actual==content})
for name in ['cpt-i04d-deliveries','star']:
 data=json.loads((root/'openspec/changes'/name/'evidence/manifest.json').read_text());out[name+'ManifestShape']=str(type(data))+str(list(data)[:10])
print(json.dumps(out,ensure_ascii=False,indent=2))
