import subprocess,hashlib,json,os
from pathlib import Path
repo=Path('/workspace/OptraCall-Aurora');out=Path('/workspace/artifacts/task-align/review-121b');base='81a1c0ff7670e7722f55b4432c9a3c7f5a6fc4cf';candidate='0093baa08ce6c3841cc6caed965028013318dcca';prefix='openspec/changes/task-align/evidence/'
def git(*args):return subprocess.check_output(['git',*args],cwd=repo)
def blob(path,commit=candidate):return git('show',commit+':'+path)
def sha(data):return hashlib.sha256(data).hexdigest()
delta=[line.split('\t') for line in git('diff','--name-status',base,candidate).decode().splitlines()]
mods={p for s,p in delta if s=='M'};assert mods=={'docs/v0.1.0-coverage.json','docs/v0.1.0-task-index.md','openspec/changes/task-align/result.md','openspec/changes/task-align/tasks.md'}
assert len(delta)==116;assert all(s in ('A','M') for s,p in delta)
assert all(p in mods or p.startswith(prefix) for s,p in delta)
assert not git('diff','--name-only',base,candidate,'--','src','tests','scripts','package.json','package-lock.json','.github','reference','provenance','openspec/changes/task-align/spec.md','openspec/changes/case-gsa-alignment')
independent=[p for s,p in delta if p.startswith(prefix+'independent/')];assert len(independent)==83
for p in independent:assert blob(p)==(out/Path(p).name).read_bytes(),p
product=[p for s,p in delta if p.startswith(prefix+'product-81a1c0f/')];assert len(product)==18
for p in product:
 original=Path('/workspace/artifacts/task-align/product-81a1c0f')/Path(p).name
 assert blob(p)==original.read_bytes(),p
 if p.endswith('.json'):
  meta=json.loads(blob(p));assert meta['build']['commit']==base;assert meta['health']['runtime']['commit']==base
  png=Path(p).with_suffix('.png').as_posix();assert sha(blob(png))==meta['sha256']
for s,p in delta:
 if p.startswith(prefix+'author/'):assert blob(p)==(Path('/workspace/artifacts/task-align/final-evidence/author')/Path(p).name).read_bytes(),p
manifest=json.loads(blob(prefix+'candidate-81a1c0f.json'));assert manifest['candidate']==base;assert manifest['build']['commit']==base
source_names=set(git('diff','--name-only',manifest['base'],base).decode().splitlines());assert len(source_names)==76;assert {x['path'] for x in manifest['files']}==source_names
for item in manifest['files']:assert sha(blob(item['path'],base))==item['sha256'],item['path']
raw=json.loads(blob(prefix+'raw-output-manifest.json'));assert len(raw['files'])==47
sources={}
for directory,dirs,files in os.walk('/workspace/artifacts/task-align'):
 for name in files:
  if name.endswith(('.txt','.log')):sources.setdefault(sha((Path(directory)/name).read_bytes()),[]).append(Path(directory)/name)
raw_origin={}
for item in raw['files']:
 p=item['path'];assert p.startswith(prefix) and p.endswith(('.log','.txt'));assert sha(blob(p))==item['sha256'],p
 matches=[str(f) for f in sources.get(item['sha256'],[])];
 if not matches:
  assert blob(p,base)==blob(p),p
  matches=['git:'+base+':'+p]
 raw_origin[p]=matches
ci=json.loads(blob(prefix+'ci-81a1c0f.json'));assert ci['candidate']==base;assert ci['run']==48094048138
jobs=ci['result']['jobs'];assert {j['id'] for j in jobs}=={147575213706,147575214591};assert all(j['status']=='completed' and j['conclusion']=='success' for j in jobs)
for j in jobs:
 steps={s['name']:s for s in j['steps']};assert steps['Run npm run check']['conclusion']=='success';assert steps['Run npm audit --audit-level=high']['conclusion']=='success';assert steps['Run npm run test:browser']['conclusion']==('success' if j['id']==147575214591 else 'skipped')
check=subprocess.run(['git','diff','--check','86259f4d99a043c6b2992c9b271d88be95aad626',candidate,'--','.',*[':!'+i['path'] for i in raw['files']]],cwd=repo,capture_output=True,text=True);assert check.returncode==0,check.stdout+check.stderr
result={'source_product':base,'metadata_candidate':candidate,'delta_count':len(delta),'modified_metadata':sorted(mods),'independent_byte_equal':len(independent),'product_byte_equal':len(product),'raw_sha_and_original_equal':len(raw_origin),'source_manifest_equal':len(source_names),'protected_runtime_spec_config_input_delta':[],'raw_excluded_diff_check_exit':check.returncode,'ci_archived_jobs_success':[j['id'] for j in jobs],'raw_original_matches':raw_origin}
(out/'metadata-0093-checks.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:v for k,v in result.items() if k!='raw_original_matches'},ensure_ascii=False,indent=2))
