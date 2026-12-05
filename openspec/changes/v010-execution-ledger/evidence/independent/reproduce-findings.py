import copy,json,pathlib,subprocess,sys,types
sys.dont_write_bytecode=True
root=pathlib.Path('/workspace/OptraCall-Aurora');sha='d635aed700f241fa31e26cec11e74c9fc50571cd';out=pathlib.Path('/workspace/scratch/v010-independent-review')
def git_file(path):return subprocess.check_output(['git','show',f'{sha}:{path}'],cwd=root,text=True)
m=types.ModuleType('review_fixed_checker');m.__file__=str(root/'scripts/check-v010-coverage.py');exec(compile(git_file('scripts/check-v010-coverage.py'),m.__file__,'exec'),m.__dict__)
original=json.loads(git_file('docs/v0.1.0-coverage.json')); results=[]
m.check(original);results.append({'case':'fixed candidate positive control','result':'PASS'})
wrong=copy.deepcopy(original);changed=[]
for source in wrong['sources']:
 if source['path'].endswith(('management-hub-task-t-v6/spec.md','management-hub-brief-b-v7/spec.md')):
  source['requirement_column']=1
  for r in wrong['requirements']:
   if r['source']==source['path']:
    r['requirement']=(root/r['source']).read_text().splitlines()[r['line']-1].strip().strip('|').split('|')[1].strip();changed.append(r['id'])
m.check(wrong);results.append({'case':'84 T/B approved targets replaced by old-state column, metadata altered with body','result':'INCORRECT PASS','changed_rows':changed,'example':next(r for r in wrong['requirements'] if r['id']=='B02-1')})
bad=copy.deepcopy(original);bad['requirements'][0]['requirement']='not an approved requirement'
try:m.check(bad);results.append({'case':'body-only mutation negative control','result':'INCORRECT PASS'})
except ValueError as e:results.append({'case':'body-only mutation negative control','result':'expected rejection','error':str(e)})
p={v['id']:v for v in original['packages']};stranded=[r for r in original['requirements'] if r['status']!='delivered' and all(p[i]['status']=='delivered' for i in r['packages'])]
results.append({'case':'unfinished records with only delivered owner packages','result':'8 stranded requirements','requirements':[{'id':r['id'],'status':r['status'],'packages':r['packages']} for r in stranded]})
(out/'finding-reproductions.json').write_text(json.dumps({'candidate':sha,'results':results},ensure_ascii=False,indent=2)+'\n')
for r in results:print(r['case'],':',r['result'])
