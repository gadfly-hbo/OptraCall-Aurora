from pathlib import Path
import hashlib,json,re,subprocess
repo=Path('/workspace/OptraCall-Aurora');out=Path('/workspace/scratch/aurora-i01-review-repair')
base='8873b36877a4c38d36382e3b818dd1d9b177540e';initial='4020dbc7f2aaf890d07338c59e59f66b0bf9b852';head='531e59ea0c2e154b81120f8894c3c19cb423d9a5'
def git(*args):return subprocess.run(['git',*args],cwd=repo,text=True,capture_output=True)
paths=git('diff','--name-only',base,head).stdout.splitlines();files=[];broken=[]
for name in paths:
 p=repo/name;data=p.read_bytes();text=data.decode('utf-8',errors='strict');files.append({'path':name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
 if p.suffix=='.md':
  for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)',text):
   target=target.split('#')[0]
   if not target or re.match(r'^[a-z]+:',target):continue
   if not (p.parent/target).exists():broken.append({'path':name,'target':target})
full=git('diff','--check',base,head)
exceptions=['openspec/changes/cpt-i01-root-models/evidence/schema-red.txt','openspec/changes/cpt-i01-root-models/evidence/review-repair-red.txt','openspec/changes/cpt-i01-root-models/evidence/review-initial/format-full.txt']
filtered=git('diff','--check',base,head,'--','.',*[f':!{path}' for path in exceptions])
(out/'format-full.txt').write_text(full.stdout+full.stderr);(out/'format-filtered.txt').write_text(filtered.stdout+filtered.stderr)
result={'baseline':base,'initial':initial,'candidate':head,'actualHead':git('rev-parse','HEAD').stdout.strip(),'statusPorcelain':git('status','--porcelain=v1','--untracked-files=all').stdout,'changedFileCount':len(paths),'repairChangedFiles':git('diff','--name-only',initial,head).stdout.splitlines(),'files':files,'utf8':'PASS','brokenChangedMarkdownLinks':broken,'diffCheckFullExit':full.returncode,'diffCheckExceptPreservedRawLogsExit':filtered.returncode,'rawLogExceptions':exceptions,'referenceProvenanceDiffExit':git('diff','--quiet',base,head,'--','reference','provenance').returncode,'protectedRuntimeUnchangedInRepairExit':git('diff','--quiet',initial,head,'--','package.json','package-lock.json','scripts','.github','src/client','src/shared','src/server/root-schema.ts').returncode}
(out/'candidate-manifest.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:v for k,v in result.items() if k not in ['files','repairChangedFiles']},ensure_ascii=False,indent=2))
expected=[{'path':'openspec/changes/cpt-i01-root-models/evidence/review-initial/report.md','target':'source-case-store.ts'}]
assert result['actualHead']==head and not result['statusPorcelain'] and broken==expected and filtered.returncode==0 and result['referenceProvenanceDiffExit']==0 and result['protectedRuntimeUnchangedInRepairExit']==0
