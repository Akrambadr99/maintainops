import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import express from "express";
import { openDatabase, migrate } from "../server/db/database";
import { seed } from "../server/db/seed";
import { createApp } from "../server/app";
process.env.APP_ORIGIN = "http://127.0.0.1:3101";
const db = openDatabase(
  join(mkdtempSync(join(tmpdir(), "maintainops-browser-")), "test.sqlite"),
);
migrate(db);
seed(db, "Browser-test-password-482");
const app = createApp(db);
app.use(express.static(resolve("dist")));
const server = app.listen(3101, "127.0.0.1");
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
