from pathlib import Path
import json,hashlib,datetime
p=Path('.').resolve();sha='cfa7055a07a37df9678b1fa26a45bfc7679ddab8'
checks=json.loads((p/'independent-f5-02/checks.json').read_text());audit=json.loads((p/'git-evidence-readback.json').read_text());assert audit['count']==1151 and not audit['bad'];assert not checks['errors'] and not checks['external']
scope={'candidate':sha,'previous':'cae5eb19cda994ceb4e72d7dd8b78d86073772b8','baseline':'fd832fe73cd5baf56550d30faf14242fb1a52300','reviewer':'/root/i04h_full_independent_review','author':'/root','conclusion':'PASS_INDEPENDENT_REVIEW_CURRENT_MANUAL_SCOPE','remainingActionable':[],'resolved':['F1','F2','F3','F4','F5','E0_ROOT_LOG_MISSING','E1_THREE_SYNTHETIC_SQLITE_MISSING'],'candidateGitBlobs':5501,'gitEvidenceCount':1151,'gitEvidenceBytes':audit['bytes'],'gitEvidenceErrors':0,'currentRerun':{'typecheck':'PASS','boundaries':'PASS','build':'PASS','smoke':'PASS','productionI04H':{'pass':10,'fail':0,'skip':0},'independentF5StateDirectionCombinations':8,'themeViewportCombinations':6,'frozenClarificationAccurateReply':'PASS'},'reusedCaeIndependent':{'core':169,'fullProductionBrowser':71,'httpVariants':16,'realQuota':'PASS','unknown':'PASS','lateHigherKnown':'PASS','mainSchema8To9':'PASS','basis':['product-diff.patch','range-reuse-basis.json','unchanged-range-hashes.json']},'sourceModified':False,'testsModified':False,'specsModified':False,'fixedEvidenceModified':False,'gitWrites':False,'githubWrites':False,'syntheticOnly':True,'build':checks['build'],'excluded':['candidate/','manifest.json','manifest-readback.json'],'userCurrentCandidateScreenshotApproval':False,'currentHeadCiIndependentlyQueried':False,'prOpened':False,'frozenAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat()}
(p/'review-scope.json').write_text(json.dumps(scope,ensure_ascii=False,indent=2)+'\n')
entries=[]
for f in sorted(p.rglob('*')):
 rel=f.relative_to(p)
 if rel.parts[0]=='candidate' or str(rel) in ['manifest.json','manifest-readback.json'] or not f.is_file():continue
 b=f.read_bytes();entries.append({'path':str(rel),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
m={'candidate':sha,'reviewer':scope['reviewer'],'count':len(entries),'bytes':sum(e['bytes'] for e in entries),'excludes':scope['excluded'],'entries':entries}
(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
errors=[]
for e in entries:
 b=(p/e['path']).read_bytes()
 if len(b)!=e['bytes'] or hashlib.sha256(b).hexdigest()!=e['sha256']:errors.append(e['path'])
old=json.loads((p/'old-review-archive-readback.json').read_text())
for e in old:
 q=p.parent/e['archive'];assert hashlib.sha256((q/'report.md').read_bytes()).hexdigest()==e['reportSha256'];assert hashlib.sha256((q/'manifest.json').read_bytes()).hexdigest()==e['manifestSha256']
receipt={'candidate':sha,'count':len(entries),'bytes':m['bytes'],'readbackErrors':errors,'old051AndCaeUnchanged':True,'reportSha256':hashlib.sha256((p/'report.md').read_bytes()).hexdigest(),'manifestSha256':hashlib.sha256((p/'manifest.json').read_bytes()).hexdigest(),'pngCount':sum(e['path'].endswith('.png') for e in entries),'syntheticSqlite':[e for e in entries if e['path'].endswith('.sqlite')]}
(p/'manifest-readback.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps(receipt,ensure_ascii=False,indent=2))
