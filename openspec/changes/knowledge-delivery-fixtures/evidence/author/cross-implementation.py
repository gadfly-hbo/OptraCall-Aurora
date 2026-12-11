from pathlib import Path
import json,hashlib,zipfile,stat
root=Path('/workspace/OptraCall-Aurora/tests/fixtures/knowledge-delivery-packages');expected=json.loads((root/'expected.json').read_text());sha=lambda b:hashlib.sha256(b).hexdigest()
def jcs(value):
 def check(v):
  if isinstance(v,dict):
   assert all(k.isascii() for k in v)
   for x in v.values():check(x)
  elif isinstance(v,list):
   for x in v:check(x)
  elif isinstance(v,(int,float)) and not isinstance(v,bool):assert isinstance(v,int) and abs(v)<=9007199254740991
 check(value);return json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
reports=[]
for name,e in expected['packages'].items():
 base=root/name;m=json.loads((base/'manifest.json').read_text());assert sha(jcs(m))==e['manifest_jcs_sha256']
 for item,identity in zip(m['items'],e['items']):
  if identity['fingerprint'] is not None:assert sha(jcs({k:item[k] for k in ['namespace','item_id','item_version','snapshot']}))==identity['fingerprint']
 archive=root/e['zip']['path'];assert sha(archive.read_bytes())==e['zip']['sha256']
 with zipfile.ZipFile(archive) as z:
  assert z.testzip() is None;assert sorted(z.namelist())==sorted(e['files']);assert len(z.namelist())==len(set(z.namelist()))
  for i in z.infolist():
   assert not i.is_dir() and not(i.flag_bits&1);assert stat.S_ISREG(i.external_attr>>16);assert i.date_time==(1980,1,1,0,0,0);b=z.read(i);assert b==(base/i.filename).read_bytes();assert sha(b)==e['files'][i.filename]['sha256'];assert len(b)==e['files'][i.filename]['size_bytes']
 reports.append({'package':name,'files':len(e['files']),'standard_zip_crc_and_exact_bytes':True,'independent_ascii_key_safe_integer_jcs':True})
with zipfile.ZipFile(root/expected['repacked']['path']) as z:
 assert z.testzip() is None;assert all(i.compress_type==zipfile.ZIP_DEFLATED for i in z.infolist());assert sorted(z.namelist())==sorted(expected['packages']['normal-three']['files'])
 for n in z.namelist():assert z.read(n)==(root/'normal-three'/n).read_bytes()
 assert sha(jcs(json.loads(z.read('manifest.json'))))==expected['repacked']['manifest_jcs_sha256']
assert sha((root/expected['repacked']['path']).read_bytes())==expected['repacked']['sha256']
print(json.dumps({'author_cross_implementation':True,'not_non_author_review':True,'packages':reports,'repacked_standard_deflate_exact_bytes':True,'no_extract_no_execution_no_network':True},ensure_ascii=False,indent=2))
