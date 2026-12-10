# GCORE multi-window draft / operation review (interim)

Scope: real snapshot Host, SQLite and same-origin Chromium context, two pages. Source/tests/frozen input/Git untouched; temporary runtime under this directory. `multiwindow-before.mjs` uses the earlier WIP snapshot, `multiwindow-after.mjs` uses source captured after initial independent operation indexing was introduced. These are not the final candidate.

## Reproduced original risk

Window A and B open a new-Goal form before A's submission. A saves a real Goal; the HTTP request commits, but only its response is aborted. A's device draft contains the original operation. B types into its previously opened form; its stale local state writes `pending:null` into the same `aurora.goal-draft.<workspace>.new` key, replacing the only original operation payload in the pre-index implementation. The real server receipt exists.

`multiwindow-before-result.json` captures the before/after device records and committed receipt. That run then timed out locating a field after the earlier custom modal reopened, so it does not assert a completed reload flow; the destructive device-key replacement itself was observed. An earlier diagnostic omitted the snapshot tsconfig, causing React-not-defined build/runtime errors; those were harness errors and are not product failures.

## Initial operation-index fix

The same real commit / dropped-ACK / other-window edit under the indexed snapshot retains `aurora.gcore-operation.<workspace>.<operationId>`. After reload the single shared editor draft correctly represents B, while the original A request remains globally recoverable. Clicking the global original-operation action removes only that operation's index, leaves exactly one formal Goal, and preserves B's full unsubmitted fields. `multiwindow-result.json` globalRecovery contains the successful observations. The screenshot was actually opened with view_image.

The source being copied changed while the author implemented the index; the first multiwindow run already included that index. Accordingly its positive `operationStillInStorage` is evidence of the fix, not an original failure claim. Earlier `wip-snapshot` provides the no-index predecessor.

## Still requires final validation / resolution

1. Ordinary simultaneous device drafts still use one Goal/new key (or one Case selection key). No storage revision/identity check prevents one window's ordinary input from replacing the sole durable copy of another window's unsubmitted work. An operation-keyed index protects dispatched requests, not these ordinary drafts. Preserve conflicting versions or each window's durable draft, and resolve explicitly rather than last-writer silent loss.
2. Initial global recovery treated GET-not-found followed by definitive CAS/closed/input rejection as UNKNOWN forever; original pending records could not be concluded. Such known-unapplied outcomes should retain readable request/conflict evidence and require deliberate fresh action, while unreadable/unresolved receipts remain pending.
3. A global recovery that actually performs the first POST must refresh the Goal/Case view; only refreshing App's directory does not rerun a GoalsPage-local effect unless its inputs change.
4. Case success/error cleanup must not delete another window's more recent ordinary selection draft merely because its own pending operation is still the scope's pending pointer. Final implementation must match the draft being cleaned or retain the newer one.
5. Native Dialog was correctly reused for focus/Escape, but the inspected product modal placed labels/textarea against its border, with raw textarea decoration, because its content lacked the shared `.dialog-body`/field/footer structure. Compare `multiwindow-original-operation-lost.png` to `frozen04-new-goal-1440.png`; this is a visible baseline difference, not a preferred DOM implementation.

All five points were supplied to the sole author; no final PASS is implied by the positive index probe. Final source, fixed candidate identity and affected real-path revalidation are still pending.
