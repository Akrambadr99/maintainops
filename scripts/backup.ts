import "../server/env";
import { existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { openDatabase } from "../server/db/database";
const target = process.argv[2];
if (!target)
  throw new Error("Usage: npm run db:backup -- path/to/new-backup.sqlite");
if (existsSync(target))
  throw new Error("Backup destination already exists; choose a new filename");
mkdirSync(dirname(resolve(target)), { recursive: true });
const db = openDatabase();
try {
  await db.backup(target);
  console.log("Consistent SQLite backup created");
} finally {
  db.close();
}
