from pathlib import Path
import json,hashlib,datetime
p=Path('.').resolve();sha=(p/'candidate-sha.txt').read_text().strip();audit=json.loads((p/'git-evidence-readback.json').read_text());proof=json.loads((p/'equivalence-proof.json').read_text());build=json.loads((p/'build-equivalence.json').read_text());assert not audit['bad'] and audit['count']==1446 and proof['protectedTreeDelta']=='' and not proof['outsideAllowed']
scope={'candidate':sha,'reviewedProduct':'cfa7055a07a37df9678b1fa26a45bfc7679ddab8','reviewer':'/root/i04h_full_independent_review','author':'/root','conclusion':'PASS_FINAL_EVIDENCE_EQUIVALENCE','remainingActionable':[],'gitDiffPaths':297,'evidenceDelta':293,'progressDocs':4,'gitEvidenceCount':1446,'gitEvidenceBytes':audit['bytes'],'gitEvidenceErrors':0,'originalReviews':['051895c','cae5eb1','cfa7055'],'originalReportsAndManifestsIdentical':True,'archiveBlobs':5793,'frontendAssetsExactCfa':True,'hostOnlyBuildCommitLiteralDifferent':True,'newIndependentBuild':build['newIndependentArchiveBuild'],'build':'PASS','smoke':'PASS','newUiScreenshotsGenerated':False,'fullCoreOrBrowserSuiteRerun':False,'cleanCfaAuthorScreenshotMetadataCount':69,'sourceModified':False,'testsModified':False,'specsModified':False,'fixedEvidenceModified':False,'gitWrites':False,'githubWrites':False,'currentHeadCiIndependentlyQueried':False,'userCurrentCandidateScreenshotApproval':False,'prOpened':False,'excludes':['candidate/','manifest.json','manifest-readback.json'],'frozenAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat()}
(p/'review-scope.json').write_text(json.dumps(scope,ensure_ascii=False,indent=2)+'\n');entries=[]
for f in sorted(p.rglob('*')):
 r=f.relative_to(p)
 if r.parts[0]=='candidate' or str(r) in ['manifest.json','manifest-readback.json'] or not f.is_file():continue
 b=f.read_bytes();entries.append({'path':str(r),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
m={'candidate':sha,'reviewer':scope['reviewer'],'count':len(entries),'bytes':sum(e['bytes'] for e in entries),'excludes':scope['excludes'],'entries':entries};(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
errors=[]
for e in entries:
 b=(p/e['path']).read_bytes()
 if len(b)!=e['bytes'] or hashlib.sha256(b).hexdigest()!=e['sha256']:errors.append(e['path'])
for e in json.loads((p/'original-review-readback.json').read_text()):
 q=p.parent/e['archive'];assert hashlib.sha256((q/'report.md').read_bytes()).hexdigest()==e['reportSha256'];assert hashlib.sha256((q/'manifest.json').read_bytes()).hexdigest()==e['manifestSha256']
r={'candidate':sha,'count':len(entries),'bytes':m['bytes'],'readbackErrors':errors,'original051CaeCfaUnchanged':True,'reportSha256':hashlib.sha256((p/'report.md').read_bytes()).hexdigest(),'manifestSha256':hashlib.sha256((p/'manifest.json').read_bytes()).hexdigest()};(p/'manifest-readback.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r,indent=2))
