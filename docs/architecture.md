# Architecture and delivery boundaries

One root React package; Express API; SQLite with foreign keys, WAL, explicit migrations and transactional domain services. Each module owns its route registration and business rules. Permissions and site scoping are enforced on the server. Session identities never come from client-supplied role fields.

Core invariants: stock cannot be over-reserved; completion consumes reservations and writes asset history atomically; terminal work cannot be silently edited; purchase receiving never exceeds ordered quantities; recurring generation is idempotent; users can only act within their organization and authorized sites.

Rejection pre-mortem: disconnected CRUD would not support realistic future tasks. Implement connected transitions and verify persisted state. Do not use commit count as eligibility proof. Avoid role-selector authentication, fake history, manufactured defects, task-specific traps, or claims of production certification. Future enhancements belong in a separate backlog outside this baseline.

The workspace MuJoCo physics, oracle, and PR proof gates do not apply to this independent software application. No benchmark submission or QA labeling is part of this build. Commit reviews check scope, whitespace, and coherent intent; final validation exercises the complete tree.


## Expanded domain boundaries

- Work-order planning/execution, reservations/material planning, transitions and labor have separate route modules. Closing work is the transaction boundary for stock consumption, booking cleanup and asset history.
- Procurement separates draft validation, approval, receiving, supplier management and replacement returns. Inventory counts/transfers own their evidence and share the same availability calculation as reservations.
- Procedures are reusable site configuration. Preventive work and inspections snapshot their own historical evidence; changing a procedure does not mutate those snapshots.
- Availability/scheduling, incident recovery and explicit meter rules integrate through work IDs rather than importing unrelated UI state.
- React resource loading suppresses obsolete responses and refreshes after writes. Draft editors own their values/revisions. Record/site keys separate identities. Shared dialogs, tables, forms and pickers support tested interactions without external services.
- Activity APIs enforce current scope and provide cursor paging; reports distinguish current snapshots from captured activity with documented date/value semantics.

The database remains a single-host SQLite implementation. Related directory reads are intentionally modest-scale; no distributed architecture or universal repository layer has been introduced merely to increase size.
