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
