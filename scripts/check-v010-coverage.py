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
STATUS["retired"] = "计划退役（历史包，不表示生产删除）"
ROW_STATUS = {"pending", "partial", "delivered"}
DISPOSITION = {"retained": "继续", "overridden": "覆盖", "transferred": "承接", "retired": "结构退役/保全"}
ALIGN_SPEC = "openspec/changes/case-gsa-alignment/spec.md"
ALIGN_INPUT = "reference/ui/case-gsa-04/manifest.json"
ALIGN_IDS = {f"CA{i:02}" for i in range(1, 25)}
HTML_HASH = "d99f83f3221d8be7cee41efd8ce1ed12ea2937526f230e068c8700d9a6f179d2"
CANDIDATE_HASH = "8fb1eae1d06251e92db339ab88e430db87c77e20b6399601240343dbca4c4038"
CONFIRMATION = "https://github.com/gadfly-hbo/OptraCall-Aurora/issues/29#issuecomment-7518576544"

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
    require(data["schema_version"] == 2 and data["version"] == "0.1.0", "ledger format")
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
            require(dep in packages, f"unknown dependency: {dep}")
            require(p["status"] == "retired" or packages[dep]["status"] != "retired",
                    f"active package depends on retired package: {id} -> {dep}")
            visit(dep)
        visiting.remove(id)
        visited.add(id)

    for id in packages:
        visit(id)

    alignment = data["alignment"]
    require(alignment["spec"] == ALIGN_SPEC and alignment["input_manifest"] == ALIGN_INPUT,
            "alignment input paths differ")
    spec_raw = (ROOT / ALIGN_SPEC).read_bytes()
    require(hashlib.sha256(spec_raw).hexdigest() == alignment["spec_sha256"], "alignment spec changed")
    delta_expected = {}
    for line, text in enumerate(spec_raw.decode("utf-8").splitlines(), 1):
        m = re.fullmatch(r"\| (CA\d{2}) \| (.+) \|", text)
        if m:
            require(m[1] not in delta_expected, f"duplicate delta clause: {m[1]}")
            delta_expected[m[1]] = (line, m[2])
    deltas = {r["id"]: r for r in alignment["requirements"]}
    require(len(deltas) == len(alignment["requirements"]) and deltas.keys() == delta_expected.keys() == ALIGN_IDS,
            "alignment clause coverage differs")

    def current_scope(scope, id):
        owners = scope["packages"]
        require(owners and len(set(owners)) == len(owners), f"missing/duplicate current owner: {id}")
        require(set(owners) <= packages.keys(), f"unknown current owner: {id}")
        require(all(packages[p]["status"] != "retired" for p in owners), f"retired current owner: {id}")
        require(scope["status"] in ROW_STATUS, f"invalid current status: {id}")
        if scope["status"] != "pending":
            require(scope["evidence"], f"current status without evidence: {id}")
        if scope["status"] != "delivered":
            require(any(packages[p]["status"] not in ("delivered", "retired") for p in owners),
                    f"unfinished row has no open owner: {id}")
        for ref in scope["evidence"]:
            local_reference(ref)

    for id, r in deltas.items():
        require((r["line"], r["requirement"]) == delta_expected[id], f"delta source mismatch: {id}")
        current_scope(r, id)
    manifest = json.loads((ROOT / ALIGN_INPUT).read_text(encoding="utf-8"))
    check_frozen_input(manifest)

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
        require(r["status"] in ROW_STATUS, f"invalid status: {id}")
        if r["status"] != "pending":
            require(r["evidence"], f"status without evidence: {id}")
        for ref in r["evidence"]:
            local_reference(ref)
        if kind == "reuse":
            require(r.get("source_access"), f"reuse access not declared: {id}")
        c = r["current"]
        require(c["disposition"] in DISPOSITION and c["note"], f"missing current disposition: {id}")
        require(len(c["clauses"]) == len(set(c["clauses"])) and set(c["clauses"]) <= deltas.keys(),
                f"unknown/duplicate delta reference: {id}")
        require(c["disposition"] == "retained" or c["clauses"], f"changed row without delta: {id}")
        if kind == "product" and id[0] in "PS":
            require(c["disposition"] != "retained" and c["clauses"], f"P/S row lacks explicit transition: {id}")
        current_scope(c, id)
        if c["disposition"] != "retained" and c["status"] != "pending":
            require(set(c["evidence"]) - set(r["evidence"]), f"old evidence used as new completion: {id}")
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


def check_frozen_input(manifest):
    """Verify the complete copied input without executing prototype code."""
    require(manifest["id"] == "case-gsa-04" and manifest["confirmation"] == CONFIRMATION,
            "approved UI identity differs")
    require(manifest["html_sha256"] == HTML_HASH and manifest["candidate_manifest_sha256"] == CANDIDATE_HASH,
            "approved UI hash differs")
    base = ROOT / "reference/ui/case-gsa-04/candidate"
    infos = {f["path"]: f for f in manifest["files"]}
    require(len(infos) == len(manifest["files"]) == 202, "frozen04 file count/duplicates")
    require({str(p.relative_to(base)) for p in base.rglob("*") if p.is_file()} == infos.keys(),
            "frozen04 file set differs")
    for path, info in infos.items():
        require(not Path(path).is_absolute() and ".." not in Path(path).parts, f"unsafe input path: {path}")
        file = base / path
        require(not file.is_symlink(), f"input symbolic link: {path}")
        raw = file.read_bytes()
        require(len(raw) == info["bytes"] and hashlib.sha256(raw).hexdigest() == info["sha256"],
                f"input file changed: {path}")
    require(manifest["entry"] in infos and infos[manifest["entry"]]["sha256"] == HTML_HASH,
            "approved UI entry differs")
    require(infos["candidate-manifest.json"]["sha256"] == CANDIDATE_HASH, "candidate manifest differs")
    candidate = json.loads((base / "candidate-manifest.json").read_text(encoding="utf-8"))
    require(len(candidate["files"]) == 153, "original candidate count differs")
    for info in candidate["files"]:
        require(infos.get(info["path"]) == info, f"candidate manifest mismatch: {info['path']}")


def self_test(data):
    """Retain old findings and reject false current completion/retired dependencies."""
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
    row["current"].update(status="pending", packages=["I01"])
    unknown_delta = deepcopy(data)
    unknown_delta["requirements"][0]["current"]["clauses"] = ["CA_DOES_NOT_EXIST"]
    retired_owner = deepcopy(data)
    retired_owner["requirements"][0]["current"]["packages"] = ["S"]
    retired_dependency = deepcopy(data)
    next(p for p in retired_dependency["packages"] if p["id"] == "GCORE")["depends_on"].append("S")
    missing_delta = deepcopy(data)
    missing_delta["alignment"]["requirements"].pop()
    retained_project = deepcopy(data)
    row = next(r for r in retained_project["requirements"] if r["id"] == "P01-1")
    row["current"].update(disposition="retained", clauses=[])
    fake_completion = deepcopy(data)
    row = next(r for r in fake_completion["requirements"] if r["id"] == "E01-1")
    row["current"].update(status="delivered", evidence=row["evidence"][:])
    for name, bad, reason in (("84 T/B targets replaced with old demo", wrong_column, "approved source layout differs"),
                              ("unfinished row assigned only to completed package", no_open_owner, "unfinished row has no open owner: BE01"),
                              ("unknown delta hidden in a current row", unknown_delta, "unknown/duplicate delta reference: W01-1"),
                              ("retired strategy used as current owner", retired_owner, "retired current owner: W01-1"),
                              ("Goal waits for retired strategy", retired_dependency, "active package depends on retired package: GCORE -> S"),
                              ("new mandatory clause omitted", missing_delta, "alignment clause coverage differs"),
                              ("Project silently remains unchanged", retained_project, "P/S row lacks explicit transition: P01-1"),
                              ("old manual evidence declared new-model completion", fake_completion, "old evidence used as new completion: E01-1")):
        try:
            check(bad)
        except ValueError as error:
            require(str(error) == reason, f"counterexample rejected for unrelated reason: {error}")
            print(f"PASS rejected: {name}")
        else:
            raise ValueError(f"counterexample incorrectly accepted: {name}")
    manifest = json.loads((ROOT / ALIGN_INPUT).read_text(encoding="utf-8"))
    path = manifest["files"][0]["path"]
    manifest["files"][0]["sha256"] = "0" * 64
    try:
        check_frozen_input(manifest)
    except ValueError as error:
        require(str(error) == f"input file changed: {path}", f"wrong input counterexample failure: {error}")
        print("PASS rejected: altered frozen04 content identity (without changing original files)")
    else:
        raise ValueError("altered frozen04 identity accepted")


def escape(text):
    # Historical links inside quoted requirements retain their source spelling,
    # but must not become misleading relative links from the generated index.
    return text.replace("|", "\\|").replace("[", "\\[").replace("]", "\\]")


def render(data, expected):
    out = ["# v0.1.0 全任务与逐项来源索引", "",
           "由 `docs/v0.1.0-coverage.json` 生成；运行 `python3 scripts/check-v010-coverage.py --write` 更新。",
           "执行方式、阶段和完成口径见[总计划](v0.1.0-execution-plan.md)与[CA正式增量](../" + ALIGN_SPEC + ")。原747条保来源/交付身份，CA24项单列不相加，表格不表示产品完成。",
           "原交付列保历史范围；current列表示新方案有效去向/责任/适配状态。旧PASS不自动变成新模型或04产品通过。退役指计划结构，不表示已删除生产数据；复用候选仍须核精确来源和新验证。", "",
           "## 全部工程工作包", "", "| 工作包 | 状态 | 依赖 | 完成条件 |", "| --- | --- | --- | --- |"]
    for p in data["packages"]:
        refs = "；".join(f"[证据{i+1}]({ref if ref.startswith('https://') else '../'+ref})" for i, ref in enumerate(p["evidence"]))
        out.append(f"| <a id=\"{p['id']}\"></a>**{p['id']}** {p['title']} | {STATUS[p['status']]} {refs} | {', '.join(p['depends_on']) or '—'} | {escape(p['acceptance'])} |")
    out += ["", "## 新方案正式增量（CA24项，独立计数）", "",
            "| ID/正式行 | 当前有效合同 | 责任包 | 实现状态 |", "| --- | --- | --- | --- |"]
    for r in data["alignment"]["requirements"]:
        owners = "、".join(f"[{p}](#{p})" for p in r["packages"])
        out.append(f"| [{r['id']}](../{ALIGN_SPEC}#L{r['line']}) | {escape(r['requirement'])} | {owners} | {STATUS[r['status']]} |")
    for kind in EXPECTED:
        out += ["", f"## {LABELS[kind]}（{EXPECTED[kind]}）", "",
                "| ID／原件行 | 原批准要求／评估原文 | 原交付范围／证据 | current有效去向／责任／适配状态 |", "| --- | --- | --- | --- |"]
        for r in data["requirements"]:
            if expected[r["id"]][0] != kind:
                continue
            owners = "、".join(f"[{p}](#{p})" for p in r["packages"])
            refs = "；".join(f"[已有证据{i+1}]({ref if ref.startswith('https://') else '../'+ref})" for i, ref in enumerate(r["evidence"]))
            access = "；" + escape(r["source_access"]) if "source_access" in r else ""
            c = r["current"]
            active = "、".join(f"[{p}](#{p})" for p in c["packages"])
            clauses = "、".join(f"[{id}](../{ALIGN_SPEC}#L{next(x['line'] for x in data['alignment']['requirements'] if x['id'] == id)})" for id in c["clauses"])
            evidence = "；".join(f"[当前证据{i+1}]({ref if ref.startswith('https://') else '../'+ref})" for i, ref in enumerate(c["evidence"]))
            out.append(f"| [{r['id']}](../{r['source']}#L{r['line']}) | {escape(r['requirement'])} | {owners} {STATUS[r['status']]} {refs}{access} | {DISPOSITION[c['disposition']]}；{clauses}；{escape(c['note'])} {active}；{STATUS[c['status']]} {evidence} |")
    return "\n".join(out) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="render the human-readable index after checking")
    parser.add_argument("--self-test", action="store_true", help="check source/current-owner/retirement/completion and frozen-input counterexamples")
    args = parser.parse_args()
    data = json.loads(LEDGER.read_text(encoding="utf-8"))
    expected = check(data)
    if args.self_test:
        self_test(data)
    text = render(data, expected)
    if args.write:
        INDEX.write_text(text, encoding="utf-8")
    require(INDEX.read_text(encoding="utf-8") == text, "task index stale; run with --write")
    print(f"PASS historical coverage: 12 groups / 112 modules / 542 decisions; {EXPECTED}; 747 source rows preserved")
    print(f"PASS current mapping: 24 separate CA clauses; P40/S37 explicit transitions; {len(data['packages'])} acyclic packages, no active retired dependency; 106 old snapshot and 202 frozen04 inputs verified")
    print("This is coverage of the plan, not implementation, service readiness or release acceptance.")


if __name__ == "__main__":
    main()
