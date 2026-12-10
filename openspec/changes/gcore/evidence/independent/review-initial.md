# GCORE WIP — independent initial review

This is an interim review, not final acceptance. Root is the sole implementation author; gcore_review read the repository and wrote only `/workspace/artifacts/gcore/independent/`. The source snapshot and its SHA256 file map are `wip-snapshot/` and `wip-manifest.json`, base `e3b8972c8b7f18fe6265f32a5ac5e805615f513d`. Work continued after the snapshot; these findings must not be treated as current-candidate line comments.

## Inputs and method

Read engineering-workflow, engineering-foundation, engineering-skeleton spec, GCORE GC01–06, CA01–24, ui-baseline, brand-visual-delta and original G01–G07 spec. Derived expectations before detailed implementation review in `expected-initial.md`. Subsequently the author corrected GC01's initial name-only draft to require a clear judgement criterion, retaining original G02-1 and the confirmed04 behavior; the expected matrix's original GC01 statement is superseded by that correction.

The shared CUA bootstrap failed (`the gaas-browser node_repl sandbox cannot be disabled`). Read browser:control-browser and cloud-environment:cloud-desktop; the latter explicitly allows the project test runner/headless automation/service checks. Used the existing Node26.14.0, Chromium and Playwright; built the exact independent WIP client source with the existing esbuild API; started the snapshot's real local Host at a random loopback port with isolated synthetic data. No dependency, SDK, source, test, original Git or frozen input mutations. No Macs, models, cloud or external service calls.

Rendered frozen04 through a loopback read-only HTTP fixture, clicked its goal navigation and new-goal modal; saved and personally inspected `frozen04-goals-1440.png` and `frozen04-new-goal-1440.png`. The 04 goal skeleton is a 248px left selector plus flexible right detail, accurate-version criterion/source, version actions, related originals; the new-goal modal distinguishes required name/definition/criterion from optional supplementary information. The real WIP has the broad two-column hierarchy, but not all accurate navigation/recovery behavior.

## Findings supplied to the author

| Finding | Evidence / consequence | Initial status |
|---|---|---|
| Case accurate Goal button drops ID/version | With a Case explicitly bound to second Goal v1, click opened `/goals` and displayed the first Goal. `wip-browser-results.json` exactNavigation and `wip-wrong-exact-navigation.png`. | Browser reproduced; author reports repaired, revalidation pending. |
| Unsubmitted Case Goal selection is lost | Select another exact Goal, refresh: original association selected again. `wip-browser-results.json` caseDraft. | Browser reproduced; author reports repaired, revalidation pending. |
| Stale Goal draft cannot resolve | Original `baseVersion !== current` disables save without discard/rebase path; retaining a draft is not a usable conflict resolution. | Static; author reports explicit retained-draft rebase added. |
| Modal keyboard behavior | Escape did not close the custom section role=dialog. `wip-browser-results.json` editorEscape. | Browser reproduced; author reports native Dialog adopted. |
| Failed/unloaded Case Goal read appears as no relation | `current=view?.definition` original else branch claims unassociated before read/error. | Static; original probe timed out on incorrect error-text locator, so no browser PASS/FAIL claimed. Author reports differentiated state. |
| Case selector omitted older confirmed versions | Original list returned one latest definition per Goal, only current old relation was separately included. | Static; author has expanded exact history options. |
| Definition source absent | Confirmed04 and GC05 show source; original WIP showed only registrar/time and no source label. | Static and inspected screenshot; author added explicit local confirmation source. |
| New fix: pending hidden behind stale relation draft | In revised effect, an early return for draft Case revision mismatch precedes loading the original pending operation. A committed response lost before reload must still expose original receipt recovery before ordinary conflict UI. | Sent to author; final candidate revalidation required. |
| New fix: new Goal save under existing deep link | `requestedId` overrides new `setSelected` when refresh reruns list load; successful create from a Goal-specific URL can display original Goal. | Sent to author; final candidate revalidation required. |

## Checks

`node --test tests/server/gcore.test.ts` on the independent snapshot: PASS (1 test). This alone is not complete coverage.

`server-probe.mjs`: PASS for additive v11→v12 reopen preserving a synthetic Case, independent Task, original operation receipt and receipt replay; required criterion with empty optional fields; no-op version retention; explicit unlink history; closed Case main Goal guard. Results in `server-probe.json`. Two earlier probe setup failures were test-harness mistakes (name-only expectation predating corrected GC01; wrong close command name); corrected script passes. No product failure was inferred from those harness errors.

`wip-browser.mjs`: partial successful run; JSON and screenshots retain completed assertions. It terminated on an unmatched exact error-text selector at the final injected failure step, not a product assertion. `wip-goals-390.png` was captured before the sidebar transition finished and is not acceptable narrow-layout evidence; final responsive review must wait for settled drawer geometry. No dark/keyboard/final responsive PASS is claimed.

## Remaining final gate

Await a fixed complete candidate manifest. Independently review all final changed files and authority/scope; rerun repaired accurate navigation, conflict, unavailable states, pending original receipt recovery and device drafts with real HTTP; inspect stable 1440/1024/390 light/dark images, keyboard/focus and real save/reopen. Full checks, PR/head/main CI and final delivery remain the author's separate obligations; no device adoption or full G48 acceptance follows from GCORE.
