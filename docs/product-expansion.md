# Product expansion checkpoint

## Current state — 2026-09-06

Implementation phases below are complete within the scope documented in capabilities.md. Final clean-installation and current-head CI checks are the remaining delivery gates. The latest pushed implementation milestone is `23cd537`; the documentation checkpoint follows it. No task candidate ranking, reference patch, or platform submission is in progress.

| Phase | Verified user capabilities |
| --- | --- |
| Interaction foundation | Structured API failures, stale-response suppression, mutation refresh, revision-preserving drafts, accessible dialogs/tables, isolated React fixtures |
| Equipment and work execution | Lifecycle retirement guards; asset editing and connected history; material requirements/reservation totals; planning edits; actual labor and auditable corrections; captured parts valuation |
| Materials and planning | Multi-line editable purchasing; supported-work links; independent approval; partial receipt/returns/replacement; supplier editing/archive history; physical counts and completed transfers; reusable procedures and preventive snapshots; availability/rescheduling |
| Field and operations | Incident investigation/replacement work and separate resolution; explicit meter thresholds; procedure inspection snapshots and linked findings; site/user/team access maintenance; paginated audit/inbox navigation; defined period reports |
| Work evidence | Assigned execution users attach bounded, typed field evidence; authorized users download it later; closed work retains immutable attachment evidence |
| Asset hierarchy | Same-site parent/child equipment records with cycle prevention, retirement protection and linked detail views |

The newly configured-site browser journey creates its own site, location, team, manager, technician, asset, parts and supplier. It plans and assigns work, encounters shortage, requests multiple lines, switches roles for approval, receives/returns/replaces stock, adjusts reservations, schedules/reschedules, completes work as the technician and reconciles stock/history after reload. It then exercises procedure revision history, incident cancellation/replacement/resolution, threshold follow-up, structured inspection and audit navigation. Separate journeys exercise session revocation, physical counts/transfers, attachment persistence, failed saves, keyboard navigation and mobile layout.

## Verification checkpoint

- The attachment milestone adds two API regression tests for authorization, bounded content, audit provenance and closed-record retention.
- Completed milestone: `cb05a60` (`feat: retain work execution attachments`). The exact commit passed `npm run check`: 25 test files / 67 tests, TypeScript, ESLint and the production build. The complete Chromium suite passed 14 journeys in 30.0 seconds.
- Completed baseline repair: the hierarchy migration expectation, optional parent selection, and independent retry states now pass the full suite.
- The current suite contains 68 API/business/React tests and 15 Chromium journeys. `npm run check` and the complete Chromium suite pass at the repaired head.
- Formatting passes for the changed source and test files. The repository-wide formatting command still reports three unchanged baseline files (`src/lib/api.ts`, `src/pages/Purchasing.tsx`, and `tests/ui/interactions.test.tsx`); preserve them until their owning work is reviewed.
- Pushed implementation milestones through `dd87801` passed Ubuntu CI on Node 20.19.5 and 24.16.0. Current-head CI must be checked at handoff.
- No operational seed data was reset during development. Fresh browser databases are isolated fixtures.

Important corrected findings: production JSX/runtime mismatch; unstable purchase-line ordering; actions enabled during purchase revision refresh; successful shared-network logins incorrectly exhausting the failure allowance; obsolete notification exposure after site revocation; positional seed inserts broken by additive migrations. Regression checks cover each relevant boundary. Test-selector corrections distinguish newly added provenance and labeled controls; they do not weaken product behavior assertions.

## Business and interaction contracts

See business-requirements.md for users, decisions, rules and connected evidence. Key boundaries: completing work is distinct from resolving an incident; receipt is distinct from reservation; actual labor is distinct from estimate/booking duration; live counts are distinct from UTC-period activity; returned quantities reopen approved replacement needs; later procedure edits never rewrite generated work or inspection history. Revision conflicts retain drafts and require explicit review. Site/record changes discard dependent local input.

## Source-backed product references

References were checked on 2026-09-06 and used for workflow relevance. MaintainOps uses original code, text and design; equivalent scope is not claimed.

- [MaintainX purchase editing](https://help.getmaintainx.com/create-or-edit-a-purchase-order): itemized purchase editing and receipt-related restrictions informed the multi-line procurement priority.
- [Odoo maintenance setup](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/maintenance/maintenance_setup.html) and [maintenance requests](https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/maintenance/maintenance_requests.html): equipment, corrective/preventive requests and scheduling informed the connected operations model.
- [UpKeep reusable tasks/checklists](https://help.onupkeep.com/en/articles/6677483-how-to-add-a-task-or-checklist-to-a-work-order): reusable checklists informed procedure reuse; MaintainOps explicitly defines immutable historical snapshots.
- [MaintainX cycle counts](https://help.getmaintainx.com/about-cycle-counts) and [count reports](https://help.getmaintainx.com/view-cycle-count-data): physical reconciliation and before/after evidence informed stock-count design.

## Deferred scope

Deployment hardening, external security/accessibility review, larger-volume capacity, HA/offline/SSO integrations, accounting, in-transit logistics, automatic dispatch and richer organizational policy remain outside this expansion. Site/location renaming and profile administration are optional extensions to the working new-site baseline. See capabilities.md for all explicit boundaries.

The original optional-opportunity backlog is preserved outside the application repository. Do not extract tasks or prepare reference patches until requested. Future Minerva eligibility, verified-author metadata and platform acceptance require their own current-rule review; commit count is not evidence of acceptance.
