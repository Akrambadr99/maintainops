# MaintainOps

A private, original multi-site maintenance and asset operations application. React + TypeScript, Express, and a persisted SQLite database, in one root npm package.

MaintainOps connects equipment, people, planned maintenance, work execution, parts, purchasing, and operational evidence. The baseline is implemented and tested; it is **production-oriented, not certified production-ready**. Deployment limitations are explicit in [capabilities](docs/capabilities.md).

## Start locally

Use Node **20.19.5** (`.nvmrc`) or Node **24.16.0**. The source supports the declared Node 20/22/24 engine ranges; the CI matrix covers 20 and 24. npm 10+ reads the single committed lockfile. All direct dependencies are exact versions.

```sh
npm ci
```

Copy `.env.example` to `.env`, and set `SEED_PASSWORD` to a locally chosen password of at least 12 characters. The application loads `.env` automatically; keep it private.

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

Open [localhost:5173](http://localhost:5173). On Windows PowerShell, use `npm.cmd` if execution policy blocks the npm PowerShell shim. `Copy-Item .env.example .env` creates the environment file; on POSIX use `cp .env.example .env`.

Sign in with `admin@maintainops.test`, `manager@maintainops.test`, `tech@maintainops.test`, `tech2@maintainops.test`, or `viewer@maintainops.test`, using your `SEED_PASSWORD`. The separate `outsider@maintainops.test` account exercises organization isolation. These accounts are development fixtures, not deployable production identities. Seed refuses to overwrite a nonempty database.

## Connected workflows

- Register an asset at a site and location; create work, assign a technician, and book a non-overlapping time slot.
- Reserve available parts, complete required checks, and close maintenance. The stock ledger, reservations, completion note, and asset history commit together.
- Submit a purchase draft, have a different manager approve it, and receive quantities in stages into stock.
- Generate preventive work through an explicit date; replaying generation creates no duplicates. Pause and resume plans.
- Capture inspections and operating-hour readings. Failed inspections and incidents create corrective work; incident resolution waits for completed corrective work.
- Follow comments, personal notifications, and audit events; inspect reports, save filters, and import/export assets as CSV.
- Create sites, locations, teams, and users. Assign site access and change roles through backend-enforced administration.

## Validate

```sh
npm run check
npm exec playwright -- install chromium --only-shell
npm run test:browser
npm run format:check
```

The browser harness serves the **built application** against a fresh on-disk database. Run `npm run build` before browser testing after UI changes. The test passwords in harnesses only authenticate isolated synthetic fixtures. They are not production credentials.

For an optimized local build, run `npm run build`, set `APP_ORIGIN=http://localhost:3100` in `.env`, and run `npm run server`. Use development mode for local HTTP. An actual production deployment requires HTTPS, `NODE_ENV=production`, an exact public `APP_ORIGIN`, a private persistent database volume, and the operational controls described in the documentation.

## Documentation

- [Capabilities and explicit limitations](docs/capabilities.md)
- [Architecture and invariant boundaries](docs/architecture.md)
- [Database, seeds, backup and recovery](docs/operations.md)
- [Verification record](docs/verification.md)
- [40 separate future enhancement opportunities](docs/task-opportunities.md)

This repository is a product baseline, not a Minerva submission. Commit count, code volume, and local test results do not establish platform eligibility or human acceptance. Future candidates require their own current-rule review, bounded scope, exact baseline, and independent verification.
