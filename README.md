# MaintainOps

Maintenance work orders with stale-result protection, retryable searches and stock tables.

**React · TypeScript · Vite** · Local demonstration · Requires Express and SQLite. The stock table is under Parts & stock.

![Read the inventory beyond the viewport, desktop](docs/frontend/1360.png)

[Tablet capture](docs/frontend/820.png) · [Mobile capture](docs/frontend/390.png)

## Read the inventory beyond the viewport

Open Parts & stock. Narrow the browser until the table overflows. Tab to the table and use the right arrow. Widen the window to remove the extra tab stop.

## My earlier contribution

I built shared form controls and resource feedback. The asset picker prevents selection while earlier results are stale. The form retains the draft through a failed lookup. See 12f902b · b2c251a · 40050a8 in the repository history.

## Interface improvements

ResizeObserver watches both table and container. The region keeps column relationships intact. A narrow-screen cue and focus outline make horizontal movement discoverable, at the cost of an extra stop only on overflow.


Changed files: src/components/DataTable.tsx, src/styles.css.

## Reproduce the browser checks

Use the setup instructions below and run the development server at the repository root. Install Chromium with `npx playwright install chromium`. Run `node portfolio-check.mjs http://localhost:5173` with your development origin. For the local fixture set SEED_PASSWORD in the test shell to match your own development seed. The keyboard checks cover 390, 820 and 1360 px in Chromium. They do not certify screen reader support. Portfolio changes were developed with AI assistance.

---

<p align="center">
  <img src="docs/media/project-banner.svg" alt="MaintainOps — Assets, maintenance, and work execution — connected." width="100%">
</p>

<p align="center"><strong>Assets, maintenance, and work execution — connected.</strong></p>

<p align="center"><a href="#overview">Overview</a> · <a href="#explore">Explore</a> · <a href="#getting-started">Getting started</a></p>

<p align="center"><code>React</code> · <code>TypeScript</code> · <code>Vite</code> · <code>Express</code> · <code>SQLite</code></p>

## Overview

**MaintainOps** connects multi-site assets, work orders, inventory, purchasing, and operational evidence through a React frontend and a persisted SQLite-backed service.

**Repository:** `maintainops` · **Application name:** MaintainOps. The application branding and code are unchanged.

![MaintainOps: actual local application overview with fixture data](docs/media/overview.png)

*Actual application capture using local fixture data.*

## AI code review and regression testing

I have used MaintainOps to evaluate AI-generated code changes, correct bugs, and design benchmarks and regression tests around persisted workflows. The review focus is whether a fix preserves transaction safety, access boundaries, and existing user behavior.

- **Bug reproduction and correction:** diagnosed login throttling that counted successful sign-ins against the shared-network failure allowance; added a regression for normal access and the rejection boundary. [Test](tests/login-limits.test.ts) · [Documented correction](docs/product-expansion.md)
- **Failure-oriented test design:** injected an audit-write failure and checked that work-order status, stock consumption, and history roll back together; covered restart and backup recovery. [Persistence tests](tests/persistence.test.ts)
- **Reviewing asynchronous and authorization behavior:** checked stale responses, draft preservation, session invalidation, and organization/site boundaries when assessing changes. [UI regressions](tests/ui/async-state.test.tsx) · [Authorization tests](tests/auth.test.ts)

The linked tests document behavioral contracts used to design debugging tasks and review candidate fixes against observable outcomes.

After following the setup instructions below, the existing verification commands are:

```sh
npm run check
npm exec playwright -- install chromium --only-shell
npm run test:browser
```

`check` includes type checking, linting, Vitest, and the application build. Browser tests exercise the built application against isolated database fixtures.

## Explore

- Sites, assets, and access controls
- Work planning and execution
- Parts, reservations, and purchasing
- Preventive maintenance and inspections
- Inventory evidence and transfers
- Saved views and asset import/export

## Getting started

Use the project-specific instructions below. They include service configuration and persistence requirements; the frontend alone is not a substitute for those steps.

### Development commands

| Command | Script defined by this project |
| --- | --- |
| `npm run dev` | `tsx scripts/dev.ts` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `eslint .` |
| `npm run test` | `vitest run` |
| `npm run test:browser` | `playwright test` |
| `npm run build` | `tsc --noEmit && vite build` |

See the project guide below for browser installation and any service-specific setup.

## Project notes

Production-oriented, not certified production-ready. Read the existing deployment and recovery documentation before using it outside a local development environment.

<details>
<summary><strong>Project guide, technical details, and existing documentation</strong></summary>

# MaintainOps

A multi-site maintenance and asset operations application. React + TypeScript, Express, and a persisted SQLite database, in one root npm package.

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

</details>

---

<p align="center"><a href="https://github.com/Akrambadr99?tab=repositories">Explore the portfolio</a></p>
