import "../env";
import { openDatabase, migrate } from "./database";
import { seed } from "./seed";
const operation = process.argv[2];
if (!["migrate", "seed"].includes(operation))
  throw new Error("Expected migrate or seed");
if (operation === "seed" && process.env.NODE_ENV === "production")
  throw new Error("Demo seed is disabled in production. Use db:bootstrap.");
const db = openDatabase();
try {
  migrate(db);
  if (process.argv[2] === "seed") seed(db, process.env.SEED_PASSWORD || "");
  console.log("Database operation completed");
} finally {
  db.close();
}
