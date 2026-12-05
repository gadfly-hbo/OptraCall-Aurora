"""Document-only checks. Does not build or execute prototype business actions."""
from pathlib import Path
import collections
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
DOC = ROOT / "docs/OptraCall_K01-K11_待决策清单_v0.1.md"
REPORT = HERE / "document-checks.json"
text = DOC.read_text()
rows = re.findall(r"^\| (K\d{2}-\d+) \| (.*?) \| (.*?) \| (UI|spec|两者) \|$", text, re.M)
expected_counts = [7, 5, 7, 9, 6, 7, 6, 9, 8, 8, 8]
expected_ids = [f"K{group:02}-{item}" for group, count in enumerate(expected_counts, 1)
                for item in range(1, count + 1)]
checks = []

def check(name, ok, detail=None):
    checks.append({"name": name, "pass": bool(ok), "detail": detail})

check("80 sequential unique decisions in original 11 groups", [r[0] for r in rows] == expected_ids)
layers = dict(collections.Counter(r[3] for r in rows))
check("3 UI / 12 spec / 65 both", layers == {"两者": 65, "UI": 3, "spec": 12}, layers)
check("Each row has proposal and grounded v11 comparison", all(a and b for _, a, b, _ in rows))
headings = re.findall(r"^## (K\d{2}) (.*?)（(\d+)项）$", text, re.M)
check("Group headings agree with exact row counts", [int(h[2]) for h in headings] == expected_counts)
check("Pending status and unchanged count are explicit", all(s in text for s in [
    "待用户讨论或确认", "418个已确认子决定", "95个已确认主条目", "17个待讨论主条目", "112个总主编号"]))

baseline = json.loads((HERE / "baseline-before.json").read_text())
protected = {**baseline["prototypeFiles"], **baseline["documents"]}
changed = []
for name, sha in protected.items():
    p = ROOT / name
    if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest() != sha:
        changed.append(name)
check("486 prototype files and 14 existing specs/canonical unchanged", len(protected) == 500 and not changed, changed)
index = ROOT / "docs/prototypes/management-hub-v11/index.html"
index_sha = hashlib.sha256(index.read_bytes()).hexdigest()
check("Exact v11 hash and bytes match source and draft", index_sha == baseline["indexSha256"] and
      index_sha in text and index.stat().st_size == 1866421)

broken = []
links = re.findall(r"\[[^\]]+\]\(([^)]+)\)", text)
for target in links:
    path = target.split("#", 1)[0]
    # The report itself is created below, then checked as a separate final step.
    if "://" not in path and path and (DOC.parent / path).resolve() != REPORT and not (DOC.parent / path).resolve().exists():
        broken.append(target)
check("All discussion local links except own generated report exist", not broken, broken)

obs = json.loads((HERE / "read-observations.json").read_text())
check("Read-only browser evidence basis", obs["htmlSha256"] == index_sha and
      obs["formalBusinessUnchanged"] and len(obs["observations"]) == 12 and obs["browserClosed"])
check("All captured images exist; actual viewing separately documented", all(
    (HERE / item["file"]).is_file() for item in obs["observations"]) and (HERE / "visual-review.md").is_file())

review = HERE / "semantic-review.md"
check("Independent focused document review exists", review.is_file())
check("Independent report identifies current discussion hash", review.is_file() and
      hashlib.sha256(DOC.read_bytes()).hexdigest() in review.read_text())
report = {
    "scope": "K80 pending discussion consistency and immutable v11/spec basis; not implementation or cloud/MCP acceptance",
    "document": str(DOC.relative_to(ROOT)),
    "sha256": hashlib.sha256(DOC.read_bytes()).hexdigest(),
    "bytes": DOC.stat().st_size,
    "decisions": len(rows), "groupCounts": expected_counts, "layers": layers,
    "protectedFiles": len(protected), "checks": checks,
    "pass": all(item["pass"] for item in checks)
}
REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
check("Own generated report link now exists", REPORT.is_file())
report["pass"] = all(item["pass"] for item in checks)
REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print(json.dumps({"pass": report["pass"], "checks": len(checks), "failed": [c for c in checks if not c["pass"]]}, ensure_ascii=False))
raise SystemExit(0 if report["pass"] else 1)
