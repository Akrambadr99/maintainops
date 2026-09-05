import "../env";
import { openDatabase, migrate } from "./database";
import { seed } from "./seed";
const db = openDatabase();
try {
  migrate(db);
  if (process.argv[2] === "seed") seed(db, process.env.SEED_PASSWORD || "");
  console.log("Database operation completed");
} finally {
  db.close();
}
