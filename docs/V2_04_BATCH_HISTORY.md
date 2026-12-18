# V2-04 — Atomic draft batches and history

Stacked on #35 after [21/21 passed](https://github.com/Ahmed77khaled/electronics-2nd-year-materials/actions/runs/50217465882) on a483c87e6500d9060a9b4bb63a02202338435e3d. See the stacked PR for the final head and run. The 100% CI gate still applies.

## Operator workflow

1. In the current complete scan, review and approve eligible draft changes separately. Check **تحديد للمجموعة** on 2–20 displayed proposals and confirm **تطبيق المحدد**. Selection resets on redraw, filter or page change. Only one change per Drive ID per batch. Prepare missing parents first when they are on another page.
2. **سجل العمليات** shows successful single operations and groups in the selected scope, newest first, ten at a time. Expand a group for generation, application time, titles, change types and Drive IDs. Restoration time appears after reversal. Rejected transactions leave no committed operation.
3. Confirm **استعادة العملية بالكامل** from history, including after a later scan. Restore children before parents automatically. A single-row undo cannot split a group. An intervening edit, incompatible dependency or reserved path can block the whole operation. Refresh and inspect the affected draft before retrying. After an uncertain response check history first.
4. Restoration is logical. New nodes are archived and previous names or locations are restored with increasing revisions. No physical deletion, file transfer, publication or overwrite of recent edits. If another operation has changed the same node since application, reversal requires manual reconciliation.

## Boundaries and testing

The candidate patch follows the apply patch in the disposable chain. It moves the previous apply RPC behind restricted wrappers, reuses all session, approval, mapping and lifecycle guards, serializes on the existing material lock and journals effect order. Apply uses selected parent dependencies and undo traverses the recorded order backwards. Each RPC runs in a single transaction. Actor IDs remain private. The history cursor uses decimal strings. Browser controls use AdminData only.

Run the workflow Node commands, bash tests/run-v2-04-browser.sh and bash supabase/tests/v2-04-sync/run.sh. The browser uses synthetic in-memory decisions. Disposable PG17 exercises the actual SQL with injected session claims and simulated provider responses, including a late sibling collision and a late stale-parent undo after the child. Verify identical before/after tree and journal counts on both failures. No live service access. Hosted acceptance, real provider testing and release approval remain open.
