# Implemented capabilities and limits

MaintainOps is a persisted, production-oriented maintenance application for a modest single-host deployment. These are implemented behaviors, not a claim of enterprise certification or external platform acceptance.

## Identity and configuration

Organizations are tenant boundaries. Administrators oversee their organization; managers, technicians and viewers require explicit site membership. Permissions are enforced in the backend. Administrators create sites and users and revise roles, active state and site memberships. Managers maintain their sites' locations and teams, including team names and membership. Administrators cannot change their own access. Removing assignment eligibility requires reassigning open work first; removing site access also removes obsolete team memberships and expires existing sessions. Historical actors remain intact. Team removal alone does not remove site access or change work ownership.

| Role          | Authority                                                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Administrator | Organization-wide visibility, sites/users/access, and operational management                                                  |
| Manager       | Authorized-site assets, work planning, assignment, scheduling, inventory, procurement, procedures, field operations and teams |
| Technician    | Site reads and field reports; execution, labor and reservations on their assigned open work; comments                         |
| Viewer        | Site reads, personal saved views and accessible notification read state                                                       |

Passwords use salted scrypt. Session tokens are random, stored as hashes, and expire after eight hours. Cookies are HttpOnly and SameSite=Strict; production mode requires Secure cookies. Writes require the configured exact Origin. The in-process limiter counts failed authentication; successful shared-network sign-ins do not exhaust that allowance.

## Equipment and execution

Asset inventory supports server search and pagination. Register equipment at site-local locations, edit metadata with revision checks, retain drafts through failed/conflicting saves, and review related work, incidents and maintenance history. Retirement requires no open work, active plan or unresolved incident. Retired equipment cannot receive new work, plans, resumed plans or inspections.

Assets may be placed below an active parent asset at the same site. The hierarchy is cycle-safe, visible from parent and child records, and prevents a parent from retiring while active direct children remain. Imports remain top-level because their stable six-column contract does not imply a hierarchy.

Managers edit work planning fields while asset identity remains fixed. Assignment requires active eligible site membership. Work moves from open to in progress, can be blocked/resumed, and can be cancelled before completion. Completion requires checklist evidence and a maintenance note. Comments remain available after closure.

Assigned technicians and managers may attach small PDF, JPEG, PNG, WebP or text execution evidence to open work. Attachments are persisted with a content hash, size, uploader and audit trail; they remain downloadable to currently authorized site users after closure. Upload is bounded to 350 KB per file and stored with the application database. Attachments are not a replacement for external document storage, malware scanning or enterprise retention policy.

Material planning distinguishes required, reserved, available and consumed quantities. Explicit requirements gate completion; legacy work without requirements retains direct reservations. Reservation changes use revisions. Cancellation releases stock; completion consumes it exactly once in the transaction that records status and asset history. Closed work cannot accept new execution entries.

Assigned technicians/managers record actual minutes with retry-safe submission keys. Managers void mistakes with a reason rather than delete evidence. Estimates, appointments and actual labor remain separate. Parts catalog values are captured when consumed; earlier unvalued movements remain unknown. No labor rates or total maintenance cost are inferred.

## Materials and procurement

Parts have site-local SKUs, integer stock, reorder thresholds and catalog values in minor currency units. Inventory supports search, sort, pagination and a stable selected-part detail. Physical counts retain before/count/variance, reason and actor, including zero variance. Intervening stock movement invalidates a count snapshot even if the quantity later returns to the same value. Counts below reserved stock require reservation reconciliation.

Completed direct transfers conserve stock between distinct accessible sites with matching SKUs and shared transfer references in both ledgers. The operator confirms interchangeability and physical completion. Transfers protect reservations and have retry keys. Stock in transit, transfer approval and part substitution are not implied.

Supplier editing preserves before/after contact and lead-time evidence. Archived suppliers cannot be used for new purchasing needs; submitted commitments can finish. Requests support editable multi-line drafts, ordered line identity and optional links to supported work. Draft changes are atomic and revision-checked. A different manager or administrator must approve. Submitted/rejected requests remain immutable; rejected needs can be re-entered as a new request.

Partial receipts increase stock without reserving it. Returns for replacement remove only available stock and cannot exceed retained receipts; receipt and return histories remain intact. Net received quantity decreases and the approved order reopens for replacement. Ordered quantities do not change. The retained receipt column is net of returns; historical receipts represent gross flow. Refunds, credit notes and invoices are outside scope.

## Planning and field operations

Reusable ordered procedures have revisions. Preventive generation snapshots the current procedure into work; later changes affect future occurrences only. Plans use day intervals and explicit UTC due dates. Generation is operator-triggered, capped at 100 occurrences per action, and unique per plan/date. Managers can edit/pause/resume plans with revision checks.

Managers record technician unavailability, schedule assigned work, reschedule with stable booking identity, and cancel appointments. Site access and overlap checks include other sites and unavailability. Adjacent bookings are allowed. Booking duration is positive and at most twelve hours. Work closure clears active bookings; due-date edits do not move appointments. The UI labels device-local appointment input; stored instants are UTC. Working-hour calendars and automatic dispatch are future additions.

Quick inspections remain available. Procedure inspections capture every pass/fail finding, failed-item evidence, actor and immutable procedure snapshot. Any failure creates one linked corrective order; work details display its originating evidence. Retry keys prevent duplicate inspections/work after response loss. A later procedure revision requires explicit review before an in-progress inspection is submitted.

Incidents retain investigation notes and all corrective-work links. Operators may record the actual start of an equipment outage when reporting it. Cancelled corrective work can be replaced; ownership follows current work assignment. Work completion never resolves the incident automatically. Managers separately record resolution after corrective work completes; resolution authorship and history persist. An outage requires an explicit end before resolution; only resolved, fully recorded outage intervals contribute to the UTC-period downtime report, apportioned where they overlap the selected dates. Availability and downtime are therefore captured evidence, not inferred metrics.

Meters represent cumulative operating hours. Historical readings must fit surrounding readings, and future/duplicate times are rejected. Managers may configure explicit one-time thresholds. The first new qualifying reading creates and links work transactionally; later readings or disable/re-enable do not duplicate it. Configuration does not retrospectively trigger old readings. No rule means no automatic work. Resets and alternative units are outside scope.

## History and reporting

Comments notify another assigned technician; assignments create notifications. Inbox reads and read-state mutations recheck current site access. Inaccessible historical notifications remain stored but are hidden after revocation. The inbox supports unread filtering. Inbox/audit UI uses timestamp/id cursor pages of 50; Refresh latest returns to the newest page. Existing API consumers may request the bounded recent-array response. Audit filters, before/after evidence and record links support investigation.

Current work counts, overdue work, low-stock attention and estimated workload are live snapshots. Overdue means unfinished work due before today's date at the site's configured timezone. Activity filters use inclusive UTC calendar dates for completed work, recorded labor excluding voids, consumed quantities and captured parts valuation. Voids are corrections to the current view of historical activity, not an immutable period close. Reports do not infer taxes, invoices, labor costs or uptime.

Personal saved views restore supported asset/work filters at the current site. CSV exports the complete site's asset inventory; create-only imports accept six documented columns and up to 500 rows, with whole-batch rollback. Formula-leading values are escaped for spreadsheet safety and require review before round-trip import.

## Deployment and extension boundaries

- SQLite synchronous transactions target one host. HA, distributed writes, network database files and production-volume capacity are unverified.
- No SSO/MFA, self-service password recovery, email delivery, attachments, offline sync, webhooks or accounting integrations. Initial organization/bootstrap and production identity operations need deployment-specific hardening.
- Asset/work selectors query paginated data. Several related directories and forms still load complete modest-sized lists. Tests cover a picker beyond 100 assets and audit pagination across 155 same-timestamp events; these are scenarios, not scalability certification.
- One operational currency convention uses integer minor units. There is no currency conversion, tax accounting, invoice reconciliation or financial-ledger claim.
- Site creation/timezone configuration, location creation, team maintenance and user access are supported. Site/location renaming, user profile management and per-team policy are optional extensions.
- Flexible row types remain in some API/UI boundaries; Zod validates writes. Generated end-to-end DTOs are not present.
- Keyboard controls, dialog focus handling, loading/error/empty states and deterministic recovery tests are implemented. No independent accessibility/security certification is claimed.
- Seed accounts and operational dates are synthetic development fixtures. Do not expose them as production identities or records.

Optional task-candidate ranking and reference-patch preparation remain deferred. Repository size, history and local validation do not guarantee Minerva acceptance.
