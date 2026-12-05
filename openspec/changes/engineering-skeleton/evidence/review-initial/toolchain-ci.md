# Independent toolchain / CI / documentation review

Candidate: `cc1fd8587758ec048b198973bce009a64b58a2a5`, tree `772cb014a6cd38fbc5d59989165cb4878ec66ad3`, base `40227516d7a7b09e794f3acaf7394b53518ecb96`.

Reviewer scope is independent of all authors. The source repository was read only. Probes and reports were written only under `/workspace/aurora-skeleton-evidence/review-work/toolchain` and this review directory; the fixed archive copy and its installed dependencies were read only by this reviewer.

## Finding requiring correction

**P2 — SK06: server absolute filesystem imports bypass the source-layer check.** In `scripts/check-boundaries.mjs:50–64`, only a specifier beginning `.` is resolved and checked against the source root and permitted target layer. Other server specifiers are accepted (apart from the explicit Pi/Semantica deny list). Thus an absolute filesystem import can silently reach a different layer or a file outside `src`.

Independent reproduction used a synthetic ESM fixture under the permitted review directory:

```ts
// fixture/src/server/probe.ts
export { privateValue } from '/workspace/aurora-skeleton-evidence/review-work/toolchain/private.ts';
```

The target file exports a number. Running the candidate `inspectBoundaries(fixture)` returned `[]`, and the actual TypeScript 7.0.2 executable with a fixture extending the candidate tsconfig exited **0**. This defeats the intended source-root / layer restriction without requiring an unparseable fixture or modifying an official dependency. Current production source does not contain such an import, so no current product data access was observed. The impact is an ineffective SK06 guard against this ordinary source import form; reject or normalize/check absolute filesystem imports, preserving ordinary server Node builtin and bare package imports. A `file:` URL likewise passes the boundary checker alone, although current TypeScript module resolution rejects that form; reject such unapproved path forms explicitly too rather than treating them as bare packages.

Probe: `/workspace/aurora-skeleton-evidence/review-work/toolchain/boundary-probe.mjs`; isolated fixture and external synthetic module remain in that directory. No source was corrected by the reviewer.

## Passed checks and evidence

- Read root AGENTS, full engineering workflow, engineering-skeleton spec, engineering foundation and cloud environment setup. Reviewed package/lock/npmrc/node pins, all six scripts, CI workflow, tsconfig, gitattributes, engineering boundary tests, modified documentation diff and TDD evidence.
- Official `https://nodejs.org/dist/index.json` was fetched independently, exit 0. It identifies 26.14.0 (2026-11-30) as LTS Lithium and 25.9.0 (2026-03-31) as the minimum matrix version. The raw metadata is preserved in `review-work/toolchain/node-index.json`.
- Both `.node-version` and `.nvmrc` pin 26.14.0. Engines require Node >=25.0.0. `node scripts/check-node.mjs` under inherited Node24 exited 1 with the expected safe instruction; the same script under the archive-installed Node26.14.0 exited 0. `bash -n scripts/codex-setup.sh scripts/run-with-node.sh` exited 0.
- Lock v3 contains 61 package entries; all 60 non-root resolved artifacts have exact versions, registry.npmjs.org URLs and integrity values. Root direct versions exactly match package.json, no overrides/forks/aliases were present. Only esbuild 0.28.2 has an install lifecycle among dependencies, and package.json approves exactly `esbuild@0.28.2`. The installed npm11.21.3 documentation confirms pinned allowScripts semantics; its current default is advisory for unreviewed scripts, but this fixed lock has no other dependency lifecycle script.
- `TMPDIR=/workspace/aurora-skeleton-evidence/review-work/toolchain <archive Node26> --test tests/engineering/boundaries.test.mjs` exited 0, 3/3 tests. Extra isolated probes confirmed same-layer/shared imports pass and client require(Node), cross-layer re-export, computed require, shared TypeScript import type(Node), direct Pi and direct Semantica imports are detected. TS import-equals is missed by the checker alone but the candidate `erasableSyntaxOnly` compiler setting rejects it with TS1294, so it is not a demonstrated full-pipeline bypass.
- `npm run check` includes actual typecheck, static boundaries, all tests, production build and compiled-host smoke. CI uses immutable action SHAs, read-only contents permission, npm ci, full check and high-level audit on both exact Node matrix versions. CI results themselves were not inferred from workflow existence.
- setup verifies the official Node archive checksum before extraction, isolates Node under ignored project `.local/toolchain`, then installs the fixed lock and performs complete checks; wrapper uses the exact project Node and never edits shell profiles/global Node. The smoke starts only the compiled loopback Host against synthetic temporary data, confirms disconnected states, graceful SIGTERM and saved workspace reopening, and removes its own temporary data. No script/CI invocation of Pi, Semantica, models, cloud APIs, device services or old data was present.
- Public TDD evidence hashes and byte counts all exactly match author-checks.json. Raw RED files contain runnable assertion failures for actual persistence, HTTP, protocol/cancellation and boundary behavior; the TypeScript7 compiler API compatibility failure is explicitly classified separately. The gitattributes whitespace exception is narrowly limited to raw `*-red.txt`, not source/tests/docs.
- Documentation changes update the stage without weakening original UI gates or marking product/business/device adoption complete. Cloud instructions explicitly say the user must manually create/save the new reusable environment after repository delivery and provide a concrete setup/checklist; there is no claim that changing an active instance creates a saved environment. Pi1.4.0 and Semantica0.7.0 remain stated future exact targets.

## Limits and status

Status for this candidate: **CHANGES REQUIRED** for the P2 boundary finding above. All other reviewed toolchain/CI/documentation aspects passed their applicable checks. Parent reviewer independently ran cold setup and the full suite; that run is not claimed as this subreviewer’s independent execution. This subreview does not certify remote CI, PR/merge/main delivery, macOS actual adoption, cloud environment creation, real model/SDK behavior, browser/v13 UI implementation or business features. A focused recheck of the source import fix and controlled absolute-path counterexample is required before closing this finding.
