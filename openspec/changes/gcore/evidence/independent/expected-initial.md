# GCORE WIP independent expectations (not final candidate review)

Reviewer: gcore_review; 2026-12-10. Source tree read-only. No Macs, model or external service calls.

Inputs read: engineering-workflow, engineering-foundation, engineering-skeleton spec, gcore GC01–06, CA01–24, ui-baseline, brand-visual-delta, original G01–G07 spec (GCORE applicable definition/reader/draft/recovery subset). Confirmed04 HTML located and statically inspected; independent live browser blocked because CUA getState failed with `the gaas-browser node_repl sandbox cannot be disabled`; no live UI PASS claimed.

| Contract | Independently derived expected behavior |
|---|---|
| GC01 | Independent Goal created from name only; stable ID/code/creator; immutable confirmed exact definitions; optional fields may remain empty; no achievement inference. Device-only drafts are not formal Goals. |
| GC02 | Every original definition and actor/time survives revise/reopen. Exact Goal ID+version reader never substitutes current; stale revise rejects; no-op preserves version. |
| GC03/CA03/CA15 | Case has zero/one explicit exact confirmed same-workspace Goal relation, changed via Case CAS; closed guard; append link/unlink history without copying/upgrading content or altering prior Case history. Old confirmed versions remain select/read eligible. |
| GC04 | One existing transaction/operation authority mutates and records receipt; replay returns original receipt; same ID with different request rejects. Draft/pending saved before dispatch, reopens safely, UNKNOWN queries original operation before same-key retry; conflict preserves user work and offers concrete resolution. |
| GC05 | Real 04 two-column Goal selector/detail with exact criterion/source/history and original Case navigation, real Case main Goal editing, failure/conflict/reopen, responsive light/dark and keyboard behavior. No inaccurate content shown during loading/failure. |
| GC06 | Additive v11→v12 preserves business rows/refs/receipts and rejects incompatible state; actual checks and final fixed-candidate independent real-browser matrix remain required. |

No conclusion from author tests or WIP task checkbox is treated as final acceptance.

Amendment after independent original-spec/04 comparison: the author corrected GC01 to require clear judgement criterion, retaining original G02-1 and confirmed04 rather than the initial name-only draft. Final expectations use required name+criterion; all other fields may remain empty. See review-initial.md.
