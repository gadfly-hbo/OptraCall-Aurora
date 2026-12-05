#!/usr/bin/env python3
"""Check the release ledger against approved source bytes; optionally render its index.

This verifies planning coverage, never product completion. It uses Python's standard
library and is deliberately separate from the runtime/SDK verification pipeline.
"""
import argparse
from collections import Counter
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
LEDGER = ROOT / "docs/v0.1.0-coverage.json"
INDEX = ROOT / "docs/v0.1.0-task-index.md"
EXPECTED = {"product": 542, "cpt": 38, "cpt_validation": 9, "kc": 48,
            "kc_validation": 8, "integration": 7, "retirement": 15,
            "architecture": 9, "reuse": 71}
GROUPS = dict(zip("WHCPTBEASGKO", (27, 28, 46, 40, 44, 40, 65, 43, 37, 48, 80, 44)))
LABELS = {"product": "产品子决定", "cpt": "CPT38 工程决定",
          "cpt_validation": "CPT 验收目标", "kc": "KC48 交付合同",
          "kc_validation": "KCT 验收目标", "integration": "IN 接入规则",
          "retirement": "R 退役/保留边界", "architecture": "TA 架构边界",
          "reuse": "精选复用评估"}
STATUS = {"pending": "待实施/验收", "partial": "部分已交付，仍需收口", "delivered": "已交付"}

# These rules come from the approved source tables, independently of the ledger.
# In particular T/B column 1 describes the old demo; column 2 is the target.
SPEC_ROOT = "reference/optracall/openspec/changes/"
DOC_ROOT = "reference/optracall/docs/"
PRODUCT_SOURCES = (
    "global-w-v2", "home-h-v3", "case-c-v4", "project-p-v5", "task-t-v6",
    "brief-b-v7", "external-e-v8", "assistant-a-v9", "strategy-s-v10",
    "goal-g-v11", "knowledge-k-v12", "settings-o-v13",
)
PRODUCT_PATTERN = r"[WHCPTBEASGKO]\d{2}-\d+(?=\s|$)"
SOURCE_RULES = [
    (SPEC_ROOT + "management-hub-" + name + "/spec.md", "product",
     2 if name in ("task-t-v6", "brief-b-v7") else 1, PRODUCT_PATTERN)
    for name in PRODUCT_SOURCES
] + [
    (SPEC_ROOT + "management-hub-cpt-model-services/spec.md", "cpt", 2, r"(?:DM|SB)\d{2}(?=\s|$)"),
    (SPEC_ROOT + "management-hub-cpt-model-services/spec.md", "cpt_validation", 1, r"CPT-V\d{2}(?=\s|$)"),
    (SPEC_ROOT + "management-hub-knowledge-contract/spec.md", "kc", 2, r"KC\d{2}(?=\s|$)"),
    (SPEC_ROOT + "management-hub-knowledge-contract/spec.md", "kc_validation", 1, r"KCT-V\d{2}(?=\s|$)"),
    ("docs/engineering-workflow.md", "integration", 1, r"IN0[1-7](?=\s|$)"),
    (DOC_ROOT + "OptraCall_原产品删减与后端架构_讨论稿_v0.1.md", "retirement", 2, r"R\d{2}(?=\s|$)"),
    (DOC_ROOT + "OptraCall_原产品删减与后端架构_讨论稿_v0.1.md", "architecture", 2, r"TA\d{2}(?=\s|$)"),
    (DOC_ROOT + "OptraCall_旧语义与分析资产_代码复用评估_v0.1.md", "reuse", -1, r"RU\d{2}(?=\s|$)"),
    (DOC_ROOT + "OptraCall_Semantica系统能力与复用补充评估_v0.1.md", "reuse", -1, r"SM\d{2}(?=\s|$)"),
    (DOC_ROOT + "OptraCall_前后端与工程底座_代码复用评估_v0.1.md", "reuse", -1, r"(?:FE|BE|EN)\d{2}(?=\s|$)"),
]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def local_reference(ref):
    if not ref.startswith("https://"):
        require((ROOT / ref.split("#")[0]).is_file(), f"missing evidence: {ref}")


def check(data):
    require(data["schema_version"] == 1 and data["version"] == "0.1.0", "ledger format")
    packages = {p["id"]: p for p in data["packages"]}
    require(len(packages) == len(data["packages"]), "duplicate package")
    visited, visiting = set(), set()

    def visit(id):
        require(id in packages, f"unknown dependency: {id}")
        require(id not in visiting, f"dependency cycle: {id}")
        if id in visited:
            return
        visiting.add(id)
        p = packages[id]
        require(p["title"] and p["acceptance"], f"missing scope: {id}")
        require(p["status"] in STATUS, f"invalid package status: {id}")
        if p["status"] == "delivered":
            require(p["evidence"], f"delivered package without evidence: {id}")
        for ref in p["evidence"]:
            local_reference(ref)
        for dep in p["depends_on"]:
            visit(dep)
        visiting.remove(id)
        visited.add(id)

    for id in packages:
        visit(id)

    expected = {}
    source_keys = set()
    source_rules = {(s["path"], s["kind"], s["requirement_column"], s["id_pattern"]) for s in data["sources"]}
    require(source_rules == set(SOURCE_RULES) and len(data["sources"]) == len(SOURCE_RULES),
            "approved source layout differs")
    for s in data["sources"]:
        key = (s["path"], s["id_pattern"])
        require(key not in source_keys, f"duplicate source: {key}")
        source_keys.add(key)
        raw = (ROOT / s["path"]).read_bytes()
        require(hashlib.sha256(raw).hexdigest() == s["sha256"], f"source changed: {s['path']}")
        for line, text in enumerate(raw.decode("utf-8").splitlines(), 1):
            if not text.startswith("|"):
                continue
            cells = [c.strip() for c in text.strip().strip("|").split("|")]
            m = re.match(s["id_pattern"], cells[0])
            if not m:
                continue
            id = m.group(0)
            require(id not in expected, f"duplicate approved ID: {id}")
            col = s["requirement_column"]
            body = " | ".join(cells[1:]) if col == -1 else cells[col]
            expected[id] = (s["kind"], s["path"], line, body)

    actual = {r["id"]: r for r in data["requirements"]}
    require(len(actual) == len(data["requirements"]), "duplicate ledger ID")
    require(actual.keys() == expected.keys(),
            f"coverage differs: missing {expected.keys() - actual.keys()}, extra {actual.keys() - expected.keys()}")
    counts = Counter(v[0] for v in expected.values())
    require(dict(counts) == EXPECTED, f"contract counts: {counts}")
    product_ids = [id for id, v in expected.items() if v[0] == "product"]
    require(Counter(id[0] for id in product_ids) == GROUPS, "product group counts")
    require(len({id.split('-')[0] for id in product_ids}) == 112, "main modules")
    for id, r in actual.items():
        kind, path, line, body = expected[id]
        require((r["source"], r["line"], r["requirement"]) == (path, line, body), f"source mismatch: {id}")
        require(r["packages"] and len(set(r["packages"])) == len(r["packages"]), f"missing/duplicate owner: {id}")
        require(set(r["packages"]) <= packages.keys(), f"unknown owner: {id}")
        require(r["status"] in STATUS, f"invalid status: {id}")
        if r["status"] != "pending":
            require(r["evidence"], f"status without evidence: {id}")
        if r["status"] != "delivered":
            require(any(packages[p]["status"] != "delivered" for p in r["packages"]),
                    f"unfinished row has no open owner: {id}")
        for ref in r["evidence"]:
            local_reference(ref)
        if kind == "reuse":
            require(r.get("source_access"), f"reuse access not declared: {id}")
    # The approved manifest is historical, so verify its snapshot inputs rather
    # than substituting later canonical revisions for the two product documents.
    base = ROOT / "reference/optracall/openspec/changes/management-hub-v13-approved-baseline"
    manifest = json.loads((base / "baseline-manifest.json").read_text())
    require(len(manifest["files"]) == 106, "v13 approved input count")
    for path, info in manifest["files"].items():
        file = base / "snapshot" / path
        require(file.is_file(), f"approved snapshot missing: {path}")
        require(hashlib.sha256(file.read_bytes()).hexdigest() == info["sha256"], f"approved snapshot changed: {path}")
    return expected


def self_test(data):
    """Retain the two independently found failure modes as bounded counterexamples."""
    wrong_column = deepcopy(data)
    for source in wrong_column["sources"]:
        if source["kind"] == "product" and source["requirement_column"] == 2:
            source["requirement_column"] = 1
            lines = (ROOT / source["path"]).read_text(encoding="utf-8").splitlines()
            for row in wrong_column["requirements"]:
                if row["source"] == source["path"]:
                    row["requirement"] = lines[row["line"] - 1].strip("|").split("|")[1].strip()
    no_open_owner = deepcopy(data)
    row = next(r for r in no_open_owner["requirements"] if r["id"] == "BE01")
    row.update(status="pending", packages=["I01"])
    for name, bad, reason in (("84 T/B targets replaced with old demo", wrong_column, "approved source layout differs"),
                              ("unfinished row assigned only to completed package", no_open_owner, "unfinished row has no open owner: BE01")):
        try:
            check(bad)
        except ValueError as error:
            require(str(error) == reason, f"counterexample rejected for unrelated reason: {error}")
            print(f"PASS rejected: {name}")
        else:
            raise ValueError(f"counterexample incorrectly accepted: {name}")


def escape(text):
    # Historical links inside quoted requirements retain their source spelling,
    # but must not become misleading relative links from the generated index.
    return text.replace("|", "\\|").replace("[", "\\[").replace("]", "\\]")


def render(data, expected):
    out = ["# v0.1.0 全任务与逐项来源索引", "",
           "由 `docs/v0.1.0-coverage.json` 生成；运行 `python3 scripts/check-v010-coverage.py --write` 更新。",
           "执行方式、阶段和完成口径见[总计划](v0.1.0-execution-plan.md)。此表是任务归属，不是 747 项均已完成的报告。",
           "状态按真实证据维护；`待实施/验收` 也包括已写合同但尚未落生产的约束。复用行登记候选处理责任，不要求把外部/退役/条件能力全部迁入。", "",
           "## 全部工程工作包", "", "| 工作包 | 状态 | 依赖 | 完成条件 |", "| --- | --- | --- | --- |"]
    for p in data["packages"]:
        refs = "；".join(f"[证据{i+1}]({ref if ref.startswith('https://') else '../'+ref})" for i, ref in enumerate(p["evidence"]))
        out.append(f"| <a id=\"{p['id']}\"></a>**{p['id']}** {p['title']} | {STATUS[p['status']]} {refs} | {', '.join(p['depends_on']) or '—'} | {escape(p['acceptance'])} |")
    for kind in EXPECTED:
        out += ["", f"## {LABELS[kind]}（{EXPECTED[kind]}）", "",
                "| ID／原件行 | 已确认要求／评估原文 | 责任包 | 当前状态／已有证据 |", "| --- | --- | --- | --- |"]
        for r in data["requirements"]:
            if expected[r["id"]][0] != kind:
                continue
            owners = "、".join(f"[{p}](#{p})" for p in r["packages"])
            refs = "；".join(f"[已有证据{i+1}]({ref if ref.startswith('https://') else '../'+ref})" for i, ref in enumerate(r["evidence"]))
            access = "；" + escape(r["source_access"]) if "source_access" in r else ""
            out.append(f"| [{r['id']}](../{r['source']}#L{r['line']}) | {escape(r['requirement'])} | {owners} | {STATUS[r['status']]} {refs}{access} |")
    return "\n".join(out) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="render the human-readable index after checking")
    parser.add_argument("--self-test", action="store_true", help="check the independently found wrong-column and orphan-owner counterexamples")
    args = parser.parse_args()
    data = json.loads(LEDGER.read_text(encoding="utf-8"))
    expected = check(data)
    if args.self_test:
        self_test(data)
    text = render(data, expected)
    if args.write:
        INDEX.write_text(text, encoding="utf-8")
    require(INDEX.read_text(encoding="utf-8") == text, "task index stale; run with --write")
    print(f"PASS planning coverage: 12 groups / 112 modules / 542 decisions; {EXPECTED}; {len(data['packages'])} acyclic packages; 106 frozen snapshot inputs unchanged")
    print("This is coverage of the plan, not implementation, service readiness or release acceptance.")


if __name__ == "__main__":
    main()
