# V2-03A — Material metadata foundation

Candidate only, on feature/v2-03a-material-foundation. Prior V2-02B 6/6 verified. CI verified 7/7 (50200679841 on 2ffc501).

## Model and decisions
Private schema with RLS and no direct browser grants. Stable UUID per new draft node, source FK, same-source composite parent FK. Folder or file metadata placeholder. No Drive IDs or byte delivery yet. Root has null parent. Case-insensitive sibling name uniqueness including archived nodes; name checks reject slash, backslash, control characters and dot path segments. Depth limit 12 including root; proposed safety limit subject to actual inventory. No hard-delete or cross-source move; same-source move preserves UUID and checks destination ancestors and subtree height (including archived children). Parent must be folder and unarchived. Source must be V2-owned draft with intact nonarchived academic chain. Academic and material RPCs share advisory lock; source archive trigger blocks active material children. Archive is reversible metadata state, not file deletion or student access revocation.

## APIs
v2_create_material_node(source,parent,kind,title,sort_order); v2_change_material_node(id,revision,action,title,sort_order,parent); v2_list_material_nodes(source,after,limit). Admin only, server actor, explicit grants, fixed search_path, transaction audit. No publish action. List bounded 100 rows/call; archived-source listing allowed for admin inspection. No direct browser table access. Existing catalog remains authoritative. Old public RPCs and out-of-band privileged writes do not participate in all locks; reconcile them before cutover.

## Tests
Disposable PostgreSQL 17 fixture applies previous academic candidates, then material candidate. Verify anon/student denial, stable IDs, duplicate sibling names, cross-source and file parent rejection, unsafe name, cycle/depth guards, revision conflict, archive and restore ordering, academic source archive guard, bounded source-specific listing, audit and legacy identity. Re-run rolled-back fixture twice. This is not hosted Supabase verification.

## Next
V2-03B: RTL tree UI, folder create/edit/move/archive/restore, parent choices, bounded paging and mock/browser tests. V2-03C: secure provider-backed file registration and upload (single/multiple/folder) with server validation, idempotency, limits and failed upload cleanup. V2-04: reconcile existing Drive/catalog identities, never auto-publish or delete. Legacy resources and analytics keys are not replaced by these draft UUIDs; design explicit mapping before onboarding. Protected reader, ZIP, retention, migration provenance, environment, recovery and authenticated live authorization remain release gates. No live writes, no changes to Drive, no deployment.
