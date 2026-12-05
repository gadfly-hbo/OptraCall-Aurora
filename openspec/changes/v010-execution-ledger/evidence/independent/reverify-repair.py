import json,pathlib,subprocess,hashlib,types,sys,copy,py_compile,re,collections
sys.dont_write_bytecode=True
root=pathlib.Path('/workspace/OptraCall-Aurora');out=pathlib.Path('/workspace/scratch/v010-independent-review');sha='e22b779dd48310402fb28b1abb8b695e61422bba';old='d635aed700f241fa31e26cec11e74c9fc50571cd'
def git_file(s,path):return subprocess.check_output(['git','show',f'{s}:{path}'],cwd=root,text=True)
data=json.loads(git_file(sha,'docs/v0.1.0-coverage.json'));original=json.loads(git_file(old,'docs/v0.1.0-coverage.json'));m=types.ModuleType('repair_checker');m.__file__=str(root/'scripts/check-v010-coverage.py');exec(compile(git_file(sha,'scripts/check-v010-coverage.py'),m.__file__,'exec'),m.__dict__)
results=[]
def reject(name,bad,want):
 try:m.check(bad)
 except ValueError as e:assert str(e)==want,(name,str(e),want);results.append({'case':name,'result':'PASS rejected','reason':str(e)})
 else:raise AssertionError('incorrect acceptance: '+name)
m.check(data);results.append({'case':'correct full candidate','result':'PASS'})
wrong=copy.deepcopy(data);ids=[]
for s in wrong['sources']:
 if s['path'].endswith(('management-hub-task-t-v6/spec.md','management-hub-brief-b-v7/spec.md')):
  s['requirement_column']=1
  for r in wrong['requirements']:
   if r['source']==s['path']:
    r['requirement']=(root/r['source']).read_text().splitlines()[r['line']-1].strip().strip('|').split('|')[1].strip();ids.append(r['id'])
assert len(ids)==84
reject('original independent 84 T/B wrong-column mutation',wrong,'approved source layout differs')
for key,value in [('path','reference/optracall/openspec/changes/management-hub-v13-approved-baseline/snapshot/openspec/changes/management-hub-global-w-v2/spec.md'),('kind','cpt'),('id_pattern',r'W\d{2}-\d+(?=\s|$)')]:
 bad=copy.deepcopy(data);bad['sources'][0][key]=value;reject('changed source '+key,bad,'approved source layout differs')
for action in ['remove','duplicate']:
 bad=copy.deepcopy(data)
 if action=='remove':bad['sources'].pop()
 else:bad['sources'].append(copy.deepcopy(bad['sources'][0]))
 reject('source set '+action,bad,'approved source layout differs')
p={v['id']:v for v in data['packages']};oldrows={r['id']:r for r in original['requirements']};all_affected=['DM01','DM02','TA02','BE01','BE02','EN01','EN02','EN09']
for id in all_affected:
 bad=copy.deepcopy(data);row=next(r for r in bad['requirements'] if r['id']==id);row['packages']=oldrows[id]['packages'];reject('original unfinished owner '+id,bad,'unfinished row has no open owner: '+id)
stranded=[r['id'] for r in data['requirements'] if r['status']!='delivered' and all(p[k]['status']=='delivered' for k in r['packages'])];assert not stranded
exp=json.loads((out/'all-independent-expectations.json').read_text());rows={r['id']:r for r in data['requirements']};assert set(rows)==set(exp)
for k,v in exp.items():
 for field in ['source','line','requirement']:assert rows[k][field]==v[field],(k,field)
for r in data['requirements']:
 previous=oldrows[r['id']]
 assert r['status']==previous['status']
 assert r['evidence']==previous['evidence']
 diffs=[k for k in r if r[k]!=previous[k]]
 assert not diffs or (r['id'] in all_affected and diffs==['packages']),(r['id'],diffs)
assert data['packages']==original['packages'] and data['sources']==original['sources']
results.append({'case':'independent 747 rows/source selectors/status/evidence/34 package identities','result':'PASS','only_requirement_changes':all_affected,'status':dict(collections.Counter(r['status'] for r in rows.values()))})
manifest=root/'reference/optracall/openspec/changes/management-hub-v13-approved-baseline/baseline-manifest.json';base=json.loads(manifest.read_text())
for path,info in base['files'].items():assert hashlib.sha256((manifest.parent/'snapshot'/path).read_bytes()).hexdigest()==info['sha256']
prov=json.loads((root/'provenance/source-manifest.json').read_text())
for item in prov['files']:assert hashlib.sha256((root/item['packagePath']).read_bytes()).hexdigest()==item['sha256']
results.append({'case':'106 frozen snapshots and 1023 provenance','result':'PASS'})
assert (out/'report-initial.md').read_bytes()==(root/'openspec/changes/v010-execution-ledger/evidence/independent-initial.md').read_bytes();results.append({'case':'original FAIL report archived exact bytes','result':'PASS','sha256':hashlib.sha256((out/'report-initial.md').read_bytes()).hexdigest()})
commands=[]
for cmd in [['python3','scripts/check-v010-coverage.py'],['python3','scripts/check-v010-coverage.py','--self-test'],['git','diff','--check','8b8f18c2601feeed81c2971a09345ae929e44e3e',sha]]:
 proc=subprocess.run(cmd,cwd=root,capture_output=True,text=True);assert proc.returncode==0,(cmd,proc.stderr);commands.append({'command':cmd,'exit':proc.returncode,'stdout':proc.stdout,'stderr':proc.stderr})
py_compile.compile(str(root/'scripts/check-v010-coverage.py'),cfile=str(out/'repair-check-v010-coverage.pyc'),doraise=True)
changed=subprocess.check_output(['git','diff','--name-only','8b8f18c2601feeed81c2971a09345ae929e44e3e',sha],cwd=root,text=True).splitlines();links=[]
for path in changed:
 text=(root/path).read_bytes().decode('utf-8','strict');assert '\ufffd' not in text
 if path.endswith('.md'):
  for match in re.finditer(r'(?<!\\)\[[^\]]*\]\(([^)]+)\)',text):
   url=match[1]
   if not re.match(r'^[a-z]+://',url) and not url.startswith('#'):links.append({'from':path,'url':url,'exists':(root/path).parent.joinpath(url.split('#')[0]).exists()})
assert not [v for v in links if not v['exists']]
results.append({'case':'UTF8/Python isolated compilation/Markdown actual local links','result':'PASS','files':len(changed),'links':len(links),'missing':[]})
before=json.loads((out/'repair-hash-before.json').read_text());after={p:hashlib.sha256((root/p).read_bytes()).hexdigest() for p in before};assert before==after
(out/'repair-hash-after.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()==sha
assert not subprocess.check_output(['git','status','--porcelain=v1','--untracked-files=all'],cwd=root,text=True)
results.append({'case':'repair source hashBeforeAfter','result':'PASS','files':len(after),'manifest_sha256':hashlib.sha256((out/'repair-hash-after.json').read_bytes()).hexdigest()})
(out/'repair-checks.json').write_text(json.dumps({'candidate':sha,'original_candidate':old,'results':results,'commands':commands},ensure_ascii=False,indent=2)+'\n')
for r in results:print(r['case'],r['result'])
print('links',len(links),'files',len(changed))
