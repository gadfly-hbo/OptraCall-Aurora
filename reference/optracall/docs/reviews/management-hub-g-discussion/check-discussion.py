"""Check discussion structure and unchanged old inputs, not new G behavior."""
from pathlib import Path
import hashlib,json,re
ROOT=Path(__file__).resolve().parents[3]
E=Path(__file__).resolve().parent
DRAFT=ROOT/'docs/OptraCall_G01-G07_待决策清单_v0.1.md'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
before=json.loads((E/'baseline-before.json').read_text())
for n,h in {**before['prototypeFiles'],**before['documents']}.items():assert sha(ROOT/n)==h,('baseline changed',n)
s=DRAFT.read_text();rows=re.findall(r'^\| (G\d{2}-\d+) \| (.*?) \| (.*?) \| (.*?) \|$',s,re.M)
assert len(rows)==len(set(row[0] for row in rows))==48
assert [sum(row[0].startswith(f'G{i:02d}-') for row in rows) for i in range(1,8)]==[6,7,7,9,7,5,7]
classes=[row[3] for row in rows];assert {c:classes.count(c) for c in set(classes)}=={'UI':2,'spec':6,'两者':40}
assert all(row[1] and row[2] for row in rows)
assert '状态：待用户讨论或确认' in s and '当前仍为370子决定、88已确认主条目、24待讨论、112总主编号' in s
inventory=(ROOT/'docs/OptraCall_功能模块清单_v0.1.md').read_text();main=re.findall(r'^\| ([WHCPTBEASGKO]\d{2}) \|',inventory,re.M);assert len(main)==len(set(main))==112
read=json.loads((E/'read-observations.json').read_text());narrow=json.loads((E/'read-narrow-settled.json').read_text());assert read['formalBusinessUnchanged'] and read['browserClosed'] and narrow['browserClosed']
assert read['htmlSha256']==narrow['htmlSha256']==before['v10HtmlSha256'] and read['htmlBytes']==before['v10HtmlBytes']
assert not read['errors'] and not read['externalRequests'] and len(read['observations'])==8 and all(o['actuallyViewed'] for o in read['observations']) and narrow['actuallyViewed']
missing=[]
for link in re.findall(r'\]\(([^)]+)\)',s):
 if ':' in link or link.startswith('#'):continue
 target=(DRAFT.parent/link.split('#')[0]).resolve()
 if not target.exists() and target!=E/'document-checks.json':missing.append(str(target))
assert not missing,missing
assert (E/'semantic-review.md').is_file()
report={'pass':True,'scope':'Discussion document consistency, actual v10 read scope and old-file preservation only; not G implementation acceptance or user approval','draftSha256':sha(DRAFT),'pendingGDecisions':48,'groupCounts':[6,7,7,9,7,5,7],'layers':{'UI':2,'spec':6,'两者':40},'confirmedSubDecisionsUnchanged':370,'confirmedMainItemsUnchanged':88,'pendingMainItemsUnchanged':24,'mainItems':112,'preservedPrototypeFiles':len(before['prototypeFiles']),'preservedSpecCanonicalFiles':len(before['documents']),'v10HtmlSha256':before['v10HtmlSha256'],'v10HtmlBytes':before['v10HtmlBytes'],'normalUIStateCategories':8,'originalScreenshotsActuallyViewed':9,'immediateResizeTransientRetained':True,'formalBusinessUnchanged':True,'browserClosed':True,'pageErrors':[],'externalRequests':[],'missingLinks':[],'semanticReviewSha256':sha(E/'semantic-review.md')}
(E/'document-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False))
