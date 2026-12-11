from pathlib import Path
import hashlib,json,zipfile,stat,subprocess,re
ROOT=Path('/workspace/OptraCall-Aurora'); OUT=Path('/workspace/artifacts/kc2-final-cold-review'); P=ROOT/'tests/fixtures/knowledge-delivery-packages'; checks=[]
def check(x,label):
 assert x,label
 checks.append(label)
def sha(b): return hashlib.sha256(b).hexdigest()
def load(p):
 def obj(pairs):
  d={}
  for k,v in pairs:
   assert k not in d,'duplicate '+k
   d[k]=v
  return d
 b=p.read_bytes(); assert not b.startswith(b'\xef\xbb\xbf');return json.loads(b.decode('utf8'),object_pairs_hook=obj,parse_constant=lambda _: (_ for _ in ()).throw(ValueError('nonfinite')))
def canonical(o):
 def scope(v):
  if isinstance(v,dict):
   assert all(k.isascii() for k in v),'ASCII-key restricted JCS domain';[scope(x) for x in v.values()]
  elif isinstance(v,list): [scope(x) for x in v]
  elif isinstance(v,str): assert not any(0xd800<=ord(c)<=0xdfff for c in v)
  elif isinstance(v,bool) or v is None: pass
  else: assert isinstance(v,int) and abs(v)<=9007199254740991,'safe-integer restricted JCS domain'
 scope(o);return json.dumps(o,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode('utf8')
def fp(i):return sha(canonical({k:i[k] for k in ('namespace','item_id','item_version','snapshot')}))
def git(*a):return subprocess.check_output(['git','-c','core.preloadIndex=false','-c','index.threads=1',*a],cwd=ROOT)
HEAD='d146b1567b25005d2afdb2ef12af964e9b363c5b'; BASE='b7d5027a8287d37d1b938e6aca0fdebbea1cd2d2'
check(git('rev-parse','HEAD').decode().strip()==HEAD,'fixed HEAD'); paths=git('diff','--name-only',BASE,HEAD).decode().splitlines();check(len(paths)==108,'complete 108 paths');inventory={}
for p in paths:
 b=(ROOT/p).read_bytes();check(b==git('show',HEAD+':'+p),'worktree equals candidate blob '+p); inventory[p]={'bytes':len(b),'sha256':sha(b)}
check(not any(p.startswith(('src/','.github/','reference/')) or p in ['package.json','package-lock.json'] for p in paths),'protected production/schema/reference/dependency/CI unchanged')
check(not any(p.startswith('tests/browser/') for p in paths),'existing browser tests unchanged')
# Every tracked payload is regular and exactly described; invalid-body fixture is intentional.
e=load(P/'expected.json'); check(e['synthetic'] is True,'synthetic external expected');check(len(e['packages'])==9,'nine actual packages'); manifest={};zip_summary=[]; actual_files=0
for ident,exp in e['packages'].items():
 base=P/ident;m=load(base/'manifest.json');manifest[ident]=m
 actual={str(p.relative_to(base)):p for p in base.rglob('*') if p.is_file()};check(set(actual)==set(exp['files']),'file membership '+ident);actual_files+=len(actual)
 check(set(actual)=={'manifest.json'}|{f['path'] for f in m['files']},'no undeclared files '+ident)
 for rel,p in actual.items():
  check(stat.S_ISREG(p.lstat().st_mode) and not p.is_symlink(),'regular directory payload '+ident+'/'+rel)
  b=p.read_bytes();check({'size_bytes':len(b),'sha256':sha(b)}==exp['files'][rel],'expected actual bytes '+ident+'/'+rel)
 for f in m['files']:
  b=actual[f['path']].read_bytes();check(len(b)==f['size_bytes'] and sha(b)==f['sha256'],'manifest actual bytes '+ident+'/'+f['path']);check(len(b)<=25*1024**2,'single file capacity '+ident+'/'+f['path'])
 check(sha(canonical(m))==exp['manifest_jcs_sha256'],'manifest JCS '+ident);check(sha((base/'manifest.json').read_bytes())==exp['manifest_bytes_sha256'],'manifest transport bytes '+ident)
 for n,i in enumerate(m['items']):
  expected=exp['items'][n];check(expected['index']==n,'original row index '+ident+str(n))
  if 'body' in i['snapshot']:
   check(fp(i)==expected['fingerprint'],'external JCS '+ident+str(n));check(i.get('declared_fingerprint',fp(i))==fp(i),'sender fingerprint excluded '+ident+str(n))
  else:check(expected['fingerprint'] is None,'invalid row retains absent fingerprint '+ident+str(n))
 check(not set(m)&{'actor','workspace','workspace_ref','operation_id','receipt_id','accepted','ready'},'producer does not assert receiver authority '+ident)
 for name in [exp['zip']['path']]+(['archives/normal-three-repacked.zip'] if ident=='normal-three' else []):
  p=P/name;b=p.read_bytes();record=e['repacked'] if name.endswith('repacked.zip') else exp['zip'];check(sha(b)==record['sha256'] and len(b)==record['size_bytes'],'ZIP transport hash '+name)
  with zipfile.ZipFile(p) as z:
   check(z.testzip() is None,'standard ZIP actual CRC '+name); infos=z.infolist();check(len(infos)==len(actual) and len({i.filename for i in infos})==len(infos),'ZIP unique exact count '+name)
   check({i.filename for i in infos}==set(actual),'ZIP membership '+name)
   check([i.filename for i in infos]==sorted(actual,reverse=name.endswith('repacked.zip')),'ZIP deterministic order '+name)
   for i in infos:
    check(z.read(i)==actual[i.filename].read_bytes(),'ZIP decoded bytes '+name+'/'+i.filename)
    check(i.create_system==3 and stat.S_ISREG(i.external_attr>>16) and stat.S_IMODE(i.external_attr>>16)==0o644,'ZIP unix regular 0644 '+name+'/'+i.filename)
    check(i.date_time==(1980,1,1,0,0,0) and not i.flag_bits&1 and i.flag_bits&0x800 and i.compress_type==(8 if name.endswith('repacked.zip') else 0),'ZIP legal deterministic headers '+name+'/'+i.filename)
   check(len(infos)<=2000 and sum(i.file_size for i in infos)<=250*1024**2 and len(b)<=50*1024**2,'ZIP approved capacity '+name)
   zip_summary.append({'path':name,'entries':len(infos),'method':infos[0].compress_type,'sha256':sha(b)})
check(actual_files+10+2==40,'40 generated files, README/attributes excluded')
# Semantic meaning and dependency accuracy independent of generator.
three=manifest['normal-three'];check([i['item_id'] for i in three['items']]==['synthetic-definition','synthetic-rule','synthetic-field-mapping'],'three stable synthetic identities')
for n,item in enumerate(three['items']):
 s=item['snapshot'];check(s['body']['coverage']=='full' and '不是' in s['summary'],'full synthetic claim distinct from real efficacy '+str(n));check(s['sources'][0]['representation']=='original_bytes','actual synthetic source representation '+str(n))
 semf=next(f for f in three['files'] if f['sha256']==s['semantics'][0]['sha256']);sem=load(P/'normal-three'/semf['path']);check(sem['objects'][0]['type']==['metric','rule','field_mapping'][n],'semantic object role '+str(n))
 check(sem['objects'][0]['source_refs']==['synthetic-source'],'semantic source resolves '+str(n))
 if n:
  d=s['dependencies'][0];target=three['items'][0];check((d['namespace'],d['item_id'],d['item_version'],d['expected_fingerprint'])==(target['namespace'],target['item_id'],target['item_version'],fp(target)),'exact dependency fingerprint '+str(n));check(d['required_for']==('body' if n==1 else 'semantics') and d['scope'] and d['strength']=='required','dependency distinct purpose '+str(n))
  check(sem['statements'][0]['object']['external']=={k:d[k] for k in ('namespace','item_id','item_version','expected_fingerprint')},'semantic exact external ref '+str(n))
check(load(P/'normal-three/evidence/synthetic-record.json')['synthetic_record']['status']=='confirmed','source field exists')
fm=load(P/'normal-three/semantics/synthetic-field-mapping.json')['objects'][0];check(fm['field_pointer']=='/synthetic_record/status' and fm['data_source']=='本包合成 JSON','field mapping location/data source')
for scope in ['body','semantics']:
 m=manifest['missing-'+scope+'-dependency'];d=m['items'][0]['snapshot']['dependencies'][0];check(d['required_for']==scope and d['item_version']==7 and d['scope'] and len(d['expected_fingerprint'])==64,'missing exact dependency '+scope);check(not any(i['item_id']==d['item_id'] for i in m['items']),'target actually absent '+scope)
a=manifest['normal-minimal'];b=manifest['same-version-different'];check(all(a[k]==b[k] for k in ('producer_id','package_id','package_version')) and all(a['items'][0][k]==b['items'][0][k] for k in ('namespace','item_id','item_version')) and fp(a['items'][0])!=fp(b['items'][0]),'same exact version distinct formal content')
u=load(P/'unsupported-semantics/semantics/unsupported.json');check(u['schema_id']=='urn:example:future-semantics' and e['packages']['unsupported-semantics']['semanticStates']==['unsupported'],'unknown schema preserved unsupported')
link=manifest['link-only']['items'][0]['snapshot'];check('body' not in link and link['sources'][0]['representation']=='link' and 'sha256' not in link['sources'][0],'link never claims saved body/original')
partial=manifest['partial-items'];check(partial['items'][0]['snapshot']['body']['sha256'] in {f['sha256'] for f in partial['files']} and partial['items'][1]['snapshot']['body']['sha256'] not in {f['sha256'] for f in partial['files']},'partial good and bad body at exact separate indices')
cycle=load(P/'legal-semantic-cycle/semantics/cycle.json');check([(s['subject']['id'],s['object']['id'],s['assertion_kind']) for s in cycle['statements']]==[('a','b','candidate'),('b','a','inference')],'legal cycle has candidate/inference without fake confirmed fact')
# Frozen receiver seed and BE02 request identity: explicitly not production execution.
sc=load(P/'receiver-scenarios.json');check(sc['synthetic'] and sc['executed'] is False,'receiver data unexecuted'); old=json.loads(git('show','ac7b0ada70969d6fb90ab91f320e387770050866:tests/fixtures/knowledge-delivery-packages/receiver-scenarios.json'));check(set(next(s for s in old['scenarios'] if s['id']=='concurrent-local-baseline')['request'])=={'operationId','frozenLocalRevision'},'old ac7 exact request genuinely incomplete')
for s in sc['scenarios']:
 if s['id'] not in ['concurrent-local-baseline','lost-ack-unknown']:continue
 r=s['request'];seed=s['precondition']['localKnowledge'];actor=s['precondition']['actor'];check(r['workspaceId']==seed['workspaceId'],'frozen workspace '+s['id']);check(r['package']['manifestDigest']==sha(canonical(three)) and r['package']['transport']['sha256']==sha((P/'archives/normal-three.zip').read_bytes()),'frozen package/transport '+s['id']);check(r['package']['transport']['sizeBytes']==(P/'archives/normal-three.zip').stat().st_size,'frozen transport size '+s['id'])
 def localfp(k):return sha(canonical({'namespace':'aurora.local:'+k['workspaceId'],'item_id':k['id'],'item_version':k['version'],'snapshot':k['snapshot']}))
 check(seed['fingerprint']==localfp(seed),'seed actual local fingerprint '+s['id'])
 check([x['index'] for x in r['selections']]==[0,2],'exact selected indices '+s['id'])
 for sel in r['selections']:
  i=three['items'][sel['index']];check(sel['external']==dict({k:i[k] for k in ('namespace','item_id','item_version')},fingerprint=fp(i)),'selected exact external fingerprint '+s['id']+str(sel['index']))
  snap=i['snapshot'];digests=sorted({snap['body']['sha256']}|{x['sha256'] for x in snap.get('sources',[]) if 'sha256' in x}|{x['sha256'] for x in snap.get('semantics',[])}|{x['sha256'] for x in snap.get('verification',[])})
  check(sel['materialDigests']==digests and sel['scopes']==['body','metadata','sources','semantic_materials','verification_materials'] and sel['semanticActivation']=='not_requested','frozen all scope/materials '+s['id']+str(sel['index']))
 rev,new=r['selections'];check(rev['action']=='revise' and rev['targetId']==seed['id'] and rev['localBaseline']=={k:seed[k] for k in ('workspaceId','id','revision','version','fingerprint')},'accurate revise baseline '+s['id']);check(new['action']=='new' and new['localBaseline'] is None and new['targetId'] in s['precondition']['absentLocalIds'],'new target absent seed '+s['id'])
 def requesthash(request,act=actor,workspace=r['workspaceId']):return sha(canonical({'workspaceId':workspace,'actor':act,'action':s['digestAction'],'input':request}))
 check(s['requestDigest']==requesthash(r),'independent BE02 digest '+s['id'])
 for field in ['scope','baseline','external','actor','workspace']:
  clone=json.loads(json.dumps(r));act=actor;ws=r['workspaceId']
  if field=='scope':clone['selections'][0]['scopes']=['body']
  elif field=='baseline':clone['selections'][0]['localBaseline']['revision']+=1
  elif field=='external':clone['selections'][0]['external']['item_version']+=1
  elif field=='actor':act=dict(actor,id='different-actor')
  else:ws='different-workspace'
  check(requesthash(clone,act,ws)!=s['requestDigest'],'digest binds '+field+' '+s['id'])
 if s['id']=='concurrent-local-baseline':
  obs=s['observedLocalKnowledge'];check(obs['id']==seed['id'] and obs['version']==3 and obs['revision']==5 and seed['version']==2 and seed['revision']==4 and obs['fingerprint']==localfp(obs) and obs['fingerprint']!=seed['fingerprint'],'real exact concurrent seed/observation');check(s['expectedAffectedSelection']['index']==0 and s['independentSelection']['index']==2,'affected/independent separation')
 else:check(s['retryRequest']==r and s['retryRequestDigest']==s['requestDigest'] and s['recoveryQueries']==[{'workspaceId':r['workspaceId'],'operationId':r['operationId']}]*2,'unknown exact retry and original query keys')
# Every listed evidence hash independently recomputed.
for rel in ['openspec/changes/knowledge-delivery-contract/evidence/final-delivery','openspec/changes/knowledge-delivery-fixtures/evidence/author','openspec/changes/knowledge-delivery-fixtures/evidence/frozen-request-repair']:
 d=ROOT/rel
 for p,h in load(d/'manifest.json').items():check(sha((d/p).read_bytes())==h,'evidence original SHA '+rel+'/'+p)
OUT.joinpath('inventory.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2)+'\n');OUT.joinpath('verification.json').write_text(json.dumps({'candidate':HEAD,'base':BASE,'pass':len(checks),'zip':zip_summary,'checks':checks},ensure_ascii=False,indent=2)+'\n');print(json.dumps({'candidate':HEAD,'pass':len(checks),'zip_count':len(zip_summary),'package_count':len(manifest),'generated_files':actual_files+12},ensure_ascii=False))
