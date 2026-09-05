# Implemented baseline

## Identity and scope

Organizations are hard tenant boundaries. Administrators can see their organization's sites. Managers, technicians, and viewers require explicit site membership. Every domain endpoint validates site scope before returning or mutating records. Administration creates users, site memberships, teams, team membership, and locations. Users cannot change their own access; open assignments must be reassigned before a technician is disabled or made a viewer. Changing a user's access invalidates their sessions.

Passwords use salted scrypt hashes; random session tokens are stored as SHA-256 hashes with eight-hour expiration. Cookies are HttpOnly and SameSite=Strict, and Secure in production mode. Write requests require the configured exact Origin. Login attempts are rate-limited in the process. No browser role selector can impersonate another user.

| Role | Baseline authority |
| --- | --- |
| Administrator | Organization-wide reads, site configuration, user administration, all maintenance and purchasing actions |
| Manager | Authorized-site maintenance, assignment, scheduling, inventory, purchasing and field operations |
| Technician | Authorized-site reads and field reports; checklist, reservation and lifecycle changes only on their assigned work; comments |
| Viewer | Authorized-site read access and personal saved views/notification read state |

Independent purchase approval applies to administrators too. An administrator cannot approve their own request.

## Equipment and work

Assets have site, location, tag, category, status, serial, warranty date and revision. Asset inventory supports server-side search and pagination. Asset details display persistent maintenance history and allow guarded metadata updates. Retired assets cannot receive new work or preventive plans.

Work orders contain equipment, priority, due date, estimated hours, description, assignee and a checklist. Lifecycle transitions are open → in progress, in progress → blocked/completed, blocked → in progress; cancellation is available before completion. Completion requires all mandatory checks plus a maintenance note. Closed work cannot be changed by execution endpoints. Comments remain available on closed work.

Assignment, checklist and lifecycle writes use revisions to reject stale updates. Assignment requires an eligible, active user at the same site. Existing bookings must be removed before reassignment. Closing work removes its bookings. Booking intervals are UTC instants, positive, at most twelve hours, and cannot overlap another booking for the same technician across sites. The UI displays device-local times explicitly.

## Materials and procurement

Parts track integer on-hand stock, reorder threshold and unit cost in minor units. The ledger records opening stock, adjustments, receiving and consumption. Available stock subtracts active reservations. Adjustments cannot consume stock already promised to work. Reservations are site-local and cannot oversell. Cancellation releases them; completion consumes them within the same database transaction as history and status.

Suppliers belong to an organization. Purchase requests support itemized lines through the API and a single-line creation form in the UI. Drafts are submitted for one independent approval decision. Approved requests accept partial receipts up to outstanding quantity; each receipt changes stock and the ledger atomically. Final receipt closes the request. Revisions reject duplicate/stale receipt submissions. Rejected requests remain immutable evidence; replacement requests can be created.

## Planned and field operations

Preventive plans use an explicit day interval and UTC calendar due date. A manager generates occurrences through a chosen date, at most 100 occurrences per action. Generation is atomic and replay-safe. This is operator-triggered planning, not an unattended scheduler daemon.

Inspections record pass/fail and notes; failure creates linked high-priority corrective work. Incident reports create linked corrective work, and managers can resolve an incident only after that work is complete. Meters represent cumulative operating hours. Backdated readings must fit both preceding and following readings; duplicate timestamps and future readings are rejected. Meter resets and alternative units are outside this baseline.

## Collaboration and information

Comments notify the assigned technician when posted by someone else. Assignment generates an inbox item. Personal notification read state is persisted. Operational mutations write actor/entity audit evidence. The audit and inbox show the most recent 200 events, explicitly a bounded recent-history view, not an archival discovery system.

Reports derive status counts, overdue work, open estimated workload, low available stock and consumed parts directly from persisted state. Overdue dates use the database's UTC date. Reports are descriptive, not financial ledgers or uptime guarantees.

Saved views persist a user's asset/work-order search and work-order status filters, reusable at their current site. CSV export includes the selected site's complete asset inventory. CSV import is create-only, accepts the documented six columns and at most 500 rows, supports quoted fields, and rolls the entire batch back on any invalid/duplicate row. Formula-leading exports are escaped for spreadsheet safety; such values should be reviewed before round-trip import.

## Boundaries and limitations

This is a functioning small-deployment baseline, not an assertion of enterprise production readiness. It has not undergone external penetration testing, load certification, independent accessibility certification, disaster-recovery exercises, or Minerva acceptance.

- SQLite and synchronous domain transactions target a single-host deployment. Distributed writes, shared network database files, HA/failover and high-volume capacity have not been validated.
- No SSO/MFA, self-service password recovery, email delivery, attachments, offline sync, service-worker queue, webhooks, accounting integrations or external secrets manager.
- Site access is additive in the UI. Organization-level roles are the permission model; per-team policy and site-membership revocation workflows are future capabilities.
- Asset and work-order selectors search/page through the full authorized dataset. Other compact directories use unpaginated responses and are intended for modest site/catalog sizes. Inbox/audit have the recent-history bound above.
- Pricing is one local operational currency convention using integer minor units. There are no tax, multi-currency, vendor invoice, supplier-return or general-ledger features.
- Procurement has one independent approval step. Policy-dependent multi-stage approvals, editable submitted requests and purchase returns are outside scope.
- Browser/API boundary records use flexible row types in several modules; runtime Zod validation protects writes, but the application does not yet use generated end-to-end DTO contracts.
- The baseline includes explicit load, error, retry and empty states, native keyboard controls, visible focus and textual status. It is not a WCAG certification.
- The local seed is synthetic and deliberately reusable. Do not expose seeded accounts or synthetic operational dates as live production records.

The separate backlog describes additions beyond these commitments. It is not a list of intentionally planted defects.
