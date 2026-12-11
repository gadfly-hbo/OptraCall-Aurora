from pathlib import Path
import json,hashlib
root=Path('/workspace/OptraCall-Aurora/tests/fixtures/knowledge-delivery-packages')
s=json.loads((root/'receiver-scenarios.json').read_text());m=json.loads((root/'normal-three/manifest.json').read_text())
def digest(v):return hashlib.sha256(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
rows=[]
for item in s['scenarios']:
 if item['id'] not in ['concurrent-local-baseline','lost-ack-unknown']:continue
 r=item['request'];seed=item['precondition']['localKnowledge'];assert digest({'namespace':'aurora.local:'+seed['workspaceId'],'item_id':seed['id'],'item_version':seed['version'],'snapshot':seed['snapshot']})==seed['fingerprint']
 assert digest({'workspaceId':r['workspaceId'],'actor':item['precondition']['actor'],'action':item['digestAction'],'input':r})==item['requestDigest']
 assert digest(m)==r['package']['manifestDigest'];assert hashlib.sha256((root/r['package']['transport']['path']).read_bytes()).hexdigest()==r['package']['transport']['sha256']
 for chosen in r['selections']:
  e=chosen['external'];actual=next(v for v in m['items'] if all(v[k]==e[k] for k in ['namespace','item_id','item_version']));assert digest({k:actual[k] for k in ['namespace','item_id','item_version','snapshot']})==e['fingerprint'];assert set(chosen['materialDigests'])<=set(f['sha256'] for f in m['files'])
 if item['id']=='lost-ack-unknown':assert r==item['retryRequest'];assert item['requestDigest']==item['retryRequestDigest'];assert all(q=={'workspaceId':r['workspaceId'],'operationId':r['operationId']} for q in item['recoveryQueries'])
 else:
  actual=item['observedLocalKnowledge'];assert actual['id']==seed['id'];assert digest({'namespace':'aurora.local:'+actual['workspaceId'],'item_id':actual['id'],'item_version':actual['version'],'snapshot':actual['snapshot']})==actual['fingerprint']
 rows.append({'scenario':item['id'],'request_digest':item['requestDigest'],'selected_indices':[i['index'] for i in r['selections']],'cross_implementation_hashes_and_exact_refs':True,'receiver_executed':False})
print(json.dumps({'author_cross_implementation':True,'not_non_author_review':True,'scenarios':rows},indent=2))
