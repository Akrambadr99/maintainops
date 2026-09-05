# Product expansion milestones

The starting point is commit `5467742`: reliable core transactions, but shallow management workflows and no isolated React test suite. Optional task-candidate planning is deferred until product workflows have been deepened.

1. Shared interaction and verification foundations: declared jsdom, deterministic React tests, async invalidation, conflict-preserving drafts, accessible dialogs/tables, structured failures.
2. Equipment and execution: lifecycle integrity, editable work planning, labor and cost evidence, richer asset details and connected follow-up work.
3. Materials and planning: editable multi-line procurement, supplier operations, receiving/returns, stock counts/transfers, preventive procedures and scheduling availability.
4. Field and operations: reusable inspections, incident investigation, meter histories, date-bounded reports, actionable notifications, complete site/team/access management, and browser proof from a new site.

Each milestone preserves previous suites and adds deterministic verification. Task preparation and candidate ranking are deferred by the current brief; focus on product capabilities.

## Recovery checkpoint — 2026-09-06

Foundation: structured API errors, resource invalidation with stale-response suppression, revision-preserving drafts, accessible dialog/table primitives, and deterministic React fixtures. The previous browser run failed before login. Diagnosis: development JSX calls paired with the production React runtime; the build now explicitly selects production JSX as well as the production runtime. No local database was reset.

Verification: Node 24.16.0; `npm run check` passed typecheck, lint, 29 tests and build before the final JSX correction; production build passed after that correction. Fresh browser rerun: all 9 Chromium journeys passed (11.4 seconds), including login. Node 20 verification remains outstanding. Foundation changes awaiting commit and push.

Next: use the shared primitives in asset editing and lifecycle management. Invariants: edits survive failed saves and remote revisions; changing record identity discards the previous record's draft; retirement requires no unfinished work, active plan, or unresolved incident; historical work remains accessible. Managers maintain asset configuration; viewers read history. Later phases remain unimplemented beyond the baseline capabilities described in capabilities.md.

## Source-backed product comparison

- [MaintainX purchase creation/editing](https://help.getmaintainx.com/create-or-edit-a-purchase-order): documented editable purchase lines and receipt-related restrictions. MaintainOps already supports backend multi-line purchases and partial receipts, but the UI creates only one line and lacks draft editing. Prioritize those gaps and traceability to supported work.
- [Odoo maintenance setup](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/maintenance/maintenance_setup.html) and [maintenance requests](https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/maintenance/maintenance_requests.html): equipment, corrective/preventive requests and scheduling. MaintainOps has these baseline entities; deepen asset lifecycle, reusable procedures and assignment/schedule consistency rather than adding disconnected modules.

Sources checked 2026-09-06. These are workflow references, not copied implementations or claims of equivalent scope. Reports must only use captured evidence; no invented downtime or financial metrics.

## Asset lifecycle milestone

Completed: managers edit persisted asset fields and site-local locations in an accessible dialog; failed saves preserve drafts, remote revisions require explicit recovery, close/reopen discards only confirmed unsaved edits, pending saves cannot be dismissed. Details expose related work and incidents, with separate resolution and completion states. Retirement checks open work, active plans and unresolved incidents; retired assets cannot resume preventive plans. Status changes are retained in asset history.

Verified: `npm run check` (32 tests, typecheck, lint, production build); 9 existing Chromium journeys passed; the added empty-site asset journey passed separately after correcting its accessible-name locator. This journey creates site/location/asset through UI, injects a save failure, cancels/reopens, retires and reloads history. Full empty-site maintenance/procurement journey remains outstanding.

Foundation commit `8925a58` pushed and remote SHA confirmed. Asset milestone being committed next; no source data reset. Node 20 validation and author-email verification remain outstanding.

Next materials contract: managers create/edit multi-line drafts with one site and supplier; a different manager approves; stale revisions never overwrite; submitted/received lines are immutable; receipts add stock without reserving it; optional work links stay in-site and remain visible after work closes. Duplicate part lines are rejected to keep quantities unambiguous. Receiving, reservations and consumption remain distinct transactions. After procurement, deepen required-material quantities and execution scheduling.

## Procurement milestone and empty-site proof

Completed: multi-line purchase creation/editing with persisted line order, stable editing identities, optional same-site open-work links, atomic replacement, duplicate-part validation, and revision conflict protection. Submitted purchases remain immutable and independent approval is enforced. Partial receiving increases stock without creating reservations; completed work retains purchase links. Existing procurement history is preserved by additive migration 009.

Verified: full `npm run check` passed (34 tests); after the line-order correction, focused procurement/auth/React checks passed 6 tests, production build passed, and all 11 Chromium journeys passed (19.1 seconds). The complete empty-site UI journey creates a site, location, team, manager and technician, asset, two parts and supplier; creates and assigns work; observes a shortage; creates/edits a linked two-line purchase; switches roles for independent approval and partial receipt; reserves stock; books a technician; switches to technician; completes checklist/maintenance; reloads and reconciles inventory, notifications, schedule cleanup and asset history. No operational seed records are used at the new site. Additional cancellation/conflict scenarios remain to deepen in subsequent milestones.

Latest prior commit/push: `d5f3976`, remote SHA confirmed. Procurement milestone is being committed next. Remaining: explicit material requirements/reservation editing, editable work planning and execution evidence; reusable procedure revisions; availability/rescheduling; incident investigation, configured meter follow-up, reporting definitions and permission-change recovery. No task preparation or candidate ranking is in progress.

## Material execution contract (in progress)

Managers define required parts; assigned technicians or managers set reserved totals. Availability excludes every active reservation, receiving does not reserve, and completion consumes active reservations exactly once only when all explicit requirements are covered. A shortage leaves work editable and points users to purchasing. Reducing a requirement below reserved stock is rejected until the reservation is reduced; cancelled work releases reservations but retains requirements/history. Legacy work without explicit requirements retains its existing reservation workflow. Site and permission checks apply to every write; changed totals use the work revision. Latest committed and pushed milestone: `0410761` (remote SHA confirmed).

Material execution verified: requirements, reserved totals, available stock and consumed quantities are displayed together. Explicit requirements gate completion; failed/cancelled operations preserve ledger consistency. New reservation edits preserve drafts across remote revisions. Accepted drafts remain visible while refreshed resources catch up. `npm run check` passed 36 tests before the final draft helper correction; the added regression passed with all 5 async-state tests; rebuilt application passed all 11 browser journeys (19.2 seconds), including empty-site requirement/reservation edits and completion. Material milestone being committed next. Remaining phases are unchanged; no claim that the full expansion is complete.

## Scheduling contract (in progress)

Managers coordinate assigned work and record explicit unavailable periods (leave/training/etc.). Booking/rescheduling validates current active site access and all cross-site assignments/unavailable periods. Adjacent bookings are permitted, overlap is rejected. Unavailability cannot silently invalidate existing bookings: move conflicting bookings first. Rescheduling preserves the booking identity and uses its revision; cancellation removes it from schedule and work detail atomically. Work completion/cancellation clears active bookings while audit history retains the transitions. Due dates remain separate from appointment times. Working-hours calendars and automatic scheduling remain optional extensions, not implied capabilities. Last verified committed/pushed milestone: `79ab9f8`.

Scheduling milestone verified: explicit unavailability, active site-access validation, cross-site overlap checks, stable revision-checked rescheduling, revision-checked cancellation, linked work appointments and audit transitions. `npm run check` passed 38 tests, lint, typecheck and production build. All 11 browser journeys passed (24.3 seconds), including unavailable-time rejection with preserved edits, successful rescheduling and reload. Scheduling is being committed next.

Next procedure contract: site managers maintain reusable ordered steps. A preventive plan selects a procedure; generation snapshots its current title/revision/steps onto each work order and retains the standard return-to-service check. Later procedure edits affect future occurrences only. Occurrence uniqueness remains (plan, due date); retry generates no duplicate work. Procedure revisions and site boundaries are checked transactionally. [UpKeep's official checklist documentation](https://help.onupkeep.com/en/articles/6677483-how-to-add-a-task-or-checklist-to-a-work-order) documents reusable checklists for work and recurring maintenance; this informs workflow fit, while MaintainOps defines its own explicit snapshot policy.

Procedure milestone verified: site-local reusable ordered checklists, revision-preserving editors, editable preventive-plan configuration, immutable generated procedure snapshots, and linked occurrence history. Full `npm run check`: 39 tests, lint, typecheck and build passed. All 11 Chromium journeys passed (21.9 seconds); empty-site journey now creates a procedure/plan, generates work, revises the procedure, generates later work, and confirms earlier work retains its original steps. Latest prior committed/pushed milestone: `cd44c98`; procedure milestone being committed next.

## Incident recovery contract and status

Managers record revision-checked investigation notes; corrective ownership follows the assigned work technician and is shown separately from the reporter. An open incident whose current corrective work was cancelled can receive one replacement work order per revision. Original work links remain in its history. Work completion never resolves the incident automatically: a manager must record the separate resolution; actor/time are captured and resolved investigations are immutable. Latest committed/pushed milestone: `11b8293`. Incident recovery is under verification.

Incident recovery verified: `npm run check` passed 40 tests plus typecheck/lint/build; all 11 Chromium journeys passed (26.9 seconds). The new-site journey now investigates an incident, cancels its work, creates replacement work, completes it, separately resolves the incident and reloads resolution authorship. Incident milestone being committed next.

Meter-rule contract (in progress): managers configure one-time operating-hour thresholds per asset with a follow-up title and lead days. The first newly recorded qualifying reading generates work transactionally and stores the reading/work link; later readings and disable/re-enable never duplicate it. No rule means no automatic work. The due date is processing date in UTC plus lead days, not a backdated reading date. Rules do not trigger retrospectively at configuration. Reading an asset different from the selected one clears dependent field drafts. Latest committed/pushed milestone: `136ac29`.

## Confirmed CI finding

Incident commit `136ac29`: GitHub Actions run `33996257727` failed only the Node 24 browser new-site journey while waiting for purchase submission. The procedure and scheduling commits passed remote CI. Root cause under repair: a successful draft edit closes the editor before the refreshed purchase revision arrives, leaving the old submission form briefly interactive; its subsequent revision remount can clear newly entered notes. Purchase actions now remain disabled during resource refresh. A controlled-response React regression will prove this boundary before push. This is a product race, not evidence of task difficulty.

Meter rules verified: `npm run check` passed 41 tests and build; all 11 Chromium journeys passed (24.9 seconds). The CI artifact confirmed an empty submission note after the purchase revision changed. The separate repair commit `6a1891b` adds disabled stale actions and a deterministic delayed-refresh test (2 purchasing React tests passed); production build, lint, and the affected complete new-site journey passed afterward (13.7 seconds). Meter milestone is being committed next, then both commits will be pushed. Remote revalidation remains pending.

Execution/reporting contract (in progress): managers edit title, description, priority, due date and effort estimate with revisions while asset identity remains fixed. Due-date edits do not move appointments. Assigned technicians/managers record actual minutes with retry-safe submission keys; managers void mistaken entries with an auditable reason rather than delete history. Closed work accepts no new labor. Consumption captures the catalog unit value at completion; earlier unvalued movements remain explicitly unknown, not backfilled with invented costs. Reporting will distinguish current-state counts from date-bounded recorded activity. No downtime or labor-cost claim is supported. Last committed/pushed milestone: `8f6dbe4`; remote verification pending.

Execution/reporting verified: full npm run check passed 43 tests, typecheck, lint and production build; all 11 Chromium journeys passed (28.7 seconds), including empty-site labor recording and invalid/valid report-period recovery. Prior pushed milestone 8f6dbe4 passed GitHub CI on Node 20 and 24 (run 33996602848), confirming the purchase refresh repair. This execution milestone is being committed next. Remaining expansion: site/team membership maintenance, inventory counts/transfers/returns, supplier editing, reusable inspections and deeper operational activity navigation. No product-completion claim yet.
