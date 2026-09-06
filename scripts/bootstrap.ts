import "../server/env";
import { readFileSync } from "node:fs";
import { openDatabase, migrate } from "../server/db/database";
import { bootstrap } from "../server/db/bootstrap";
import { runtimeConfig } from "../server/config";
runtimeConfig();
const db = openDatabase();
try {
  migrate(db);
  bootstrap(db, JSON.parse(readFileSync(0, "utf8")));
  console.log(
    "Organization, initial site and administrator created. No demo operational records were added.",
  );
} catch {
  console.error(
    "Bootstrap failed. Use an empty database and valid JSON with organization, site, name, email, password (12�128 characters) and timezone. Input values are never logged.",
  );
  process.exitCode = 1;
} finally {
  db.close();
}
