# Operations and reproducibility

## Runtime and configuration

One package manifest and one `package-lock.json` govern frontend, API, CLI and tests. Exact direct versions are in the manifest. `npm ci` is the reproducible install. Native `better-sqlite3` must be installed for the chosen Node runtime; run `npm ci` again after switching Node majors rather than reusing an incompatible native binary.

The preferred Minerva-compatible development version is Node 20.19.5. Local validation also uses Node 24.16.0. The app runs without cloud services or private credentials. Browser test installation and npm installation need internet; normal seeded operation and tests after installation do not.

| Variable        | Default                   | Meaning                                                                |
| --------------- | ------------------------- | ---------------------------------------------------------------------- |
| `PORT`          | `3100`                    | API/static server port; bound to loopback                              |
| `DATABASE_PATH` | `data/maintainops.sqlite` | Persistent SQLite file                                                 |
| `APP_ORIGIN`    | `http://localhost:5173`   | Exact permitted browser Origin for writes                              |
| `SEED_PASSWORD` | none                      | Required only to initialize synthetic accounts; at least 12 characters |
| `NODE_ENV`      | development               | Production enables Secure session cookies; requires HTTPS              |

`.env` is loaded by the dev launcher, API and database CLI. It is ignored by Git. Example values contain no secret. The development proxy uses port 3100; keep that default for `npm run dev`. Set both frontend URL/Origin consistently: `localhost` and `127.0.0.1` are different origins.

## Migrations and seed

`npm run db:migrate` applies numbered SQL files in order, each inside a transaction, and records the filename. Repeated migration runs are no-ops. Foreign keys are enabled on every connection; SQLite uses WAL and a five-second busy timeout. Never edit applied migrations in a deployed database: append a new numbered migration and validate both an upgrade and a fresh database.

`npm run db:seed` requires an empty organizations table and refuses to replace existing data. It initializes two organizations, four sites (three belonging to Northstar), six users, twelve locations, 96 assets, 72 work orders, 32 parts, suppliers, preventive plans and related operational evidence. Northstar's sites each have 24 assets and 24 work orders; the separate organization has isolated assets.

Seed IDs, relationships, operating dates and business values are deterministic. Password salts intentionally are not. The scenario includes open, in-progress, blocked, cancelled and completed orders; completed orders have matching history, completed checks, consumed reservations and stock ledger entries. Other records include active reservations, supplier submissions/approvals, bookings, comments, incidents, inspections and cumulative meter history. Application actions use real current timestamps. The seed is not designed to track today's date automatically.

To create a fresh development scenario without deleting anything, choose a **new** `DATABASE_PATH`, run migrations and seed, and restart the server. Preserve the previous file if it contains valuable work.

## Backup and recovery

```sh
npm run db:backup -- data/backups/maintainops-2026-09-05.sqlite
```

This uses SQLite's online backup API, including committed WAL data. Existing destinations are rejected. A backup can be taken while the app runs. A plain copy of just the main `.sqlite` file while WAL is active is not a safe replacement for this command.

For recovery: stop the application, preserve the original database and associated WAL/SHM files, point `DATABASE_PATH` to a copy of the backup at a new path, run migrations, and restart. Verify key records and integrity before accepting writes. Do not overwrite an active database. The integration suite verifies restart persistence, backup integrity, and readback from a backup. An off-host retention policy and periodic operator recovery drills remain deployment work.

## Tests and deployment

API tests initialize independent temporary/in-memory databases. Browser tests allocate a fresh on-disk database and serve the built `dist` with the same API. They never use the local development database. Temporary persisted test databases are kept under the OS temporary directory for diagnosis; they contain synthetic fixture data only.

The server gracefully closes its HTTP listener and SQLite connection on SIGTERM/SIGINT. For deployment, put it behind a managed HTTPS reverse proxy, mount a private persistent disk, run as an unprivileged process, monitor `/health`, and manage backups and logs. `npm run server` currently uses `tsx` from dev dependencies; do not omit dev dependencies from that runtime install. No deployment has been provisioned by this repository.

CI runs typecheck, ESLint, business/integration tests, production build and Chromium journeys on Ubuntu with Node 20 and 24. GitHub actions use immutable commit references and read-only repository permissions. Results must be checked on the exact pushed head; a workflow definition alone is not a passing run.

## Initialize a real installation

Use a fresh persistent database, not the demonstration seed. Set `NODE_ENV=production`, an absolute `DATABASE_PATH`, and an exact HTTPS `APP_ORIGIN` without a trailing slash. Startup rejects invalid values and a missing frontend build. The HTTP listener stays on loopback behind your HTTPS proxy.

`npm run db:bootstrap` reads a JSON object from standard input with `organization`, `site`, `name`, `email`, `password` (12�128 characters), and an IANA `timezone`. Supply the input from a protected secret-manager stream or an access-restricted temporary file outside the repository; do not put passwords in command arguments or shell history. For example, with a protected file supplied by your deployment process:

```sh
npm ci
npm run build
npm run db:bootstrap < /secure/maintainops-bootstrap.json
npm run server
```

Bootstrap creates exactly one organization, its first site and an administrator. It refuses an existing organization/user database and rolls back the entire setup on failure. No demo assets, work, stock, users or predefined passwords are installed. Remove the protected bootstrap input according to your secret-management policy after success. Development `db:seed` is explicitly disabled when `NODE_ENV=production`.

Set `TRUST_PROXY=loopback` only when your local reverse proxy overwrites `X-Forwarded-For`, `X-Forwarded-Host` and `X-Forwarded-Proto`. The default `none` ignores forwarded client identity, so login throttling groups requests by the direct peer. Arbitrary proxy trust and hop-count trust are not accepted. This follows the [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies/). Your proxy must enforce HTTPS, request limits and timeouts; these deployment settings have not been provisioned automatically.

The app shell is revalidated and fingerprinted Vite assets are immutable-cacheable. Unknown static paths return 404 instead of the application HTML. Shutdown stops accepting new connections, allows up to ten seconds for active HTTP requests, then closes remaining connections before closing SQLite. No remote infrastructure or credentials are created by these changes.
