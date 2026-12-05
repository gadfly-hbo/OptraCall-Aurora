# Independent focused toolchain follow-up

Fixed candidate: `eeea22d16ea4397dd5b28ba8784b33d866cdea2c`, tree `27f747050413e1917c31b735f9f49dc008f2e3d7`. Previous reviewed candidate: `cc1fd8587758ec048b198973bce009a64b58a2a5`.

**F-T01: CLOSED PASS.** The candidate now rejects absolute filesystem paths and URL module specifiers other than the supported `node:` scheme before applying its existing layer/import checks. This closes the prior demonstrated absolute-path source-root escape. No import whitelist was expanded, no existing assertions were removed, and the original failing review was not rewritten.

The reviewer read the entire v1→v2 change list, the boundary checker and test diff, updated engineering foundation, tasks/result and author evidence, the new behavioral boundary RED, and the archived initial toolchain report. The original repository and v2 archive were read only. The v2 checker and engineering test were copied byte-for-byte to the reviewer-owned `review-work/toolchain-followup`, where the already independently installed official Node26.14.0 and parser dependencies from the v1 archive were read only; no install or source mutation was performed by this subreviewer.

## Actual verification

- Candidate boundary tests: exit **0**, 4/4 passed. The newly permanent test covers absolute path, `file:` and `data:` imports; existing relative/Node/SDK/computed-import controls remain active.
- Additional independent probes: exit **0**, all **11** specified cases matched expectations. The exact previous absolute-path escape now produces one rejection, and `file:` / `data:` modules are rejected. Ordinary server `node:fs/promises`, a server bare package, same-layer import, client→shared `import type` and client React imports still pass. Client Node, shared Node type and direct Pi imports still fail.
- Actual complete v2 `src` checked with the new inspector: no violations.
- Byte comparisons: all **16** unaffected package/lock/npmrc/node pins/tsconfig/CI/build/setup/wrapper/smoke/spec/cloud/AGENTS/workflow files were identical between fixed commits. The six original raw RED/setup artifacts were also identical.
- The archived initial toolchain report is byte-for-byte identical to the original reviewer artifact (SHA-256 `d96cc6562c87b084778b4a41757c3ab280a9c0c8b7a451a3ae201d72d9ba5166`). It retains CHANGES REQUIRED and the concrete bypass reproduction. The new boundary RED is a real assertion failure (`unchecked module target: /tmp/outside-aurora.ts`), with the prior three tests green; it is not a missing-module or parser failure.
- Updated docs distinguish initial 32-test results from the corrected 36-test candidate and retain the need for a new affected independent review and real CI. They do not retroactively mark the old candidate passed or claim cloud/device/UI adoption.

Commands, exits and raw outputs: `/workspace/aurora-skeleton-evidence/review-work/toolchain-followup/commands.json`, `boundaries-test.txt`, `probe-results.json`; reproducible probe code is `probe.mjs` in the same directory.

## Scope and limits

This follow-up closes **only F-T01 and the affected toolchain/documentation evidence**; the unchanged initial toolchain checks remain applicable by the byte comparisons above. The parent independent reviewer is separately running the full v2 setup/check path and reviewing storage fixes F-S01/F-S02. This subreview does not certify those storage changes, remote CI, PR/merge/main delivery, macOS adoption, saved cloud environment creation, model/SDK calls, product business behavior or browser/v13 UI implementation. No new findings were identified in this affected scope.
