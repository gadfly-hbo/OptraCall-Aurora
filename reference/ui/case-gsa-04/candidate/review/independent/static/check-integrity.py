from pathlib import Path
import json,hashlib,difflib
root=Path('/workspace/artifacts/aurora-layout-controls-04')
previous=Path('/workspace/artifacts/aurora-decision-map-03')
out=root/'review/independent/static'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
manifest=json.loads((root/'candidate-manifest.json').read_text())
listed={f['path'] for f in manifest['files']}
actual={str(p.relative_to(root)) for p in root.rglob('*') if p.is_file() and not str(p.relative_to(root)).startswith('review/independent/') and p!=root/'candidate-manifest.json'}
checks=[]
for f in manifest['files']:
 p=root/f['path']
 checks.append({'path':f['path'],'expected_bytes':f['bytes'],'actual_bytes':p.stat().st_size if p.is_file() else None,'expected_sha256':f['sha256'],'actual_sha256':sha(p) if p.is_file() else None,'pass':p.is_file() and p.stat().st_size==f['bytes'] and sha(p)==f['sha256']})
source={str(p.relative_to(root/'source')):sha(p) for p in (root/'source').rglob('*') if p.is_file()}
old={str(p.relative_to(previous/'source')):sha(p) for p in (previous/'source').rglob('*') if p.is_file()}
basis=[]
for p in (root/'basis').rglob('*'):
 if p.is_file():
  rel=p.relative_to(root/'basis');q=previous/rel
  basis.append({'path':str(p.relative_to(root)),'previous':str(q),'matches_previous':q.is_file() and p.read_bytes()==q.read_bytes()})
rebuild=Path('/workspace/scratch/lc04-review/static/OptraCall-Aurora-侧栏与星图全屏-候选04.html')
html=root/'OptraCall-Aurora-侧栏与星图全屏-候选04.html'
history=root/'history/late-request-red'
result={'candidate':manifest['candidate'],'manifest_sha256':sha(root/'candidate-manifest.json'),'html_sha256':sha(html),'manifest_count':len(checks),'all_fixed_files_match':all(x['pass'] for x in checks),'fixed_file_checks':checks,'unlisted':sorted(actual-listed),'missing_from_inventory':sorted(listed-actual),'symlinks':[str(p.relative_to(root)) for p in root.rglob('*') if p.is_symlink()],'source_count':len(source),'unchanged_source':sorted(k for k in source.keys()&old.keys() if source[k]==old[k]),'changed_source':sorted(k for k in source.keys()&old.keys() if source[k]!=old[k]),'added_source':sorted(source.keys()-old.keys()),'removed_source':sorted(old.keys()-source.keys()),'basis_lineage':basis,'isolation_rebuild':{'path':str(rebuild),'sha256':sha(rebuild),'byte_equal':rebuild.read_bytes()==html.read_bytes()},'history_red':{'bound':json.loads((history/'binding.json').read_text()),'actual_input_sha256':sha(history/'input.html'),'status':json.loads((history/'result.json').read_text())['status']},'inventory_probe_note':'Initial inline inventory predicate excluded all basename candidate-manifest.json, which falsely listed the two nested basis manifests as missing. This persisted script excludes only the root manifest; all 153 entries exist and match. The probe issue was not a product RED.'}
(out/'integrity-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in result.items() if k not in ['fixed_file_checks','unchanged_source','basis_lineage']},ensure_ascii=False,indent=2))
print('unchanged_source_count',len(result['unchanged_source']))
print('basis_count',len(basis),'all_basis_match',all(x['matches_previous'] for x in basis))
