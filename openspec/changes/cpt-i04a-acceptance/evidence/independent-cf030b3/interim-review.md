# I04A cold review · interim, not final PASS

Author root; reviewer i04a_cold_review, source read only. Baseline f53493acd4433400051f6bce529673588a6e635f. Original b0ffe5c5261e06345be73186df0e86f0ca9b8b9e 146 paths; isolated reviewed candidate 71681369cb7f45aac08d2a52c5af228ddb839eaf 147 paths. The only b0→716 change is two CasePlanning recovery test mocks adding the real required workspaceId/operationId envelope. Fixed inventory candidate-71681369-paths.json has SHA256/byte count for all 147 paths (37 runtime, 24 tests, 72 evidence, 14 metadata).

Read AGENTS and full engineering workflow; AC01–10 spec/tasks/reuse/result/browser-reading; UI04/current UI baseline and brand AV01–08; approved E10–14, CA01–24 with AC target CA11/14–17; product/development/reuse baseline and actual BE02/04/10 predecessor evidence. Inspected whole changed runtime diff plus surrounding services/contracts, schema, migration fixture/tests, metadata and evidence manifests. I04A manifest 62 entries and I04D manifest 238 entries all actual local bytes/hash match. No source edit or dependency install, SDK/model/channel/Mac action.

## Independent non-browser checks

Node26.14.0 existing private runtime, no install; every shell login:false via aurora-subreaper.py, GIT_* cleared for clone/fetch/checkout. Full node --test --test-concurrency=1 server/client/engineering: 238 tests, 238 pass, 0 fail, 127971ms; raw core.log preserved. Typecheck and boundaries pass. git diff --check reports only preserved raw historical CI log whitespace and blank EOF, not a product source issue; raw logs should not be rewritten. One rg invocation could not spawn thread under shared OS quota; retried subsequent reads with --threads 1, no browser launched.

## Findings (both confirmed in real SQLite/bytes)

1. P1, src/server/acceptance.ts accepted guard (line61 in 716): trusts delivery.completeOriginal, which was based on any full ready file plus all required files ready. A required report text/excerpt plus unrelated optional text/full attachment returns canAccept/canComplete true and saves accepted + Task done. Violates E11-2 and AC02/03. Independent critical-representation.ts returns all flags true and done; original data preserved.
2. P2, src/client/deliveries.tsx response fallback line42 and src/server/acceptance.ts validateResponse line93: old Brief1 gap response defaults to latest same delivery v2 even when v2 moved to Brief2; new v3 Brief1 supersedes current-contract v2. validateResponse compares new response basis only, no replaces target check. Old-gap response thereby hides current-contract delivery and removes its completion qualification. Independent response-scope.ts confirms Brief2 v2 superseded by Brief1 v3. Must retain gap link without cross-contract replacement, with server authority.

Root acknowledged both; fixes and permanent RED/GREEN regressions are in progress. This reviewer did not implement them. Candidate replacement and affected revalidation pending.

## Matrix / current status

| Contract | Static/code and service evidence | Status |
| --- | --- | --- |
| AC01 | additive schema16, seven immutable tables, root_operations transaction and shared CAS; exact v15 SQL/rows/bytes/backup/DDL rollback tests pass | PASS at 716, later fixes recheck |
| AC02–03 | actual actor/time; negative note; full original gate; per-delivery vs complete; old/local/external/stage/superseded/ended Task | FAIL P1 |
| AC04 | immutable gaps, exact semantic basis and response links, new Brief distinct | FAIL P2 |
| AC05 | copied/sent/reply immutable actual manual facts, occurredAt null remains unknown, no channel ACK/send | static/core PASS; UI pending |
| AC06 | append correction chain; owned acceptance completion reopen; closed parent; no automatic external/Case/G/knowledge fact | static/core PASS; UI pending |
| AC07 | readonly professional draft then real Task create+exact source, linked actual SELF/delivery opinion and corrected SELF rejection | static/core PASS; UI pending |
| AC08 / CA11 | exact node delivery refs, versions preserve; same root events in Task and Case; same metadata to MAIL/Case; permissions, ordinary commands, no status PATCH | static/core PASS; UI pending |
| AC09 | author frozen reading/evidence available, independent actual frozen04/product interaction not yet permitted under single browser resource coordination | NOT_RUN, awaiting browser-slot |
| AC10 | full core PASS and v15 migration pass; complete browser, candidate screenshots, cold final metadata/head/PR/main CI not yet done | PARTIAL |
| Responsibilities/reuse | I04H/D content bytes, accurate references, reliable operations/CAS/UNKNOWN, Dialog/Markdown/TaskForm; no second Runtime or SDK call/import; no business content production | static/core PASS; UI normal effort pending |

Formal gallery, independent browser comparison, final complete fixed candidate, final metadata audit, GitHub head/PR/main CI all pending. Author old RED/FAIL/UNKNOWN remain historical and do not become PASS. No engineering delivery or user product acceptance is claimed.
