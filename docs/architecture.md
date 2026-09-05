# Architecture and delivery boundaries

One root React package; Express API; SQLite with foreign keys, WAL, explicit migrations and transactional domain services. Each module owns its route registration and business rules. Permissions and site scoping are enforced on the server. Session identities never come from client-supplied role fields.

Core invariants: stock cannot be over-reserved; completion consumes reservations and writes asset history atomically; terminal work cannot be silently edited; purchase receiving never exceeds ordered quantities; recurring generation is idempotent; users can only act within their organization and authorized sites.

Rejection pre-mortem: disconnected CRUD would not support realistic future tasks. Implement connected transitions and verify persisted state. Do not use commit count as eligibility proof. Avoid role-selector authentication, fake history, manufactured defects, task-specific traps, or claims of production certification. Future enhancements belong in a separate backlog outside this baseline.

The workspace MuJoCo physics, oracle, and PR proof gates do not apply to this independent software application. No benchmark submission or QA labeling is part of this build. Commit reviews check scope, whitespace, and coherent intent; final validation exercises the complete tree.
