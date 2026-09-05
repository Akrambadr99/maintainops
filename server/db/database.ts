import Database from "better-sqlite3";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
export type DB = Database.Database;
export function openDatabase(
  path = process.env.DATABASE_PATH || "data/maintainops.sqlite",
) {
  if (path !== ":memory:")
    mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new Database(path);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  return db;
}
export function migrate(db: DB) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  );
  for (const name of readdirSync(new URL("./migrations/", import.meta.url))
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    if (!db.prepare("SELECT 1 FROM migrations WHERE name=?").get(name))
      db.transaction(() => {
        db.exec(
          readFileSync(
            new URL(`./migrations/${name}`, import.meta.url),
            "utf8",
          ),
        );
        db.prepare("INSERT INTO migrations(name) VALUES (?)").run(name);
      })();
  }
}
