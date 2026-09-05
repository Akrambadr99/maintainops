# Verification record

This document records checks, not platform acceptance or deployment certification.

## Local checkpoints

- Migrations applied from empty database and repeated successfully.
- `npm run typecheck`: passed at the integrated baseline checkpoints.
- `npm run lint`: passed.
- `npm test`: 22 tests across 9 files passed, including real authenticated HTTP requests, tenant/site boundaries, work/stock atomicity, independent purchasing approval, receipt replay, recurring generation, booking overlaps, historical readings, incident gating, CSV rollback, saved-view ownership, new-site setup, restart persistence, backup integrity and forced late transaction rollback.
- `npm run build`: passed; built assets are served by the browser test harness.
- `npm run test:browser`: 9 Chromium journeys passed on Windows, including all-module rendering, mobile width, cross-site deep links, a relationship picker beyond 100 assets and read-error/keyboard recovery.
- `npm run format:check`: passed.
- `npm audit`: no known vulnerabilities reported at dependency installation and lockfile refresh.

## Evidence boundaries

Browser failures were investigated rather than treated as acceptance evidence. The initial runtime was absent and was installed. Real issues found during implementation included optional selects rejecting valid empty values, lifecycle selection retaining an inappropriate option after a transition, stale search display, and skip-link hash navigation. Those issues were corrected before baseline handoff. No defects were intentionally planted.

The tests use synthetic data and real SQLite persistence. One browser recovery test intentionally injects a failed read; production APIs are not mocked. Browser screenshots are diagnostics under ignored `test-results/`. The local database, environment values and generated output are excluded from Git.

GitHub CI is configured for Ubuntu on Node 20.19.5 and 24.16.0. Its final status must be obtained from the actual run. The supported Node 22 range is not a separate CI job. Load testing, security review, production deployment, external Minerva screening and human approval are not claimed.
