# Verification and reproduction

This document describes the current suite and evidence boundaries, not deployment certification or platform acceptance.

## Reproduce on a clean checkout

Use Node 20.19.5 or 24.16.0, then run:

```sh
npm ci
npm run check
npm exec playwright -- install chromium --only-shell
npm run test:browser
npm run format:check
```

`check` invokes TypeScript, ESLint, Vitest directly and the production build. The browser harness serves that build against a freshly migrated on-disk SQLite database. The suite does not need private credentials or external application services. Installing dependencies/browser binaries requires the usual package downloads.

## Current test inventory

- **68 API/business/React tests across 25 files.** Real authenticated HTTP requests validate organization/site boundaries, migration/restart/backup persistence, work/stock atomicity, reservations and requirements, physical reconciliation and transfer conservation, purchase approval/returns/replacement, supplier history, procedure snapshots, booking availability/revisions, incident recovery, meter thresholds, labor/valuation/reporting, attachment authorization/retention, hierarchy integrity, CSV rollback, activity paging and revoked-site privacy. Controlled React fixtures exercise failed saves, asynchronous ordering, draft conflicts, record identity, selection and pending forms.
- **15 Chromium journeys.** Critical baseline operations; complete setup-to-maintenance at a new site; procurement with returns/replacement; scheduling, procedure changes, incident recovery, meter follow-up, structured inspections and audit links; active-session access revocation; physical count/transfer ledger reconciliation; attachment upload/reload; hierarchy detail; mobile rendering; a picker beyond 100 assets; keyboard and failed-read recovery.
- **Explicit growing-data scenario:** cursor pages traverse 155 events sharing a timestamp while a newer event arrives, without duplicates or losing the original set. This and the asset-picker scenario are not production load certification.
- Additive migrations are applied twice in every API fixture. Invalid data, stale revisions and injected late SQLite failures exercise rollback. Historical values are not fabricated to satisfy metrics.

## Confirmed checkpoints

Implementation milestones have passed typecheck, lint, production builds and their relevant tests before commit. The most recent full pre-handoff check passed 56 tests and all 13 browser journeys; an additional focused audit-privacy test then passed, bringing the suite to 57. Formatting passed after final normalization. Final clean-checkout verification and current-head GitHub CI are delivery gates recorded in the handoff.

Ubuntu CI covers Node 20.19.5 and 24.16.0. The declared Node 22 engine range is not a separate CI job. Check the actual current commit's run rather than inferring success from older runs.

No external penetration test, accessibility certification, production-load test, production deployment, benchmark difficulty evaluation or human approval is claimed. Synthetic accounts/dates are development fixtures. Database files, environment values, screenshots, traces, build output and dependency caches are excluded from Git.
