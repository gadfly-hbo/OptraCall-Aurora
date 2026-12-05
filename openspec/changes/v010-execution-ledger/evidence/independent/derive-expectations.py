import pathlib,re,json,hashlib,collections,subprocess
root=pathlib.Path('/workspace/OptraCall-Aurora'); ref=root/'reference/optracall'; out=pathlib.Path('/workspace/scratch/v010-independent-review')
groups=[('W','global-w-v2',27,8),('H','home-h-v3',28,8),('C','case-c-v4',46,17),('P','project-p-v5',40,10),('T','task-t-v6',44,10),('B','brief-b-v7',40,7),('E','external-e-v8',65,14),('A','assistant-a-v9',43,8),('S','strategy-s-v10',37,6),('G','goal-g-v11',48,7),('K','knowledge-k-v12',80,11),('O','settings-o-v13',44,6)]
expected={}; counts={}; src_hash={}; errors=[]
for g,s,n,m in groups:
 p=ref/f'openspec/changes/management-hub-{s}/spec.md'; src_hash[str(p.relative_to(root))]=hashlib.sha256(p.read_bytes()).hexdigest(); rows={}
 for ln,line in enumerate(p.read_text().splitlines(),1):
  cells=[x.strip() for x in line.strip().strip('|').split('|')]
  if re.fullmatch(g+r'\d{2}-\d+',cells[0]):
   assert cells[0] not in rows,(p,cells[0]); rows[cells[0]]={'requirement':cells[2 if g in ('T','B') else 1], 'source':str(p.relative_to(root)),'line':ln,'row':cells}
 assert len(rows)==n,(g,len(rows),n)
 assert len(set(i.split('-')[0] for i in rows))==m
 expected.update(rows); counts[g]=len(rows)
manifest=ref/'openspec/changes/management-hub-v13-approved-baseline/baseline-manifest.json'; d=json.loads(manifest.read_text()); frozen=[]
for rel,v in d['files'].items():
 for kind,p in [('snapshot',manifest.parent/'snapshot'/rel),('live-reference',ref/rel)]:
  h=hashlib.sha256(p.read_bytes()).hexdigest(); frozen.append({'kind':kind,'path':str(p.relative_to(root)),'expected':v['sha256'],'actual':h});
  if h!=v['sha256']:errors.append(str(p))
prov=json.loads((root/'provenance/source-manifest.json').read_text()); prov_checks=[]
for item in prov['files']:
 p=root/item['packagePath']; h=hashlib.sha256(p.read_bytes()).hexdigest(); prov_checks.append({'path':item['packagePath'],'match':h==item['sha256']})
 if h!=item['sha256']:errors.append(str(p))
result={'basis':'Independently derived from approved sources before reading candidate ledger','product_counts':counts,'main_count':sum(x[3] for x in groups),'decisions':expected,'source_sha256':src_hash,'frozen_file_count':len(d['files']),'frozen_checks':frozen,'provenance_count':len(prov_checks),'provenance_checks':prov_checks,'errors':errors}
(out/'expected-from-approval.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in result.items() if k not in ['decisions','source_sha256','frozen_checks','provenance_checks']},ensure_ascii=False,indent=2))
