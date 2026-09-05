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

- Configure a new site, locations, teams, users and site access; operate with separate requester, approver and technician roles.
- Register and maintain assets; manage retirement obligations, incidents and distinct corrective-work resolution.
- Plan/assign work, record material requirements, reserve stock and coordinate availability/rescheduling. Completion consumes reservations and records asset history atomically.
- Create/edit multi-line purchasing needs linked to work; obtain independent approval, receive in stages, return damaged stock and receive replacements.
- Reconcile physical inventory, preserve count evidence and record completed transfers between accessible sites.
- Reuse versioned procedures for preventive generation and structured inspections, preserving historical steps/findings and linked corrective work.
- Configure explicit meter thresholds, record actual labor, follow accessible notifications/audit links and report captured operational activity.
- Search/paginate records, save views and import/export assets as CSV.

See [operational acceptance criteria](docs/business-requirements.md) and [capabilities and limits](docs/capabilities.md) for exact semantics.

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
- [Operational acceptance criteria](docs/business-requirements.md)
- [Product expansion checkpoint](docs/product-expansion.md)

This repository is a product baseline, not a Minerva submission. Commit count, code volume, and local test results do not establish platform eligibility or human acceptance. Future candidates require their own current-rule review, bounded scope, exact baseline, and independent verification.
