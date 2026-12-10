# Separate check: b257 MAIL current-read recovery failure

Fixed source b2576fe4dac7a3892bcb3556ab0960c3cfc39e7d; read-only check requested by PM after actual head CI48579321124 Node26 browser127/128, core225 PASS. Source and original CI log inspected; no implementation or test assertion changed by reviewer.

Observed original CI failure is `tests/browser/mail.test.mjs:123`: pending Brief recovery button `isDisabled()` returned false when expected true. The original scenario registers a held Task detail route, reloads and waits only for recovery button visibility; it does not establish that this current reload document actually reached the held route. New refresh-read regression does establish request interception with an explicit `requested` promise and passes, but does not replace original scene.

Implementation causal chain: fresh MailTaskReader sets verified=null; readonly is stale||failed||verified!==readKey. readKey binds space/Task/initial revision/epoch. Detail effect sets verified only after returned Task passes revision and abort checks; effect cleanup aborts old read. useBrief receives readonly as stale, canRecover requires !stale; save(true) also checks stale. No separate global Brief recovery button was found: exact label occurs in BriefBody, shared by the same hook.

Thus a genuinely fresh reader with its only current detail request held should remain disabled both before and during request. Static inspection does not identify a confirmed product gate bypass. Possible missing test evidence is current-document identity/current interception; possible actual issue remains an extra successful detail read or route/navigation race. These remain hypotheses, not reasons to erase CI FAIL or call flaky.

Diagnostic evidence needed to settle cause: performance.timeOrigin/URL across reload; every Task detail request/response and held-handler entry time; count and state of exact recovery buttons scoped to .mail-reading-pane; other readonly-linked button states; actual navigation and interception readiness before assertion. If current request is truly held and current-document fresh reader has verified, inspect the successful response that allowed it. If no held request is reached yet, determine why the asserted DOM was already enabled. Do not weaken pending recovery assertion or accept stale input as current.

Conclusion: UNKNOWN cause pending PM's full-MAIL diagnostic; original failure retained. No additional actionable P2 beyond the two already reported is asserted from this static investigation.
