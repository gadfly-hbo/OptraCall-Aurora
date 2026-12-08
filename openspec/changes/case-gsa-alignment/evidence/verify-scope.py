#!/usr/bin/env python3
"""Read-only checks of this documentation candidate; not product acceptance."""
from pathlib import Path
import json
import re
import subprocess
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[4]
BASE = "3c5fa0914a853d1fc698d1dbfb5150e127b9344c"
run = lambda *args: subprocess.check_output(args, cwd=ROOT, text=True)
before = json.loads(run("git", "show", f"{BASE}:docs/v0.1.0-coverage.json"))
after = json.loads((ROOT / "docs/v0.1.0-coverage.json").read_text(encoding="utf-8"))
old = {r["id"]: r for r in before["requirements"]}
new = {r["id"]: r for r in after["requirements"]}
assert old.keys() == new.keys() and len(old) == 747
synced = {"E01-1", "E01-2", "E01-5", "E05-4"}
for id, row in old.items():
    for key in ("source", "requirement", "packages", "source_access"):
        assert row.get(key) == new[id].get(key), (id, key)
    if id not in synced:
        assert row["status"] == new[id]["status"] and row["evidence"] == new[id]["evidence"], id
    else:
        assert new[id]["status"] == "delivered" and any("7499523462" in ref for ref in new[id]["evidence"]), id
print("PASS 747 original bodies/owners/access retained; four manual rows synced to final delivered receipt")

changed = [path for path in run("git", "diff", "--name-only", "-z", BASE).split("\0") if path]
allowed = lambda path: path in ("AGENTS.md", "README.md") or path.startswith(("docs/", "openspec/changes/case-gsa-alignment/", "reference/ui/case-gsa-04/")) or path == "scripts/check-v010-coverage.py"
assert changed and all(allowed(p) for p in changed), "out-of-scope change"
assert not any(p.startswith(("src/", "tests/", ".github/", "reference/optracall/", "reference/ui/management-hub-v13-redesign-2/", "attachments/")) for p in changed)
assert run("git", "diff", BASE, "--", "src", "tests", "package.json", "package-lock.json", ".github", "scripts/macos", "scripts/build.mjs", "scripts/smoke.mjs", "reference/optracall", "reference/ui/management-hub-v13-redesign-2") == ""
print("PASS runtime/tests/SDK/lock/build/CI/launchers and both older frozen inputs unchanged")

links = 0
for path in changed:
    file = ROOT / path
    if file.suffix in (".md", ".json", ".py", ".log", ".html", ".js", ".css", ".mjs"):
        body = file.read_text(encoding="utf-8")
        assert "\x00" not in body, path
    if file.suffix != ".md" or path.startswith(("reference/ui/case-gsa-04/candidate/", "openspec/changes/case-gsa-alignment/evidence/resumption/")):
        continue  # Preserve historical spelling; current formal links must be portable.
    for target in re.findall(r"(?<!\\)\]\(([^)]+)\)", body):
        if target.startswith(("https://", "http://", "mailto:", "#", "codex:")):
            continue
        target = unquote(target.split("#")[0].strip("<>"))
        assert not target.startswith("/workspace/"), (path, "temporary formal link")
        assert (file.parent / target).is_file(), (path, target)
        links += 1
print(f"PASS UTF-8 and {links} current local Markdown links; frozen/history links are source records")

# Do not print matching content: a failure must not disclose a possible secret.
secret = re.compile(r"(?:gh[pousr]_[A-Za-z0-9]{24,}|sk-[A-Za-z0-9]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)")
for path in changed:
    raw = (ROOT / path).read_bytes()
    assert not secret.search(raw.decode("utf-8", errors="ignore")), f"possible sensitive content: {path}"
print("PASS bounded public-content scan; copied prototype/evidence are synthetic design records")
